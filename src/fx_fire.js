// The Espada de Fogo's effects: flames drawn by shaders (no textures), in flat cartoon bands.
//
// One idea runs through all of them: a "heat" value per pixel, eaten away by scrolling noise and
// cut into three flat colours (edge, body, core). The shape decides where the heat is:
//   tongues  ground fire: instanced billboards that turn to the camera around the vertical axis
//   scorch   the burnt ground under them: char with glowing veins
//   slash    the blade's trail, with flames licking off its outer edge
//   column   a twisting open cylinder (eruption, supreme power)
//   sheath   the fire around the blade itself
// Three stages follow the weapon's tier (it evolves floor by floor): 0 embers, 1 flames, 2 white-hot.
import * as THREE from 'three';

export const fireStage = (tier = 0) => (tier >= 4 ? 2 : tier >= 2 ? 1 : 0);
export const FIRE = [
  { edge: '#a81e08', body: '#ff5a14', core: '#ffb43a', spark: '#ff8a2a' },   // embers
  { edge: '#d62a06', body: '#ff7a16', core: '#ffe070', spark: '#ffb030' },   // flames
  { edge: '#ff4a0a', body: '#ffb428', core: '#fffbe8', spark: '#ffe890' },   // white-hot
];

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOut = (x) => 1 - (1 - x) ** 3;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// every flame reads the same clock right before it is drawn, wherever it is drawn
const clock = () => (performance.now() / 1000) % 600;

const NOISE = /* glsl */`
  float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.7) * 0.15; }`;
// heat 0..1 to the three flat bands; a soft pixel-wide step between them
const BANDS = /* glsl */`
  uniform vec3 uEdge, uBody, uCore;
  vec4 bands(float h) {
    float w = max(fwidth(h), 0.012);
    vec3 c = mix(uEdge, uBody, smoothstep(0.30 - w, 0.30 + w, h));
    c = mix(c, uCore, smoothstep(0.58 - w, 0.58 + w, h));
    return vec4(c, smoothstep(0.10 - w, 0.10 + w, h));
  }`;
const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const UV_VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const TONGUE_VS = /* glsl */`
  attribute vec2 iAt; attribute vec4 iVar;      // place in the unit disc; seed, height, width, delay
  uniform float uR, uGrow, uH;
  varying vec2 vUv; varying float vSeed;
  void main() {
    float g = clamp((uGrow - iVar.w * 0.5) / 0.5, 0.0, 1.0);
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    vec4 w = modelMatrix * vec4(iAt.x * uR, -0.08, iAt.y * uR, 1.0);
    // low flames near the camera: the fire must never hide the creatures standing in it
    g *= mix(0.22, 1.0, smoothstep(4.0, 11.0, distance(cameraPosition, w.xyz)));
    w.xyz += right * position.x * iVar.z * uH * (0.5 + 0.5 * g);
    w.y += position.y * iVar.y * uH * g;
    vUv = uv; vSeed = iVar.x;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const TONGUE_FS = /* glsl */`
  uniform float uT, uA;
  varying vec2 vUv; varying float vSeed;
  ${NOISE} ${BANDS}
  void main() {
    float x = vUv.x * 2.0 - 1.0, y = vUv.y;
    x += (vn(vec2(vSeed * 9.0, y * 2.2 - uT * 2.4)) - 0.5) * 0.9 * y;           // the tip sways
    float wide = mix(0.75, 0.06, pow(y, 0.8)) * smoothstep(-0.12, 0.16, y);
    float body = 1.0 - abs(x) / max(wide, 0.02);
    float n = fbm(vec2(x * 1.7 + vSeed * 31.0, y * 2.4 - uT * 2.9));
    float h = body * (1.0 - y * 0.55) + (n - 0.5) * (0.55 + y * 0.9);
    vec4 c = bands(h);
    c.a *= uA * step(abs(vUv.x * 2.0 - 1.0), 0.985) * (1.0 - smoothstep(0.93, 1.0, y));
    if (c.a < 0.02) discard;
    gl_FragColor = c;
    ${OUT}
  }`;
const SCORCH_FS = /* glsl */`
  uniform float uT, uA, uHot, uSeed;
  varying vec2 vUv;
  ${NOISE} ${BANDS}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p) + (fbm(p * 3.0 + uSeed) - 0.5) * 0.45;
    float ink = 1.0 - smoothstep(0.62, 0.86, r);
    if (ink < 0.01) discard;
    // veins: where two noise fields cross, slowly breathing
    float v = abs(fbm(p * 3.6 + uSeed * 1.7 + vec2(0.0, uT * 0.06)) - 0.5);
    float vein = (1.0 - smoothstep(0.015, 0.075, v)) * (1.0 - smoothstep(0.35, 0.8, r)) * uHot * (0.8 + 0.2 * sin(uT * 5.0 + r * 8.0));
    vec3 col = mix(vec3(0.045, 0.022, 0.014), uBody * 1.3, vein);
    col = mix(col, uCore, smoothstep(0.75, 1.0, vein));
    gl_FragColor = vec4(col, ink * uA * 0.88);
    ${OUT}
  }`;
// u along the swing, v across (1 = beyond the blade's tip, where the flames lick out)
const SLASH_FS = /* glsl */`
  uniform float uT, uHead, uLen, uFade;
  varying vec2 vUv;
  ${NOISE} ${BANDS}
  void main() {
    float s = (vUv.x - (uHead - uLen)) / max(uLen, 0.001);
    if (vUv.x > uHead || s < 0.0) discard;
    float n = fbm(vec2(vUv.x * 11.0 - uT * 1.5, vUv.y * 2.6 - uT * 3.2));
    float inner = mix(0.62, 0.08, s);                          // a thin tail, a deep head
    float outer = 0.70 + 0.30 * n;                             // tongues past the blade
    float across = smoothstep(inner, inner + 0.22, vUv.y) * (1.0 - smoothstep(outer - 0.10, outer, vUv.y));
    float h = across * (0.42 + 0.55 * s) + (n - 0.5) * 0.55 * across - (1.0 - uFade) * 0.75;
    h += smoothstep(0.93, 1.0, s) * across * 0.3;              // the leading edge is the hottest
    vec4 c = bands(h);
    if (c.a < 0.02) discard;
    gl_FragColor = c;
    ${OUT}
  }`;
const COLUMN_VS = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.xz *= 0.72 + 0.6 * pow(1.0 - uv.y, 3.0) + 0.35 * uv.y;   // flared foot, opening top
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const COLUMN_FS = /* glsl */`
  uniform float uT, uFade, uTop;
  varying vec2 vUv;
  ${NOISE} ${BANDS}
  void main() {
    float y = vUv.y, a = vUv.x * 6.28318 + y * 3.4 - uT * 5.0;   // twist, with no seam around
    float n = fbm(vec2(cos(a), sin(a)) * 1.9 + vec2(3.0, 9.0 - y * 3.2 + uT * 3.4));
    float h = 0.92 - y * 0.62 + (n - 0.5) * 1.35 - (1.0 - uFade) * 1.1 - smoothstep(uTop - 0.25, uTop, y);
    vec4 c = bands(h);
    c.a *= 0.92;
    if (c.a < 0.02) discard;
    gl_FragColor = c;
    ${OUT}
  }`;
const SHEATH_FS = /* glsl */`
  uniform float uT, uHeat;
  varying vec2 vUv;
  ${NOISE} ${BANDS}
  void main() {
    float x = vUv.x, y = abs(vUv.y * 2.0 - 1.0);               // hilt to tip, away from the blade
    float n = fbm(vec2(x * 4.5 - uT * 2.6, vUv.y * 3.0 + uT * 0.7));
    float wide = smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.72, 1.0, x)) * uHeat;
    float h = (1.0 - y / max(wide, 0.02)) * 0.75 + (n - 0.5) * 1.15 * wide;
    vec4 c = bands(h);
    c.a *= 0.9;
    if (c.a < 0.02) discard;
    gl_FragColor = c;
    ${OUT}
  }`;

function fireMaterial(vertexShader, fragmentShader, stage, uniforms = {}, extra = {}) {
  const F = FIRE[stage] ?? FIRE[0], C = (c, k) => new THREE.Color(c).multiplyScalar(k);
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uEdge: { value: C(F.edge, 1.2) }, uBody: { value: C(F.body, 1.7) }, uCore: { value: C(F.core, 2.3) }, ...uniforms },
    ...extra,
  });
}
const ticking = (mesh) => { mesh.onBeforeRender = () => { mesh.material.uniforms.uT.value = clock(); }; return mesh; };

// The fire around a blade that points to -z, `length` long from the hilt. Used by character.js.
export function bladeFlame(length, stage = 0, heat = 0.7) {
  const a = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0, -0.5);
  const mat = fireMaterial(UV_VS, SHEATH_FS, stage, { uHeat: { value: heat } });
  const g = new THREE.Group();
  for (const roll of [0, Math.PI / 2]) {
    const m = ticking(new THREE.Mesh(a, mat));
    m.rotation.z = roll;
    m.scale.set(0.46, 1, length);
    m.renderOrder = 8;
    m.userData.gear = m.userData.hasOutline = true;            // the cartoon outline skips it
    g.add(m);
  }
  return g;
}

// fx: the engine from fx.js (particles, rings, cracks, the one-shot mesh list and its timers)
export function createFireFx(fx, reduceMotion = false) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // tongues scattered in the unit disc (or along a front): built once and shared by every fire
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  function tongues(list) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.at)), 2));
    g.setAttribute('iVar', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.v)), 4));
    g.instanceCount = list.length;
    return g;
  }
  const patches = Array.from({ length: 4 }, (_, k) => {
    const n = reduceMotion ? 8 : 15;
    return tongues(Array.from({ length: n }, (__, i) => {
      const r = Math.sqrt((i + 0.4) / n) * 0.86, a = i * 2.39996 + k;           // sunflower: even, never a grid
      return { at: [Math.cos(a) * r, Math.sin(a) * r], v: [Math.random(), rnd(0.8, 1.35) * (1.15 - r * 0.55), rnd(0.6, 0.95), r] };
    }));
  });
  // a crescent front, 1 wide each side, bowed forward (-z)
  const front = tongues(Array.from({ length: 11 }, (_, i) => {
    const x = (i / 10) * 2 - 1;
    return { at: [x, x * x * 0.55], v: [Math.random(), 1.7 - Math.abs(x) * 0.85, 0.95, 0] };
  }));
  const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 32, 6, true).translate(0, 0.5, 0);

  const flameMesh = (geo, stage, radius, height) => {
    const m = ticking(new THREE.Mesh(geo, fireMaterial(TONGUE_VS, TONGUE_FS, stage, { uR: { value: radius }, uGrow: { value: 0 }, uH: { value: height }, uA: { value: 1 } })));
    m.frustumCulled = false;                                     // the billboards leave the geometry's bounds
    m.renderOrder = 9;
    return m;
  };

  // fire on the ground for `life` seconds. Purely visual: combat.js owns the damage.
  function burn(pos, { radius = 1.8, life = 3, stage = 0, height = 1 } = {}) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const scorch = ticking(new THREE.Mesh(disc, fireMaterial(UV_VS, SCORCH_FS, stage, { uA: { value: 1 }, uHot: { value: 1 }, uSeed: { value: Math.random() * 50 } }, { polygonOffset: true, polygonOffsetFactor: -2 })));
    scorch.position.y = 0.05; scorch.rotation.y = Math.random() * TAU; scorch.renderOrder = 7;
    const fire = flameMesh(patches[Math.floor(Math.random() * patches.length)], stage, radius, height);
    g.add(scorch, fire);
    let ember = 0;
    const cool = 0.9;                                            // the flames die first, the char stays a beat
    fx.spawn(g, life + cool, (f, dt, t) => {
      const up = easeOut(clamp01(t / 0.35)), down = clamp01((life - t) / 0.5);
      scorch.scale.setScalar(Math.max(0.01, radius * 1.25 * up));
      scorch.material.uniforms.uHot.value = clamp01((life + cool * 0.5 - t) / 0.8);
      scorch.material.uniforms.uA.value = clamp01((life + cool - t) / cool);
      fire.material.uniforms.uGrow.value = Math.min(up, down);
      fire.visible = t < life;
      ember -= dt;
      if (ember <= 0 && t < life - 0.4) {
        ember = reduceMotion ? 0.4 : 0.14;
        fx.emit(V(pos.x, pos.y + 0.3, pos.z), { n: 1, shape: 'spark', color: FIRE[stage].spark, color2: FIRE[stage].edge, ring: radius, speed: 0.5, up: 1.2, rise: 1.4, gravity: -0.8, drag: 0.6, life: 1, size: 0.32, stretch: 0.14 });
      }
    });
    return g;
  }

  // the blade's trail; same options as fx.slash
  function slash(o) {
    const stage = o.stage ?? 0, g = new THREE.Group();
    g.position.copy(o.pos);
    g.rotation.set(o.pitch ?? 0, o.yaw, o.roll ?? 0, 'YXZ');
    const m = ticking(new THREE.Mesh(fx.arcGeo(o.from, o.to, o.r0, o.r1 * 1.22, !!o.face), fireMaterial(UV_VS, SLASH_FS, stage, { uHead: { value: 0 }, uLen: { value: 0.1 }, uFade: { value: 1 } })));
    m.renderOrder = 13;
    g.add(m);
    const dur = o.dur ?? 0.14, fade = o.fade ?? 0.3, U = m.material.uniforms;
    fx.spawn(g, dur + fade, (f, dt, t) => {
      const k = clamp01(t / dur);
      U.uHead.value = easeOut(k) * 1.0001;
      U.uLen.value = 0.85 * Math.min(1, k * 1.5);
      U.uFade.value = 1 - clamp01((t - dur) / fade);
    });
    // sparks thrown off along the arc as the blade passes
    g.updateMatrixWorld(true);
    const n = 3 + stage * 2;
    for (let i = 1; i <= n; i++) {
      const u = i / n, th = o.from + (o.to - o.from) * u, s = Math.sign(o.to - o.from);
      const at = (o.face ? V(Math.sin(th), Math.cos(th), 0) : V(Math.sin(th), 0, -Math.cos(th))).multiplyScalar(o.r1);
      const dir = (o.face ? V(Math.cos(th) * s, -Math.sin(th) * s, 0) : V(Math.cos(th) * s, 0.1, Math.sin(th) * s)).transformDirection(g.matrixWorld);
      g.localToWorld(at);
      fx.later(dur * u * 0.8, () => fx.emit(at, { n: 3 + stage, shape: 'spark', color: FIRE[stage].core, color2: FIRE[stage].spark, dir, cone: 0.45, speed: 7, gravity: 5, drag: 2, life: 0.5, size: 0.4 }));
    }
    return g;
  }

  // a fire column that shoots up, twists and burns out
  function column(pos, { radius = 1.5, height = 6, life = 0.9, stage = 0 } = {}) {
    const m = ticking(new THREE.Mesh(tube, fireMaterial(COLUMN_VS, COLUMN_FS, stage, { uFade: { value: 1 }, uTop: { value: 1.2 } })));
    m.position.copy(pos); m.renderOrder = 10;
    fx.spawn(m, life, (f) => {
      const up = easeOut(clamp01(f / 0.25));
      m.scale.set(radius * (0.55 + 0.45 * up), height * up, radius * (0.55 + 0.45 * up));
      m.material.uniforms.uFade.value = 1 - clamp01((f - 0.45) / 0.55);
    });
    return m;
  }

  // a quick bang: flash, a ground ring, sparks and dark smoke
  function burst(pos, { radius = 2, stage = 0 } = {}) {
    const F = FIRE[stage], mid = V(pos.x, pos.y + 0.7, pos.z);
    fx.flash(mid, F.body, radius * 1.1, 0.18);
    fx.star(mid, F.core, radius * 1.1, 0.14);
    fx.shock(V(pos.x, pos.y + 0.12, pos.z), F.body, radius * 1.35, 0.42, 0.4);
    fx.emit(mid, { n: 16 + stage * 6, shape: 'spark', color: F.core, color2: F.edge, speed: 9, up: 4, gravity: 13, life: 0.6, size: 0.5 });
    fx.puffs(mid, { n: 6, color: '#3a2c28', speed: radius * 0.8, up: 1.4, gravity: -1.2, life: 1.1, size: 2.1, endSize: 2, alpha: 0.6 });
  }

  // the ground gives way: a crack glows, then the column blows out of it
  function eruption(pos, { radius = 3, stage = 0, delay = 0.16 } = {}) {
    fx.crack(pos, radius * 1.05, FIRE[stage].body, 2.4);
    fx.emit(V(pos.x, pos.y + 0.2, pos.z), { n: 14, shape: 'spark', color: FIRE[stage].spark, ring: radius * 0.8, speed: 0.4, up: 1.5, rise: 2.5, gravity: 0, life: delay * 2.5, size: 0.4 });
    fx.later(delay, () => {
      column(pos, { radius: radius * 0.62, height: 5.2 + stage * 1.3, life: 0.95, stage });
      burst(pos, { radius, stage });
      fx.debris(pos, { n: 10 + stage * 4, color: '#4a3026', speed: 5, up: 9, size: 0.16 });
    });
  }

  // a front of flames that runs along the ground. path: points on the floor, first to last
  function wave(path, { width = 1.8, life = 0.6, stage = 0 } = {}) {
    if (path.length < 2) return;
    const g = new THREE.Group(), last = path.length - 1;
    const m = flameMesh(front, stage, width, 1.45 + stage * 0.2);
    g.add(m);
    g.position.copy(path[0]);
    g.rotation.y = Math.atan2(-(path[last].x - path[0].x), -(path[last].z - path[0].z));
    let step = 0;
    fx.spawn(g, life + 0.22, (f, dt, t) => {
      const k = clamp01(t / life) * last, i = Math.min(last - 1, Math.floor(k));
      g.position.lerpVectors(path[i], path[i + 1], k - i);
      m.material.uniforms.uGrow.value = Math.min(clamp01(t / 0.1), clamp01((life + 0.22 - t) / 0.22));
      while (step <= k && step <= last) {
        fx.emit(V(path[step].x, path[step].y + 0.4, path[step].z), { n: 4, shape: 'spark', color: FIRE[stage].core, color2: FIRE[stage].edge, ring: width, speed: 3, up: 3, gravity: 9, life: 0.5, size: 0.4 });
        step++;
      }
    });
  }

  // a body on fire: a few licks and embers around it (called while the burn lasts)
  function lick(pos, height, radius, stage = 0) {
    const F = FIRE[stage], p = V(pos.x, pos.y + height * rnd(0.2, 0.9), pos.z);
    fx.emit(p, { n: 2, color: F.body, color2: F.edge, ring: radius * 0.8, speed: 0.4, up: 0.8, rise: 1.3, gravity: -1.5, drag: 1, life: 0.45, size: 1.5, endSize: 0.2 });
    fx.emit(p, { n: 1, shape: 'spark', color: F.spark, ring: radius, speed: 0.5, up: 1.4, rise: 1.4, gravity: -0.5, life: 0.7, size: 0.3 });
  }

  return { slash, burn, column, burst, eruption, wave, lick };
}
