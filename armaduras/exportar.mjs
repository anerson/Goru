// Gera glb/*.glb (completo) e glb/leve/*.glb (para jogo) e confere cada arquivo com o validador oficial da Khronos.  Uso: npm install && npm run exportar
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier as Simpl } from 'meshoptimizer';
import validator from 'gltf-validator';
import { ELEMENTOS, criarArmadura, id } from './armaduras.js';
import { criarHeroi } from './heroi.js';

globalThis.FileReader = class { // o exportador espera a API do navegador
  readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend?.(); }); }
};
const pasta = new URL('./glb/', import.meta.url); fs.mkdirSync(new URL('./leve/', pasta), { recursive: true });
let falhas = 0;
const aviso = console.warn; console.warn = (...a) => { if (!String(a[0]).includes('normalized normal')) aviso(...a); };
await Simpl.ready; Simpl.useExperimentalFeatures = true;
function aliviar(raiz, alvo = .22, erro = .035) { // reduz triângulos preservando a silhueta
  raiz.traverse(o => {
    if (!o.isMesh || o.parent.name === 'FX_Espiral') return; // fita fina demais para reduzir
    o.geometry.deleteAttribute('uv');
    const g = mergeVertices(o.geometry, 1e-4), i = new Uint32Array(g.index.array), n = Math.max(12, Math.floor(i.length * alvo / 3) * 3);
    const [novo] = Simpl.simplifyWithAttributes(i, g.attributes.position.array, 3, g.attributes.normal.array, 3, [.3, .3, .3], null, n, erro);
    g.setIndex(new THREE.BufferAttribute(novo, 1)); o.geometry = mergeVertices(g.toNonIndexed(), 1e-5);
  });
  return raiz;
}
async function salvar(obj, nome) {
  let tri = 0, malhas = 0, ruim = 0;
  obj.traverse(o => { if (!o.isMesh) return; malhas++; tri += o.geometry.index.count / 3;
    for (const a of ['position', 'normal']) for (const x of o.geometry.attributes[a].array) if (!Number.isFinite(x)) ruim++; });
  const buf = new Uint8Array(await new GLTFExporter().parseAsync(obj, { binary: true, animations: obj.animations }));
  const r = (await validator.validateBytes(buf)).issues, b = new THREE.Box3().setFromObject(obj), t = b.getSize(new THREE.Vector3());
  if (ruim || r.numErrors) { falhas++; console.log(r.messages.filter(m => m.severity === 0).slice(0, 3)); }
  fs.writeFileSync(new URL(`${nome}.glb`, pasta), buf);
  console.log(nome.padEnd(14), `${tri} tri`, `${malhas} malhas`, `${(buf.length / 1048576).toFixed(2)} MB`, `LxAxP ${[t.x, t.y, t.z].map(x => x.toFixed(2)).join(' x ')}`, `ymin ${b.min.y.toFixed(3)}`, `erros ${r.numErrors} avisos ${r.numWarnings} NaN ${ruim}`);
}
const so = process.argv[2]; // opcional: exporta só um elemento
for (const el of so === 'heroi' ? [] : so ? [so] : Object.keys(ELEMENTOS)) for (let i = 0; i < 5; i++) {
  await salvar(criarArmadura(el, i), id(el, i));
  await salvar(aliviar(criarArmadura(el, i)), `leve/${id(el, i)}`);
}
if (!so || so === 'heroi') { await salvar(criarHeroi(), 'heroi'); await salvar(criarHeroi(), 'leve/heroi'); }
if (falhas) { console.error(`${falhas} arquivo(s) com erro`); process.exit(1); }
