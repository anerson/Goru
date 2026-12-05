// Detailed props for camps and the prologue: rounded, layered shapes instead of plain boxes.
// Tents of sagging canvas with poles, guy ropes and an open flap; huts of stacked logs with a
// door and a layered thatched roof; a campfire ringed by stones; barrels with bulging staves and
// iron hoops; a workbench with a vice and tools; chests with a domed lid; plank crates; trail
// lanterns; a broken wagon; and the root portal that seals the tree until level 5.
// Surfaces carry small near-white detail maps (wood grain, planks, canvas, straw, stone) so the
// colour varies across them instead of reading as flat plastic; stones get a baked mottling.
// Materials and geometries are shared and cached; the cartoon pass (toon.js) converts them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lumpy, boulder } from '../organic.js';
import { detailMap } from '../textures.js';

const cache = new Map();
// a shared material; `tex` = [detail map name, repeat x, repeat y]
const mat = (c, o = {}, tex = null) => {
  const k = c + JSON.stringify(o) + (tex ? tex.join() : '');
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o, ...(tex ? { map: detailMap(...tex) } : {}) }));
  return cache.get(k);
};
const glow = (c, k = 1.6) => {
  const key = `g${c}${k}`;
  if (!cache.has(key)) cache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
  return cache.get(key);
};
const shared = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
function part(parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = true; o.receiveShadow = true;
  parent.add(o);
  return o;
}
// a cylinder from a to b (poles, ropes, logs), slightly rounded at the ends
function rod(parent, a, b, r, m, seg = 10) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const o = new THREE.Mesh(seg >= 8 && r > 0.03 ? new THREE.CapsuleGeometry(r, Math.max(len - r * 2, 0.01), 2, seg) : new THREE.CylinderGeometry(r, r, len, seg), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  o.castShadow = true;
  parent.add(o);
  return o;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// wood colours used across the camp, each with grain running along the piece
const WOOD = (c = '#8a6038', rx = 1, ry = 1) => mat(c, {}, ['wood', rx, ry]);
const PLANK = (c = '#9a7448', rx = 1, ry = 1) => mat(c, {}, ['planks', rx, ry]);
const STONE = (c = '#7d786c') => mat(c, { roughness: 0.95, vertexColors: true });

// ---- a canvas tent: round, sagging between its ribs and along its height, flap open ----
export function makeTent(color = '#c9a36a') {
  const g = new THREE.Group();
  const cloth = mat(color, { side: THREE.DoubleSide, roughness: 1 }, ['canvas', 4, 2]);
  const geo = shared('tentCone', () => {
    const c = new THREE.ConeGeometry(2.6, 3.2, 40, 8, true, 0.5, Math.PI * 2 - 1.0);
    const p = c.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), t = (v.y + 1.6) / 3.2;
      const k = (1 - 0.07 * Math.abs(Math.sin(a * 4.5)) * (r / 2.6)) * (1 - 0.06 * Math.sin(Math.PI * t));
      const hem = t < 0.04 ? 1.03 : 1;                     // the hem flares out a little
      p.setXYZ(i, v.x * k * hem, v.y, v.z * k * hem);
    }
    c.computeVertexNormals();
    return c;
  });
  part(g, geo, cloth, 0, 1.6, 0);
  part(g, shared('tentIn', () => new THREE.ConeGeometry(2.5, 3.1, 32, 1, true)), mat('#6a5030', { side: THREE.BackSide }), 0, 1.6, 0);   // the dark inside
  // the open flap folded back: a curved sheet, not a flat board
  const flap = shared('tentFlap', () => {
    const f = new THREE.PlaneGeometry(1.1, 2, 6, 8), p = f.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * (1 - (y + 1) * 0.22), y, Math.sin((x + 0.55) * 2.6) * 0.18 + (1 - y) * 0.05); }
    f.computeVertexNormals();
    return f;
  });
  part(g, flap, cloth, 1.9, 0.9, 0.9, 0, -0.6, 0.15);
  rod(g, V(0, 0, 0), V(0, 3.5, 0), 0.06, WOOD('#5a3a1a'));
  for (let k = 0; k < 4; k++) {                             // guy ropes and pegs
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const top = V(Math.cos(a) * 1.2, 2.1, Math.sin(a) * 1.2), peg = V(Math.cos(a) * 3.6, 0.05, Math.sin(a) * 3.6);
    rod(g, top, peg, 0.012, mat('#d8cfb0'), 6);
    part(g, shared('peg', () => new THREE.CylinderGeometry(0.04, 0.015, 0.35, 8)), WOOD('#5a3a1a'), peg.x, 0.12, peg.z);
  }
  part(g, shared('rug', () => new THREE.CircleGeometry(2.4, 32)), mat('#7a6040', { roughness: 1 }, ['canvas', 3, 3]), 0, 0.03, 0, -Math.PI / 2);   // a rug inside
  return g;
}

// ---- a round hut: walls of stacked logs, a door, a lit window and a two-layer thatched roof ----
export function makeHut(r = 3) {
  const g = new THREE.Group();
  const logM = WOOD('#8a6440', 6, 1), dark = WOOD('#4a3420');
  // the wall: a core cylinder with nine round logs stacked around it (one merged mesh)
  const wall = shared(`hutWall${r}`, () => {
    const parts = [new THREE.CylinderGeometry(r * 0.97, r * 1.0, 2.6, 36, 1, true).translate(0, 1.3, 0)];
    for (let k = 0; k < 9; k++) {
      const t = new THREE.TorusGeometry(r * (1.0 - k * 0.002), 0.155, 8, 48).rotateX(Math.PI / 2).translate(0, 0.15 + k * 0.29, 0);
      const p = t.attributes.position;                      // each log a little uneven
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + Math.sin(a * 3 + k * 1.7) * 0.025); }
      parts.push(t);
    }
    const m = mergeGeometries(parts.map((x) => { x.deleteAttribute('normal'); x.computeVertexNormals(); return x; }));
    parts.forEach((x) => x.dispose());
    return m;
  });
  part(g, wall, logM, 0, 0, 0);
  for (let k = 0; k < 6; k++) {                             // corner posts that hold the roof
    const a = (k / 6) * Math.PI * 2 + 0.3;
    part(g, shared('hutPost', () => new THREE.CylinderGeometry(0.17, 0.2, 2.9, 12)), dark, Math.cos(a) * r * 1.05, 1.45, Math.sin(a) * r * 1.05);
  }
  part(g, new RoundedBoxGeometry(1.1, 1.9, 0.25, 3, 0.06), PLANK('#6a4428'), 0, 0.95, r * 1.02);          // door
  part(g, shared(`hutArch${r}`, () => new THREE.TorusGeometry(0.62, 0.09, 8, 20, Math.PI)), dark, 0, 1.85, r * 1.04);
  part(g, shared('hutWin', () => new THREE.CircleGeometry(0.32, 20)), glow('#ffcf7a', 1.3), r * 0.73, 1.6, r * 0.73, 0, Math.PI / 4, 0);   // window
  part(g, shared('hutWinRim', () => new THREE.TorusGeometry(0.34, 0.06, 8, 20)), dark, r * 0.735, 1.6, r * 0.735, 0, Math.PI / 4, 0);
  const thatch = (rad, h, y, c, key) => {
    const geo = shared(`thatch${key}${rad}`, () => {
      const t = new THREE.ConeGeometry(rad, h, 40, 8);
      const p = t.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const a = Math.atan2(v.z, v.x), s = (v.y + h / 2) / h;  // s: 0 at the eave, 1 at the tip
        const n = Math.sin(a * 11) * 0.025 + Math.sin(a * 5 + 1.3) * 0.04;
        const bulge = 1 + Math.sin(Math.PI * s) * 0.06 + n * (1 - s);
        p.setXYZ(i, v.x * bulge, v.y - (s < 0.08 ? (0.08 - s) * 2.5 : 0), v.z * bulge);   // eaves droop
      }
      t.computeVertexNormals();
      return t;
    });
    return part(g, geo, mat(c, { roughness: 1 }, ['thatch', 8, 1]), 0, y, 0);
  };
  thatch(r * 1.45, 2.2, 3.6, '#b89052', 'a');
  thatch(r * 0.85, 1.6, 4.6, '#cba25c', 'b');
  part(g, shared('chimney', () => new THREE.CylinderGeometry(0.18, 0.24, 0.8, 14)), mat('#6a625a', { roughness: 0.95 }, ['stone', 1, 1]), 0.6, 5.2, 0.2);   // chimney
  return g;
}

// ---- a campfire: a ring of rounded stones, crossed logs, three flames ----
export function makeCampfire() {
  const g = new THREE.Group();
  const stone = STONE('#8a8578');
  const sGeo = shared('fireStone', () => boulder(11, 0.18));
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const s = part(g, sGeo, stone, Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95);
    s.scale.set(0.28, 0.22, 0.24); s.rotation.y = a;
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    rod(g, V(Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7), V(-Math.cos(a) * 0.7, 0.3, -Math.sin(a) * 0.7), 0.09, WOOD('#5a3a1a'), 12);
  }
  part(g, new THREE.CircleGeometry(0.75, 20), mat('#2a1a10'), 0, 0.02, 0, -Math.PI / 2);
  const flame = new THREE.Group();
  flame.position.y = 0.3;
  // three teardrop flames, a hot core inside, and a few embers
  part(flame, new THREE.LatheGeometry(Array.from({ length: 12 }, (_, k) => { const t = k / 11; return new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.42 * (1 - t * 0.6), t * 1.3); }), 14), glow('#ff7a1a', 1.5), 0, 0, 0).castShadow = false;
  part(flame, new THREE.LatheGeometry(Array.from({ length: 12 }, (_, k) => { const t = k / 11; return new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.3 * (1 - t * 0.6), t * 1.0); }), 14), glow('#ffc23a', 1.9), 0.1, 0, 0.06).castShadow = false;
  part(flame, new THREE.LatheGeometry(Array.from({ length: 12 }, (_, k) => { const t = k / 11; return new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.17 * (1 - t * 0.6), t * 0.7); }), 14), glow('#fff2b0', 2.4), -0.06, 0, -0.04).castShadow = false;
  for (let k = 0; k < 5; k++) part(flame, new THREE.SphereGeometry(0.035, 6, 4), glow('#ffb347', 2.2), Math.cos(k * 2.3) * 0.35, 0.9 + (k % 3) * 0.35, Math.sin(k * 2.3) * 0.35).castShadow = false;
  g.add(flame);
  return { root: g, flame };
}

// ---- a barrel: bulging staves (lathe, plank seams around it), iron hoops, a lid ----
export function makeBarrel() {
  const g = new THREE.Group();
  const body = shared('barrel', () => {
    const pts = [];
    for (let k = 0; k <= 14; k++) { const t = k / 14; pts.push(new THREE.Vector2(0.42 + Math.sin(t * Math.PI) * 0.09, t * 1.05)); }
    return new THREE.LatheGeometry(pts, 28);
  });
  part(g, body, PLANK('#8a6038', 4, 1));
  const iron = mat('#3a3a3a', { metalness: 0.6, roughness: 0.4 });
  for (const [y, rr] of [[0.12, 0.465], [0.52, 0.512], [0.93, 0.465]]) part(g, shared(`hoop${rr}`, () => new THREE.TorusGeometry(rr, 0.025, 8, 36)), iron, 0, y, 0, Math.PI / 2);
  part(g, shared('barrelLid', () => new THREE.CylinderGeometry(0.43, 0.43, 0.04, 28)), WOOD('#6a4628', 2, 2), 0, 1.04, 0);
  return g;
}

// ---- the workbench: a thick top, splayed legs, a vice, an anvil, tools and a lamp ----
export function makeWorkbench() {
  const g = new THREE.Group();
  const wood = PLANK('#8a6038', 1, 1), dark = WOOD('#5a3e24'), iron = mat('#4a4a4e', { metalness: 0.7, roughness: 0.35 });
  part(g, new RoundedBoxGeometry(2.5, 0.2, 1.15, 4, 0.06), wood, 0, 0.98, 0);
  for (const [x, z] of [[-1.05, -0.42], [1.05, -0.42], [-1.05, 0.42], [1.05, 0.42]]) part(g, shared('benchLeg', () => new THREE.CylinderGeometry(0.07, 0.09, 1, 12)), dark, x, 0.48, z, z * 0.12, 0, -x * 0.05);
  part(g, new RoundedBoxGeometry(2.1, 0.08, 0.9, 3, 0.03), PLANK('#5a3e24'), 0, 0.3, 0);                       // shelf
  // the anvil: a waisted body (lathe) with a horn
  part(g, shared('anvil', () => new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.2, 0.05], [0.12, 0.12], [0.11, 0.2], [0.22, 0.26], [0.22, 0.32], [0, 0.32]].map(([r, y]) => new THREE.Vector2(r, y)), 16).scale(1.3, 1, 0.8)), iron, -0.65, 1.08, 0);
  part(g, shared('horn', () => new THREE.ConeGeometry(0.1, 0.32, 14)), iron, -1.0, 1.36, 0, 0, 0, Math.PI / 2);   // horn
  part(g, new RoundedBoxGeometry(0.22, 0.18, 0.2, 3, 0.04), iron, 0.95, 1.17, 0.35);                // vice
  rod(g, V(0.45, 1.1, 0.15), V(0.85, 1.1, -0.1), 0.025, dark);                                       // hammer
  part(g, new RoundedBoxGeometry(0.2, 0.12, 0.1, 3, 0.03), iron, 0.86, 1.12, -0.11);
  for (let k = 0; k < 3; k++) part(g, shared('jar', () => new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.06, 0.04], [0.06, 0.13], [0.035, 0.16], [0.04, 0.19], [0, 0.19]].map(([r, y]) => new THREE.Vector2(r, y)), 14)), mat(['#9a6a3a', '#5a7a8a', '#7a4a7a'][k], { roughness: 0.4 }), 0.2 + k * 0.14, 1.08, -0.38);   // jars
  part(g, new THREE.SphereGeometry(0.1, 12, 10), glow('#ffd76a', 1.6), -0.15, 1.5, 0.4);
  rod(g, V(-0.15, 1.08, 0.4), V(-0.15, 1.42, 0.4), 0.015, iron);
  return g;
}

// ---- a chest with a domed lid; open(true) tips the lid back ----
export function makeChestModel() {
  const g = new THREE.Group();
  const wood = PLANK('#7a4a26'), lidWood = PLANK('#7a4a26', 1, 1), gold = mat('#d9a531', { metalness: 0.8, roughness: 0.3 });
  part(g, new RoundedBoxGeometry(1.2, 0.62, 0.8, 4, 0.06), wood, 0, 0.31, 0);
  for (const x of [-0.45, 0.45]) part(g, new RoundedBoxGeometry(0.08, 0.66, 0.84, 3, 0.025), gold, x, 0.33, 0);
  const lid = new THREE.Group();
  lid.position.set(0, 0.62, -0.4);
  part(lid, shared('chestLid', () => new THREE.CylinderGeometry(0.4, 0.4, 1.2, 28, 1, false, 0, Math.PI)), lidWood, 0, 0, 0.4, 0, 0, Math.PI / 2).rotation.set(0, 0, Math.PI / 2);
  for (const x of [-0.45, 0.45]) part(lid, shared('chestBand', () => new THREE.TorusGeometry(0.41, 0.03, 8, 24, Math.PI)), gold, x, 0, 0.4, 0, Math.PI / 2, 0);
  part(lid, new RoundedBoxGeometry(0.16, 0.2, 0.06, 3, 0.025), gold, 0, 0.0, 0.82);
  g.add(lid);
  return { root: g, lid };
}

// ---- a supply crate: plank faces with a darker frame and a diagonal brace ----
export function makeCrate() {
  const g = new THREE.Group();
  const frame = WOOD('#5a3e24');
  part(g, shared('crateBox', () => new RoundedBoxGeometry(0.9, 0.7, 0.7, 4, 0.05)), PLANK('#a07a4c'), 0, 0.35, 0);
  for (const y of [0.08, 0.62]) part(g, shared('crateRim', () => new RoundedBoxGeometry(0.94, 0.08, 0.74, 3, 0.03)), frame, 0, y, 0);
  part(g, shared('crateBrace', () => new RoundedBoxGeometry(0.08, 0.6, 0.74, 3, 0.03)), frame, 0, 0.35, 0, 0, 0, 0.75);
  return g;
}

// ---- a trail lantern: a post, a hook and a glass lamp; lit(true) lights it ----
export function makeLantern() {
  const g = new THREE.Group();
  const wood = WOOD('#5a3e24'), iron = mat('#3a3a3e', { metalness: 0.6, roughness: 0.4 });
  rod(g, V(0, 0, 0), V(0, 2.4, 0), 0.08, wood, 12);
  rod(g, V(0, 2.3, 0), V(0.5, 2.3, 0), 0.04, iron);
  part(g, new THREE.CylinderGeometry(0.16, 0.2, 0.08, 16), iron, 0.5, 2.1, 0);
  const off = part(g, new THREE.SphereGeometry(0.17, 16, 12), mat('#556070', { transparent: true, opacity: 0.6, roughness: 0.1 }), 0.5, 1.92, 0);
  const on = part(g, new THREE.SphereGeometry(0.17, 16, 12), glow('#ffd88a', 2.2), 0.5, 1.92, 0);
  on.castShadow = false;
  part(g, new THREE.ConeGeometry(0.2, 0.16, 16), iron, 0.5, 1.72, 0, Math.PI);
  return { root: g, lit(v) { on.visible = v; off.visible = !v; } };
}

// ---- a broken caravan wagon: tipped over, one wheel off ----
export function makeWagon() {
  const g = new THREE.Group();
  const wood = PLANK('#8a6038', 3, 1), dark = WOOD('#4a3420');
  const bed = new THREE.Group();
  bed.rotation.z = 0.35;
  bed.position.set(0, 0.7, 0);
  g.add(bed);
  part(bed, new RoundedBoxGeometry(3.2, 0.18, 1.6, 3, 0.05), wood, 0, 0, 0);
  for (const z of [-0.78, 0.78]) part(bed, new RoundedBoxGeometry(3.2, 0.6, 0.08, 3, 0.03), wood, 0, 0.35, z);
  // the canvas cover: a half tube that sags between its hoops
  const cover = shared('wagonCover', () => {
    const c = new THREE.CylinderGeometry(0.8, 0.8, 3, 24, 12, true, 0, Math.PI), p = c.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - 0.06 * Math.abs(Math.sin((y / 3 + 0.5) * Math.PI * 3)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    c.computeVertexNormals();
    return c;
  });
  part(bed, cover, mat('#e8dcc0', { side: THREE.DoubleSide }, ['canvas', 3, 2]), 0, 0.6, 0, 0, 0, Math.PI / 2);
  const wheel = (x, y, z, rx) => {
    const w = new THREE.Group();
    w.position.set(x, y, z); w.rotation.x = rx;
    part(w, shared('wheelRim', () => new THREE.TorusGeometry(0.5, 0.06, 10, 32)), dark);
    part(w, shared('wheelHub', () => new THREE.CylinderGeometry(0.09, 0.09, 0.16, 14)), dark, 0, 0, 0, Math.PI / 2);
    for (let k = 0; k < 6; k++) part(w, shared('spoke', () => new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8)), dark, 0, 0, 0, 0, 0, (k / 6) * Math.PI);
    g.add(w);
  };
  wheel(-1.1, 0.5, -0.9, 0); wheel(1.1, 0.95, -0.9, 0); wheel(2.4, 0.07, 1.2, Math.PI / 2);
  return g;
}

// ---- the root portal: two pillars of rounded stones, an arch, vines and a swirling veil ----
// open(t) runs the dissolve (0 = sealed, 1 = gone); spin(t) turns the veil
// a soft cloud puff for fog: overlapping blurred blobs, white with a soft edge
let cloudTex = null;
function cloudTexture() {
  if (cloudTex) return cloudTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  for (let k = 0; k < 14; k++) {
    const cx = 64 + Math.cos(k * 2.4) * (8 + (k % 4) * 6), cy = 64 + Math.sin(k * 2.4) * (8 + (k % 3) * 6), r = 26 + (k % 5) * 5;
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  }
  // a round mask so the puff fades out well before the canvas edge (no square)
  x.globalCompositeOperation = 'destination-in';
  const mask = x.createRadialGradient(64, 64, 20, 64, 64, 62);
  mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = mask; x.fillRect(0, 0, 128, 128);
  cloudTex = new THREE.CanvasTexture(c);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  return cloudTex;
}

export function makePortal() {
  const g = new THREE.Group();
  const stone = STONE('#8a8070'), archStone = mat('#8a8070', { roughness: 0.95 }, ['stone', 6, 1]), moss = mat('#4f7a35', { roughness: 1 }, ['fur', 6, 1]);
  const sGeo = shared('portalStone', () => boulder(21, 0.2));
  for (const side of [-1, 1]) for (let k = 0; k < 5; k++) {
    const s = part(g, sGeo, stone, side * 4.6 + (k % 2 ? 0.2 : -0.2), 0.8 + k * 1.45, 0);
    s.scale.set(1.15 - k * 0.06, 0.85, 1.1 - k * 0.05); s.rotation.y = k * 1.3;
  }
  part(g, new THREE.TorusGeometry(4.6, 0.85, 16, 56, Math.PI), archStone, 0, 7.2, 0);
  part(g, new THREE.TorusGeometry(4.6, 0.9, 12, 56, Math.PI), moss, 0, 7.45, 0).scale.set(1, 1, 0.6);
  // vines hanging from the arch
  const vineM = mat('#3f6a2a');
  for (let k = 0; k < 9; k++) {
    const a = 0.2 + (k / 8) * (Math.PI - 0.4), x = Math.cos(a) * 4.6, y = 7.2 + Math.sin(a) * 4.6;
    const len = 1.5 + ((k * 37) % 5) * 0.5;
    const curve = new THREE.CatmullRomCurve3([V(x, y, 0.5), V(x + 0.2, y - len * 0.5, 0.7), V(x - 0.1, y - len, 0.55)]);
    part(g, new THREE.TubeGeometry(curve, 12, 0.06, 8), vineM);
    for (let j = 0; j < 3; j++) { const p = curve.getPoint(0.3 + j * 0.3); part(g, new THREE.SphereGeometry(0.16, 8, 6), moss, p.x, p.y, p.z + 0.05).scale.set(1.4, 0.5, 1); }
  }
  // the veil: a swirl of light filling the arch
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const grd = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,240,180,0.95)'); grd.addColorStop(0.55, 'rgba(255,190,90,0.55)'); grd.addColorStop(1, 'rgba(255,150,60,0)');
  x.fillStyle = grd; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(255,255,230,0.55)'; x.lineWidth = 5;
  for (let k = 0; k < 6; k++) { x.beginPath(); for (let t = 0; t < 1; t += 0.01) { const a = k + t * 7, r = t * 120; x.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const veilMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const veil = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), veilMat);
  veil.position.y = 6.2; veil.scale.y = 1.45;
  g.add(veil);
  const veil2 = veil.clone(); veil2.material = veilMat.clone(); veil2.material.opacity = 0.5; veil2.scale.set(0.8, 1.2, 1);
  g.add(veil2);
  const runes = part(g, new THREE.TorusGeometry(4.25, 0.07, 6, 64), glow('#ffcf7a', 2), 0, 6.2, 0);
  runes.scale.y = 1.45; runes.castShadow = false;
  // the fog behind the portal: a dense bank of soft clouds filling the arch and the passage
  // behind it, layered so nothing of the inside shows through; it drifts slowly and clears
  // when the seal breaks
  const fog = new THREE.Group();
  g.add(fog);
  const fogTex = cloudTexture();
  const puffs = [];
  for (let k = 0; k < 0; k++) {   // the opaque mist wall (makeMistWall) does the hiding now
    const layer = k % 6;                                  // 0 at the arch, 5 deep inside
    // pale warm mist, not tinted by the scene's own fog (inside the trunk it is dark)
    const m = new THREE.SpriteMaterial({ map: fogTex, color: new THREE.Color().setHSL(0.12, 0.3, 0.85), transparent: true, depthWrite: false, opacity: 0.45, fog: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(m);
    const x = ((k * 7.31) % 1 - 0.5) * 10, y = 1.5 + ((k * 3.17) % 1) * 10, z = -0.6 - layer * 2.2;
    const sz = 6 + ((k * 5.13) % 1) * 4 + layer * 0.8;
    sp.scale.set(sz, sz, 1);
    sp.position.set(x, y, z);
    sp.userData = { base: sp.position.clone(), phase: k * 1.7, size: sz };
    fog.add(sp);
    puffs.push(sp);
  }
  let openT = 0;
  return {
    root: g,
    spin(t) {
      veil.rotation.z = t * 0.6; veil2.rotation.z = -t * 0.9; veilMat.opacity = 0.85 + Math.sin(t * 2) * 0.1;
      for (const p of puffs) {                            // the fog breathes; once open it lifts and spreads
        const b = p.userData.base, o = openT;
        p.position.set(b.x * (1 + o * 1.5) + Math.sin(t * 0.3 + p.userData.phase) * 0.6, b.y + o * 9 + Math.sin(t * 0.4 + p.userData.phase) * 0.3, b.z - o * 4);
        p.material.opacity = 0.45 * Math.max(0, 1 - o * 1.15);
        p.material.rotation = t * 0.03 + p.userData.phase;
      }
      fog.visible = openT < 0.98;
    },
    open(k) {                                                // 0 sealed .. 1 open
      openT = k;
      const v = Math.max(0, 1 - k);
      veil.visible = veil2.visible = runes.visible = v > 0.01;
      veil.scale.set(v, 1.45 * v, 1); veil2.scale.set(0.8 * v, 1.2 * v, 1); runes.scale.set(v, 1.45 * v, 1);
    },
    get openness() { return openT; },
  };
}

// ---- a wall of mist that closes a whole opening in the trunk (opaque, so nothing of the inside
// shows through and the scene's ambient shading cannot darken it); fade(k) clears it
let mistTex = null;
function mistTexture() {
  if (mistTex) return mistTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#d8d0bc'; x.fillRect(0, 0, 512, 256);
  for (let k = 0; k < 160; k++) {                          // soft swirls of lighter and darker mist
    const cx = (k * 97.3) % 512, cy = (k * 53.7) % 256, r = 18 + (k % 7) * 9;
    const light = k % 3 !== 0;
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, light ? 'rgba(255,252,240,0.5)' : 'rgba(170,160,140,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  mistTex = new THREE.CanvasTexture(c);
  mistTex.colorSpace = THREE.SRGBColorSpace;
  mistTex.wrapS = THREE.RepeatWrapping;
  return mistTex;
}
// a cloud puff for the mist: a soft lump, lighter on top and shaded underneath (baked into
// vertex colours, so it reads as a volume without any lighting)
let mistPuff = null;
function mistPuffGeometry() {
  if (mistPuff) return mistPuff;
  const g = lumpy({ detail: 3, amp: 0.16, freq: 1.3, seed: 5 });
  const n = g.attributes.normal, col = [];
  for (let i = 0; i < n.count; i++) { const k = 0.66 + 0.38 * Math.pow(n.getY(i) * 0.5 + 0.5, 1.5) + 0.04 * n.getZ(i); col.push(k, k, k * 0.98); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  mistPuff = g;
  return g;
}
export function makeMistWall({ radius = 103, angle = 0, halfWidth = 0.42, height = 36, y = 0 } = {}) {
  const tex = mistTexture().clone();
  tex.needsUpdate = true;
  tex.repeat.set(3, 1);
  const root = new THREE.Group();
  root.userData.noToon = true;
  // the opaque core: a curved sheet across the whole opening (nothing of the inside shows)
  const m = new THREE.MeshBasicMaterial({ map: tex, color: '#d9bf86', side: THREE.DoubleSide, fog: false, transparent: false });
  const theta = Math.atan2(Math.cos(angle), Math.sin(angle));          // three's cylinder: x = r sin(t), z = r cos(t)
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 32, 1, true, theta - halfWidth, halfWidth * 2), m);
  wall.position.y = y + height / 2 - 1;
  wall.raycast = () => {};
  wall.userData.noToon = true;
  root.add(wall);
  // billowing banks of cloud on both faces, so the mist has depth and a soft, lumpy outline
  const pm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const items = [];
  const rnd = (k) => { const s = Math.sin(k * 127.1 + angle * 311.7) * 43758.5453; return s - Math.floor(s); };
  const span = radius * halfWidth * 2;
  const cols = Math.max(6, Math.round(span / 6.5)), rows = Math.max(3, Math.round(height / 7));
  for (const side of [1, -1]) for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const k = items.length;
    const u = (i + 0.5 + (rnd(k) - 0.5) * 0.6) / cols * 2 - 1;
    const a = angle + u * halfWidth * 0.94;
    const lift = j / (rows - 1);
    const s = (6 + rnd(k + 0.5) * 3.5) * (1 - lift * 0.25) * (1 - Math.abs(u) * 0.25);
    const r = radius + side * (0.8 + rnd(k + 0.7) * 1.0);
    items.push({ base: new THREE.Vector3(Math.cos(a) * r, y + 2 + lift * (height - 7) + (rnd(k + 0.3) - 0.5) * 2, Math.sin(a) * r), s, phase: rnd(k + 0.9) * 6.28, tone: 0.86 + rnd(k + 0.2) * 0.18, yaw: Math.atan2(Math.cos(a), Math.sin(a)) });
  }
  const puffs = new THREE.InstancedMesh(mistPuffGeometry(), pm, items.length);
  puffs.raycast = () => {};
  puffs.userData.noToon = true;
  puffs.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  const base = new THREE.Color('#f2dcaa');
  items.forEach((it, i) => puffs.setColorAt(i, c.copy(base).multiplyScalar(it.tone)));
  let shrink = 1;
  const place = (t) => {
    items.forEach((it, i) => {
      p.set(it.base.x + Math.sin(t * 0.21 + it.phase) * 0.8, it.base.y + Math.sin(t * 0.17 + it.phase * 1.3) * 0.6 + (1 - shrink) * 6, it.base.z + Math.cos(t * 0.19 + it.phase) * 0.8);
      const s = it.s * (1 + Math.sin(t * 0.3 + it.phase) * 0.05) * shrink;
      puffs.setMatrixAt(i, m4.compose(p, q.setFromEuler(e.set(0, it.yaw, Math.sin(t * 0.05 + it.phase) * 0.3)), sc.set(s, s * 0.8, s * 0.38)));
    });
    puffs.instanceMatrix.needsUpdate = true;
  };
  place(0);
  root.add(puffs);
  return {
    root,
    drift(t) { tex.offset.x = t * 0.01; if (root.visible) place(t); },
    fade(k) {                                                // 0 = solid mist, 1 = gone
      const o = Math.max(0, 1 - k);
      for (const mm of [m, pm]) { mm.transparent = o < 1; mm.opacity = o; mm.depthWrite = o >= 1; }
      shrink = 0.6 + 0.4 * o;
      root.visible = o > 0.01;
    },
  };
}
