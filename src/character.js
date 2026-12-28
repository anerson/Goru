// The explorer you play in third person: a rounded cartoon figure (about 1.9 m with the hat,
// facing -z) with a big friendly head, bending elbows and knees, mitten hands, a backpack and a
// lantern, and a procedural walk / run / swing animation.
//
// Clothes are built in layers so nothing sinks in and nothing pokes through:
//   0. the body (skin, a shirt-coloured torso, trousers on the legs)
//   1. sleeves, boots and the hair cap: offset copies of the limb / head shapes
//   2. garments: shells made from the torso's own profile pushed out a fixed distance, hats made
//      from the head's ellipsoid pushed out, and skirts / coat tails made of hinged panels that
//      tilt out of the way of the legs every frame (so a stride never pierces the hem)
//   3. belts, straps, the pack and long hair, laid over the layer below
import * as THREE from 'three';
import { bladeFlame, fireStage, FIRE } from './fx_fire.js';

// ---------------------------------------------------------------- geometry helpers
// a grid surface: fn(u, v) -> [x, y, z]; closedU wraps u round (no seam)
function surface(nu, nv, fn, closedU = false, flip = false) {
  const pos = [], idx = [];
  const cols = closedU ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) pos.push(...fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const i2 = closedU ? (i + 1) % nu : i + 1;
    const a = j * cols + i, b = j * cols + i2, c = (j + 1) * cols + i, d = (j + 1) * cols + i2;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
class FnCurve extends THREE.Curve {
  constructor(f) { super(); this.f = f; }
  getPoint(t, o = new THREE.Vector3()) { return o.set(...this.f(t)); }
}
const tube = (f, r, n = 64, closed = true, radial = 8) => new THREE.TubeGeometry(new FnCurve(f), n, r, radial, closed);
const lerp = (a, b, t) => a + (b - a) * t;

// the body's outline (body-local y, half-width x, half-depth z): hips (trousers) below y = 0,
// the torso above, closing under the neck
const ENVELOPE = [
  [-0.195, 0.001, 0.001], [-0.17, 0.13, 0.105], [-0.12, 0.195, 0.156], [-0.06, 0.207, 0.165], [0.0, 0.198, 0.158],
  [0.07, 0.193, 0.155], [0.18, 0.2, 0.16], [0.3, 0.218, 0.172], [0.4, 0.222, 0.175], [0.5, 0.205, 0.163],
  [0.575, 0.16, 0.128], [0.62, 0.09, 0.075], [0.635, 0.001, 0.001],
];
function envAt(y) {
  const E = ENVELOPE;
  if (y <= E[0][0]) return [E[0][1], E[0][2]];
  for (let k = 1; k < E.length; k++) if (y <= E[k][0]) {
    const t = (y - E[k - 1][0]) / (E[k][0] - E[k - 1][0]);
    return [lerp(E[k - 1][1], E[k][1], t), lerp(E[k - 1][2], E[k][2], t)];
  }
  return [E[E.length - 1][1], E[E.length - 1][2]];
}
// a lathe-like solid along the envelope between y0 and y1 (rows taken from the table, so the
// torso and the shells over it share the same curve)
function bodyGeo(y0, y1, d = 0, seg = 36) {
  const ys = [y1, ...ENVELOPE.map((e) => e[0]).filter((y) => y < y1 && y > y0).reverse(), y0];
  return surface(seg, ys.length - 1, (u, v) => {
    const y = ys[Math.round(v * (ys.length - 1))];
    const [rx, rz] = envAt(y);
    const a = u * Math.PI * 2;
    return [Math.sin(a) * (rx + d), y, Math.cos(a) * (rz + d)];
  }, true);
}
// a garment shell: the envelope pushed out by d between y0 and y1, optionally open at the front
// (a = 0 is the back, +z; a = ±π the front, -z); `flare` widens the lower edge a little
function shellGeo(y0, y1, d, { gap = 0, rings = 18, seg = 44, flare = 0 } = {}) {
  return surface(seg, rings, (u, v) => {
    const y = lerp(y1, y0, v);
    const [rx, rz] = envAt(y);
    const a = gap ? -Math.PI + gap + u * 2 * (Math.PI - gap) : u * Math.PI * 2;
    const f = d + flare * Math.max(0, (v - 0.6) / 0.4) ** 2;
    return [Math.sin(a) * (rx + f), y, Math.cos(a) * (rz + f)];
  }, !gap);
}
// a ring round the body at height y, d out from the envelope
const ringGeo = (y, d, r) => { const [rx, rz] = envAt(y); return tube((t) => [Math.sin(t * 6.2832) * (rx + d), y, Math.cos(t * 6.2832) * (rz + d)], r); };
// a tapered limb: rounded at both ends, radius r0 at the joint (y = 0) and r1 at the far end
function pill(len, r0, r1, seg = 18) {
  const pts = [];
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (k / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r1, -len + r1 + Math.sin(a) * r1)); }
  for (let k = 0; k <= 6; k++) { const a = (k / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r0 + 1e-4, -r0 + Math.sin(a) * r0)); }
  return new THREE.LatheGeometry(pts, seg);
}
// a sleeve / trouser layer over pill(len, r0, r1): the same joint centres, d thicker; it ends at
// `end` (open, with a slight flare) or closes round the far joint when end is null
function sleeveGeo(len, r0, r1, d, end = null, flare = 0, seg = 18) {
  const pts = [];
  const R0 = r0 + d, R1 = r1 + d;
  for (let k = 6; k >= 0; k--) { const a = (k / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * R0 + 1e-4, -r0 + Math.sin(a) * R0)); }
  if (end === null) {
    for (let k = 6; k >= 0; k--) { const a = -Math.PI / 2 + (k / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * R1 + 1e-4, -len + r1 + Math.sin(a) * R1)); }
  } else {
    const rAt = (y) => lerp(R0, R1, Math.min(1, Math.max(0, (-y - r0) / (len - r0 - r1))));
    for (let k = 1; k <= 6; k++) { const y = lerp(-r0, end, k / 6); pts.push(new THREE.Vector2(rAt(y) + flare * (k / 6) ** 3, y)); }
  }
  return new THREE.LatheGeometry(pts.reverse(), seg);
}

// the head (head-local, before the head group's 1.2 scale): an ellipsoid; hair and hats are
// the same ellipsoid pushed out. phi = 0 is the face (-z), theta = 0 the crown.
const HEAD = { a: 0.129, b: 0.151, c: 0.14 };
const blend3 = (phi, f, s, b) => { const c = Math.cos(phi); return s + (f - s) * Math.max(0, c) + (b - s) * Math.max(0, -c); };
const headPt = (th, phi, d, sy = 1) => [Math.sin(th) * Math.sin(phi) * (HEAD.a + d), Math.cos(th) * (HEAD.b + d) * sy, -Math.sin(th) * Math.cos(phi) * (HEAD.c + d)];
// a cap from theta0 (per direction) to theta1 (per direction); edges given as [front, side, back] in units of π
function capGeo(d, edge, { from = null, sy = 1, nu = 44, nv = 14 } = {}) {
  return surface(nu, nv, (u, v) => {
    const phi = u * Math.PI * 2;
    const t1 = blend3(phi, ...edge) * Math.PI, t0 = from ? blend3(phi, ...from) * Math.PI : 0;
    return headPt(lerp(t0, t1, v), phi, d, sy);
  }, true, true);
}
const capEdge = (d, edge, sy = 1) => (t) => { const phi = t * Math.PI * 2; return headPt(blend3(phi, ...edge) * Math.PI, phi, d, sy); };

// ---------------------------------------------------------------- the character
// Options let the same figure dress the villagers: colours, no lantern light, no backpack.
export function createCharacter({ name = 'player', skin: skinC = '#c99674', shirt: shirtC = '#2f7f86', pants: pantsC = '#3a3226', hat = '#7a4b2a', light = true, pack = true, scale = 1 } = {}) {
  const root = new THREE.Group();
  root.name = name;
  root.userData.character = true;   // the cartoon pass gives characters an outline
  root.scale.setScalar(scale);
  const cloth = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide });
  const skin = new THREE.MeshStandardMaterial({ color: skinC, roughness: 0.75 });
  const shirt = cloth(shirtC, 0.8);
  const pants = cloth(pantsC, 0.9);
  const leather = cloth(hat, 0.7);
  const linen = cloth('#e6dcc2', 0.9);
  const dark = cloth('#2a2018', 0.6);
  const hairMat = cloth('#2a2018', 0.65);
  const iris = new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.25 });
  const metal = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.8, roughness: 0.35 });
  const steel = new THREE.MeshStandardMaterial({ color: '#a3abb5', metalness: 0.65, roughness: 0.35, side: THREE.DoubleSide });
  const leaf = cloth('#5f9a3c', 0.7);
  const sole = cloth('#3a2a1c', 0.8);
  // clip: metadata for the clipping check (tests): region / layer of the part and, for clothes,
  // the regions it covers and its layer there
  const add = (parent, geo, mat, x, y, z, clip = null) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    if (clip) m.userData.clip = clip;
    parent.add(m);
    return m;
  };

  const body = new THREE.Group();          // everything above the hips, leans when running
  body.position.y = 0.95;
  root.add(body);
  // torso (shirt, or the linen undershirt under a vest or coat) and the hips (trousers)
  const torso = add(body, bodyGeo(0.0, 0.635), shirt, 0, 0, 0, { region: 'torso', layer: 0 });
  add(body, bodyGeo(-0.195, 0.05), pants, 0, 0, 0, { region: 'torso', layer: 0 });
  add(body, new THREE.CylinderGeometry(0.06, 0.07, 0.12, 16), skin, 0, 0.65, 0, { region: 'neck', layer: 0 });   // neck

  // head: face, eyes, nose, ears (hair and hats come with the style)
  const head = new THREE.Group();
  head.position.set(0, 0.79, 0);
  head.scale.setScalar(1.2);          // a big friendly cartoon head
  body.add(head);
  add(head, new THREE.SphereGeometry(0.14, 32, 24), skin, 0, 0, 0, { region: 'head', layer: 0 }).scale.set(HEAD.a / 0.14, HEAD.b / 0.14, 1);
  const eyeDark = new THREE.MeshStandardMaterial({ color: '#140e0a', roughness: 0.2 });
  const white = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.4 });
  const blush = new THREE.MeshStandardMaterial({ color: '#f08a7a', roughness: 0.8, transparent: true, opacity: 0.5 });
  for (const sx of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.04, 18, 14), white, sx * 0.052, 0.018, -0.112).scale.set(1, 1.1, 0.55);   // big cartoon eyes
    add(head, new THREE.SphereGeometry(0.025, 14, 10), iris, sx * 0.052, 0.012, -0.128).scale.set(1, 1.05, 0.6);   // coloured iris
    add(head, new THREE.SphereGeometry(0.013, 10, 8), eyeDark, sx * 0.052, 0.012, -0.141).scale.set(1, 1, 0.5);   // pupil
    add(head, new THREE.SphereGeometry(0.007, 8, 6), white, sx * 0.052 + 0.009, 0.024, -0.146);                    // sparkle
    add(head, new THREE.SphereGeometry(0.026, 12, 8), blush, sx * 0.085, -0.04, -0.105).scale.set(1, 0.6, 0.4);   // rosy cheeks
    add(head, new THREE.SphereGeometry(0.033, 12, 10), skin, sx * 0.13, -0.012, 0.005, { region: 'head', layer: 0 }).scale.set(0.5, 1, 0.8); // ears
    const brow = add(head, new THREE.CapsuleGeometry(0.007, 0.034, 4, 8), hairMat, sx * 0.052, 0.062, -0.124);   // soft brows
    brow.rotation.z = Math.PI / 2 + sx * 0.18;
  }
  add(head, new THREE.SphereGeometry(0.022, 12, 10), skin, 0, -0.02, -0.14).scale.set(0.9, 1.2, 1);       // nose
  add(head, new THREE.TorusGeometry(0.024, 0.006, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: '#7a3a2e' }), 0, -0.056, -0.128).rotation.z = Math.PI; // smile

  // two-part limbs: upper pivot at the shoulder / hip, lower pivot at the elbow / knee
  const limb = (parent, x, y, len1, len2, r0, r1, r2, mat, region, tag) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.userData.limb = tag;
    parent.add(pivot);
    const upper = add(pivot, pill(len1 + r1, r0, r1), mat, 0, 0, 0, { region, layer: 0, limb: tag });
    const lower = new THREE.Group();
    lower.position.y = -len1;
    lower.userData.limb = tag;
    pivot.add(lower);
    const fore = add(lower, pill(len2, r1 * 0.98, r2), mat, 0, 0, 0, { region, layer: 0, limb: tag });
    Object.assign(pivot.userData, { lower, upper, fore, dims: { len1, len2, r0, r1, r2 } });
    return pivot;
  };
  const LEG = { len1: 0.43, len2: 0.45, r0: 0.105, r1: 0.078, r2: 0.064 };
  const ARM = { len1: 0.27, len2: 0.27, r0: 0.07, r1: 0.058, r2: 0.05 };
  const legL = limb(root, -0.1, 0.95, LEG.len1, LEG.len2, LEG.r0, LEG.r1, LEG.r2, pants, 'leg', 'legL');
  const legR = limb(root, 0.1, 0.95, LEG.len1, LEG.len2, LEG.r0, LEG.r1, LEG.r2, pants, 'leg', 'legR');
  const armL = limb(body, -0.255, 0.54, ARM.len1, ARM.len2, ARM.r0, ARM.r1, ARM.r2, skin, 'arm', 'armL');
  const armR = limb(body, 0.255, 0.54, ARM.len1, ARM.len2, ARM.r0, ARM.r1, ARM.r2, skin, 'arm', 'armR');
  const shinL = legL.userData.lower, shinR = legR.userData.lower, foreL = armL.userData.lower, foreR = armR.userData.lower;
  for (const a of [armL, armR]) {   // a mitten with a thumb
    const p = a.userData.lower;
    add(p, new THREE.SphereGeometry(0.058, 16, 12), skin, 0, -ARM.len2 - 0.01, -0.005).scale.set(0.85, 1.15, 0.75);
    add(p, new THREE.SphereGeometry(0.024, 10, 8), skin, 0, -ARM.len2 + 0.005, -0.045).scale.set(1, 1.4, 1);
  }

  // the backpack (behind: +z), clear of every garment: a rounded pack, a rolled blanket, two straps
  const BACK = 0.333;
  if (pack) {
    add(body, new THREE.CapsuleGeometry(0.13, 0.16, 8, 18), leather, 0, 0.3, BACK, { region: 'pack', covers: { torso: 4 }, closed: true }).scale.set(1.25, 1, 0.7);
    add(body, new THREE.SphereGeometry(0.06, 12, 10), dark, 0, 0.22, BACK + 0.085).scale.set(1.3, 1, 0.6);           // a front pocket
    const roll = add(body, new THREE.CapsuleGeometry(0.058, 0.26, 6, 14), new THREE.MeshStandardMaterial({ color: '#7a3a2a', roughness: 0.9 }), 0, 0.04, BACK + 0.01, { region: 'pack', covers: { torso: 4 }, closed: true });
    roll.rotation.z = Math.PI / 2;
  }
  const lantern = add(body, new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd28a').multiplyScalar(2) }), 0.24, 0.22, BACK + 0.03);

  let staffMesh = null, sceptre = null;
  if (pack) {
    // the explorer's staff: upright in the right fist, a little forward and out from the hip (the arm hangs outward,
    // so the shaft never passes through the body)
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.5, 10), leather);
    staff.geometry.translate(0, 0.2, 0);   // grip a third of the way up the shaft
    staff.position.set(0.02, -0.29, -0.02);
    staff.rotation.set(-0.3, 0, -0.12);
    staff.castShadow = true;
    staff.userData.gear = true;
    foreR.add(staff);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color('#9dffcf').multiplyScalar(1.5) }));
    tip.position.set(0, 0.95, 0);
    staff.add(tip);
    staffMesh = staff;
    // the Cajado do GM: gold shaft, a crown of leaves and a living sap crystal
    sceptre = new THREE.Group();
    sceptre.position.copy(staff.position);
    sceptre.rotation.copy(staff.rotation);
    const gold = new THREE.MeshStandardMaterial({ color: '#d9a531', metalness: 0.9, roughness: 0.25, emissive: '#5a3a08', emissiveIntensity: 0.4 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.7, 8), gold);
    shaft.position.y = 0.2;
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 14), gold);
    crown.position.y = 1.05; crown.rotation.x = Math.PI / 2;
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color('#9dffcf').multiplyScalar(2.4) }));
    heart.position.y = 1.22;
    const aura = new THREE.PointLight('#9dffcf', 12, 8, 2);
    aura.position.y = 1.25;
    for (const m of [shaft, crown, heart]) m.userData.gear = true;
    sceptre.add(shaft, crown, heart, aura);
    sceptre.visible = false;
    sceptre.userData.heart = heart;
    foreR.add(sceptre);
  }

  // A soft light carried by the explorer, so dark corners stay readable.
  if (light) {
    const glow = new THREE.PointLight('#ffd9a0', 6, 9, 2);
    glow.position.set(0, 1.3, 0.4);
    root.add(glow);
  }
  lantern.visible = pack;

  // ---------------------------------------------------------------- hem panels
  // Skirts, robes, coat tails and tassets are rings of panels hinged at the waist. Each frame
  // every panel tilts out just enough to pass outside the legs (sampled along thigh, shin and
  // boot), so a stride, a run or a lunge never pushes a knee through the cloth.
  let panels = [];
  let legPad = () => 0;   // extra leg radius from the boots (set by the style), by shin-local y
  const _inv = new THREE.Matrix4(), _p = new THREE.Vector3();
  const legPts = [];      // [x, y, z, r] in body space, refilled each frame
  function sampleLegs() {
    legPts.length = 0;
    root.updateMatrixWorld(true);
    _inv.copy(body.matrixWorld).invert();
    for (const leg of [legL, legR]) {
      const lower = leg.userData.lower;
      for (let k = 1; k <= 5; k++) {   // (the top of the thigh is inside the hips)
        const s = (k / 5) * LEG.len1;
        _p.set(0, -s, 0).applyMatrix4(leg.matrixWorld).applyMatrix4(_inv);
        legPts.push([_p.x, _p.y, _p.z, lerp(LEG.r0, LEG.r1, k / 5)]);
      }
      for (let k = 1; k <= 9; k++) {
        const s = (k / 9) * LEG.len2;
        _p.set(0, -s, 0).applyMatrix4(lower.matrixWorld).applyMatrix4(_inv);
        legPts.push([_p.x, _p.y, _p.z, Math.max(lerp(LEG.r1, LEG.r2, k / 9), legPad(-s))]);
      }
      for (const [y, z] of [[-LEG.len2 - 0.02, -0.21], [-LEG.len2 - 0.02, -0.1], [-LEG.len2 - 0.02, 0.06]]) {   // toe, instep and heel
        _p.set(0, y, z).applyMatrix4(lower.matrixWorld).applyMatrix4(_inv);
        legPts.push([_p.x, _p.y, _p.z, 0.095]);
      }
    }
  }
  function dress(dt) {
    if (!panels.length) return;
    sampleLegs();
    for (const P of panels) {
      let need = P.base;
      for (const [x, y, z, r] of legPts) {
        const rx = x - P.H.x, ry = y - P.H.y, rz = z - P.H.z;
        const h = -ry;
        if (h < 0.015 || h > P.len + r) continue;
        const lat = rx * P.t.x + rz * P.t.z;
        if (Math.abs(lat) > P.hw * (1 + P.flare * Math.min(1, h / P.len)) + r) continue;
        const out = rx * P.n.x + rz * P.n.z + r + 0.035;
        if (out <= 0) continue;
        need = Math.max(need, Math.atan2(out, h));
      }
      P.need = Math.min(need, 1.55);
    }
    // neighbours follow a pushed panel part of the way, so the hem bulges instead of splitting
    const n = panels.length, ring = panels[0].ring;
    for (let k = 0; k < n; k++) {
      const P = panels[k];
      let need = P.need;
      for (let j = 0; j < n; j++) {
        if (panels[j].group !== P.group) continue;
        let dk = Math.abs(j - k);
        if (ring) dk = Math.min(dk, n - dk);
        need = Math.max(need, panels[j].need - dk * P.fall);
      }
      P.a = need >= P.a ? need : Math.max(need, P.a - dt * 2.5);   // opens at once, settles back gently
      P.tilt.rotation.x = -P.a;
    }
  }
  // a ring of `count` panels hinged at height y0, d out from the body, over the angle range
  // [a0, a1] (0 = back, ±π = front), each `len` long, widening by `flare` at the hem
  function skirt(mat, { y0, d, len, count, a0 = -Math.PI, a1 = Math.PI, base = 0.12, flare = 0.2, cover = 2 }) {
    const [rx, rz] = envAt(y0);
    const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
    const step = (a1 - a0) / (full ? count : count - 1);
    for (let k = 0; k < count; k++) {
      const a = full ? a0 + step * (k + 0.5) : a0 + step * k;
      const H = new THREE.Vector3(Math.sin(a) * (rx + d), y0, Math.cos(a) * (rz + d));
      const n = new THREE.Vector3(Math.sin(a) / (rx + d), 0, Math.cos(a) / (rz + d)).normalize();
      const yaw = Math.atan2(n.x, n.z);
      const t = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const next = new THREE.Vector3(Math.sin(a + step) * (rx + d), y0, Math.cos(a + step) * (rz + d));
      const hw = (H.distanceTo(next) / 2) * (1.2 + 0.4 * len);
      const R = (rx + rz) / 2 + d;
      const yawG = new THREE.Group();
      yawG.position.copy(H); yawG.rotation.y = yaw;
      const tilt = new THREE.Group();
      yawG.add(tilt);
      const geo = surface(4, 6, (u, v) => {
        const s = v * len, w = hw * (1 + flare * v), x = (u - 0.5) * 2 * w;
        return [x, -s, -(x * x) / (2 * (R + s * 0.4))];
      });
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.userData.clip = { region: 'skirt', covers: { torso: cover, leg: cover } };
      tilt.add(m);
      body.add(yawG);
      styleParts.push({ parent: body, mesh: yawG });
      panels.push({ H, n, t, hw, len, flare, base, a: base, tilt, ring: full, group: y0, fall: len > 0.5 ? 0.04 : 0.09 });
    }
  }

  let phase = 0, heading = 0, amount = 0, swingT = 0, rollT = 0;
  // arms hang a little away from the body, so hands and held gear clear the clothes
  const ARM_OUT = 0.13;

  // speed in m/s on the ground, flying flag, the direction of travel (yaw) and dt
  function update(dt, { x, y, z, speed, flying, moveYaw, back = false }) {
    root.position.set(x, y, z);
    if (speed > 0.3 && moveYaw !== null) {
      // turn toward the direction of travel, frame-rate independent, through the short way round
      const d = Math.atan2(Math.sin(moveYaw - heading), Math.cos(moveYaw - heading));
      heading += d * (1 - Math.exp(-12 * dt));
    }
    root.rotation.y = heading;
    const target = flying ? 0 : Math.min(speed / 6, 1.6);
    amount += (target - amount) * (1 - Math.exp(-10 * dt));
    phase += dt * (4 + speed * 0.9) * (back ? -1 : 1);   // backpedal: the legs cycle in reverse
    const swing = Math.sin(phase) * 0.7 * Math.min(amount, 1.2);
    legL.rotation.x = swing; legR.rotation.x = -swing;
    armL.rotation.x = -swing * 0.8; armR.rotation.x = swing * 0.8;
    armL.rotation.z = -ARM_OUT; armR.rotation.z = ARM_OUT;
    // knees fold as each foot comes through, elbows stay soft and pump when running
    const a1 = Math.min(amount, 1.2);
    shinL.rotation.x = -Math.max(0, Math.sin(phase + 1.1)) * 1.0 * a1 - 0.05;
    shinR.rotation.x = -Math.max(0, Math.sin(phase + 1.1 + Math.PI)) * 1.0 * a1 - 0.05;
    foreL.rotation.x = foreR.rotation.x = 0.25 + 0.55 * Math.min(amount, 1.4);
    body.position.y = 0.95 + Math.abs(Math.cos(phase)) * 0.05 * amount;
    body.rotation.x = -0.12 * Math.max(0, amount - 0.8);
    if (flying) {
      // arms out like a glider, legs trailing
      armL.rotation.z = -1.2; armR.rotation.z = 1.2; armL.rotation.x = armR.rotation.x = 0;
      legL.rotation.x = legR.rotation.x = 0.35 + Math.sin(phase * 0.5) * 0.08;
      shinL.rotation.x = shinR.rotation.x = -0.5;
      foreL.rotation.x = foreR.rotation.x = 0.15;
      body.rotation.x = -0.25;
    }
    if (swingT > 0) {
      // weapon swing (0.3 s): the right arm rises up in front, the shoulder winds back, then it
      // chops down and forward; the arm stays out to the side so the weapon passes in front of
      // the body, never through it
      swingT = Math.max(0, swingT - dt);
      const k = 1 - swingT / 0.3;
      const up = k < 0.4 ? Math.sin((k / 0.4) * Math.PI / 2) : 1 - (k - 0.4) / 0.6;
      armR.rotation.x = 2.5 * up + 0.35 * (1 - up);
      armR.rotation.z = ARM_OUT + 0.3 * up;
      foreR.rotation.x = 0.2 + 0.2 * (1 - up);
      body.rotation.y = k < 0.4 ? -0.3 * up : -0.3 + 0.65 * (k - 0.4) / 0.6;
    } else body.rotation.y = 0;
    if (rollT > 0) {
      // dodge roll: tuck and spin forward once
      rollT = Math.max(0, rollT - dt);
      const k = 1 - rollT / 0.32;
      body.rotation.x = -Math.PI * 2 * k;
      body.position.y = 0.6 + Math.sin(Math.PI * k) * 0.15;
      legL.rotation.x = legR.rotation.x = 1.4 * Math.sin(Math.PI * k);
      shinL.rotation.x = shinR.rotation.x = -2.2 * Math.sin(Math.PI * k);
    }
    lantern.material.color.setScalar(1.6 + Math.sin(phase * 0.7) * 0.15).multiply(new THREE.Color('#ffd28a'));
    dress(dt);
  }

  // villagers: stand, breathe, turn to face someone
  function idle(dt, t, faceYaw) {
    if (faceYaw !== null && faceYaw !== undefined) {
      const d = Math.atan2(Math.sin(faceYaw - heading), Math.cos(faceYaw - heading));
      heading += d * (1 - Math.exp(-5 * dt));
      root.rotation.y = heading;
    }
    body.position.y = 0.95 + Math.sin(t * 1.6) * 0.012;
    armL.rotation.x = Math.sin(t * 1.1) * 0.05; armR.rotation.x = -armL.rotation.x;
    armL.rotation.z = -ARM_OUT - 0.02; armR.rotation.z = ARM_OUT + 0.02;
    foreL.rotation.x = foreR.rotation.x = 0.3 + Math.sin(t * 1.3) * 0.04;
    shinL.rotation.x = shinR.rotation.x = -0.04;
    dress(dt);
  }

  function setWeapon(id) {
    if (!staffMesh) return;
    staffMesh.visible = id !== 'gm';
    sceptre.visible = id === 'gm';
  }

  // crafted gear: the weapon recolours the staff and its tip (and grows a blade from tier 4),
  // an outfit recolours shirt, trousers and hat, adds a cape and a soft glow
  const base = { shirt: shirtC, pants: pantsC, hat };
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.85, 1, 4), new THREE.MeshStandardMaterial({ color: '#888', roughness: 0.9, side: THREE.DoubleSide }));
  cape.position.set(0, 0.2, BACK + 0.13);
  cape.rotation.x = 0.12;
  cape.visible = false;
  body.add(cape);
  const staffMat = staffMesh ? staffMesh.material.clone() : null;
  if (staffMesh) staffMesh.material = staffMat;
  let blade = null, gearTier = 0;
  function setWeaponLook(look, tier = 0) {
    if (tier !== gearTier) { gearTier = tier; if (gearKind === 'fogo') buildGear('fogo'); }   // the fire sword grows with each floor
    if (!staffMesh) return;
    staffMat.color.set(look?.color ?? hat);
    const tip = staffMesh.children[0];
    tip.material.color.set(new THREE.Color(look?.tip ?? '#9dffcf').multiplyScalar(1.6));
    tip.scale.setScalar(1 + tier * 0.12);
    if (blade) { staffMesh.remove(blade); blade = null; }
    if (tier >= 4) {
      blade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.45, 4), new THREE.MeshStandardMaterial({ color: look.tip, emissive: look.tip, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 }));
      blade.position.y = 1.15;
      staffMesh.add(blade);
    }
  }
  function setOutfit(look) {
    const L = look ?? base;
    shirt.color.set(L.shirt ?? base.shirt);
    pants.color.set(L.pants ?? base.pants);
    leather.color.set(L.hat ?? base.hat);
    shirt.emissive.set(L.glow ?? '#000000');
    shirt.emissiveIntensity = L.glow ? 0.25 : 0;
    cape.visible = !!L.cape;
    if (L.cape) cape.material.color.set(L.cape);
  }

  // ---- classes (the five of the manual) and the player's own look ----
  // Each class holds its own weapon: the Guerreiro a sword and a round shield, the Mago a
  // glowing staff, the Sábio a field book, the Ladino two daggers, the Arqueiro a bow and quiver.
  const gearMat = (c, e) => new THREE.MeshStandardMaterial({ color: c, emissive: e ?? '#000000', emissiveIntensity: e ? 0.6 : 0, roughness: 0.5, metalness: 0.2 });
  let gearParts = [];   // { parent, mesh } of the current class's gear, removed on a class change
  let gearKind = null;
  function buildGear(kind) {
    for (const { parent, mesh } of gearParts) parent.remove(mesh);
    gearParts = [];
    // a holder at the hand (or on the back) that the gear's meshes hang from
    const grip = (parent, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const g = new THREE.Group();
      g.position.set(x, y, z); g.rotation.set(rx, ry, rz);
      parent.add(g); gearParts.push({ parent, mesh: g });
      return g;
    };
    const put = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true;
      o.userData.gear = true;
      parent.add(o);
      return o;
    };
    // Every piece sits in the fist or on the outer side of the forearm, and the arms hang out
    // from the body: nothing crosses the torso in idle, walk, run or the swing.
    if (kind === 'fogo') {
      // a two-handed greatsword of dark steel with a glowing groove, wrapped in flames. Every floor's
      // weapon makes it longer and hotter; at tiers 2 and 4 the fire changes colour (fx_fire.js)
      const stage = fireStage(gearTier), F = FIRE[stage], L = 0.86 + gearTier * 0.045, W = 0.105 + gearTier * 0.006;
      const sw = grip(foreR, 0.02, -0.29, -0.01, 0, -0.18, 0);
      const dark = gearMat(['#3a3236', '#4a3634', '#6a4a3a'][stage]), trim = gearMat(['#7a5a3a', '#b07a34', '#f0c860'][stage], '#4a1a04');
      const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(F.body).multiplyScalar(1.5 + stage * 0.4) });
      put(sw, new THREE.CylinderGeometry(0.024, 0.024, 0.3, 8), gearMat('#3a1c14'), 0, 0, 0.05, Math.PI / 2);   // long grip
      put(sw, new THREE.OctahedronGeometry(0.05, 0), hot, 0, 0, 0.23).userData.hasOutline = true;                // ember pommel
      for (const s of [-1, 1]) put(sw, new THREE.ConeGeometry(0.035, 0.2, 5), trim, s * 0.11, 0, -0.13, 0, s * 0.45, s * -Math.PI / 2);   // swept guard
      put(sw, new THREE.BoxGeometry(W, 0.026, L), dark, 0, 0, -0.1 - L / 2);                                      // blade
      put(sw, new THREE.ConeGeometry(W * 0.71, 0.17, 4), dark, 0, 0, -0.185 - L, -Math.PI / 2, Math.PI / 4).scale.set(1, 1, 0.28);
      put(sw, new THREE.BoxGeometry(W * 0.32, 0.032, L * 0.94), hot, 0, 0, -0.12 - L / 2).userData.hasOutline = true;   // glowing groove
      const flame = bladeFlame(L + 0.34, stage, 0.6 + gearTier * 0.07);
      flame.position.z = -0.08;
      sw.add(flame);
    } else if (kind === 'guerreiro') {
      // sword in the right fist, pointing forward and a little out, away from the body
      const sw = grip(foreR, 0.02, -0.29, -0.01, 0, -0.18, 0);
      const steelG = gearMat('#c9ced6', '#3a4a5a'), hilt = gearMat('#7a5a2a'), gold = gearMat('#c9a24a', '#5a3a08');
      put(sw, new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), hilt, 0, 0, 0, Math.PI / 2);              // grip
      put(sw, new THREE.SphereGeometry(0.032, 10, 8), gold, 0, 0, 0.09);                                    // pommel
      put(sw, new THREE.BoxGeometry(0.2, 0.035, 0.04), gold, 0, 0, -0.09);                                  // cross-guard
      put(sw, new THREE.BoxGeometry(0.075, 0.018, 0.68), steelG, 0, 0, -0.44);                              // blade
      put(sw, new THREE.ConeGeometry(0.053, 0.1, 4), steelG, 0, 0, -0.83, -Math.PI / 2, Math.PI / 4).scale.set(1, 1, 0.34); // point
      // round shield strapped to the outer side of the left forearm, face out and a bit forward
      const sh = grip(foreL, -0.11, -0.15, -0.02, 0, -0.25, 0);
      put(sh, new THREE.CylinderGeometry(0.27, 0.27, 0.05, 24), gearMat('#7a4a2a'), 0, 0, 0, 0, 0, Math.PI / 2);
      put(sh, new THREE.TorusGeometry(0.255, 0.03, 6, 24), gold, -0.012, 0, 0, 0, Math.PI / 2, 0);        // rim
      put(sh, new THREE.SphereGeometry(0.07, 12, 8), gold, -0.03, 0, 0).scale.set(0.6, 1, 1);               // boss
    } else if (kind === 'sabio') {
      // a field book held upright in the left fist, against the outer thigh
      const bk = grip(foreL, -0.06, -0.3, -0.02, 0, 0, 0.12);
      put(bk, new THREE.BoxGeometry(0.05, 0.3, 0.23), gearMat('#7a4a2a'), 0, -0.04, 0);
      put(bk, new THREE.BoxGeometry(0.04, 0.27, 0.215), gearMat('#f0e6c8'), 0, -0.04, 0.012);
    } else if (kind === 'ladino') {
      // two daggers, blades forward out of each fist and angled out from the body
      for (const [fore, sx] of [[foreR, 1], [foreL, -1]]) {
        const dg = grip(fore, sx * 0.02, -0.29, -0.01, 0, -sx * 0.25, 0);
        put(dg, new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), gearMat('#4a3018'), 0, 0, 0, Math.PI / 2);
        put(dg, new THREE.BoxGeometry(0.11, 0.025, 0.03), gearMat('#c9a24a'), 0, 0, -0.07);
        put(dg, new THREE.BoxGeometry(0.045, 0.012, 0.3), gearMat('#c0c4cc'), 0, 0, -0.22);
      }
    } else if (kind === 'arqueiro') {
      // longbow upright in the left fist, belly forward, string behind the hand, out from the hip
      const bw = grip(foreL, -0.05, -0.29, -0.02, -0.3, 0, 0.12);
      const bend = Math.PI * 0.8, R = 0.45, half = bend / 2;
      const limbs = new THREE.TorusGeometry(R, 0.022, 6, 24, bend).rotateZ(-half).rotateY(Math.PI / 2);   // arc in the y-z plane, belly toward -z
      put(bw, limbs, gearMat('#8a5a2a'), 0, 0, R);
      put(bw, new THREE.CylinderGeometry(0.004, 0.004, 2 * R * Math.sin(half), 4), gearMat('#e8e2d0'), 0, 0, R - R * Math.cos(half));   // string
      // quiver slung diagonally on the back, beside the pack
      const qv = grip(body, 0.21, 0.42, BACK + 0.05, 0.2, 0, -0.35);
      put(qv, new THREE.CylinderGeometry(0.075, 0.06, 0.5, 12), gearMat('#4a3018'), 0, 0, 0);
      for (let k = 0; k < 3; k++) put(qv, new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4), gearMat('#e8e2d0'), (k - 1) * 0.03, 0.3, 0);
    }
    gearKind = kind;
  }
  function setClass(id) {
    // the staff stays with the Mago (glowing) and the Sábio (carved), other classes hold their own
    if (staffMesh) { staffMesh.visible = id === 'mago'; if (id === 'mago') { staffMat.color.set('#5a3a8a'); staffMesh.children[0].material.color.set(new THREE.Color('#c59bff').multiplyScalar(2)); } }
    if (id !== gearKind) buildGear(id);
  }

  // ---- clothing styles chosen at creation. Unknown or missing values fall back to the default,
  // so old saved profiles still load. The colours come from the materials above, so outfits and
  // colour choices keep working on every style.
  const TOPS = ['tunica', 'camisa', 'colete', 'manto', 'armadura', 'casaco'];
  const HEADS = ['chapeu', 'nada', 'capuz', 'elmo', 'bandana', 'coroa', 'gorro'];
  const HAIRS = ['curto', 'longo', 'rabo', 'coque', 'cacheado', 'trancas', 'careca'];
  const FEET = ['botas', 'canoalto', 'sapatos'];
  const style = { top: 'tunica', head: 'chapeu', hair: 'curto', boots: 'botas' };
  const pick = (v, list, cur) => (v === undefined ? cur : list.includes(v) ? v : list[0]);

  // the player's own look: skin, hair, eyes, clothes and details chosen at creation
  function setAppearance(a = {}) {
    if (a.skin) skin.color.set(a.skin);
    if (a.hair) hairMat.color.set(a.hair);
    if (a.eyes) iris.color.set(a.eyes);
    if (a.shirt) { base.shirt = a.shirt; shirt.color.set(a.shirt); }
    if (a.pants) { base.pants = a.pants; pants.color.set(a.pants); }
    const acc = a.accent || a.hat;
    if (acc) { base.hat = acc; leather.color.set(acc); }
    if (a.boots !== undefined && pick(a.boots, FEET, style.boots) !== style.boots) setStyle({ boots: a.boots });
  }

  let styleParts = [];
  function setStyle(st = {}) {
    style.top = pick(st.top, TOPS, style.top);
    style.head = pick(st.head, HEADS, style.head);
    style.hair = pick(st.hair ?? st.hairStyle, HAIRS, style.hair);
    style.boots = pick(st.boots, FEET, style.boots);
    for (const { parent, mesh } of styleParts) {
      parent.remove(mesh);
      mesh.traverse((o) => { if (o.isMesh && !o.userData.outline) o.geometry.dispose(); });
    }
    styleParts = [];
    panels = [];
    const put = (parent, geo, m, x, y, z, clip = null, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true;
      if (clip) o.userData.clip = clip;
      parent.add(o); styleParts.push({ parent, mesh: o });
      return o;
    };
    const top = style.top, hd = style.head, hr = style.hair, ft = style.boots;

    // ---- arms: sleeves over the skin arm (full, short or bell), the shoulder cap, cuffs
    const sleeveMat = top === 'colete' ? linen : shirt;
    torso.material = top === 'colete' || top === 'casaco' ? linen : shirt;
    for (const [arm, sx] of [[armL, -1], [armR, 1]]) {
      const lower = arm.userData.lower, tag = arm.userData.limb;
      arm.userData.upper.visible = top === 'camisa';   // a full sleeve hides the upper arm (and its outline)
      const A = ARM, D = 0.013;
      const sl = (p, geo) => put(p, geo, sleeveMat, 0, 0, 0, { region: 'arm', limb: tag, layer: 1, covers: { limb: 1 } });
      put(arm, new THREE.SphereGeometry(A.r0 + 0.02, 18, 14), sleeveMat, 0, -0.012, 0, { region: 'arm', limb: tag, layer: 1, closed: true }).scale.set(1, 0.95, 0.95);   // shoulder
      if (top === 'camisa') {
        sl(arm, sleeveGeo(A.len1 + A.r1, A.r0, A.r1, D, -0.17, 0.008));
        put(arm, tube((t) => { const a = t * 6.2832; return [Math.sin(a) * 0.081, -0.168, Math.cos(a) * 0.081]; }, 0.011, 24), sleeveMat, 0, 0, 0, { region: 'arm', limb: tag, covers: { limb: 2 }, closed: true });   // hem
      } else {
        sl(arm, sleeveGeo(A.len1 + A.r1, A.r0, A.r1, D));
        if (top === 'manto') sl(lower, sleeveGeo(A.len2, A.r1 * 0.98, A.r2, D, -0.17, 0.035));
        else sl(lower, sleeveGeo(A.len2, A.r1 * 0.98, A.r2, D, -0.2, 0.004));
        const cuffR = top === 'manto' ? 0.104 : 0.067;
        const cuffY = top === 'manto' ? -0.17 : -0.19;
        if (top !== 'armadura') put(lower, tube((t) => { const a = t * 6.2832; return [Math.sin(a) * cuffR, cuffY, Math.cos(a) * cuffR]; }, 0.013, 28), top === 'manto' || top === 'casaco' ? leather : dark, 0, 0, 0, { region: 'arm', limb: tag, covers: { limb: 3 }, closed: true });
      }
      if (top === 'armadura') {
        // a domed pauldron over the shoulder and a leather bracer on the forearm
        const pd = put(arm, new THREE.SphereGeometry(0.118, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), steel, 0, -0.005, 0, { region: 'arm', limb: tag, covers: { limb: 3 } }, 0, 0, -sx * 0.45);
        pd.scale.set(1, 0.9, 1.05);
        put(arm, new THREE.SphereGeometry(0.135, 22, 6, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.08), steel, 0, -0.005, 0, { region: 'arm', limb: tag, covers: { limb: 3 } }, 0, 0, -sx * 0.45).scale.set(1, 0.9, 1.05);
        const fr = (y) => lerp(A.r1 * 0.98, A.r2, (-y - A.r1) / (A.len2 - A.r1 - A.r2)) + D + 0.016;
        put(lower, new THREE.LatheGeometry([-0.21, -0.2, -0.15, -0.09, -0.08].map((y, k) => new THREE.Vector2(fr(y) + (k === 0 || k === 4 ? -0.006 : 0), y)), 20), leather, 0, 0, 0, { region: 'arm', limb: tag, covers: { limb: 3 } });
      }
    }

    // ---- torso garments
    const belt = (y, d, mat = dark, r = 0.022) => {
      put(body, ringGeo(y, d, r), mat, 0, 0, 0, { region: 'torso', covers: { torso: 4 }, closed: true });
      const [, rz] = envAt(y);
      put(body, new THREE.TorusGeometry(0.03, 0.01, 8, 18), metal, 0, y, -(rz + d + r * 0.7), { region: 'acc' });   // round buckle
    };
    const buttons = (x, ys, d, mat = metal) => { for (const y of ys) { const [rx, rz] = envAt(y); const k = Math.sqrt(Math.max(0, 1 - (x / (rx + d)) ** 2)); put(body, new THREE.SphereGeometry(0.011, 8, 6), mat, x, y, -(rz + d) * k - 0.004, { region: 'acc' }); } };
    const collar = (d, mat, gap = 0.5) => put(body, shellGeo(0.54, 0.6, d, { gap, rings: 4, flare: 0.02 }), mat, 0, 0, 0, { region: 'torso', covers: { torso: 3 } });
    if (top === 'tunica') {
      skirt(shirt, { y0: 0.04, d: 0.03, len: 0.27, count: 12, base: 0.2, flare: 0.25 });
      belt(0.05, 0.046, leather, 0.022);
      put(body, ringGeo(0.6, 0.036, 0.04), leather, 0, 0, 0, { region: 'torso', covers: { torso: 3 }, closed: true });   // scarf
    } else if (top === 'camisa') {
      belt(0.012, 0.024, leather, 0.02);
      collar(0.022, shirt, 0.42);
      buttons(0, [0.18, 0.28, 0.38, 0.48], 0.004);
    } else if (top === 'colete') {
      put(body, shellGeo(0.06, 0.575, 0.032, { gap: 0.34, rings: 20 }), shirt, 0, 0, 0, { region: 'torso', covers: { torso: 2 } });
      belt(0.012, 0.024, dark, 0.02);
      for (const sx of [-1, 1]) buttons(sx * 0.06, [0.16, 0.27, 0.38], 0.03);
      collar(0.012, linen, 0.4);
    } else if (top === 'manto') {
      skirt(shirt, { y0: 0.04, d: 0.03, len: 0.86, count: 16, base: 0.09, flare: 0.22 });
      belt(0.05, 0.048, leather, 0.026);
      put(body, shellGeo(0.44, 0.6, 0.03, { gap: 0.28, rings: 8, flare: 0.015 }), leather, 0, 0, 0, { region: 'torso', covers: { torso: 2 } });   // yoke trim
    } else if (top === 'armadura') {
      put(body, shellGeo(-0.0, 0.565, 0.036, { rings: 22 }), steel, 0, 0, 0, { region: 'torso', covers: { torso: 2 } });
      put(body, tube((t) => { const y = lerp(0.04, 0.5, t); const [, rz] = envAt(y); return [0, y, -(rz + 0.04)]; }, 0.012, 16, false), steel, 0, 0, 0, { region: 'acc' });   // the ridge down the front
      skirt(leather, { y0: 0.02, d: 0.05, len: 0.2, count: 10, base: 0.16, flare: 0.12 });
      belt(0.03, 0.068, dark, 0.024);
      put(body, ringGeo(0.585, 0.045, 0.02), steel, 0, 0, 0, { region: 'torso', covers: { torso: 3 }, closed: true });   // gorget
    } else if (top === 'casaco') {
      put(body, shellGeo(-0.05, 0.585, 0.032, { gap: 0.16, rings: 22 }), shirt, 0, 0, 0, { region: 'torso', covers: { torso: 2 } });
      skirt(shirt, { y0: -0.04, d: 0.034, len: 0.43, count: 9, a0: -Math.PI + 0.62, a1: Math.PI - 0.62, base: 0.14, flare: 0.18 });
      collar(0.05, shirt, 0.5);
      buttons(-0.05, [0.1, 0.2, 0.3, 0.4], 0.034);
    }

    // ---- the pack's straps over the shoulders, lying on the outermost layer of this top
    if (pack) for (const sx of [-1, 1]) {
      const X = 0.11, D = { tunica: 0.045, camisa: 0.042, colete: 0.05, manto: 0.05, armadura: 0.056, casaco: 0.07 }[top];
      let lo = 0.4, hi = 0.635;          // the height where the shoulder narrows to the strap
      for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (envAt(mid)[0] + D > X + 0.002) lo = mid; else hi = mid; }
      const yTop = lo;
      const path = (t) => {
        // t 0 → 1: front at y 0.25, over the shoulder, down the back to y 0.3
        const s = t * 2 - 1, y = s < 0 ? lerp(0.25, yTop, 1 + s) : lerp(yTop, 0.3, s);
        const [rx, rz] = envAt(y);
        const k = Math.max(0, 1 - (X / (rx + D)) ** 2);
        return [sx * X, y + 0.012 * (1 - Math.abs(s)) ** 8, Math.sign(s || 1e-6) * (rz + D) * Math.sqrt(k)];
      };
      put(body, tube(path, 0.013, 40, false, 6), dark, 0, 0, 0, { region: 'pack', covers: { torso: 4 }, closed: true });
    }

    // ---- boots (on the shins), d out from the trouser leg
    const shinR0 = LEG.r1 * 0.98, len2 = LEG.len2;
    const shinAt = (y) => lerp(shinR0, LEG.r2, Math.min(1, Math.max(0, (-y - shinR0) / (len2 - shinR0 - LEG.r2))));
    const topY = ft === 'canoalto' ? -0.09 : ft === 'botas' ? -0.25 : -0.35;
    legPad = (y) => (y < topY + 0.03 ? shinAt(y) + 0.06 : 0);
    for (const shin of [shinL, shinR]) {
      const tag = shin.parent.userData.limb;
      const clip = (L, closed = false) => ({ region: 'leg', limb: tag, layer: L, covers: { limb: L }, closed });
      // the shaft: a lathe hugging the shin, rounding off under the heel
      const pts = [];
      const D = 0.024;
      for (let k = 0; k <= 8; k++) { const y = lerp(topY, -len2 + LEG.r2, k / 8); pts.push(new THREE.Vector2(shinAt(y) + D + (ft === 'sapatos' ? 0.008 : 0.004) * (k / 8), y)); }
      for (let k = 1; k <= 5; k++) { const a = (k / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * (LEG.r2 + D + 0.004) + 1e-4, -len2 + LEG.r2 - Math.sin(a) * (LEG.r2 + D + 0.004))); }
      put(shin, new THREE.LatheGeometry(pts.reverse(), 22), dark, 0, 0, 0, clip(1));
      // the foot: a rounded toe box and a sole
      put(shin, new THREE.CapsuleGeometry(0.075, 0.13, 8, 18), dark, 0, -len2 + 0.012, -0.075, clip(1, true), Math.PI / 2).scale.set(1.05, 1, 0.82);
      put(shin, new THREE.CapsuleGeometry(0.084, 0.15, 6, 18), sole, 0, -len2 - 0.035, -0.07, clip(1, true), Math.PI / 2).scale.set(1.04, 1, 0.3);
      if (ft !== 'sapatos') put(shin, tube((t) => { const a = t * 6.2832, r = shinAt(topY) + D + 0.014; return [Math.sin(a) * r, topY + 0.006, Math.cos(a) * r]; }, 0.017, 28), leather, 0, 0, 0, clip(2, true));   // folded cuff
      else put(shin, tube((t) => { const a = t * 6.2832, r = shinAt(topY) + D + 0.006; return [Math.sin(a) * r, topY + 0.004, Math.cos(a) * r]; }, 0.009, 28), leather, 0, 0, 0, clip(2, true));
      if (ft === 'canoalto') put(shin, tube((t) => { const a = t * 6.2832, r = shinAt(-0.27) + D + 0.01; return [Math.sin(a) * r, -0.27, Math.cos(a) * r]; }, 0.01, 28), leather, 0, 0, 0, clip(2, true));   // a strap
    }

    // ---- hair: a cap that hugs the skull (layer 1), and pieces on top or behind
    const covered = { chapeu: 1, capuz: 1, elmo: 1, gorro: 1 }[hd];        // hides the hair on top
    const hooded = hd === 'capuz';                                          // also hides the hair behind
    const HC = 0.012;
    const hairClip = (L = 1, extra = {}) => ({ region: 'head', layer: L, ...extra });
    const capEdgeT = [0.3, 0.44, 0.6];
    if (hr !== 'careca') put(head, capGeo(HC, capEdgeT), hairMat, 0, 0, 0, hairClip(1));
    // tufts and curls stay clear of whatever the head item covers (the hat's crown, the band...)
    const m = (r) => r / 0.16 / Math.PI;
    const blocked = {
      chapeu: (th, phi, r) => th - m(r) < 0.38,
      elmo: (th, phi, r) => th - m(r) < blend3(phi, 0.29, 0.5, 0.58) + 0.02,
      gorro: (th, phi, r) => th - m(r) < blend3(phi, 0.33, 0.45, 0.52) + 0.02,
      bandana: (th, phi, r) => th + m(r) > blend3(phi, 0.24, 0.37, 0.43) - 0.01 && th - m(r) < blend3(phi, 0.34, 0.47, 0.55) + 0.01,
      coroa: (th, phi, r) => Math.abs(th - blend3(phi, 0.25, 0.37, 0.43)) < m(r) + 0.03,
      capuz: () => true,
    }[hd] ?? (() => false);
    const tuft = (th, phi, r, s = [1, 0.7, 1]) => {
      if (blocked(th, phi, r)) return;
      const [x, y, z] = headPt(th * Math.PI, phi, HC + r * 0.25);
      put(head, new THREE.SphereGeometry(r, 12, 10), hairMat, x, y, z, hairClip(1, { closed: true })).scale.set(...s);
    };
    if (hr === 'curto' || hr === 'rabo' || hr === 'coque') for (const p of [-0.45, -0.15, 0.15, 0.45]) tuft(0.29, p, 0.034, [1.1, 0.6, 0.9]);   // a soft fringe
    if (hr === 'coque' && !covered) { put(head, new THREE.SphereGeometry(0.058, 16, 12), hairMat, 0, 0.15, 0.07, hairClip(1, { closed: true })); put(head, new THREE.TorusGeometry(0.04, 0.011, 8, 18), leather, 0, 0.128, 0.058, hairClip(2, { closed: true }), -1.2); }
    if (hr === 'cacheado') {
      for (let k = 0; k < 34; k++) {
        const th = 0.08 + 0.32 * ((k * 0.618) % 1), phi = (k * 2.39996) % (Math.PI * 2);
        if (th > blend3(phi, ...capEdgeT) - 0.03) continue;
        tuft(th, phi, 0.034, [1, 1, 1]);
      }
      for (let k = 0; k < 14; k++) {      // curls round the back and sides
        const phi = Math.PI * 0.45 + (k / 13) * Math.PI * 1.1;
        tuft(blend3(phi, ...capEdgeT) - 0.05, phi, 0.032, [1, 1, 1]);
      }
    }
    if (!hooded) {
      if (hr === 'longo') {
        // a curtain from the back of the cap down to the shoulder blades, standing off the neck and back
        const geo = surface(22, 10, (u, v) => {
          const phi = Math.PI * (0.5 + u);
          const top = headPt(blend3(phi, ...capEdgeT) * Math.PI - 0.12, phi, HC + 0.004);
          const side = Math.abs(Math.sin(phi));
          const yb = lerp(-0.25, -0.13, side ** 1.5);
          const bot = [Math.sin(phi) * 0.165, yb, -Math.cos(phi) * 0.205];
          const bulge = Math.sin(v * Math.PI) * 0.02;
          return [lerp(top[0], bot[0], v) * (1 + bulge), lerp(top[1], bot[1], v), lerp(top[2], bot[2], v) + bulge * -Math.cos(phi) * 2];
        }, false, true);
        put(head, geo, hairMat, 0, 0, 0, hairClip(1, { covers: { torso: 3 } }));
      }
      if (hr === 'rabo') {
        // tied low at the nape, below any hat's rim, falling back over the pack
        put(head, new THREE.SphereGeometry(0.028, 12, 10), leather, 0, -0.06, 0.145, hairClip(2, { closed: true }));
        const b = 0.7, len = 0.15;
        const tail = put(head, new THREE.CapsuleGeometry(0.034, len, 8, 14), hairMat, 0, -0.06 - Math.sin(b) * (len / 2 + 0.02), 0.15 + Math.cos(b) * (len / 2 + 0.02), { region: 'tail', layer: 1, closed: true, covers: { torso: 3 } }, Math.PI / 2 + b);
        tail.scale.set(1, 1, 0.85);
      }
      if (hr === 'trancas') for (const sx of [-1, 1]) {
        put(head, new THREE.SphereGeometry(0.028, 10, 8), leather, sx * 0.105, -0.05, 0.1, hairClip(2, { closed: true }));
        for (let k = 0; k < 4; k++) {   // a braid: four beads getting smaller
          const t = k / 3;
          put(head, new THREE.SphereGeometry(0.03 - k * 0.003, 12, 10), hairMat, sx * lerp(0.115, 0.135, t), lerp(-0.085, -0.19, t), lerp(0.115, 0.15, t), hairClip(1, { closed: true, covers: { torso: 3 } })).scale.set(1, 1.35, 1);
        }
      }
    }

    // ---- head items
    const headClip = (L = 2, closed = false) => ({ region: 'hat', covers: { head: L }, closed });
    if (hd === 'chapeu') {
      // an explorer's hat: a domed crown that clears the hair, a band and a wide brim
      const crown = [[0.152, 0.07], [0.152, 0.12], [0.142, 0.19], [0.118, 0.228], [0.06, 0.24], [0.001, 0.232]];
      put(head, new THREE.LatheGeometry(crown.map(([r, y]) => new THREE.Vector2(r, y)), 40), leather, 0, 0, 0, headClip(2)).scale.set(0.95, 1, 1.02);
      put(head, tube((t) => { const a = t * 6.2832; return [Math.sin(a) * 0.155 * 0.95, 0.098, Math.cos(a) * 0.155 * 1.02]; }, 0.013, 48), dark, 0, 0, 0, headClip(3, true));
      const brim = [[0.142, 0.068], [0.2, 0.064], [0.236, 0.07], [0.246, 0.084], [0.238, 0.086], [0.2, 0.078], [0.142, 0.082]];
      put(head, new THREE.LatheGeometry(brim.map(([r, y]) => new THREE.Vector2(r, y)), 48), leather, 0, 0, 0, headClip(2, true)).scale.set(0.95, 1, 1.02);
    } else if (hd === 'capuz') {
      const E = [0.36, 0.7, 0.78];
      put(head, capGeo(0.052, E, { sy: 1.04 }), shirt, 0, 0, 0, headClip(2));
      put(head, tube(capEdge(0.056, E, 1.04), 0.012, 64), leather, 0, 0, 0, headClip(3, true));   // a hem round the face
      // the cowl round the neck, below the chin and above the shoulders
      // its top edge dips under the chin at the front and tucks into the hood at the back
      const cowl = surface(40, 6, (u, v) => {
        const phi = u * Math.PI * 2, y = lerp(blend3(phi, -0.118, -0.07, -0.045), -0.14, v);
        const r = lerp(0.148, 0.171, Math.min(1, Math.max(0, (-0.07 - y) / 0.07)));
        return [Math.sin(phi) * r, y, -Math.cos(phi) * r * 1.06];
      }, true, true);
      put(head, cowl, shirt, 0, 0, 0, { region: 'hat', covers: { head: 2, torso: 4 } });
      put(head, new THREE.CapsuleGeometry(0.05, 0.08, 6, 12), shirt, 0, 0.1, 0.17, headClip(2, true), 0.9).scale.set(1, 1, 0.7);   // the hood's soft point
    } else if (hd === 'elmo') {
      const E = [0.29, 0.5, 0.58];
      put(head, capGeo(0.042, E), steel, 0, 0, 0, headClip(2));
      put(head, tube(capEdge(0.046, E), 0.014, 72), steel, 0, 0, 0, headClip(3, true));     // rolled rim
      put(head, new THREE.TorusGeometry(0.205, 0.016, 8, 40, Math.PI), leather, 0, 0, 0, headClip(3, true), 0, Math.PI / 2, 0).scale.set(1, 0.97, 0.94);   // crest
      const [, ny, nz] = headPt(0.29 * Math.PI, 0, 0.05);
      put(head, new THREE.CapsuleGeometry(0.012, 0.075, 4, 8), steel, 0, ny - 0.05, nz - 0.012, headClip(3, true), 0.18);   // nose guard
    } else if (hd === 'bandana') {
      put(head, capGeo(0.03, [0.34, 0.47, 0.55], { from: [0.24, 0.37, 0.43] }), leather, 0, 0, 0, headClip(2));
      put(head, new THREE.SphereGeometry(0.03, 12, 10), leather, 0, 0.0, 0.185, headClip(3, true));
      for (const sx of [-1, 1]) put(head, new THREE.CapsuleGeometry(0.018, 0.08, 4, 10), leather, sx * 0.07, -0.05, 0.212, headClip(3, true), 0.45, 0, sx * 0.5).scale.set(1.4, 1, 0.5);
    } else if (hd === 'coroa') {
      const E = [0.25, 0.37, 0.43];
      const ring = capEdge(0.034, E);
      put(head, tube(ring, 0.011, 64), new THREE.MeshStandardMaterial({ color: '#6a4a2a', roughness: 0.9 }), 0, 0, 0, headClip(3, true));
      const v = new THREE.Vector3();
      for (let k = 0; k < 18; k++) {
        const t = k / 18;
        const [x, y, z] = ring(t);
        v.set(x, 0, z).normalize();
        const lf = put(head, new THREE.SphereGeometry(0.034, 10, 8), leaf, x + v.x * 0.012, y + 0.012, z + v.z * 0.012, headClip(3, true));
        lf.scale.set(0.42, 1, 0.16);
        lf.rotation.set(0, Math.atan2(v.x, v.z), (k % 2 ? 1 : -1) * 0.5, 'YXZ');
        if (k % 6 === 0) put(head, new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshStandardMaterial({ color: '#c8402a', roughness: 0.5 }), x + v.x * 0.02, y - 0.004, z + v.z * 0.02, headClip(3, true));
      }
    } else if (hd === 'gorro') {
      const E = [0.33, 0.45, 0.52];
      put(head, capGeo(0.034, E, { sy: 1.12 }), leather, 0, 0, 0, headClip(2));
      put(head, capGeo(0.05, E, { from: E.map((e) => e - 0.07), sy: 1.08 }), leather, 0, 0, 0, headClip(3));   // folded cuff
      put(head, new THREE.SphereGeometry(0.048, 14, 12), linen, 0, 0.205, 0.02, headClip(3, true));             // pompom
    }
    dress(0);
  }
  setStyle({});

  return {
    root, update, idle, setWeapon, setWeaponLook, setOutfit, setClass, setAppearance, setStyle,
    roll: () => { rollT = 0.32; }, swing: () => { swingT = 0.3; if (sceptre?.visible) sceptre.userData.heart.rotation.y += 1; },
    setHeading: (h) => { heading = h; root.rotation.y = h; },
    style: () => ({ ...style }),
    debug: { body, head, legs: [legL, legR], arms: [armL, armR], swingNow: (k) => { swingT = 0.3 * (1 - k); } },
  };
}
