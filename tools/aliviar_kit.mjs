// Acrescenta ao kit.bin versões leves (_leve) das peças repetidas nos andares de cima da masmorra.
// Uso: node tools/aliviar_kit.mjs masmorra/kit.bin   (precisa do pacote meshoptimizer; pode rodar de novo sem duplicar)
import fs from 'node:fs';
import { MeshoptSimplifier as M } from 'meshoptimizer';
const LEVES = { parede: .3, janela: .35, janela_vidro: .35, pilastra: .4, rosacea: .35 }, ERRO = .012;
await M.ready;
const arq = process.argv[2], b = fs.readFileSync(arq), n = b.readUInt32LE(0), base = 4 + n;
const cab = JSON.parse(b.subarray(4, 4 + n)).filter(a => !a.nome.endsWith('_leve')), corpo = []; let off = 0;
const grava = (a, buf) => { cab2.push({ ...a, off }); corpo.push(buf); off += buf.length; }, cab2 = [];
for (const a of cab) {
  const o = base + a.off, tudo = b.subarray(o, o + a.v * 12 + a.i * 4); grava(a, tudo);
  const f = LEVES[a.nome]; if (!f) continue;
  const c = Buffer.from(tudo), i16 = new Int16Array(c.buffer.slice(c.byteOffset, c.byteOffset + a.v * 8)), pos = new Float32Array(a.v * 3), idx = new Uint32Array(c.buffer.slice(c.byteOffset + a.v * 12, c.byteOffset + a.v * 12 + a.i * 4));
  for (let i = 0; i < a.v; i++) for (let j = 0; j < 3; j++) pos[i * 3 + j] = i16[i * 4 + j] / 32767 * a.esc;
  const [novo, erro] = M.simplify(idx, pos, 3, Math.floor(a.i * f / 3) * 3, ERRO, ['LockBorder']);
  const mapa = new Map(), ordem = []; const ni = novo.map(v => { if (!mapa.has(v)) { mapa.set(v, ordem.length); ordem.push(v); } return mapa.get(v); });
  const P = Buffer.concat(ordem.map(v => tudo.subarray(v * 8, v * 8 + 8))), N = Buffer.concat(ordem.map(v => tudo.subarray(a.v * 8 + v * 4, a.v * 8 + v * 4 + 4)));
  grava({ ...a, nome: a.nome + '_leve', v: ordem.length, i: ni.length }, Buffer.concat([P, N, Buffer.from(ni.buffer, ni.byteOffset, ni.byteLength)]));
  console.log(a.nome, a.i / 3, '->', ni.length / 3, 'triângulos, desvio', (erro * a.esc * 100).toFixed(1), 'cm (aprox.)');
}
let j = JSON.stringify(cab2); j += ' '.repeat((4 - Buffer.byteLength(j) % 4) % 4); const h = Buffer.alloc(4); h.writeUInt32LE(Buffer.byteLength(j));
fs.writeFileSync(arq, Buffer.concat([h, Buffer.from(j), ...corpo])); console.log(fs.statSync(arq).size, 'bytes');
