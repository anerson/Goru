// Visual effects (game-feel + shader-programming skills), cartoon style.
//
// Particles: two pooled instanced billboard systems (one draw call each). `add` is additive
//   light (glows, sparks stretched along their velocity, 4-point stars, rings, petals of light);
//   `alpha` is normal-blended matter (cartoon smoke puffs with a lit top, leaves, dust). Every
//   particle is a soft shape computed in the fragment shader, so no textures and no octahedrons.
// Shapes on the ground: shockwave rings, crack decals, rune circles. In the air: light pillars,
//   dash streaks, weapon-trail ribbons (a swept arc whose head is hot white and whose tail
//   thins and fades), spikes, debris chunks with bounce, and a hex-energy dome that can crack.
// A tiny scheduler (`later`) staggers multi-beat effects (fissures, arrow rain, aftershocks).
// Mobile budget: 900 + 320 particles, 90 debris chunks, a handful of short-lived meshes.
import * as THREE from 'three';
import { createFireFx } from './fx_fire.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
const easeOut = (x) => 1 - (1 - x) ** 3;
const easeBack = (x) => { const c = 1.9; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };

const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

// ---------------------------------------------------------------- particle systems
const SHAPE = { glow: 0, spark: 1, star: 2, puff: 3, leaf: 4, ring: 5 };
const PART_VS = /* glsl */`
  attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec4 iMisc;
  varying vec2 vUv; varying vec4 vCol; varying float vShape;
  void main() {
    vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
    vec2 q = position.xy;
    float size = iMisc.x, str = iMisc.y;
    vec2 off;
    vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz;
    float L = length(vv.xy);
    if (str > 0.0 && L > 0.05) {
      vec2 d = vv.xy / L, n = vec2(-d.y, d.x);
      off = d * q.y * size * (1.0 + str * L) + n * q.x * size;
    } else {
      float c = cos(iMisc.w), s = sin(iMisc.w);
      off = mat2(c, s, -s, c) * q * size;
    }
    mv.xy += off;
    vUv = uv; vCol = iCol; vShape = iMisc.z;
    gl_Position = projectionMatrix * mv;
  }`;
const PART_FS = /* glsl */`
  varying vec2 vUv; varying vec4 vCol; varying float vShape;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p), a;
    vec3 col = vCol.rgb;
    if (vShape < 0.5) {                       // glow: soft disc, white-hot core
      a = pow(max(0.0, 1.0 - r), 1.7);
      col += vec3(pow(max(0.0, 1.0 - r * 2.2), 2.0)) * 1.2;
    } else if (vShape < 1.5) {                // spark: same, stretched by the vertex shader
      a = pow(max(0.0, 1.0 - r), 1.2);
      col += vec3(pow(max(0.0, 1.0 - r * 1.7), 2.0)) * 1.6;
    } else if (vShape < 2.5) {                // 4-point cartoon star
      float st = max(0.0, 1.0 - (abs(p.x * p.y) * 18.0 + r * 0.95));
      a = st * st + pow(max(0.0, 1.0 - r * 2.6), 2.0);
      col += vec3(a) * 0.9;
    } else if (vShape < 3.5) {                // puff: flat cartoon cloud with a lit top
      a = 1.0 - smoothstep(0.82, 1.0, r);
      col *= 0.78 + 0.32 * smoothstep(-0.6, 0.7, p.y + 0.3 * p.x) + 0.12 * (1.0 - smoothstep(0.0, 0.9, r));
    } else if (vShape < 4.5) {                // leaf / petal with a vein
      float e = length(vec2(p.x * 2.3, p.y));
      a = 1.0 - smoothstep(0.8, 1.0, e);
      col *= 0.85 + 0.35 * (1.0 - abs(p.x) * 2.5);
      col *= mix(0.7, 1.0, smoothstep(0.03, 0.09, abs(p.x)));
    } else {                                  // hollow ring
      a = smoothstep(0.62, 0.8, r) * (1.0 - smoothstep(0.88, 1.0, r));
      col += vec3(a) * 0.5;
    }
    a *= vCol.a;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
    ${OUT}
  }`;

function particleSystem(scene, MAX, blending) {
  const geo = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(1, 1);
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  const mk = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const aPos = mk('iPos', 3), aVel = mk('iVel', 3), aCol = mk('iCol', 4), aMisc = mk('iMisc', 4);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ vertexShader: PART_VS, fragmentShader: PART_FS, transparent: true, depthWrite: false, blending });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = blending === THREE.AdditiveBlending ? 12 : 10;
  scene.add(mesh);
  // struct of arrays, swap-remove: no garbage per particle
  const F = ['x', 'y', 'z', 'vx', 'vy', 'vz', 't', 'life', 's0', 's1', 'r', 'g', 'b', 'r2', 'g2', 'b2', 'a', 'grav', 'drag', 'str', 'shape', 'rot', 'vrot', 'floor', 'fadeIn'];
  const P = {};
  for (const f of F) P[f] = new Float32Array(MAX);
  let n = 0;
  function add(o) {
    if (n >= MAX) return -1;
    const i = n++;
    for (const f of F) P[f][i] = o[f] ?? 0;
    return i;
  }
  function update(dt) {
    for (let i = n - 1; i >= 0; i--) {
      P.t[i] += dt;
      if (P.t[i] >= P.life[i]) { n--; if (i !== n) for (const f of F) P[f][i] = P[f][n]; }
    }
    for (let i = 0; i < n; i++) {
      const k = P.t[i] / P.life[i];
      P.vy[i] -= P.grav[i] * dt;
      const d = Math.exp(-P.drag[i] * dt);
      P.vx[i] *= d; P.vz[i] *= d; if (P.grav[i] <= 0) P.vy[i] *= d;
      P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
      if (P.floor[i] && P.y[i] < P.floor[i]) { P.y[i] = P.floor[i]; P.vy[i] *= -0.3; P.vx[i] *= 0.6; P.vz[i] *= 0.6; }
      P.rot[i] += P.vrot[i] * dt;
      const size = P.s0[i] + (P.s1[i] - P.s0[i]) * easeOut(k);
      const fin = P.fadeIn[i] > 0 ? Math.min(1, P.t[i] / P.fadeIn[i]) : 1;
      const alpha = P.a[i] * fin * (k < 0.5 ? 1 : 1 - (k - 0.5) * 2) ** 1.2;
      aPos.array[i * 3] = P.x[i]; aPos.array[i * 3 + 1] = P.y[i]; aPos.array[i * 3 + 2] = P.z[i];
      aVel.array[i * 3] = P.vx[i]; aVel.array[i * 3 + 1] = P.vy[i]; aVel.array[i * 3 + 2] = P.vz[i];
      aCol.array[i * 4] = P.r[i] + (P.r2[i] - P.r[i]) * k;
      aCol.array[i * 4 + 1] = P.g[i] + (P.g2[i] - P.g[i]) * k;
      aCol.array[i * 4 + 2] = P.b[i] + (P.b2[i] - P.b[i]) * k;
      aCol.array[i * 4 + 3] = alpha;
      aMisc.array[i * 4] = size; aMisc.array[i * 4 + 1] = P.str[i]; aMisc.array[i * 4 + 2] = P.shape[i]; aMisc.array[i * 4 + 3] = P.rot[i];
    }
    geo.instanceCount = n;
    for (const a of [aPos, aVel, aCol, aMisc]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  return { add, update, get count() { return n; } };
}

// ---------------------------------------------------------------- canvas textures
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
// crack decal: R = wide dark fissure, G = thin glowing core
function crackTexture(seed) {
  let s = seed;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'lighter';
    const c = S / 2, branches = [];
    const n = 7 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const pts = [[c, c]];
      let a = (k / n) * TAU + R() * 0.5, x = c, y = c;
      const len = S * (0.3 + R() * 0.17);
      for (let d = 0; d < len; d += 10 + R() * 10) { a += (R() - 0.5) * 0.7; x += Math.cos(a) * 14; y += Math.sin(a) * 14; pts.push([x, y]); if (R() < 0.25) branches.push({ x, y, a: a + (R() < 0.5 ? 0.8 : -0.8), w: 1 - d / len }); }
      branches.push({ pts });
    }
    const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    for (const b of branches) {
      let pts = b.pts;
      if (!pts) { pts = [[b.x, b.y]]; let { x, y, a } = b; for (let d = 0; d < 40 * b.w + 10; d += 10) { a += (R() - 0.5) * 0.8; x += Math.cos(a) * 10; y += Math.sin(a) * 10; pts.push([x, y]); } }
      stroke(pts, b.pts ? 9 : 5, 'rgb(255,0,0)');
      stroke(pts, b.pts ? 3 : 1.5, 'rgb(0,255,0)');
    }
    const gr = g.createRadialGradient(c, c, 0, c, c, S * 0.16);
    gr.addColorStop(0, 'rgb(255,200,0)'); gr.addColorStop(0.7, 'rgb(200,60,0)'); gr.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, S * 0.16, 0, TAU); g.fill();
  });
}
// rune circle: two rims, a ring of glyphs, a star inside (white, tinted by the material)
function runeTexture() {
  return canvasTex(256, (g, S) => {
    const c = S / 2;
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
    g.lineWidth = 6; g.beginPath(); g.arc(c, c, S * 0.47, 0, TAU); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, S * 0.39, 0, TAU); g.stroke();
    g.beginPath(); g.arc(c, c, S * 0.2, 0, TAU); g.stroke();
    let s = 7;
    const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      g.save(); g.translate(c + Math.cos(a) * S * 0.43, c + Math.sin(a) * S * 0.43); g.rotate(a + Math.PI / 2);
      g.lineWidth = 2.5; g.beginPath();
      for (let j = 0; j < 3; j++) { const x = (R() - 0.5) * 12, y = (R() - 0.5) * 10; j ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); g.restore();
    }
    g.lineWidth = 3; g.beginPath();
    for (let k = 0; k <= 6; k++) { const a = (k * 2 / 6) * TAU * 1.0 - Math.PI / 2, x = c + Math.cos(a * 1) * S * 0.38, y = c + Math.sin(a) * S * 0.38; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.beginPath(); g.moveTo(c + Math.cos(a) * S * 0.2, c + Math.sin(a) * S * 0.2); g.lineTo(c + Math.cos(a + Math.PI / 3) * S * 0.38, c + Math.sin(a + Math.PI / 3) * S * 0.38); g.stroke(); }
  });
}
function shieldTexture() {
  return canvasTex(128, (g, S) => {
    const path = () => { g.beginPath(); g.moveTo(S * 0.5, S * 0.05); g.quadraticCurveTo(S * 0.75, S * 0.14, S * 0.92, S * 0.12); g.quadraticCurveTo(S * 0.95, S * 0.62, S * 0.5, S * 0.96); g.quadraticCurveTo(S * 0.05, S * 0.62, S * 0.08, S * 0.12); g.quadraticCurveTo(S * 0.25, S * 0.14, S * 0.5, S * 0.05); g.closePath(); };
    const gr = g.createRadialGradient(S / 2, S * 0.45, 2, S / 2, S * 0.45, S * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0.25)');
    path(); g.fillStyle = gr; g.fill();
    g.lineWidth = 7; g.strokeStyle = '#fff'; path(); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(S * 0.5, S * 0.2); g.lineTo(S * 0.5, S * 0.8); g.moveTo(S * 0.28, S * 0.42); g.lineTo(S * 0.72, S * 0.42); g.stroke();
  });
}

// ---------------------------------------------------------------- shaders for shapes
const SIMPLE_VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// shockwave: a flat ring with a hot white edge and a soft inner wash
const SHOCK_FS = /* glsl */`
  uniform vec3 uColor; uniform float uA, uW;
  varying vec2 vUv;
  void main() {
    float r = length(vUv * 2.0 - 1.0);
    float band = smoothstep(1.0 - uW, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
    float core = smoothstep(0.93, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
    float wash = (1.0 - smoothstep(0.0, 1.0, r)) * 0.0 + smoothstep(0.3, 1.0, r) * 0.18 * step(r, 1.0);
    float a = (band + wash) * uA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * (1.0 + core * 1.5) + core * 0.8, a);
    ${OUT}
  }`;
const CRACK_FS = /* glsl */`
  uniform sampler2D uMap; uniform vec3 uGlow; uniform float uA, uG;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float a = max(t.r * 0.85, t.g) * uA;
    if (a < 0.01) discard;
    vec3 col = mix(vec3(0.07, 0.045, 0.03), uGlow, clamp(t.g * uG, 0.0, 1.0));
    gl_FragColor = vec4(col, a);
    ${OUT}
  }`;
const PILLAR_FS = /* glsl */`
  uniform vec3 uColor; uniform float uA, uT;
  varying vec2 vUv;
  void main() {
    float a = pow(1.0 - vUv.y, 1.6) * uA * (0.75 + 0.25 * sin(vUv.x * 62.83 + uT * 8.0 - vUv.y * 10.0));
    a *= smoothstep(0.0, 0.08, vUv.y + 0.02);
    gl_FragColor = vec4(uColor * (1.0 + (1.0 - vUv.y)), a);
    ${OUT}
  }`;
// weapon trail: u along the swing (0 = start, 1 = end), v across (1 = blade tip)
const TRAIL_FS = /* glsl */`
  uniform vec3 uColor, uCore; uniform float uHead, uLen, uFade;
  varying vec2 vUv;
  void main() {
    float s = (vUv.x - (uHead - uLen)) / max(uLen, 1e-3);   // 0 at the tail, 1 at the head
    if (vUv.x > uHead || s < 0.0) discard;
    float taper = (1.0 - s) * 0.8;                          // the tail is a thin crescent
    float a = smoothstep(taper, taper + 0.12, vUv.y) * (1.0 - smoothstep(0.97, 1.0, vUv.y));
    a *= min(1.0, pow(s, 0.6) * 1.3) * uFade;
    float edge = smoothstep(0.72, 0.93, vUv.y) * (0.4 + 0.6 * s);
    vec3 col = mix(uColor, uCore, edge);
    if (a < 0.003) discard;
    gl_FragColor = vec4(col, a);
    ${OUT}
  }`;
const STREAK_FS = /* glsl */`
  uniform vec3 uColor; uniform float uA;
  varying vec2 vUv;
  void main() {
    float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
    float a = pow(vUv.x, 1.5) * pow(across, 1.5) * uA;
    gl_FragColor = vec4(uColor + vec3(pow(across, 6.0)) * vUv.x, a);
    ${OUT}
  }`;
// hex energy dome: fresnel rim, glowing hex edges, a scan band, and cells that drop out as it cracks
const DOME_VS = /* glsl */`
  varying vec3 vObjN; varying vec3 vN; varying vec3 vV;
  void main() {
    vObjN = normal;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const DOME_FS = /* glsl */`
  uniform vec3 uColor; uniform float uA, uCrack, uT, uHex;
  varying vec3 vObjN; varying vec3 vN; varying vec3 vV;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 n = normalize(vObjN);
    vec2 uv = vec2(atan(n.z, n.x) / 6.2832 * 16.0, n.y * 6.0);
    vec2 r = vec2(1.0, 1.732), h = r * 0.5;
    vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    vec2 id = uv - gv;
    vec2 q = abs(gv);
    float hd = max(dot(q, normalize(vec2(1.0, 1.732))), q.x);
    float edge = smoothstep(0.40, 0.49, hd) * uHex;
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    float hv = hash(id);
    float gone = step(hv, uCrack * 0.85);
    float scan = smoothstep(0.12, 0.0, abs(fract(n.y * 0.5 - uT * 0.5) - 0.5)) * 0.35;
    float alpha = (0.07 + 0.6 * fres + edge * (0.35 + 0.6 * fres) + scan * uHex + hv * 0.05) * (1.0 - gone * 0.9);
    vec3 col = uColor * (1.0 + edge) + vec3(edge * fres) + vec3(1.0, 0.95, 0.9) * uCrack * edge * 1.5 * (1.0 - gone);
    alpha *= uA;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(col, alpha);
    ${OUT}
  }`;

export function createFx(scene, reduceMotion = false) {
  const scale = reduceMotion ? 0.5 : 1;
  const glow = particleSystem(scene, 900, THREE.AdditiveBlending);
  const matter = particleSystem(scene, 320, THREE.NormalBlending);
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();

  // ---------- particles ----------
  // emit(pos, { n, color, color2, speed, up, rise, life, size, endSize, gravity, spread, drag,
  //   stretch, shape, alpha, jitter, dir, cone, vel, floor, spin, fadeIn, flat, ring })
  function emit(pos, o = {}) {
    const shape = SHAPE[o.shape ?? 'glow'] ?? 0;
    const sys = o.blend === 'alpha' || (o.blend !== 'add' && (shape === 3 || shape === 4)) ? matter : glow;
    const n = Math.max(o.n === 1 ? 1 : 0, Math.round((o.n ?? 12) * scale));
    const add = sys === glow;
    tmpC.set(o.color ?? '#ffd76a').multiplyScalar(add ? (o.bright ?? 2.2) : 1);
    tmpC2.copy(o.color2 ? C(o.color2, add ? (o.bright ?? 2.2) : 1) : tmpC);
    const speed = o.speed ?? 5, up = o.up ?? 2, spread = o.spread ?? 1, size = o.size ?? 1, jit = o.jitter ?? 0;
    for (let i = 0; i < n; i++) {
      let vx, vy, vz;
      if (o.vel) { vx = o.vel.x; vy = o.vel.y; vz = o.vel.z; }
      else if (o.dir) {
        const v = speed * rnd(0.5, 1), c = o.cone ?? 0.4;
        vx = (o.dir.x + rnd(-c, c)) * v; vy = (o.dir.y + rnd(-c, c)) * v + (o.rise ?? 0); vz = (o.dir.z + rnd(-c, c)) * v;
      } else {
        const a = Math.random() * TAU, e = (Math.random() - 0.3) * spread, v = speed * rnd(0.4, 1);
        vx = Math.cos(a) * v * Math.cos(e); vz = Math.sin(a) * v * Math.cos(e);
        vy = o.flat ? rnd(0, up) : up + Math.random() * up + (o.rise ?? 0);
      }
      let x = pos.x, y = pos.y, z = pos.z;
      if (o.ring) { const a = Math.random() * TAU, rr = o.ring * Math.sqrt(rnd(o.ringIn ?? 0, 1)); x += Math.cos(a) * rr; z += Math.sin(a) * rr; }
      if (jit) { x += rnd(-jit, jit); y += rnd(-jit, jit) * 0.6; z += rnd(-jit, jit); }
      const life = (o.life ?? 0.6) * rnd(0.6, 1.2), s0 = 0.32 * size * rnd(0.6, 1.4);
      sys.add({
        x, y, z, vx, vy, vz, t: 0, life,
        s0, s1: s0 * (o.endSize ?? (add ? 0.15 : 1.8)),
        r: tmpC.r, g: tmpC.g, b: tmpC.b, r2: tmpC2.r, g2: tmpC2.g, b2: tmpC2.b,
        a: o.alpha ?? 1, grav: o.gravity ?? 9, drag: o.drag ?? 2, str: o.stretch ?? (shape === 1 ? 0.12 : 0),
        shape, rot: Math.random() * TAU, vrot: (o.spin ?? (shape === 2 ? 3 : shape === 4 ? 4 : 0.6)) * rnd(-1, 1),
        floor: o.floor ?? 0, fadeIn: o.fadeIn ?? 0,
      });
    }
  }
  const star = (pos, color = '#ffffff', size = 3, life = 0.14) => emit(pos, { n: 1, shape: 'star', color, size: size / 0.32, speed: 0, up: 0, gravity: 0, life, endSize: 1.6, spin: 0.3 });
  const flash = (pos, color, size = 2.2, life = 0.16) => emit(pos, { n: 1, shape: 'glow', color, size: size / 0.32, speed: 0, up: 0, gravity: 0, life, endSize: 0.4 });
  const puffs = (pos, o = {}) => emit(pos, { shape: 'puff', n: 8, color: '#e8e0d0', speed: 2.2, up: 0.6, gravity: -0.4, drag: 3, life: 0.9, size: 2.6, endSize: 2.2, alpha: 0.85, ...o });

  // ---------- one-shot meshes ----------
  const live = [];   // { obj, t, life, tick(f, dt, t), done() }
  function spawn(obj, life, tick, dispose = true) {
    scene.add(obj);
    live.push({ obj, t: 0, life, tick, dispose });
    return obj;
  }
  const timers = [];
  const later = (dt, fn) => timers.push({ t: dt, fn });

  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const shockMat = new THREE.ShaderMaterial({ vertexShader: SIMPLE_VS, fragmentShader: SHOCK_FS, uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 1 }, uW: { value: 0.25 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // expanding ground ring with a white-hot edge
  function shock(pos, color, radius = 3, life = 0.45, width = 0.3) {
    const m = new THREE.Mesh(plane, shockMat.clone());
    m.material.uniforms.uColor.value.copy(C(color, 2.2));
    m.position.copy(pos);
    m.renderOrder = 11;
    spawn(m, life, (f) => {
      m.scale.setScalar(Math.max(0.01, radius * easeOut(Math.min(1, f * 1.25))));
      m.material.uniforms.uA.value = (1 - f) ** 1.3;
      m.material.uniforms.uW.value = width * (1 - f * 0.7);
    });
    return m;
  }
  // a ring standing up (shout, impact facing the player): same shader, vertical
  const vplane = new THREE.PlaneGeometry(2, 2);
  function vshock(pos, color, radius, life, yaw) {
    const m = new THREE.Mesh(vplane, shockMat.clone());
    m.material.uniforms.uColor.value.copy(C(color, 2.2));
    m.position.copy(pos); m.rotation.y = yaw;
    spawn(m, life, (f) => { m.scale.setScalar(Math.max(0.01, radius * easeOut(f))); m.material.uniforms.uA.value = (1 - f) ** 1.5; m.material.uniforms.uW.value = 0.35 * (1 - f * 0.6); });
  }

  const crackTex = [crackTexture(11), crackTexture(4242), crackTexture(907)];
  const crackMat = new THREE.ShaderMaterial({ vertexShader: SIMPLE_VS, fragmentShader: CRACK_FS, uniforms: { uMap: { value: null }, uGlow: { value: new THREE.Color() }, uA: { value: 1 }, uG: { value: 1 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  // ground fissures: grow in fast, glow, then fade
  function crack(pos, radius = 3, glowColor = '#ff9a3a', life = 2.2) {
    const m = new THREE.Mesh(plane, crackMat.clone());
    m.material.uniforms.uMap.value = crackTex[Math.floor(Math.random() * 3)];
    m.material.uniforms.uGlow.value.copy(C(glowColor, 3));
    m.position.copy(pos).setY(pos.y + 0.04);
    m.rotation.y = Math.random() * TAU;
    m.renderOrder = 9;
    spawn(m, life, (f, dt, t) => {
      m.scale.setScalar(radius * easeBack(Math.min(1, t / 0.12)));
      m.material.uniforms.uA.value = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
      m.material.uniforms.uG.value = Math.max(0, 1 - f * 1.6);
    });
  }

  const runeTex = runeTexture();
  const runeMat = new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  // persistent rune circle owned by the caller (traps, auras); remove with scene.remove
  function runeDisc(radius, color) {
    const m = new THREE.Mesh(plane, runeMat.clone());
    m.material.color.copy(C(color, 2));
    m.scale.setScalar(radius);
    m.renderOrder = 11;
    return m;
  }
  // one-shot rune circle: snaps open, spins, fades
  function circle(pos, radius, color, life = 1, spin = 1.5) {
    const m = runeDisc(radius, color);
    m.position.copy(pos).setY(pos.y + 0.06);
    spawn(m, life, (f, dt) => {
      m.scale.setScalar(radius * easeBack(Math.min(1, f * 5)));
      m.rotation.y += spin * dt;
      m.material.opacity = f < 0.75 ? 1 : 1 - (f - 0.75) / 0.25;
    });
  }

  const cyl = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
  const pillarMat = new THREE.ShaderMaterial({ vertexShader: SIMPLE_VS, fragmentShader: PILLAR_FS, uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 1 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  function pillar(pos, color, radius = 1.2, height = 6, life = 0.9) {
    const m = new THREE.Mesh(cyl, pillarMat.clone());
    m.material.uniforms.uColor.value.copy(C(color, 1.6));
    m.position.copy(pos);
    spawn(m, life, (f, dt, t) => {
      m.scale.set(radius * (0.6 + 0.6 * easeOut(f)), height * easeOut(Math.min(1, f * 4)), radius * (0.6 + 0.6 * easeOut(f)));
      m.material.uniforms.uA.value = (1 - f) ** 1.4 * 0.8;
      m.material.uniforms.uT.value = t;
    });
  }

  // a glowing streak between two points (dash afterimage): two crossed ribbons
  const streakGeo = (() => { const a = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0); const b = a.clone().rotateX(Math.PI / 2); const g = new THREE.BufferGeometry(); const m = [a, b]; const pos = [], uv = [], idx = []; let off = 0; for (const p of m) { pos.push(...p.attributes.position.array); uv.push(...p.attributes.uv.array); idx.push(...Array.from(p.index.array, (i) => i + off)); off += p.attributes.position.count; } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
  const streakMat = new THREE.ShaderMaterial({ vertexShader: SIMPLE_VS, fragmentShader: STREAK_FS, uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const _d = new THREE.Vector3(), _q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  function streak(from, to, color, width = 1.2, life = 0.35) {
    const m = new THREE.Mesh(streakGeo, streakMat.clone());
    m.material.uniforms.uColor.value.copy(C(color, 2));
    _d.subVectors(to, from);
    const L = _d.length();
    if (L < 0.05) return;
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(X, _d.normalize());
    spawn(m, life, (f) => { m.scale.set(L, width * (1 - f * 0.6), width * (1 - f * 0.6)); m.material.uniforms.uA.value = (1 - f) ** 2; });
  }

  // ---------- weapon trail ribbon ----------
  const arcCache = new Map();
  function arcGeo(t0, t1, r0, r1, face = false) {
    const key = `${t0}|${t1}|${r0}|${r1}|${face}`;
    if (arcCache.has(key)) return arcCache.get(key);
    const SEG = 32, pos = [], uv = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, th = t0 + (t1 - t0) * u;
      for (let j = 0; j <= 1; j++) {
        // a little curl: the blade tip leads the inner edge, so the ribbon sweeps
        const r = j ? r1 : r0, th2 = th - (j ? 0 : 0.12 * Math.sign(t1 - t0));
        if (face) pos.push(r * Math.sin(th2), r * Math.cos(th2), 0);   // in the view plane: a crescent facing the camera
        else pos.push(r * Math.sin(th2), 0, -r * Math.cos(th2));
        uv.push(u, j);
      }
      if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    arcCache.set(key, g);
    return g;
  }
  const trailMat = new THREE.ShaderMaterial({ vertexShader: SIMPLE_VS, fragmentShader: TRAIL_FS, uniforms: { uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uHead: { value: 0 }, uLen: { value: 0.6 }, uFade: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide });
  // slash({ pos, yaw, roll, pitch, from, to (radians), r0, r1, color, core, dur, fade, len })
  // local frame: forward is -z, the arc's other axis is +x rolled by `roll` around forward
  function slash(o) {
    const g = new THREE.Group();
    g.position.copy(o.pos);
    g.rotation.set(o.pitch ?? 0, o.yaw, o.roll ?? 0, 'YXZ');
    const m = new THREE.Mesh(arcGeo(o.from, o.to, o.r0 ?? 0.5, o.r1 ?? 2.2, !!o.face), trailMat.clone());
    const U = m.material.uniforms;
    U.uColor.value.copy(C(o.color ?? '#ffd76a', 1.9));
    U.uCore.value.copy(C(o.core ?? '#ffffff', 2.6));
    m.renderOrder = 13;
    g.add(m);
    const dur = o.dur ?? 0.12, fade = o.fade ?? 0.16, len = o.len ?? 0.65;
    spawn(g, dur + fade, (f, dt, t) => {
      const k = Math.min(1, t / dur);
      U.uHead.value = easeOut(k) * 1.0001;
      U.uLen.value = len * Math.min(1, k * 1.6);
      U.uFade.value = t < dur ? 1 : (1 - (t - dur) / fade) ** 1.5;
      if (t > dur) U.uLen.value = len * (1 - (t - dur) / fade * 0.6);
    });
    return g;
  }

  // ---------- debris: chunky rocks that bounce ----------
  const DEB = 90;
  const debGeo = new THREE.DodecahedronGeometry(1, 0);
  const debMesh = new THREE.InstancedMesh(debGeo, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), DEB);
  debMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debMesh.setColorAt(0, new THREE.Color('#ffffff'));
  debMesh.count = 0; debMesh.frustumCulled = false; debMesh.castShadow = false;
  scene.add(debMesh);
  const debs = [];
  const m4 = new THREE.Matrix4(), dq = new THREE.Quaternion(), de = new THREE.Euler(), ds = new THREE.Vector3(), dp = new THREE.Vector3();
  function debris(pos, { n = 10, color = '#8a7458', speed = 6, up = 6, size = 0.18, life = 1.4, dir = null } = {}) {
    n = Math.round(n * scale);
    for (let i = 0; i < n && debs.length < DEB; i++) {
      const a = Math.random() * TAU, v = speed * rnd(0.3, 1);
      debs.push({
        x: pos.x + rnd(-0.3, 0.3), y: pos.y + 0.1, z: pos.z + rnd(-0.3, 0.3), floor: pos.y,
        vx: Math.cos(a) * v + (dir ? dir.x * speed : 0), vy: up * rnd(0.5, 1.2), vz: Math.sin(a) * v + (dir ? dir.z * speed : 0),
        rx: Math.random() * 6, ry: Math.random() * 6, sx: rnd(-8, 8), sy: rnd(-8, 8),
        s: size * rnd(0.5, 1.5), t: 0, life: life * rnd(0.7, 1.2), c: new THREE.Color(color).offsetHSL(0, 0, rnd(-0.08, 0.08)),
      });
    }
  }

  // ---------- energy dome (barriers, shields) ----------
  const domeGeo = new THREE.IcosahedronGeometry(1, 4);
  function dome(color, radius = 1.6, hex = 1) {
    const m = new THREE.Mesh(domeGeo, new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME_FS, uniforms: { uColor: { value: C(color, 1.6) }, uA: { value: 1 }, uCrack: { value: 0 }, uT: { value: 0 }, uHex: { value: hex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.scale.setScalar(radius);
    m.renderOrder = 14;
    m.visible = false;
    scene.add(m);
    return {
      mesh: m,
      set(pos, { alpha = 1, crack = 0, t = 0, color: c } = {}) {
        m.position.copy(pos);
        const U = m.material.uniforms;
        U.uA.value = alpha; U.uCrack.value = crack; U.uT.value = t;
        if (c) U.uColor.value.copy(C(c, 1.6));
      },
    };
  }
  // the dome breaks: shards fly out, a flash, a ring
  function shatter(pos, color, radius = 1.6) {
    flash(pos, '#ffffff', radius * 1.4, 0.2);
    star(pos, color, 4, 0.18);
    emit(pos, { n: 40, shape: 'spark', color: '#ffffff', color2: color, speed: 11, up: 2, gravity: 10, life: 0.6, size: 0.9, stretch: 0.08, spread: 2 });
    emit(pos, { n: 26, shape: 'star', color, speed: 5, up: 3, gravity: 8, life: 0.8, size: 0.8 });
    shock(pos.clone().setY(pos.y - 0.8), color, radius * 2.5, 0.5);
  }

  // ---------- root/stone spikes ----------
  const spikeGeo = new THREE.ConeGeometry(0.22, 1.6, 5).translate(0, 0.8, 0);
  const spikeMats = {};
  function spikes(center, radius, color = '#6a4a2a', hold = 1.2, count = 14) {
    const mat = spikeMats[color] ??= new THREE.MeshLambertMaterial({ color, flatShading: true });
    const g = new THREE.Group();
    g.position.copy(center);
    const list = [];
    count = Math.round(count * (reduceMotion ? 0.6 : 1));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rnd(-0.3, 0.3), r = radius * Math.sqrt(rnd(0.05, 1));
      const s = new THREE.Mesh(spikeGeo, mat);
      s.position.set(Math.cos(a) * r, -0.1, Math.sin(a) * r);
      s.rotation.set(rnd(-0.4, 0.4), rnd(0, 6), rnd(-0.4, 0.4));
      const h = rnd(0.6, 1.3);
      s.userData = { h, d: rnd(0, 0.18) };
      g.add(s); list.push(s);
    }
    const life = hold + 0.5;
    spawn(g, life, (f, dt, t) => {
      for (const s of list) {
        const u = t - s.userData.d;
        const up = u < 0 ? 0 : t < life - 0.35 ? easeBack(Math.min(1, u / 0.16)) : Math.max(0, (life - t) / 0.35);
        s.scale.set(Math.max(0.01, up), Math.max(0.01, up * s.userData.h), Math.max(0.01, up));
      }
    }, false);
  }

  // ---------- hit reactions ----------
  const _v = new THREE.Vector3();
  const fx = {
    // a hit: a white star flash, sparks stretched by their speed, a few glow motes
    hit(pos, big, dir) {
      star(pos, big ? '#ffe08a' : '#ffffff', big ? 3.2 : 2.2, 0.12);
      flash(pos, big ? '#ffcf4a' : '#fff2c8', big ? 1.6 : 1.1, 0.12);
      emit(pos, { n: big ? 18 : 11, shape: 'spark', color: '#ffffff', color2: big ? '#ffb030' : '#ffd76a', speed: big ? 13 : 10, up: 1.5, gravity: 14, life: 0.3, size: 0.55, stretch: 0.09, dir, cone: 0.9, drag: 4 });
      emit(pos, { n: big ? 8 : 4, color: '#ffd76a', speed: 3, up: 1, gravity: 2, life: 0.4, size: 0.9 });
    },
    crit(pos, dir) {
      star(pos, '#ffd76a', 4.5, 0.18);
      flash(pos, '#ffcf4a', 2.4, 0.18);
      vshockAtCam(pos, '#ffd76a', 1.8, 0.25);
      emit(pos, { n: 26, shape: 'spark', color: '#ffffff', color2: '#ff9a2a', speed: 15, up: 2, gravity: 12, life: 0.4, size: 0.7, stretch: 0.1, dir, cone: 1.1, drag: 4 });
      emit(pos, { n: 10, shape: 'star', color: '#ffd76a', speed: 4, up: 2, gravity: 4, life: 0.6, size: 0.7 });
    },
    // a creature falls: cartoon poof, a ring and motes floating up
    kill(pos, color = '#ff9a6a') {
      star(pos, '#ffffff', 3.5, 0.16);
      puffs(pos, { n: 12, color: '#f2ece0', speed: 3.2, up: 0.8, life: 0.8, size: 3, endSize: 2 });
      emit(pos, { n: 24, color, speed: 6, up: 3, life: 0.8, size: 1.1 });
      emit(pos, { n: 12, shape: 'star', color: '#fff2c8', speed: 2, up: 2, rise: 1.5, gravity: -1, life: 1, size: 0.6 });
      shock(_v.copy(pos).setY(pos.y - 0.4), color, 2.4, 0.4);
    },
    pickup: (pos, color = '#9dffcf') => { emit(pos, { n: 10, shape: 'star', color, speed: 1.5, up: 1.5, rise: 2, gravity: -1, life: 0.9, size: 0.6 }); emit(pos, { n: 8, color, speed: 1, up: 1, rise: 2, gravity: -1, life: 0.8, size: 0.8 }); },
    quest: (pos) => { emit(pos, { n: 20, shape: 'star', color: '#ffd76a', speed: 2, up: 2, rise: 3, gravity: -2, life: 1.2, size: 0.8 }); shock(pos, '#ffd76a', 3, 0.7); pillar(pos, '#ffd76a', 0.8, 5, 0.9); },
    levelUp(pos) {
      shock(pos, '#ffd76a', 7, 1.1, 0.4); shock(_v.copy(pos).setY(pos.y + 0.05), '#9dffcf', 4.5, 1.3);
      pillar(pos, '#ffd76a', 1.4, 9, 1.3);
      circle(pos, 2.6, '#ffd76a', 1.3, 2);
      emit(pos, { n: 40, color: '#ffd76a', speed: 3, up: 3, rise: 5, gravity: -2, life: 1.6, size: 1.1 });
      emit(pos, { n: 20, shape: 'star', color: '#fff6c8', speed: 2, up: 3, rise: 4, gravity: -2, life: 1.6, size: 0.8, jitter: 1 });
    },
    craft: (pos) => { shock(pos, '#ffcf4a', 3, 0.6); star(pos, '#ffcf4a', 3, 0.2); emit(pos, { n: 26, shape: 'spark', color: '#ffb347', speed: 7, up: 4, life: 0.7, size: 0.6 }); emit(pos, { n: 20, color: '#ffffff', speed: 1, up: 1, rise: 6, gravity: -3, life: 1.3, spread: 0.2 }); },
    chest: (pos, color) => { shock(pos, color, 4, 0.9); pillar(pos.clone().setY(pos.y - 0.5), color, 1, 6, 1.2); emit(pos, { n: 36, color, speed: 3, up: 5, rise: 4, gravity: -1, life: 1.6, size: 1.1 }); emit(pos, { n: 14, shape: 'star', color: '#ffffff', speed: 3, up: 4, gravity: 2, life: 1.2, size: 0.7 }); },
    dodge: (pos) => { puffs(pos.clone().setY(pos.y - 0.3), { n: 6, color: '#e8e2d4', speed: 2.5, up: 0.3, life: 0.5, size: 1.6 }); emit(pos, { n: 8, color: '#9dffcf', speed: 2, up: 0.5, life: 0.4, gravity: 0 }); },
    yield: (pos) => { shock(pos, '#9dffcf', 8, 1.4); pillar(pos, '#9dffcf', 1.6, 8, 1.6); emit(pos, { n: 40, shape: 'leaf', color: '#9dffcf', speed: 2, up: 2, rise: 2, gravity: -0.6, life: 2, size: 0.8, endSize: 1 }); },
    ring: (pos, color, radius = 4, life = 0.8) => shock(pos, color, radius, life),
    burst: (pos, o) => emit(pos, o),
    // building blocks for the combat effects
    emit, star, flash, puffs, shock, vshock, crack, circle, runeDisc, pillar, streak, slash, debris, dome, shatter, spikes, later, spawn, arcGeo,
    shieldTexture: shieldTexture(),
    get count() { return glow.count + matter.count + debs.length + live.length; },
    update(dt) {
      for (let i = timers.length - 1; i >= 0; i--) { const T = timers[i]; T.t -= dt; if (T.t <= 0) { timers.splice(i, 1); try { T.fn(); } catch (e) { console.error(e); } } }
      glow.update(dt); matter.update(dt);
      for (let i = live.length - 1; i >= 0; i--) {
        const L = live[i];
        L.t += dt;
        const f = Math.min(1, L.t / L.life);
        L.tick?.(f, dt, L.t);
        if (L.t >= L.life) {
          scene.remove(L.obj);
          L.obj.traverse((o) => { if (o.material && L.dispose) o.material.dispose(); });
          live.splice(i, 1);
        }
      }
      let k = 0;
      for (let i = debs.length - 1; i >= 0; i--) {
        const D = debs[i];
        D.t += dt;
        if (D.t >= D.life) { debs.splice(i, 1); continue; }
        D.vy -= 22 * dt;
        D.x += D.vx * dt; D.y += D.vy * dt; D.z += D.vz * dt;
        if (D.y < D.floor + D.s * 0.6) { D.y = D.floor + D.s * 0.6; D.vy *= -0.35; D.vx *= 0.55; D.vz *= 0.55; D.sx *= 0.5; D.sy *= 0.5; }
        D.rx += D.sx * dt; D.ry += D.sy * dt;
        const end = D.t > D.life - 0.25 ? (D.life - D.t) / 0.25 : 1;
        m4.compose(dp.set(D.x, D.y, D.z), dq.setFromEuler(de.set(D.rx, D.ry, 0)), ds.setScalar(D.s * end + 0.001));
        debMesh.setMatrixAt(k, m4);
        debMesh.setColorAt(k, D.c);
        k++;
      }
      debMesh.count = k;
      debMesh.instanceMatrix.needsUpdate = true;
      if (debMesh.instanceColor) debMesh.instanceColor.needsUpdate = true;
    },
  };
  // a camera-facing ring is approximated with a sprite-like hollow ring particle
  function vshockAtCam(pos, color, size, life) { emit(pos, { n: 1, shape: 'ring', color, size: size / 0.32, endSize: 2.2, speed: 0, up: 0, gravity: 0, life }); }
  fx.ringPop = vshockAtCam;
  fx.fire = createFireFx(fx, reduceMotion);
  return fx;
}
