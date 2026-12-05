// The Fornalha de Ignar (volcano).
// Same contract as the others in index.js: build props on a terrain disk, return its
// walkables, trails, trail length and an optional per-frame update and no-go test.
// Every level has 27 m of headroom under the slab above, so nothing here is taller than ~22 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DISK_R, junctionAngle } from '../tree/layout.js';
import { V, polar, instances } from '../geom.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { lumpy } from '../organic.js';
import { makeTerrain, makeTrails, scatter, noise2, entryAngles, drift, fernGeometry, lerpColor, std, obstacleList, facet, taperTube } from './common.js';

const cyl = () => new THREE.CylinderGeometry(1, 1, 1, 9).translate(0, 0.5, 0);
const glowMat = () => new THREE.MeshBasicMaterial({ color: '#ffffff' });


// ---------------------------------------------------------------------------
export function volcano({ scene, mats, rand, b }) {
  const L = b.level, LAVA = -0.9;
  const channel = (x, z) => {
    const r = Math.hypot(x, z);
    const n = 1 - Math.abs(2 * noise2(x, z, 0.03, 71) - 1);          // ridged noise -> winding rivers
    const s = Math.min(1, Math.max(0, (n - 0.86) / 0.04));
    // keep the middle and a 12 m band along the edge solid, so the bridges and the ramp land on rock
    return s * 2.2 * Math.min(1, Math.max(0, (r - 15) / 5)) * Math.min(1, Math.max(0, (54 - r) / 4));
  };
  const terrain = makeTerrain({
    level: L, name: 'biome-vulcao',
    height: (x, z) => (noise2(x, z, 0.06, 72) - 0.5) * 2.4 - channel(x, z),
    color: (x, z, h, c) => (h < LAVA + 0.2 ? c.set('#2a0f08') : lerpColor(c, '#1c1b1d', '#3b3433', noise2(x, z, 0.15, 73))),
    material: mats.terrain,
  });
  scene.add(terrain.mesh);
  const lava = new THREE.Mesh(new THREE.CircleGeometry(DISK_R - 5, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a1a').multiplyScalar(1.8) }));
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = L + LAVA;
  scene.add(lava);
  const trails = makeTrails({ rand, h: terrain.h, surface: (x, z) => Math.max(terrain.h(x, z), L + LAVA + 0.8), entries: entryAngles(L), loopR: 40, material: mats.basalt, lift: 0.12, width: 3.2 });
  const free = (x, z, d) => Math.hypot(x, z) > 15 && !trails.near(x, z, d) && terrain.h(x, z) > L + LAVA + 0.3;

  // basalt columns in clusters
  const obs = obstacleList(trails.near);
  const cols = [], caps = [];
  scatter(rand, 22, 18, 62, (x, z) => free(x, z, 5)).forEach(([x, z]) => {
    for (let k = 0; k < 7; k++) {
      const px = x + (rand() - 0.5) * 5, pz = z + (rand() - 0.5) * 5, h = 2 + rand() * 9, y = terrain.h(px, pz) - 0.5;
      cols.push({ p: V(px, y, pz), s: V(0.8, h, 0.8), rot: [0, rand(), 0], color: rand() < 0.5 ? '#2a2629' : '#353033' });
      caps.push({ p: V(px, y + h, pz), s: V(0.8, 1, 0.8), rot: [0, rand(), 0], color: new THREE.Color(rand() < 0.4 ? '#ff6a1a' : '#4a4044').multiplyScalar(rand() < 0.4 ? 1.4 : 1) });
    }
    obs.add(x, z, 2.6);
  });
  // hexagonal basalt columns with bevelled tops; some tops still glow with heat
  scene.add(instances(facet(new THREE.CylinderGeometry(0.92, 1, 1, 6).translate(0, 0.5, 0)), std({ roughness: 0.7 }), cols));
  scene.add(instances(facet(new THREE.CylinderGeometry(0.6, 0.92, 0.18, 6)), new THREE.MeshBasicMaterial({ color: '#ffffff' }), caps, { shadow: false }));
  scene.add(instances(new THREE.OctahedronGeometry(1, 0), std({ color: '#1a1520', roughness: 0.15, metalness: 0.3, emissive: '#3a1a4a', emissiveIntensity: 0.3 }),
    scatter(rand, 60, 15, 62, (x, z) => free(x, z, 2.5)).map(([x, z]) => ({ p: V(x, terrain.h(x, z), z), s: V(0.5 + rand(), 1 + rand() * 2.5, 0.5 + rand()), rot: [(rand() - 0.5) * 0.8, rand() * 6, (rand() - 0.5) * 0.8] }))));
  // landmark: an obsidian spire in a ring of glowing rocks
  const y0 = terrain.h(0, 0);
  const spire = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), std({ color: '#0d0b10', roughness: 0.1, metalness: 0.4 }));
  spire.scale.set(3, 14, 3);
  spire.position.set(0, y0 + 9, 0);
  spire.castShadow = true;
  scene.add(spire);
  obs.add(0, 0, 3.2);
  scene.add(instances(new THREE.DodecahedronGeometry(1, 0), glowMat(), Array.from({ length: 10 }, (_, k) => ({ p: polar(7, (k / 10) * Math.PI * 2, y0 + 0.3), s: 0.8 + rand() * 0.6, color: new THREE.Color('#ff7a2a').multiplyScalar(1.6) })), { shadow: false }));
  const heat = new THREE.PointLight('#ff6a2a', 900, 0, 2);
  heat.position.set(0, y0 + 3, 0);
  scene.add(heat);
  const embers = drift(scene, rand, { count: 700, rMax: 62, y0: L, y1: L + 24, color: '#ff8a3a', size: 0.14, speed: 0.6, fall: -2.4, opacity: 0.95 });
  return {
    h: terrain.h, walkables: [terrain.mesh, ...trails.meshes], trails, trailLength: trails.length, obstacles: obs.list,
    update: (dt, t) => { embers(dt, t, 0.8 + 0.2 * Math.sin(t * 7)); lava.material.color.setRGB(1.8, 0.5 + 0.08 * Math.sin(t * 1.3), 0.18); },
    // lava is not walkable: stay on rock or the raised paths
    noGo: (x, z, floor) => Math.abs(floor - L) < 12 && floor < L + LAVA + 0.25 && Math.hypot(x, z) < DISK_R,
  };
}
