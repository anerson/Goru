// Veste as armaduras no herói e toca todas as animações, medindo encaixe, chão e tecido dentro das pernas.
import * as THREE from 'three';
import { ELEMENTOS, ESQUELETO, criarArmadura, id } from './armaduras.js';
import { criarHeroi } from './heroi.js';
import { vestir } from './vestir.js';
let falhou = false; const v = new THREE.Vector3(), L = new THREE.Line3(), c = new THREE.Vector3();
for (const el of process.argv[2] ? [process.argv[2]] : Object.keys(ELEMENTOS)) for (let i = 0; i < 5; i++) {
  const h = criarHeroi(), a = criarArmadura(el, i), orig = new Map(); a.updateMatrixWorld(true); a.children.forEach(p => orig.set(p, p.getWorldPosition(new THREE.Vector3())));
  const eq = vestir(h, a); h.updateMatrixWorld(true); const erro = Math.max(...eq.pecas.map(p => p.userData.bone === 'Root' ? 0 : p.getWorldPosition(v).distanceTo(orig.get(p))));
  const mx = new THREE.AnimationMixer(h), r = [];
  for (const clip of h.animations) {
    mx.stopAllAction(); const ac = mx.clipAction(clip).reset().play(); eq.reiniciar(); let dentro = 0, n = 0, pior = 0, chao = 1, nan = 0, ang = 0;
    for (let k = 0; k < 150; k++) {
      mx.update(1 / 60); eq.atualizar(1 / 60); if (k < 20) continue;
      for (const j of eq.juntas) { if (!Number.isFinite(j.fimM.x)) nan++; ang = Math.max(ang, 2 * Math.acos(Math.min(1, Math.abs(j.b.quaternion.w)))); n++;
        for (const q of eq.caps.slice(2)) { L.set(q.pa, q.pb).closestPointToPoint(j.fimM, true, c); const f = q.r * .8 - c.distanceTo(j.fimM); if (f > 0) { dentro++; pior = Math.max(pior, f); break; } } }
      if (k % 6 === 0) for (const p of eq.pecas) if (p.name.startsWith('Bota')) chao = Math.min(chao, new THREE.Box3().setFromObject(p, true).min.y);
    }
    if (nan || chao < -.03 || dentro / n > .04) falhou = true;
    r.push(`${clip.name}: dentro ${(dentro / n * 100).toFixed(1)}% (pior ${(pior * 100).toFixed(1)}cm) chão ${(chao * 100).toFixed(1)}cm dobra ${(ang * 57.3).toFixed(0)}° NaN ${nan}`);
  }
  if (erro > 1e-4) falhou = true; console.log(id(el, i), `erro de encaixe ${erro.toExponential(1)} m |`, r.join(' | '));
}
// O GLB leve, lido do disco, tem de vestir no mesmo lugar que a versão gerada por código.
globalThis.self ??= globalThis;
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), fs = await import('node:fs');
for (const el of process.argv[2] ? [process.argv[2]] : Object.keys(ELEMENTOS)) for (let i = 0; i < 5; i++) {
  const b = fs.readFileSync(new URL(`./glb/leve/${id(el, i)}.glb`, import.meta.url)), g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  const caixas = [[criarArmadura(el, i)], [g.scene, g.animations]].map(a => {
    const h = criarHeroi(), eq = vestir(h, ...a), mx = new THREE.AnimationMixer(h); mx.clipAction(h.animations[2]).play();
    for (let k = 0; k < 60; k++) { mx.update(1 / 60); eq.atualizar(1 / 60); }
    return Object.fromEntries(eq.pecas.map(p => [p.name, new THREE.Box3().setFromObject(p, true)]));
  });
  let pior = 0, qual = ''; for (const n in caixas[0]) { const d = caixas[1][n] ? Math.max(caixas[0][n].min.distanceTo(caixas[1][n].min), caixas[0][n].max.distanceTo(caixas[1][n].max)) : 9; if (d > pior) { pior = d; qual = n; } }
  if (pior > .05) falhou = true; console.log('GLB leve', id(el, i), `maior diferença ${(pior * 100).toFixed(1)} cm (${qual})`);
}
process.exit(falhou ? 1 : 0);
