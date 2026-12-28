// Veste uma armadura (de criarArmadura() ou de um GLB) em um personagem com esqueleto Mixamo.
//   const eq = vestir(personagem, armadura);                    // gerada por código
//   const eq = vestir(personagem, gltf.scene, gltf.animations);  // carregada de GLB
//   eq.atualizar(dt);                          // a cada quadro, DEPOIS do mixer do personagem
//   eq.vento.set(0, 0, -12);                   // opcional: corrida parada no lugar, vento, etc.
//   eq.tirar();                                // desveste
import * as THREE from 'three';
import { ESQUELETO } from './armaduras.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), Q = () => new THREE.Quaternion();
const limpo = n => n.replace(/^mixamorig\d*[:_]?/i, '').replace(/^.*[:|]/, '');
const ALVO = { Spine2: 'Neck', Head: null }; // para onde aponta cada segmento
for (const l of ['Left', 'Right']) Object.assign(ALVO, { [l + 'Arm']: l + 'ForeArm', [l + 'ForeArm']: l + 'Hand', [l + 'Hand']: l + 'ForeArm', [l + 'UpLeg']: l + 'Leg', [l + 'Leg']: l + 'Foot' });
const RESERVA = { Spine2: ['Spine1', 'Spine'], Spine1: ['Spine'], Neck: ['Head'], LeftShoulder: ['LeftArm'], RightShoulder: ['RightArm'] };
const CAPSULAS = [['Hips', 'Spine2', .15], ['Spine2', 'Neck', .15]];
for (const l of ['Left', 'Right']) CAPSULAS.push([l + 'UpLeg', l + 'Leg', .1], [l + 'Leg', l + 'Foot', .082], [l + 'Foot', l + 'Foot', .07]);

export function vestir(personagem, armadura, clips = armadura.animations) {
  const osso = {}, inv = {};
  if (!armadura.children.some(o => o.userData.bone)) armadura.traverse(o => { if (o.children.some(f => f.userData.bone)) armadura = o; }); // aceita gltf.scene
  personagem.updateMatrixWorld(true);
  personagem.traverse(o => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { const n = limpo(b.name); if (!osso[n]) { osso[n] = b; inv[n] = o.skeleton.boneInverses[i].clone().multiply(o.bindMatrix); } }); });
  for (const n in RESERVA) if (!osso[n]) { const r = RESERVA[n].find(x => osso[x]); if (r) { osso[n] = osso[r]; inv[n] = inv[r]; } }
  const falta = Object.keys(ESQUELETO).filter(n => !osso[n] && !n.endsWith('ToeBase'));
  if (falta.length) throw new Error('O personagem não tem os ossos: ' + falta.join(', '));

  // Tudo é medido na pose de modelagem (bind), então não importa a animação que está tocando.
  const C = {}; for (const n in inv) C[n] = V().setFromMatrixPosition(inv[n].clone().invert());
  const y = C.Head.clone().sub(C.Hips).normalize(), x = C.LeftArm.clone().sub(C.RightArm); x.addScaledVector(y, -x.dot(y)).normalize();
  const base = Q().setFromRotationMatrix(M4().makeBasis(x, y, x.clone().cross(y)));
  const R = n => ESQUELETO[n][0], soma = P => P('Hips').distanceTo(P('Head')) + P('LeftUpLeg').distanceTo(P('LeftLeg')) + P('LeftLeg').distanceTo(P('LeftFoot'));
  const S = soma(n => C[n]) / soma(R);

  // Matriz que leva o espaço em que a peça foi modelada para o osso do personagem
  const encaixe = n => {
    const a = ALVO[n], ajuste = M4().makeScale(S, S, S), gira = base.clone(); let c = C[n], r = R(n);
    if (n === 'Spine2' || n.endsWith('Shoulder')) { // tronco ancora na linha dos ombros
      const L = n.startsWith('Right') ? ['RightArm'] : n.startsWith('Left') ? ['LeftArm'] : ['LeftArm', 'RightArm'];
      c = V(); r = V(); for (const l of L) { c.add(C[l]); r.add(R(l)); } c.divideScalar(L.length); r.divideScalar(L.length);
    } else if (a) {
      const m = n.endsWith('Hand'), dr = m ? R(n).clone().sub(R(a)) : R(a).clone().sub(R(n)), dc = m ? C[n].clone().sub(C[a]) : C[a].clone().sub(C[n]);
      const comp = m ? S : dc.length() / dr.length(); dr.normalize(); dc.normalize();
      gira.premultiply(Q().setFromUnitVectors(dr.clone().applyQuaternion(base), dc));
      const eixo = Q().setFromUnitVectors(V(0, 1, 0), dr), E = M4().makeRotationFromQuaternion(eixo); // estica só no comprimento
      ajuste.copy(E).scale(V(S, comp, S)).multiply(E.clone().invert());
    }
    return M4().makeTranslation(c.x, c.y, c.z).multiply(M4().makeRotationFromQuaternion(gira)).multiply(ajuste).multiply(M4().makeTranslation(-r.x, -r.y, -r.z));
  };

  const suportes = [], ombros = [], juntas = [], pecas = [...armadura.children]; let chao;
  for (const p of pecas) {
    const n = p.userData.bone, s = new THREE.Group(); s.name = `Suporte_${p.name}`;
    if (n === 'Root') { (chao ||= []).push(s); personagem.add(s); }
    else {
      s.matrixAutoUpdate = false; s.matrix.copy(inv[n]).multiply(encaixe(n)); osso[n].add(s);
      if (p.userData.segue) { const b = osso[n.replace('Shoulder', 'Arm')]; if (b.parent === osso[n]) ombros.push({ s, b, m0: s.matrix.clone(), k: p.userData.segue, q0: M4().copy(inv[n]).multiply(inv[n.replace('Shoulder', 'Arm')].clone().invert()) }); }
    }
    s.add(p); suportes.push(s);
    p.traverse(o => { if (o.userData.mola) juntas.push({ b: o, ...o.userData.mola, eixo: V(...o.userData.mola.fim) }); });
  }
  const mixer = new THREE.AnimationMixer(personagem), acoes = (clips || []).map(c => mixer.clipAction(c).play());

  const mq = Q(), m1 = M4(), m2 = M4(), pa = V(), pb = V(), pc = V(), qa = Q(), qi = Q(), esc = V(), um = V(1, 1, 1), H = V(), T = V(), dirR = V(), linha = new THREE.Line3();
  let resto = 0, novo = true, escala = 1; const caps = CAPSULAS.map(([a, b, r]) => ({ a: osso[a], b: osso[b], r, pa: V(), pb: V() })), antes = V(), mundoHips = inv.Hips.clone().multiply(encaixe('Hips'));

  function girarOmbros() {
    for (const o of ombros) { // gira em torno da articulação do braço, só uma fração
      m1.compose(o.b.position, o.b.quaternion, o.b.scale).multiply(m2.copy(o.q0).invert()).decompose(pa, qa, esc);
      mq.identity().slerp(qa, o.k); pb.setFromMatrixPosition(o.q0);
      m1.makeTranslation(o.b.position.x, o.b.position.y, o.b.position.z).multiply(m2.makeRotationFromQuaternion(mq)).multiply(M4().makeTranslation(-pb.x, -pb.y, -pb.z));
      o.s.matrix.copy(m1).multiply(o.m0); o.s.matrixWorldNeedsUpdate = true;
    }
  }
  function passo(h) {
    for (const c of caps) { c.pa.setFromMatrixPosition(c.a.matrixWorld); c.pb.setFromMatrixPosition(c.b.matrixWorld); }
    for (const j of juntas) {
      const pai = j.b.parent; j.b.updateWorldMatrix(false, false);
      H.setFromMatrixPosition(j.b.matrixWorld); pai.matrixWorld.decompose(pa, qa, esc); qi.copy(qa).invert();
      dirR.copy(j.eixo).applyQuaternion(qa).normalize(); const L = j.eixo.length() * esc.y;
      if (novo || !j.fimM) { j.fimM = H.clone().addScaledVector(dirR, L); j.ant = j.fimM.clone(); }
      T.copy(j.fimM).sub(j.ant).multiplyScalar(1 - j.freio).add(j.fimM).addScaledVector(dirR, j.rigidez * L * h * 1.6); T.y -= j.peso * h * h * 9.8 * escala; if (j.peso > 1) T.addScaledVector(eq.vento, h * h * escala);
      j.ant.copy(j.fimM);
      T.sub(H).setLength(L).add(H);
      for (let v = 0; v < 2; v++) for (const c of caps) { // afasta do corpo
        linha.start.copy(c.pa); linha.end.copy(c.pb); linha.closestPointToPoint(T, true, pc); pb.copy(T).sub(pc);
        const d = pb.length(), r = (c.r + j.raio) * escala; if (d < r && d > 1e-6) { T.addScaledVector(pb, (r - d) / d).sub(H).setLength(L).add(H); }
      }
      pb.copy(T).sub(H).normalize(); const g = pb.angleTo(dirR); // segmentos vizinhos não dobram além do limite
      if (g > j.limite) T.copy(H).addScaledVector(pb.applyQuaternion(mq.identity().rotateTowards(qa.setFromUnitVectors(pb, dirR), g - j.limite)), L);
      j.fimM.copy(T);
      j.b.quaternion.setFromUnitVectors(pb.copy(j.eixo).normalize(), T.sub(H).normalize().applyQuaternion(qi)); j.b.updateMatrixWorld(true);
    }
    novo = false;
  }
  const eq = {
    pecas, suportes, juntas, caps, mixer,
    vento: V(), // aceleração em m/s², em coordenadas do mundo; só age em capa e pano
    atualizar(dt, animar = true) {
      if (animar) mixer.update(dt);
      girarOmbros(); personagem.updateWorldMatrix(true, false); personagem.updateMatrixWorld(true);
      m1.multiplyMatrices(osso.Hips.matrixWorld, mundoHips); pa.copy(R('Hips')).applyMatrix4(m1); escala = m1.getMaxScaleOnAxis();
      if (chao) { m2.copy(personagem.matrixWorld).invert(); pb.copy(pa).applyMatrix4(m2); const k = escala / personagem.matrixWorld.getMaxScaleOnAxis(); for (const s of chao) { s.scale.setScalar(k); s.position.set(pb.x, pb.y - R('Hips').y * k, pb.z); s.updateMatrixWorld(true); } }
      if (antes.distanceTo(pa) > escala * .8) novo = true; antes.copy(pa); // teleporte não vira chicotada
      resto = min(resto + dt, .1); if (novo) for (let i = 0; i < 40; i++) passo(1 / 60); // assenta antes de aparecer
      while (resto >= 1 / 60 - 1e-9) { passo(1 / 60); resto -= 1 / 60; }
    },
    reiniciar() { novo = true; },
    tirar() { acoes.forEach(a => a.stop()); mixer.uncacheRoot(personagem); pecas.forEach(p => armadura.add(p)); suportes.forEach(s => s.removeFromParent()); juntas.forEach(j => j.b.quaternion.identity()); },
  };
  return eq;
}
const { min, max } = Math;
