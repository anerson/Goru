// Mobs da masmorra: carrega os modelos por sala, persegue o jogador, avisa o golpe no chão e percorre os 5 ataques.
// Quem fica onde está em planta.js (MOBS). Ataques e movimentos vêm de mobs/src.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { A } from 'mobs/src/attacks.js';
import { MARCHA, golpe, ceder, vivo, marcha, pisar, molas, espalhar } from 'mobs/src/moves.js';
import { criarGente } from './gente.js';
import { C, MOBS } from './planta.js';

const ORDEM = ['thaldric', 'zugveil', 'elyndra', 'stoneguard', 'draevyra', 'bear', 'wolf']; // mesma ordem de attacks.js
// comprimento e largura do corpo, em alturas do próprio mob
const CORPO = { thaldric: [.62, .52], zugveil: [.58, .82], elyndra: [.34, .62], stoneguard: [.7, .7], draevyra: [.68, .76], bear: [1.76, .66], wolf: [1.78, .52] };
const TRONCO = .4; // parte do corpo que barra o jogador; com mais que isso os lobos fecham a saída da sala 1
// vida, dano por golpe e passo (m/s); os lobos menores que 4 m usam a ficha 'lobinho'
const FICHA = { lobinho: [90, 6, 3.9], wolf: [200, 10, 3.6], bear: [260, 12, 3], stoneguard: [420, 16, 2], elyndra: [240, 10, 2.8], zugveil: [320, 12, 2.5], thaldric: [650, 18, 2.5], draevyra: [1600, 22, 2.9] };
const NOMES = { wolf: 'Lobo negro', bear: 'Urso', stoneguard: 'Stonebound Sentinel', elyndra: 'Elyndra', zugveil: 'Zugveil', thaldric: 'Thaldric', draevyra: 'Draevyra' };
// segundos de marca no chão, com o mob armando o golpe: os maiores demoram mais
const AVISO = { lobinho: .6, wolf: .65, bear: .8, stoneguard: .95, elyndra: .75, zugveil: .75, thaldric: .9 };
/* fases da chefe: começa em `de` da vida; golpes = ordem dos ataques de attacks.js; seguidos = golpes sem pausa, depois dos quais
   ela fica aberta por `pausa` segundos; poças = [segundos entre levas, quantas] de sangue sob o jogador */
export const FASES = [
  { nome: 'O Pacto', de: 1, golpes: [0, 3, 1], aviso: 1, vel: .9, seguidos: 1, pausa: 1.5, dano: 1 },
  { nome: 'Sangue Derramado', de: .66, golpes: [2, 0, 1, 3], aviso: .85, vel: 1.2, seguidos: 2, pausa: 2, dano: 1.05, pocas: [6.5, 2] },
  { nome: 'Execução', de: .33, golpes: [4, 0, 2, 4, 3, 1], aviso: .72, vel: 1.4, seguidos: 3, pausa: 2.4, dano: 1.1, pocas: [4.5, 3] },
];
const TRANSE = 2.6, ONDA = 1.25, POCA = 1.15, RAIO_POCA = 1.7;
const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), volta = a => Math.atan2(Math.sin(a), Math.cos(a)), tmp = new THREE.Vector3();

// pontos do corpo no chão, para colisão: [x, z, raio]
export function corpo(m, yaw = m.yaw) {
  const [l, w] = CORPO[m.tipo], r = w * m.h * .42, d = Math.max(0, l * m.h / 2 - r), n = Math.ceil(d / r);
  return Array.from({ length: 2 * n + 1 }, (_, i) => { const s = n ? (i / n - 1) * d : 0; return [m.x + Math.cos(yaw) * s, m.z - Math.sin(yaw) * s, r]; });
}
// quanto o corpo entra em parede, coluna, móvel ou outro mob (0 = cabe)
export function invasao(mundo, m, todos, yaw = m.yaw) {
  const a = m.area; let v = 0;
  for (const [x, z, r] of corpo(m, yaw)) {
    v = Math.max(v, a.x0 + r - x, x + r - a.x1, a.z0 + r - z, z + r - a.z1);
    for (const c of mundo.circulos) if (!c.mob) v = Math.max(v, r + c.r - Math.hypot(x - c.x, z - c.z));
    for (const b of mundo.caixas) if (b.y0 < 2 && b.y1 > .4) v = Math.max(v, r - Math.hypot(x - limita(x, b.x0, b.x1), z - limita(z, b.z0, b.z1)));
    for (const o of todos) if (o !== m && !o.morto && o.area === a) for (const [p, q, s] of corpo(o)) v = Math.max(v, r + s - Math.hypot(x - p, z - q));
  }
  return v;
}

// em primeira pessoa a câmera fica dentro do efeito: perto do olho ele some, e o brilho geral baixa para não cegar
const PERTO = 'float dv = 1. / gl_FragCoord.w; float ap = smoothstep(.25, perto, dv) * .6;';
function suavizar(o, h) {
  for (const m of [o.material].flat()) if (m?.isShaderMaterial && !m.userData.suave) {
    m.userData.suave = true; m.uniforms.perto = { value: .5 + .75 * h }; const f = m.fragmentShader, i = f.lastIndexOf('}');
    m.fragmentShader = 'uniform float perto;\n' + f.slice(0, i) + `\n{ ${PERTO} gl_FragColor.a *= ap; ${m.premultipliedAlpha ? 'gl_FragColor.rgb *= ap;' : ''} }\n` + f.slice(i);
  }
}

// cada sala bate mais forte, na conta da armadura que a sala anterior entrega
const REFORCO = { 1: 1, 2: 1.15, 3: 1.6, 4: 1.6, 5: 1.9 };

export function criarMobs({ cena, mundo, rend, toque, altura, ferirJogador, aoMorrer, aoFase }) {
  const env = new THREE.PMREMGenerator(rend).fromScene(new RoomEnvironment(), .04).texture, LIMITE = toque ? 1 : 2;
  const carregador = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'imagem-simples' }; }); // sem fetch de blob
  const sombra = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }); })();
  const aro = new THREE.RingGeometry(.93, 1, 48).rotateX(-Math.PI / 2), disco = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const lista = [], modelos = {}, falhas = []; let relogio = 0;

  for (const a of mundo.areas) for (const [tipo, h, x, z, yaw] of MOBS[a.id] || []) {
    const raiz = new THREE.Group(), i = ORDEM.indexOf(tipo), m = { tipo, i, h, x, z, yaw, area: a, raiz, corpo: null, ataques: [], n: lista.length % 5, t: 0, espera: 1.2 + lista.length * .37 % 1.6, atual: null, fase: lista.length * 1.7, circ: [] };
    raiz.position.set(x, 0, z); raiz.rotation.y = yaw; raiz.scale.setScalar(h); raiz.name = tipo; a.grupo.add(raiz);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(CORPO[tipo][0] * 1.25, CORPO[tipo][1] * 1.4).rotateX(-Math.PI / 2), sombra); s.position.y = .06 / h; raiz.add(s);
    m.circ = corpo(m).map(([x, z, r]) => ({ x, z, r: r * TRONCO, y1: 99, mob: true })); mundo.circulos.push(...m.circ);
    const ficha = tipo === 'wolf' && h < 4 ? 'lobinho' : tipo, [vida, dano, vel] = FICHA[ficha]; Object.assign(m, { nome: NOMES[tipo], vida, vidaMax: vida, dano: dano * (REFORCO[m.area?.sala] || 1), vel, casa: [x, z, yaw], morto: false, tMorte: 0, aviso: 0, anda: 0, passada: 0, atordoado: 0, clarao: 0, tAviso: AVISO[ficha] || 1, fases: tipo === 'draevyra' ? FASES : null, etapa: 0, transe: 0, seguidos: 0, tPocas: 3, vg: 0, olha: [0, 0], est: {} });
    m.marca = new THREE.Group(); const cor = { color: 0xff3a1e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    m.marca.add(new THREE.Mesh(aro, new THREE.MeshBasicMaterial({ ...cor, opacity: .9 })), new THREE.Mesh(disco, new THREE.MeshBasicMaterial({ ...cor, opacity: .22 }))); m.marca.visible = false; m.marca.position.y = .07; a.grupo.add(m.marca);
    lista.push(m);
  }

  /* poças de sangue da chefe: marca no chão, depois uma coluna que fere quem ficou */
  const pocas = []; { const m = lista.find(q => q.fases); if (m) for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), cor = { color: 0xff1f3d, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, col = new THREE.CylinderGeometry(.75, 1, 1, 24, 1, true).translate(0, .5, 0);
    g.add(new THREE.Mesh(aro, new THREE.MeshBasicMaterial({ ...cor, opacity: .9 })), new THREE.Mesh(disco, new THREE.MeshBasicMaterial({ ...cor, opacity: .25 })), new THREE.Mesh(col, new THREE.MeshBasicMaterial({ ...cor, opacity: .5, side: THREE.DoubleSide })));
    g.scale.setScalar(RAIO_POCA); g.visible = false; m.area.grupo.add(g); pocas.push({ g, t: -1, x: 0, z: 0 }); } }
  const secar = () => pocas.forEach(p => { p.t = -1; p.g.visible = false; });
  function derramar(m, j, n) { const a = m.area; pocas.slice(0, n).forEach((p, i) => { const q = i ? relogio * 2.4 + i * 2.6 : 0, d = i ? 2.6 : 0; p.t = 0; p.x = limita(j.x + Math.cos(q) * d, a.x0 + 1.5, a.x1 - 1.5); p.z = limita(j.z + Math.sin(q) * d, a.z0 + 1.5, a.z1 - 1.5); p.g.position.set(p.x, .08, p.z); }); }
  function correrPocas(m, j, dt) { for (const p of pocas) { if (p.t < 0) continue; const antes = p.t; p.t += dt; const [, d, c] = p.g.children, k = limita(p.t / POCA), v = (p.t - POCA) / .55; p.g.visible = v < 1; d.scale.setScalar(.15 + .85 * k); c.visible = v > 0;
    if (v > 0) { c.scale.set(1, 3.4 * Math.min(1, v * 5) / RAIO_POCA * (1 + v), 1); c.material.opacity = .6 * (1 - v); } if (antes < POCA && p.t >= POCA && Math.hypot(j.x - p.x, j.z - p.z) < RAIO_POCA) ferirJogador?.(m.dano * .6, m); if (v >= 1) p.t = -1; } }

  const modelo = tipo => modelos[tipo] ||= carregador.loadAsync(import.meta.resolve(`mobs/modelos/leve/${tipo}.rig.glb`)).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material.envMap = env; o.material.envMapIntensity = .4; } }); return g.scene;
  });
  function vestir(m) {
    if (m.pedido) return; m.pedido = true;
    m.pronto = modelo(m.tipo).then(async g => {
      const c = clone(g), b = new THREE.Group(), ossos = {}, pes = [], malhas = []; b.add(c); c.updateMatrixWorld(true);
      c.traverse(o => { if (o.isBone) ossos[o.name] = o; if (o.isSkinnedMesh) malhas.push(o); if (o.isMesh) { o.material = o.material.clone(); m.pele = o.material; m.cor0 = o.material.color.clone(); } if (o.name.startsWith('foot')) pes.push([o, o.getWorldPosition(new THREE.Vector3()).y]); });
      const P = o => o.getWorldPosition(new THREE.Vector3()), nomes = Object.keys(ossos); Object.assign(b.userData, { ossos, pes, nomes, malhas }); m.pernas = [];
      if (ossos.torax && !ossos.thighHN) { m.gente = criarGente(m.tipo, m.h, ossos, Object.fromEntries(nomes.map(k => [k, P(ossos[k]).toArray()]))); m.ciclo = m.gente.ciclo; }
      else { const [ab, ap] = MARCHA[m.i], perna = P(ossos.thighHN).y; m.ciclo = 2 * Math.sin(ab) * perna / ap; m.passo = Math.sin(ab) * perna; m.agacha = (1 - Math.cos(ab)) * perna; // ciclo: chão coberto por volta, em alturas do mob
        m.pernas = nomes.filter(k => k.startsWith('thigh')).map(k => { const l = k.slice(5), T = ossos[k], S = ossos['shin' + l], F = ossos['pe' + l], a = P(T), b2 = P(S), c = P(F); return { l, T, S, F, casa: c, l1: a.distanceTo(b2), l2: b2.distanceTo(c), preso: 1 }; }); }
      b.visible = false; m.raiz.add(b); m.corpo = b;
    }).catch(e => { falhas.push(m.tipo); console.warn('Mob sem modelo:', m.tipo, e?.message || e); });
  }

  // distância do golpe em alturas do mob: cai 1,5 m à frente do jogador (em cima dele não daria para ver), entre a frente do corpo e o alcance do ataque
  const mira = (m, d) => limita((d - 1.5) / m.h, CORPO[m.tipo][0] / 2 + .2, A[m.i][3] + .55);
  // cada ataque é montado uma vez por mob e reaproveitado enquanto a distância do golpe servir
  function montar(m, n, cam, alvo = A[m.i][3] + .55) {
    const velho = m.ataques[n]; if (velho && Math.abs(velho.alvo - alvo) < alvo * .15) return velho;
    const d = A[m.i][4][n][1](alvo), g = new THREE.Group(); m.raiz.add(g);
    for (const f of d.p) { const luzes = []; f.o.traverse(o => { if (o.isLight) luzes.push(o); suavizar(o, m.h); }); luzes.forEach(l => l.removeFromParent()); g.add(f.o); } // luz nova recompilaria a masmorra inteira
    const q = m.ataques[n] = { n, alvo, nome: A[m.i][4][n][0], g, m: d.m, p: d.p, fim: Math.max(d.m[2] + .3, ...d.p.map(f => f.s + f.d)) + .1, pronto: false };
    for (const f of d.p) f.o.visible = false;
    const fim = () => { q.pronto = true; if (velho) descartar(m, velho); }; // o velho só sai depois, para o programa da placa continuar em uso
    if (rend.compileAsync) rend.compileAsync(g, cam, cena).then(fim, fim); else fim();
    return q;
  }
  function descartar(m, q) { m.raiz.remove(q.g); for (const f of q.p) { f.free?.(); f.o.traverse(o => { o.geometry?.dispose(); for (const x of [o.material].flat()) x?.dispose(); }); } }
  function soltar(m) { // sala longe: libera os efeitos
    for (const q of m.ataques) if (q) descartar(m, q);
    m.ataques = []; m.atual = null;
  }

  function mover(b, mv, T) { // deslocamento do corpo em cada tipo de ataque
    b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); b.visible = true; if (!mv) return;
    const [k, a, f, g] = mv, p = limita((T - a) / (f - a)), u = Math.sin(Math.PI * p);
    if (k === 'avanca') { b.position.x = g * Math.sin(Math.PI * p ** .6); b.rotation.z = -.16 * u; }
    else if (k === 'investe') { b.position.x = g * (p < .55 ? (p / .55) ** 2 : 1 - (p - .55) / .45); b.rotation.z = -.14 * u; }
    else if (k === 'ergue') { b.position.y = .05 * u; b.rotation.z = .08 * u; }
    else if (k === 'firma') b.scale.set(1 + .03 * u, 1 - .05 * u, 1 + .03 * u);
    else if (k === 'gira') b.rotation.y = -Math.PI * 2 * (p * p * (3 - 2 * p));
    else if (k === 'pula') { b.position.y = g * u; b.position.x = g * .5 * u; }
    else if (k === 'salta') { b.position.y = g * .6 * u; b.position.x = g * (p < .7 ? p / .7 : (1 - p) / .3); b.rotation.z = .35 * Math.cos(Math.PI * p) * u; }
    else if (k === 'empina') { b.rotation.z = .4 * u; b.position.y = .12 * u; }
    else if (k === 'treme') { b.position.x = .012 * Math.sin(T * 70) * u; b.rotation.z = .07 * u * g; }
    else if (k === 'some') b.visible = !(p > .15 && p < .85);
  }
  function animar(m, cam, px, dt = 1 / 60) {
    m.dt = dt; const b = m.corpo, q = m.atual, T = m.t, mv = q?.m, arma = !q && m.aviso > 0 && m.preparo, carga = arma ? 1 - Math.max(0, m.aviso) / m.tAviso : 0;
    if (q) for (const f of q.p) { f.tick?.(T, cam); const p = (T - f.s) / f.d; f.o.visible = p >= 0 && p < 1; if (f.o.visible) { f.f(p); if (f.o.material?.uniforms?.px) f.o.material.uniforms.px.value = px * m.h; } }
    if (m.gente) { // quem tem duas pernas: o gesto leva o corpo; aqui só entra o que tira o corpo do lugar
      if (mv && ['investe', 'pula', 'some', 'ergue'].includes(mv[0])) mover(b, mv, T); else mover(b); b.position.x = Math.min(b.position.x, m.folga ?? 9); if (!m.gente.esq.pernas.length) b.position.y += .012 * Math.sin(relogio * 1.6 + m.fase) + .012;
      m.gente.quadro(dt, { anda: m.anda, passada: m.passada, olha: m.olha, ataque: q ? q.n : arma ? arma.n : null, aviso: carga, T: q ? T : null, impacto: q && mv[1] + (mv[2] - mv[1]) * .5, fim: q?.fim, folga: m.folga, tonto: m.atordoado > 0, transe: m.transe > 0 ? TRANSE - m.transe : -1, onda: ONDA, queda: -1, x: m.x / m.h, z: m.z / m.h, yaw: m.yaw }); return; }
    const ps = q ? golpe(m.i, q.n, T, mv, 1, q.fim) : arma ? golpe(m.i, arma.n, -1, arma.m, carga) : {}, livre = m.livre = (m.livre ?? 1) + ((q ? .35 : 1) - (m.livre ?? 1)) * Math.min(1, dt * 6);
    m.mole = (m.mole || 0) + ((m.atordoado > 0 ? 1 : 0) - (m.mole || 0)) * Math.min(1, dt * 6); if (m.mole > .01) ceder(ps, .7 * m.mole); if (m.anda > .01) marcha(ps, m.passada, m.anda, m.i);
    vivo(relogio + m.fase, ps, m.h, m.atordoado > 0 ? null : m.olha.map(v => v * livre), livre * (1 - .6 * m.anda)); espalhar(ps);
    mover(b, mv, T); const alvo = [b.position.x, b.position.y - .014, b.rotation.z];
    if (arma || q) { const e = arma ? 1 - (1 - limita(carga * 1.4)) ** 2.4 : 1 - limita(T / (mv[1] + .15)); alvo[0] -= .07 * e; alvo[1] -= .035 * e; alvo[2] += .02 * e; if (carga > .75) alvo[0] += Math.sin(relogio * 60) * .002; } // recua e abaixa antes de soltar
    if (m.mole > .01) { alvo[1] -= .09 * m.mole; alvo[0] += .015 * Math.sin(relogio * 5) * m.mole; } if (m.anda > .01) { alvo[1] -= m.agacha * (.75 - .22 * Math.cos(4 * Math.PI * (m.passada - MARCHA[m.i][1] / 2))) * m.anda; alvo[2] -= .02 * m.anda; }
    ps.raiz = alvo; const tam = limita((5 / m.h) ** .25, .78, 1.1); molas(m.est, ps, [...b.userData.nomes, 'raiz'], Math.min(dt, .1), tam * (q ? 1.75 : 1));
    for (const k of b.userData.nomes) { const e = m.est[k]; b.userData.ossos[k].rotation.set(e[0], e[1], e[2]); }
    const [x, y, rz] = m.est.raiz; b.position.x = mv ? Math.min(x, m.folga ?? 9) : x; b.position.y = y; b.rotation.z = rz; // a investida para antes de atravessar o jogador
    patas(m, dt, m.morto ? 0 : 1 - limita((Math.abs(b.position.x) - .1) / .12));
  }
  // cada pata que a pose deixa perto do chão fica plantada nele, e o corpo se mexe por cima; a que a pose levanta fica solta, mas nunca afunda
  function patas(m, dt, solo) {
    m.raiz.updateMatrixWorld(true); m.raiz.getWorldQuaternion(giro);
    for (const q of m.pernas) { q.F.getWorldPosition(alvo); m.raiz.worldToLocal(alvo); const [fx, fy, pata] = pisar(q.l, m.passada, m.i), pende = pata * (m.i === 5 ? .5 : 1), alto = alvo.y - q.casa.y, golpeia = m.atual || m.aviso > 0, quer = golpeia ? solo * limita(1 - (alto - .05) / .08) : solo; q.preso += (quer - q.preso) * Math.min(1, dt * 14);
      const p = q.preso; alvo.y = Math.max(alvo.y, q.casa.y); casa.set(q.casa.x + fx * m.passo * m.anda, q.casa.y + fy * m.passo * .42 * m.anda, q.casa.z); alvo.lerp(casa, p); alvo.y += .1 * Math.sin(-Math.min(0, pende)) * m.anda * p; m.raiz.localToWorld(alvo); dobrar(m, q, alvo, m.h, 1);
      q1.copy(giro).multiply(q2.setFromAxisAngle(eixoZ, pende * m.anda)); q.S.getWorldQuaternion(q3).invert(); q.F.quaternion.slerp(q3.multiply(q1), Math.max(p, 1 - limita(alto / .5))); }
  }
  const casa = new THREE.Vector3(), giro = new THREE.Quaternion(), eixoZ = new THREE.Vector3(0, 0, 1);
  const alvo = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), P = new THREE.Vector3(), u1 = new THREE.Vector3(), u2 = new THREE.Vector3(), frente = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  const girar = (o, de, para, w) => { o.getWorldQuaternion(q1); q2.setFromUnitVectors(de.normalize(), para.normalize()); q3.copy(o.quaternion); q1.premultiply(q2); o.parent.getWorldQuaternion(q2).invert(); o.quaternion.copy(q3).slerp(q2.multiply(q1), w); o.updateMatrixWorld(true); };
  function dobrar(m, q, alvo, h, w) { // coxa e canela alcançam o alvo, joelho para a frente
    q.T.getWorldPosition(H); q.S.getWorldPosition(K); q.F.getWorldPosition(P); const l1 = q.l1 * h, l2 = q.l2 * h; u1.copy(alvo).sub(H); const D = limita(u1.length(), Math.abs(l1 - l2) + .01 * h, (l1 + l2) * .999); u1.normalize();
    const c = (l1 * l1 + D * D - l2 * l2) / (2 * D), s = Math.sqrt(Math.max(0, l1 * l1 - c * c)); frente.set(1, 0, 0).transformDirection(m.raiz.matrixWorld).addScaledVector(u1, -frente.dot(u1)).normalize();
    const joelho = u2.copy(u1).multiplyScalar(c).addScaledVector(frente, s).add(H).clone(), fim = H.clone().addScaledVector(u1, D); girar(q.T, K.clone().sub(H), joelho.sub(H), w);
    q.S.getWorldPosition(K); q.F.getWorldPosition(P); girar(q.S, P.clone().sub(K), fim.sub(K), w);
  }
  function virar(m, j, dt) {
    const quer = Math.atan2(-(j.z - m.z), j.x - m.x), falta = volta(quer - m.yaw), resto = Math.abs(falta); m.vg = resto < .03 ? 0 : Math.min(1.6, m.vg + dt * 4); const passo = Math.sign(falta) * Math.min(resto, dt * Math.min(m.vg, .25 + resto * 4)); // ganha giro e freia, em vez de girar como peão
    m.girou = 0;
    if (Math.abs(passo) > 1e-4) {
      const novo = m.yaw + passo, livre = !corpo(m, novo).some(([x, z, r]) => Math.hypot(x - j.x, z - j.z) < r * TRONCO + .34);
      if (livre && invasao(mundo, m, lista, novo) <= Math.max(.02, invasao(mundo, m, lista))) { m.yaw = novo; m.girou = Math.abs(passo) / dt; m.passada = (m.passada + Math.abs(passo) * .3 / (m.ciclo || .6)) % 1; m.raiz.rotation.y = novo; corpo(m).forEach(([x, z], i) => { m.circ[i].x = x; m.circ[i].z = z; }); }
    }
    return Math.abs(volta(quer - m.yaw));
  }

  const largura = m => CORPO[m.tipo][0] * m.h / 2, situar = m => { m.raiz.position.set(m.x, 0, m.z); m.raiz.rotation.y = m.yaw; corpo(m).forEach(([x, z], i) => { m.circ[i].x = x; m.circ[i].z = z; }); };
  // anda em direção ao jogador; se algo barra, tenta desviar para os lados
  function andar(m, j, dt) {
    const rumo = Math.atan2(-(j.z - m.z), j.x - m.x), passo = m.vel * (m.fases ? m.fases[m.etapa].vel : 1) * (.3 + .7 * m.anda) * dt, x = m.x, z = m.z, antes = Math.max(.02, invasao(mundo, m, lista));
    for (const d of m.lado > 0 ? [0, .5, 1, 1.5, -.5, -1, -1.5] : [0, -.5, -1, -1.5, .5, 1, 1.5]) {
      m.x = x + Math.cos(rumo + d) * passo; m.z = z - Math.sin(rumo + d) * passo;
      if (invasao(mundo, m, lista) <= antes && !corpo(m).some(([a, b, r]) => Math.hypot(a - j.x, b - j.z) < r * TRONCO + .34)) { if (d) m.lado = Math.sign(d); situar(m); m.passada = (m.passada + passo / m.h / (m.ciclo || .6)) % 1; return true; }
    }
    m.x = x; m.z = z; return false;
  }
  function esconder(m) { if (m.atual) for (const f of m.atual.p) f.o.visible = false; m.atual = null; m.aviso = 0; m.marca.visible = false; }
  function voltar(m) { // de volta ao posto, com a vida cheia
    esconder(m); [m.x, m.z, m.yaw] = m.casa; m.vida = m.vidaMax; m.espera = 1.2 + m.fase % 1.6; m.atordoado = m.anda = m.transe = m.etapa = m.seguidos = m.vg = 0; m.est = {}; m.gente?.zerar(); if (m.fases) { secar(); m.n = 0; m.tPocas = 3; tingir(m); }
    if (m.morto) { m.morto = false; mundo.circulos.push(...m.circ); m.raiz.visible = true; if (m.corpo) { m.corpo.rotation.set(0, 0, 0); m.corpo.position.set(0, 0, 0); } } situar(m);
  }
  const tingir = m => m.pele?.emissive?.setRGB(.11 * m.etapa, 0, .012 * m.etapa); // cada fase deixa a chefe mais rubra
  function ferir(m, dano, atordoa = 0) { // devolve o dano que entrou; 0 enquanto a chefe muda de fase
    if (m.morto || m.transe > 0) return 0; const f = m.fases?.[m.etapa + 1]; m.vida -= dano; m.clarao = 1;
    if (f && m.vida <= f.de * m.vidaMax) { // não dá para pular fase, por mais forte que seja o golpe
      m.vida = f.de * m.vidaMax; m.etapa++; esconder(m); m.atordoado = 0; m.transe = TRANSE; m.rugiu = false; m.seguidos = m.n = 0; m.tPocas = 2.5; m.golpe = [m.x, m.z, largura(m) + 3.5]; m.marca.position.set(m.x, .07, m.z); m.marca.scale.setScalar(m.golpe[2]); m.marca.visible = true; tingir(m); aoFase?.(m, m.etapa); return dano; }
    if (m.fases) atordoa *= [1, .5, .3][m.etapa]; m.atordoado = Math.max(m.atordoado, atordoa); if (atordoa) esconder(m);
    m.gente?.ferir(dano / m.vidaMax * 14); if (m.est.chest) { const k = limita(dano / m.vidaMax * 14, .35, 1.2), l = Math.random() < .5 ? -1 : 1; m.est.chest[5] += 4 * k; m.est.chest[4] += 2.5 * k * l; m.est.head[5] -= 4 * k; m.est.raiz[3] -= .7 * k; } // o corpo acusa o golpe
    if (m.vida <= 0) { m.vida = 0; m.morto = true; m.tMorte = 0; if (m.fases) secar(); esconder(m); mundo.circulos = mundo.circulos.filter(c => !m.circ.includes(c)); aoMorrer?.(m); }
    return dano;
  }
  // altura do ponto mais baixo da malha, por amostra: o corpo caído encosta no chão sem afundar nem flutuar
  function maisBaixo(m) { let y = 9; m.raiz.updateMatrixWorld(true); for (const o of m.corpo.userData.malhas) { const pos = o.geometry.attributes.position, n = Math.ceil(pos.count / 260); for (let i = 0; i < pos.count; i += n) { o.applyBoneTransform(i, tmp.fromBufferAttribute(pos, i)); y = Math.min(y, tmp.applyMatrix4(o.matrixWorld).y); } } return y / m.h; }
  function cair(m, dt) { // as pernas cedem, o corpo tomba e assenta, depois afunda e some
    m.tMorte += dt; const t = m.tMorte, b = m.corpo; if (t > 5) { m.raiz.visible = false; if (m.ataques.length) soltar(m); return; } if (!b) return; b.visible = true;
    if (m.gente) { mover(b); m.gente.quadro(dt, { anda: 0, passada: 0, transe: -1, queda: t, x: m.x / m.h, z: m.z / m.h, yaw: m.yaw }); }
    else { const x = limita((t - .35) / .8), k = x < 1 ? x * x * x : 1 - .05 * Math.sin(limita((t - 1.15) / .35) * Math.PI), e = limita(t / .5), ps = espalhar(ceder({ raiz: [-.04 * e, 0, 0] }, e * (1 - .5 * k)));
      molas(m.est, ps, [...b.userData.nomes, 'raiz'], Math.min(dt, .1), .8); for (const n of b.userData.nomes) b.userData.ossos[n].rotation.set(m.est[n][0], m.est[n][1], m.est[n][2]); b.position.set(m.est.raiz[0], 0, 0); b.rotation.set(1.45 * k, 0, 0); }
    if (t < 3.4) m.assenta = -maisBaixo(m) * limita(t / .25); b.position.y = m.assenta - Math.max(0, t - 3.4) * .35;
  }
  function virada(m, j, dt, aqui) { // a chefe grita e solta uma onda em volta: dá tempo de se afastar
    m.transe -= dt; const t = TRANSE - m.transe; m.marca.children[1].scale.setScalar(.15 + .85 * limita(t / ONDA));
    if (!m.rugiu && t >= ONDA) { m.rugiu = true; m.marca.visible = false; if (aqui && Math.hypot(j.x - m.golpe[0], j.z - m.golpe[1]) < m.golpe[2]) ferirJogador?.(m.dano * .8, m); }
    if (m.transe <= 0) { m.transe = 0; m.espera = .4; }
  }

  function quadro(dt, j, cam, area, ligado = true) {
    relogio += dt; const px = altura.value / (2 * Math.tan(cam.fov * Math.PI / 360)); let ativos = lista.filter(m => m.atual || m.aviso > 0).length;
    for (const m of lista) {
      const aqui = area === m.area;
      if (!m.morto && !aqui && !m.area.grupo.visible && (m.vida < m.vidaMax || m.x !== m.casa[0] || m.z !== m.casa[1])) voltar(m);
      if (!area.perto.has(m.area.i)) { if (m.ataques.length) soltar(m); continue; }
      if (ligado) vestir(m); if (!m.corpo) continue;
      if (m.clarao > 0 || m.pele.userData.aceso) { m.clarao = Math.max(0, m.clarao - dt * 5); m.pele.userData.aceso = m.clarao > 0; m.pele.color.copy(m.cor0).multiplyScalar(1 + 2.5 * m.clarao); }
      if (m.morto) { cair(m, dt); continue; }
      const F = m.fases?.[m.etapa]; if (F) { if (aqui && ligado && F.pocas && !m.transe) { m.tPocas -= dt; if (m.tPocas <= 0) { m.tPocas = F.pocas[0]; derramar(m, j, F.pocas[1]); } } if (ligado) correrPocas(m, j, dt); }
      { const d = Math.hypot(j.x - m.x, j.z - m.z), l = volta(Math.atan2(-(j.z - m.z), j.x - m.x) - m.yaw), v = aqui && Math.abs(l) < 1.9; m.olha[0] += ((v ? limita(l, -.7, .7) : 0) - m.olha[0]) * Math.min(1, dt * 5); m.olha[1] += ((v ? -limita(Math.atan2(m.h * .85 - 1.6, d) * .45, -.1, .38) : 0) - m.olha[1]) * Math.min(1, dt * 5); }
      let andou = false; m.girou = 0;
      if (m.transe > 0) virada(m, j, dt, aqui);
      else if (m.atordoado > 0) m.atordoado -= dt;
      else if (m.atual) {
        m.t += dt; const mv = m.atual.m;
        if (!m.bateu && m.t >= mv[1] + (mv[2] - mv[1]) * .5) { m.bateu = true; if (aqui && Math.hypot(j.x - m.golpe[0], j.z - m.golpe[1]) < m.golpe[2]) ferirJogador?.(m.dano * (F?.dano || 1), m); }
        if (m.t > m.atual.fim) { esconder(m); m.espera = 1 + Math.abs(Math.sin(relogio * 9 + m.fase)) * 1.3; if (!F) m.n = (m.n + 1) % 5; else { m.n = (m.n + 1) % F.golpes.length; if (++m.seguidos < F.seguidos) m.espera = .12; else { m.seguidos = 0; m.espera = F.pausa; } } }
      } else if (m.aviso > 0) {
        m.aviso -= dt; const k = 1 - Math.max(0, m.aviso) / m.tAviso; m.marca.children[1].scale.setScalar(.15 + .85 * k);
        if (m.aviso <= 0) { if (m.preparo.pronto) { m.marca.visible = false; m.atual = m.preparo; m.t = 0; m.bateu = false; m.folga = Math.max(0, Math.hypot(j.x - m.x, j.z - m.z) / m.h - CORPO[m.tipo][0] / 2 - .12); } else m.aviso = .02; }
      } else if (aqui && ligado) {
        const erro = virar(m, j, dt), d = Math.hypot(j.x - m.x, j.z - m.z), X = (A[m.i][3] + .55) * m.h; m.espera -= dt;
        if (d > Math.max(largura(m) + 1.4, X * .75)) andou = andar(m, j, dt);
        if (m.espera <= 0 && ativos < LIMITE && erro < .5 && d - 1.5 < X * 1.05) {
          const alvo = mira(m, d), q = m.preparo = montar(m, F ? F.golpes[m.n % F.golpes.length] : m.n, cam, alvo), proprio = q.m[0] === 'firma'; // 'firma' é golpe em volta do próprio corpo
          m.golpe = proprio ? [m.x, m.z, largura(m) + 1.8] : [m.x + Math.cos(m.yaw) * alvo * m.h, m.z - Math.sin(m.yaw) * alvo * m.h, 1.5 + .22 * m.h];
          m.marca.position.set(m.golpe[0], .07, m.golpe[1]); m.marca.scale.setScalar(m.golpe[2]); m.marca.visible = true; if (F) m.tAviso = F.aviso; m.aviso = m.tAviso; ativos++;
        }
      }
      m.anda += ((andou ? 1 : m.girou > .3 ? .4 : 0) - m.anda) * Math.min(1, dt * 5);
      if (m.area.grupo.visible) animar(m, cam, px, dt);
    }
  }
  const reiniciar = () => { for (const a of mundo.areas) { const l = lista.filter(m => m.area === a); if (l.some(m => !m.morto)) l.forEach(voltar); } }; // sala limpa continua limpa
  // sala já vencida antes de recarregar a página: os mobs não voltam
  const limpar = sala => { for (const m of lista) if (m.area.sala === sala && !m.morto) { m.morto = true; m.vida = 0; m.tMorte = 9; m.raiz.visible = false; mundo.circulos = mundo.circulos.filter(c => !m.circ.includes(c)); } };
  return { limpar, lista, falhas, ferir, reiniciar, voltar, quadro, vestir, montar, animar, mira, virar, invasao: m => invasao(mundo, m, lista), corpo };
}
