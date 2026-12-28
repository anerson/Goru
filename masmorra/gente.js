// Movimento dos mobs de duas pernas: os mesmos gestos do personagem, somados à pose esculpida de cada modelo.
// O modelo olha para +x e o motor para +z; a conversão fica toda aqui. Capa e saia são pêndulos presos ao quadril.
import { GESTOS, JEITO, amostra, ciclo, criarEsqueleto, criarInercia, eixo, girarParte, inv, mistura, mul, nlerp, rebase, somar, suave, EU } from './gestos.js';
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), NEUTRA = amostra('Gparado', 0), MEDIA = amostra('parado', 0), DOR0 = amostra('Gdor', 0), TAU = Math.PI * 2;
// gesto de cada um dos 5 ataques (ordem de attacks.js); os números trocam o instante armado e o do impacto
const ATAQUES = {
  thaldric: [['Gcorta'], ['Gestoca'], ['Gescudo'], ['Gmartela'], ['Gcombo', .3, .57]],
  zugveil: [['arremessa'], ['conjura', .9, 1.62], ['ergue'], ['Gduplo'], ['evoca', 2.5, 3.35]],
  elyndra: [['diagonal'], ['gira'], ['ergue'], ['Gmartela'], ['estoca']],
  stoneguard: [['Gsoca'], ['Gmartela'], ['arremessa'], ['Gescudo'], ['Gmartela']],
  draevyra: [['Gcorta'], ['ergue'], ['conjura', .9, 1.62], ['gira'], ['Gmartela']],
};
// limite de giro (graus) de ombro, cotovelo e tronco: as malhas são uma peça só e rasgam se o braço abrir demais
const LIMITE = { thaldric: [80, 75, 34], zugveil: [55, 60, 30], elyndra: [75, 75, 36], stoneguard: [55, 50, 28], draevyra: [80, 75, 36] };
const gesto = (n, t) => n[0] === 'G' ? amostra(n, t) : rebase(amostra(n, t), MEDIA, NEUTRA);

export function criarGente(tipo, h, ossos, repouso) { // repouso: posição de cada osso no modelo parado, em alturas do mob
  const [mo, mc, mt] = LIMITE[tipo], P = Object.fromEntries(Object.entries(repouso).map(([k, [x, y, z]]) => [k, [-z, y, x]])), tem = n => ossos[n], dir = (a, b) => P[b].map((v, i) => v - P[a][i]);
  const lados = [['N', 'R', -1], ['F', 'L', 1]], lista = [['hips', null, { partes: [['hips', 1]], solto: 1 }], ['chest', 'hips', { partes: [['hips', .35], ['spine', .65]], solto: 1, max: mt }], ['torax', 'chest', { partes: [['spine', .2], ['chest', .8]], solto: 1, max: mt }], ['head', 'torax', { partes: [['head', 1]], solto: 1, max: 48 }]];
  for (const [l, s, x] of lados) { if (tem('arm' + l)) { const d = dir('arm' + l, 'fore' + l), T = [x, 0, 0]; lista.push(['arm' + l, 'torax', { partes: [['arm' + s, 1]], dir: d, T, solto: 1, max: mo }], ['fore' + l, 'arm' + l, { partes: [['fore' + s, 1]], dir: d, T, solto: 1, max: mc }]); if (tem('hand' + l)) lista.push(['hand' + l, 'fore' + l, { partes: [['hand' + s, 1]], dir: d, T, solto: 1, max: 40 }]); }
    if (tem('thigh' + l)) lista.push(['thigh' + l, 'hips', { tipo: 'coxa', lado: s }], ['shin' + l, 'thigh' + l, { tipo: 'canela', lado: s }], ['pe' + l, 'shin' + l, { tipo: 'pe', lado: s }]); }
  const esq = criarEsqueleto(lista.map(([n, p, o]) => [n, p, P[n], o]), { neutra: NEUTRA, ponta: p => [p[0], .01, p[2] + .07] }), perna = esq.perna, anda = esq.pernas.length > 0, J = JEITO.pesado, PASSO = tipo === 'stoneguard' ? .8 : 1, inercia = criarInercia(), tam = lim((5 / h) ** .3, .68, 1.1);
  // ao andar, os pés passam por baixo do quadril mesmo que a pose esculpida seja de passo aberto
  const centro = esq.pernas.map(l => [l.ic, NEUTRA.p[l.ic + 2] - (l.pt[2] - P[esq.B[l.c].nome][2]) / perna]), avanco = {}; for (const [n] of ATAQUES[tipo]) { const g = GESTOS[n]; let m = 0; for (let t = 0; t <= g.dur; t += .05) m = Math.max(m, (gesto(n, t).p[2] - NEUTRA.p[2]) * perna); avanco[n] = m; }
  const panos = ['T', 'N', 'F'].filter(k => tem('pano' + k + '1')).map(k => ({ k, a: [0, 0], v: [0, 0], b: [0, 0], w: [0, 0], pos: null, vel: [0, 0] }));
  let t = Math.random() * 9, modo = '', dor = 9, forca = 1, reuso = null;
  // mob → motor: (x, y, z) vira (-z, y, x); o giro volta pelo caminho inverso
  const por = (n, q) => ossos[n].quaternion.set(q[2], q[1], -q[0], q[3]);
  /* e: { anda, passada, olha, aviso: 0..1 ou null, ataque, T, impacto, fim, folga, tonto, transe, onda, queda, x, z: lugar no mundo em alturas, yaw } */
  function quadro(dt, e) {
    t += dt * tam; const [n, a0, b0] = e.ataque == null ? [] : ATAQUES[tipo][e.ataque], g = n && GESTOS[n], arma = a0 ?? g?.arma, bate = b0 ?? g?.bate, novo = e.queda >= 0 ? 'cai' : e.transe >= 0 ? 'fase' : n ? 'ataque' + (e.T == null ? 0 : 1) : e.tonto ? 'tonto' : 'livre';
    if (novo !== modo) { if (novo !== 'ataque1' && modo) inercia.trocar({ cai: .2, fase: .3, ataque0: .28, tonto: .25, livre: .45 }[novo] / tam ** .5); modo = novo; }
    let s, passos = 1; const k = e.anda;
    if (modo === 'cai') s = gesto('Gcai', e.queda * lim(tam * 1.15, .8, 1.1));
    else if (modo === 'fase') s = gesto('evoca', 2.1 + (e.transe < e.onda ? e.transe : e.onda) / e.onda * 1.25 + Math.max(0, e.transe - e.onda) * .8); // junta força e solta junto com a onda
    else if (n) { let x; if (e.T == null) { const c = e.aviso; x = arma * (1 - (1 - lim(c * 1.25)) ** 2.4) * (.94 + .06 * c); } else { const d = Math.min((bate - arma) * 1.25, e.impacto * .95), u = e.T - e.impacto; x = u < -d ? arma : u < 0 ? bate + (bate - arma) * u / d : bate + u * lim((g.dur - bate) / Math.max(.3, e.fim - e.impacto - .15), .45, 1); }
      s = gesto(n, x); const m = avanco[n]; if (m > .01) passos = lim((e.folga ?? 9) / m, 0, 1); if (e.T == null) { const r = Math.sin(t * 2.4) * .02; girarParte(s, 'chest', eixo(1, 0, 0, r)); } }
    else { const v = t * .62; s = amostra('Gparado', v); const a = Math.sin(t * .7), b = Math.sin(t * .43 + 1); s.p[0] += .05 * a; girarParte(s, 'hips', eixo(0, 0, 1, .035 * a)); girarParte(s, 'chest', eixo(0, 1, 0, .07 * b)); girarParte(s, 'head', eixo(0, 1, 0, .1 * Math.sin(t * .9 + 2)));
      if (e.tonto) { s = mistura(s, gesto('ofega', t * 1.1), .8, .5); girarParte(s, 'chest', eixo(1, 0, 0, .22 + .05 * Math.sin(t * 5))); girarParte(s, 'head', eixo(1, 0, 0, .3)); }
      if (k > .01) { const c = ciclo(J, e.passada, PASSO); if (anda) { c.p[1] += NEUTRA.p[1]; for (const [i, z] of centro) { c.p[i] += NEUTRA.p[i]; c.p[i + 1] += NEUTRA.p[i + 1]; c.p[i + 2] += z; } s = mistura(s, c, k); } else { s = mistura(s, c, k * .55, 0); girarParte(s, 'chest', eixo(1, 0, 0, .12 * k)); } } }
    if (e.olha && modo !== 'cai' && modo !== 'fase') { const w = n ? .35 : 1, [y, z] = e.olha; girarParte(s, 'spine', eixo(0, 1, 0, y * .15 * w)); girarParte(s, 'chest', eixo(0, 1, 0, y * .35 * w)); girarParte(s, 'head', mul(eixo(0, 1, 0, y * w), eixo(1, 0, 0, -z * w))); }
    if (dor < .7 && modo !== 'cai') { dor += dt * tam; s = somar(s, amostra('Gdor', dor), DOR0, forca * suave(.7, .4, dor)); }
    s = inercia.quadro(s, dt); const r = esq.resolver(s, { anda: passos });
    for (let i = 0; i < esq.B.length; i++) por(esq.B[i].nome, r.local[i]); const p = r.pos[0]; ossos.hips.position.set(p[2], anda ? p[1] : P.hips[1] + (p[1] - P.hips[1]) * .35, -p[0]);
    if (panos.length) tecido(dt, e, r); return reuso = r;
  }
  // cada pano é um pêndulo duplo: fica para trás quando o corpo anda, passa do ponto quando ele para, e a perna o empurra
  function tecido(dt, e, r) {
    const W = r.mundo[0], c = Math.cos(e.yaw), sn = Math.sin(e.yaw), hq = r.pos[0], mz = e.x + (hq[2] * c), wx = mz + (-hq[0]) * sn, wz = e.z - hq[2] * sn + (-hq[0]) * c, passo = Math.min(dt, .05), N = Math.max(1, Math.ceil(passo * 90)), d = passo / N, gy = Math.atan2(2 * (W[3] * W[1] + W[0] * W[2]), 1 - 2 * (W[1] * W[1] + W[0] * W[0])), Y = eixo(0, 1, 0, gy), meio = nlerp(EU, mul(inv(Y), W), .45), base = mul(inv(W), Y);
    for (const p of panos) { let ax = 0, az = 0, vf = 0; if (p.pos && dt > 0) { const vx = (wx - p.pos[0]) / dt, vz = (wz - p.pos[1]) / dt, f = Math.hypot(vx, vz) > 6 ? null : [vx * c - vz * sn, vx * sn + vz * c]; if (f) { ax = lim((f[0] - p.vel[0]) / dt, -14, 14); az = lim((f[1] - p.vel[1]) / dt, -14, 14); vf = f[0]; p.vel = f; } } p.pos = [wx, wz];
      const l = p.k === 'T' ? null : esq.id['thigh' + p.k], cx = l === undefined || l === null ? 0 : 2 * Math.asin(lim(r.mundo[l][0], -1, 1)), atras = p.k === 'T' && anda ? Math.max(0, ...esq.pernas.map(q => 2 * Math.asin(lim(r.mundo[q.c][0], -1, 1)))) * .55 : 0; // giro em x > 0 leva a ponta de baixo para trás
      const alvo = [lim(vf * .55, -.3, .5) + cx * .45 + atras + .03 * Math.sin(t * 1.3 + p.k.charCodeAt(0)), .04 * Math.sin(t * .9 + p.k.charCodeAt(0))], f1 = 1.25 * tam * TAU, f2 = 1.0 * tam * TAU;
      for (let i = 0; i < N; i++) for (let q = 0; q < 2; q++) { const ac = (q ? az : ax) * .55; p.v[q] = (p.v[q] + d * (f1 * f1 * (alvo[q] - p.a[q]) + ac)) / (1 + 2 * .28 * f1 * d); p.a[q] = lim(p.a[q] + p.v[q] * d, -.75, .9); p.w[q] = (p.w[q] + d * f2 * f2 * (p.a[q] * 1.25 - p.b[q])) / (1 + 2 * .24 * f2 * d); p.b[q] += p.w[q] * d; }
      const G = a => mul(eixo(1, 0, 0, a[0]), eixo(0, 0, 1, a[1])); por(`pano${p.k}1`, mul(base, mul(G(p.a), meio))); por(`pano${p.k}2`, G([lim(p.b[0] - p.a[0], -.5, .5), lim(p.b[1] - p.a[1], -.5, .5)])); }
  }
  return { esq, ciclo: anda ? J.ciclo * perna * PASSO : .6, quadro, ferir(k) { if (dor > .25) { dor = 0; forca = lim(k, .3, 1); } }, zerar() { inercia.zerar(); modo = ''; dor = 9; for (const p of panos) p.pos = null; }, get pose() { return reuso; } };
}
