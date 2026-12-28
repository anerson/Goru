// Confere se as faces apontam para fora: normal x sentido do triângulo, e volume com sinal de cada parte fechada.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ELEMENTOS, criarArmadura, id } from './armaduras.js';
let falhou = false;
for (const el in ELEMENTOS) for (let i = 0; i < 5; i++) {
  let ruins = 0, total = 0, avesso = 0, partes = 0; const onde = {};
  criarArmadura(el, i).traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index.array, v = k => new THREE.Vector3().fromBufferAttribute(P, k);
    for (let k = 0; k < I.length; k += 3) {
      const a = v(I[k]), n = v(I[k + 1]).sub(a).cross(v(I[k + 2]).sub(a)); if (n.length() < 1e-9) continue;
      const m = new THREE.Vector3(); for (let j = 0; j < 3; j++) m.add(new THREE.Vector3().fromBufferAttribute(N, I[k + j]));
      total++; if (n.dot(m) < 0) { ruins++; onde[o.name] = (onde[o.name] || 0) + 1; }
    }
    // componentes conexas por posição
    const s = new THREE.BufferGeometry(); s.setAttribute('position', P.clone()); s.setIndex([...I]);
    const w = mergeVertices(s, 1e-6), J = w.index.array, Q = w.attributes.position, pai = [...Array(Q.count).keys()];
    const r = x => { while (pai[x] !== x) x = pai[x] = pai[pai[x]]; return x; };
    for (let k = 0; k < J.length; k += 3) { pai[r(J[k])] = r(J[k + 1]); pai[r(J[k + 1])] = r(J[k + 2]); }
    const vol = {}, q = k => new THREE.Vector3().fromBufferAttribute(Q, k);
    for (let k = 0; k < J.length; k += 3) vol[r(J[k])] = (vol[r(J[k])] || 0) + q(J[k]).dot(q(J[k + 1]).cross(q(J[k + 2]))) / 6;
    for (const x of Object.values(vol)) { partes++; if (x < -1e-9) { avesso++; onde[o.name + '*'] = (onde[o.name + '*'] || 0) + 1; } }
  });
  if (ruins / total > .01 || avesso) falhou = true;
  console.log(id(el, i), `normais invertidas ${(ruins / total * 100).toFixed(2)}%`, `partes do avesso ${avesso}/${partes}`, JSON.stringify(onde).slice(0, 260));
}
process.exit(falhou ? 1 : 0);
