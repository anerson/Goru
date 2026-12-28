// Motor de movimento do personagem e dos mobs humanoides. Os gestos vêm de animações do KayKit (Kay Lousberg, CC0), em gestos-dados.js.
// Uma pose é { q: giro de 12 partes, p: quadril, ponta do pé esquerdo, ponta do direito, contato de cada pé }, no espaço do modelo olhando para +z.
// Poses são misturadas nesse espaço e só no fim viram ossos: por isso o mesmo gesto serve a corpos de proporções diferentes. Não depende do three.js.
import { DADOS, EMPUNHA } from './gestos-dados.js';
export const PARTE = Object.fromEntries(['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'footL', 'footR'].map((n, i) => [n, i])), NP = 12, NC = 11;
const TAU = Math.PI * 2, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => x * x * (3 - 2 * x);
export const suave = (a, b, x) => sm(lim((x - a) / (b - a)));

/* giros [x, y, z, w] em vetores simples */
export const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const inv = q => [-q[0], -q[1], -q[2], q[3]], EU = [0, 0, 0, 1];
export const vira = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
export const eixo = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const norma = q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); };
export const nlerp = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, j = 1 - k; return norma([a[0] * j + b[0] * s, a[1] * j + b[1] * s, a[2] * j + b[2] * s, a[3] * j + b[3] * s]); };
const v3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const entre = (a, b) => { const c = cruz(a, b), d = dot(a, b); return d < -.9999 ? [0, 0, 1, 0] : norma([...c, 1 + d]); }; // menor giro que leva a até b
const base = (d, h) => { const y = uni(d), x = uni(v3(h, y, -dot(h, y))), z = cruz(x, y), t = x[0] + y[1] + z[2]; // giro com o osso em y e a dobradiça em x
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; };
const freia = (q, m) => { const a = 2 * Math.acos(lim(q[3], -1, 1)); if (a < 1e-4) return q; const n = a / (1 + (a / m) ** 4) ** .25, s = Math.sin(n / 2) / Math.sin(a / 2); return [q[0] * s, q[1] * s, q[2] * s, Math.cos(n / 2)]; }; // limite macio; braço que passa de meia volta continua do mesmo lado, e a volta não dá tranco

const estica = (d, L) => { const s = .035 * L, a = L - s; return d <= a ? d : L - s * Math.exp((a - d) / s); }; // a perna chega perto de esticar sem estalar

/* gestos */
export const GESTOS = {}; for (const n in DADOS) { const d = DADOS[n], s = atob(d.d), u = Uint8Array.from(s, c => c.charCodeAt(0)), i = new Int16Array(u.buffer), Q = [], P = []; for (let f = 0; f < d.n; f++) { const o = f * (NP * 4 + NC); Q.push(Float32Array.from(i.subarray(o, o + NP * 4), x => x / 32767)); P.push(Float32Array.from(i.subarray(o + NP * 4, o + NP * 4 + NC), x => x / 8192)); } GESTOS[n] = { ...d, d: undefined, Q, P }; }
export const nova = () => ({ q: Array.from({ length: NP }, () => EU), p: new Array(NC).fill(0) });
export function amostra(n, t) { const g = GESTOS[n], N = g.n - 1, x = g.laco ? ((t / g.dur) % 1 + 1) % 1 * N : lim(t / g.dur) * N, i = Math.min(N - 1, Math.floor(x)), k = x - i, A = g.Q[i], B = g.Q[i + 1], a = g.P[i], b = g.P[i + 1], q = [];
  for (let c = 0; c < NP * 4; c += 4) q.push(nlerp([A[c], A[c + 1], A[c + 2], A[c + 3]], [B[c], B[c + 1], B[c + 2], B[c + 3]], k)); return { q, p: Array.from(a, (v, j) => v + (b[j] - v) * k) }; }
// k: peso de b; com dois pesos, o primeiro vale do tronco para cima e o segundo para quadril e pernas
export function mistura(a, b, k, kp = k) { return { q: a.q.map((x, i) => nlerp(x, b.q[i], i === 0 || i > 9 ? kp : k)), p: a.p.map((x, i) => x + (b.p[i] - x) * kp) }; }
// refaz um gesto para partir de outra pose neutra (os dois esqueletos do KayKit descansam em poses diferentes)
export function rebase(s, de, para) { return { q: s.q.map((x, i) => mul(mul(x, inv(de.q[i])), para.q[i])), p: s.p.map((x, i) => i < 9 ? x - de.p[i] + para.p[i] : x) }; }
export const somar = (s, extra, neutra, k) => ({ q: s.q.map((x, i) => i > 9 ? x : mul(nlerp(EU, mul(extra.q[i], inv(neutra.q[i])), k), x)), p: s.p.map((x, i) => i < 3 ? x + (extra.p[i] - neutra.p[i]) * k : x) });
export const girarParte = (s, n, q) => { const i = PARTE[n]; s.q[i] = mul(q, s.q[i]); };

/* pernas de andar e correr: pé apoiado recua na velocidade do chão, então não escorrega. Tudo em pernas; ângulos em graus.
   meio = metade do apoio, apoio = parte do ciclo no chão, sobe = altura do pé no ar, chega/sai/ar = inclinação do pé, baixa e bob = quadril */
export const JEITO = {
  anda: { gesto: 'anda', meio: .46, apoio: .6, sobe: .13, chega: -18, sai: 38, ar: 42, baixa: .05, bob: .017 },
  trota: { gesto: 'trota', meio: .56, apoio: .34, sobe: .4, chega: -8, sai: 42, ar: 62, baixa: .1, bob: -.05 },
  corre: { gesto: 'corre', meio: .6, apoio: .25, sobe: .56, chega: -4, sai: 44, ar: 74, baixa: .12, bob: -.055 },
  pesado: { gesto: 'Ganda', meio: .42, apoio: .62, sobe: .15, chega: -16, sai: 30, ar: 34, baixa: .05, bob: .02 },
};
for (const k in JEITO) JEITO[k].ciclo = 2 * JEITO[k].meio / JEITO[k].apoio;
const G = Math.PI / 180;
export function ciclo(J, f, passo = 1) { // f = 0 quando o pé direito toca à frente; passo encurta a passada
  const s = amostra(J.gesto, f * GESTOS[J.gesto].dur), ap = J.apoio; s.p[1] = -J.baixa * (.5 + .5 * passo) + J.bob * passo * Math.cos(2 * TAU * (f - ap / 2));
  for (const [c, i, d] of [[11, 6, 0], [10, 3, .5]]) { const u = (f + d) % 1; let x, y = 0, g;
    if (u < ap) { const q = u / ap; x = 1 - 2 * q; g = q < .22 ? J.chega * (1 - sm(q / .22)) : q > .58 ? J.sai * sm((q - .58) / .42) : 0; }
    else { const r = (u - ap) / (1 - ap), m = Math.max(-2.2, -2 / ap * (1 - ap)), r2 = r * r, r3 = r2 * r; x = (-2 * r3 + 3 * r2) * 2 - 1 + (2 * r3 - 3 * r2 + r) * m; y = J.sobe * Math.sin(Math.PI * r ** .8) ** 1.4; g = r < .3 ? J.sai + (J.ar - J.sai) * sm(r / .3) : J.ar + (J.chega - J.ar) * sm((r - .3) / .7); }
    s.p[i] = 0; s.p[i + 1] = y * (.35 + .65 * passo); s.p[i + 2] = J.meio * x * passo; s.q[c - 0] = eixo(1, 0, 0, g * G * (.4 + .6 * passo)); s.p[9 + (i === 3 ? 0 : 1)] = u < ap ? 1 : 0; }
  return s; }

/* Corpo: recebe os ossos em repouso (todos sem giro) e devolve o giro local de cada um.
   ossos: [nome, pai, posição, { partes: [[parte, peso]], T: direção do osso na pose em T, solto: 0..1, max: graus, lado, tipo }], em ordem de hierarquia
   solto = 0 copia o gesto como é; 1 soma o gesto à pose esculpida do modelo */
export function criarEsqueleto(ossos, { neutra, sola = .02, ponta } = {}) {
  const B = ossos.map(([nome, pai, pos, o = {}]) => ({ troca: 0, nome, pai: ossos.findIndex(q => q[0] === pai), pos, ...o })), n = B.length, id = Object.fromEntries(B.map((b, i) => [b.nome, i])); for (const b of B) b.off = b.pai < 0 ? b.pos : v3(b.pos, B[b.pai].pos, -1);
  for (const b of B) if (b.partes) { const q = neutra ? misto(b.partes, neutra) : EU, al = b.T && b.dir ? entre(uni(b.dir), b.T) : EU; b.A = b.solto ? nlerp(al, inv(q), b.solto) : al; }
  function misto(l, s) { let q = s.q[PARTE[l[0][0]]], w = l[0][1]; for (let i = 1; i < l.length; i++) { w += l[i][1]; q = nlerp(q, s.q[PARTE[l[i][0]]], l[i][1] / w); } return q; }
  const pernas = ['L', 'R'].filter(l => B.some(b => b.tipo === 'coxa' && b.lado === l)).map(l => { const f = t => B.findIndex(b => b.tipo === t && b.lado === l), c = f('coxa'), k = f('canela'), e = f('pe'), t = f('dedos'), C = B[c], K = B[k], E = B[e], pt = t >= 0 ? B[t].pos : ponta(E.pos);
    const d1 = v3(K.pos, C.pos, -1), d2 = v3(E.pos, K.pos, -1), X = [1, 0, 0]; return { c, k, e, t, ic: l === 'L' ? 3 : 6, it: l === 'L' ? 9 : 10, pe: PARTE['foot' + l], l1: Math.hypot(...d1), l2: Math.hypot(...d2), Bc: inv(base(d1, X)), Bk: inv(base(d2, X)), pt, dp: v3(pt, E.pos, -1), x: Math.sign(C.pos[0]) }; });
  const perna = pernas.length ? pernas[0].l1 + pernas[0].l2 : .45, quadril = B[0].pos, W = B.map(() => EU), P = B.map(b => b.pos), Lo = B.map(() => EU), n0 = neutra ? neutra.p : new Array(NC).fill(0);
  function resolver(s, { anda = 1, chao = 0 } = {}) { // anda: escala do deslocamento da raiz e dos passos à frente
    const h = [0, 1, 2].map(i => s.p[i] - n0[i]); P[0] = [quadril[0] + h[0] * perna * anda, quadril[1] + h[1] * perna, quadril[2] + h[2] * perna * anda];
    for (let i = 0; i < n; i++) { const b = B[i], pw = b.pai < 0 ? EU : W[b.pai]; if (b.pai >= 0) P[i] = v3(P[b.pai], vira(pw, b.off));
      if (b.partes) { let q = mul(inv(pw), mul(misto(b.partes, s), b.A)); if (b.max) { if (b.ant && q[0] * b.ant[0] + q[1] * b.ant[1] + q[2] * b.ant[2] + q[3] * b.ant[3] < 0) q = q.map(x => -x); if (q[3] < -.6) { q = q.map(x => -x); b.troca = 1; } b.ant = q; q = freia(q, b.max * G); if (b.troca > .02) q = nlerp(q, b.sai, b.troca); b.troca *= .86; if (b.sai) { const a = 2 * Math.acos(lim(Math.abs(q[0] * b.sai[0] + q[1] * b.sai[1] + q[2] * b.sai[2] + q[3] * b.sai[3]))); if (a > .3) q = nlerp(b.sai, q, (.3 + (a - .3) * .3) / a); } b.sai = q; } Lo[i] = q; } else Lo[i] = EU; W[i] = mul(pw, Lo[i]); }
    const g = neutra ? mul(s.q[0], inv(neutra.q[0])) : EU, gy = Math.atan2(2 * (g[3] * g[1] + g[0] * g[2]), 1 - 2 * (g[1] * g[1] + g[0] * g[0])), cy = Math.cos(gy), sy = Math.sin(gy); // a posição esculpida dos pés gira junto com o quadril
    for (const l of pernas) { const F = neutra ? mul(s.q[l.pe], inv(neutra.q[l.pe])) : s.q[l.pe], c = s.p[l.it], ox = l.pt[0] - n0[l.ic] * perna, oz = l.pt[2] - n0[l.ic + 2] * perna, frente = h[2] * perna * (anda - 1), alvo = neutra ? [s.p[l.ic] * perna + ox * cy + oz * sy + h[0] * perna * (anda - 1), l.pt[1] + (s.p[l.ic + 1] - n0[l.ic + 1]) * perna, s.p[l.ic + 2] * perna - ox * sy + oz * cy + frente] : [0, 1, 2].map(i => l.pt[i] + s.p[l.ic + i] * perna); let a = v3(alvo, vira(F, l.dp), -1);
      const baixo = Math.min(a[1] + vira(F, l.dp)[1], a[1] + vira(F, [0, l.dp[1], -.3 * l.dp[2]])[1]) - l.pt[1]; a[1] += baixo < 0 ? -baixo : -baixo * c; a[1] += chao; // sola no chão enquanto há contato; nunca abaixo dele
      const H = P[l.c], d = v3(a, H, -1), D = estica(Math.max(Math.hypot(...d), Math.abs(l.l1 - l.l2) + .02 * perna), l.l1 + l.l2), u = uni(d), q = (l.l1 ** 2 + D * D - l.l2 ** 2) / (2 * D), r = Math.sqrt(Math.max(0, l.l1 ** 2 - q * q)), eX = vira(W[0], [1, 0, -.16 * l.x]), X = uni(v3(eX, u, -dot(eX, u))), polo = cruz(u, X); // o joelho dobra sempre no mesmo eixo, mesmo com o pé atrás e no alto
      const K = v3(v3(H, u, q), polo, r), fim = v3(H, u, D); W[l.c] = mul(base(v3(K, H, -1), X), l.Bc); W[l.k] = mul(base(v3(fim, K, -1), X), l.Bk); W[l.e] = F; P[l.k] = K; P[l.e] = fim;
      Lo[l.c] = mul(inv(W[B[l.c].pai]), W[l.c]); Lo[l.k] = mul(inv(W[l.c]), W[l.k]); Lo[l.e] = mul(inv(W[l.k]), W[l.e]);
      if (l.t >= 0) { const inc = Math.atan2(2 * (F[0] * F[3]), 1 - 2 * F[0] * F[0]), solta = lim(1 - Math.max(0, baixo) / (.12 * perna)); Lo[l.t] = eixo(1, 0, 0, -Math.max(0, inc) * solta * .85); W[l.t] = mul(F, Lo[l.t]); P[l.t] = v3(fim, vira(F, l.dp)); } } // na saída o pé dobra nos dedos
    return { local: Lo, mundo: W, pos: P };
  }
  return { B, id, perna, pernas, resolver };
}

/* transição por inércia: ao trocar de gesto, o corpo parte da pose em que está e a diferença some aos poucos, sem travar em pose nenhuma */
export function criarInercia() { let ant = null, dif = null, t = 9, dur = .2; const mede = (a, s) => ({ q: a.q.map((x, i) => mul(x, inv(s.q[i]))), p: a.p.map((x, i) => x - s.p[i]) });
  return { trocar(d = .2) { this.pendente = d; }, zerar() { ant = dif = null; }, quadro(s, dt) { if (this.pendente && ant) { dif = mede(ant, s); dur = this.pendente; t = 0; } this.pendente = 0; t += dt;
    if (dif) { const x = lim(t / dur), k = (1 - x) ** 2 * (1 + 2 * x); if (x >= 1) dif = null; else s = { q: s.q.map((q, i) => mul(nlerp(EU, dif.q[i], k), q)), p: s.p.map((p, i) => i < 9 ? p + dif.p[i] * k : lim(p + dif.p[i] * k)) }; } return ant = s; } }; }

/* tempo do gesto: devagar até armar, natural no golpe, e o resto no ritmo pedido */
export function ritmo(n, t, bate, { arma, hit, volta = 1 } = {}) { const g = GESTOS[n], a = arma ?? g.arma, h = hit ?? g.bate, d = Math.min(h - a, bate * .6); return t < bate - d ? a * Math.sin(Math.PI / 2 * t / (bate - d)) ** .9 : t < bate ? a + (h - a) * (t - bate + d) / d : h + (t - bate) * volta; }
export { EMPUNHA };
