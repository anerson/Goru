// Demonstracao: a espada golpeia um poste de treino, ainda sem personagem.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { escalaPontos, EfeitosCombate, ELEMENTOS, DURACAO, materialParticulas, pontos } from './efeitos.js';

const V = (x, y, z) => new T.Vector3(x, y, z), aviso = document.getElementById('aviso');
const r = new T.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2));
r.toneMapping = T.ACESFilmicToneMapping; document.body.prepend(r.domElement);
const cena = new T.Scene(); cena.background = new T.Color(0x0d1017);
cena.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; cena.environmentIntensity = .7;
const sol = new T.DirectionalLight(0xffffff, 1.5); sol.position.set(-1, 3, 2); cena.add(sol);
const cam = new T.PerspectiveCamera(38, 1, .05, 40), orb = new OrbitControls(cam, r.domElement);
orb.target.set(.7, .95, 0); orb.enableDamping = true; orb.minDistance = 1; orb.maxDistance = 9; orb.maxPolarAngle = 1.55;
const comp = new EffectComposer(r), bloom = new UnrealBloomPass(new T.Vector2(1, 1), .2, .15, .9);
comp.addPass(new RenderPass(cena, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
function ajustar() { const w = innerWidth, h = innerHeight; r.setSize(w, h); comp.setSize(w, h);
  escalaPontos.value = r.getDrawingBufferSize(new T.Vector2()).y / (2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)));
  cam.aspect = w / h; cam.updateProjectionMatrix();
  const dist = Math.max(4, 3.6 / cam.aspect); cam.position.set(.7 - dist * .2, .95 + dist * .22, dist * .95); }
addEventListener('resize', ajustar); ajustar();

const chao = new T.Mesh(new T.CircleGeometry(4, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x1b202b, roughness: .9 }));
const alvo = new T.Group(), mad = new T.MeshStandardMaterial({ color: 0x6b4526, roughness: .85 });
const poste = new T.Mesh(new T.CylinderGeometry(.09, .11, 1.35, 12).translate(0, .675, 0), mad);
const braco = new T.Mesh(new T.CylinderGeometry(.045, .045, .8, 8).rotateX(Math.PI / 2).translate(0, 1.02, 0), mad);
alvo.add(poste, braco); alvo.position.set(1.35, 0, 0); cena.add(chao, alvo);

// Golpes: [tempo, mao x, y, z, giro, inclinacao, rotacao do fio]
const R = [0, .95, 0, 0, -.35, 0], Q = Math.PI / 2;
const GOLPES = {
  agua:   { hit: .42, corte: [.30, .54], k: [[0, ...R], [.3, .1, 1, 0, 1.9, -1.5, Q], [.54, .5, .95, 0, -1.7, -1.5, Q], [.8, .5, .95, 0, -1.8, -1.5, Q], [1.2, ...R]] },
  fogo:   { hit: .47, corte: [.36, .56], k: [[0, ...R], [.36, .05, 1.4, 0, 0, .9, 0], [.56, .5, .95, 0, 0, -2, 0], [.85, .5, .95, 0, 0, -2, 0], [1.25, ...R]] },
  raio:   { hit: .42, corte: [.32, .44], k: [[0, ...R], [.32, -.4, 1, 0, 0, -Q, Q], [.44, .5, 1, 0, 0, -Q, Q], [.95, .5, 1, 0, 0, -Q, Q], [1.3, ...R]] },
  espaco: { hit: .55, corte: [.28, .78], k: [[0, ...R], [.28, .1, .95, 0, .9, -1.5, Q], [.78, .45, .95, 0, .9 - 2 * Math.PI, -1.5, Q], [1.25, 0, .95, 0, -2 * Math.PI, -.35, 0]] },
};
const eY = V(0, 1, 0), eZ = V(0, 0, 1), rot = (e, a) => new T.Quaternion().setFromAxisAngle(e, a);
function pose(id, t) {
  const k = GOLPES[id].k; let i = 1; while (i < k.length - 1 && t > k[i][0]) i++;
  const a = k[i - 1], b = k[i], f = T.MathUtils.smoothstep(t, a[0], b[0]), v = a.map((x, j) => x + (b[j] - x) * f);
  return { p: V(v[1], v[2], v[3]), q: rot(eY, v[4]).multiply(rot(eZ, v[5])).multiply(rot(eY, v[6])) };
}
const trajetoria = id => t => { const { p, q } = pose(id, t); return [V(0, .2, 0), V(0, .98, 0)].map(v => v.applyQuaternion(q).add(p)); };

const mao = new T.Group(); cena.add(mao); const fx = new EfeitosCombate(cena), espadas = {}, auras = {};
let atual = 'agua', inicio = -1, fixo = null;
const botoes = [...document.querySelectorAll('button')];
function equipar(id) { atual = id; for (const e in espadas) espadas[e].visible = auras[e].visible = e === id;
  botoes.forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); }
function atacar(id) { equipar(id); const g = GOLPES[id];
  fx.iniciar(id, { trajetoria: trajetoria(id), corte: g.corte, hit: g.hit, impacto: V(1.35, .95, 0) }); inicio = performance.now(); }
function desenhar(agora) {
  let t = fixo ?? (inicio < 0 ? DURACAO : (agora - inicio) / 1000); if (t >= DURACAO) { t = DURACAO; inicio = -1; }
  const { p, q } = pose(atual, t); mao.position.copy(p); mao.quaternion.copy(q); if (fx.golpe) fx.atualizar(t);
  const d = t - GOLPES[atual].hit; alvo.rotation.z = d > 0 && d < 1.3 ? -.13 * Math.exp(-d * 4) * Math.sin(d * 22) : 0;
  for (const e in auras) auras[e].material.uniforms.t.value = 10 + agora / 1000;
  orb.update(); comp.render();
}
Promise.all(Object.keys(ELEMENTOS).map(async id => {
  const b = Uint8Array.from(atob(GLBS[id]), c => c.charCodeAt(0)), g = await new GLTFLoader().parseAsync(b.buffer, '');
  const e = ELEMENTOS[id], m = materialParticulas(), u = m.uniforms;
  u.c1.value.set(e.c1); u.c2.value.set(e.c2); u.laco.value = 1; u.grav.value = e.grav * .12;
  const l = Array.from({ length: 45 }, () => [V(Math.random() * .08 - .04, .2 + Math.random() * .75, Math.random() * .03 - .015),
    V(0, 0, 0).randomDirection().multiplyScalar(.09), Math.random() * 2, .5 + Math.random() * .8, .008 + Math.random() * .014]);
  mao.add(espadas[id] = g.scene, auras[id] = pontos(l, m));
})).then(() => {
  equipar('agua'); botoes.forEach(b => { b.disabled = false; b.onclick = () => atacar(b.dataset.id); });
  addEventListener('keydown', e => { const id = Object.keys(ELEMENTOS)[e.key - 1]; if (id && !e.repeat) atacar(id); });
  r.setAnimationLoop(desenhar);
  window.__demo = { atacar, r, fx, congelar(t) { fixo = t; r.setAnimationLoop(null); }, desenhar, ativo: () => inicio >= 0 };
}).catch(e => { aviso.textContent = 'Erro ao carregar a espada: ' + e.message; });
