// Demonstracao: a espada golpeia um poste de treino, ainda sem personagem.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { escalaPontos, EfeitosCombate, EFEITOS, ELEMENTOS, DURACAO, materialParticulas, pontos } from './efeitos.js';

const V = (x, y, z) => new T.Vector3(x, y, z), aviso = document.getElementById('aviso');
const r = new T.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2));
r.toneMapping = T.ACESFilmicToneMapping; document.body.prepend(r.domElement);
const cena = new T.Scene(); cena.fog = new T.Fog(new T.Color(.05, .024, .034), 5, 20);
cena.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; cena.environmentIntensity = .7;
const sol = new T.DirectionalLight(0xffffff, 1.5); sol.position.set(-1, 3, 2); cena.add(sol);
const cam = new T.PerspectiveCamera(38, 1, .05, 40), orb = new OrbitControls(cam, r.domElement);
orb.target.set(.75, 1, 0); orb.enableDamping = true; orb.minDistance = 1; orb.maxDistance = 9; orb.maxPolarAngle = 1.55;
const comp = new EffectComposer(r), bloom = new UnrealBloomPass(new T.Vector2(1, 1), .2, .15, .9);
comp.addPass(new RenderPass(cena, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
// Sobe a cena para o menu nao cobrir o alvo
const livrarMenu = () => cam.setViewOffset(innerWidth, innerHeight, 0, document.querySelector('footer').offsetHeight / 2, innerWidth, innerHeight);
function ajustar() { const w = innerWidth, h = innerHeight; r.setSize(w, h); comp.setSize(w, h);
  escalaPontos.value = r.getDrawingBufferSize(new T.Vector2()).y / (2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)));
  cam.aspect = w / h; livrarMenu();
  const dist = Math.min(9, Math.max(4.7, 3.8 / cam.aspect)); cam.position.set(.7 - dist * .2, .95 + dist * .22, dist * .95); }
addEventListener('resize', ajustar); ajustar();

// Cenario: arena de pedra ao anoitecer
let semente = 7; const sorte = () => (semente = semente * 16807 % 2147483647) / 2147483647;
const ceu = new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;void main(){float y=normalize(d).y;vec3 c=mix(vec3(.020,.014,.034),vec3(.003,.005,.016),smoothstep(-.02,.45,y));
    c+=vec3(.030,.010,.0)*exp(-abs(y)*9.);vec3 g=floor(d*150.);float s=fract(sin(dot(g,vec3(12.9,78.2,37.7)))*43758.5);
    c+=step(.9985,s)*smoothstep(.08,.3,y)*.6;gl_FragColor=vec4(c,1.);}` }));
function lajes() { // textura das pedras do piso, em aneis
  const L = 1024, c = document.createElement('canvas'); c.width = c.height = L; const x = c.getContext('2d');
  x.fillStyle = '#15171d'; x.fillRect(0, 0, L, L);
  for (let a = 0; a < 9; a++) { const n = 6 + a * 6, r0 = a * 57 + 3, r1 = a * 57 + 55;
    for (let k = 0; k < n; k++) { const g = 2.2 / Math.max(r1, 20), i = (k + a % 2 / 2) * 2 * Math.PI / n, f = i + 2 * Math.PI / n, v = 52 + sorte() * 26;
      x.fillStyle = `rgb(${v},${v + 3},${v + 11})`; x.beginPath(); x.arc(L / 2, L / 2, r1, i + g, f - g); x.arc(L / 2, L / 2, r0, f - g, i + g, true); x.fill(); } }
  for (let k = 0; k < 9000; k++) { x.fillStyle = `rgba(${sorte() < .5 ? '0,0,0' : '255,255,255'},.05)`; x.fillRect(sorte() * L, sorte() * L, 1 + sorte() * 4, 1 + sorte() * 4); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
const pedra = new T.MeshStandardMaterial({ color: 0x59606f, roughness: .95 });
const chao = new T.Mesh(new T.CircleGeometry(5, 96).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: lajes(), roughness: .85 }));
const terra = new T.Mesh(new T.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x14161f, roughness: 1, envMapIntensity: .3 }));
terra.position.y = -.03; cena.add(ceu, terra);
for (let k = 0; k < 12; k++) { const a = (k + .5) * Math.PI / 6, alt = 1 + sorte() * 2.2, col = new T.Group();
  const caixa = (l, h, y) => { const m = new T.Mesh(new T.BoxGeometry(l, h, l), pedra); m.position.y = y; col.add(m); };
  caixa(.7, .25, .125); caixa(.6, .12, .3); if (alt > 2) caixa(.66, .2, alt + .35);
  const f = new T.Mesh(new T.CylinderGeometry(.21, .25, alt, 10), pedra); f.position.y = .3 + alt / 2; col.add(f);
  col.position.set(Math.cos(a) * 5.3, 0, Math.sin(a) * 5.3); if (Math.sin(a) < .7) cena.add(col); }
for (const x of [-2.6, 3.6]) { const l = new T.PointLight(0xff7a30, 9, 7); l.position.set(x, 1.6, -3.2); cena.add(l); }

const alvo = new T.Group(), mad = new T.MeshStandardMaterial({ color: 0x6b4526, roughness: .85 });
const poste = new T.Mesh(new T.CylinderGeometry(.09, .11, 1.35, 12).translate(0, .675, 0), mad);
const braco = new T.Mesh(new T.CylinderGeometry(.045, .045, .8, 8).rotateX(Math.PI / 2).translate(0, 1.02, 0), mad);
alvo.add(poste, braco); alvo.position.set(1.35, 0, 0); cena.add(chao, alvo);

// Movimentos da espada: [tempo, mao x, y, z, giro, inclinacao, rotacao do fio]
const R = [0, .95, 0, 0, -.35, 0], Q = Math.PI / 2;
const MOVIMENTOS = {
  horizontal: { hit: .42, corte: [.30, .54], k: [[0, ...R], [.3, .1, 1, 0, 1.9, -1.5, Q], [.54, .5, .95, 0, -1.7, -1.5, Q], [.8, .5, .95, 0, -1.8, -1.5, Q], [1.2, ...R]] },
  vertical:   { hit: .47, corte: [.36, .56], k: [[0, ...R], [.36, .05, 1.4, 0, 0, .9, 0], [.56, .5, .95, 0, 0, -2, 0], [.85, .5, .95, 0, 0, -2, 0], [1.25, ...R]] },
  estocada:   { hit: .42, corte: [.32, .44], semRastro: true, k: [[0, ...R], [.32, -.4, 1, 0, 0, -Q, Q], [.44, .5, 1, 0, 0, -Q, Q], [.95, .5, 1, 0, 0, -Q, Q], [1.3, ...R]] },
  giro:       { hit: .55, corte: [.28, .78], k: [[0, ...R], [.28, .1, .95, 0, .9, -1.5, Q], [.78, .45, .95, 0, .9 - 2 * Math.PI, -1.5, Q], [1.25, 0, .95, 0, -2 * Math.PI, -.35, 0]] },
  invocar:    { hit: .72, corte: [.15, .40], k: [[0, ...R], [.15, 0, .85, 0, 0, -1.2, 0], [.4, 0, 1.2, 0, 0, .05, 0], [1.3, 0, 1.2, 0, 0, .05, 0], [1.7, ...R]] },
  cruzado:    { hit: .38, corte: [.28, .68], k: [[0, ...R], [.28, .1, 1.35, 0, .5, .8, 0], [.44, .45, 1, 0, -.4, -2.1, 0], [.52, .45, 1, 0, .4, -2.2, 0], [.68, .4, 1.1, 0, -.4, .4, 0], [.85, .4, 1.1, 0, -.4, .4, 0], [1.25, ...R]] },
  passo:      { hit: .42, corte: [.34, .86], k: [[0, ...R], [.34, 0, 1, 0, 0, -Q, Q], [.46, 2.1, 1, .45, 0, -Q, Q], [.50, 2.1, 1, .45, Math.PI, -Q, Q], [.62, .6, 1.05, -.5, Math.PI, -Q, Q], [.66, .6, 1.05, -.5, 0, -Q, Q], [.80, 2.05, 1, -.35, 0, -Q, Q], [1.15, 2.05, 1, -.35, 0, -.35, 0], [1.6, ...R]] },
};
// Movimento de cada efeito; o segundo valor adia o impacto (projeteis e invocacoes)
const USO = {
  geiser: ['horizontal'], mare: ['horizontal', .72], lancas: ['invocar'], redemoinho: ['giro'], bolha: ['estocada'],
  explosao: ['vertical'], cruz: ['cruzado'], meteoro: ['invocar', .95], muralha: ['vertical', .82], fenix: ['vertical'],
  trovao: ['estocada'], gaiola: ['giro'], plasma: ['estocada', .95], passo: ['passo'], tempestade: ['invocar', .8],
  buraco: ['giro'], fenda: ['vertical'], estrelas: ['invocar'], portais: ['invocar', .8], supernova: ['estocada', .75],
};
const GOLPES = Object.fromEntries(Object.entries(USO).map(([id, [m, hit]]) => [id, { ...MOVIMENTOS[m], hit: hit ?? MOVIMENTOS[m].hit }]));
const eY = V(0, 1, 0), eZ = V(0, 0, 1), rot = (e, a) => new T.Quaternion().setFromAxisAngle(e, a);
function pose(id, t) {
  const k = GOLPES[id].k; let i = 1; while (i < k.length - 1 && t > k[i][0]) i++;
  const a = k[i - 1], b = k[i], f = T.MathUtils.smoothstep(t, a[0], b[0]), v = a.map((x, j) => x + (b[j] - x) * f);
  return { p: V(v[1], v[2], v[3]), q: rot(eY, v[4]).multiply(rot(eZ, v[5])).multiply(rot(eY, v[6])) };
}
const trajetoria = id => t => { const { p, q } = pose(id, t); return [V(0, .2, 0), V(0, .98, 0)].map(v => v.applyQuaternion(q).add(p)); };

const mao = new T.Group(); cena.add(mao); const fx = new EfeitosCombate(cena), espadas = {}, auras = {};
let elemento = 'agua', atual = 'geiser', inicio = -1, fixo = null;
const TECLAS = 'qwert', botoes = [...document.querySelectorAll('#elementos button')], menu = document.getElementById('golpes');
const doElemento = el => Object.keys(EFEITOS).filter(id => EFEITOS[id].el === el);
const marcar = () => { for (const b of menu.children) b.setAttribute('aria-pressed', inicio >= 0 && b.dataset.id === atual); };
function equipar(el) { elemento = el; inicio = -1; fx.parar(); for (const e in espadas) espadas[e].visible = auras[e].visible = e === el;
  botoes.forEach(b => b.setAttribute('aria-pressed', b.dataset.id === el));
  menu.style.setProperty('--c', botoes.find(b => b.dataset.id === el).style.getPropertyValue('--c'));
  menu.replaceChildren(...doElemento(el).map((id, i) => { const b = document.createElement('button'); b.dataset.id = id; b.textContent = EFEITOS[id].nome;
    b.title = 'Tecla ' + TECLAS[i].toUpperCase(); b.onclick = () => atacar(id); return b; }));
  aviso.textContent = `Espada de ${ELEMENTOS[el].nome}: escolha um golpe`; livrarMenu(); }
function atacar(id) { if (EFEITOS[id].el !== elemento) equipar(EFEITOS[id].el); atual = id; const g = GOLPES[id];
  fx.iniciar(id, { ...g, trajetoria: trajetoria(id), impacto: V(1.35, .95, 0) }); inicio = performance.now(); marcar();
  aviso.textContent = EFEITOS[id].nome; }
let quadros = 0, marco = 0; const fps = document.getElementById('fps');
function desenhar(agora) {
  quadros++; if (agora - marco >= 500) { if (marco) fps.textContent = Math.round(quadros * 1000 / (agora - marco)) + ' quadros/s'; quadros = 0; marco = agora; }
  let t = fixo ?? (inicio < 0 ? DURACAO : (agora - inicio) / 1000); if (t >= DURACAO) { t = DURACAO; if (inicio >= 0) { inicio = -1; marcar(); } }
  const { p, q } = pose(atual, t); mao.position.copy(p); mao.quaternion.copy(q); if (fx.golpe) fx.atualizar(t);
  const d = t - GOLPES[atual].hit; alvo.rotation.z = d > 0 && d < 1.3 ? -.13 * Math.exp(-d * 4) * Math.sin(d * 22) : 0;
  braco.scale.z = 1 - .7 * (fx.golpe ? fx.succao(t) : 0); // engolido pelo buraco negro
  for (const e in auras) auras[e].material.uniforms.t.value = 10 + agora / 1000;
  orb.update(); comp.render();
}
Promise.all(Object.keys(ELEMENTOS).map(async id => {
  const b = Uint8Array.from(atob(GLBS[id]), c => c.charCodeAt(0)), g = await new GLTFLoader().parseAsync(b.buffer, '');
  const e = ELEMENTOS[id], m = materialParticulas(e, { laco: 1, grav: e.grav * .12 });
  const l = Array.from({ length: 45 }, () => [V(Math.random() * .08 - .04, .2 + Math.random() * .75, Math.random() * .03 - .015),
    V(0, 0, 0).randomDirection().multiplyScalar(.09), Math.random() * 2, .5 + Math.random() * .8, .008 + Math.random() * .014]);
  mao.add(espadas[id] = g.scene, auras[id] = pontos(l, m));
})).then(async () => {
  r.setRenderTarget(comp.renderTarget1); await r.compileAsync(cena, cam); r.setRenderTarget(null); // evita travar no primeiro golpe
  equipar('agua'); botoes.forEach(b => { b.disabled = false; b.onclick = () => equipar(b.dataset.id); });
  addEventListener('keydown', e => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const el = Object.keys(ELEMENTOS)[e.key - 1]; if (el) return equipar(el);
    const i = TECLAS.indexOf(e.key.toLowerCase()); if (i >= 0) atacar(doElemento(elemento)[i]); });
  r.setAnimationLoop(desenhar);
  window.__demo = { EFEITOS, GOLPES, cam, orb, ajustar: () => { orb.target.set(.75, 1, 0); ajustar(); }, atacar, r, fx, congelar(t) { fixo = t; r.setAnimationLoop(null); }, desenhar, ativo: () => inicio >= 0 };
}).catch(e => { aviso.textContent = 'Erro ao carregar a espada: ' + e.message; });
