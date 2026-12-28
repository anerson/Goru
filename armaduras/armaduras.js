// Gerador das 20 armaduras (4 elementos x 5 classes). Unidade: metro, Y para cima, frente em +Z.
// Cada peça é um nó com origem na articulação; extras.bone diz em que osso (nomes Mixamo) prender.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { PI, sin, cos, abs, exp, max, min, sign } = Math;
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const val = (f, t) => (typeof f === 'function' ? f(t) : f);

/* ---------- catálogo ---------- */
// cores: metal, metal escuro, friso, tecido, brilho
export const ELEMENTOS = {
  agua: { nome: 'Água', itens: [
    ['Maré Rasa', 'Leve e solta, para quem luta em movimento.', '#3f8f9c', '#143d47', '#d9e6e2', '#0e5560', '#5ff2ff'],
    ['Corrente Viva', 'Ombreira única em crista de onda e meia capa.', '#2f6fae', '#102a4c', '#e4d9b8', '#123f7a', '#6fd0ff'],
    ['Muralha Abissal', 'Placas largas de fundo de mar e elmo fechado.', '#1f5058', '#0a2228', '#b98d4f', '#0c343a', '#2cf5d0'],
    ['Oráculo das Chuvas', 'Manto longo, máscara lisa e um halo de gotas.', '#dfeaf0', '#4d7f98', '#7fb4c9', '#1b6c8f', '#8fe6ff'],
    ['Soberano do Abismo', 'Asas de barbatana e uma corrente que gira no corpo.', '#0f3a6b', '#061a33', '#f0d58a', '#0a4a66', '#3fe0ff'] ] },
  fogo: { nome: 'Fogo', itens: [
    ['Brasa Errante', 'Couro queimado, capuz e brasas à vista.', '#8a3a22', '#2e1410', '#d99a4e', '#5c1a10', '#ff7a1f'],
    ['Lâmina Solar', 'Ombreira única em chama e meia capa.', '#d8a23a', '#6b2c12', '#fff0c9', '#a81f12', '#ffb52e'],
    ['Forja Eterna', 'Ferro negro com lava correndo pelas fendas.', '#33292a', '#140e0f', '#8d5a3a', '#2b0f0b', '#ff4a12'],
    ['Sacerdote das Cinzas', 'Manto de cinza, máscara lisa e um sol nas costas.', '#c9bdb2', '#4b3f3c', '#c4552b', '#3a2624', '#ff6b2a'],
    ['Rei Vulcão', 'Coroa de chifres, asas de chama e lava em espiral.', '#6e1210', '#1f0707', '#f0b04a', '#7d0f0c', '#ff5a14'] ] },
  raio: { nome: 'Raio', itens: [
    ['Faísca Veloz', 'A mais leve das vinte, feita para correr.', '#e0b81f', '#2a2e45', '#f6f2e2', '#26306e', '#ffe94a'],
    ['Duelista do Trovão', 'Ombreira única em raio e meia capa.', '#8f9bb8', '#262c49', '#f2c531', '#2f3aa0', '#9fc4ff'],
    ['Bastião da Tempestade', 'Aço de para-raios, a mais larga do elemento.', '#46507a', '#171b33', '#e8bd2c', '#1f2559', '#ffe14a'],
    ['Arauto do Relâmpago', 'Manto longo, máscara lisa e um halo de raios.', '#eceaf5', '#5c5f9c', '#e6b820', '#3b3f9e', '#c9b8ff'],
    ['Imperador do Raio', 'Coroa de raios, asas partidas e descarga em espiral.', '#232a63', '#0d1030', '#ffd23a', '#3424a0', '#fff07a'] ] },
  espaco: { nome: 'Espaço', itens: [
    ['Andarilho Estelar', 'Traje de viagem com capuz e estrelas em órbita.', '#6b6f8c', '#1d1b30', '#cfd3ea', '#33285e', '#b79bff'],
    ['Cometa Rubro', 'Ombreira única em crescente e meia capa.', '#a3284f', '#2a0d22', '#f1d9e2', '#4a1040', '#ff7ab0'],
    ['Guardião do Horizonte', 'Preta como o vazio, com luz só nas bordas.', '#25233a', '#0c0b16', '#8a86b8', '#17142b', '#ff9a4d'],
    ['Astrônomo do Vazio', 'Manto longo, máscara lisa e anéis de astrolábio.', '#d9d2ee', '#574a86', '#d9b45e', '#2b1f66', '#8fb0ff'],
    ['Senhor da Singularidade', 'Asas em crescente e planetas presos à sua gravidade.', '#2b1752', '#0e0720', '#e0c0ff', '#4a1480', '#d06bff'] ] },
};
export const CLASSES = ['Batedor', 'Duelista', 'Guardião', 'Arcano', 'Soberano'];
export const id = (el, i) => `${el}-${i + 1}`;

/* ---------- geometria ---------- */
function indexada(g) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  return g;
}
function facetar(g) { g = g.toNonIndexed(); g.computeVertexNormals(); return indexada(g); }

// Curva suave por pontos de controle
const suave = (pts, n = 24, fechado = false) =>
  new THREE.CatmullRomCurve3(pts, fechado, 'centripetal').getPoints(n);

// Varre uma seção elíptica pelos pontos: serve para frisos, chifres, lâminas e fitas.
function varrer(pts, { w, h = w, n = Z, lados = 6, faceta = false } = {}) {
  const pos = [], uv = [], idx = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), T = pts[min(N - 1, i + 1)].clone().sub(pts[max(0, i - 1)]).normalize();
    const nn = (typeof n === 'function' ? n(t, i) : n).clone();
    nn.addScaledVector(T, -nn.dot(T)).normalize();
    const B = T.clone().cross(nn), a = max(val(w, t), 1e-4), b = max(val(h, t), 1e-4);
    for (let j = 0; j <= lados; j++) {
      const g = j / lados * 2 * PI;
      const p = pts[i].clone().addScaledVector(B, cos(g) * a).addScaledVector(nn, sin(g) * b);
      pos.push(p.x, p.y, p.z); uv.push(j / lados, t);
    }
  }
  const L = lados + 1;
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < lados; j++) {
    const a = i * L + j, b = a + 1, c = a + L, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  for (const [i, inv] of [[0, 1], [N - 1, 0]]) { // tampas
    const c = pos.length / 3; pos.push(pts[i].x, pts[i].y, pts[i].z); uv.push(.5, i ? 1 : 0);
    for (let j = 0; j < lados; j++) { const a = i * L + j; inv ? idx.push(c, a, a + 1) : idx.push(c, a + 1, a); }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (!faceta) { // costura da seção
    const q = g.attributes.normal;
    for (let i = 0; i < N; i++) {
      const a = i * L, b = a + lados, s = V().fromBufferAttribute(q, a).add(V().fromBufferAttribute(q, b)).normalize();
      q.setXYZ(a, s.x, s.y, s.z); q.setXYZ(b, s.x, s.y, s.z);
    }
  }
  return faceta ? facetar(g) : g;
}

function normalDe(f, u, v) {
  const e = 1e-3, u0 = max(0, u - e), u1 = min(1, u + e), v0 = max(0, v - e), v1 = min(1, v + e);
  return f(u1, v).sub(f(u0, v)).cross(f(u, v1).sub(f(u, v0))).normalize();
}
// Placa com espessura a partir de uma superfície f(u,v). Guarda f e o sentido da normal.
function placa(f, { nu = 28, nv = 10, esp = .008 } = {}) {
  const P = [], C = V();
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const p = f(j / nu, i / nv); P.push(p); C.add(p); }
  C.multiplyScalar(1 / P.length);
  const M = []; let s = 0, k = 0;
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++, k++) {
    let n = normalDe(f, j / nu, i / nv);
    if (!(n.lengthSq() > .5)) n = normalDe(f, j / nu, lerp(i / nv, .5, .05));
    M.push(n); s += n.dot(P[k].clone().sub(C));
  }
  const S = s < 0 ? -1 : 1; M.forEach(n => n.multiplyScalar(S));
  const pos = [], nor = [], uv = [], idx = [], L = nu + 1, T = P.length;
  for (const lado of [0, 1]) P.forEach((p, i) => {
    const q = p.clone().addScaledVector(M[i], lado ? -esp : 0), m = lado ? -1 : 1;
    pos.push(q.x, q.y, q.z); nor.push(M[i].x * m, M[i].y * m, M[i].z * m);
    uv.push((i % L) / nu, (i / L | 0) / nv);
  });
  const tri = (a, b, c, inv) => inv ? idx.push(a, c, b) : idx.push(a, b, c);
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
    const a = i * L + j, b = a + 1, c = a + L, d = c + 1, inv = S < 0;
    tri(a, b, d, inv); tri(a, d, c, inv);
    tri(a + T, b + T, d + T, !inv); tri(a + T, d + T, c + T, !inv);
  }
  // bordas com vértices próprios, para a aresta ficar viva
  const borda = (lista, inv) => {
    const b = pos.length / 3;
    lista.forEach((a, i) => {
      const o = lista[min(i + 1, lista.length - 1)], r = lista[max(i - 1, 0)];
      const n = P[o].clone().sub(P[r]).cross(M[a]).multiplyScalar(inv ? -1 : 1).normalize();
      for (const q of [a, a + T]) { pos.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]); nor.push(n.x, n.y, n.z); uv.push(0, 0); }
    });
    for (let i = 0; i < lista.length - 1; i++) {
      const a = b + i * 2; tri(a, a + 1, a + 3, inv); tri(a, a + 3, a + 2, inv);
    }
  };
  const inv = S < 0, col = j => Array.from({ length: nv + 1 }, (_, i) => i * L + j), lin = i => Array.from({ length: L }, (_, j) => i * L + j);
  borda(lin(0), inv); borda(lin(nv), !inv);
  if (f(0, .5).distanceTo(f(1, .5)) > 1e-4) { borda(col(0), !inv); borda(col(nu), inv); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return Object.assign(g, { f, S });
}
// Linha em relevo sobre uma placa; caminho em coordenadas (u,v)
function relevo(g, uvs, r, passos = 0, fora = .3) {
  let q = uvs.map(([u, v]) => V(u, v));
  if (passos) q = suave(q, passos);
  const ns = q.map(p => normalDe(g.f, p.x, p.y).multiplyScalar(g.S));
  return varrer(q.map((p, i) => g.f(p.x, p.y).addScaledVector(ns[i], val(r, .5) * fora)), { w: r, h: val(r, .5) * .8, n: (t, i) => ns[i], lados: 6 });
}
const linhaV = (v, a = 0, b = 1, n = 28) => Array.from({ length: n + 1 }, (_, i) => [lerp(a, b, i / n), v]);
const linhaU = (u, a = 0, b = 1, n = 12) => Array.from({ length: n + 1 }, (_, i) => [u, lerp(a, b, i / n)]);

// Tabela de medidas interpolada: linhas [y, rx, rz, cz]
const perfil = linhas => y => {
  const n = linhas.length; let i = 0;
  while (i < n - 2 && y > linhas[i + 1][0]) i++;
  const a = linhas[i], b = linhas[i + 1], t = min(1, max(0, (y - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
  return [lerp(a[1], b[1], s), lerp(a[2], b[2], s), lerp(a[3] || 0, b[3] || 0, s)];
};
const elipse = (th, rx, rz, e = 2.3) => {
  const s = sin(th), c = cos(th);
  return [sign(s) * abs(s) ** (2 / e) * rx, sign(c) * abs(c) ** (2 / e) * rz];
};
const TORSO = perfil([[.86, .165, .125], [.98, .155, .118], [1.08, .138, .105], [1.2, .158, .122, .004], [1.34, .19, .142, .008], [1.44, .178, .122], [1.5, .095, .085, -.008], [1.56, .062, .066, -.008]]);
const noTorso = (y, th, fora) => { const [a, b, c] = TORSO(y), [x, z] = elipse(th, a + fora, b + fora); return V(x, y, z + c); };
const tubo = (linhas, th0 = -PI, th1 = PI, o = {}) => { // placa em volta de um eixo Y local
  const p = perfil(linhas), y0 = linhas[0][0], y1 = linhas.at(-1)[0];
  return placa((u, v) => {
    const th = lerp(th0, th1, u), y = lerp(y0, y1, v), [a, b, c] = p(y), [x, z] = elipse(th, a, b, o.e || 2);
    const q = V(x, y, z + c); return o.mod ? o.mod(q, th, v) : q;
  }, { nu: o.nu || 24, nv: o.nv || 8, esp: o.esp || .007 });
};
const cupula = (rx, ry, rz, f0, f1, o = {}) => placa((u, v) => { // calota de eixo +Y
  const th = lerp(o.th0 ?? -PI, o.th1 ?? PI, u), f = lerp(f0, f1, v), q = V(sin(f) * sin(th) * rx, cos(f) * ry, sin(f) * cos(th) * rz);
  return o.mod ? o.mod(q, th, f, v) : q;
}, { nu: o.nu || 28, nv: o.nv || 9, esp: o.esp || .008 });
const esfera = (r, d = 14) => new THREE.SphereGeometry(r, d, max(6, d * .7 | 0));
const gemaOct = (r, alt = 1.5) => { const g = new THREE.OctahedronGeometry(r); g.scale(1, alt, .7); return indexada(g); };
const anel = (R, r, n = 48) => new THREE.TorusGeometry(R, r, 6, n);

/* ---------- vocabulário de cada elemento ---------- */
// ponta(L,W): ornamento que nasce na origem, cresce em +Y e se curva para +X. Devolve [geometria, material][].
function rumo(L, n, a) { // integra uma curva plana a partir do ângulo a(t)
  const p = [V()]; for (let i = 0; i < n; i++) { const g = a((i + .5) / n); p.push(p[i].clone().add(V(sin(g) * L / n, cos(g) * L / n))); } return p;
}
function raioForma(L, W, esp) {
  const s = new THREE.Shape();
  [[-.9, 0], [.9, 0], [.35, .34], [1.1, .34], [.15, .68], [.7, .68], [-.1, 1], [-.32, .62], [-.9, .58], [-.45, .28], [-1.05, .24]]
    .forEach(([x, y], i) => { const px = x * W + L * .28 * y * y, py = y * L; i ? s.lineTo(px, py) : s.moveTo(px, py); });
  const b = esp * .45, g = new THREE.ExtrudeGeometry(s, { depth: esp * .4, bevelEnabled: true, bevelThickness: b, bevelSize: b * .7, bevelSegments: 1 });
  g.translate(0, 0, -esp * .2); return indexada(g);
}
const MOTIVO = {
  agua: {
    ponta(L, W) {
      const a = rumo(L * 1.25, 26, t => -.25 + 4.1 * t ** 2.1), b = rumo(L * .7, 18, t => .25 + 4 * t ** 1.8);
      const w = t => W * (1 - t) ** .75 * (.75 + .5 * sin(t * PI)) + .001;
      return [[varrer(a, { w, h: t => W * .28 * (1 - t) + .001, lados: 4, faceta: true }), 'metal'],
        [varrer(a, { w: t => w(t) * .22, h: t => W * .36 * (1 - t) + .0015, lados: 6 }), 'brilho'],
        [varrer(b.map(p => p.clone().add(V(W * .5, 0, 0))), { w: t => W * .5 * (1 - t) + .001, h: t => W * .2 * (1 - t) + .001, lados: 4, faceta: true }), 'friso']];
    },
    pena: L => [[varrer(rumo(L, 26, t => -.15 + 1.5 * t * t), { w: t => L * .075 * sin(PI * min(1, t * .8 + .2)) + .001, h: t => L * .012 * (1 - t) + .001, lados: 4, faceta: true }), 'energia'],
      [varrer(rumo(L, 26, t => -.15 + 1.5 * t * t), { w: t => L * .012 * (1 - t) + .001, h: t => L * .02 * (1 - t) + .001 }), 'friso']],
    veio(g, r) { return [.32, .5, .68].map((c, k) => relevo(g, Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [lerp(.14, .86, t), lerp(.22, .74, (k + .2) / 2.4) + .06 * sin(t * PI * 5 + k * 1.4) - .1 * abs(t - .5)]; }), t => r * (.35 + sin(t * PI)))); },
    joia: r => [[esfera(r, 18), 'brilho']],
    orbe(r) { const g = esfera(r, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const k = 1 - y / r; p.setXYZ(i, p.getX(i) * (.25 + .75 * k), y * 1.9, p.getZ(i) * (.25 + .75 * k)); } } g.computeVertexNormals(); return [[g, 'energia']]; },
    fita: t => .03 * sin(t * PI * 14),
  },
  fogo: {
    ponta(L, W) {
      const c = rumo(L, 24, t => .1 + .75 * sin(t * 5.2)), r = [];
      r.push([varrer(c, { w: t => W * (1 - t) ** .8 * (.7 + .6 * sin(t * PI)) + .001, h: t => W * .3 * (1 - t) + .001, lados: 4, faceta: true }), 'metal']);
      r.push([varrer(c.slice(0, 20), { w: t => W * .3 * (1 - t) + .001, h: t => W * .4 * (1 - t) + .001, lados: 5 }), 'brilho']);
      for (const s of [-1, 1]) r.push([varrer(rumo(L * .55, 16, t => s * (.75 - 1.3 * t) + .3 * sin(t * 6)).map(p => p.add(V(s * W * .45, L * .04))), { w: t => W * .42 * (1 - t) + .001, h: t => W * .2 * (1 - t) + .001, lados: 4, faceta: true }), 'friso']);
      return r;
    },
    pena: L => [[varrer(rumo(L, 26, t => .55 * sin(t * 6.5) + .2), { w: t => L * .085 * (1 - t) ** .7 * (.6 + .7 * sin(t * PI)) + .001, h: t => L * .014 * (1 - t) + .001, lados: 4, faceta: true }), 'energia'],
      [varrer(rumo(L * .72, 20, t => .55 * sin(t * 4.7) + .2), { w: t => L * .03 * (1 - t) + .001, h: t => L * .022 * (1 - t) + .001, lados: 5 }), 'brilho']],
    veio(g, r) { // fendas de lava
      return [[[.5, .1], [.46, .24], [.38, .34], [.4, .48], [.3, .6], [.26, .78]], [[.5, .1], [.54, .24], [.62, .34], [.6, .48], [.7, .6], [.74, .78]], [[.38, .34], [.26, .32], [.16, .44]], [[.62, .34], [.74, .32], [.84, .44]]]
        .map(q => relevo(g, q.flatMap((p, i) => i < q.length - 1 ? [0, .33, .66].map(t => [lerp(p[0], q[i + 1][0], t), lerp(p[1], q[i + 1][1], t)]) : [p]), t => r * (1.5 - t)));
    },
    joia: r => [[gemaOct(r * 1.1, 1.5), 'brilho']],
    orbe: r => [[varrer(rumo(r * 3.4, 14, t => .8 * sin(t * 6)).map(p => p.add(V(0, -r))), { w: t => r * .85 * sin(PI * min(1, .25 + t * .75)) + .001, lados: 5, faceta: true }), 'energia']],
    fita: t => .035 * sin(t * PI * 9) * (1 - t),
  },
  raio: {
    ponta: (L, W) => [[raioForma(L, W, W * .5), 'metal'], [raioForma(L * .78, W * .5, W * .95), 'brilho']],
    pena: L => [[raioForma(L, L * .095, L * .02), 'energia'], [raioForma(L * .8, L * .035, L * .035), 'friso']],
    veio(g, r) {
      return [[[.5, .08], [.42, .3], [.47, .34], [.34, .56], [.4, .6], [.27, .84]], [[.5, .08], [.58, .3], [.53, .34], [.66, .56], [.6, .6], [.73, .84]], [[.34, .56], [.24, .5], [.25, .42], [.13, .38]], [[.66, .56], [.76, .5], [.75, .42], [.87, .38]]]
        .map(q => relevo(g, q.flatMap((p, i) => i < q.length - 1 ? [0, .33, .66].map(t => [lerp(p[0], q[i + 1][0], t), lerp(p[1], q[i + 1][1], t)]) : [p]), t => r * (1.4 - t)));
    },
    joia: r => { const g = new THREE.CylinderGeometry(r, r, r * .9, 6); g.rotateX(PI / 2); return [[g, 'brilho']]; },
    orbe: r => { const g = raioForma(r * 3.4, r * .7, r * .5); g.translate(-r * .3, -r * 1.7, 0); return [[g, 'energia']]; },
    fita: (t, i) => (i % 2 ? .05 : -.05),
  },
  espaco: {
    ponta(L, W) {
      const c = rumo(L * 1.1, 24, t => -.55 + 1.9 * t), f = c.at(-1).clone();
      return [[varrer(c, { w: t => W * .8 * sin(PI * min(1, t * .78 + .22)) + .001, h: t => W * .25 * sin(PI * min(1, t * .7 + .3)) + .001, lados: 4, faceta: true }), 'metal'],
        [varrer(c.slice(2, 22), { w: W * .1, h: t => W * .32 * sin(PI * min(1, t * .7 + .3)) }), 'brilho'],
        [esfera(W * .34, 10).translate(f.x + W * .5, f.y - W * .1, 0), 'brilho']];
    },
    pena: L => [[varrer(rumo(L, 26, t => -.6 + 2 * t), { w: t => L * .06 * sin(PI * t) + .001, h: t => L * .014 * sin(PI * t) + .001, lados: 4, faceta: true }), 'energia'],
      [indexada(new THREE.OctahedronGeometry(L * .035)).translate(L * .62, L * .75, 0), 'brilho']],
    veio(g, r) { // constelação
      const p = [[.5, .14], [.36, .3], [.24, .28], [.3, .56], [.44, .66], [.5, .45], [.64, .3], [.76, .28], [.7, .56], [.56, .66], [.16, .6], [.84, .6]];
      const l = [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 9], [0, 6], [6, 7], [6, 8], [8, 9], [3, 10], [8, 11]];
      return [...l.map(([a, b]) => relevo(g, [0, .25, .5, .75, 1].map(t => [lerp(p[a][0], p[b][0], t), lerp(p[a][1], p[b][1], t)]), r * .55)),
        ...p.map(([u, v], i) => { const q = g.f(u, v); return indexada(new THREE.OctahedronGeometry(r * (i % 3 ? 2 : 3))).translate(q.x, q.y, q.z); })];
    },
    joia: r => [[esfera(r * .8, 18), 'brilho'], [anel(r * 1.45, r * .1, 32).rotateX(1.15).rotateZ(.35), 'friso']],
    orbe: r => [[esfera(r, 14), 'energia'], [anel(r * 1.7, r * .13, 30).rotateX(1.2).rotateZ(.4), 'friso']],
    fita: () => 0,
  },
};

/* ---------- peças ---------- */
class Peca {
  constructor(nome, osso, origem, giro = 0) { Object.assign(this, { nome, osso, origem, giro, partes: [], juntas: [], dados: {} }); }
  // mundo=true: geometria em coordenadas do corpo; senão, já no espaço local da articulação
  add(g, mat, mundo = false) {
    for (const x of [].concat(g)) { if (mundo) x.translate(-this.origem.x, -this.origem.y, -this.origem.z); this.partes.push([indexada(x), mat]); }
    return this;
  }
  // Cria juntas de mola ao longo da superfície f(u,v) e devolve a função que pesa a geometria (coordenadas do corpo).
  // tipo: { rigidez, freio, peso, raio, limite }
  flexivel(f, colunas, linhas, tipo) {
    const base = this.juntas.length, U = c => colunas === 1 ? .5 : c / (colunas - 1);
    for (let c = 0; c < colunas; c++) for (let l = 0; l < linhas; l++)
      this.juntas.push({ pos: f(U(c), l / linhas).clone().sub(this.origem), fim: f(U(c), (l + 1) / linhas).clone().sub(this.origem), pai: l ? this.juntas.length - 1 : -1, tipo });
    const nu = colunas === 1 ? 8 : 60, nv = 24, am = [];
    for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) am.push([f(j / nu, i / nv), j / nu, i / nv]);
    return g => {
      const P = g.attributes.position, si = [], sw = [], q = V();
      for (let k = 0; k < P.count; k++) {
        q.fromBufferAttribute(P, k); let m = 1e9, a; for (const x of am) { const d = q.distanceToSquared(x[0]); if (d < m) { m = d; a = x; } }
        const c = a[1] * (colunas - 1), l = min(linhas - 1, max(0, a[2] * linhas - .5)), c0 = c | 0, l0 = l | 0, c1 = min(colunas - 1, c0 + 1), l1 = min(linhas - 1, l0 + 1), fc = c - c0, fl = l - l0;
        const w = {}; // sem ossos repetidos nem pesos zerados, como o glTF exige
        for (const [cc, ll, v] of [[c0, l0, (1 - fc) * (1 - fl)], [c1, l0, fc * (1 - fl)], [c0, l1, (1 - fc) * fl], [c1, l1, fc * fl]]) if (v > 1e-4) { const o = base + 1 + cc * linhas + ll; /* 0 é a raiz */ w[o] = (w[o] || 0) + v; }
        const e = Object.entries(w), t = e.reduce((a, x) => a + x[1], 0);
        for (let n = 0; n < 4; n++) { si.push(e[n] ? +e[n][0] : 0); sw.push(e[n] ? e[n][1] / t : 0); }
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g;
    };
  }
  por(lista, p, dir, curva, mundo = false) { // encaixa um ornamento: +Y -> dir, +X -> curva
    const y = dir.clone().normalize(), z = curva.clone().cross(y).normalize(), x = y.clone().cross(z);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(p);
    for (const [g, k] of lista) this.add(g.clone().applyMatrix4(m), k, mundo);
    return this;
  }
  espelho(nome, osso) {
    const o = new Peca(nome, osso, V(-this.origem.x, this.origem.y, this.origem.z), -this.giro);
    o.partes = this.partes.map(([g, m]) => {
      const c = g.clone(), i = [...c.index.array];
      for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]];
      for (const a of ['position', 'normal']) { const q = c.attributes[a]; for (let k = 0; k < q.count; k++) q.setX(k, -q.getX(k)); }
      c.setIndex(i); return [c, m];
    });
    return o;
  }
  no(mats) {
    const n = new THREE.Group(); n.name = this.nome; n.position.copy(this.origem); n.rotation.z = this.giro;
    if (this.osso) n.userData = { bone: this.osso, ...this.dados };
    const ossos = this.juntas.map((j, i) => { const b = new THREE.Bone(); b.name = `${this.nome}_j${i}`; b.userData = { mola: { ...j.tipo, fim: j.fim.clone().sub(j.pos).toArray() } }; return b; });
    const tronco = new THREE.Bone(); tronco.name = `${this.nome}_raiz`; if (ossos.length) n.add(tronco);
    this.juntas.forEach((j, i) => { const pai = j.pai < 0 ? tronco : ossos[j.pai]; ossos[i].position.copy(j.pos); if (j.pai >= 0) ossos[i].position.sub(this.juntas[j.pai].pos); pai.add(ossos[i]); });
    const esq = ossos.length && new THREE.Skeleton([tronco, ...ossos], [new THREE.Matrix4(), ...this.juntas.map(j => new THREE.Matrix4().makeTranslation(-j.pos.x, -j.pos.y, -j.pos.z))]);
    const por = {};
    for (const [g, m] of this.partes) {
      const c = new THREE.BufferGeometry(); // só os atributos comuns
      for (const a of ['position', 'normal', 'uv', ...(esq ? ['skinIndex', 'skinWeight'] : [])]) c.setAttribute(a, g.attributes[a]);
      c.setIndex([...g.index.array]); (por[m] ||= []).push(c);
    }
    for (const m in por) { const geo = mergeGeometries(por[m]), k = esq ? new THREE.SkinnedMesh(geo, mats[m]) : new THREE.Mesh(geo, mats[m]); if (esq) { k.bind(esq, new THREE.Matrix4()); k.frustumCulled = false; } k.name = `${this.nome}_${m}`; k.castShadow = m !== 'energia'; n.add(k); }
    return n;
  }
}

const OMBRO = V(.205, 1.445, -.005), BRACO = .56, CABECA = V(0, 1.69, .005);
const COTOVELO = OMBRO.clone().add(V(sin(BRACO) * .27, -cos(BRACO) * .27)), QUADRIL = V(.095, .93, 0), JOELHO = V(.112, .5, 0);

const MAO = COTOVELO.clone().add(V(sin(BRACO) * .262, -cos(BRACO) * .262)), PE = V(.112, .1, 0);
// Posição das articulações para as quais as peças foram modeladas (nomes Mixamo).
export const ESQUELETO = {
  Hips: [V(0, .95, 0), null], Spine: [V(0, 1.04, 0), 'Hips'], Spine1: [V(0, 1.14, 0), 'Spine'], Spine2: [V(0, 1.26, 0), 'Spine1'],
  Neck: [V(0, 1.5, -.008), 'Spine2'], Head: [V(0, 1.59, 0), 'Neck'],
};
for (const [l, s] of [['Left', 1], ['Right', -1]]) {
  const e = p => V(p.x * s, p.y, p.z);
  Object.assign(ESQUELETO, { [l + 'Shoulder']: [V(s * .05, 1.445, -.005), 'Spine2'], [l + 'Arm']: [e(OMBRO), l + 'Shoulder'], [l + 'ForeArm']: [e(COTOVELO), l + 'Arm'], [l + 'Hand']: [e(MAO), l + 'ForeArm'],
    [l + 'UpLeg']: [e(QUADRIL), 'Hips'], [l + 'Leg']: [e(JOELHO), l + 'UpLeg'], [l + 'Foot']: [e(PE), l + 'Leg'], [l + 'ToeBase']: [V(s * .12, .03, .12), l + 'Foot'] });
}

export function materiais(cores) {
  const [metal, escuro, friso, tecido, brilho] = cores;
  const M = (nome, o) => Object.assign(new THREE.MeshStandardMaterial(o), { name: nome });
  return {
    metal: M('Metal', { color: metal, metalness: .82, roughness: .34 }),
    escuro: M('MetalEscuro', { color: escuro, metalness: .7, roughness: .5 }),
    friso: M('Friso', { color: friso, metalness: .95, roughness: .2 }),
    tecido: M('Tecido', { color: tecido, metalness: 0, roughness: .85, side: THREE.DoubleSide }),
    malha: M('Malha', { color: '#17161b', metalness: .2, roughness: .75 }),
    brilho: M('Brilho', { color: brilho, emissive: brilho, emissiveIntensity: 1, metalness: 0, roughness: .3 }),
    energia: M('Energia', { color: brilho, emissive: brilho, emissiveIntensity: .7, metalness: 0, roughness: .2, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false }),
  };
}

function peito(m, c) {
  const p = new Peca('Peitoral', 'Spine2', V(0, 1.3, 0)), pesado = c === 2 || c === 4, F = pesado ? .034 : .02;
  const lim = c === 0 ? 1.05 : 1.3, base = c === 0 ? 1.25 : 1.19;
  const frente = placa((u, v) => {
    const th = lerp(-lim, lim, u), k = abs(th) / lim;
    const y = lerp(base - .07 * (1 - k) ** 1.2, 1.468 - .055 * exp(-((th / .5) ** 2)) - .02 * k ** 4, v);
    const q = noTorso(y, th, F + .004 * sin(v * PI));
    q.z += .02 * exp(-((th / .16) ** 2)) * sin(PI * min(1, .25 + v * .75)) + .016 * exp(-(((abs(th) - .55) / .35) ** 2)) * exp(-(((v - .62) / .26) ** 2));
    return q;
  }, { nu: 48, nv: 18, esp: .012 });
  const r = pesado ? .0075 : .0055;
  const bordas = g => [relevo(g, linhaV(0, 0, 1, 40), r), relevo(g, linhaV(1, 0, 1, 40), r), relevo(g, linhaU(0), r), relevo(g, linhaU(1), r)];
  const veios = m.veio(frente, .0042);
  const bf = bordas(frente);
  p.add(frente, 'metal', true).add(bf, 'friso', true).add(veios, 'brilho', true);
  const costas = placa((u, v) => { const th = PI + lerp(-1.25, 1.25, u), k = abs(u - .5) * 2; return noTorso(lerp(base - .04 * (1 - k), 1.475 - .02 * k ** 4, v), th, F); }, { nu: 32, nv: 12, esp: .012 });
  p.add(bordas(costas), 'friso', true).add(costas, 'metal', true);
  // lâminas do abdômen, sobrepostas, em peça própria para a cintura dobrar
  const ab = new Peca('Abdomen', 'Spine1', V(0, 1.12, 0));
  if (c !== 0) for (let i = 0; i < 3; i++) {
    const g = placa((u, v) => { const th = lerp(-1.2, 1.2, u), y0 = 1.03 + i * .05; return noTorso(y0 + v * .062 - .025 * cos(th * 1.3), th, .013 + .006 * (1 - v) + i * .002); }, { nu: 28, nv: 4, esp: .006 });
    ab.add(relevo(g, linhaV(0), .003), 'friso', true).add(g, i % 2 ? 'metal' : 'escuro', true);
  } else for (const s of [-1, 1]) { // correias cruzadas no Batedor
    const g = placa((u, v) => noTorso(lerp(1.02, 1.3, u) + (v - .5) * .03, s * lerp(-1.1, 1, u), .013), { nu: 28, nv: 2, esp: .005 }); p.add(g, 'tecido', true);
  }
  // joia central, com engaste
  const R = [.02, .024, .03, .026, .034][c], y = 1.335, z = noTorso(y, 0, F).z + .024;
  const eng = anel(R * 1.25, R * .2, 32); eng.translate(0, y, z); p.add(eng, 'friso', true);
  p.por(m.joia(R), V(0, y, z), Y, X, true);
  if (c >= 2) for (const s of [-1, 1]) for (let i = 0; i < (c === 2 ? 1 : 2); i++)
    p.por(m.ponta(.1 - i * .025, .014), V(s * (.04 + i * .015), y + .012 - i * .035, z - .004), V(s, .75 - i * .8, 0), V(s * .3, 1, 0), true);
  // gola
  if (c >= 2) {
    const alt = [0, 0, .05, .13, .1][c];
    const g = placa((u, v) => { const th = PI + lerp(-2.25, 2.25, u), k = abs(u - .5) * 2; const [x, zz] = elipse(th, .105 + v * alt * .55, .1 + v * alt * .5, 2); return V(x, 1.475 + v * alt * (1 - k ** 3 * .75), zz - .012); }, { nu: 34, nv: 7, esp: .007 });
    p.add(relevo(g, linhaV(1), .005), 'friso', true).add(g, 'escuro', true);
  }
  return c ? [p, ab] : [p];
}

function elmo(m, c) {
  const p = new Peca('Elmo', 'Head', CABECA.clone()), A = .093, B = .128, C = .112;
  const rosto = (th, f, k = 1) => V(sin(f) * sin(th) * A * k, cos(f) * B * k, sin(f) * cos(th) * C * k);
  const casca = (t0, t1, f0, f1, k, o = {}) => placa((u, v) => { const th = lerp(t0, t1, u); return rosto(th, lerp(val(f0, th), val(f1, th), v), val(k, v)); }, { nu: 32, nv: 12, esp: .007, ...o });
  const olhos = (k, r = .005) => { for (const s of [-1, 1]) p.add(varrer([0, .25, .5, .75, 1].map(t => rosto(s * lerp(.16, .62, t), 1.56 - t * .16, k)), { w: t => r * (1.3 - t), h: r * .8, n: V(0, 0, 1) }), 'brilho'); };
  if (c === 0) { // capuz e meia máscara
    const g = casca(.78, 2 * PI - .78, .02, th => 2.35 + .1 * cos(th), v => 1.16 + .1 * v * v, { nv: 16 });
    p.add(relevo(g, linhaU(0, 0, 1, 20), .005), 'friso').add(relevo(g, linhaU(1, 0, 1, 20), .005), 'friso').add(g, 'tecido');
    const frente = casca(-.78, .78, .02, 1.05, 1.17); p.add(relevo(frente, linhaV(1), .005), 'friso').add(frente, 'tecido');
    const mk = casca(-1.05, 1.05, th => 1.72 + .1 * abs(th), 2.55, v => 1.09 + .06 * sin(v * PI)); p.add(relevo(mk, linhaV(0), .004), 'friso').add(mk, 'metal');
    p.por(m.joia(.011), V(0, .098, .083), Y, X); olhos(1.04);
  } else if (c === 1) { // elmo aberto, asa de um lado e crista
    const g = casca(-PI, PI, .02, th => 1.3 + .75 * (1 - cos(th)) / 2 + .1, v => 1.12 + .03 * v, { nu: 40 });
    p.add(relevo(g, linhaV(1, 0, 1, 40), .0055), 'friso').add(g, 'metal');
    for (const s of [-1, 1]) {
      const b = casca(s > 0 ? .62 : -1.6, s > 0 ? 1.6 : -.62, 1.35, th => 2.55 - .35 * (abs(th) - .62), v => 1.13 + .03 * sin(v * PI), { nu: 12 });
      p.add(relevo(b, linhaU(s > 0 ? 0 : 1), .004), 'friso').add(b, 'escuro');
      p.por(m.ponta(.17, .026), V(s * .1, .02, -.01), V(s * .45, 1, -.55), V(0, .2, -1)).por(m.ponta(.11, .018), V(s * .102, -.01, -.02), V(s * .5, .55, -.8), V(0, .2, -1));
    }
    p.por(m.ponta(.13, .024), V(0, .11, .07), V(0, 1, .05), V(0, 0, -1)); olhos(1.03);
  } else if (c === 3) { // máscara lisa e coroa
    const g = casca(-PI, PI, .02, 1.75, 1.1, { nu: 40 }); p.add(g, 'tecido');
    const f = casca(-1.35, 1.35, th => .95 + .1 * abs(th), th => 2.62 - .25 * abs(th), v => 1.13 + .03 * sin(v * PI)); p.add([0, 1].map(v => relevo(f, linhaV(v), .004)), 'friso').add(m.veio(f, .0016), 'brilho').add(f, 'metal');
    const a = casca(-PI, PI, 1.02, 1.2, 1.17, { nu: 40, nv: 3 }); p.add([0, 1].map(v => relevo(a, linhaV(v, 0, 1, 40), .003)), 'escuro').add(a, 'friso');
    for (let i = 0; i < 9; i++) { const t = (i / 8 - .5) * 3.6, k = 1 - abs(i - 4) / 7; p.por(m.ponta(.15 * k, .018), rosto(t, 1.05, 1.17), V(sin(t) * .35, 1, cos(t) * .35), V(sin(t) || .01, 0, cos(t))); }
    olhos(1.17, .0055);
  } else { // elmo fechado, viseira acesa
    const k = c === 4 ? 1.17 : 1.2;
    const g = placa((u, v) => { const th = lerp(-PI, PI, u), f = lerp(.02, 2.5, v), q = rosto(th, f, k), e = exp(-((th / .28) ** 2)); q.z += .024 * e * sin(PI * min(1, v * .95)); return q; }, { nu: 48, nv: 20, esp: .007 });
    const U = th => (th + PI) / (2 * PI), W = f => (f - .02) / 2.48;
    p.add(relevo(g, linhaV(1, 0, 1, 48), .006), 'friso');
    for (const s of [-1, 1]) {
      p.add(relevo(g, Array.from({ length: 11 }, (_, i) => [U(s * lerp(.1, .95, i / 10)), W(1.62 - .02 * i)]), t => .0085 * (1.15 - t)), 'brilho');
      p.add(relevo(g, Array.from({ length: 15 }, (_, i) => [U(s * lerp(.02, 1.15, i / 14)), W(1.44 - .016 * i)]), .0065), 'friso');
      p.add(relevo(g, Array.from({ length: 11 }, (_, i) => [U(s * lerp(.07, .5, (i / 10) ** 2)), W(lerp(1.76, 2.42, i / 10))]), .0045), 'friso');
      for (let i = 0; i < 3; i++) p.add(relevo(g, Array.from({ length: 5 }, (_, j) => [U(s * lerp(.4, .72, j / 4)), W(1.9 + i * .15 - j * .02)]), .003), 'escuro');
    }
    p.add(relevo(g, Array.from({ length: 21 }, (_, i) => [.5, lerp(.03, W(1.4), i / 20)]), .009), 'friso').add(g, 'metal');
    if (c === 2) { p.por(m.ponta(.16, .034), V(0, .125, .06), V(0, 1, .1), V(0, 0, -1)); for (const s of [-1, 1]) p.por(m.ponta(.12, .028), V(s * .108, .01, 0), V(s, .5, 0), V(0, 1, -.2)); }
    else {
      for (const s of [-1, 1]) { p.por(m.ponta(.27, .036), V(s * .085, .075, .02), V(s * .75, 1, .1), V(-s, .5, 0)); p.por(m.ponta(.17, .026), V(s * .1, .02, -.01), V(s, .55, -.2), V(0, 1, 0)); }
      for (let i = 0; i < 5; i++) { const t = (i - 2) * .42; p.por(m.ponta(.15 - abs(i - 2) * .03, .02), rosto(t, .72, 1.18), V(sin(t) * .5, 1, .3), V(0, .1, -1)); }
      p.por(m.joia(.016), V(0, .09, .118), Y, X);
    }
  }
  return p;
}

function ombreira(m, c, forte) {
  const p = new Peca('Ombreira_E', 'LeftShoulder', OMBRO.clone()); p.dados = { segue: .55 }; // acompanha parte do giro do braço
 
  const S = forte ? [.9, 1.18, 1.25, .95, 1.22][c] : .8, n = forte ? [1, 3, 4, 2, 3][c] : 1, giro = -.62;
  const pos = g => g.rotateZ(giro).translate(.02, .0, 0);
  for (let i = n; i >= 1; i--) { // lamelas descendo o braço
    const g = cupula(.092 * S - i * .003, .085 * S, .098 * S - i * .003, 1.15, 1.72, { nv: 5, esp: .006 }), b = relevo(g, linhaV(1), .0038);
    for (const [x, k] of [[b, 'friso'], [g, i % 2 ? 'escuro' : 'metal']]) p.add(pos(x).translate(sin(BRACO) * i * .034, -cos(BRACO) * i * .034, 0), k);
  }
  const d = cupula(.1 * S, .095 * S, .108 * S, .03, 1.5, { nv: 12, nu: 36, mod: (q, th, f, v) => { q.y += .012 * S * exp(-((sin(th - PI / 2) / .25) ** 2)) * sin(v * PI); return q; } });
  const lin = [relevo(d, linhaV(1, 0, 1, 36), .0065 * S), relevo(d, linhaV(.62, 0, 1, 36), .003 * S)];
  const v = Array.from({ length: 6 }, (_, i) => relevo(d, linhaU((i + .5) / 6, .68, .92, 5), .003 * S));
  lin.forEach(x => p.add(pos(x), 'friso')); v.forEach(x => p.add(pos(x), 'brilho')); p.add(pos(d), 'metal');
  if (forte) {
    const q = c === 0 ? [[.09, .02, 0]] : c === 1 ? [[.24, .044, 0], [.18, .034, .055], [.18, .034, -.055]] : c === 2 ? [[.17, .048, .045], [.17, .048, -.045]] : c === 3 ? [[.15, .026, 0]] : [[.27, .044, 0], [.19, .034, .06], [.19, .034, -.06], [.13, .026, 0]];
    q.forEach(([L, W, z], i) => p.por(m.ponta(L, W), V(.055 * S + (i === 3 ? .05 : 0), .075 * S - (i === 3 ? .035 : 0) - abs(z) * .3, z), V(.7 + (i === 3 ? .8 : 0), 1, z * 4), V(c === 1 || c === 2 ? 1 : -1, .3, 0)));
    p.por(m.joia(.017 * S), V(.02 + .062 * S, .03 * S, .083 * S), V(-.3, 1, .1), X);
  }
  return p;
}

function braco(m, c) {
  const p = new Peca('Manopla_E', 'LeftForeArm', COTOVELO.clone(), BRACO), pes = c === 2 || c === 4, k = pes ? 1.22 : c === 0 ? .98 : 1.08;
  const g = tubo([[-.262, .036 * k, .036 * k], [-.2, .04 * k, .041 * k], [-.1, .053 * k, .054 * k], [-.025, .062 * k, .062 * k]], -PI, PI, { nv: 12, mod: (q, th, v) => { q.x += .008 * exp(-((sin((th - PI / 2) / 2) / .2) ** 2)) * sin(v * PI); return q; } });
  p.add([0, 1].map(v => relevo(g, linhaV(v), .0045)), 'friso');
  if (c !== 0) p.add([.3, .55].map(v => relevo(g, linhaV(v), .003)), 'friso');
  const vei = Array.from({ length: 13 }, (_, i) => [.75 + (m === MOTIVO.raio ? (i % 4 < 2 ? .025 : -.025) : .03 * sin(i * 1.1)), lerp(.1, .9, i / 12)]);
  p.add(relevo(g, vei, .0035), 'brilho').add(g, 'metal');
  const cot = cupula(.05 * k, .035 * k, .052 * k, .03, 1.5, { nu: 20, nv: 6 }); cot.rotateX(-PI / 2).translate(0, -.002, -.036); p.add(cot, c === 0 ? 'escuro' : 'friso');
  if (c) p.por(m.ponta([0, .13, .11, .1, .16][c], .02 * k), V(.05 * k, -.075, -.01), V(.75, .8, -.3), V(1, .3, 0));
  const sup = new Peca('Braco_E', 'LeftArm', OMBRO.clone(), BRACO), mao = new Peca('Luva_E', 'LeftHand', MAO.clone(), BRACO);
  const mv = (g, y) => g.translate(0, y, 0);
  if (c) sup.add(mv(tubo([[.05, .049, .05], [.16, .054, .056], [.19, .055, .056]], -PI, PI, { nv: 4 }), -.27), 'escuro');
  mao.add(mv(varrer([V(0, -.25), V(0, -.28), V(0, -.315), V(0, -.35)], { w: t => .024 + .008 * sin(t * PI), h: t => .032 + .012 * t, n: Z, lados: 10 }), .262), 'malha');
  const dorso = tubo([[-.35, .032, .045], [-.3, .035, .043], [-.258, .037, .037]], .35, PI - .35, { nu: 12, nv: 5, esp: .005 }); mao.add(mv(relevo(dorso, linhaV(0, 0, 1, 12), .003), .262), 'friso').add(mv(dorso, .262), 'metal');
  for (let i = 0; i < 4; i++) { const z = .033 - i * .022, l = [.07, .08, .076, .06][i]; mao.add(mv(varrer(suave([V(.004, -.342, z), V(.006, -.342 - l * .5, z), V(-.012, -.342 - l, z)], 7), { w: t => .0115 - .003 * t, lados: 7 }), .262), i % 2 ? 'escuro' : 'metal'); }
  mao.add(mv(varrer(suave([V(-.004, -.275, .036), V(-.006, -.31, .062), V(-.012, -.35, .066)], 7), { w: t => .013 - .003 * t, lados: 7 }), .262), 'escuro');
  return [sup, p, mao].filter(x => x.partes.length);
}

function perna(m, c) {
  const pes = c === 2 || c === 4, k = pes ? 1.16 : 1;
  const coxa = new Peca('Coxote_E', 'LeftUpLeg', QUADRIL.clone(), .04);
  if (c !== 3) {
    const g = tubo([[-.37, .068 * k, .073 * k], [-.24, .08 * k, .086 * k], [-.12, .09 * k, .095 * k]], c === 0 ? -.3 : -1.1, 2.4, { nv: 8 });
    coxa.add([[0], [1]].map(([v]) => relevo(g, linhaV(v), .0045)), 'friso').add([0, 1].map(u => relevo(g, linhaU(u), .0045)), 'friso').add(g, c === 0 ? 'escuro' : 'metal');
  }
  const p = new Peca('Greva_E', 'LeftLeg', JOELHO.clone());
  const g = tubo([[-.4, .044 * k, .048 * k], [-.33, .043 * k, .047 * k], [-.14, .06 * k, .066 * k, -.008], [-.03, .058 * k, .062 * k]], -PI, PI, { nv: 14, nu: 30, mod: (q, th, v) => { q.z += .015 * exp(-((th / .22) ** 2)) * sin(PI * min(1, .15 + v)); return q; } });
  p.add([0, 1].map(v => relevo(g, linhaV(v), .0048)), 'friso');
  for (const s of [-1, 1]) p.add(relevo(g, Array.from({ length: 13 }, (_, i) => [.5 + s * (.07 + (m === MOTIVO.raio ? (i % 4 < 2 ? .02 : 0) : .02 * sin(i * .9))), lerp(.15, .85, i / 12)]), .0032), 'brilho');
  p.add(g, 'metal');
  const jo = cupula(.057 * k, .036 * k, .062 * k, .03, 1.5, { nu: 24, nv: 7 }), bj = relevo(jo, linhaV(1, 0, 1, 24), .004); for (const x of [jo, bj]) x.rotateX(PI / 2 - .1).translate(0, .005, .038); p.add(jo, 'metal').add(bj, 'friso');
  if (c) p.por(m.ponta([0, .1, .1, .08, .14][c], .018 * k), V(0, .03, .068), V(0, 1, .35), V(0, 0, c === 2 ? 1 : -1));
  if (c === 1 || c === 4) p.por(m.ponta(.14, .02), V(.05, -.1, -.02), V(1, .9, -.5), V(0, 1, -.3));
  // sabatão em lamelas
  const bota = new Peca('Bota_E', 'LeftFoot', PE.clone()), sobe = g => g.translate(0, .4, 0);
  bota.add(sobe(varrer(suave([V(.0, -.44, -.055), V(.002, -.435, 0), V(.006, -.455, .08), V(.01, -.475, .175)], 14), { w: t => (.036 + .012 * sin(t * PI)) * k * (t > .93 ? .75 : 1), h: t => lerp(.052, .02, t), n: Y, lados: 12 })), 'escuro');
  for (let i = 0; i < 4; i++) { const t = .2 + i * .2; bota.add(sobe(varrer([V(.002, -.425 - t * .018, -.03 + t * .16), V(.004, -.434 - t * .024, -.03 + t * .16 + .055)], { w: (.049 - .003 * i) * k, h: .046 - i * .0075, n: Y, lados: 14 })), i % 2 ? 'metal' : 'friso'); }
  const sola = varrer([V(.0, -.488, -.085), V(.002, -.488, .0), V(.006, -.488, .1), V(.01, -.488, .195)], { w: t => .042 + .01 * sin(t * PI), h: .011, n: Y, lados: 8 }); bota.add(sobe(sola), 'malha');
  return [coxa, p, bota].filter(x => x.partes.length);
}

function cinto(m, c) {
  const p = new Peca('Cinto', 'Hips', V(0, .98, 0)), pes = c === 2 || c === 4;
  const g = placa((u, v) => noTorso(.975 + v * .055, lerp(-PI, PI, u), .022), { nu: 44, nv: 4 });
  p.add([0, 1].map(v => relevo(g, linhaV(v, 0, 1, 44), .004)), 'friso', true).add(g, 'escuro', true);
  const z = noTorso(1, 0, .022).z + .008; p.add(anel(.032, .006, 28).translate(0, 1.002, z), 'friso', true); p.por(m.joia(.019), V(0, 1.002, z), Y, X, true);
  // Tudo que balança abaixo da cintura fica em uma peça com juntas de mola.
  const sa = new Peca('Saia', 'Hips', V(0, .98, 0)), PLACA = { rigidez: 26, freio: .3, peso: 1, raio: .012, limite: 1.2 }, PANO = { rigidez: 5, freio: .2, peso: 3, raio: .018, limite: .6 };
  const abas = c === 0 ? [[.95, .5, .2], [2.5, .4, .16]] : c === 3 ? [[.75, .4, .22]] : [[.62, .42, .26], [1.4, .42, .3], [2.25, .42, .25]];
  for (const [t, a, L] of abas) for (const s of [-1, 1]) for (let i = pes ? 1 : 0; i >= 0; i--) {
    const l = L * (pes ? 1.15 : 1) * (i ? 1 : pes ? .62 : 1);
    const q = placa((u, v) => { const th = s * t + lerp(-a, a, u), w = abs(u - .5) * 2, y = .995 - v * l * (1 - .28 * w ** 1.6); return noTorso(max(y, .8), th, .024 - i * .009 + v * l * .32).setY(y); }, { nu: 14, nv: 10, esp: .007 });
    const pe = sa.flexivel(q.f, 1, 1, PLACA);
    sa.add([relevo(q, linhaV(1, 0, 1, 14), .0045), relevo(q, linhaU(0), .004), relevo(q, linhaU(1), .004)].map(pe), 'friso', true);
    if (!i) sa.add(pe(relevo(q, linhaU(.5, .2, .8), t => .0042 * sin(PI * t) + .001)), 'brilho', true);
    sa.add(pe(q), i ? 'escuro' : 'metal', true);
  }
  if (c === 3) { // manto aberto na frente
    const q = placa((u, v) => { const th = lerp(.32 + .12, 2 * PI - .44, u), y = lerp(1.0, .1, v), f = .012 + v * .19 + v * .022 * sin(th * 13); return noTorso(max(y, .9), th, f).setY(y); }, { nu: 110, nv: 14, esp: .004 });
    const pe = sa.flexivel(q.f, 10, 5, PANO);
    sa.add([relevo(q, linhaV(1, 0, 1, 110), .006), relevo(q, linhaU(0), .006), relevo(q, linhaU(1), .006)].map(pe), 'friso', true).add(pe(relevo(q, linhaV(.92, 0, 1, 110), .003)), 'brilho', true).add(pe(q), 'tecido', true);
  }
  // pano frontal
  if (c !== 0) { const L = [0, .34, .3, .75, .5][c], q = placa((u, v) => { const x = (u - .5) * .11 * (1 + v * .3), w = abs(u - .5) * 2; return V(x, .985 - v * L * (1 - .1 * w), .148 + .05 * sin(v * 1.8) + .006 * cos(u * 14) * v); }, { nu: 14, nv: 12, esp: .003 }), pe = sa.flexivel(q.f, 1, 4, PANO); sa.add([linhaU(0), linhaU(1), linhaV(1, 0, 1, 14)].map(l => pe(relevo(q, l, .0035))), 'friso', true).add(pe(q), 'tecido', true); }
  return [p, sa];
}

function capa(c, m) {
  const p = new Peca('Capa', 'Spine2', V(0, 1.44, -.13)), meia = c === 1, L = meia ? .85 : 1.22;
  const q = placa((u, v) => { const a = meia ? -.02 : -.2, b = .2, k = 1 + v * (meia ? .35 : .75), x = lerp(a, b, u) * k + (meia ? v * .06 : 0); return V(x, 1.455 - v * L * (1 - (meia ? .16 * (1 - u) : .07 * abs(cos(u * PI)))), -.155 - v * .16 - .03 * sin(v * 3) + .022 * v ** .6 * sin(u * (meia ? 17 : 32)) - .05 * v * v); }, { nu: meia ? 36 : 64, nv: 22, esp: .004 });
  const pe = p.flexivel(q.f, meia ? 3 : 6, 6, { rigidez: 4, freio: .2, peso: 4, raio: .02, limite: .5 });
  p.add([linhaU(0, 0, 1, 22), linhaU(1, 0, 1, 22), linhaV(1, 0, 1, 60)].map(l => pe(relevo(q, l, .0055))), 'friso', true).add(pe(relevo(q, linhaV(.93, .02, .98, 60), .003)), 'brilho', true).add(pe(q), 'tecido', true);
  return p;
}

/* ---------- efeitos (nós animados) ---------- */
const DUR = 8;
function efeitos(m, el, c, mats, raiz, trilhas) {
  const no = (nome, pos, osso, pai = raiz) => { const g = new THREE.Group(); g.name = nome; g.position.copy(pos); if (osso) g.userData = { bone: osso }; pai.add(g); return g; };
  const gira = (n, eixo, voltas = 1, base = new THREE.Quaternion()) => { const N = 8 * abs(voltas), t = [], q = []; for (let i = 0; i <= N; i++) { t.push(i / N * DUR); q.push(...base.clone().multiply(new THREE.Quaternion().setFromAxisAngle(eixo, i / N * 2 * PI * voltas)).toArray()); } trilhas.push(new THREE.QuaternionKeyframeTrack(`${n.name}.quaternion`, t, q)); };
  const boia = (n, a, fase = 0, ciclos = 2) => { const t = [], v = []; for (let i = 0; i <= 32; i++) { t.push(i / 32 * DUR); v.push(n.position.x, n.position.y + a * sin(i / 32 * 2 * PI * ciclos + fase), n.position.z); } trilhas.push(new THREE.VectorKeyframeTrack(`${n.name}.position`, t, v)); };
  const encher = (n, monta) => { const p = new Peca(n.name + '_g', null, V()); monta(p); const g = p.no(mats); [...g.children].forEach(x => n.add(x)); };

  // satélites em volta do corpo
  const qtd = [4, 5, 4, 6, 8][c], R = [.42, .5, .56, .58, .72][c];
  const orb = no('FX_Orbita', V(0, 1.05, 0), 'Root'); gira(orb, Y, 1);
  for (let i = 0; i < qtd; i++) {
    const a = i / qtd * 2 * PI, n = no(`FX_Satelite_${i + 1}`, V(sin(a) * R, .32 * sin(i * 2.4), cos(a) * R), null, orb); boia(n, .05, i * 1.3); n.rotation.y = a;
    encher(n, p => p.por(m.orbe([.018, .02, .022, .02, .026][c] * (i % 2 ? .7 : 1.15)), V(), Y, X));
  }
  if (c === 3) { // halo
    const h = no('FX_Halo', V(0, 1.62, -.24), 'Spine2');
    if (el === 'espaco') [[.36, 0, 0], [.31, 1.1, .3], [.26, -.9, .8]].forEach(([r, x, y], i) => {
      const n = no(`FX_Anel_${i + 1}`, V(), null, h), b = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, 0)); n.quaternion.copy(b); gira(n, i ? X : Z, i % 2 ? -1 : 1, b);
      encher(n, p => { p.add(anel(r, .006, 72), 'friso').add(anel(r - .013, .003, 72), 'brilho'); for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; p.por(m.orbe(.022 - i * .004), V(cos(a) * r, sin(a) * r, 0), Y, X); } });
    });
    else {
      gira(h, Z, 1);
      encher(h, p => {
        p.add(anel(.27, .007, 72), 'friso').add(anel(.245, .0035, 72), 'brilho');
        const N = el === 'raio' ? 10 : el === 'fogo' ? 14 : 12;
        for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, d = V(cos(a), sin(a), 0), t = V(-sin(a), cos(a), 0), g = i % 2 ? .7 : 1; if (el === 'agua') p.por(m.orbe(.026 * g), d.clone().multiplyScalar(.35), d, t).por(m.ponta(.1 * g, .013), d.clone().multiplyScalar(.275), d, t); else p.por(m.pena((el === 'raio' ? .2 : .17) * g), d.clone().multiplyScalar(.28), d, t); }
      });
    }
  }
  if (c === 4) { // asas e espiral
    for (const s of [1, -1]) {
      const n = no(s > 0 ? 'FX_Asa_E' : 'FX_Asa_D', V(s * .07, 1.36, -.2), 'Spine2'), t = [], q = [];
      for (let i = 0; i <= 16; i++) { t.push(i / 16 * DUR); q.push(...new THREE.Quaternion().setFromAxisAngle(Y, s * (.32 + .16 * sin(i / 16 * 4 * PI))).toArray()); }
      n.quaternion.fromArray(q); trilhas.push(new THREE.QuaternionKeyframeTrack(`${n.name}.quaternion`, t, q));
      const p = new Peca(n.name + '_g', null, V());
      for (let i = 0; i < 7; i++) { const a = lerp(.3, 2.15, i / 6), l = [.72, .84, .82, .72, .6, .48, .36][i], d = V(sin(a), cos(a), -.12 - i * .012); p.por(m.pena(l), d.clone().multiplyScalar(.07).add(V(0, 0, -i * .006)), d, V(cos(a), -sin(a), 0)); }
      p.por(m.ponta(.2, .035), V(), V(.8, 1, -.1), V(1, -.3, 0));
      const g = (s > 0 ? p : p.espelho(p.nome)).no(mats); [...g.children].forEach(x => n.add(x));
    }
    const e = no('FX_Espiral', V(0, 0, 0), 'Root'); gira(e, Y, -1);
    encher(e, p => { for (const f of [0, PI]) {
      const N = el === 'raio' ? 34 : 90, pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = f + t * 2 * PI * 1.25, r = .5 - .1 * sin(t * PI) + (el === 'raio' ? .5 : 1) * m.fita(t, i); return V(sin(a) * r, .12 + t * 1.25 + m.fita(t, i) * .6, cos(a) * r); });
      const w = el === 'agua' ? .03 : el === 'fogo' ? .034 : el === 'raio' ? .012 : .008;
      p.add(varrer(pts, { w: t => w * sin(PI * t) + .001, h: t => w * .35 * sin(PI * t) + .001, n: Y, lados: el === 'agua' ? 8 : 5 }), 'energia');
      if (el !== 'raio') p.add(varrer(pts, { w: t => w * .25 * sin(PI * t) + .001, h: t => w * .45 * sin(PI * t) + .001, n: Y, lados: 5 }), 'brilho');
    } });
  }
}

/* ---------- montagem ---------- */
export function criarArmadura(el, i) {
  const [nome, , ...cores] = ELEMENTOS[el].itens[i], m = MOTIVO[el], mats = materiais(cores), raiz = new THREE.Group();
  raiz.name = `Armadura_${id(el, i)}`; raiz.userData = { nome, elemento: el, classe: CLASSES[i] };
  const dir = (p, o) => p.espelho(p.nome.replace('_E', '_D'), o || p.osso.replace('Left', 'Right'));
  const pares = [...braco(m, i), ...perna(m, i)], oe = ombreira(m, i, true);
  const pecas = [elmo(m, i), ...peito(m, i), oe, i === 1 ? dir(ombreira(m, i, false)) : dir(oe), ...cinto(m, i), ...pares, ...pares.map(p => dir(p))];
  if (i === 1 || i === 4) pecas.push(capa(i, m));
  pecas.forEach(p => raiz.add(p.no(mats)));
  const trilhas = []; efeitos(m, el, i, mats, raiz, trilhas);
  raiz.animations = [new THREE.AnimationClip('FX_Loop', DUR, trilhas)];
  return raiz;
}

// Malha do corpo em partes, com os ossos que influenciam cada uma. Usada por heroi.js.
export function partesDoCorpo() {
  const r = [[placa((u, v) => noTorso(lerp(.86, 1.56, v), lerp(-PI, PI, u), .005), { nu: 32, nv: 28, esp: .003 }), ['Hips', 'Spine', 'Spine1', 'Spine2']],
    [esfera(1, 28).scale(.086, .12, .102).translate(CABECA.x, CABECA.y, CABECA.z), ['Head']],
    [varrer(Array.from({ length: 7 }, (_, i) => V(0, 1.48 + i * .025, -.006)), { w: .058, lados: 16 }), ['Spine2', 'Neck', 'Head']]];
  for (const [l, s] of [['Left', 1], ['Right', -1]]) {
    const e = p => V(s * p.x, p.y, p.z), reta = (a, b, n) => Array.from({ length: n }, (_, i) => e(a.clone().lerp(b, i / (n - 1))));
    r.push([varrer([...reta(OMBRO, COTOVELO, 9), ...reta(COTOVELO, MAO, 9).slice(1)], { w: t => lerp(.05, .029, t), lados: 14 }), [l + 'Arm', l + 'ForeArm']], [esfera(.053).translate(s * OMBRO.x, OMBRO.y, OMBRO.z), [l + 'Shoulder', l + 'Arm']]);
    r.push([varrer([...reta(V(QUADRIL.x, .95), JOELHO, 11), ...reta(JOELHO, V(.112, .06), 9).slice(1)], { w: t => lerp(.082, .034, t), lados: 16 }), ['Hips', l + 'UpLeg', l + 'Leg', l + 'Foot']]);
    r.push([varrer([e(V(.112, .05, -.04)), e(V(.115, .045, .05)), e(V(.118, .03, .15))], { w: .034, h: .025, n: Y, lados: 10 }), [l + 'Foot', l + 'ToeBase']]);
  }
  return r.map(([g, o]) => [indexada(g), o]);
}
