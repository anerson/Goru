// O personagem visto de fora: corpo animado, armadura, espada na mão e câmera de ombro.
// Armaduras e quem as veste vêm de armaduras/; os movimentos da lâmina, de combate.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vestir } from 'armaduras/vestir.js';
import { criarCorpo, valida } from 'personagem/corpo.js';
import { refazerPasso, criarPassada } from './passo.js';
import { C } from './planta.js';

export const ELEMENTOS = { fogo: 'Fogo', agua: 'Água', raio: 'Raio', espaco: 'Espaço' };
export const ARMADURAS = {
  fogo: ['Brasa Errante', 'Lâmina Solar', 'Forja Eterna', 'Sacerdote das Cinzas', 'Rei Vulcão'],
  agua: ['Maré Rasa', 'Corrente Viva', 'Muralha Abissal', 'Oráculo das Chuvas', 'Soberano do Abismo'],
  raio: ['Faísca Veloz', 'Duelista do Trovão', 'Bastião da Tempestade', 'Arauto do Relâmpago', 'Imperador do Raio'],
  espaco: ['Andarilho Estelar', 'Cometa Rubro', 'Guardião do Horizonte', 'Astrônomo do Vazio', 'Senhor da Singularidade'],
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), eY = V(0, 1, 0), eZ = V(0, 0, 1);
const PUNHO = .08, PULO = .476, volta = a => Math.atan2(Math.sin(a), Math.cos(a)), limita = (x, a, b) => Math.min(b, Math.max(a, x));

// junta as malhas rígidas de cada peça que usam o mesmo material: menos chamadas de desenho
function juntar(raiz) {
  raiz.updateMatrixWorld(true); let dono = raiz; raiz.traverse(o => { if (o.children.some(f => f.userData.bone)) dono = o; });
  for (const peca of dono.children) {
    if (/^FX/.test(peca.name)) continue; const grupos = new Map(), inv = peca.matrixWorld.clone().invert();
    peca.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || o.children.length) return; for (let p = o; p !== peca; p = p.parent) if (/^FX/.test(p.name) || p.isBone || p.userData.mola) return; const k = o.material.uuid; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(o); });
    for (const l of grupos.values()) { if (l.length < 2) continue;
      const gs = l.map(o => o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))), g = mergeGeometries(gs); if (!g) continue;
      const m = new THREE.Mesh(g, l[0].material); m.name = peca.name + '_junta'; l.forEach(o => o.removeFromParent()); peca.add(m); }
  }
}

export async function criarHeroi({ cena, cam, mundo, rend, j, receita, elmo = true }) {
  const env = new THREE.PMREMGenerator(rend).fromScene(new RoomEnvironment(), .04).texture, carregador = new GLTFLoader(), url = n => import.meta.resolve(`armaduras/glb/leve/${n}.glb`);
  const pintar = o => o.traverse(x => { if (x.isMesh) { x.frustumCulled = false; for (const m of [x.material].flat()) { m.envMap = env; m.envMapIntensity = .75; } } });
  let g = await carregador.loadAsync(url('heroi')), feito = null;
  if (valida(receita)) try { g = feito = await criarCorpo(receita, { THREE, heroi: g, carregar: u => carregador.loadAsync(u) }); } catch (e) { console.warn('Personagem criado não carregou, fica o provisório:', e?.message || e); }
  const corpo = g.scene, grupo = new THREE.Group(); pintar(corpo); corpo.animations = g.animations; grupo.add(corpo); grupo.visible = false; cena.add(grupo);
  { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.position.y = .06; grupo.add(s); }
  const osso = {}; corpo.traverse(o => { if (o.isBone) osso[o.name.replace(/^mixamorig/, '')] = o; });
  // ombro e alcance do braço deste corpo; os golpes foram desenhados para um ombro a 1,44 m
  const juntas = ['RightArm', 'RightForeArm', 'RightHand'].map(n => { corpo.updateMatrixWorld(true); return corpo.worldToLocal(osso[n].getWorldPosition(V())); }), OMBRO = V(juntas[0].z, juntas[0].y, Math.abs(juntas[0].x)), ESC = OMBRO.y / 1.445, BRACO = juntas[0].distanceTo(juntas[1]) + juntas[1].distanceTo(juntas[2]) + PUNHO - .012;
  const passos = refazerPasso(THREE, corpo, g.animations, osso), mixer = new THREE.AnimationMixer(corpo), acao = Object.fromEntries(passos.clipes.map(a => [a.name, mixer.clipAction(a).play()])), peso = { Parado: 1, Andar: 0, Correr: 0, Pular: 0 };
  acao.Atacar.stop(); acao.Pular.timeScale = 0; acao.Pular.time = PULO; const passada = criarPassada(acao, passos.metros); let curva = 0, arranque = 0;

  /* armadura */
  const cache = {}; let eq = null, usando = null, pedido = 0;
  async function trocar(id) {
    const n = ++pedido; cache[id] ||= carregador.loadAsync(url(id)).then(a => { juntar(a.scene); pintar(a.scene); return a; });
    let a; try { a = await cache[id]; } catch (e) { delete cache[id]; throw e; }
    await rend.compileAsync?.(a.scene, cam, cena).catch(() => {}); if (n !== pedido) return false; // já escolheram outra
    eq?.tirar(); eq = vestir(corpo, a.scene, a.animations); usando = id; mostrarElmo(elmo); return true;
  }

  function mostrarElmo(v) { elmo = v; if (!eq) return; for (const s of eq.suportes) if (s.parent === osso.Head) s.visible = v; feito?.ajustar(eq, v); }

  /* corpo: anda, corre, pula e gira para onde vai; em golpe, olha para a mira */
  const guardado = new Map(), quadroCorpo = new THREE.Group(); grupo.add(quadroCorpo); // quadroCorpo: +X é a frente, +Z a direita
  quadroCorpo.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
  let rumo = j.yaw, ax = j.x, az = j.z, vel = 0, forca = 0; const alvoMao = V(), quatMao = Q();
  // empunhadura no quadro do corpo, dentro do alcance do braço
  function empunhar(v, mov) {
    const giro = mov === 'giro' ? limita(v[4] - .9, -Math.PI * 2, 0) : 0, p = V(v[1], v[2], v[3] + .2).multiplyScalar(ESC).sub(OMBRO).clampLength(.2, BRACO).add(OMBRO).applyAxisAngle(eY, giro);
    return { p, giro, q: Q().setFromAxisAngle(eY, v[4]).multiply(Q().setFromAxisAngle(eZ, v[5])).multiply(Q().setFromAxisAngle(eY, v[6])) };
  }
  function lamina(v, mov) { const { p, q } = empunhar(v, mov); return [V(0, .2, 0), V(0, .98, 0)].map(a => a.applyQuaternion(q).add(p).applyMatrix4(quadroCorpo.matrixWorld)); }
  const pa = V(), pb = V(), pc = V(), qa = Q(), qb = Q(), d1 = V(), d2 = V(), polo = V();
  const girar = (b, de, para) => { b.getWorldQuaternion(qa).premultiply(qb.setFromUnitVectors(de.normalize(), para.normalize())); b.quaternion.copy(b.parent.getWorldQuaternion(qb).invert().multiply(qa)); b.updateMatrixWorld(true); };
  function braco(alvo) { // cotovelo aponta para baixo e para fora
    const A = osso.RightArm, F = osso.RightForeArm, H = osso.RightHand; A.getWorldPosition(pa); F.getWorldPosition(pb); H.getWorldPosition(pc);
    const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc), d = d1.copy(alvo).sub(pa), D = limita(d.length(), .12, l1 + l2 - .004); d.normalize();
    const c = (l1 * l1 + D * D - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)); polo.set(-.35, -1, .5).transformDirection(quadroCorpo.matrixWorld).addScaledVector(d, -polo.dot(d)).normalize();
    const cot = pa.clone().addScaledVector(d, c).addScaledVector(polo, h), fim = pa.clone().addScaledVector(d, D);
    girar(A, d2.copy(pb).sub(pa), cot.clone().sub(pa)); F.getWorldPosition(pb); H.getWorldPosition(pc); girar(F, d2.copy(pc).sub(pb), fim.sub(pb));
  }
  function quadro(dt, mao, golpe) { // golpe: { v, mov, forca } ou null
    for (const [b, q] of guardado) b.quaternion.copy(q); guardado.clear();
    const dx = j.x - ax, dz = j.z - az, passo = Math.hypot(dx, dz); ax = j.x; az = j.z; const vel0 = vel; if (dt > 0) vel += ((passo > 1 ? 0 : passo / dt) - vel) * Math.min(1, dt * 12);
    const rumo0 = rumo, quer = golpe ? j.yaw : passo > .004 && passo < 1 ? Math.atan2(-dx, -dz) : rumo; rumo += volta(quer - rumo) * Math.min(1, dt * (golpe ? 18 : 11)); if (passo > 1) rumo = j.yaw;
    const solo = passada.quadro(vel, dt); let soma = 0; peso.Pular += ((j.ar ? 1 : 0) - peso.Pular) * Math.min(1, dt * 11); for (const k in solo) peso[k] = solo[k] * (1 - peso.Pular); for (const k in peso) { soma += peso[k]; acao[k].setEffectiveWeight(peso[k]); }
    mixer.update(dt);
    const e = golpe ? empunhar(golpe.v, golpe.mov) : null; forca = golpe ? golpe.forca : 0;
    grupo.position.set(j.x, j.y, j.z); grupo.rotation.y = rumo + Math.PI; corpo.rotation.y = e ? e.giro * forca : 0; corpo.position.y = -.34 * peso.Pular / soma;
    if (dt > 0) { const k = Math.min(1, dt * 7); curva += (limita(volta(rumo - rumo0) / dt * vel * .012, -.13, .13) - curva) * k; arranque += (limita((vel - vel0) / dt * .012, -.09, .1) - arranque) * k; } corpo.rotation.z = golpe ? 0 : -curva; corpo.rotation.x = golpe ? 0 : arranque; // deita na curva, inclina ao arrancar e ao frear
    const guarda = b => { guardado.set(b, b.quaternion.clone()); };
    ['Spine1', 'RightArm', 'RightForeArm'].forEach(n => guarda(osso[n]));
    if (e && golpe.mov !== 'giro') osso.Spine1.quaternion.multiply(qa.setFromEuler(new THREE.Euler(limita(-golpe.v[5] * .12, -.15, .25) * forca, limita(golpe.v[4] * .22, -.4, .4) * forca, 0)));
    grupo.updateMatrixWorld(true);
    // parado ou andando, a espada segue a mão; no golpe, a mão segue a espada
    osso.RightHand.getWorldPosition(pc); osso.RightForeArm.getWorldPosition(pb); alvoMao.copy(pc).addScaledVector(d1.copy(pc).sub(pb).normalize(), PUNHO); quadroCorpo.worldToLocal(alvoMao); quatMao.setFromAxisAngle(eZ, -1.9);
    if (e) { alvoMao.lerp(e.p, forca); quatMao.slerp(e.q, forca); }
    if (forca > .001) { const w = quadroCorpo.localToWorld(alvoMao.clone()); osso.RightArm.getWorldPosition(pa); braco(w.clone().addScaledVector(d1.copy(w).sub(pa).normalize(), -PUNHO)); }
    if (mao.parent !== quadroCorpo) quadroCorpo.add(mao); mao.position.copy(alvoMao); mao.quaternion.copy(quatMao);
    eq?.atualizar(Math.min(dt, .1)); mao.updateMatrixWorld(true);
  }

  /* câmera de ombro: encurta quando parede, coluna, móvel ou mob fica no caminho */
  const livre = p => {
    if (p.y < j.y + .15 || p.y > 3.7 + j.y) return false; const f = .28;
    for (const [a, b] of [[f, f], [-f, f], [f, -f], [-f, -f]]) if (!mundo.solo.has(Math.floor((p.x + a) / C) + ',' + Math.floor((p.z + b) / C))) return false;
    for (const b of mundo.caixas) if (b.y1 > b.y0 && p.y > b.y0 - .1 && p.y < b.y1 + .1 && p.x > b.x0 - .15 && p.x < b.x1 + .15 && p.z > b.z0 - .15 && p.z < b.z1 + .15) return false;
    for (const c of mundo.circulos) if (p.y < (c.y1 ?? 99) + .1 && Math.hypot(p.x - c.x, p.z - c.z) < c.r + .15) return false;
    return true;
  };
  const andar = (p, d, ate) => { const q = V(); let s = 0; while (s < ate) { const n = Math.min(ate, s + .1); if (!livre(q.copy(p).addScaledVector(d, n))) break; s = n; } return s; };
  let dist = 3.2, lado = .45; const pivo = V(), dir = V();
  function camera(dt, olhoY) {
    pivo.set(j.x, olhoY + 1.62, j.z); const k = Math.min(1, dt * 5), l = andar(pivo, dir.set(Math.cos(j.yaw), 0, -Math.sin(j.yaw)), .45); lado = l < lado ? l : lado + (l - lado) * k; pivo.addScaledVector(dir, lado);
    dir.set(Math.sin(j.yaw) * Math.cos(j.pitch), -Math.sin(j.pitch), Math.cos(j.yaw) * Math.cos(j.pitch)); const s = andar(pivo, dir, 3.2); dist = s < dist ? s : dist + (s - dist) * k;
    cam.position.copy(pivo).addScaledVector(dir, dist); cam.rotation.set(j.pitch, j.yaw, 0); corpo.visible = dist > .55;
  }
  function vitrine(t) { // no menu, a câmera mostra o personagem de frente
    const deitado = cam.aspect >= 1, r = deitado ? 2.7 : 3.1, meia = r * Math.tan(cam.fov * Math.PI / 360);
    const l = deitado ? meia * cam.aspect * .54 : 0, y = deitado ? .95 : .92 - meia * .56; // ao lado do texto, ou acima dele no celular em pé
    const por = a => { const s = Math.sin(a), c = Math.cos(a); cam.position.set(j.x + s * r - c * l, j.y + 1.25, j.z + c * r + s * l); cam.lookAt(j.x - c * l, j.y + y, j.z + s * l); };
    const lados = [0, .8, -.8, 1.6, -1.6, 2.4, -2.4, Math.PI].map(d => rumo + Math.PI + d), a = lados.find(q => { por(q); return livre(cam.position); }) ?? lados[0]; // encostado na parede, procura outro lado
    por(a + Math.sin(t * .35) * .25); corpo.visible = true;
  }
  function sair() { eq?.tirar(); grupo.removeFromParent(); env.dispose(); }
  return { passos, passada, mostrarElmo, sair, feito, grupo, corpo, osso, quadro, camera, vitrine, trocar, lamina, livre, get usando() { return usando; }, get eq() { return eq; }, get rumo() { return rumo; }, get dist() { return dist; } };
}
