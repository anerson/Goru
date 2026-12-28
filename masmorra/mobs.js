// Mobs da masmorra: carrega os modelos por sala, vira para o jogador e percorre os 5 ataques de cada um.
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
    for (const o of todos) if (o !== m && o.area === a) for (const [p, q, s] of corpo(o)) v = Math.max(v, r + s - Math.hypot(x - p, z - q));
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

export function criarMobs({ cena, mundo, rend, toque, altura }) {
  const env = new THREE.PMREMGenerator(rend).fromScene(new RoomEnvironment(), .04).texture, LIMITE = toque ? 1 : 2;
  const carregador = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'imagem-simples' }; }); // sem fetch de blob
  const sombra = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }); })();
  const lista = [], modelos = {}, falhas = []; let relogio = 0;

  for (const a of mundo.areas) for (const [tipo, h, x, z, yaw] of MOBS[a.id] || []) {
    const raiz = new THREE.Group(), i = ORDEM.indexOf(tipo), m = { tipo, i, h, x, z, yaw, area: a, raiz, corpo: null, ataques: [], n: lista.length % 5, t: 0, espera: 1.2 + lista.length * .37 % 1.6, atual: null, fase: lista.length * 1.7, circ: [] };
    raiz.position.set(x, 0, z); raiz.rotation.y = yaw; raiz.scale.setScalar(h); raiz.name = tipo; a.grupo.add(raiz);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(CORPO[tipo][0] * 1.25, CORPO[tipo][1] * 1.4).rotateX(-Math.PI / 2), sombra); s.position.y = .06 / h; raiz.add(s);
    m.circ = corpo(m).map(([x, z, r]) => ({ x, z, r: r * TRONCO, y1: 99, mob: true })); mundo.circulos.push(...m.circ);
    lista.push(m);
  }

  const modelo = tipo => modelos[tipo] ||= carregador.loadAsync(import.meta.resolve(`mobs/modelos/leve/${tipo}.rig.glb`)).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.material.envMap = env; o.material.envMapIntensity = .4; } }); return g.scene;
  });
  function vestir(m) {
    if (m.pedido) return; m.pedido = true;
    m.pronto = modelo(m.tipo).then(async g => {
      const c = clone(g), b = new THREE.Group(), ossos = {}, pes = []; b.add(c); c.updateMatrixWorld(true);
      c.traverse(o => { if (o.isBone) ossos[o.name] = o; if (o.name.startsWith('foot')) pes.push([o, o.getWorldPosition(new THREE.Vector3()).y]); });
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
  function animar(m, cam, px) {
    const b = m.corpo, q = m.atual, T = m.t, mv = q?.m;
    if (q) for (const f of q.p) { f.tick?.(T, cam); const p = (T - f.s) / f.d; f.o.visible = p >= 0 && p < 1; if (f.o.visible) { f.f(p); if (f.o.material?.uniforms?.px) f.o.material.uniforms.px.value = px * m.h; } }
    const ps = idle(relogio + m.fase, mv ? pose(MV[m.i][q.n], (T - mv[1] + .1) / (mv[2] - mv[1] + .45), AMP[m.i]) : {});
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

  function quadro(dt, j, cam, area, ligado = true) {
    relogio += dt; const px = altura.value / (2 * Math.tan(cam.fov * Math.PI / 360)); let ativos = lista.filter(m => m.atual).length;
    for (const m of lista) {
      if (!area.perto.has(m.area.i)) { if (m.ataques.length) soltar(m); continue; }
      if (ligado) vestir(m); if (!m.corpo) continue;
      const aqui = area === m.area;
      if (m.atual) { m.t += dt; if (m.t > m.atual.fim) { for (const f of m.atual.p) f.o.visible = false; m.atual = null; m.espera = 1.1 + Math.abs(Math.sin(relogio * 9 + m.fase)) * 1.4; m.n = (m.n + 1) % 5; } }
      else if (aqui && ligado) {
        const erro = virar(m, j, dt), d = Math.hypot(j.x - m.x, j.z - m.z); m.espera -= dt;
        if (m.espera < .9 && m.espera + dt >= .9 || !m.ataques[m.n]) montar(m, m.n, cam, mira(m, d));
        const q = m.ataques[m.n]; if (m.espera <= 0 && q?.pronto && ativos < LIMITE && erro < .6 && d < 2.4 * (A[m.i][3] + .55) * m.h) { m.atual = q; m.t = 0; m.folga = Math.max(0, d / m.h - CORPO[m.tipo][0] / 2 - .12); ativos++; }
      }
      if (m.area.grupo.visible) animar(m, cam, px);
    }
  }
  return { lista, falhas, quadro, vestir, montar, animar, mira, virar, invasao: m => invasao(mundo, m, lista), corpo };
}
