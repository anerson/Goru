// Dá mais juntas aos mobs sem refazer a malha: o peso que cada osso já tinha é repartido entre ele e as juntas novas.
// Humanoides ganham tórax, pés e panos (costas e lados); lobo e urso ganham tórax, crânio, patas e cauda em três partes.
// uso: node juntas.mjs <entrada.rig.glb> <saida.rig.glb>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { prune } from '@gltf-transform/functions';
const [ent, sai] = process.argv.slice(2), nome = ent.split('/').pop().split('.')[0], PANO = ['thaldric', 'zugveil', 'elyndra', 'draevyra'].includes(nome);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), d = await io.read(ent), root = d.getRoot(), buf = root.listBuffers()[0], sk = root.listSkins()[0], js = sk.listJoints(), nos = Object.fromEntries(root.listNodes().map(n => [n.getName(), n])), por = Object.fromEntries(js.map((n, i) => [n.getName(), i]));
if (nos.torax) throw Error('já tem as juntas novas: use o modelo original'); const quad = !!nos.thighHN;
const pai = n => root.listNodes().find(q => q.listChildren().includes(n)), pos = n => { const p = [0, 0, 0]; for (let q = n; q; q = pai(q)) q.getTranslation().forEach((v, i) => p[i] += v); return p; };
const P0 = Object.fromEntries(Object.entries(nos).filter(([k]) => k in por || k.startsWith('foot')).map(([k, n]) => [k, pos(n)])), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pr = root.listMeshes()[0].listPrimitives()[0], pa = pr.getAttribute('POSITION'), ja = pr.getAttribute('JOINTS_0'), wa = pr.getAttribute('WEIGHTS_0'), N = pa.getCount(), nJ = [...js], W = [], X = [];
for (let i = 0; i < N; i++) { const j = ja.getElement(i, []), w = wa.getElement(i, []), o = {}; j.forEach((k, q) => { if (w[q] > 0) o[js[k].getName()] = (o[js[k].getName()] || 0) + w[q]; }); W.push(o); X.push(pa.getElement(i, [])); }
function junta(k, em, dono) { P0[k] = em; const n = d.createNode(k).setTranslation(em.map((v, i) => v - P0[dono][i])); nos[dono].addChild(n); nos[k] = n; nJ.push(n); }
function mudar(k, dono) { const n = nos[k]; pai(n).removeChild(n); n.setTranslation(P0[k].map((v, i) => v - P0[dono][i])); nos[dono].addChild(n); }
const passar = (de, para, f) => W.forEach((o, i) => { if (!o[de]) return; const k = f(X[i]); if (k <= 0) return; o[para] = (o[para] || 0) + o[de] * k; o[de] *= 1 - k; });
const eixo = (a, b) => { const v = b.map((x, i) => x - a[i]), l = v.reduce((s, x) => s + x * x, 0); return x => x.reduce((s, q, i) => s + (q - a[i]) * v[i], 0) / l; };

if (!quad) passar('hips', 'chest', x => sm(P0.hips[1] + .02, P0.chest[1] + .06, x[1])); // cintura para cima acompanha o tronco, não o quadril
{ const a = P0.chest, b = P0.head, t = eixo(a, b); junta('torax', mix(a, b, .5), 'chest'); passar('chest', 'torax', x => sm(.2, .85, t(x))); for (const k of ['head', 'armN', 'armF', 'thighFN', 'thighFF']) if (nos[k]) mudar(k, 'torax'); }
for (const l of quad ? ['HN', 'HF', 'FN', 'FF'] : ['N', 'F']) { const f = P0['foot' + l]; if (!f) continue; junta('pe' + l, f, 'shin' + l); passar('shin' + l, 'pe' + l, x => (1 - sm(f[1] + .02, f[1] + .1, x[1])) * (1 - sm(.1, .2, Math.hypot(x[0] - f[0] - .03, x[2] - f[2])))); }
if (quad) { const ponta = Math.max(...X.map((x, i) => W[i].head > .5 ? x[0] : -9)), a = P0.head, b = [ponta, a[1], a[2]], t = eixo(a, b); junta('cranio', mix(a, b, .36), 'head'); passar('head', 'cranio', x => sm(.2, .52, t(x))); }
if (nos.tail) { let fim = null, longe = 0; X.forEach((x, i) => { const r = Math.hypot(...x.map((v, k) => v - P0.tail[k])); if (W[i].tail > .8 && r > longe) { longe = r; fim = x; } }); const t = eixo(P0.tail, fim); junta('tail2', mix(P0.tail, fim, .33), 'tail'); junta('tail3', mix(P0.tail, fim, .66), 'tail2'); passar('tail', 'tail2', x => sm(.2, .46, t(x))); passar('tail2', 'tail3', x => sm(.53, .79, t(x))); }
if (PANO) { const [hx, hy, hz] = P0.hips, alto = Math.max(hy, .42), r = .09; // de baixo do quadril até a barra
  for (const [k, dx, dz] of [['T', -r, 0], ['N', 0, r], ['F', 0, -r]]) { junta(`pano${k}1`, [hx + dx, alto * .88, hz + dz], 'hips'); junta(`pano${k}2`, [hx + dx * 1.4, alto * .46, hz + dz * 1.4], `pano${k}1`); }
  W.forEach((o, i) => { if (!o.hips) return; const [x, y, z] = X[i], ax = x - hx, az = z - hz, l = Math.hypot(ax, az) || 1, k = .92 * (1 - sm(alto * .35, alto * .92, y)) * sm(.02, .09, l), b = 1 - sm(alto * .18, alto * .6, y), de = o.hips; if (k <= 0) return;
    for (const [n, c] of [['T', -ax / l], ['N', az / l], ['F', -az / l]]) { const p = de * k * Math.max(0, c) ** 2; if (p <= 0) continue; o[`pano${n}1`] = (o[`pano${n}1`] || 0) + p * (1 - b); o[`pano${n}2`] = (o[`pano${n}2`] || 0) + p * b; o.hips -= p; } }); }
const ord = Object.fromEntries(nJ.map((n, i) => [n.getName(), i])), J = new Uint8Array(N * 4), Q = new Uint8Array(N * 4), dono = {}; let corte = 0;
W.forEach((o, i) => { const l = Object.entries(o).filter(q => q[1] > .002).sort((a, b) => b[1] - a[1]); corte = Math.max(corte, l.slice(4).reduce((s, q) => s + q[1], 0)); const q = l.slice(0, 4), s = q.reduce((a, b) => a + b[1], 0); let resto = 255; q.forEach(([k, w], n) => { const v = n ? Math.round(w / s * 255) : 0; J[4 * i + n] = ord[k]; Q[4 * i + n] = v; resto -= v; }); Q[4 * i] = resto; dono[l[0][0]] = (dono[l[0][0]] || 0) + 1; });
pr.setAttribute('JOINTS_0', d.createAccessor().setType('VEC4').setArray(J).setBuffer(buf)).setAttribute('WEIGHTS_0', d.createAccessor().setType('VEC4').setArray(Q).setNormalized(true).setBuffer(buf));
const ibm = new Float32Array(16 * nJ.length); nJ.forEach((n, i) => { const p = P0[n.getName()]; ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], 16 * i); if (!js.includes(n)) sk.addJoint(n); });
sk.setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf)); await d.transform(prune({ keepLeaves: true })); await io.write(sai, d);
console.log(nome, nJ.length + ' ossos', 'maior peso cortado', corte.toFixed(2), Object.entries(dono).map(([k, n]) => k + ' ' + Math.round(n / N * 100) + '%').join(' '));
