// Transforma a receita do criador em um corpo que o jogo anima, arma e veste.
// Os corpos do criador usam outro esqueleto (Rigify, 158 ossos). Aqui eles ganham os 22 ossos Mixamo do herói, nas proporções do corpo
// escolhido: as mesmas animações e armaduras servem sem conversão. Rosto e dedos são assados na malha, então não custam nada por quadro.
import { criarMateriais, formatos, cabeca, ALTURA } from './materiais.js';

const DE = { Hips: 'spine', Spine: 'spine001', Spine1: 'spine002', Spine2: 'spine003', Neck: 'spine004', Head: 'spine006' }, ADULTO = 1.8, TOPO = { male: 1.744, female: 1.755 };
for (const [l, s] of [['Left', 'L'], ['Right', 'R']]) Object.assign(DE, { [l + 'Shoulder']: 'shoulder' + s, [l + 'Arm']: 'upper_arm' + s, [l + 'ForeArm']: 'forearm' + s, [l + 'Hand']: 'hand' + s, [l + 'UpLeg']: 'thigh' + s, [l + 'Leg']: 'shin' + s, [l + 'Foot']: 'foot' + s, [l + 'ToeBase']: 'toe' + s });
const FILHO = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' };
const comp = (a, i, q) => a[['getX', 'getY', 'getZ', 'getW'][q]](i); // o three.js 0.147 da ilha não tem getComponent
const limpo = n => n.replace(/^DEF-/, '').replace(/[.]/g, '');
function destino(nome) { // osso do criador -> osso do herói
  const n = limpo(nome), l = /L(\d*)$/.test(n) ? 'Left' : 'Right';
  if (/^spine00[45]/.test(n)) return 'Neck'; if (/^spine003|^breast/.test(n)) return 'Spine2'; if (/^spine002/.test(n)) return 'Spine1'; if (/^spine001/.test(n)) return 'Spine'; if (/^spine$|^pelvis/.test(n)) return 'Hips';
  for (const [re, d] of [[/^shoulder/, 'Shoulder'], [/^upper_arm/, 'Arm'], [/^forearm/, 'ForeArm'], [/^(hand|palm|f_|thumb)/, 'Hand'], [/^thigh/, 'UpLeg'], [/^shin/, 'Leg'], [/^foot/, 'Foot'], [/^toe/, 'ToeBase']]) if (re.test(n)) return l + d;
  return 'Head';
}
export const valida = S => !!S && /^(fe)?male$/.test(S.sex) && [S.body, S.hair, S.brow, S.face, S.nose, S.mouth, S.eyeshape].every(v => /^[a-z]+$/.test(v)) && typeof S.fine === 'object' && typeof S.paint === 'object';

export async function criarCorpo(S, { THREE, carregar, heroi, base = new URL('.', import.meta.url).href }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), um = V(1, 1, 1);
  const [gb, gs, gc] = await Promise.all([`bodies/${S.sex}_${S.body}`, `brows/${S.sex}_brows`, S.hair !== 'none' && `hair/${S.sex}_hair_${S.hair}`].map(n => n && carregar(base + n + '.glb')));
  const mat = criarMateriais(THREE), k = ADULTO / TOPO[S.sex] * (1 + S.tall / ALTURA[S.sex]), pesos = formatos(S), cab = cabeca(S);
  const malhas = g => { const l = []; g?.scene.updateMatrixWorld(true); g?.scene.traverse(o => { if (o.isSkinnedMesh) l.push(o); }); return l; };
  const repouso = m => Object.fromEntries(m.skeleton.bones.map((b, i) => [b.name, m.skeleton.boneInverses[i].clone().multiply(m.bindMatrix).invert()]));

  /* esqueleto do herói com as juntas deste corpo */
  let hm; heroi.scene.updateMatrixWorld(true); heroi.scene.traverse(o => { if (o.isSkinnedMesh) hm = o; });
  const curto = n => n.replace(/^mixamorig/, ''), hr = {}, hp = {}, hq = {}; for (const [n, m] of Object.entries(repouso(hm))) { hr[curto(n)] = m; hp[curto(n)] = V().setFromMatrixPosition(m); hq[curto(n)] = Q().setFromRotationMatrix(m); }
  const corpoM = malhas(gb).find(m => !/eyes/i.test(m.name)), dr = Object.fromEntries(Object.entries(repouso(corpoM)).map(([n, m]) => [limpo(n), V().setFromMatrixPosition(m).multiplyScalar(k)])), C = {}, nq = {};
  for (const n in DE) C[n] = dr[DE[n]];
  const lado = n => /^(Left|Right)?(.*)$/.exec(n), ossos = [], porNome = {}, inversas = [];
  for (const b of hm.skeleton.bones) {
    const n = curto(b.name), [, l = '', parte] = lado(n), pai = b.parent?.isBone ? curto(b.parent.name) : null; let D = Q();
    if (FILHO[parte]) D.setFromUnitVectors(hp[l + FILHO[parte]].clone().sub(hp[n]).normalize(), C[l + FILHO[parte]].clone().sub(C[n]).normalize());
    else if (parte === 'Hand') D.setFromUnitVectors(hp[n].clone().sub(hp[l + 'ForeArm']).normalize(), dr['f_middle01' + l[0]].clone().sub(C[n]).normalize());
    nq[n] = D.multiply(hq[n]); const o = new THREE.Bone(), pq = pai ? nq[pai].clone().invert() : Q(); o.name = b.name;
    o.quaternion.copy(pq).multiply(nq[n]); o.position.copy(C[n]).sub(pai ? C[pai] : V()).applyQuaternion(pq);
    ossos.push(o); porNome[n] = o; inversas.push(M4().compose(C[n], nq[n], um).invert()); if (pai) porNome[pai].add(o);
  }
  const cena = new THREE.Group(); cena.name = 'Heroi'; cena.add(porNome.Hips); cena.updateMatrixWorld(true); const esqueleto = new THREE.Skeleton(ossos, inversas), indice = Object.fromEntries(ossos.map((o, i) => [curto(o.name), i]));

  /* assa formato de rosto, tamanho da cabeça e dedos meio fechados; troca os pesos para os 22 ossos */
  function assar(m, material) {
    const g = m.geometry, A = g.attributes, n = A.position.count, mi = new Map(m.skeleton.bones.map((b, i) => [limpo(b.name), i])), mundo = m.skeleton.boneInverses.map(i => i.clone().multiply(m.bindMatrix).invert()), delta = mundo.map(() => null);
    const cabI = m.skeleton.bones.findIndex(b => limpo(b.name) === 'spine006'), junto = (i, f) => { const vai = b => { const q = m.skeleton.bones.indexOf(b); if (q >= 0) f(q); b.children.forEach(vai); }; vai(m.skeleton.bones[i]); };
    if (cab.size !== 1 || cab.width !== 1) { const c = V().setFromMatrixPosition(mundo[cabI]), T = M4().makeTranslation(c.x, c.y, c.z).multiply(M4().makeScale(cab.width, cab.size, cab.size)).multiply(M4().makeTranslation(-c.x, -c.y, -c.z)); junto(cabI, q => { delta[q] = T; }); }
    for (const l of ['L', 'R']) { if (!mi.has('f_index01' + l)) continue; const P = x => V().setFromMatrixPosition(mundo[mi.get(x + l)]);
      const eixo = P('f_index01').sub(P('f_pinky01')).normalize(), fora = P('f_middle01').sub(P('hand')).normalize(), polegar = P('thumb03'); // fecha para o lado da palma
      const sinal = [1, -1].map(s => [s, P('f_middle03').sub(P('f_middle01')).applyAxisAngle(eixo, s).add(P('f_middle01')).distanceTo(polegar)]).sort((a, b) => a[1] - b[1])[0][0], graus = l === 'R' ? 1.05 : .5;
      for (const f of ['f_index', 'f_middle', 'f_ring', 'f_pinky']) { let T = M4(); for (const j of ['01', '02', '03']) { const i = mi.get(f + j + l); if (i === undefined) continue; const c = V().setFromMatrixPosition(mundo[i]); T = T.clone().multiply(M4().makeTranslation(c.x, c.y, c.z)).multiply(M4().makeRotationAxis(eixo, sinal * graus)).multiply(M4().makeTranslation(-c.x, -c.y, -c.z)); delta[i] = T; } } void fora; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), alvo = m.skeleton.bones.map(b => indice[destino(b.name)]), v = V(), nv = V(), a = V(), b = V(), sp = V(), sn = V(), d = m.morphTargetDictionary || {}, mp = g.morphAttributes.position, mn = g.morphAttributes.normal, usa = Object.entries(pesos).filter(([q]) => q in d).map(([q, w]) => [d[q], w]);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(A.position, i); nv.fromBufferAttribute(A.normal, i); for (const [q, w] of usa) { v.addScaledVector(a.fromBufferAttribute(mp[q], i), w); if (mn) nv.addScaledVector(a.fromBufferAttribute(mn[q], i), w); }
      v.applyMatrix4(m.bindMatrix); sp.set(0, 0, 0); sn.set(0, 0, 0); const soma = {}; let tot = 0;
      for (let q = 0; q < 4; q++) { const w = comp(A.skinWeight, i, q); if (!w) continue; const o = comp(A.skinIndex, i, q), T = delta[o]; tot += w; soma[alvo[o]] = (soma[alvo[o]] || 0) + w; a.copy(v); b.copy(nv); if (T) { a.applyMatrix4(T); b.transformDirection(T); } sp.addScaledVector(a, w); sn.addScaledVector(b, w); }
      sp.multiplyScalar(k / tot).toArray(pos, i * 3); sn.normalize().toArray(nor, i * 3); Object.entries(soma).forEach(([o, w], q) => { si[i * 4 + q] = o; sw[i * 4 + q] = w / tot; });
    }
    const G = new THREE.BufferGeometry(); G.setIndex(g.index); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    for (const q of ['color', '_base', '_ao', '_under']) if (A[q]) G.setAttribute(q, A[q]);
    const M = new THREE.SkinnedMesh(G, material); M.name = m.name; M.frustumCulled = false; cena.add(M); M.bind(esqueleto, M4()); return M;
  }
  const pele = assar(corpoM, mat.skinM), olhos = assar(malhas(gb).find(m => /eyes/i.test(m.name)), mat.eyeM), cabelo = gc ? assar(malhas(gc)[0], mat.hairM) : null;
  mat.medirOlhos(olhos.geometry.attributes.position); mat.pintar(S);
  for (const m of malhas(gs)) if (/lashes/.test(m.name)) assar(m, mat.lashM); else if (m.name.endsWith('_brow_' + S.brow)) assar(m, mat.browM);
  { // malha escura por baixo da armadura: tudo menos cabeça, pescoço e mãos
    const { skinIndex: I, skinWeight: W } = pele.geometry.attributes, livre = new Set(['Head', 'Neck', 'LeftHand', 'RightHand'].map(n => indice[n])), u = new Float32Array(I.count); for (let i = 0; i < I.count; i++) for (let q = 0; q < 4; q++) if (!livre.has(comp(I, i, q))) u[i] += comp(W, i, q);
    pele.geometry.setAttribute('_under', new THREE.BufferAttribute(u, 1));
  }

  /* animações do herói, com o quadril na altura deste corpo */
  const animations = heroi.animations.map(c => { const n = c.clone(); for (const t of n.tracks) if (/Hips\.position$/.test(t.name)) { const r = C.Hips.y / hp.Hips.y; for (let i = 0; i < t.values.length; i += 3) { t.values[i] = C.Hips.x + (t.values[i] - hp.Hips.x) * r; t.values[i + 1] *= r; t.values[i + 2] = C.Hips.z + (t.values[i + 2] - hp.Hips.z) * r; } } return n; });
  { // sola no chão na pose parada
    const mx = new THREE.AnimationMixer(cena), parado = animations.find(a => a.name === 'Parado'); mx.clipAction(parado).play(); mx.update(0); cena.updateMatrixWorld(true); esqueleto.update(); const P = pele.geometry.attributes, v = V(), s = V(), a = V(), m = M4(); let y = 9; const pe = new Set(['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map(n => indice[n]));
    for (let i = 0; i < P.position.count; i++) { if (!pe.has(P.skinIndex.getX(i))) continue; v.fromBufferAttribute(P.position, i); s.set(0, 0, 0); for (let q = 0; q < 4; q++) { const w = comp(P.skinWeight, i, q); if (w) s.addScaledVector(a.copy(v).applyMatrix4(m.fromArray(esqueleto.boneMatrices, comp(P.skinIndex, i, q) * 16)), w); } y = Math.min(y, s.y); }
    mx.stopAllAction(); mx.uncacheRoot(cena); for (const c of animations) for (const t of c.tracks) if (/Hips\.position$/.test(t.name)) for (let i = 1; i < t.values.length; i += 3) t.values[i] -= y;
  }

  /* onde a armadura cobre, o corpo recolhe para baixo dela */
  const original = pele.geometry.attributes.position.array.slice(), NT = 28, NA = 24, EIXO = { Head: null }; for (const l of ['Left', 'Right']) for (const p in FILHO) EIXO[l + p] = l + FILHO[p]; for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2']) EIXO[n] = 'Neck';
  const tronco = n => /^(Hips|Spine)/.test(n) ? 'Hips' : n, quadros = {};
  for (const n in EIXO) { const t = tronco(n); if (quadros[t]) continue; const o = C[t], f = EIXO[n] ? C[EIXO[n]] : o.clone().add(V(0, .25 * k, 0)), y = f.clone().sub(o), L = y.length(); y.normalize(); const x = Math.abs(y.x) > .9 ? V(0, 0, 1) : V(1, 0, 0); x.addScaledVector(y, -x.dot(y)).normalize(); quadros[t] = { o, y, x, z: x.clone().cross(y), L }; }
  const w0 = V(), cil = (q, p) => { w0.copy(p).sub(q.o); const t = w0.dot(q.y), x = w0.dot(q.x), z = w0.dot(q.z); return [t / q.L, Math.atan2(z, x), Math.hypot(x, z)]; };
  const celula = (t, a) => { const i = Math.floor((t + .15) / 1.3 * NT); return i < 0 || i >= NT ? -1 : i * NA + (Math.floor((a / Math.PI + 1) / 2 * NA) + NA) % NA; };
  const vizinhos = (() => { const I = pele.geometry.index, l = []; for (let i = 0; i < I.count; i += 3) for (let q = 0; q < 3; q++) l.push(I.getX(i + q), I.getX(i + (q + 1) % 3)); return l; })();
  function ajustar(eq, elmo) {
    if (cabelo) cabelo.visible = !elmo; const mapas = {}, a = V(), b = V(), c = V(), p = V(), M = M4();
    cena.updateMatrixWorld(true);
    for (const s of eq.suportes) { const osso = s.parent?.isBone && curto(s.parent.name); if (!osso || !(osso in EIXO) || (osso === 'Head' && !elmo)) continue; const nome = tronco(osso), q = quadros[nome], mapa = mapas[nome] ||= new Float32Array(NT * NA).fill(9), inv = s.parent.matrixWorld.clone().invert(), aBind = inversas[indice[osso]].clone().invert();
      s.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; for (let u = o; u !== s; u = u.parent) if (/^FX/.test(u.name) || u.userData.mola) return; // pano e brilho se mexem: não escondem nada
        M.copy(aBind).multiply(inv).multiply(o.matrixWorld); const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count;
        for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M); b.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(M); c.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(M); const e = Math.min(12, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .012));
          for (let u = 0; u <= e; u++) for (let w = 0; w <= e - u; w++) { p.copy(a).multiplyScalar(1 - (u + w) / e).addScaledVector(b, u / e).addScaledVector(c, w / e); if (!e) p.copy(a); const [t, g, r] = cil(q, p), k0 = celula(t, g); if (k0 >= 0 && r < mapa[k0]) mapa[k0] = r; } } }); }
    const P = pele.geometry.attributes, n = P.position.count, fator = new Float32Array(n).fill(1), dono = new Array(n); let cobertos = 0;
    for (let i = 0; i < n; i++) { let m = 0, o = 0; for (let q = 0; q < 4; q++) if (comp(P.skinWeight, i, q) > m) { m = comp(P.skinWeight, i, q); o = comp(P.skinIndex, i, q); }
      const nome = curto(ossos[o].name); if (!(nome in EIXO)) continue; const t0 = dono[i] = tronco(nome), mapa = mapas[t0]; if (!mapa) continue; p.fromArray(original, i * 3); const [t, g, r] = cil(quadros[t0], p), k0 = celula(t, g); if (k0 < 0 || mapa[k0] > 8) continue; cobertos++; fator[i] = Math.min(1, Math.max(.35, (mapa[k0] - .006) / Math.max(r, .001))); }
    const soma = new Float32Array(n), conta = new Float32Array(n); for (let v = 0; v < 6; v++) { soma.fill(0); conta.fill(0); for (let i = 0; i < vizinhos.length; i += 2) { const x = vizinhos[i], y = vizinhos[i + 1]; soma[x] += fator[y]; soma[y] += fator[x]; conta[x]++; conta[y]++; } for (let i = 0; i < n; i++) if (conta[i]) fator[i] = Math.min(fator[i], (fator[i] + soma[i] / conta[i]) / 2); } // a borda afina aos poucos
    const out = P.position.array; for (let i = 0; i < n; i++) { if (fator[i] > .999 || !dono[i]) { for (let q = 0; q < 3; q++) out[i * 3 + q] = original[i * 3 + q]; continue; } const q = quadros[dono[i]]; p.fromArray(original, i * 3); a.copy(p).sub(q.o); const t = a.dot(q.y); b.copy(q.o).addScaledVector(q.y, t); p.sub(b).multiplyScalar(fator[i]).add(b).toArray(out, i * 3); }
    P.position.needsUpdate = true; return cobertos;
  }
  return { scene: cena, animations, ajustar, C, k, pele, cabelo };
}
