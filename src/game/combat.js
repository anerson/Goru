// Combat: the explorer's crafted weapon, the creatures of each level and the guardians.
//
// Creature AI (game-ai skill): perceive -> decide -> steer -> animate.
//   Perception runs at 5 Hz and only writes facts (distance, same level).
//   An FSM decides: idle (wander near home) -> alert (0.35 s reaction delay, so it is fair)
//   -> chase -> windup (telegraphed: the creature crouches and glows) -> strike -> recover.
//   Chase starts at 12 m and gives up at 20 m (hysteresis, no flicker); a leash sends it home.
// Bosses add telegraphed specials: a charge along a red line and a ground slam inside a red
// ring, and the Devorador calls two beetles at half health.
// Feedback (game-feel skill): hits flash the target, knock it back, shake the camera from a
// decaying trauma value and freeze combat for 50 ms (one hit-stop at a time); big hits use
// the large tier. Shake writes only the camera offset, after the camera has been placed.
import * as THREE from 'three';
import { mulberry32 } from '../noise.js';
import { BIOMES, DISK_R, APPROACH } from '../tree/layout.js';
import { CREATURES, FAUNA } from './creatures.js';
import { UNDER_TIER } from './campaign_data.js';
import { sfx, setBattle } from '../audio.js';
import { fireStage, FIRE } from '../fx_fire.js';
import { toonify } from '../toon.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Weapons. The explorer's staff is a melee weapon. The Cajado do GM belongs to the Game Master
// (gm.js): 999.999.999 damage, and it fires a beam of sap at whatever is under the crosshair, up to
// 40 m away (with nothing aimed it still sweeps close range).
export const WEAPONS = {
  cajado: { name: 'Cajado do explorador', damage: [18, 26], range: 2.6, cone: Math.cos(THREE.MathUtils.degToRad(60)), cooldown: 0.45, color: '#fff2c8' },
  gm: { name: 'Cajado do GM', damage: [999999999, 999999999], range: 6, reach: 40, cone: Math.cos(THREE.MathUtils.degToRad(80)), cooldown: 0.25, color: '#ffd76a' },
};
const CHASE_IN = 12, CHASE_OUT = 20, LEASH = 32, BOSS_LEASH = 46;

export function createCombat({ scene, camera, walker, character, biomes, game, hud, reduceMotion, fx }) {
  const rand = mulberry32(4242);
  const mobs = [];
  const bosses = {};
  // outside the trunk, near the ground, is the clearing ('fora'), levels 1-5
  const FORA = { id: 'fora', level: 0, name: 'Clareira de Aetherion' };
  const levelOf = (feet, r) => (r > DISK_R + 20 ? (feet < 30 ? FORA : null) : BIOMES.findLast((b) => feet > b.level - 1.5 && feet < b.level + 26) ?? null);
  const groundAt = (biome, x, z) => (biome === 'fora' ? walker.floorAt(x, z, 30) : biomes.terrains[biome](x, z));

  // ---------- spawning ----------
  function spawn(type, biome, x, z, opts = {}) {
    const def = CREATURES[type];
    const model = def.build();
    toonify(model.root, { outline: true, thickness: def.boss ? 0.05 : 0.07 });
    const level = biome === 'fora' ? 0 : BIOMES.find((b) => b.id === biome).level;
    const y = groundAt(biome, x, z);
    model.root.position.set(x, y, z);
    scene.add(model.root);
    const m = {
      type, def, model, biome, level, home: V(x, y, z), pos: V(x, y, z), yaw: rand() * 6.28,
      hp: def.hp, state: 'idle', timer: rand() * 2, wander: null, knock: V(0, 0, 0), flash: 0,
      cooldown: 0, specialCd: 4, summoned: false, ...opts,
    };
    mobs.push(m);
    return m;
  }
  const ok = (biome, x, z) => {
    const r = Math.hypot(x, z);
    if (biome === 'fora') return r > 170 && r < 760 && Math.abs(walker.floorAt(x, z, 30)) < 3 && !game.nearSafeZone(biome, x, z, 24);
    if (r < 18 || r > DISK_R - 5) return false;
    const b = BIOMES.find((v) => v.id === biome);
    return biomes.terrains[biome](x, z) > b.level - 0.5 && !game.nearSafeZone(biome, x, z, 18);
  };
  for (const [biome, list] of Object.entries(FAUNA)) {
    if (biome !== 'fora' && !BIOMES.some((b) => b.id === biome)) continue;   // floors that are not in the tree any more
    for (const [type, n] of list) {
      for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
        // in the clearing most creatures roam near the one trail toward the tree (the missions' way)
        const a = biome === 'fora' && k % 3 !== 2 ? APPROACH.angle + (rand() - 0.5) * 0.5 : rand() * 6.28;
        const r = biome === 'fora' ? 170 + rand() * 560 : 20 + rand() * 40, x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (ok(biome, x, z)) { spawn(type, biome, x, z); k++; }
      }
    }
  }
  // bosses wait buried at their lairs until the story wakes them
  for (const { id, type, biome, lair } of game.bossList) {
    const b = spawn(type, biome, lair.x, lair.z, { boss: id, state: 'dormant' });
    b.model.root.visible = false;
    bosses[id] = b;
  }

  // ---------- telegraphs ----------
  const warnMat = new THREE.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), warnMat);
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), warnMat);
  ring.visible = lane.visible = false;
  scene.add(ring, lane);

  // ---------- the explorer's slash ----------
  // three cuts, each a swept weapon-trail ribbon (fx.slash): a vertical cut down the middle, a
  // diagonal from the upper left, and a wide sweep from the right that hits the ground
  // (pivot height, roll of the arc's plane around the view, start and end angle, radii, time)
  const CUTS = [
    { y: 1.35, face: true, ahead: 1.0, side: -0.35, tilt: 0.4, roll: 0, from: -0.35, to: 2.85, r0: 0.45, r1: 1.7, dur: 0.1 },
    { y: 1.25, roll: Math.PI - 0.45, from: 1.45, to: -1.7, r0: 0.4, r1: 2.4, dur: 0.11 },
    { y: 1.0, roll: 0.14, from: 2.3, to: -2.7, r0: 0.5, r1: 2.95, dur: 0.15 },
  ];
  let attackCd = 0, chainStep = 2, chainT = 0, chainMult = 1;
  const NEEDS_MANA_HIT = 4;
  // the explorer's weapon is whatever the game says is equipped (crafted at the workbenches);
  // in Modo Mestre it is the Cajado do GM
  let gmOn = false;
  const cur = () => (gmOn ? WEAPONS.gm : game.weapon());
  let gateToast = 0;

  // ---------- feedback: trauma shake, hit-stop, numbers ----------
  let trauma = 0, shakeT = 0, stopUntil = 0;
  const shakeStrength = reduceMotion ? 0.3 : 1;
  function feedback(tier) {
    const T = { small: [0.15, 0], medium: [0.35, 0.05], heavy: [0.55, 0.08], large: [0.8, 0.12] }[tier] ?? [0.35, 0.05];
    trauma = Math.min(1, trauma + T[0]);
    const now = performance.now() / 1000;
    if (T[1] && now > stopUntil) stopUntil = now + T[1];   // skip a new stop during one
  }
  const numbers = [];
  function popNumber(pos, text, color, cls = '') {
    const el = document.createElement('div');
    el.className = `dmg ${cls}`;
    el.textContent = text;
    el.style.color = color;
    el.style.webkitTextStroke = '1px rgba(30, 16, 8, 0.55)';
    el.style.willChange = 'transform, opacity';
    document.getElementById('hud').append(el);
    // pops in big, drifts sideways on a little arc
    numbers.push({ el, pos: pos.clone(), t: 0, dx: (Math.random() - 0.5) * 70, big: cls === 'crit' ? 2.2 : 1.6 });
  }

  // ---------- damage ----------
  // opts.quiet: a damage-over-time tick (no push, no shake, no sound); opts.skill: an ability hit
  function hurtMob(m, amount, from, crit = false, opts = {}) {
    if (m.state === 'dead' || m.state === 'dormant' || !(amount > 0)) return;
    // armour from the bestiary's Defesa (and a boss's own mechanics); the GM's staff ignores it
    if (amount < 1e6) amount *= (m.def.armor ?? 1) * (rulesOf(m).armorMul ?? 1);
    // a marked creature takes more from everyone (Marca do Caçador, Flecha Elemental, Pulso)
    if (amount < 1e6 && m.markT > 0) amount *= m.markMore ?? 1.15;
    let weakHit = false;
    // a guardian barely feels a weapon below its floor's tier: craft that floor's weapon first
    if (amount < 1e6 && m.boss && m.boss !== 'gm' && !gmOn) {
      const need = game.bossTier(m.boss);
      if (cur().tier < need) {
        amount *= UNDER_TIER;
        weakHit = true;
        sfx('weak');
        if (performance.now() / 1000 > gateToast) { gateToast = performance.now() / 1000 + 6; hud.toast(`${cur().name} mal arranha ${m.def.name}. Crie a arma deste andar na bancada.`); }
      }
    }
    m.hp -= amount;
    m.flash = 0.12;
    m.hitFlash = 0.09; m.squashT = 0.24;                       // white flash + squash (visual only)
    const huge = amount >= 1e6;
    const top = m.pos.clone().setY(m.pos.y + m.model.height + 0.6);
    if (!opts.quiet) {
      if (!weakHit) sfx(m.boss || amount >= 1e6 ? 'bigHit' : 'hit');
      const away = m.pos.clone().sub(from).setY(0).normalize();
      m.knock.copy(away).multiplyScalar(m.boss ? 2 : 7);
      const mid = m.pos.clone().setY(m.pos.y + m.model.height * 0.6);
      if (crit) { fx?.crit(mid, away); sfx('crit'); } else if (!weakHit) fx?.hit(mid, !!m.boss || !!opts.skill, away);
      feedback(m.boss ? 'large' : 'medium');
    }
    const colour = huge || crit ? '#ffd76a' : weakHit ? '#9a9a9a' : opts.skill ? opts.skill : opts.quiet ? '#b0e0ff' : '#ffe9a8';
    popNumber(top, `${crit ? 'CRÍTICO ' : ''}${Math.max(1, Math.round(amount)).toLocaleString('pt-BR')}`, colour, crit ? 'crit' : '');
    if (m.state === 'idle' || m.state === 'alert' || m.state === 'return') { m.state = 'chase'; m.timer = 0; }
    if (m.hp <= 0) { die(m); return; }
    // a story boss at a quarter of its health yields instead of fighting on: the player chooses
    if (m.boss && m.boss !== 'gm' && !m.yielded && m.hp <= m.def.hp * (rulesOf(m).yieldAt ?? 0.25)) {
      m.yielded = true;
      m.state = 'yield';
      m.knock.set(0, 0, 0);
      lane.visible = ring.visible = false;
      hud.boss(`${m.def.name} · rendido`, m.hp / m.def.hp);
      fx?.yield(m.pos.clone().setY(m.pos.y + 0.3));
      game.bossYield(m.boss);
    }
  }
  function die(m) {
    m.state = 'dead';
    m.timer = 0;
    fx?.kill(m.pos.clone().setY(m.pos.y + m.model.height * 0.5), m.boss ? '#ffcf4a' : '#ff9a6a');
    if (!m.boss) sfx('kill');
    lane.visible = ring.visible = false;
    if (m.boss !== 'gm' && (!m.temp || m.ambush)) game.onKill(m.biome, m.boss ?? null);
    if (m.boss) {
      hud.boss(null);
      if (m.boss !== 'gm') game.bossDefeated(m.boss);   // a boss the GM summoned is not the story's
      feedback('large');
    } else if (rand() < 0.7) {
      game.loot(m.biome);
    }
  }
  function hurtPlayer(amount) {
    if (shield.t > 0) amount *= 1 - shield.red;
    if (invul > 0) { popNumber(V(walker.state.x, walker.state.feet + 2.2, walker.state.z), 'invulnerável', '#9dffcf'); return; }
    if (walker.state.dodgeT > 0) { fx?.dodge(V(walker.state.x, walker.state.feet + 1, walker.state.z)); popNumber(V(walker.state.x, walker.state.feet + 2.2, walker.state.z), 'esquivou', '#9dffcf'); return; }
    game.hurt(amount);
    sfx('hurt');
    popNumber(V(walker.state.x, walker.state.feet + 2.3, walker.state.z), `-${Math.round(amount)}`, '#ff6a5a');
    dropCombo();
    feedback(amount >= 20 ? 'large' : 'medium');
  }

  // ---------- aiming: the crosshair is the camera's centre ----------
  // Melee: the creature closest to the centre inside the weapon's arc and reach, measured from
  // where the camera looks. Ranged (Cajado do GM): the creature closest to the line of sight,
  // within a few degrees, up to its reach. The HUD crosshair turns red over a target.
  const camDir = new THREE.Vector3(), toMob = new THREE.Vector3();
  let aimed = null;
  function findAim() {
    const me = walker.state, w = cur();
    camera.getWorldDirection(camDir);
    const yaw = me.yaw, fwd = V(-Math.sin(yaw), 0, -Math.cos(yaw));
    let best = null, bestScore = Infinity;
    for (const m of mobs) {
      if (['dead', 'dormant', 'rise', 'yield', 'gone', 'retreat'].includes(m.state) || m.ally) continue;
      const flat = Math.hypot(m.pos.x - me.x, m.pos.z - me.z);
      if (w.reach) {
        toMob.set(m.pos.x, m.pos.y + m.model.height * 0.5, m.pos.z).sub(camera.position);
        const d = toMob.length();
        if (d > w.reach + 6) continue;
        const angle = Math.acos(Math.min(1, toMob.divideScalar(d).dot(camDir)));
        const allow = THREE.MathUtils.degToRad(4) + Math.atan(m.model.radius / d);
        if (angle < allow && angle < bestScore) { best = m; bestScore = angle; }
      } else {
        if (flat > w.range + m.model.radius || Math.abs(m.pos.y - me.feet) > 3) continue;
        const dot = flat > 0.6 ? (fwd.x * (m.pos.x - me.x) + fwd.z * (m.pos.z - me.z)) / flat : 1;
        if (dot < w.cone) continue;
        const score = flat * (2 - dot);
        if (score < bestScore) { best = m; bestScore = score; }
      }
    }
    return best;
  }

  // the GM's sap beam
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(beam);
  let beamT = 0;
  function fireBeam(from, to) {
    beam.position.copy(from);
    beam.lookAt(to);
    beam.scale.set(1, 1, from.distanceTo(to));
    beamT = 0.18;
    fx?.star(from, '#ffd76a', 1.5, 0.1);
    fx?.star(to, '#ffffff', 2.5, 0.14);
  }

  // a roll between the weapon's min and max (Infinity - Infinity would be NaN, so fixed values skip it)
  const rollDamage = (w) => (w.damage[0] === w.damage[1] ? w.damage[0] : w.damage[0] + rand() * (w.damage[1] - w.damage[0]));

  // a story boss's special rules from the game (armour multiplier, regeneration, summons...)
  const rulesOf = (m) => (m.boss && m.boss !== 'gm' ? game.bossRules(m.boss) : {});

  // ---------- the explorer attacks ----------
  // combo: hits within 2.2 s of each other chain; each link adds 5% damage, up to +50%.
  // crit: 12% of hits (20% at a combo of 10) do 1.8x, with a gold number and a burst.
  let combo = 0, comboT = 0;
  // class effects: Ladino's crits, Sábio's bonus against guardians, Mago's and Arqueiro's
  // area burst (the ability is their ranged hit with a splash), the Ladino's sure crit after
  // Golpe Preciso and the Guerreiro's bastion (less damage taken, see hurtPlayer)
  function strike(m, w, from) {
    const c = game.cls;
    combo = comboT > 0 ? combo + 1 : 1;
    comboT = 2.2;
    hud.combo(combo);
    const boss = !!(m.boss && m.boss !== 'gm');
    // Arqueiro's steady aim: standing still before the shot is a sure-er crit
    const steady = c.id === 'arqueiro' && !walker.state.moving ? 0.2 : 0;
    const opportunist = c.id === 'ladino' && m.markT > 0 ? 0.3 : 0;   // Ataque Oportunista
    const crit = readyCrit > 0 || rand() < (combo >= 10 ? 0.2 : 0.12) + (c.crit ?? 0) + steady + opportunist;
    const ready = readyCrit > 0 ? readyMult : 1;
    if (readyCrit > 0) { readyCrit = 0; readyMult = 1; }
    const bonus = (boss && c.bossBonus ? 1 + c.bossBonus : 1) * buff.dmg * ready * chainMult;
    game.gainMana?.(NEEDS_MANA_HIT);
    hurtMob(m, rollDamage(w) * game.power() * (1 + Math.min(combo - 1, 10) * 0.05) * (crit ? 1.8 : 1) * bonus, from, crit);
    ignite(m);
  }
  // ---- fire (the Espada de Fogo) ----
  // A creature set ablaze takes a quiet tick every half second. Guardians burn too, but only from a
  // weapon of their floor's tier: under it the blade barely scratches them, and so would the fire.
  const onFire = () => !gmOn && game.cls.element === 'fire';
  const stageNow = () => fireStage(cur().tier);
  const canBurn = (m) => t0ok(m) && (!m.boss || m.boss === 'gm' || cur().tier >= game.bossTier(m.boss));
  function ignite(m, time = 3) { if (onFire() && canBurn(m)) m.burnT = Math.max(m.burnT ?? 0, time); }
  const burnTick = (m, dps, from) => hurtMob(m, dps * 0.5 * game.power() * (1 + 0.28 * cur().tier), from, false, { quiet: true, skill: '#ffa040' });
  // burning ground. A wide fire is several patches, each on its own bit of floor, lit from the
  // centre outwards; the damage is one zone in `traps`
  function inferno(c, radius, time, dps) {
    const stage = stageNow();
    const lit = (x, z, r, delay) => {
      const y = walker.floorAt(x, z, c.y + 1);
      if (Math.abs(y - c.y) > 2.5) return;                        // off a ledge: no fire in the air
      fx?.later(delay, () => fx.fire.burn(V(x, y, z), { radius: r, life: time - delay, stage, height: radius > 3.5 ? 1 + stage * 0.1 : 0.9 + r * 0.18 + stage * 0.12 }));
    };
    if (radius <= 3.5) lit(c.x, c.z, radius, 0);
    else {
      const r = radius * 0.36;
      lit(c.x, c.z, r, 0);
      for (const [n, at, d] of [[5, 0.42, 0.12], [9, 0.8, 0.26]]) for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + at;
        lit(c.x + Math.cos(a) * radius * at, c.z + Math.sin(a) * radius * at, r * (0.85 + Math.random() * 0.25), d + Math.random() * 0.1);
      }
    }
    traps.push({ pos: c.clone(), r: radius, t: time, dps, slow: 0, fire: true });
  }
  // ---- class abilities: four active (keys 1-4) and the supreme one (R). Each is data (campaign_data
  // CLASSES): effects the engine plays in order. Cooldowns run on the game clock.
  const cds = [0, 0, 0, 0, 0];           // 0-3 active, 4 supreme
  let shield = { t: 0, red: 0 }, buff = { t: 0, dmg: 1, plan: false }, invul = 0, readyCrit = 0, readyMult = 1;
  let traps = [];
  const aimPoint = (target) => {
    if (target) return target.pos;
    const me = walker.state, dx = -Math.sin(me.yaw) * 4, dz = -Math.cos(me.yaw) * 4;
    return V(me.x + dx, me.feet, me.z + dz);
  };
  // ---- what each ability looks like ----
  // Everything below `castId` is visual: the ability being cast picks its own look, while the
  // effect verbs keep their gameplay. Cartoon rules: a bright anticipation beat, one big
  // readable shape (ring, dome, crack, ribbon), a few sparks, then it clears fast.
  let castId = null;
  const clsColor = () => game.cls.color ?? '#ffe9a0';
  const shots = [];                       // projectiles in flight (visual only; damage is instant)
  const shotGeo = { rock: new THREE.DodecahedronGeometry(0.55, 0), orb: new THREE.SphereGeometry(0.3, 16, 12), bolt: new THREE.SphereGeometry(0.16, 12, 8), arrow: new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6).rotateX(Math.PI / 2), head: new THREE.ConeGeometry(0.09, 0.3, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.75) };
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8a7458', roughness: 0.9, flatShading: true });
  const shaftMat = new THREE.MeshLambertMaterial({ color: '#c8a070' });
  // launch(kind, from, to, color, splash, { impact, trail, speed, arc })
  function launch(kind, from, to, color, splash, o = {}) {
    let mesh;
    if (kind === 'rock') mesh = new THREE.Mesh(shotGeo.rock, rockMat);
    else if (kind === 'arrow') { mesh = new THREE.Mesh(shotGeo.arrow, shaftMat); mesh.add(new THREE.Mesh(shotGeo.head, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5) }))); }
    else mesh = new THREE.Mesh(shotGeo[kind] ?? shotGeo.orb, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3) }));
    mesh.position.copy(from);
    mesh.lookAt(to);
    scene.add(mesh);
    const speed = o.speed ?? (kind === 'rock' ? 26 : kind === 'arrow' ? 60 : 38);
    shots.push({ mesh, from: from.clone(), to: to.clone(), t: 0, dur: Math.max(0.1, from.distanceTo(to) / speed), color, splash, kind, impact: o.impact, trail: o.trail, arc: o.arc ?? (kind === 'rock' ? 2.5 : 0), last: from.clone() });
  }
  const _vel = new THREE.Vector3();
  function shotTrail(sh, dt) {
    const p = sh.mesh.position;
    _vel.subVectors(p, sh.last).divideScalar(Math.max(dt, 1e-3));
    if (sh.trail) sh.trail(p, _vel);
    else if (sh.kind === 'rock') {
      fx?.puffs(p, { n: 1, color: '#c8b090', speed: 0.6, up: 0.2, life: 0.6, size: 1.6, endSize: 2.4, alpha: 0.75 });
      if (Math.random() < 0.3) fx?.debris(p, { n: 1, color: '#8a7458', speed: 1, up: 0, size: 0.1, life: 0.8 });
    } else if (sh.kind === 'arrow') {
      fx?.emit(p, { n: 1, shape: 'spark', color: sh.color, vel: _vel.clone().multiplyScalar(0.25), gravity: 0, drag: 0, life: 0.16, size: 0.6, stretch: 0.12, alpha: 0.8 });
    } else {
      fx?.emit(p, { n: 2, color: sh.color, speed: 0.6, up: 0.2, gravity: 0, life: 0.35, size: sh.kind === 'bolt' ? 0.9 : 1.5, jitter: 0.1 });
      if (sh.kind === 'orb') fx?.emit(p, { n: 1, shape: 'star', color: '#ffffff', speed: 1.5, up: 0.5, gravity: 0, life: 0.3, size: 0.5 });
    }
    sh.last.copy(p);
  }
  function shotImpact(sh) {
    if (sh.impact) { sh.impact(sh.to.clone(), sh); return; }
    const p = sh.to, ground = V(p.x, p.y - 0.95, p.z), dir = _vel.clone().normalize();
    if (sh.kind === 'arrow') {
      fx?.star(p, '#ffffff', 1.6, 0.1);
      fx?.emit(p, { n: 10, shape: 'spark', color: '#ffffff', color2: sh.color, speed: 9, gravity: 10, life: 0.3, size: 0.45, dir: dir.negate(), cone: 1 });
      if (sh.splash > 1.2) fx?.shock(ground, sh.color, sh.splash, 0.35);
    } else if (sh.kind === 'bolt') {
      fx?.star(p, sh.color, 1.8, 0.12);
      fx?.emit(p, { n: 12, shape: 'spark', color: '#ffffff', color2: sh.color, speed: 8, gravity: 6, life: 0.3, size: 0.5 });
    } else {
      explosion(p, sh.color, sh.splash);
    }
  }
  // the mage's blast: flash, star, a ring on the ground and a standing one, sparks, coloured smoke
  function explosion(p, color, radius = 3) {
    const ground = V(p.x, p.y - 0.95, p.z);
    fx?.flash(p, color, radius * 0.9, 0.2);
    fx?.star(p, '#ffffff', radius * 0.9, 0.16);
    fx?.ringPop(p, color, radius * 0.7, 0.3);
    fx?.shock(ground, color, radius * 1.1, 0.5, 0.35);
    fx?.emit(p, { n: 30, shape: 'spark', color: '#ffffff', color2: color, speed: 13, up: 3, gravity: 9, life: 0.5, size: 0.6, spread: 2 });
    fx?.emit(p, { n: 16, color, speed: 5, up: 2, gravity: 1, life: 0.7, size: 1.6 });
    fx?.puffs(p, { n: 8, color: new THREE.Color(color).lerp(new THREE.Color('#3a3050'), 0.55).getStyle(), speed: radius * 0.9, up: 1, life: 1, size: 2.6, endSize: 2, alpha: 0.7 });
    feedback('medium');
  }
  // energy domes: the Muralha's hex wall (follows the barrier on the health bar) and the shield bubble
  const wall = fx?.dome('#9ad0ff', 1.75, 1), bubble = fx?.dome('#9ad0ff', 1.35, 0.35);
  let barrierMax = 0, barrierPrev = 0, wallT = 0, wallHitT = 0, bubbleT = 0;
  const aura = fx?.runeDisc(1.4, '#ffd76a');
  if (aura) { aura.visible = false; scene.add(aura); }
  let auraEmit = 0;
  function trapDisc(pos, r, color) {
    const m = fx ? fx.runeDisc(r, color) : new THREE.Object3D();
    m.position.copy(pos).setY(pos.y + 0.08);
    scene.add(m);
    fx?.circle(pos, r * 1.15, color, 0.6, 3);
    fx?.emit(V(pos.x, pos.y + 0.2, pos.z), { n: 24, shape: 'star', color, ring: r, ringIn: 0.8, speed: 0.4, up: 1, rise: 1, gravity: -1, life: 0.9, size: 0.6 });
    fx?.pillar(pos, color, r * 0.9, 2.5, 0.6);
    return m;
  }
  // dizzy stars over each creature an ability stunned
  function dizzy(m, color = '#fff2a0') {
    const top = V(m.pos.x, m.pos.y + m.model.height + 0.4, m.pos.z);
    fx?.emit(top, { n: 6, shape: 'star', color, ring: 0.6, ringIn: 0.9, speed: 0.3, up: 0.1, gravity: 0, life: 1.1, size: 0.5, fadeIn: 0.1 });
  }
  // the archers' rain: arrows fall from the sky over the area, each with a small impact
  function arrowRain(c, radius, color) {
    const n = Math.round(22 * (reduceMotion ? 0.5 : 1));
    for (let k = 0; k < n; k++) {
      fx?.later(k * 0.035, () => {
        const a = Math.random() * 6.283, r = radius * Math.sqrt(Math.random());
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, top = V(x - 3, c.y + 14, z + 1), hit = V(x, c.y + 0.1, z);
        launch('arrow', top, hit, color, 0, { speed: 45, impact: (p) => {
          fx?.emit(V(p.x, p.y + 0.2, p.z), { n: 6, shape: 'spark', color: '#ffffff', color2: color, speed: 6, up: 3, gravity: 12, life: 0.25, size: 0.4 });
          fx?.puffs(p, { n: 2, color: '#d8c8a8', speed: 1.2, up: 0.4, life: 0.5, size: 1.2 });
          if (k % 4 === 0) fx?.shock(p, color, 1.4, 0.3);
        } });
      });
    }
    fx?.circle(c, radius, color, 1.2, 1);
    fx?.later(0.55, () => { fx?.shock(V(c.x, c.y + 0.1, c.z), color, radius, 0.5); feedback('medium'); });
  }
  // a reticle that closes in on a target (marks, diagnosis)
  function reticle(m, color) {
    const p = V(m.pos.x, m.pos.y + m.model.height * 0.55, m.pos.z);
    fx?.emit(p, { n: 1, shape: 'ring', color, size: 3.5 / 0.32, endSize: 0.25, speed: 0, up: 0, gravity: 0, life: 0.45 });
    fx?.later(0.4, () => { fx?.star(p, color, 2, 0.15); fx?.emit(p, { n: 10, shape: 'star', color, speed: 3, up: 1, gravity: 2, life: 0.5, size: 0.5 }); });
  }
  // the 'hit' verb's look, by ability
  function hitLook(e, center, me, hitList) {
    const col = clsColor(), R = e.radius ?? 2;
    const from = V(me.x, me.feet + 1.5, me.z), aimAt = V(center.x, center.y + 1, center.z);
    const g = V(center.x, center.y + 0.1, center.z);
    switch (castId) {
      case 'erupcao':
        fx?.fire.eruption(V(center.x, center.y, center.z), { radius: R, stage: stageNow() });
        feedback('large');
        return;
      case 'mar_chamas': {
        const st = stageNow(), F = FIRE[st];
        fx?.fire.column(V(center.x, center.y, center.z), { radius: 2.4, height: 9 + st * 2, life: 1.3, stage: st });
        fx?.crack(center, 5, F.body, 3);
        for (let k = 0; k < 3; k++) fx?.later(k * 0.12, () => fx?.shock(g, k === 1 ? F.core : F.body, R * (0.7 + k * 0.2), 0.65, 0.35));
        for (let k = 0; k < 6; k++) {
          const a = k * 1.047, x = center.x + Math.cos(a) * R * 0.62, z = center.z + Math.sin(a) * R * 0.62, y = walker.floorAt(x, z, center.y + 1);
          if (Math.abs(y - center.y) < 2.5) fx?.later(0.22 + k * 0.05, () => fx?.fire.column(V(x, y, z), { radius: 0.9, height: 4 + st, life: 0.8, stage: st }));
        }
        feedback('large');
        return;
      }
      case 'projetil':
        launch('orb', from, aimAt, col, R, { speed: 30 });
        return;
      case 'raiz':
        fx?.circle(g, R, '#7fe0a0', 1.4, 0.8);
        fx?.crack(center, R * 0.8, '#7fe07a', 2.5);
        fx?.spikes(center, R * 0.9, '#5a4228', Math.min(3, e.stun ?? 1.5), 18);
        fx?.puffs(V(center.x, center.y + 0.3, center.z), { n: 10, color: '#b8a888', ring: R * 0.8, speed: 1.2, up: 0.6, life: 0.9, size: 2 });
        fx?.emit(V(center.x, center.y + 0.3, center.z), { n: 20, shape: 'leaf', color: '#7fc060', ring: R, speed: 1.5, up: 3, gravity: 3, life: 1.2, size: 0.6, endSize: 1 });
        feedback('medium');
        return;
      case 'dissipacao':
        for (let k = 0; k < 3; k++) fx?.later(k * 0.12, () => fx?.shock(g, k ? '#ffffff' : col, R * (1 - k * 0.2), 0.55, 0.4));
        fx?.circle(g, R * 0.7, col, 0.8, -3);
        fx?.flash(V(center.x, center.y + 1, center.z), col, 3, 0.2);
        fx?.emit(V(center.x, center.y + 0.6, center.z), { n: 40, shape: 'spark', color: '#ffffff', color2: col, speed: 16, up: 0.5, flat: true, gravity: 0, drag: 3, life: 0.5, size: 0.6 });
        feedback('large');
        return;
      case 'ressonancia':
        fx?.pillar(g, col, 2.2, 14, 1.2);
        fx?.circle(g, 4, col, 1.5, 2);
        for (let k = 0; k < 3; k++) fx?.later(0.1 + k * 0.18, () => fx?.shock(g, k === 1 ? '#ffffff' : col, R, 0.7, 0.3));
        fx?.emit(V(center.x, center.y + 1, center.z), { n: 50, shape: 'star', color: col, speed: 10, up: 1, flat: true, gravity: 0, drag: 2, life: 0.9, size: 0.7 });
        feedback('large');
        return;
      case 'diagnostico': case 'marca':
        for (const m of hitList) reticle(m, castId === 'marca' ? '#ff6a5a' : '#7fe0b0');
        if (castId === 'marca') launch('arrow', from, aimAt, '#ff6a5a', 0);
        return;
      case 'dez_ciclos':
        fx?.circle(g, R, col, 4.2, 0.6);
        fx?.circle(g, R * 0.55, '#ffffff', 4.2, -1.2);
        fx?.pillar(g, col, 2, 10, 1);
        fx?.shock(g, '#ffffff', R, 0.8);
        fx?.flash(V(center.x, center.y + 1.2, center.z), col, 4, 0.25);
        for (const m of hitList) { dizzy(m, col); fx?.later(1, () => dizzy(m, col)); fx?.later(2, () => dizzy(m, col)); }
        feedback('large');
        return;
      case 'execucao': {
        const t = hitList[0] ?? null, p = t ? V(t.pos.x, t.pos.y + t.model.height * 0.55, t.pos.z) : aimAt;
        const yaw = Math.atan2(-(p.x - me.x), -(p.z - me.z));
        fx?.puffs(V(me.x, me.feet + 0.8, me.z), { n: 8, color: '#3a3448', speed: 2, up: 0.5, life: 0.7, size: 2 });
        const cut = (roll, d) => fx?.later(d, () => fx?.slash({ pos: p.clone().addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), 1.3), yaw, roll, from: 1.5, to: -1.5, r0: 0.2, r1: 1.9, color: '#ff3a5a', core: '#ffffff', dur: 0.08, fade: 0.3 }));
        cut(Math.PI / 4, 0); cut(Math.PI * 3 / 4, 0.12);
        fx?.later(0.2, () => {
          fx?.star(p, '#ff5a6a', 4, 0.2); fx?.flash(p, '#ff2a4a', 3, 0.22);
          fx?.emit(p, { n: 30, shape: 'spark', color: '#ffffff', color2: '#ff2a4a', speed: 14, up: 2, gravity: 8, life: 0.45, size: 0.6 });
          fx?.puffs(p, { n: 8, color: '#2a2434', speed: 3, up: 0.6, life: 0.9, size: 2.4, alpha: 0.8 });
          feedback('large');
        });
        return;
      }
      case 'disparo':
        launch('arrow', from, aimAt, col, R);
        return;
      case 'contencao':
        launch('arrow', from, aimAt, '#9dffcf', R, { impact: (p) => {
          fx?.star(p, '#9dffcf', 2, 0.14);
          fx?.spikes(V(center.x, center.y, center.z), 1.4, '#4a7a3a', Math.min(3, e.stun ?? 2), 8);
          fx?.circle(g, 1.8, '#9dffcf', 1.2, 2);
          fx?.emit(p, { n: 14, shape: 'leaf', color: '#7fc060', speed: 3, up: 2, gravity: 4, life: 0.9, size: 0.6 });
        } });
        return;
      case 'elemental':
        launch('arrow', from, aimAt, '#ff8a3a', R, {
          trail: (p, v) => { fx?.emit(p, { n: 1, color: '#ff7a2a', speed: 0.6, up: 0.4, gravity: -1, life: 0.35, size: 1.2 }); fx?.emit(p, { n: 1, color: '#7ad8ff', speed: 0.6, up: -0.2, gravity: 1, life: 0.35, size: 1 }); },
          impact: (p) => { explosion(p, '#ff7a2a', 2); fx?.emit(p, { n: 16, shape: 'star', color: '#9ae8ff', speed: 6, up: 2, gravity: 6, life: 0.6, size: 0.6 }); },
        });
        return;
      case 'chuva':
        arrowRain(center, R, col);
        return;
      default:
        if (e.at === 'aim' && game.cls.reach) { launch(game.cls.id === 'arqueiro' ? 'arrow' : 'orb', from, aimAt, col, R); return; }
        fx?.shock(g, col, R, 0.45);
        fx?.star(V(center.x, center.y + 1, center.z), col, 2, 0.14);
        fx?.emit(V(center.x, center.y + 0.6, center.z), { n: 22, shape: 'spark', color: '#ffffff', color2: col, speed: 8, up: 2, life: 0.45, size: 0.5 });
    }
  }
  function runEffect(e, target) {
    const me = walker.state, self = V(me.x, me.feet, me.z);
    switch (e.v) {
      case 'hit': {
        const center = e.at === 'self' ? self : aimPoint(target);
        const hitList = [];                                   // for the look only
        if (!e.mult && !e.stun && !e.mark) break;
        for (const m of mobs) {
          if (['dead', 'dormant', 'rise', 'gone', 'retreat', 'yield'].includes(m.state) || m.ally) continue;
          if (m.pos.distanceTo(center) > (e.radius ?? 2)) continue;
          hitList.push(m);
          if (e.execute && !(m.boss && m.boss !== 'gm') && m.hp / m.def.hp < e.execute) { m.hp = 0; die(m); continue; }
          if (e.mult) hurtMob(m, rollDamage(cur()) * game.power() * e.mult * buff.dmg, center, false, { skill: game.cls.color });
          if (m.state !== 'dead') {
            if (e.stun && m.state !== 'yield') { if (m.boss) lane.visible = ring.visible = false; m.state = 'recover'; m.timer = e.stun; m.knock.set(0, 0, 0); }
            if (e.mult) ignite(m);
            if (e.mark) { m.markT = e.mark; m.markMore = e.markMore ?? 1.15; }
            if (e.knock) { const d = m.pos.clone().sub(center).setY(0).normalize(); m.knock.copy(d).multiplyScalar(e.knock); }
          }
        }
        if (e.internal && onFire()) {
          fx?.fire.slash({ pos: V(me.x, me.feet + 1.1, me.z), yaw: me.yaw, roll: 0.1, from: 2.2, to: -2.4, r0: 0.4, r1: 3.3, dur: 0.14, fade: 0.34, stage: stageNow() });
          fx?.fire.burst(V(me.x - Math.sin(me.yaw) * 1.6, me.feet, me.z - Math.cos(me.yaw) * 1.6), { radius: 2.4, stage: stageNow() });
          break;
        }
        if (e.internal) {                                     // the strike at the end of a charge
          fx?.slash({ pos: V(me.x, me.feet + 1.1, me.z), yaw: me.yaw, roll: 0.1, from: 2.2, to: -2.4, r0: 0.4, r1: 3.1, color: clsColor(), dur: 0.12, fade: 0.2 });
          fx?.shock(V(me.x, me.feet + 0.12, me.z), clsColor(), e.radius ?? 3, 0.4);
          fx?.puffs(V(me.x, me.feet + 0.3, me.z), { n: 8, color: '#d8c8a8', speed: 3.5, up: 0.3, flat: true, life: 0.6, size: 1.8 });
          break;
        }
        if (castId === 'sismico') { for (const m of hitList) fx?.later(0.25, () => dizzy(m)); break; }   // the boulder's impact is its look
        hitLook(e, center, me, hitList);
        if (e.stun && castId !== 'dez_ciclos') for (const m of hitList) dizzy(m);
        if (e.mark && castId !== 'diagnostico' && castId !== 'marca') for (const m of hitList) reticle(m, '#ff6a5a');
        break;
      }
      case 'heal': {
        game.healPct(e.pct);
        const g = V(me.x, me.feet + 0.1, me.z);
        fx?.circle(g, 2.4, '#7fe0b0', 1.4, 1.2);
        fx?.pillar(g, '#7fe0b0', 1.1, 5, 1.2);
        fx?.emit(V(me.x, me.feet + 0.2, me.z), { n: 26, shape: 'leaf', color: '#6fd08a', ring: 1.4, speed: 0.6, up: 0.6, rise: 2.2, gravity: -0.5, drag: 1, life: 1.8, size: 0.7, endSize: 1, spin: 3 });
        fx?.emit(V(me.x, me.feet + 0.2, me.z), { n: 14, shape: 'leaf', color: '#ffb0c8', ring: 1.2, speed: 0.6, up: 0.6, rise: 2, gravity: -0.5, drag: 1, life: 1.7, size: 0.55, endSize: 1, spin: 3 });
        fx?.emit(V(me.x, me.feet + 0.5, me.z), { n: 20, shape: 'star', color: '#c8ffd8', ring: 1, speed: 0.4, up: 1, rise: 2, gravity: -1, life: 1.3, size: 0.5 });
        break;
      }
      case 'shield': {
        shield = { t: e.time, red: e.reduce };
        bubbleT = 0; lastShieldColor = clsColor();
        fx?.circle(V(me.x, me.feet + 0.05, me.z), 1.8, clsColor(), 0.8, 2);
        fx?.emit(V(me.x, me.feet + 1, me.z), { n: 20, shape: 'star', color: clsColor(), ring: 1.3, ringIn: 0.9, speed: 0.4, up: 0.5, gravity: 0, life: 0.7, size: 0.5 });
        break;
      }
      case 'buff': {
        buff = { t: e.time, dmg: e.dmg ?? 1, plan: !!e.plan };
        aura?.material.color.copy(new THREE.Color(clsColor()).multiplyScalar(2));
        const g = V(me.x, me.feet + 0.05, me.z);
        if (onFire()) { fx?.fire.column(g, { radius: 1.1, height: 3.6, life: 0.8, stage: stageNow() }); fx?.fire.burst(g, { radius: 1.6, stage: stageNow() }); break; }
        fx?.pillar(g, clsColor(), 1, 7, 0.9);
        fx?.shock(g, clsColor(), 3.5, 0.5);
        fx?.emit(V(me.x, me.feet + 0.4, me.z), { n: 26, color: clsColor(), ring: 1, speed: 0.5, up: 1, rise: 3, gravity: -2, life: 1.1, size: 0.9 });
        if (e.plan) fx?.emit(V(me.x, me.feet + 2.4, me.z), { n: 12, shape: 'star', color: '#ffd76a', speed: 3, up: 2, gravity: 3, life: 0.9, size: 0.6 });
        break;
      }
      case 'calm': {
        for (const m of mobs) if (!m.boss && m.pos.distanceTo(self) < e.radius) { m.calmUntil = now() + e.time; if (m.state === 'chase' || m.state === 'alert') m.state = 'return'; }
        if (castId === 'fumaca') {
          // a smoke bomb: a pop, then a dark cloud that billows out and lingers
          fx?.star(V(me.x, me.feet + 0.8, me.z), '#ffffff', 2.5, 0.12);
          fx?.puffs(V(me.x, me.feet + 0.5, me.z), { n: 34, color: '#5a5868', ring: 1.5, speed: e.radius * 0.6, up: 0.4, gravity: -0.15, drag: 1.6, life: 2.6, size: 3.6, endSize: 2.2, alpha: 0.85 });
          fx?.puffs(V(me.x, me.feet + 1.2, me.z), { n: 14, color: '#8a8898', speed: 2, up: 0.8, gravity: -0.3, life: 2.2, size: 3, alpha: 0.8 });
        } else {
          // a soothing mist that drifts out over the ground
          fx?.puffs(V(me.x, me.feet + 0.3, me.z), { n: 22, color: '#d8f4e4', ring: 1, speed: e.radius * 0.45, up: 0.2, flat: true, gravity: -0.1, drag: 1.4, life: 2.2, size: 2.8, endSize: 2, alpha: 0.55 });
          fx?.shock(V(me.x, me.feet + 0.1, me.z), '#9dffcf', e.radius, 1.2, 0.2);
        }
        break;
      }
      case 'taunt': {
        for (const m of mobs) if (!m.boss && !['dead', 'dormant', 'rise', 'gone'].includes(m.state) && m.pos.distanceTo(self) < e.radius) { m.calmUntil = 0; m.state = 'chase'; m.timer = 0; }
        // a war cry: red rings rolling out over the ground and in the air, an angry flash
        for (let k = 0; k < 3; k++) fx?.later(k * 0.13, () => fx?.shock(V(me.x, me.feet + 0.15, me.z), k === 1 ? '#ffd0a0' : '#ff4a2a', e.radius * (0.6 + k * 0.25), 0.55, 0.3));
        for (let k = 0; k < 2; k++) fx?.later(k * 0.15, () => fx?.ringPop(V(me.x, me.feet + 1.6, me.z), '#ff5a3a', 3 + k * 2, 0.35));
        fx?.emit(V(me.x, me.feet + 2.3, me.z), { n: 10, shape: 'spark', color: '#ff7a4a', speed: 6, up: 4, gravity: 6, life: 0.4, size: 0.6 });
        for (const m of mobs) if (m.state === 'chase' && !m.boss && m.pos.distanceTo(self) < e.radius) fx?.emit(V(m.pos.x, m.pos.y + m.model.height + 0.5, m.pos.z), { n: 3, shape: 'spark', color: '#ff3a2a', speed: 3, up: 3, gravity: 6, life: 0.5, size: 0.5 });
        break;
      }
      case 'trap': { const tp = aimPoint(target).clone(); traps.push({ pos: tp, r: e.radius, t: e.time, dps: e.dps, slow: e.slow, mesh: trapDisc(tp, e.radius, game.cls.color ?? '#b0e07a') }); break; }
      case 'knock': {
        for (const m of mobs) { if (['dead', 'dormant', 'gone'].includes(m.state) || m.ally) continue; if (m.pos.distanceTo(self) < e.radius) m.knock.copy(m.pos.clone().sub(self).setY(0).normalize()).multiplyScalar(e.dist); }
        fx?.shock(V(me.x, me.feet + 0.2, me.z), '#ffffff', e.radius, 0.4, 0.35);
        fx?.puffs(V(me.x, me.feet + 0.3, me.z), { n: 14, color: '#e0d8c4', speed: 9, up: 0.3, flat: true, gravity: 0, drag: 3, life: 0.6, size: 1.8 });
        break;
      }
      case 'dash': {
        // a step along the view (forward for a positive distance, back for a negative one), only
        // onto solid floor at the same height; the walker is moved, the rest is the walker's own
        const L = Math.abs(e.dist ?? 0), fwd = (e.dist ?? 0) >= 0 ? 1 : -1;
        if (L) {
          const nx = me.x - fwd * Math.sin(me.yaw) * L, nz = me.z - fwd * Math.cos(me.yaw) * L;
          const fl = walker.floorAt(nx, nz, me.feet);
          if (Math.abs(fl - me.feet) < 1.5 && !biomes.noGo.some((f) => f(nx, nz, fl))) {
            // a puff of smoke where the explorer was, a shadowy streak to where they land
            fx?.puffs(V(me.x, me.feet + 0.8, me.z), { n: 12, color: '#4a4658', speed: 2.2, up: 0.5, gravity: -0.3, life: 1, size: 2.4, alpha: 0.85 });
            fx?.star(V(me.x, me.feet + 1, me.z), '#ffffff', 1.8, 0.1);
            fx?.streak(V(me.x, me.feet + 1, me.z), V(nx, fl + 1, nz), game.cls.color ?? '#ffffff', 1.1, 0.35);
            fx?.puffs(V(nx, fl + 0.2, nz), { n: 5, color: '#d8d0c0', speed: 1.5, up: 0.2, life: 0.5, size: 1.4 });
            walker.teleport({ x: nx, z: nz, feet: fl, yaw: me.yaw, pitch: -0.15 });
          }
        }
        if (e.ready) {
          readyCrit = 1; readyMult = e.mult ?? 1;
          // the blade glints, shadows coil around the hands
          const p = V(me.x, me.feet + 1.3, me.z);
          fx?.star(p, '#ffffff', 2.4, 0.2);
          fx?.later(0.12, () => fx?.star(p, '#ffd76a', 1.6, 0.16));
          fx?.emit(V(me.x, me.feet + 0.3, me.z), { n: 22, color: '#8a6aff', ring: 0.8, speed: 0.3, up: 0.6, rise: 1.5, gravity: -1, life: 0.9, size: 1 });
          fx?.puffs(V(me.x, me.feet + 0.2, me.z), { n: 8, color: '#3a3448', ring: 0.7, speed: 0.6, up: 0.6, gravity: -0.6, life: 0.9, size: 1.6, alpha: 0.7 });
          fx?.shock(V(me.x, me.feet + 0.1, me.z), '#8a6aff', 1.6, 0.35);
        }
        if (e.dist < 0) invul = 0.5;
        break;
      }
      case 'charge': {
        // run at the aimed creature with the weapon forward and strike on arrival
        const t = target && t0ok(target) && target.pos.distanceTo(self) < e.dist + 2 ? target : null;
        let nx, nz;
        if (t) { const d = V(t.pos.x - me.x, 0, t.pos.z - me.z); const L = Math.max(0, d.length() - 1.6); d.normalize(); nx = me.x + d.x * L; nz = me.z + d.z * L; }
        else { nx = me.x - Math.sin(me.yaw) * e.dist * 0.6; nz = me.z - Math.cos(me.yaw) * e.dist * 0.6; }
        const sx = me.x, sz = me.z, sy = me.feet;
        dashTo(nx, nz, game.cls.color ?? '#ffb08a', 'charge');
        if (e.trail) {
          // fire springs up along the run, in the order it was run
          const L = Math.hypot(me.x - sx, me.z - sz), n = Math.floor(L / 1.7);
          for (let k = 0; k < n; k++) { const f = (k + 0.3) / n, x = sx + (me.x - sx) * f, z = sz + (me.z - sz) * f; inferno(V(x, walker.floorAt(x, z, sy + 1), z), 1.2, 2.6 + f * 0.4, 7); }
        }
        character.setHeading(t ? Math.atan2(-(t.pos.x - nx), -(t.pos.z - nz)) : me.yaw);
        character.swing();
        runEffect({ v: 'hit', mult: e.mult, radius: 3, knock: e.knock, at: 'self', internal: true }, target);
        break;
      }
      case 'inferno': inferno(e.at === 'self' ? self.clone() : aimPoint(target).clone(), e.radius, e.time, e.dps); break;
      case 'flamewave': {
        // the front follows the floor and stops at a ledge or a wall; what it passes is hit as it passes
        const dx = -Math.sin(me.yaw), dz = -Math.cos(me.yaw), path = [], life = 0.6, stage = stageNow();
        for (let d = 1.2; d <= e.dist; d += 1) {
          const x = me.x + dx * d, z = me.z + dz * d, y = walker.floorAt(x, z, (path.at(-1)?.y ?? me.feet) + 0.8);
          if (Math.abs(y - (path.at(-1)?.y ?? me.feet)) > 1.5 || biomes.noGo.some((f) => f(x, z, y))) break;
          path.push(V(x, y, z));
        }
        character.setHeading(me.yaw);
        character.swing();
        fx?.fire.slash({ pos: V(me.x, me.feet + 1.1, me.z), yaw: me.yaw, roll: 0.14, from: 2.2, to: -2.4, r0: 0.5, r1: 3, dur: 0.14, fade: 0.32, stage });
        fx?.fire.wave(path, { width: e.width, life, stage });
        for (let k = 3; k < path.length; k += 4) fx?.later(life * k / path.length, () => fx.fire.burn(path[k], { radius: 1, life: 1.4, stage, height: 0.8 }));
        const reach = path.length + 0.2;
        for (const m of mobs) {
          if (!t0ok(m) || Math.abs(m.pos.y - me.feet) > 4) continue;
          const rx = m.pos.x - me.x, rz = m.pos.z - me.z, along = rx * dx + rz * dz;
          if (along < 0 || along > reach + m.model.radius || Math.abs(rx * dz - rz * dx) > e.width + m.model.radius) continue;
          hurtMob(m, rollDamage(cur()) * game.power() * e.mult * buff.dmg, self, false, { skill: game.cls.color });
          ignite(m);
        }
        feedback('heavy');
        break;
      }
      case 'rock': {
        // the blade goes into the ground, the floor cracks and a boulder flies at the target
        const g = V(me.x, me.feet, me.z);
        fx?.crack(g, 3.4, '#ff9a3a', 2.4);
        fx?.shock(V(me.x, me.feet + 0.1, me.z), '#d8b07a', 3.5, 0.45, 0.35);
        fx?.debris(g, { n: 14, color: '#8a7458', speed: 4, up: 7, size: 0.16 });
        fx?.puffs(V(me.x, me.feet + 0.2, me.z), { n: 8, color: '#d0c0a0', speed: 5, up: 0.3, flat: true, life: 0.6, size: 1.5, alpha: 0.7 });
        fx?.star(V(me.x, me.feet + 0.4, me.z), '#ffd0a0', 2.4, 0.14);
        feedback('heavy');
        character.swing();
        const to = target ? V(target.pos.x, target.pos.y + 1, target.pos.z) : aimPoint(null).setY(me.feet + 1);
        // a fissure runs from the explorer to the target before the rock lands
        const dx = to.x - me.x, dz = to.z - me.z, dl = Math.hypot(dx, dz);
        for (let k = 1; k <= 3; k++) { const f = k / 4; fx?.later(k * 0.06, () => fx?.crack(V(me.x + dx * f, walker.floorAt(me.x + dx * f, me.z + dz * f, me.feet), me.z + dz * f), 1.4, '#ff9a3a', 1.6)); }
        launch('rock', V(me.x, me.feet + 0.6, me.z), to, '#a07a4a', e.radius, { impact: (p) => {
          const gr = V(p.x, (target ? target.pos.y : me.feet), p.z);
          fx?.crack(gr, e.radius * 1.1, '#ff8a2a', 2.6);
          fx?.shock(V(gr.x, gr.y + 0.1, gr.z), '#d8b07a', e.radius * 1.4, 0.5, 0.4);
          fx?.debris(gr, { n: 22, color: '#8a7458', speed: 6, up: 8, size: 0.2 });
          fx?.puffs(V(gr.x, gr.y + 0.4, gr.z), { n: 14, color: '#d0c0a0', speed: 4.5, up: 1, life: 1, size: 2.6 });
          fx?.star(p, '#ffffff', 3, 0.15);
          fx?.emit(p, { n: 16, shape: 'spark', color: '#ffffff', color2: '#ffb060', speed: 10, up: 3, gravity: 12, life: 0.4, size: 0.5 });
          feedback('large');
          void dl;
        } });
        runEffect({ v: 'hit', mult: e.mult, radius: e.radius, stun: e.stun, at: 'aim' }, target);
        break;
      }
      case 'bash': {
        // shield up, a straight run: everything on the way is hit, pushed aside and dazed
        shield = { t: Math.max(shield.t, 0.8), red: Math.max(shield.red, 0.8) };
        lastShieldColor = '#c8e4ff';
        const fx0 = -Math.sin(me.yaw), fz0 = -Math.cos(me.yaw), sx = me.x, sz = me.z;
        let L = 0;
        for (let s = 1; s <= 9; s++) {
          const x = sx + fx0 * e.dist * s / 9, z = sz + fz0 * e.dist * s / 9, fl = walker.floorAt(x, z, me.feet);
          if (Math.abs(fl - me.feet) > 1.5 || biomes.noGo.some((f) => f(x, z, fl))) break;
          L = e.dist * s / 9;
        }
        for (const m of mobs) {
          if (!t0ok(m)) continue;
          const rx = m.pos.x - sx, rz = m.pos.z - sz, along = rx * fx0 + rz * fz0, side = Math.abs(rx * fz0 - rz * fx0);
          if (along < -1 || along > L + 1.5 || side > 2.2 + m.model.radius || Math.abs(m.pos.y - me.feet) > 3) continue;
          hurtMob(m, rollDamage(cur()) * game.power() * e.mult * buff.dmg, self, false, { skill: '#c8e4ff' });
          if (m.state !== 'dead') {
            const sgn = (rx * fz0 - rz * fx0) >= 0 ? 1 : -1;
            m.knock.set(fx0 * e.knock + fz0 * sgn * 3, 0, fz0 * e.knock - fx0 * sgn * 3);
            if (e.stun && !m.boss) { m.state = 'recover'; m.timer = e.stun; dizzy(m, '#c8e4ff'); }
          }
        }
        dashTo(sx + fx0 * L, sz + fz0 * L, '#c8e4ff', 'bash');
        shieldWall(me.x, me.feet, me.z, me.yaw, '#9ad0ff');
        fx?.shock(V(me.x, me.feet + 0.3, me.z), '#c8e4ff', 3, 0.4);
        break;
      }
      case 'barrier': {
        game.addBarrier?.(game.maxHealth() * e.pct);
        shield = { t: Math.max(shield.t, 1.2), red: shield.red };
        barrierMax = Math.max(1, game.state?.barrier ?? 1); wallT = 0;
        const g = V(me.x, me.feet + 0.05, me.z);
        fx?.circle(g, 2.6, '#9ad0ff', 1, 2.5);
        fx?.pillar(g, '#9ad0ff', 1.8, 5, 0.7);
        fx?.shock(g, '#ffffff', 3.5, 0.5);
        fx?.emit(V(me.x, me.feet + 0.2, me.z), { n: 30, shape: 'star', color: '#bfe4ff', ring: 1.7, ringIn: 0.85, speed: 0.3, up: 1, rise: 2, gravity: -0.5, life: 1, size: 0.5 });
        break;
      }
      case 'summon': summonBastion(e.time, e.mult); break;
      case 'reveal': {
        const t = target ?? aimed;
        if (t) { hud.toast(`${t.def.name}: ${Math.max(0, Math.round(t.hp))}/${t.def.hp} de vida${t.boss ? ' · guardião' : ''}`, 'xp'); fx?.circle(V(t.pos.x, t.pos.y + 0.05, t.pos.z), 2.2, '#7fe0b0', 1.2, 2); fx?.emit(V(t.pos.x, t.pos.y + 3, t.pos.z), { n: 16, color: '#7fe0b0', speed: 0.5, up: -1, gravity: 3, life: 1, size: 0.8 }); }
        else hud.toast('Nada na mira para analisar.', 'xp');
        break;
      }
    }
  }
  const t0ok = (m) => !(['dead', 'dormant', 'rise', 'gone', 'retreat', 'yield'].includes(m.state) || m.ally);
  // the Avanço de Escudo's crest: a glowing shield plane that pushes on ahead and leaves a wake
  const shieldMat = fx ? new THREE.MeshBasicMaterial({ map: fx.shieldTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }) : null;
  const shieldGeo = new THREE.PlaneGeometry(1.5, 1.7);
  const crests = [];
  function shieldWall(x, feet, z, yaw, color) {
    if (!shieldMat) return;
    const m = new THREE.Mesh(shieldGeo, shieldMat.clone());
    m.material.color.copy(new THREE.Color(color).multiplyScalar(2.2));
    m.rotation.y = yaw;
    m.renderOrder = 13;
    scene.add(m);
    crests.push({ m, x, feet, z, yaw, t: 0 });
    fx?.flash(V(x - Math.sin(yaw) * 1.2, feet + 1.1, z - Math.cos(yaw) * 1.2), color, 2, 0.15);
  }
  function updateCrests(dt) {
    for (let i = crests.length - 1; i >= 0; i--) {
      const c = crests[i];
      c.t += dt;
      const f = c.t / 0.45, d = 1.1 + c.t * 3;
      c.m.position.set(c.x - Math.sin(c.yaw) * d, c.feet + 1.1, c.z - Math.cos(c.yaw) * d);
      c.m.scale.setScalar(0.8 + 0.5 * Math.min(1, f * 3));
      c.m.material.opacity = Math.max(0, 1 - f) ** 1.3;
      if (f >= 1) { scene.remove(c.m); c.m.material.dispose(); crests.splice(i, 1); }
    }
  }
  // a quick slide to a point on the same floor: speed lines, a streak, dust kicked up behind
  function dashTo(nx, nz, color, style = 'dash') {
    const me = walker.state, fl = walker.floorAt(nx, nz, me.feet);
    if (Math.abs(fl - me.feet) > 1.5 || biomes.noGo.some((f) => f(nx, nz, fl))) return;
    const dx = nx - me.x, dz = nz - me.z, L = Math.hypot(dx, dz) || 1, dir = V(dx / L, 0, dz / L), side = V(-dir.z, 0, dir.x);
    fx?.streak(V(me.x, me.feet + 1, me.z), V(nx, fl + 1, nz), color, style === 'bash' ? 1.8 : 1.3, 0.4);
    const n = Math.min(12, Math.ceil(L / 0.9));
    for (let k = 0; k <= n; k++) {
      const f = k / n, px = me.x + dx * f, pz = me.z + dz * f, py = me.feet + (fl - me.feet) * f;
      // speed lines: long thin sparks along the run
      fx?.emit(V(px, py + 0.4 + Math.random() * 1.4, pz), { n: 2, shape: 'spark', color: '#ffffff', color2: color, vel: dir.clone().multiplyScalar(-14), gravity: 0, drag: 6, life: 0.25, size: 0.35, stretch: 0.2, jitter: 0.5 });
      // dust from the feet, thrown out to both sides like a wake
      if (k % 2 === 0) fx?.puffs(V(px, py + 0.15, pz), { n: 2, color: '#d8ccb0', dir: side.clone().multiplyScalar(k % 4 ? 1 : -1).addScaledVector(dir, -0.3), cone: 0.3, speed: style === 'bash' ? 4 : 2.5, up: 0.4, gravity: -0.2, life: 0.7, size: 1.5, endSize: 2 });
    }
    fx?.puffs(V(nx, fl + 0.2, nz), { n: 6, color: '#e0d4b8', speed: 3, up: 0.3, flat: true, life: 0.6, size: 1.6 });
    walker.teleport({ x: nx, z: nz, feet: fl, yaw: me.yaw, pitch: me.pitch });
  }
  // ---- the Bastião: a stone guardian that rises from the ground and fights for 10 s ----
  const summons = [];
  function buildBastion(color) {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const stone = new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.9, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#5e5a52', roughness: 0.95, flatShading: true });
    const moss = new THREE.MeshStandardMaterial({ color: '#5a7a3a', roughness: 1, flatShading: true });
    const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 });
    const add = (geo, mat, x, y, z, s = 1, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.setScalar(s); m.castShadow = true; parent.add(m); return m; };
    const rune = (parent, x, y, z, w, h, rz = 0) => { const r = add(new THREE.BoxGeometry(w, h, 0.05), glow, x, y, z, 1, parent); r.rotation.z = rz; r.castShadow = false; r.userData.hasOutline = true; return r; };
    add(new THREE.DodecahedronGeometry(0.9, 0), stone, 0, 1.7, 0).scale.set(1.25, 1.05, 0.95);
    add(new THREE.DodecahedronGeometry(0.55, 0), dark, 0, 1.05, 0).scale.set(1.3, 0.7, 1);
    add(new THREE.DodecahedronGeometry(0.5, 0), moss, 0, 2.55, -0.1).scale.set(1.6, 0.4, 1.1);
    // shoulder boulders and a crown of crystal
    for (const sd of [-1, 1]) add(new THREE.DodecahedronGeometry(0.42, 0), dark, sd * 1.0, 2.45, 0).scale.set(1.1, 0.85, 1);
    const head = add(new THREE.DodecahedronGeometry(0.42, 0), stone, 0, 2.78, 0.05);
    for (const sd of [-1, 0, 1]) { const c = add(new THREE.OctahedronGeometry(0.12, 0), glow, sd * 0.2, 3.18 - Math.abs(sd) * 0.08, 0.1); c.scale.set(0.8, 2, 0.8); c.rotation.z = -sd * 0.4; }
    const eyes = [-1, 1].map((sd) => add(new THREE.SphereGeometry(0.1, 8, 6), glow, sd * 0.16, 2.82, -0.34));
    // a glowing core and runes carved on the chest
    add(new THREE.OctahedronGeometry(0.24, 0), glow, 0, 1.85, -0.8);
    rune(g, -0.42, 1.95, -0.79, 0.06, 0.42, 0.5); rune(g, 0.42, 1.95, -0.79, 0.06, 0.42, -0.5);
    rune(g, 0, 1.45, -0.82, 0.5, 0.06);
    const arms = [-1, 1].map((sd) => {
      const pivot = new THREE.Group(); pivot.position.set(sd * 1.15, 2.2, 0); g.add(pivot);
      const a = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), stone); a.position.y = -0.45; a.scale.set(0.9, 1.4, 0.9); a.castShadow = true; pivot.add(a);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), dark); fist.position.y = -1.2; fist.castShadow = true; pivot.add(fist);
      rune(pivot, 0, -0.5, -0.38, 0.06, 0.5); rune(pivot, 0, -1.2, -0.44, 0.3, 0.06);
      return pivot;
    });
    for (const sd of [-1, 1]) add(new THREE.CylinderGeometry(0.3, 0.4, 0.95, 7), dark, sd * 0.45, 0.47, 0);
    toonify(g, { outline: true, thickness: 0.05 });
    return { root: g, arms, head, eyes, glow };
  }
  // the Bastião's meshes are built per cast: free them when it sinks away
  const disposeTree = (o) => o.traverse((c) => { if (c.isMesh && !c.userData.outline) { c.geometry.dispose(); [].concat(c.material).forEach((m) => m.dispose()); } });
  function summonBastion(time, mult) {
    const me = walker.state;
    const x = me.x - Math.sin(me.yaw) * 2.5, z = me.z - Math.cos(me.yaw) * 2.5, y = walker.floorAt(x, z, me.feet);
    const col = game.cls.color ?? '#ff8a5a';
    const b = buildBastion(col);
    b.root.position.set(x, y - 3.2, z);
    b.root.rotation.y = me.yaw;
    scene.add(b.root);
    summons.push({ ...b, pos: V(x, y, z), t: time, rise: 0, hitCd: 0.4, swing: 0, mult, arm: 0, color: col, landed: false });
    // the ground splits, a rune circle flares, rubble flies and dust rolls out
    const g = V(x, y, z);
    fx?.circle(g, 3.4, col, 1.6, 1.5);
    fx?.crack(g, 4.2, col, 3.2);
    fx?.pillar(g, col, 1.6, 8, 0.9);
    fx?.shock(V(x, y + 0.1, z), '#d8b07a', 5, 0.7, 0.35);
    fx?.debris(g, { n: 26, color: '#8a7458', speed: 5, up: 9, size: 0.22, life: 1.8 });
    fx?.puffs(V(x, y + 0.3, z), { n: 18, color: '#d0c0a0', speed: 4, up: 0.8, life: 1.3, size: 3, ring: 1.2 });
    feedback('large');
    hud.banner?.('Bastião Vivo', 'O guardião de pedra se ergue', 'Ele luta ao seu lado por 10 s', 'epic');
  }
  function updateSummons(dt) {
    const me = walker.state, tNow = performance.now();
    for (let i = summons.length - 1; i >= 0; i--) {
      const s = summons[i];
      s.t -= dt; s.rise = Math.min(1, s.rise + dt / 0.7); s.hitCd -= dt; s.swing = Math.max(0, s.swing - dt);
      const ground = walker.floorAt(s.pos.x, s.pos.z, s.pos.y + 1);
      if (s.t <= 0) {
        s.root.position.y -= dt * 4;                                   // sinks back into the ground
        s.glow.emissiveIntensity = Math.max(0, s.glow.emissiveIntensity - dt * 3);
        if (Math.random() < dt * 20) fx?.puffs(V(s.pos.x, ground + 0.2, s.pos.z), { n: 2, color: '#d0c0a0', speed: 2, up: 0.3, ring: 1, life: 0.8, size: 2 });
        if (s.root.position.y < ground - 3.5) { scene.remove(s.root); disposeTree(s.root); summons.splice(i, 1); fx?.debris(V(s.pos.x, ground, s.pos.z), { n: 12, color: '#8a7458', speed: 3, up: 5 }); fx?.puffs(V(s.pos.x, ground + 0.3, s.pos.z), { n: 10, color: '#d0c0a0', speed: 3, up: 0.6, life: 0.9, size: 2.4 }); fx?.crack(V(s.pos.x, ground, s.pos.z), 2.5, s.color, 1.5); }
        continue;
      }
      // rising: rubble and dust pour off it; a thump when it stands
      if (s.rise < 1 && Math.random() < dt * 30) { fx?.debris(V(s.pos.x, s.pos.y, s.pos.z), { n: 1, color: '#8a7458', speed: 2.5, up: 6, size: 0.16 }); fx?.puffs(V(s.pos.x, s.pos.y + 0.2, s.pos.z), { n: 1, color: '#d0c0a0', speed: 2.5, up: 0.4, ring: 1, life: 0.9, size: 2.2 }); }
      if (s.rise >= 1 && !s.landed) { s.landed = true; fx?.shock(V(s.pos.x, s.pos.y + 0.1, s.pos.z), s.color, 4, 0.5); fx?.puffs(V(s.pos.x, s.pos.y + 0.3, s.pos.z), { n: 10, color: '#d8ccb0', speed: 5, up: 0.3, flat: true, life: 0.8, size: 2 }); feedback('medium'); }
      // nearest creature around the explorer
      let foe = null, best = 26;
      for (const m of mobs) { if (!t0ok(m) || Math.abs(m.pos.y - me.feet) > 4) continue; const d = m.pos.distanceTo(s.pos); if (d < best && m.pos.distanceTo(V(me.x, me.feet, me.z)) < 30) { best = d; foe = m; } }
      const goal = foe ? foe.pos : V(me.x + 2, me.feet, me.z + 2);
      const dx = goal.x - s.pos.x, dz = goal.z - s.pos.z, dist = Math.hypot(dx, dz);
      const reach = foe ? 2 + foe.model.radius : 3;
      const walking = s.rise >= 1 && dist > reach;
      if (walking) { const st = Math.min(dist - reach, 9 * dt); s.pos.x += dx / dist * st; s.pos.z += dz / dist * st; }
      if (dist > 0.1) s.root.rotation.y = Math.atan2(-dx, -dz);
      s.pos.y = walker.floorAt(s.pos.x, s.pos.z, s.pos.y + 1);
      const stomp = Math.abs(Math.sin(tNow / 160));
      s.root.position.set(s.pos.x, s.rise < 1 ? s.pos.y - 3.2 * (1 - s.rise) ** 2 : s.pos.y + stomp * 0.1 * walking, s.pos.z);
      if (walking && stomp < 0.08 && Math.random() < 0.5) fx?.puffs(V(s.pos.x, s.pos.y + 0.1, s.pos.z), { n: 1, color: '#d8ccb0', speed: 1.5, up: 0.2, life: 0.5, size: 1.4 });
      if (foe && dist <= reach + 0.3 && s.hitCd <= 0 && s.rise >= 1) {
        s.hitCd = 0.75; s.swing = 0.42; s.arm = 1 - s.arm;
        s.foe = foe;
        // the fist lands a beat after the wind-up (the damage itself is applied now, as before)
        hurtMob(foe, rollDamage(cur()) * game.power() * s.mult, s.pos, false, { skill: game.cls.color });
        const fp = V(foe.pos.x, foe.pos.y, foe.pos.z);
        fx?.later(0.12, () => {
          fx?.shock(V(fp.x, fp.y + 0.12, fp.z), '#e8c88a', 2.8, 0.4, 0.35);
          fx?.ringPop(V(fp.x, fp.y + 1, fp.z), s.color, 2.2, 0.25);
          fx?.crack(fp, 1.6, s.color, 1.2);
          fx?.debris(fp, { n: 6, color: '#8a7458', speed: 4, up: 5, size: 0.14 });
          fx?.puffs(V(fp.x, fp.y + 0.2, fp.z), { n: 6, color: '#d8ccb0', speed: 3.5, up: 0.4, flat: true, life: 0.6, size: 1.8 });
          fx?.star(V(fp.x, fp.y + 1, fp.z), '#ffffff', 2.6, 0.12);
          feedback('medium');
        });
        sfx('hit');
      }
      // punch: wind back and up (anticipation), then smash forward and down, with a lean
      const k = s.swing > 0 ? 1 - s.swing / 0.42 : 1;
      const wind = k < 0.3 ? easeIO(k / 0.3) : 1 - easeIO(Math.min(1, (k - 0.3) / 0.25)) * 1.0;
      const smash = k < 0.3 ? 0 : k < 0.55 ? easeIO((k - 0.3) / 0.25) : 1 - (k - 0.55) / 0.45;
      const idle = Math.sin(tNow / 300) * 0.1;
      const punchArm = s.arms[s.arm], other = s.arms[1 - s.arm];
      if (s.swing > 0) {
        punchArm.rotation.x = wind * 0.9 - smash * 1.9;
        other.rotation.x = -idle * 0.5 + smash * 0.4;
        s.root.rotation.x = -wind * 0.12 + smash * 0.22;
      } else {
        s.arms[0].rotation.x = idle + (walking ? Math.sin(tNow / 160) * 0.35 : 0);
        s.arms[1].rotation.x = -idle - (walking ? Math.sin(tNow / 160) * 0.35 : 0);
        s.root.rotation.x *= Math.exp(-10 * dt);
      }
      s.glow.emissiveIntensity = 1.8 + Math.sin(tNow / 220) * 0.6 + smash * 1.5;
      s.head.rotation.y = Math.sin(tNow / 700) * 0.15;
    }
  }
  const easeBackC = (x) => { const c = 1.9; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
  let lastShieldColor = '#9ad0ff';
  const castColor = () => lastShieldColor;
  const easeIO = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
  function useAbility(slot) {
    if (game.busy || walker.state.flying) return;
    const cls = game.cls;
    const a = slot === 4 ? cls.ultimate : cls.abilities[slot];
    if (!a || cds[slot] > 0) return;
    if (!game.spendMana?.(a.mana ?? (slot === 4 ? 50 : 20)) && game.spendMana) return;
    cds[slot] = a.cd * (cls.id === 'mago' ? 0.9 : 1);
    const target = findAim();
    castId = a.id;
    // a cast flash at the hands: every ability has a beat of anticipation
    fx?.star(V(walker.state.x, walker.state.feet + 1.3, walker.state.z), cls.color ?? '#ffffff', slot === 4 ? 3 : 1.8, 0.14);
    for (const e of a.fx) runEffect(e, target);
    castId = null;
    sfx('craft');
    hud.toast(`${a.name}!`, slot === 4 ? 'epic' : 'loot');
    if (slot === 4) { fx?.levelUp(V(walker.state.x, walker.state.feet + 0.2, walker.state.z)); feedback('heavy'); }
  }
  const ability = () => useAbility(4);       // R: the supreme ability
  // a different character (or a new one) starts without the last one's cooldowns and effects
  function resetCharacter() {
    for (const s of summons) { scene.remove(s.root); disposeTree(s.root); }
    summons.length = 0;
    cds.fill(0); shield = { t: 0, red: 0 }; buff = { t: 0, dmg: 1, plan: false }; invul = 0; readyCrit = 0; readyMult = 1;
    for (const t of traps) if (t.mesh) scene.remove(t.mesh);
    for (const m of mobs) m.burnT = 0;
    traps = [];
    dropCombo();
  }

  function dropCombo() { if (combo) { combo = 0; hud.combo(0); } }
  function attack() {
    if (attackCd > 0 || game.busy || walker.state.flying) return;
    const PLAYER = cur();
    attackCd = PLAYER.cooldown;
    sfx('swing');
    // melee chain: a cut down the middle, one from the left, one from the right (the third hits harder)
    chainStep = chainT > 0 ? (chainStep + 1) % 3 : 0;
    chainT = 0.95;
    chainMult = PLAYER.reach ? 1 : [1, 1.1, 1.6][chainStep];
    // swing toward the crosshair: the explorer turns to where the camera looks
    character.setHeading(walker.state.yaw);
    character.swing();
    const me = walker.state;
    const target = findAim();
    let showSlash = !PLAYER.reach;
    if (PLAYER.reach) {
      // ranged: a shot to the aimed creature, or straight ahead to the full reach
      const tip = V(me.x, me.feet + 1.5, me.z);
      camera.getWorldDirection(camDir);
      const end = target ? V(target.pos.x, target.pos.y + target.model.height * 0.5, target.pos.z) : camera.position.clone().addScaledVector(camDir, PLAYER.reach);
      if (gmOn) fireBeam(tip, end);
      else {
        const col = PLAYER.color ?? clsColor();
        fx?.star(tip.clone().addScaledVector(V(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)), 0.6), col, 1.2, 0.08);
        launch(game.cls.id === 'arqueiro' ? 'arrow' : 'bolt', tip, end, col, 0, target ? {} : { impact: () => {} });
      }
      if (target && target.pos.distanceTo(V(me.x, me.feet, me.z)) > PLAYER.range + target.model.radius) {
        strike(target, PLAYER, V(me.x, me.feet, me.z));
        return;
      }
      showSlash = !!target;
    }
    const heading = walker.state.yaw;
    const fwd = V(-Math.sin(heading), 0, -Math.cos(heading));
    const sc = PLAYER.range / 2.6, cut = CUTS[chainStep], tint = clsColor();
    if (showSlash) {
      // the vertical cut is drawn as a crescent facing the camera (seen from behind, a cut in the
      // plane of the view would be a line); the other two sweep around the explorer
      const at = V(me.x, me.feet + cut.y, me.z).addScaledVector(fwd, (cut.ahead ?? 0) * sc).addScaledVector(V(-fwd.z, 0, fwd.x), -(cut.side ?? 0) * sc);
      fx?.slash({ pos: at, yaw: heading + (cut.tilt ?? 0), roll: cut.roll, face: cut.face, from: cut.from, to: cut.to, r0: cut.r0 * sc, r1: cut.r1 * sc, color: tint, core: PLAYER.color ?? '#fff2c8', dur: cut.dur, fade: chainStep === 2 ? 0.22 : 0.16 });
      if (onFire()) fx?.fire.slash({ pos: at.clone(), yaw: heading + (cut.tilt ?? 0), roll: cut.roll, face: cut.face, from: cut.from, to: cut.to, r0: cut.r0 * sc, r1: cut.r1 * sc, dur: cut.dur * 1.2, fade: chainStep === 2 ? 0.38 : 0.28, stage: stageNow() });
      // a faint second ribbon just behind the first gives the blade some thickness
      fx?.slash({ pos: at.clone().setY(at.y - 0.06), yaw: heading + (cut.tilt ?? 0), roll: cut.roll + 0.08, face: cut.face, from: cut.from + 0.1, to: cut.to + 0.1, r0: cut.r0 * sc, r1: cut.r1 * sc * 0.92, color: tint, core: tint, dur: cut.dur * 1.15, fade: 0.14, len: 0.45 });
    }
    if (!PLAYER.reach && chainStep === 2) {
      // the finisher hits the ground: a shockwave, a crack, dust and sparks
      const tip = V(me.x - Math.sin(heading) * 1.8, me.feet + 1, me.z - Math.cos(heading) * 1.8);
      const g = V(tip.x, walker.floorAt(tip.x, tip.z, me.feet), tip.z);
      if (onFire()) { const st = stageNow(); inferno(g, 1.7 + st * 0.2, 2.5 + st * 0.5, 7); fx?.later(cut.dur, () => fx.fire.burst(g, { radius: 2.2 + st * 0.3, stage: st })); }
      fx?.later(cut.dur * 0.8, () => {
        fx?.shock(V(g.x, g.y + 0.12, g.z), PLAYER.color ?? '#fff2c8', 2.8 * sc, 0.4, 0.35);
        fx?.crack(g, 1.6 * sc, tint, 1.1);
        fx?.emit(V(g.x, g.y + 0.3, g.z), { n: 22, shape: 'spark', color: '#ffffff', color2: tint, speed: 10, up: 3, gravity: 14, life: 0.4, size: 0.5, dir: fwd, cone: 1 });
        fx?.puffs(V(g.x, g.y + 0.2, g.z), { n: 8, color: '#e0d4b8', speed: 3.5, up: 0.3, flat: true, life: 0.6, size: 1.6 });
        fx?.debris(g, { n: 5, color: '#8a7458', speed: 3, up: 5, size: 0.1, life: 1 });
      });
      sfx('hit');
    }
    const from = V(me.x, me.feet, me.z);
    const hits = [];
    for (const m of mobs) {
      if (['dead', 'dormant', 'rise', 'yield', 'gone', 'retreat'].includes(m.state) || m.ally) continue;
      const d = V(m.pos.x - me.x, 0, m.pos.z - me.z);
      const dist = d.length();
      if (dist > PLAYER.range + m.model.radius || Math.abs(m.pos.y - me.feet) > 3) continue;
      if (dist > 0.6 && d.normalize().dot(fwd) < PLAYER.cone) continue;
      hits.push(m);
    }
    if (hits.length && !PLAYER.reach && chainStep === 2) feedback('heavy');   // a longer stop on the finisher
    for (const m of hits) strike(m, PLAYER, from);
  }

  const now = () => performance.now() / 1000;

  // ---------- Game Master powers (used by gm.js) ----------
  const ringFx = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  scene.add(ringFx);
  let ringFxT = 0, ringFxR = 1;
  function pulse(color, radius) {
    const me = walker.state;
    ringFx.material.color.set(color);
    ringFx.position.set(me.x, me.feet + 0.2, me.z);
    ringFxT = 0.6; ringFxR = radius;
  }
  function nearby(radius) {
    const me = walker.state;
    return mobs.filter((m) => m.state !== 'dead' && m.state !== 'dormant' && Math.hypot(m.pos.x - me.x, m.pos.z - me.z) < radius && Math.abs(m.pos.y - me.feet) < 8);
  }
  const gm = {
    setWeapon(id) { gmOn = id === 'gm'; character.setWeapon(gmOn ? 'gm' : 'cajado'); },
    ability,
    get weapon() { return cur(); },
    // Onda de Seiva: everything within the radius falls
    wave(radius = 18) {
      const me = walker.state, from = V(me.x, me.feet, me.z);
      const hit = nearby(radius);
      hit.forEach((m) => hurtMob(m, m.hp + 1, from));
      pulse('#9dffcf', radius);
      feedback('large');
      return hit.length;
    },
    // Acalmar: creatures stop hunting and go home for a while (the base of 'negotiate')
    calm(radius = 25, seconds = 30) {
      const hit = nearby(radius);
      for (const m of hit) { m.calmUntil = now() + seconds; if (!m.boss || m.state !== 'lurk') { m.state = 'return'; } }
      lane.visible = ring.visible = false;
      hud.boss(null);
      pulse('#7fd4ff', radius);
      return hit.length;
    },
    // Invocar: any creature or boss, a few metres in front of the explorer, on the current level
    summon(type) {
      const me = walker.state, r = Math.hypot(me.x, me.z);
      const here = levelOf(me.feet, r);
      if (!here) return null;
      const heading = me.yaw; // where the crosshair looks
      const x = me.x - Math.sin(heading) * 8, z = me.z - Math.cos(heading) * 8;
      const m = spawn(type, here.id, x, z, { temp: true, boss: CREATURES[type].boss ? 'gm' : undefined, state: 'chase' });
      m.yaw = heading + Math.PI;
      if (CREATURES[type].boss) hud.boss(CREATURES[type].name, 1);
      return m;
    },
    reviveBosses() {
      for (const b of Object.values(bosses)) { b.state = 'dormant'; b.hp = b.def.hp; b.pos.copy(b.home); b.model.root.visible = false; b.model.root.scale.setScalar(1); b.summoned = false; b.yielded = false; b.ally = false; }
      resetBosses();
    },
    clearSummons() {
      for (let i = mobs.length - 1; i >= 0; i--) if (mobs[i].temp) { scene.remove(mobs[i].model.root); mobs.splice(i, 1); }
      hud.boss(null);
    },
    creatures: Object.entries(CREATURES).map(([id, c]) => ({ id, name: c.name, boss: !!c.boss })),
  };

  // ---------- creature brains ----------
  const toPlayer = new THREE.Vector3();
  function face(m, x, z, dt, rate = 8) {
    const want = Math.atan2(-(x - m.pos.x), -(z - m.pos.z));
    const d = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
    m.yaw += d * (1 - Math.exp(-rate * dt));
  }
  function move(m, dx, dz, speed, dt) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-4) return 0;
    const step = Math.min(l, speed * dt * (m.slowMul ?? 1));
    const nx = m.pos.x + (dx / l) * step, nz = m.pos.z + (dz / l) * step;
    const y = groundAt(m.biome, nx, nz);
    if (m.biome === 'fora' ? Math.hypot(nx, nz) < 150 || Math.abs(y) > 3 : Math.hypot(nx, nz) > DISK_R - 3 || y < m.level - 0.6) return 0;   // edge, water, lava, trunk
    m.pos.set(nx, y, nz);
    return step / dt;
  }

  function think(m, dt, me, sameLevel) {
    const dx = me.x - m.pos.x, dz = me.z - m.pos.z, dist = Math.hypot(dx, dz);
    const homeD = Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z);
    const def = m.def;
    let speed = 0, windup = 0;
    m.timer -= dt;
    m.cooldown -= dt;
    m.specialCd -= dt;
    switch (m.state) {
      case 'idle': {
        if (!m.wander || m.timer <= 0) {
          const a = rand() * 6.28, r = rand() * 7;
          m.wander = V(m.home.x + Math.cos(a) * r, 0, m.home.z + Math.sin(a) * r);
          m.timer = 2 + rand() * 4;
        }
        face(m, m.wander.x, m.wander.z, dt, 3);
        speed = move(m, m.wander.x - m.pos.x, m.wander.z - m.pos.z, def.speed * 0.3, dt);
        if (!m.ally && m.sense && sameLevel && dist < CHASE_IN && !(m.calmUntil > now())) { m.state = 'alert'; m.timer = 0.35; }
        break;
      }
      case 'alert':
        face(m, me.x, me.z, dt);
        if (m.timer <= 0) m.state = 'chase';
        break;
      case 'chase': {
        if (!sameLevel || dist > (m.boss ? BOSS_LEASH : CHASE_OUT) || homeD > (m.boss ? BOSS_LEASH : LEASH)) { m.state = 'return'; break; }
        face(m, me.x, me.z, dt);
        const reach = def.range + m.model.radius * 0.5;
        if (m.boss && m.specialCd <= 0) {
          if (m.hp < def.hp * 0.5 && rand() < 0.5) { m.state = 'slamWind'; m.timer = 1.2; ring.visible = true; m.specialCd = 7; break; }
          if (dist > 5 && dist < 18 && !rulesOf(m).stationary) { m.state = 'chargeWind'; m.timer = 0.9; m.lock = V(dx / dist, 0, dz / dist); lane.visible = true; m.specialCd = 6; break; }
        }
        // reinforcements while the boss's mechanic allows (the Matriarca's pack while the ice stands)
        const sm = rulesOf(m).summon;
        if (sm) {
          m.summonT = (m.summonT ?? 4) - dt;
          const alive = mobs.filter((x) => x.temp && x.callerId === m.boss && x.state !== 'dead').length;
          if (m.summonT <= 0 && alive < sm.max) {
            m.summonT = sm.every;
            const s2 = spawn(sm.type, m.biome, m.pos.x + (rand() - 0.5) * 8, m.pos.z + (rand() - 0.5) * 8, { temp: true, callerId: m.boss, state: 'chase' });
            s2.sense = true;
            hud.toast(`${def.name} chama reforços!`);
          }
        }
        if (dist < reach && m.cooldown <= 0) { m.state = 'windup'; m.timer = m.boss ? 0.7 : 0.5; break; }
        const stop = def.range * 0.8 + m.model.radius * 0.5;
        if (dist > stop && !rulesOf(m).stationary) speed = move(m, dx, dz, def.speed, dt);
        break;
      }
      case 'windup':
        face(m, me.x, me.z, dt, 4);
        windup = 1 - Math.max(0, m.timer) / (m.boss ? 0.7 : 0.5);
        m.flash = Math.max(m.flash, 0.25 * windup);            // glow before the bite: the tell
        if (m.timer <= 0) {
          const fwd = V(-Math.sin(m.yaw), 0, -Math.cos(m.yaw));
          const d = V(dx, 0, dz);
          if (sameLevel && dist < def.range + m.model.radius * 0.5 + 0.6 && (dist < 1 || d.normalize().dot(fwd) > 0.3)) hurtPlayer(def.damage);
          m.state = 'recover'; m.timer = m.boss ? 0.8 : 0.6; m.cooldown = m.boss ? 0.6 : 1.2;
        }
        break;
      case 'recover':
        if (m.timer <= 0) m.state = 'chase';
        break;
      case 'chargeWind': {
        windup = 1;
        lane.position.copy(m.pos).setY(m.pos.y + 0.08);
        lane.rotation.y = Math.atan2(-m.lock.x, -m.lock.z);
        lane.scale.set(1, 1, 18);
        face(m, m.pos.x + m.lock.x, m.pos.z + m.lock.z, dt, 10);
        if (m.timer <= 0) { m.state = 'charge'; m.timer = 1.1; m.hitDone = false; lane.visible = false; }
        break;
      }
      case 'charge':
        speed = move(m, m.lock.x, m.lock.z, 16, dt);
        if (!m.hitDone && sameLevel && dist < m.model.radius + 1) { m.hitDone = true; hurtPlayer(Math.round(def.damage * 1.5)); }
        if (m.timer <= 0 || speed === 0) { m.state = 'recover'; m.timer = 1.2; }
        break;
      case 'slamWind': {
        const k = 1 - Math.max(0, m.timer) / 1.2;
        ring.position.copy(m.pos).setY(m.pos.y + 0.1);
        ring.scale.setScalar(7 * k);
        windup = k;
        if (m.timer <= 0) {
          ring.visible = false;
          if (sameLevel && dist < 7 + 0.4) hurtPlayer(Math.round(def.damage * 1.8));
          feedback('large');
          m.state = 'recover'; m.timer = 1.4;
        }
        break;
      }
      case 'return':
        if (m.boss) lane.visible = ring.visible = false;
        face(m, m.home.x, m.home.z, dt);
        speed = move(m, m.home.x - m.pos.x, m.home.z - m.pos.z, def.speed, dt);
        m.hp = Math.min(def.hp, m.hp + def.hp * 0.1 * dt);
        if (m.boss) hud.boss(null);
        if (homeD < 2) { m.state = m.boss ? 'lurk' : 'idle'; m.timer = 1; }
        if (sameLevel && dist < CHASE_IN * 0.7 && homeD < (m.boss ? BOSS_LEASH : LEASH) * 0.6 && !(m.calmUntil > now())) m.state = 'chase';
        break;
      case 'yield':                                          // kneeling, waiting for the choice
        windup = 1;
        break;
      case 'retreat':                                        // spared: goes back into its lair and vanishes
        face(m, m.home.x, m.home.z, dt);
        speed = move(m, m.home.x - m.pos.x, m.home.z - m.pos.z, def.speed * 0.6, dt);
        if (homeD < 2) { m.state = 'gone'; m.model.root.visible = false; }
        break;
      case 'lurk':                                           // a boss back home, waiting
        m.hp = Math.min(def.hp, m.hp + def.hp * 0.2 * dt);
        if (sameLevel && dist < 16) { m.state = 'chase'; hud.boss(def.name, m.hp / def.hp); }
        break;
      default: break;
    }
    const regen = rulesOf(m).regen;
    if (regen && m.state !== 'yield' && m.state !== 'dead') m.hp = Math.min(def.hp, m.hp + def.hp * regen * dt);
    // knockback (eased out), separation from the explorer
    if (m.knock.lengthSq() > 0.01) {
      move(m, m.knock.x, m.knock.z, m.knock.length(), dt);
      m.knock.multiplyScalar(Math.exp(-10 * dt));
    }
    return { speed, windup };
  }

  // ---------- boss triggers from the story ----------
  function wake(id) {
    const b = bosses[id];
    if (!b || b.state !== 'dormant') return;
    b.state = 'rise';
    b.timer = 1.6;
    b.model.root.visible = true;
    const info = game.bossList.find((x) => x.id === id);
    hud.banner(info?.kind === 'sub' ? 'Subchefe' : 'Guardião do andar', b.def.name,
      game.bossTier(id) > cur().tier ? 'Sua arma é fraca demais: crie a arma deste andar na bancada' : 'Ataque, encadeie golpes e esquive do que brilhar em vermelho', 'boss');
    sfx('boss');
    feedback('large');
  }
  // what the player chose for a yielded boss
  function applyOutcome(id, how) {
    const b = bosses[id];
    if (!b) return;
    hud.boss(null);
    if (how === 'destruir') { if (b.state !== 'dead') { b.state = 'chase'; b.yielded = true; die(b); } return; }
    b.yielded = true;
    b.hp = b.def.hp;
    if (how === 'poupar') { b.state = 'retreat'; return; }
    // restored or negotiated: it stays as a guardian that no longer fights the explorer
    b.ally = true;
    b.state = 'idle';
    b.model.root.visible = true;
  }
  game.onBossOutcome(applyOutcome);
  // ambushes: a few creatures of the floor around a quest spot; done() when all have fallen
  const ambushes = [];
  game.setAmbushHook?.((biome, pos, n, done) => {
    const types = (FAUNA[biome] ?? []).map(([t]) => t);
    const pool = types.length ? types : (FAUNA.raizes ?? []).map(([t]) => t);
    const group = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + 0.6, x = pos.x + Math.cos(a) * 5, z = pos.z + Math.sin(a) * 5;
      const m = spawn(pool[k % pool.length], biome, x, z, { temp: true, ambush: true, state: 'chase' });
      m.sense = true;
      group.push(m);
    }
    ambushes.push({ group, done });
  });
  // hunting objectives point at the nearest living creature of that place (never the camp)
  game.setMobFinder((biome) => {
    const me = walker.state;
    let best = null, bd = Infinity;
    for (const m of mobs) {
      if (m.boss || m.temp || m.biome !== biome || ['dead', 'dormant'].includes(m.state)) continue;
      const d = Math.hypot(m.pos.x - me.x, m.pos.z - me.z);
      if (d < bd) { bd = d; best = m; }
    }
    return best ? best.pos.clone().setY(best.pos.y + 1) : null;
  });
  // a saved game: put each resolved boss where the player's choice left it
  function syncBossesWithStory() {
    for (const [id, b] of Object.entries(bosses)) {
      const how = game.bossChoice(id);
      if (!how) continue;
      if (how === 'destruir') { b.state = 'dead'; b.model.root.visible = false; }
      else if (how === 'poupar') { b.state = 'gone'; b.model.root.visible = false; }
      else { b.ally = true; b.state = 'idle'; b.pos.copy(b.home); b.model.root.visible = true; }
      b.yielded = true;
    }
  }

  function resetBosses() {
    for (const b of Object.values(bosses)) {
      if (b.state === 'dead' || b.state === 'gone' || b.ally || game.bossChoice(b.boss)) continue;
      b.yielded = false;
      b.hp = b.def.hp;
      b.pos.copy(b.home);
      b.state = game.bossAwake(b.boss) ? 'lurk' : 'dormant';
      b.model.root.visible = b.state !== 'dormant';
      b.summoned = false;
    }
    for (let i = mobs.length - 1; i >= 0; i--) if (mobs[i].temp) { scene.remove(mobs[i].model.root); mobs.splice(i, 1); }
    lane.visible = ring.visible = false;
    hud.boss(null);
  }

  // ---------- per frame ----------
  let senseTimer = 0;
  function update(dt, t) {
    const now = performance.now() / 1000;
    const sim = now < stopUntil ? dt * 0.05 : dt;           // hit-stop slows combat only
    attackCd -= dt;
    hud.skills(game.cls, cds, game.state?.mana ?? Infinity);
    shield.t -= dt; buff.t -= dt; if (buff.t <= 0) { buff.dmg = 1; buff.plan = false; } invul -= dt;
    for (let i = 0; i < cds.length; i++) cds[i] = Math.max(0, cds[i] - dt);
    traps = traps.filter((t) => {
      t.t -= dt;
      if (t.fire) return t.t > 0;                               // fx_fire.js draws and clears it
      if (t.t > 0) {
        // the runes turn and breathe; sparks crawl along the rim; they flicker out at the end
        t.mesh.rotation.y += dt * 0.6;
        if (t.mesh.material) t.mesh.material.opacity = (0.65 + Math.sin(performance.now() / 150) * 0.2) * (t.t < 0.6 ? (Math.sin(t.t * 40) > 0 ? 1 : 0.3) : 1);
        if (Math.random() < dt * 8) fx?.emit(V(t.pos.x, t.pos.y + 0.15, t.pos.z), { n: 1, shape: 'star', color: game.cls.color ?? '#b0e07a', ring: t.r, ringIn: 0.85, speed: 0.2, up: 0.8, gravity: -0.5, life: 0.7, size: 0.4 });
        return true;
      }
      scene.remove(t.mesh); t.mesh.material?.dispose();
      fx?.emit(V(t.pos.x, t.pos.y + 0.2, t.pos.z), { n: 14, color: game.cls.color ?? '#b0e07a', ring: t.r, speed: 0.4, up: 1, gravity: -1, life: 0.6, size: 0.8 });
      return false;
    });
    updateCrests(dt);
    for (let i = shots.length - 1; i >= 0; i--) {
      const sh = shots[i];
      sh.t += dt;
      const k = Math.min(1, sh.t / sh.dur);
      sh.mesh.position.lerpVectors(sh.from, sh.to, k);
      if (sh.arc) sh.mesh.position.y += Math.sin(k * Math.PI) * sh.arc;
      if (sh.kind === 'rock') { sh.mesh.rotation.x += dt * 12; sh.mesh.rotation.z += dt * 7; }
      else if (sh.kind === 'arrow') sh.mesh.lookAt(sh.to);
      else sh.mesh.scale.setScalar(1 + Math.sin(sh.t * 40) * 0.12);
      shotTrail(sh, dt);
      if (k >= 1) {
        shotImpact(sh);
        scene.remove(sh.mesh);
        if (sh.mesh.material !== rockMat && sh.mesh.material !== shaftMat) sh.mesh.material.dispose();
        sh.mesh.children.forEach((c) => c.material.dispose());
        shots.splice(i, 1);
      }
    }
    const mp = walker.state;
    const tn = performance.now() / 1000;
    // Muralha: the hex dome stands while the barrier lasts, flickers when struck, cracks as it
    // drains and shatters when it breaks
    const bar = game.state?.barrier ?? 0;
    if (wall) {
      if (bar > 0) {
        if (barrierMax <= 0) barrierMax = bar;
        wallT += dt;
        if (bar < barrierPrev - 0.01) { wallHitT = 0.2; fx?.emit(V(mp.x, mp.feet + 1.2, mp.z), { n: 8, shape: 'spark', color: '#ffffff', color2: '#9ad0ff', speed: 6, up: 1, gravity: 6, life: 0.3, size: 0.4, jitter: 0.8 }); }
        wallHitT = Math.max(0, wallHitT - dt);
        wall.mesh.visible = true;
        wall.mesh.scale.setScalar(1.75 * easeBackC(Math.min(1, wallT / 0.3)));
        wall.set(V(mp.x, mp.feet + 0.7, mp.z), { alpha: 0.9 + wallHitT * 4, crack: Math.min(0.9, 1 - bar / barrierMax), t: tn });
      } else {
        if (barrierPrev > 0 && wall.mesh.visible) fx?.shatter(V(mp.x, mp.feet + 1, mp.z), '#9ad0ff', 1.75);
        wall.mesh.visible = false; barrierMax = 0; wallT = 0;
      }
    }
    barrierPrev = bar;
    if (bubble) {
      bubble.mesh.visible = shield.t > 0 && !(bar > 0);
      if (bubble.mesh.visible) {
        bubbleT += dt;
        bubble.mesh.scale.setScalar(1.35 * easeBackC(Math.min(1, bubbleT / 0.25)) * (1 + Math.sin(tn * 6) * 0.02));
        bubble.set(V(mp.x, mp.feet + 0.95, mp.z), { alpha: shield.t < 0.5 ? shield.t * 2 * 0.8 : 0.8, t: tn, color: castColor() });
      } else bubbleT = 0;
    }
    if (aura) {
      aura.visible = buff.t > 0;
      if (aura.visible) {
        aura.position.set(mp.x, mp.feet + 0.1, mp.z); aura.rotation.y += dt * 1.6;
        aura.scale.setScalar(1.4 * (1 + Math.sin(tn * 5) * 0.06));
        aura.material.opacity = buff.t < 0.6 ? buff.t / 0.6 : 1;
        auraEmit -= dt;
        if (auraEmit <= 0) { auraEmit = 0.08; fx?.emit(V(mp.x, mp.feet + 0.2, mp.z), { n: 1, color: clsColor(), ring: 1.3, ringIn: 0.7, speed: 0.2, up: 0.5, rise: 1.5, gravity: -1, life: 0.9, size: 0.7 }); }
      }
    }
    for (const m of mobs) { m.slowMul = 1; if (m.markT > 0) m.markT -= dt; }
    for (const m of mobs) {
      if (!(m.burnT > 0)) continue;
      if (!canBurn(m)) { m.burnT = 0; continue; }
      m.burnT -= dt; m.burnAcc = (m.burnAcc ?? 0) + dt;
      if (Math.random() < dt * 14) fx?.fire.lick(m.pos, m.model.height, m.model.radius, stageNow());
      if (m.burnAcc >= 0.5) { m.burnAcc = 0; burnTick(m, game.cls.burnDps ?? 5, m.pos); }
    }
    for (const tr of traps) for (const m of mobs) {
      if (tr.fire) {
        if (canBurn(m) && Math.hypot(m.pos.x - tr.pos.x, m.pos.z - tr.pos.z) < tr.r + m.model.radius * 0.5 && Math.abs(m.pos.y - tr.pos.y) < 3 && now >= (m.floorBurnAt ?? 0)) {
          m.floorBurnAt = now + 0.5;                              // overlapping fires do not add up
          ignite(m, 1);
          burnTick(m, tr.dps, tr.pos);
        }
        continue;
      }
      if (['dead', 'dormant', 'rise', 'gone', 'retreat'].includes(m.state) || m.ally) continue;
      if (m.pos.distanceTo(tr.pos) < tr.r) {
        m.slowMul = 1 - tr.slow;
        m.trapAcc = (m.trapAcc ?? 0) + dt;
        if (m.trapAcc >= 0.5 && !m.boss) { m.trapAcc = 0; hurtMob(m, tr.dps * 0.5 * game.power() * (1 + 0.28 * cur().tier), tr.pos, false, { quiet: true }); }
      }
    }
    comboT -= dt;
    updateSummons(dt);
    for (let i = ambushes.length - 1; i >= 0; i--) {
      const a = ambushes[i];
      if (a.group.every((m) => m.state === 'dead' || !mobs.includes(m))) { ambushes.splice(i, 1); a.done(); }
    }
    if (comboT <= 0 && combo) dropCombo();
    const me = walker.state;
    const r = Math.hypot(me.x, me.z);
    const here = levelOf(me.feet, r);

    // the story wakes the bosses when the explorer comes close at the right moment
    for (const [id, b] of Object.entries(bosses)) {
      if (b.state === 'dormant' && game.bossShouldWake(id) && here?.id === b.biome && Math.hypot(me.x - b.home.x, me.z - b.home.z) < 24) wake(id);
    }

    senseTimer -= dt;
    const sense = senseTimer <= 0;
    if (sense) senseTimer = 0.2;                             // perception at 5 Hz
    let fighting = null;
    for (const m of mobs) {
      const active = here && m.biome === here.id && Math.hypot(m.pos.x - me.x, m.pos.z - me.z) < 90;
      if (m.state === 'dead') {
        m.timer += dt;
        const k = Math.max(0, 1 - m.timer / 1.2);
        m.model.root.scale.setScalar(Math.max(k, 0.001));
        if (k === 0) m.model.root.visible = false;
        // creatures come back after 30 s at their home, unless the explorer is standing right there
        if (!m.boss && !m.temp && m.timer > 30 && Math.hypot(m.home.x - me.x, m.home.z - me.z) > 25) { m.hp = m.def.hp; m.pos.copy(m.home); m.state = 'idle'; m.model.root.visible = true; m.model.root.scale.setScalar(1); }
        continue;
      }
      if (m.state === 'dormant') continue;
      if (m.state === 'rise') {
        m.timer -= sim;
        const k = 1 - Math.max(0, m.timer) / 1.6;
        m.model.root.position.set(m.pos.x, m.pos.y - (1 - k) * m.model.height * 1.5, m.pos.z);
        m.model.root.rotation.y = m.yaw;
        if (m.timer <= 0) { m.state = 'chase'; hud.boss(m.def.name, 1); }
        continue;
      }
      if (!active || game.busy) {
        if (m.hitFlash > 0 || m.flash > 0 || m.squashT > 0) { m.flash = 0; m.hitFlash = 0; m.squashT = 0; m.model.flash(0); m.model.root.scale.set(1, 1, 1); }
        m.model.animate(sim, 0, 0); continue;
      }
      m.sense = sense;
      const sameLevel = Math.abs(me.feet - m.level) < 6;
      const { speed, windup } = think(m, sim, me, sameLevel);
      // keep a little space from the explorer and from each other
      const px = m.pos.x - me.x, pz = m.pos.z - me.z, pd = Math.hypot(px, pz), minD = m.model.radius + 0.5;
      if (pd < minD && pd > 1e-3) { m.pos.x = me.x + (px / pd) * minD; m.pos.z = me.z + (pz / pd) * minD; }
      m.flash = Math.max(0, m.flash - dt);
      m.hitFlash = Math.max(0, (m.hitFlash ?? 0) - dt);
      m.model.flash(m.hitFlash > 0 ? 1.5 : m.flash > 0 ? 0.6 : 0);
      // squash on a hit, springing back through a little stretch (visual only)
      m.squashT = Math.max(0, (m.squashT ?? 0) - dt);
      const sq = m.squashT > 0 ? Math.cos((1 - m.squashT / 0.24) * Math.PI * 2.5) * (m.squashT / 0.24) * (m.boss ? 0.1 : 0.22) : 0;
      m.model.root.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
      m.model.root.position.copy(m.pos);
      m.model.root.rotation.y = m.yaw;
      m.model.animate(sim, speed, windup);
      if (m.boss && !m.ally && !m.yielded && m.state !== 'lurk' && m.state !== 'return') fighting = m;
    }
    setBattle(!!fighting);
    if (fighting) hud.boss(fighting.def.name, Math.max(0, fighting.hp) / fighting.def.hp);
    else if (!game.busy) hud.boss(null);

    ringFxT -= dt;
    if (ringFxT > 0) { const k = 1 - ringFxT / 0.6; ringFx.scale.setScalar(Math.max(0.01, ringFxR * k)); ringFx.material.opacity = 0.8 * (1 - k); }
    else ringFx.material.opacity = 0;
    aimed = game.busy ? null : findAim();
    hud.aim(aimed ? { name: aimed.def.name, frac: Math.max(0, aimed.hp) / aimed.def.hp } : null, !!cur().reach);
    beamT -= dt;
    beam.material.opacity = Math.max(0, beamT / 0.18) * 0.9;
    beam.scale.x = beam.scale.y = 1 + 2 * Math.max(0, beamT / 0.18);
    chainT -= dt;
    // damage numbers float up and fade (projected to the screen)
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      n.t += dt;
      const p = n.pos.clone().setY(n.pos.y + n.t * 1.8 - n.t * n.t * 1.1).project(camera);
      const pop = 1 + (n.big - 1) * Math.max(0, 1 - n.t / 0.14) ** 2;    // pops in big, settles
      n.el.style.transform = `translate(${(p.x * 0.5 + 0.5) * innerWidth + n.dx * n.t}px, ${(-p.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%) scale(${pop.toFixed(3)})`;
      n.el.style.opacity = String(Math.max(0, Math.min(1, (0.9 - n.t) / 0.3)));
      n.el.hidden = p.z > 1;
      if (n.t > 0.9) { n.el.remove(); numbers.splice(i, 1); }
    }
  }

  // camera shake: trauma squared, summed sines, decays in real time (keeps decaying in hit-stop)
  function shake(dt) {
    if (trauma <= 0) return;
    trauma = Math.max(0, trauma - 1.4 * dt);
    shakeT += dt * 30;
    const s = trauma * trauma * shakeStrength;
    camera.position.x += 0.35 * s * Math.sin(shakeT * 1.7);
    camera.position.y += 0.25 * s * Math.sin(shakeT * 2.3);
    camera.rotation.z += 0.04 * s * Math.sin(shakeT * 1.1);
  }

  function dodge() {
    if (game.busy || !walker.dodge(game.cls.dodgeCd)) return;
    fx?.dodge(V(walker.state.x, walker.state.feet + 0.5, walker.state.z));
    character.roll();
    sfx('dodge');
  }
  return {
    dodge, ability, useAbility, resetCharacter,
    update, attack, shake, resetBosses, gm, syncBossesWithStory,
    kick: feedback,                       // camera shake + hit-stop by tier: small|medium|heavy|large
    debug: {
      mobs, bosses, wake, summons,
      killBoss(id) { const b = bosses[id]; if (b.state === 'dormant') wake(id); b.state = 'chase'; hurtMob(b, b.hp + 1, b.pos.clone().add(V(0, 0, 1))); },
      hurtMob,
    },
  };
}
