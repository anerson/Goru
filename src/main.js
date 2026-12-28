// Oliveira Colossal: entry point. Builds the world once, then runs one animation loop
// that either orbits the tree or walks (or flies) the player through it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createEnvironment, QUALITY } from './environment.js';
import { createTextures } from './textures.js';
import { addWind, windUniforms } from './wind.js';
import { buildTrunk } from './tree/trunk.js';
import { buildCanopy, singleLeafGeometry } from './tree/canopy.js';
import { buildWalkways } from './walkways.js';
import { buildLandscape } from './landscape.js';
import { buildBiomes } from './biomes/index.js';
import { createParticles } from './particles.js';
import { createWalker } from './player.js';
import { createInput } from './input.js';
import { createCharacter } from './character.js';
import { createGame } from './game/game.js';
import { createFx } from './fx.js';
import { createParty } from './party.js';
import { toonify } from './toon.js';
import { startAudio, toggleMute, isMuted, sfx } from './audio.js';
import { CLASSES as CLASSES_PLAN, APPEARANCE, DEFAULT_APPEARANCE, STYLES } from './game/campaign_data.js';
import { STAGES, RECIPES } from './game/campaign_data.js';
import { createHud } from './game/hud.js';
import { createCombat } from './game/combat.js';
import { createGM } from './game/gm.js';
import {
  TRUNK, ringR, strandR, strandTheta,
  RAMP, GALLERY, BIOMES, LOOKOUT, TOP_BRIDGES, ENTRANCES, APPROACH, ROUTES, DISK_R, levelBridges, junctionAngle,
  rampAt, rampStart,
} from './tree/layout.js';

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const env = createEnvironment($('scene'));
const { renderer, scene, camera } = env;
Object.assign(window, { renderer, scene }); // for the smoke check and console debugging

const ORBIT_HOME = { pos: new THREE.Vector3(1500, 650, 1150), target: new THREE.Vector3(0, 320, 0) };
const orbit = new OrbitControls(camera, renderer.domElement);
camera.position.copy(ORBIT_HOME.pos);
orbit.target.copy(ORBIT_HOME.target);
orbit.enableDamping = true;
orbit.autoRotate = !reduceMotion;
orbit.autoRotateSpeed = 0.25;
orbit.minDistance = 120;
orbit.maxDistance = 6000;
orbit.maxPolarAngle = THREE.MathUtils.degToRad(92);

let qualityIndex = coarse ? 0 : 1;
env.setQuality(QUALITY[qualityIndex]);
addEventListener('resize', env.resize);

let world = null;
let mode = 'orbit';
let windOn = true;
let windLevel = reduceMotion ? 0.3 : 1;

function buildWorld() {
  const tex = createTextures(renderer);
  const barkProps = { color: '#a89a88', map: tex.bark, normalMap: tex.barkNormal, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.93 };
  const mats = {
    bark: addWind(new THREE.MeshStandardMaterial(barkProps)),
    barkStatic: new THREE.MeshStandardMaterial(barkProps),
    leaf: addWind(new THREE.MeshStandardMaterial({ color: '#9aa48a', side: THREE.DoubleSide, roughness: 0.7 }), { flutter: true, silverBack: true }),
    olive: addWind(new THREE.MeshStandardMaterial({ roughness: 0.35 })),
    planks: new THREE.MeshStandardMaterial({ map: tex.planks, normalMap: tex.planksNormal, roughness: 0.85, side: THREE.DoubleSide }),
    wood: new THREE.MeshStandardMaterial({ color: '#5c4129', roughness: 0.8 }),
    woodDouble: new THREE.MeshStandardMaterial({ color: '#5c4129', roughness: 0.8, side: THREE.DoubleSide }),
    rope: new THREE.MeshStandardMaterial({ color: '#b59b6c', roughness: 1 }),
    trail: new THREE.MeshStandardMaterial({ map: tex.trail, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }),
    trailDirt: new THREE.MeshStandardMaterial({ map: tex.trail, color: '#c9b28c', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 }),
    trailSand: new THREE.MeshStandardMaterial({ map: tex.trail, color: '#f0c99a', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 }),
    trailSnow: new THREE.MeshStandardMaterial({ map: tex.trail, color: '#b9c6d9', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }),
    terrain: new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.terrainDetail, roughness: 0.95 }),
    slabUnder: new THREE.MeshStandardMaterial({ color: '#3a3326', map: tex.bark, roughness: 1, side: THREE.DoubleSide }),
    stone: new THREE.MeshStandardMaterial({ color: '#9b958a', roughness: 0.9 }),
    // walkable raised paths over lava: double-sided so the floor ray finds them from above
    basalt: new THREE.MeshStandardMaterial({ color: '#3a3330', roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }),
    ground: new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.groundDetail, roughness: 1 }),
  };
  tex.groundDetail.repeat.set(1400, 1400);

  const tree = new THREE.Group();
  tree.name = 'olive-tree';
  scene.add(tree);
  const trunk = buildTrunk(tree, mats.bark);
  const canopy = buildCanopy(tree, trunk, mats);
  canopy.setFoliage(QUALITY[qualityIndex].foliage);
  const paths = buildWalkways(scene, mats);
  buildLandscape(scene, mats);
  const biomes = buildBiomes(scene, mats);
  const updateParticles = createParticles(scene, singleLeafGeometry(), mats.leaf, canopy.tipPoints);
  const walker = createWalker({ walkables: paths.walkables.concat(biomes.walkables), rootMeshes: trunk.rootMeshes, rootSegs: trunk.rootSegs, noGo: biomes.noGo });
  const character = createCharacter();
  character.root.visible = false;
  scene.add(character.root);
  const hud = createHud($('hud'));
  const fx = createFx(scene, reduceMotion);
  const game = createGame({ scene, biomes, walker, hud, fx });
  // the seals: the walker cannot step through a locked floor's ramp or the trunk's mouth
  biomes.noGo.push((x, z, fl) => !!game.blockedAt(x, z, fl));
  // big trunks, rocks and crystals of every floor are solid too; any that would sit on top of
  // something you must reach (a villager, a bench, a quest object, a resource) is left out
  const reach = game.debug.items.filter((i) => i.radius > 0);
  let solidCount = 0;
  for (const [id, list] of Object.entries(biomes.obstacles ?? {})) {
    const y = id === 'fora' ? 0 : (BIOMES.find((b) => b.id === id)?.level ?? 0);
    for (const o of list) {
      if (reach.some((i) => Math.abs(i.pos.y - 1 - y) < 12 && Math.hypot(i.pos.x - o.x, i.pos.z - o.z) < o.r + 1.6)) continue;
      walker.addObstacle(o.x, o.z, o.r, y - 2, y + 25);
      solidCount++;
    }
  }
  window.__solidCount = solidCount;
  const combat = createCombat({ scene, camera, walker, character, biomes, game, hud, reduceMotion, fx });
  game.onFaint(() => combat.resetBosses());
  // crafted gear shows on the explorer: the weapon recolours the staff, the outfit the clothes
  game.onGear((w, o) => { character.setWeaponLook(w.look, w.tier); character.setOutfit(o?.look ?? null); });
  // the class's weapon in hand and the character's own look (chosen at creation)
  game.onIdentity((s) => {
    character.setAppearance({ ...s.appearance, hat: CLASSES_PLAN[s.cls]?.look.hat });
    character.setClass(s.cls);
    character.setStyle({ top: s.appearance.top, head: s.appearance.head, hair: s.appearance.hairStyle });
    toonify(character.root, { outline: true });      // new parts (class gear, clothes) join the cartoon look
  });

  $('sHeight').textContent = `${Math.round(canopy.maxY)} m`;
  $('sCrown').textContent = `${(canopy.crownR * 2 / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
  $('sPaths').textContent = `${((paths.totalLength + biomes.trailLength) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
  const gm = createGM({ root: $('gmPanel'), game, combat, hud, isJourney: () => journey && mode === 'walk' });
  // the cartoon look: banded light everywhere, an outline on every character
  toonify(scene);
  const people = [];
  scene.traverse((o) => { if (o.userData.character) people.push(o); });
  for (const o of people) toonify(o, { outline: true });
  return { walker, character, canopy, game, hud, combat, gm, fx, updateParticles, updateBiomes: biomes.update, paths: biomes.paths };
}

// ---------- places you can jump to ----------
const yawToward = (dx, dz) => Math.atan2(-dx, -dz);
const at = (r, a) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
// arriving on a level: just inside its first bridge, looking toward the middle
// arriving on a level: just inside its first bridge (or a trunk entrance on the ground),
// with the camera behind the explorer looking toward the landmark in the middle
const onLevel = (b) => () => {
  const a = b.level === 0 ? ENTRANCES[0] : levelBridges(b.level)[0];
  const p = at(b.level === 0 ? 88 : DISK_R - 6, a);
  return { ...p, feet: b.level + 0.5, yaw: yawToward(-p.x, -p.z), pitch: -0.18, label: `${Math.round(b.level)} m · ${b.name}` };
};
const PLACES = {
  fora() {
    const p = at(955, APPROACH.angle);
    return { ...p, feet: 0, yaw: yawToward(-p.x, -p.z), pitch: 0.05, label: 'Clareira de Aetherion' };
  },
  trilha() {
    const p = at(700, APPROACH.angle);
    return { ...p, feet: 0, yaw: yawToward(-p.x, -p.z), pitch: 0.2, label: 'Trilha de chegada' };
  },
  entrada() {
    const p = at(230, ENTRANCES[0]);
    return { ...p, feet: 0, yaw: yawToward(-p.x, -p.z), pitch: 0.05, label: 'Entrada entre as raízes' };
  },
  ...Object.fromEntries(BIOMES.map((b) => [b.id, onLevel(b)])),
  rampa() {
    const { a, y } = rampAt(0.62);
    const p = at(70, a);
    return { ...p, feet: y, yaw: yawToward(-Math.sin(a), Math.cos(a)) + 0.5, pitch: 0.1, label: `Rampa · ${Math.round(y)} m` };
  },
  mirante() {
    const a = TOP_BRIDGES[0], p = at(LOOKOUT.centre + 4, a);
    return { ...p, feet: RAMP.top, yaw: yawToward(Math.cos(a), Math.sin(a)), pitch: 0.05, label: `Mirante · ${Math.round(RAMP.top)} m` };
  },
};

function goTo(name) {
  // in the journey, the seals decide: you can only jump to floors you have unlocked
  const floorIdx = BIOMES.findIndex((b) => b.id === name);
  // the ramp and the lookout sit above every seal: only in free exploration (or for the GM)
  if (journey && (name === 'rampa' || name === 'mirante') && !world.gm?.on) { world.hud.toast('Durante a jornada, a rampa e o mirante só se alcançam a pé.', 'xp'); return; }
  if (journey && floorIdx >= 0 && world && floorIdx >= world.game.openFloors()) {
    world.hud.toast('Este andar está selado. Suba de nível e vença o guardião do andar anterior.', 'xp');
    return;
  }
  const spot = PLACES[name]();
  world.walker.teleport(spot); // hard cut: no smoothing to whip across the map
  $('place').textContent = spot.label;
  $('places').hidden = true;
  $('bPlaces').setAttribute('aria-expanded', 'false');
}
function enterWalk(name = 'trilha') {
  if (!world) return;
  mode = 'walk';
  orbit.enabled = false;
  world.character.root.visible = true;
  document.body.classList.add('walking');
  goTo(name);
}
function exitWalk() {
  mode = 'orbit';
  orbit.enabled = true;
  camera.position.copy(ORBIT_HOME.pos);
  orbit.target.copy(ORBIT_HOME.target);
  document.body.classList.remove('walking', 'journey');
  if (world) { world.character.root.visible = false; if (journey) world.game.save(); }
  journey = false;
  input.releaseLock();
  setFly(false);
}
function setFly(on) {
  if (!world) return;
  if (on && journey && !world.gm?.on) { world.hud.toast('Na jornada não se voa: suba pelas rampas e abra os selos.', 'xp'); return; }
  world.walker.setFlying(on);
  document.body.classList.toggle('flying', on);
}

const input = createInput(renderer.domElement, $('joy'), $('knob'), {
  isWalking: () => mode === 'walk',
  onLook: (dx, dy) => world?.walker.look(dx, dy),
});
addEventListener('keydown', (e) => {
  if (mode !== 'walk' || !world) return;
  const g = world.game, h = world.hud;
  if (journey && h.dialogueOpen) {
    // dialogue box: number keys pick a choice, Enter / Space / E continue
    const n = Number(e.key);
    if (n >= 1 && n <= 9) { h.pick(n - 1); e.preventDefault(); return; }
    if (['Enter', 'Space', 'KeyE'].includes(e.code) && !e.repeat) { h.pick(0); e.preventDefault(); return; }
  }
  if (e.repeat) return;
  if (e.code === 'KeyF' && world.gm?.on) setFly(!world.walker.state.flying);   // flying is a Game Master power only
  if (!journey) return;
  if (e.code === 'KeyE') g.interact();
  if (e.code === 'KeyJ' || (e.code === 'Space' && !world.walker.state.flying)) { world.combat.attack(); e.preventDefault(); }
  if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat) { world.combat.dodge(); e.preventDefault(); }
  if (e.code === 'KeyR' && !e.repeat && journey) { world.combat.useAbility(4); e.preventDefault(); }
  if (/^Digit[1-4]$/.test(e.code) && !e.repeat && journey) { world.combat.useAbility(Number(e.code.slice(-1)) - 1); e.preventDefault(); }
  if (e.code === 'KeyM' && !e.repeat) setMute(toggleMute());
  if (e.code === 'KeyQ') g.drink();
  if (e.code === 'KeyI') h.toggleBag();
});
// a quick click (or tap) without dragging attacks; a drag turns the camera
{
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || mode !== 'walk' || !journey || !world) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), held = performance.now() - down.t;
    if ((moved < 6 && held < 300) || document.pointerLockElement === renderer.domElement) world.combat.attack();
    down = null;
  });
}
// mouse wheel / trackpad pinch: move the third-person camera closer or further
renderer.domElement.addEventListener('wheel', (e) => {
  if (mode !== 'walk' || !world) return;
  e.preventDefault();
  world.walker.zoom(e.deltaY * 0.0015);
}, { passive: false });

// ---------- friends: the group panel, pings and the shared guardians ----------
let party = null;
function partyState() {
  const s = world.walker.state;
  return { ...world.game.partySnapshot(), x: s.x, z: s.z, feet: s.feet, yaw: s.yaw };
}
function renderParty(members, code) {
  $('partyIdle').hidden = !!code;
  $('partyIn').hidden = !code;
  if (!code) return;
  $('partyCodeText').textContent = code.replace(/^aeth-/, '');
  const list = $('partyList');
  list.innerHTML = '';
  for (const m of members) {
    const li = document.createElement('li');
    if (m.mine) li.className = 'me';
    const name = document.createElement('b');
    name.textContent = `${m.mine ? 'Você · ' : ''}${m.name ?? 'Alguém'}`;
    const info = document.createElement('small');
    info.textContent = `${CLASSES_NAME[m.cls] ?? ''} · nível ${m.level ?? 1} · ${m.place === 'fora' ? 'fora da árvore' : `andar ${(['fora', ...REGION_ORDER].indexOf(m.place))}`}${m.mine ? '' : ` · ${Math.round(m.dist ?? 0)} m`}`;
    const bar = document.createElement('div'); bar.className = 'bar'; bar.innerHTML = '<i></i>';
    bar.firstChild.style.width = `${Math.max(0, Math.min(100, m.hp ?? 0))}%`;
    li.append(name, info, bar);
    if (!m.mine && m.place === world.game.partySnapshot().place) {
      const go = document.createElement('button');
      go.type = 'button'; go.textContent = 'Ir até';
      go.onclick = () => {
        const f = [m.x, m.z, m.feet].every((v) => Number.isFinite(v) && Math.abs(v) < 2000) ? m : null;
        if (!f) return;
        if (world.game.blockedAt(f.x, f.z, f.feet)) { world.hud.toast('Seu amigo está além de um selo que você ainda não abriu.', 'xp'); return; }
        world.walker.teleport({ x: f.x + 2, z: f.z + 2, feet: f.feet, yaw: 0, pitch: -0.15 });
        $('party').hidden = true;
      };
      li.append(go);
    }
    list.append(li);
  }
}
const REGION_ORDER = BIOMES.map((b) => b.id);
function markPing(p) {
  const floor = world.walker.floorAt(p.x, p.z, world.walker.state.feet);
  world.fx.ring(V3(p.x, floor + 0.2, p.z), '#ffd76a', 5, 2.2);
  world.hud.toast(`${p.name} marcou um ponto`, 'xp');
  sfx('quest');
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
async function connectParty() {
  party = await createParty({
    scene, getState: partyState, walker: world.walker,
    onBoss: (id, how) => { world.game.remoteBoss(id, how); world.combat.syncBossesWithStory(); },
    onMembers: renderParty,
    onPing: markPing,
  });
  if (!party.available) return;
  world.party = party;
  world.game.onBossEvent((id, how) => party.bossDown(id, how));
  $('bParty').hidden = false;
}
function partyErr(msg) { $('partyErr').textContent = msg; $('partyErr').hidden = !msg; }
$('bParty').onclick = () => { const open = $('party').hidden; $('party').hidden = !open; $('bParty').setAttribute('aria-expanded', String(open)); };
$('partyClose').onclick = () => { $('party').hidden = true; $('bParty').setAttribute('aria-expanded', 'false'); };
$('partyNew').onclick = async () => {
  const code = Math.random().toString(36).slice(2, 8);
  try { partyErr(''); await party.join(code); } catch { partyErr('Não foi possível criar o grupo agora. Tente de novo.'); }
};
$('partyJoin').onclick = async () => {
  const code = $('partyCode').value.trim().toLowerCase();
  try { partyErr(''); await party.join(code); $('partyCode').value = ''; } catch { partyErr('Código inválido. Use letras e números (4 a 12).'); }
};
$('partyLeave').onclick = () => party.leave();
$('partyPing').onclick = () => pingHere();
$('partyCopy').onclick = () => { navigator.clipboard?.writeText($('partyCodeText').textContent).catch(() => {}); world.hud.toast('Código copiado', 'xp'); };
function pingHere() {
  if (!party?.code) return;
  const s = world.walker.state;
  party.ping({ x: s.x, z: s.z, name: world.game.state.name });
  markPing({ x: s.x, z: s.z, name: 'Você' });
}

// ---------- the objective marker: over its target, or an arrow on the edge of the screen ----------
const markerV = new THREE.Vector3();
function placeMarker() {
  const tp = world.game.targetPoint?.();
  if (!tp) { world.hud.marker(null); return; }
  markerV.set(tp.x, tp.y + 2.2, tp.z).project(camera);
  const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2;
  let sx = (markerV.x * 0.5 + 0.5) * W, sy = (-markerV.y * 0.5 + 0.5) * H;
  const behind = markerV.z > 1;
  const onScreen = !behind && sx > 40 && sx < W - 40 && sy > 90 && sy < H - 180;
  const dist = Math.hypot(tp.x - world.walker.state.x, tp.z - world.walker.state.z, tp.y - world.walker.state.feet);
  if (!onScreen) {
    let dx = sx - cx, dy = sy - cy;
    if (behind) { dx = -dx; dy = -dy; }
    const k = Math.min((W / 2 - 48) / (Math.abs(dx) || 1e-6), (H / 2 - 120) / (Math.abs(dy) || 1e-6));
    sx = cx + dx * k; sy = cy + dy * k;
    world.hud.marker(sx, sy, false, Math.atan2(dy, dx), dist);
  } else world.hud.marker(sx, sy, true, 0, dist);
}

// ---------- UI ----------
let journey = false;
// slot = which of the four characters (0-3); profile = a new character's name and class
function startJourney(slot, profile = null) {
  if (!world) return;
  startAudio();
  journey = true;
  document.body.classList.add('journey');
  $('slots').hidden = true;
  enterWalk('fora');
  world.hud.reset();
  world.game.start(slot, profile);
  world.combat.resetCharacter?.();
  setFly(false);
  world.game.setSeals(true);
  // a new character brings every boss back; a continued one puts them where its choices left them
  if (profile) world.combat.gm.reviveBosses(); else world.combat.resetBosses();
  world.combat.syncBossesWithStory();
}

// ---------- the four character slots (with the five classes of the manual) ----------
const CLASS_KEYS = ['fogo', 'guerreiro', 'mago', 'sabio', 'ladino', 'arqueiro'];
const CLASS_COLOR = { fogo: '#ff8a2a', guerreiro: '#ff8a5a', mago: '#9a8aff', sabio: '#7fe0b0', ladino: '#c0c0d0', arqueiro: '#b0e07a' };
let pickedClass = null;
function renderSlots() {
  const grid = $('slotGrid');
  grid.innerHTML = '';
  const profiles = world.game.profiles();
  profiles.forEach((p, n) => {
    const el = document.createElement('div');
    el.className = `slot ${p ? 'filled' : 'empty'}`;
    if (p) {
      el.innerHTML = `<b></b><small></small><div class="row"><button class="primary" type="button">Continuar</button><button type="button" data-del>Apagar</button></div>`;
      el.querySelector('b').textContent = `${p.name} · ${CLASSES_NAME[p.cls] ?? p.cls}`;
      el.querySelector('small').textContent = `Nível ${p.level} · ${p.place}${p.done ? ' · campanha concluída' : ''}`;
      el.querySelector('.primary').onclick = () => startJourney(n);
      el.querySelector('[data-del]').onclick = () => {
        if (!window.confirm(`Apagar ${p.name}? O progresso dessa vaga some.`)) return;
        world.game.deleteSlot(n); renderSlots();
      };
    } else {
      el.innerHTML = `<small>Vaga ${n + 1} livre</small><button class="primary" type="button">Criar personagem</button>`;
      el.querySelector('button').onclick = () => openNewCharacter(n);
    }
    grid.append(el);
  });
}
const CLASSES_NAME = { fogo: 'Fogo', guerreiro: 'Guerreiro', mago: 'Mago', sabio: 'Sábio', ladino: 'Ladino', arqueiro: 'Arqueiro' };
let newSlot = 0;
function openNewCharacter(n) {
  newSlot = n;
  pickedClass = null;
  pickedLook = { ...DEFAULT_APPEARANCE };
  lookTab = 'top';
  $('pName').value = '';
  renderLooks();
  $('pickTitle').textContent = `Novo personagem · vaga ${n + 1}`;
  $('classPick').hidden = false;
  $('slotGrid').hidden = true;
  $('slotsFoot').hidden = true;
  // the five classes: a compact row of icon buttons, the chosen one explained underneath
  const box = $('classes');
  box.innerHTML = '';
  const row = document.createElement('div');
  row.className = 'cls-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Classe');
  const info = document.createElement('div');
  info.className = 'cls-info';
  for (const k of CLASS_KEYS) {
    const c = CLASSES_PLAN[k];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cls';
    b.dataset.cls = k;
    b.title = `${c.name}: ${c.role}`;
    b.setAttribute('aria-label', `${c.name}, ${c.role}`);
    b.setAttribute('aria-pressed', 'false');
    b.style.setProperty('--cls', CLASS_COLOR[k]);
    b.innerHTML = `${icon(CLASS_ICON[k])}<b></b>`;
    b.querySelector('b').textContent = c.name;
    b.onclick = () => { pickedClass = k; row.querySelectorAll('.cls').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); showClassInfo(info, k); renderLooks(); checkGo(); updatePreview(); };
    row.append(b);
  }
  info.innerHTML = '<small>Escolha uma classe para ver o que ela faz.</small>';
  box.append(row, info);
  checkGo();
  updatePreview();
  $('pName').focus();
}
function showClassInfo(info, k) {
  const c = CLASSES_PLAN[k];
  info.style.setProperty('--cls', CLASS_COLOR[k]);
  info.innerHTML = '<b></b><small></small><details><summary>Habilidades</summary><ul class="abil"></ul></details>';
  info.querySelector('b').textContent = `${c.name} · ${c.title}`;
  info.querySelector('small').textContent = `${c.role}. Arma: ${WEAPON_NAME[c.weapon] ?? c.weapon}. ${c.passive}`;
  const ul = info.querySelector('ul');
  for (const a of [...c.abilities, c.ultimate]) { const li = document.createElement('li'); li.textContent = `${a.name}${a === c.ultimate ? ' (R)' : ''}: ${a.text}`; ul.append(li); }
}
let pickedLook = { ...DEFAULT_APPEARANCE };
const WEAPON_NAME = { espada_fogo: 'espada de fogo de duas mãos', espada: 'espada e escudo', cajado: 'cajado de seiva', livro: 'livro de campo', adagas: 'duas adagas', arco: 'arco e aljava' };

// ---------- icons for the creation screen: small inline SVG silhouettes, 32×32 ----------
// `f` paths are filled (a soft tint of the text colour), the rest are outlines.
const icon = (inner) => `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">${inner}</svg>`;
const HEAD0 = '<circle class="f0" cx="16" cy="18" r="9"/>';
const ICONS = {
  // tops
  'top:tunica': '<path class="f" d="M11 5 8 6 4 12l3 2 2-3v7l-2 9h18l-2-9v-7l2 3 3-2-4-6-3-1q-5 4-10 0Z"/><path d="M9 18h14"/>',
  'top:camisa': '<path class="f" d="M11 5 5 8l-2 5 5 1 1-2v15h14V12l1 2 5-1-2-5-6-3-5 5Z"/><path d="m11 5 5 5 5-5"/><circle cx="16" cy="15" r=".9"/><circle cx="16" cy="19" r=".9"/><circle cx="16" cy="23" r=".9"/>',
  'top:colete': '<path class="f" d="M11 5 8 6q1 5-1 6l1 15h7V13l-3-7Z"/><path class="f" d="m21 5 3 1q-1 5 1 6l-1 15h-7V13l3-7Z"/>',
  'top:manto': '<path class="f" d="M12 4 8 6l-3 7 3 1 2-4-2 19h16l-2-19 2 4 3-1-3-7-4-2q-4 3-8 0Z"/><path d="M10 14h12"/>',
  'top:armadura': '<path class="f" d="M9 9q7-3 14 0l-1 13q-6 4-12 0Z"/><path class="f" d="M9 9q-5 0-5 5l5-1Zm14 0q5 0 5 5l-5-1Z"/><path d="M16 8v16M10 22v5m6-3v4m6-6v5"/>',
  'top:casaco': '<path class="f" d="M11 4 6 6 4 16h3l1-5v18h7V12l-3-8Zm10 0 5 2 2 10h-3l-1-5v18h-7V12l3-8Z"/><path d="m12 4 3 7m5-7-3 7"/>',
  // head items
  'head:nada': '<circle cx="16" cy="16" r="10" stroke-dasharray="3 3"/><path d="M9 23 23 9"/>',
  'head:chapeu': '<path class="f" d="M9 20q0-12 7-12t7 12Z"/><path class="f" d="M3 21q13 6 26 0-13-4-26 0Z"/><path d="M9 17q7 2 14 0"/>',
  'head:capuz': '<path class="f" d="M16 3Q5 4 5 18l1 10h20l1-10Q27 4 16 3Z"/><path class="hole" d="M16 9q-6 1-6 8 1 7 6 7t6-7q0-7-6-8Z"/>',
  'head:elmo': '<path class="f" d="M5 20Q5 6 16 6t11 14Z"/><path d="M4 20h24M16 20v7M10 7q6-5 12 0"/>',
  'head:bandana': HEAD0 + '<path class="f" d="M6 14q10-5 20 0v4q-10-5-20 0Z"/><path d="m26 16 4 4m-4-4 3 7"/>',
  'head:coroa': '<path d="M4 17q12 7 24 0"/><path class="f" d="M5 16q1-5 5-4-1 4-5 4Zm6 2q0-5 4-5 0 5-4 5Zm6 0q0-5 4-5 0 5-4 5Zm6-2q-1-4 4-4-1 5-4 4Z"/><circle class="f" cx="16" cy="20" r="1.6"/>',
  'head:gorro': '<path class="f" d="M6 21Q6 8 16 8t10 13Z"/><path class="f" d="M5 20h22v5H5Z"/><circle class="f" cx="16" cy="6" r="3"/>',
  // hair
  'hairStyle:curto': HEAD0 + '<path class="h" d="M7 17q0-9 9-9t9 9q-4-5-9-4-5-1-9 4Z"/>',
  'hairStyle:longo': HEAD0 + '<path class="h" d="M7 17q0-9 9-9t9 9l1 12h-4V17q-6-5-12 0v12H6Z"/>',
  'hairStyle:rabo': HEAD0 + '<path class="h" d="M7 17q0-9 9-9t9 9q-4-5-9-4-5-1-9 4Z"/><path class="h" d="M24 12q6 4 4 14-3-6-5-10Z"/>',
  'hairStyle:coque': HEAD0 + '<path class="h" d="M7 17q0-9 9-9t9 9q-4-5-9-4-5-1-9 4Z"/><circle class="h" cx="16" cy="6" r="3.5"/>',
  'hairStyle:cacheado': HEAD0 + '<g class="h"><circle cx="8" cy="15" r="3"/><circle cx="10" cy="10" r="3"/><circle cx="16" cy="8" r="3.2"/><circle cx="22" cy="10" r="3"/><circle cx="24" cy="15" r="3"/><circle cx="13" cy="11" r="2.6"/><circle cx="19" cy="11" r="2.6"/></g>',
  'hairStyle:trancas': HEAD0 + '<path class="h" d="M7 17q0-9 9-9t9 9q-4-5-9-4-5-1-9 4Z"/><g class="h"><ellipse cx="7" cy="21" rx="2" ry="2.6"/><ellipse cx="7" cy="26" rx="1.7" ry="2.2"/><ellipse cx="25" cy="21" rx="2" ry="2.6"/><ellipse cx="25" cy="26" rx="1.7" ry="2.2"/></g>',
  'hairStyle:careca': HEAD0 + '<path d="M11 13q2-2 4-2"/>',
  // footwear
  'boots:botas': '<path class="f" d="M10 8h9v10l8 4q2 2 0 4H9Z"/><path d="M9 26h18M10 11h9"/>',
  'boots:canoalto': '<path class="f" d="M11 2h8v16l8 4q2 2 0 4H10Z"/><path d="M10 26h17M11 5h8M11 13h8"/>',
  'boots:sapatos': '<path class="f" d="M5 25q0-7 8-8l5 1 9 3q2 2 0 4Z"/><path d="M5 25h22"/>',
};
const TAB_ICON = {
  top: ICONS['top:camisa'],
  head: ICONS['head:chapeu'],
  hair: ICONS['hairStyle:longo'],
  feet: ICONS['boots:botas'],
  face: '<circle class="f0" cx="16" cy="16" r="11"/><circle cx="12" cy="14" r="1.6"/><circle cx="20" cy="14" r="1.6"/><path d="M11 20q5 4 10 0"/>',
};
const CLASS_ICON = {
  fogo: '<path class="f" d="M16 29c-6 0-9-4-9-8 0-7 7-8 7-18 6 3 11 10 11 18 0 4-3 8-9 8Z"/><path d="M16 29c-3 0-4-2-4-4 0-3 4-4 4-8 3 2 4 5 4 8 0 2-1 4-4 4Z"/>',
  guerreiro: '<path class="f" d="M22 4h4v4L12 22l-3-3Z"/><path d="m8 17 6 6m-6-2-3 3 2 2 3-3"/>',
  mago: '<path d="M9 28 21 10"/><path class="f" d="m22 3 1.5 4H28l-3.5 2.5L26 14l-4-3-4 3 1.5-4.5L16 7h4.5Z"/>',
  sabio: '<path class="f" d="M5 7q6-2 11 1 5-3 11-1v18q-6-2-11 1-5-3-11-1Z"/><path d="M16 8v18"/>',
  ladino: '<path d="M7 6 20 19M25 6 12 19"/><path d="m17 22 5-5m-12 0 5 5m5-1 3 3m-14 0 3-3"/>',
  arqueiro: '<path d="M10 3q16 13 0 26M10 3v26M5 16h21"/><path d="m23 13 3 3-3 3"/>',
};
// the tabs of the look editor: each shows style icons and/or colour swatches
const LOOK_TABS = [
  { id: 'top', name: 'Roupa', rows: [['style', 'top', 'Roupa'], ['color', 'shirt', 'Cor da roupa'], ['color', 'accent', 'Detalhes e chapéu']] },
  { id: 'head', name: 'Cabeça', rows: [['style', 'head', 'Na cabeça']] },
  { id: 'hair', name: 'Cabelo', rows: [['style', 'hairStyle', 'Penteado'], ['color', 'hair', 'Cor do cabelo']] },
  { id: 'feet', name: 'Pernas e pés', rows: [['style', 'boots', 'Calçado'], ['color', 'pants', 'Calça']] },
  { id: 'face', name: 'Rosto', rows: [['color', 'skin', 'Pele'], ['color', 'eyes', 'Olhos']] },
];
let lookTab = 'top';
const swatchColor = (k, col) => (col || (k === 'accent' ? CLASSES_PLAN[pickedClass ?? 'guerreiro']?.look.hat : col));
function renderLooks() {
  const box = $('looks');
  box.innerHTML = '';
  // the tab bar: icon buttons, the name in the tooltip
  const tabs = document.createElement('div');
  tabs.className = 'ltabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Aparência');
  for (const t of LOOK_TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ltab';
    b.setAttribute('role', 'tab');
    b.title = t.name;
    b.setAttribute('aria-label', t.name);
    b.setAttribute('aria-selected', String(t.id === lookTab));
    b.innerHTML = icon(TAB_ICON[t.id]);
    b.onclick = () => { lookTab = t.id; renderLooks(); };
    tabs.append(b);
  }
  box.append(tabs);
  const tab = LOOK_TABS.find((t) => t.id === lookTab) ?? LOOK_TABS[0];
  const panel = document.createElement('div');
  panel.className = 'lpanel';
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-label', tab.name);
  for (const [kind, k, label] of tab.rows) {
    const row = document.createElement('div');
    row.className = `lrow ${kind}`;
    row.setAttribute('role', 'group');
    const cap = document.createElement('span');
    cap.className = 'lcap';
    const list = kind === 'style' ? STYLES[k] : APPEARANCE[k];
    const current = (kind === 'style' ? list.find(([id]) => id === pickedLook[k]) : list.find(([c]) => c === (pickedLook[k] ?? ''))) ?? list[0];
    const setCap = (name) => { cap.textContent = `${label}: ${name}`; };
    setCap(current[1]);
    row.setAttribute('aria-label', label);
    const opts = document.createElement('div');
    opts.className = 'lopts';
    for (const [val, name] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = name;
      b.setAttribute('aria-label', `${label}: ${name}`);
      b.setAttribute('aria-pressed', String(val === current[0]));
      if (kind === 'style') { b.className = 'opt'; b.innerHTML = icon(ICONS[`${k}:${val}`] ?? ''); }
      else { b.className = `sw${val ? '' : ' cls-sw'}`; b.style.setProperty('--c', swatchColor(k, val)); }
      b.onpointerenter = () => setCap(name);
      b.onfocus = () => setCap(name);
      b.onpointerleave = () => setCap(current[1]);
      b.onblur = () => setCap(current[1]);
      b.onclick = () => { pickedLook[k] = val; renderLooks(); updatePreview(); };
      opts.append(b);
    }
    row.append(cap, opts);
    panel.append(row);
  }
  box.append(panel);
}
// ---------- the live preview of the character being made: a small renderer of its own ----------
// drag (or swipe) across it to turn the character round
let preview = null;
function updatePreview() {
  if (!preview) {
    const canvas = $('pPreview');
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#fff4e0', '#3a3020', 2.2));
    const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(2, 4, 3); sc.add(sun);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3a3424', transparent: true, opacity: 0.6 }));
    sc.add(disc);
    preview = { r, sc, cam, ch: null, raf: 0, yaw: 0, drag: null };
    canvas.addEventListener('pointerdown', (e) => { preview.drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (preview.drag === null) return; preview.yaw += (e.clientX - preview.drag) * 0.012; preview.drag = e.clientX; });
    const end = () => { preview.drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
  const p = preview;
  if (p.ch) { p.sc.remove(p.ch.root); p.ch.root.traverse((o) => { if (o.isMesh && !o.userData.outline) { o.geometry.dispose(); [].concat(o.material).forEach((m) => m.dispose?.()); } }); }
  p.ch = createCharacter({ name: 'preview', light: false });
  p.ch.setAppearance({ ...pickedLook, hat: CLASSES_PLAN[pickedClass ?? 'guerreiro']?.look.hat });
  p.ch.setClass(pickedClass ?? 'guerreiro');
  p.ch.setStyle({ top: pickedLook.top, head: pickedLook.head, hair: pickedLook.hairStyle, boots: pickedLook.boots });
  toonify(p.ch.root, { outline: true });
  p.sc.add(p.ch.root);
  const w = $('pPreview').clientWidth || 200, h = $('pPreview').clientHeight || 260;
  p.r.setSize(w, h, false); p.cam.aspect = w / h;
  // frame the whole figure (about 2 m with the hat) whatever the canvas shape
  const fit = Math.max(2.25 / (2 * Math.tan(THREE.MathUtils.degToRad(15))), 1.4 / (2 * Math.tan(THREE.MathUtils.degToRad(15)) * p.cam.aspect));
  p.cam.position.set(0, 1.25, fit); p.cam.lookAt(0, 0.98, 0);
  p.cam.updateProjectionMatrix();
  if (!p.raf) {
    let t0 = performance.now();
    const loop = (t) => {
      if ($('classPick').hidden || $('slots').hidden) { p.raf = 0; return; }
      const dt = Math.min(0.05, (t - t0) / 1000); t0 = t;
      p.swayT = (p.swayT ?? 0) + (p.drag === null ? dt : 0);
      p.ch.root.rotation.y = Math.PI + p.yaw + Math.sin(p.swayT * 0.7) * 0.6;   // faces you, turning a little each way
      p.ch.idle(dt, t / 1000, null);
      p.r.render(p.sc, p.cam);
      p.raf = requestAnimationFrame(loop);
    };
    p.raf = requestAnimationFrame(loop);
  }
}
function checkGo() {
  const nameOk = $('pName').value.trim().length >= 2;
  $('pGo').disabled = !(pickedClass && nameOk);
  $('pHint').textContent = !nameOk ? 'Escreva um nome (2 letras ou mais)' : !pickedClass ? 'Escolha uma classe abaixo' : 'Pronto!';
}
$('pName').addEventListener('input', checkGo);
$('pBack').onclick = () => { $('classPick').hidden = true; $('slotGrid').hidden = false; $('slotsFoot').hidden = false; };
$('pGo').onclick = () => {
  if ($('pGo').disabled) return;
  startJourney(newSlot, { name: $('pName').value.trim().slice(0, 14), cls: pickedClass, appearance: { ...pickedLook } });
};
$('slotsBack').onclick = () => { $('slots').hidden = true; };
function openSlots() {
  if (!world) return;
  $('classPick').hidden = true; $('slotGrid').hidden = false; $('slotsFoot').hidden = false;
  renderSlots();
  $('slots').hidden = false;
}
// sound: starts inside the first click (browser rule); M or the button mutes it
function setMute(m) { $('bSound').setAttribute('aria-pressed', String(!m)); $('bSound').textContent = m ? 'Som: não (M)' : 'Som (M)'; }
setMute(isMuted());
$('bSound').onclick = () => { startAudio(); setMute(toggleMute()); };
$('bStart').onclick = () => { startAudio(); openSlots(); };
$('bWalk').onclick = () => { journey = false; document.body.classList.remove('journey'); world?.game.setSeals(false); enterWalk('trilha'); };
$('bExit').onclick = exitWalk;
// the GM's door: only shown when the page is opened with #mestre
$('bGM').hidden = location.hash !== '#mestre';
addEventListener('hashchange', () => { $('bGM').hidden = location.hash !== '#mestre'; });
$('bGM').onclick = () => world?.gm.toggle();
$('bRun').onclick = () => { input.runLock = !input.runLock; $('bRun').setAttribute('aria-pressed', String(input.runLock)); };
$('bPlaces').onclick = () => {
  const open = $('places').hidden;
  $('places').hidden = !open;
  $('bPlaces').setAttribute('aria-expanded', String(open));
};
document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => goTo(b.dataset.go); });
const bSpin = $('bSpin'), bWind = $('bWind'), bQuality = $('bQuality');
bSpin.setAttribute('aria-pressed', String(orbit.autoRotate));
bSpin.onclick = () => { orbit.autoRotate = !orbit.autoRotate; bSpin.setAttribute('aria-pressed', String(orbit.autoRotate)); };
bWind.onclick = () => { windOn = !windOn; bWind.setAttribute('aria-pressed', String(windOn)); };
bQuality.textContent = `Qualidade: ${QUALITY[qualityIndex].name}`;
bQuality.onclick = () => {
  qualityIndex = (qualityIndex + 1) % QUALITY.length;
  env.setQuality(QUALITY[qualityIndex]);
  world?.canopy.setFoliage(QUALITY[qualityIndex].foliage);
  bQuality.textContent = `Qualidade: ${QUALITY[qualityIndex].name}`;
};

// ---------- loop ----------
const timer = new THREE.Timer();
timer.connect(document);
const shadowCenter = new THREE.Vector3();

renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(Math.max(timer.getDelta(), 0), 0.05);
  const t = timer.getElapsed();

  const windTarget = windOn ? (reduceMotion ? 0.3 : 1) : 0;
  windLevel += (windTarget - windLevel) * (1 - Math.exp(-2 * dt)); // frame-rate independent ease
  windUniforms.uWind.value = windLevel;
  windUniforms.uTime.value = t;
  env.setTime(t);

  if (world) {
    if (mode === 'walk') {
      // no walking while a conversation is open
      const busy = journey && world.game.busy;
      world.walker.update(dt, busy ? { forward: 0, right: 0, up: 0, run: false } : input.read());
      world.walker.applyToCamera(camera, t, dt);
      const s = world.walker.state;
      if (journey) {
        world.game.update(dt, t, { running: s.running && s.moving, flying: s.flying, camYaw: s.yaw });
        placeMarker();
        if (party?.available) { party.update(dt); world.game.setPartyNear(party.nearCount); }
        world.combat.update(dt, t);
        world.combat.shake(dt);
        world.fx.update(dt);
      }
      world.character.update(dt, { x: s.x, y: s.feet, z: s.z, speed: s.speed, flying: s.flying, moveYaw: s.moveYaw, back: !!s.back });
      env.setShadowFocus(shadowCenter.set(s.x, s.feet, s.z), 220);
    } else {
      env.setShadowFocus(shadowCenter.set(0, 300, 0), 1100);
    }
    world.updateParticles(dt, t, windLevel);
    world.updateBiomes(dt, t);
  }
  if (mode === 'orbit') orbit.update(dt);
  env.render();
});

// Build after the loading screen has painted; it takes a few seconds on a phone.
requestAnimationFrame(() => setTimeout(() => {
  try {
    world = buildWorld();
    $('loading').hidden = true;
    connectParty();
    world.hud.bind({ interact: () => world.game.interact(), drink: () => world.game.drink(), useItem: (id) => world.game.useItem(id), attack: () => world.combat.attack(), dodge: () => world.combat.dodge(), skill: (i) => world.combat.useAbility(i), craft: (id) => world.game.craft(id), equip: (id) => world.game.equip(id) });
  } catch (err) {
    $('loading').textContent = 'Não foi possível montar a cena. Recarregue a página.';
    console.error(err);
  }
}, 30));

// Hooks for automated checks (tests/smoke.mjs).
window.__oliveira = {
  get ready() { return !!world; },
  get walker() { return world?.walker.state; },
  floorAt: (x, z, feet) => world?.walker.floorAt(x, z, feet),
  get paths() { return world?.paths; },
  get camera() { return camera.position.clone(); },
  strands: (y) => Array.from({ length: TRUNK.strands }, (_, i) => ({ x: Math.cos(strandTheta(i, y)) * ringR(y), z: Math.sin(strandTheta(i, y)) * ringR(y), r: strandR(y) })),
  enterWalk, goTo, setFly, startJourney,
  get game() { return world?.game; },
  get hud() { return world?.hud; },
  get combat() { return world?.combat; },
  get fx() { return world?.fx; },
  get gm() { return world?.gm; },
  campaign: { STAGES, RECIPES },
  layout: { RAMP, GALLERY, BIOMES, TOP_BRIDGES, LOOKOUT, ENTRANCES, APPROACH, ROUTES, DISK_R, rampStart, bridges: BIOMES.map((b) => levelBridges(b.level)), junctions: BIOMES.map((b) => junctionAngle(b.level)) },
  keys: input.keys,
  step(n, dt = 0.05) { for (let i = 0; i < n; i++) world.walker.update(dt, input.read()); },
};
