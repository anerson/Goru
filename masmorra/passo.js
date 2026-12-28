// O corpo do personagem em movimento: parado, em guarda, andando, correndo, pulando, golpeando, levando dano, caindo e abrindo baú.
// Usa os gestos de gestos.js e escreve direto nos ossos, então serve às duas versões do three.js (masmorra e ilha).
import { GESTOS, JEITO, EMPUNHA, amostra, ciclo, criarEsqueleto, criarInercia, eixo, girarParte, inv, mistura, mul, nlerp, nova, somar, suave, vira } from './gestos.js';
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), PALMA = .08;
// gesto de cada movimento da espada, com o instante armado e o do impacto quando não são os do próprio gesto
export const GOLPES = { horizontal: ['horizontal'], vertical: ['talho'], estocada: ['estoca'], giro: ['gira'], invocar: ['ergue'], cruzado: ['Gduplo'], passo: ['Gcombo', .3, .6], comum: [['diagonal'], ['horizontal'], ['talho']] };
const segue = (a, b, m) => a + lim(b - a, -m, m);
const RAIZ = .45; // o personagem fica no lugar durante o golpe: só parte do avanço do gesto entra

export function criarMovimento(corpo, osso) {
  const nomes = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap(l => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase'].map(n => l + n))].filter(n => osso[n]);
  const pos = {}, pai = {}; for (const n of nomes) { const b = osso[n], q = nomes.find(k => osso[k] === b.parent); pai[n] = q; pos[n] = q ? [pos[q][0] + b.position.x, pos[q][1] + b.position.y, pos[q][2] + b.position.z] : [b.position.x, b.position.y, b.position.z]; }
  const T = l => [l === 'Left' ? 1 : -1, 0, 0], dir = (a, b) => pos[b].map((v, i) => v - pos[a][i]), P = { Hips: [['hips', 1]], Spine: [['hips', .45], ['spine', .55]], Spine1: [['spine', 1]], Spine2: [['spine', .3], ['chest', .7]], Neck: [['chest', .5], ['head', .5]], Head: [['head', 1]] };
  const lista = nomes.map(n => { const l = /^(Left|Right)/.exec(n)?.[1], k = n.slice(l?.length || 0), s = l?.[0]; return [n, pai[n], pos[n], P[n] ? { partes: P[n] } : k === 'Shoulder' ? { partes: [['chest', 1]] }
    : k === 'Arm' ? { partes: [['arm' + s, 1]], dir: dir(n, l + 'ForeArm'), T: T(l) } : k === 'ForeArm' ? { partes: [['fore' + s, 1]], dir: dir(n, l + 'Hand'), T: T(l) } : k === 'Hand' ? { partes: [['hand' + s, 1]], dir: dir(l + 'ForeArm', n), T: T(l) } : { lado: s, tipo: { UpLeg: 'coxa', Leg: 'canela', Foot: 'pe', ToeBase: 'dedos' }[k] }]; });
  const esq = criarEsqueleto(lista), prova = criarEsqueleto(lista), perna = esq.perna, iM = esq.id.RightHand, cabo = mul(inv(esq.B[iM].A), EMPUNHA), dM = (() => { const d = dir('RightForeArm', 'RightHand'), l = Math.hypot(...d); return d.map(x => x / l * PALMA); })(), baixo = eixo(1, 0, 0, .42);
  const inercia = criarInercia(), zero = amostra('dor', 0); let f = 0, t = 0, ar = 0, pouso = 9, noAr = false, golpe = null, peso = 0, dor = 9, forcaDor = 0, queda = -1, uso = 9, k = 0, giro = 0, tenso = 0, base = nova(), r1 = 0, r2 = 0;
  const espada = (r, forca) => { const q = r.mundo[iM], a = mul(q, cabo), p = r.pos[iM], o = vira(q, dM); return { p: [p[0] + o[0], p[1] + o[1], p[2] + o[2]], q: nlerp(mul(a, baixo), a, forca) }; }; // fora do golpe a ponta fica mais baixa
  // instante do gesto no tempo do golpe: arma, desce na velocidade natural, e o resto sem pressa
  function relogio(g, x, bate) { const d = Math.min(g.bate - g.arma, bate * .55); return x < bate - d ? g.arma * Math.sin(Math.PI / 2 * x / (bate - d)) ** .8 : x < bate ? g.arma + (g.bate - g.arma) * (x - bate + d) / d : g.bate + (x - bate); }
  const pose = (g, x, bate) => { const s = amostra(g.n, relogio(g, x, bate)); for (const i of [0, 2, 3, 5, 6, 8]) s.p[i] *= RAIZ; return s; };
  const mov = {
    esq, perna, passo: 1, mistura: 0, get fase() { return f; }, get parado() { return 1 - k; },
    golpear(tipo, impacto, comum) { const l = GOLPES.comum, [n, arma, bate] = comum === undefined ? GOLPES[tipo] : l[comum % l.length]; golpe = { n, impacto, arma: arma ?? GESTOS[n].arma, bate: bate ?? GESTOS[n].bate }; inercia.trocar(.12); return golpe; },
    // caminho da lâmina no espaço do corpo, para o rastro e as partículas do golpe: [base, ponta] em cada instante
    caminho(ini, fim, n = 24) { const l = []; for (let i = 0; i <= n; i++) { const s = mistura(base, pose(golpe, ini + (fim - ini) * i / n, golpe.impacto), 1, 1 - k), e = espada(prova.resolver(s), 1); l.push([[0, .2, 0], [0, .98, 0]].map(v => { const o = vira(e.q, v); return [e.p[0] + o[0], e.p[1] + o[1], e.p[2] + o[2]]; })); } return x => { const u = lim((x - ini) / (fim - ini)) * n, i = Math.min(n - 1, Math.floor(u)), r = u - i; return l[i].map((a, m) => a.map((v, j) => v + (l[i + 1][m][j] - v) * r)); }; },
    ferir(forca = 1) { if (dor > .3) { dor = 0; forcaDor = lim(forca, .35, 1.1); } }, cair() { queda = 0; inercia.trocar(.15); }, levantar() { queda = -1; inercia.trocar(.3); }, usar() { uso = 0; inercia.trocar(.18); },
    /* e: { vel, ar, vy, tenso, golpe: tempo do golpe ou null, forca: 0..1, vira: quanto falta girar, sentado } */
    quadro(dt, e) {
      t += dt; const v = e.vel; r1 = segue(r1, suave(1.5, 3.2, v), dt * 7); r2 = segue(r2, suave(4.7, 6.9, v), dt * 6); const alto = lim(v / 1.5, .45, 1), J = [JEITO.anda, JEITO.trota, JEITO.corre], m = perna * (J[0].ciclo * (1 - r1) + J[1].ciclo * r1 * (1 - r2) + J[2].ciclo * r2) * (r1 < 1 ? alto + (1 - alto) * r1 : 1); k = segue(k, suave(.12, .95, v), dt * 9); f = (f + v * dt / m) % 1; mov.passo = m / 2; mov.mistura = (r1 + r2) / 2; tenso += ((e.tenso ? 1 : 0) - tenso) * Math.min(1, dt * 4); giro += (lim(e.vira || 0, -.9, .9) - giro) * Math.min(1, dt * 10);
      // parado: respira, troca o peso de perna e olha em volta; em combate, joelhos soltos e espada à frente
      let s = mistura(amostra('parado', t * .5), amostra('ofega', t * .42), .28); if (tenso > .01) s = mistura(s, amostra('guarda', t * .8), tenso * .85);
      { const a = Math.sin(t * .55), b = Math.sin(t * .37 + 1); s.p[0] += .045 * a; girarParte(s, 'hips', eixo(0, 0, 1, .03 * a)); girarParte(s, 'chest', eixo(0, 1, 0, .06 * b)); girarParte(s, 'head', eixo(0, 1, 0, (.16 * Math.sin(t * .61 + 2) + .07 * Math.sin(t * 1.3)) * (1 - tenso))); }
      if (k > 0) { let a = r1 < 1 ? ciclo(J[0], f, alto) : null; if (r1 > 0) { let b = r2 < 1 ? ciclo(J[1], f) : null; if (r2 > 0) b = b ? mistura(b, ciclo(J[2], f), r2) : ciclo(J[2], f); a = a ? mistura(a, b, r1) : b; } s = mistura(s, a, k); }
      base = s;
      if (e.ar) { if (!noAr) { noAr = true; ar = 0; inercia.trocar(.14); } ar += dt; const u = lim((e.vy ?? 0) / 4.6, -1, 1), a = mistura(amostra('salta', .42 + .18 * lim(ar / .2)), amostra('ar', t), suave(.5, -.3, u)); for (const i of [1, 4, 7]) a.p[i] -= .2; s = mistura(a, s, .25 * k); }
      else if (noAr) { noAr = false; pouso = ar > .25 ? .2 : 9; inercia.trocar(.16); }
      if (!e.ar && pouso < .66) { pouso += dt; const w = suave(.66, .4, pouso) * (1 - .55 * k); s = mistura(s, amostra('pousa', pouso), w, w * (1 - .6 * k)); }
      if (uso < 1.3) { uso += dt * (uso < .5 ? .9 : 1.1); s = mistura(s, amostra('usa', uso), suave(1.3, 1, uso) * (1 - k)); }
      if (golpe && e.golpe != null) { peso = e.forca; s = mistura(s, pose(golpe, e.golpe, golpe.impacto), peso, peso * (1 - k)); } else { if (peso > .05) inercia.trocar(.2); peso = 0; golpe = null; }
      if (giro && !peso) { girarParte(s, 'spine', eixo(0, 1, 0, giro * .18)); girarParte(s, 'chest', eixo(0, 1, 0, giro * .34)); girarParte(s, 'head', eixo(0, 1, 0, giro * .6)); } // olha para onde vai antes de o corpo virar
      if (dor < .67) { dor += dt; s = somar(s, amostra('dor', dor), zero, forcaDor * suave(.67, .45, dor)); }
      if (queda >= 0) { queda += dt; s = amostra('cai', queda); }
      s = inercia.quadro(s, dt); const r = esq.resolver(s), h = r.pos[0];
      for (let i = 0; i < nomes.length; i++) osso[nomes[i]].quaternion.set(...r.local[i]); if (!e.sentado) osso.Hips.position.set(...h);
      return espada(r, peso); },
  };
  return mov;
}
