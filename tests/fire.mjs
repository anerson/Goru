// Espada de Fogo: every shader compiles, every ability hits, burns and cleans up after itself.
// Usage: npm start (in another terminal), then: node tests/fire.mjs http://localhost:5173
// Offline: THREE_DIR=<unpacked three@0.186.1>. No pictures: it counts fire-coloured pixels.
import { createRequire } from 'node:module';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.186.1/';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || /shader|WebGLProgram/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
if (process.env.THREE_DIR) await page.route(`${CDN}**`, (r) => r.fulfill({ path: path.join(process.env.THREE_DIR, r.request().url().slice(CDN.length)), contentType: 'application/javascript' }));
await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.goto(process.argv[2] ?? 'http://localhost:5173');
await page.waitForFunction(() => window.__oliveira?.ready, null, { timeout: 240000 });
const out = await page.evaluate(async () => {
  const O = window.__oliveira, C = O.combat.debug, W = O.walker, R = window.renderer, gl = R.getContext();
  const frames = (n) => new Promise((res) => { const f = R.info.render.frame; const go = () => (R.info.render.frame >= f + n ? res() : requestAnimationFrame(go)); go(); });
  O.startJourney(3, { name: 'Brasa', cls: 'fogo' });
  const story = document.getElementById('story'); if (story && !story.hidden) document.getElementById('storyGo').click();
  O.hud.closeDialogue();
  const S = O.game.state;
  const foes = () => C.mobs.filter((m) => m.biome === 'fora' && !m.boss && m.state !== 'dead');
  // three creatures with a lot of life, straight ahead of the explorer, held still
  const [a, b, c] = foes();
  const x = a.pos.x, z = a.pos.z + 3;
  const pose = () => {
    Object.assign(W, { x, z, feet: O.floorAt(x, z, 30), vy: 0, yaw: 0, pitch: -0.15 });
    [a, b, c].forEach((m, i) => { m.def = { ...m.def, damage: 0, speed: 0 }; m.pos.set(x + (i - 1) * 0.9, W.feet, z - 2.4 - i * 0.6); m.hp = 1e5; m.state = 'recover'; m.timer = 99; m.knock.set(0, 0, 0); m.burnT = 0; });
  };
  // read inside the frame, right after the game's own loop drew it (later the canvas is cleared)
  const fire = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p);
    let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] > 190 && p[i] - p[i + 2] > 90 && p[i + 1] < p[i]) n++;
    return +(100 * n / (w * h)).toFixed(2);
  };
  const peak = async (n) => { let best = 0; for (let k = 0; k < n; k++) best = Math.max(best, await new Promise((r) => requestAnimationFrame(() => r(fire())))); return best; };
  const res = { cls: O.game.cls.id };
  pose(); await frames(4);
  res.basePixels = await peak(2);
  const tests = { combo: async () => { for (let k = 0; k < 3; k++) { O.combat.attack(); O.combat.update(0.8, 0); await frames(1); } }, corte_brasa: () => O.combat.useAbility(0), arrancada: () => O.combat.useAbility(1), erupcao: () => O.combat.useAbility(2), sangue_quente: () => O.combat.useAbility(3), mar_chamas: () => O.combat.useAbility(4) };
  for (const [id, run] of Object.entries(tests)) {
    O.combat.resetCharacter(); pose(); S.mana = 1000; S.health = O.game.maxHealth();
    await frames(2);
    await run();
    const direct = Math.round(3e5 - a.hp - b.hp - c.hp), burning = [a, b, c].filter((m) => m.burnT > 0).length;
    const pixels = await peak(6);
    res[id] = { direct, burning, pixels };
    // the supreme fire burns for 8 s: once lit it must leave most of the view clear
    if (id === 'mar_chamas') { for (let k = 0; k < 40; k++) O.fx.update(0.05); res.steady = await peak(3); }
  }
  // burn over time: 3 s of ticks after a single hit, then it goes out
  O.combat.resetCharacter(); pose(); O.combat.attack();
  const hp0 = a.hp + b.hp + c.hp, lit = [a, b, c].filter((m) => m.burnT > 0).length;
  for (let k = 0; k < 80; k++) { O.combat.update(0.05, 0); [a, b, c].forEach((m) => { m.state = 'recover'; m.timer = 99; }); }
  res.burn = { lit, damage: Math.round(hp0 - a.hp - b.hp - c.hp), out: [a, b, c].every((m) => !(m.burnT > 0)) };
  // a guardian above the weapon's tier does not burn, one within it does
  const boss = C.bosses.rainhaRaizes; boss.model.root.visible = true; boss.state = 'chase'; boss.hp = boss.def.hp;
  const bx = boss.pos.x, bz = boss.pos.z;
  boss.pos.set(W.x, W.feet, W.z - 2); O.combat.attack(); O.combat.update(1, 0); O.combat.attack();
  const underTier = boss.burnT > 0;
  O.game.state.inv.cajado_raiz = 1; O.game.equip?.('cajado_raiz'); O.game.useItem('cajado_raiz');
  boss.pos.set(W.x, W.feet, W.z - 2); boss.state = 'chase'; O.combat.update(1, 0); O.combat.attack();
  res.guardian = { underTier, atTier: boss.burnT > 0, tier: O.game.weapon().tier };
  boss.pos.set(bx, boss.home.y, bz); boss.state = 'dormant'; boss.model.root.visible = false; boss.hp = boss.def.hp;
  // the fire stages: the sword is rebuilt and the shaders keep compiling
  for (const id of ['tridente', 'lamina_geada']) { O.game.state.inv[id] = 1; O.game.useItem(id); O.combat.resetCharacter(); pose(); S.mana = 1000; O.combat.useAbility(0); O.combat.useAbility(2); O.combat.useAbility(4); await frames(3); }
  res.topTier = O.game.weapon().tier;
  return res;
});
await browser.close();
const ab = ['combo', 'corte_brasa', 'arrancada', 'erupcao', 'mar_chamas'];
const ok = !errors.length && out.cls === 'fogo' && ab.every((k) => out[k].direct > 0 && out[k].burning > 0 && out[k].pixels > out.basePixels + 0.3) && out.burn.damage > 0 && out.burn.out
  && !out.guardian.underTier && out.guardian.atTier && out.topTier === 5 && out.steady > 1 && out.steady < 30;
console.log(JSON.stringify({ ...out, errors, ok }, null, 1));
process.exit(ok ? 0 : 1);
