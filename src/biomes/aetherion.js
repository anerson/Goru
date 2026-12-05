// The coral beds of the Oceano Interior (used by the ocean builder in index.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lumpy, boulder } from '../organic.js';
import { V, polar, instances } from '../geom.js';
import { makeTerrain, makeTrails, scatter, noise2, entryAngles, drift, fernGeometry, lerpColor, std, trunkGeometry, capGeometry, capSpotsGeometry, stemGeometry, obstacleList, facet, taperTube } from './common.js';

const cyl = () => new THREE.CylinderGeometry(1, 1, 1, 9).translate(0, 0.5, 0);
const DISK_R = 66;




// ---------------------------------------------------------------------------
// coral beds on the floor of the Oceano Interior, seen through the water
export function corals(scene, rand, h, isDeep) {
  const colors = ['#ff6f91', '#ff9671', '#ffc75f', '#c34a9b', '#7bffb0'];
  const stalks = [];
  scatter(rand, 90, 18, 62, isDeep).forEach(([x, z]) => {
    const col = colors[(rand() * colors.length) | 0], y = h(x, z);
    for (let k = 0; k < 7; k++) stalks.push({ p: V(x, y, z), s: V(0.16, 0.8 + rand() * 1.6, 0.16), rot: [(rand() - 0.5) * 1.1, rand() * 6, (rand() - 0.5) * 1.1], color: col });
  });
  scene.add(instances(cyl(), std({ roughness: 0.6 }), stalks, { shadow: false }));
}

