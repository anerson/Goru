// O personagem visto de fora: corpo animado, armadura, espada na mão e câmera de ombro.
// Armaduras e quem as veste vêm de armaduras/; os movimentos do corpo, de passo.js. A espada segue a mão.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vestir } from 'armaduras/vestir.js';
import { criarCorpo, valida } from 'personagem/corpo.js';
import { criarMovimento } from './passo.js';
import { C } from './planta.js';

export const ELEMENTOS = { fogo: 'Fogo', agua: 'Água', raio: 'Raio', espaco: 'Espaço' };
export const ARMADURAS = {
  fogo: ['Brasa Errante', 'Lâmina Solar', 'Forja Eterna', 'Sacerdote das Cinzas', 'Rei Vulcão'],
  agua: ['Maré Rasa', 'Corrente Viva', 'Muralha Abissal', 'Oráculo das Chuvas', 'Soberano do Abismo'],
  raio: ['Faísca Veloz', 'Duelista do Trovão', 'Bastião da Tempestade', 'Arauto do Relâmpago', 'Imperador do Raio'],
  espaco: ['Andarilho Estelar', 'Cometa Rubro', 'Guardião do Horizonte', 'Astrônomo do Vazio', 'Senhor da Singularidade'],
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const volta = a => Math.atan2(Math.sin(a), Math.cos(a)), limita = (x, a, b) => Math.min(b, Math.max(a, x));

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
  const mov = criarMovimento(corpo, osso); let curva = 0, arranque = 0;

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
  let rumo = j.yaw, ax = j.x, az = j.z, vel = 0, alto = j.y, vy = 0, lamina = null, tenso = 0;
  // começo de um golpe: escolhe o gesto e devolve o caminho da lâmina no mundo, usado pelo rastro
  function golpear(tipo, impacto, corte, comum) { mov.golpear(tipo, impacto, comum); tenso = 5; const c = mov.caminho(Math.max(0, corte[0] - .05), corte[1] + .05); return lamina = x => c(x).map(p => corpo.localToWorld(V(...p))); }
  function quadro(dt, mao, golpe) { // golpe: { t, forca } ou null
    const dx = j.x - ax, dz = j.z - az, passo = Math.hypot(dx, dz); ax = j.x; az = j.z; const vel0 = vel; if (dt > 0) { vel += ((passo > 1 ? 0 : passo / dt) - vel) * Math.min(1, dt * 14); vy = (j.y - alto) / dt; } alto = j.y; tenso -= dt;
    const rumo0 = rumo, quer = golpe ? j.yaw : passo > .004 && passo < 1 ? Math.atan2(-dx, -dz) : rumo, falta = volta(quer - rumo); rumo += falta * Math.min(1, dt * (golpe ? 18 : 9)); if (passo > 1) rumo = j.yaw;
    const e = mov.quadro(dt, { vel, ar: j.ar, vy: j.ar ? j.vy ?? vy : 0, tenso: tenso > 0, golpe: golpe ? golpe.t : null, forca: golpe?.forca || 0, vira: falta });
    grupo.position.set(j.x, j.y, j.z); grupo.rotation.y = rumo + Math.PI;
    if (dt > 0) { const k = Math.min(1, dt * 7); curva += (limita(volta(rumo - rumo0) / dt * vel * .014, -.16, .16) - curva) * k; arranque += (limita((vel - vel0) / dt * .014, -.11, .13) - arranque) * k; } corpo.rotation.z = golpe ? 0 : -curva; corpo.rotation.x = golpe ? 0 : arranque; // deita na curva, inclina ao arrancar e ao frear
    if (mao.parent !== corpo) corpo.add(mao); mao.position.set(...e.p); mao.quaternion.set(...e.q); grupo.updateMatrixWorld(true);
    eq?.atualizar(Math.min(dt, .1)); mao.updateMatrixWorld(true);
  }
  const reagir = (que, forca) => mov[que](forca), alertar = () => { tenso = 3; };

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
  return { mov, golpear, reagir, alertar, mostrarElmo, sair, feito, grupo, corpo, osso, quadro, camera, vitrine, trocar, livre, get lamina() { return lamina; }, get usando() { return usando; }, get eq() { return eq; }, get rumo() { return rumo; }, get dist() { return dist; } };
}
