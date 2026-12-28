// Mobs da masmorra: carrega os modelos por sala, persegue o jogador, avisa o golpe no chão e percorre os 5 ataques.
// Quem fica onde está em planta.js (MOBS). Ataques e movimentos vêm de mobs/src.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { A } from 'mobs/src/attacks.js';
import { MV, AMP, pose, idle } from 'mobs/src/moves.js';
import { C, MOBS } from './planta.js';

const ORDEM = ['thaldric', 'zugveil', 'elyndra', 'stoneguard', 'draevyra', 'bear', 'wolf']; // mesma ordem de attacks.js
// comprimento e largura do corpo, em alturas do próprio mob
const CORPO = { thaldric: [.62, .52], zugveil: [.58, .82], elyndra: [.34, .62], stoneguard: [.7, .7], draevyra: [.68, .76], bear: [1.76, .66], wolf: [1.78, .52] };
const TRONCO = .4; // parte do corpo que barra o jogador; com mais que isso os lobos fecham a saída da sala 1
// vida, dano por golpe e passo (m/s); os lobos menores que 4 m usam a ficha 'lobinho'
const FICHA = { lobinho: [90, 6, 3.9], wolf: [200, 10, 3.6], bear: [260, 12, 3], stoneguard: [420, 16, 2], elyndra: [240, 10, 2.8], zugveil: [320, 12, 2.5], thaldric: [650, 18, 2.5], draevyra: [1600, 22, 2.9] };
const NOMES = { wolf: 'Lobo negro', bear: 'Urso', stoneguard: 'Stonebound Sentinel', elyndra: 'Elyndra', zugveil: 'Zugveil', thaldric: 'Thaldric', draevyra: 'Draevyra' };
const AVISO = .7; // segundos de marca no chão antes do golpe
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

export function criarMobs({ cena, mundo, rend, toque, altura, ferirJogador, aoMorrer }) {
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
    const [vida, dano, vel] = FICHA[tipo === 'wolf' && h < 4 ? 'lobinho' : tipo]; Object.assign(m, { nome: NOMES[tipo], vida, vidaMax: vida, dano: dano * (REFORCO[m.area?.sala] || 1), vel, casa: [x, z, yaw], morto: false, tMorte: 0, aviso: 0, anda: 0, passada: 0, atordoado: 0, clarao: 0 });
    m.marca = new THREE.Group(); const cor = { color: 0xff3a1e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    m.marca.add(new THREE.Mesh(aro, new THREE.MeshBasicMaterial({ ...cor, opacity: .9 })), new THREE.Mesh(disco, new THREE.MeshBasicMaterial({ ...cor, opacity: .22 }))); m.marca.visible = false; m.marca.position.y = .07; a.grupo.add(m.marca);
    lista.push(m);
  }

  const modelo = tipo => modelos[tipo] ||= carregador.loadAsync(import.meta.resolve(`mobs/modelos/leve/${tipo}.rig.glb`)).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material.envMap = env; o.material.envMapIntensity = .4; } }); return g.scene;
  });
  function vestir(m) {
    if (m.pedido) return; m.pedido = true;
    m.pronto = modelo(m.tipo).then(async g => {
      const c = clone(g), b = new THREE.Group(), ossos = {}, pes = []; b.add(c); c.updateMatrixWorld(true);
      c.traverse(o => { if (o.isBone) ossos[o.name] = o; if (o.isMesh) { o.material = o.material.clone(); m.pele = o.material; m.cor0 = o.material.color.clone(); } if (o.name.startsWith('foot')) pes.push([o, o.getWorldPosition(new THREE.Vector3()).y]); });
      Object.assign(b.userData, { ossos, pes }); b.visible = false; m.raiz.add(b); m.corpo = b;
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
  // pernas em marcha: alterna os lados e dobra o joelho na volta
  function passada(ps, m) {
    for (const k in m.corpo.userData.ossos) { const c = /^(thigh|shin)(.*)$/.exec(k); if (!c) continue;
      const f = m.passada + ({ N: 0, F: Math.PI, HN: 0, HF: Math.PI, FN: Math.PI, FF: 0 }[c[2]] || 0), v = c[1] === 'thigh' ? Math.sin(f) * .42 : -Math.max(0, Math.cos(f)) * .5, o = ps[k] || [0, 0, 0]; ps[k] = [o[0], o[1], o[2] + v * m.anda]; }
  }
  function animar(m, cam, px) {
    const b = m.corpo, q = m.atual, T = m.t, mv = q?.m;
    if (q) for (const f of q.p) { f.tick?.(T, cam); const p = (T - f.s) / f.d; f.o.visible = p >= 0 && p < 1; if (f.o.visible) { f.f(p); if (f.o.material?.uniforms?.px) f.o.material.uniforms.px.value = px * m.h; } }
    const ps = idle(relogio + m.fase, mv ? pose(MV[m.i][q.n], (T - mv[1] + .1) / (mv[2] - mv[1] + .45), AMP[m.i]) : {});
    if (m.anda > .01) passada(ps, m);
    for (const k in b.userData.ossos) b.userData.ossos[k].rotation.set(...(ps[k] || [0, 0, 0]));
    mover(b, mv, T); if (mv) b.position.x = Math.min(b.position.x, m.folga ?? 9); // a investida para antes de atravessar o jogador
    if (b.userData.pes.length) { // pé mais baixo encosta no chão
      const y = b.position.y; b.position.y = 0; m.raiz.updateMatrixWorld(true); let k = 9;
      for (const [f, base] of b.userData.pes) k = Math.min(k, (f.getWorldPosition(tmp).y - m.raiz.position.y) / m.h - base);
      b.position.y = (mv && ['empina', 'avanca', 'investe'].includes(mv[0]) ? 0 : y) - k;
    }
  }
  function virar(m, j, dt) {
    const quer = Math.atan2(-(j.z - m.z), j.x - m.x), falta = volta(quer - m.yaw), passo = Math.sign(falta) * Math.min(Math.abs(falta), dt * 1.6);
    if (Math.abs(passo) > 1e-4) {
      const novo = m.yaw + passo, livre = !corpo(m, novo).some(([x, z, r]) => Math.hypot(x - j.x, z - j.z) < r * TRONCO + .34);
      if (livre && invasao(mundo, m, lista, novo) <= Math.max(.02, invasao(mundo, m, lista))) { m.yaw = novo; m.raiz.rotation.y = novo; corpo(m).forEach(([x, z], i) => { m.circ[i].x = x; m.circ[i].z = z; }); }
    }
    return Math.abs(volta(quer - m.yaw));
  }

  const largura = m => CORPO[m.tipo][0] * m.h / 2, situar = m => { m.raiz.position.set(m.x, 0, m.z); m.raiz.rotation.y = m.yaw; corpo(m).forEach(([x, z], i) => { m.circ[i].x = x; m.circ[i].z = z; }); };
  // anda em direção ao jogador; se algo barra, tenta desviar para os lados
  function andar(m, j, dt) {
    const rumo = Math.atan2(-(j.z - m.z), j.x - m.x), passo = m.vel * dt, x = m.x, z = m.z, antes = Math.max(.02, invasao(mundo, m, lista));
    for (const d of m.lado > 0 ? [0, .5, 1, 1.5, -.5, -1, -1.5] : [0, -.5, -1, -1.5, .5, 1, 1.5]) {
      m.x = x + Math.cos(rumo + d) * passo; m.z = z - Math.sin(rumo + d) * passo;
      if (invasao(mundo, m, lista) <= antes && !corpo(m).some(([a, b, r]) => Math.hypot(a - j.x, b - j.z) < r * TRONCO + .34)) { if (d) m.lado = Math.sign(d); situar(m); m.passada += passo / m.h * 5.5; return true; }
    }
    m.x = x; m.z = z; return false;
  }
  function esconder(m) { if (m.atual) for (const f of m.atual.p) f.o.visible = false; m.atual = null; m.aviso = 0; m.marca.visible = false; }
  function voltar(m) { // de volta ao posto, com a vida cheia
    esconder(m); [m.x, m.z, m.yaw] = m.casa; m.vida = m.vidaMax; m.espera = 1.2 + m.fase % 1.6; m.atordoado = m.anda = 0;
    if (m.morto) { m.morto = false; mundo.circulos.push(...m.circ); m.raiz.visible = true; if (m.corpo) { m.corpo.rotation.set(0, 0, 0); m.corpo.position.set(0, 0, 0); } } situar(m);
  }
  function ferir(m, dano, atordoa = 0) {
    if (m.morto) return 0; m.vida -= dano; m.clarao = 1; m.atordoado = Math.max(m.atordoado, atordoa); if (atordoa) esconder(m);
    if (m.vida <= 0) { m.vida = 0; m.morto = true; m.tMorte = 0; esconder(m); mundo.circulos = mundo.circulos.filter(c => !m.circ.includes(c)); aoMorrer?.(m); }
    return dano;
  }
  function cair(m, dt) { // tomba de lado, afunda e some
    m.tMorte += dt; const k = limita(m.tMorte / .9), b = m.corpo; if (m.tMorte > 3.2) { m.raiz.visible = false; if (m.ataques.length) soltar(m); return; }
    if (b) { b.visible = true; b.rotation.set(1.45 * k * k, 0, 0); b.position.y = CORPO[m.tipo][1] * .3 * k - Math.max(0, m.tMorte - 1.8) * .5; }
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
      let andou = false;
      if (m.atordoado > 0) m.atordoado -= dt;
      else if (m.atual) {
        m.t += dt; const mv = m.atual.m;
        if (!m.bateu && m.t >= mv[1] + (mv[2] - mv[1]) * .5) { m.bateu = true; if (aqui && Math.hypot(j.x - m.golpe[0], j.z - m.golpe[1]) < m.golpe[2]) ferirJogador?.(m.dano, m); }
        if (m.t > m.atual.fim) { esconder(m); m.espera = 1 + Math.abs(Math.sin(relogio * 9 + m.fase)) * 1.3; m.n = (m.n + 1) % 5; }
      } else if (m.aviso > 0) {
        m.aviso -= dt; const k = 1 - Math.max(0, m.aviso) / AVISO; m.marca.children[1].scale.setScalar(.15 + .85 * k);
        if (m.aviso <= 0) { if (m.preparo.pronto) { m.marca.visible = false; m.atual = m.preparo; m.t = 0; m.bateu = false; m.folga = Math.max(0, Math.hypot(j.x - m.x, j.z - m.z) / m.h - CORPO[m.tipo][0] / 2 - .12); } else m.aviso = .02; }
      } else if (aqui && ligado) {
        const erro = virar(m, j, dt), d = Math.hypot(j.x - m.x, j.z - m.z), X = (A[m.i][3] + .55) * m.h; m.espera -= dt;
        if (d > Math.max(largura(m) + 1.4, X * .75)) andou = andar(m, j, dt);
        if (m.espera <= 0 && ativos < LIMITE && erro < .5 && d - 1.5 < X * 1.05) {
          const alvo = mira(m, d), q = m.preparo = montar(m, m.n, cam, alvo), proprio = q.m[0] === 'firma'; // 'firma' é golpe em volta do próprio corpo
          m.golpe = proprio ? [m.x, m.z, largura(m) + 1.8] : [m.x + Math.cos(m.yaw) * alvo * m.h, m.z - Math.sin(m.yaw) * alvo * m.h, 1.5 + .22 * m.h];
          m.marca.position.set(m.golpe[0], .07, m.golpe[1]); m.marca.scale.setScalar(m.golpe[2]); m.marca.visible = true; m.aviso = AVISO; ativos++;
        }
      }
      m.anda += ((andou ? 1 : 0) - m.anda) * Math.min(1, dt * 8);
      if (m.area.grupo.visible) animar(m, cam, px);
    }
  }
  const reiniciar = () => { for (const a of mundo.areas) { const l = lista.filter(m => m.area === a); if (l.some(m => !m.morto)) l.forEach(voltar); } }; // sala limpa continua limpa
  return { lista, falhas, ferir, reiniciar, voltar, quadro, vestir, montar, animar, mira, virar, invasao: m => invasao(mundo, m, lista), corpo };
}
