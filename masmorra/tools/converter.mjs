// Converte os arquivos originais em modelos leves para a web.
// Uso: node converter.mjs <PortalThing.fbx> <pasta texturas portal> <spiralART1.dae> <shell2.jpg> <saida>
// Dependencias: three sharp @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { weld, quantize } from '@gltf-transform/functions';

const [fbx, texDir, dae, shell, out] = process.argv.slice(2);
const SIZE = 2048;
sharp.cache(false);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function newDoc(name, attrs, indices) {
  const doc = new Document();
  const buf = doc.createBuffer();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const prim = doc.createPrimitive();
  for (const [sem, type, array] of attrs)
    prim.setAttribute(sem, doc.createAccessor().setType(type).setArray(array).setBuffer(buf));
  if (indices) prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buf));
  const mat = doc.createMaterial(name);
  prim.setMaterial(mat);
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  const tex = (n, data) => doc.createTexture(n).setMimeType('image/webp').setImage(data);
  return { doc, mat, tex };
}

// ---------- moldura do portal ----------
{
  globalThis.window = globalThis;
  globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) };
  const b = fs.readFileSync(fbx);
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  root.updateMatrixWorld(true);
  let mesh; root.traverse(o => { if (o.isMesh) mesh = o; });
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  g.scale(.01, .01, .01); // cm -> m
  const uv = Float32Array.from(g.attributes.uv.array, (v, i) => i % 2 ? 1 - v : v);
  const { doc, mat, tex } = newDoc('PortalFrame', [
    ['POSITION', 'VEC3', Float32Array.from(g.attributes.position.array)],
    ['NORMAL', 'VEC3', Float32Array.from(g.attributes.normal.array)],
    ['TEXCOORD_0', 'VEC2', uv]]);
  const load = n => sharp(path.join(texDir, `T_PortalFrame_${n}.png`)).resize(SIZE, SIZE);
  const grey = n => load(n).toColourspace('b-w').extractChannel(0).raw().toBuffer();
  const [ao, ro, me] = [await grey('AO'), await grey('Roughness'), await grey('Metallic')];
  const orm = Buffer.alloc(SIZE * SIZE * 3);
  for (let i = 0; i < SIZE * SIZE; i++) { orm[i * 3] = ao[i]; orm[i * 3 + 1] = ro[i]; orm[i * 3 + 2] = me[i]; }
  // normal map original
  const normal = await load('Normal').removeAlpha().raw().toBuffer();
  if (process.env.NORMAL_DIRECTX) for (let i = 1; i < normal.length; i += 3) normal[i] = 255 - normal[i];
  const raw = { raw: { width: SIZE, height: SIZE, channels: 3 } };
  const ormT = tex('orm', await sharp(orm, raw).webp({ quality: 82 }).toBuffer());
  mat.setBaseColorTexture(tex('base', await load('BaseColor').removeAlpha().webp({ quality: 86 }).toBuffer()))
    .setNormalTexture(tex('normal', await sharp(normal, raw).webp({ quality: 90 }).toBuffer()))
    .setOcclusionTexture(ormT).setMetallicRoughnessTexture(ormT)
    .setEmissiveTexture(tex('emissive', await load('Emissive').removeAlpha().webp({ quality: 86 }).toBuffer()))
    .setEmissiveFactor([1, 1, 1]);
  await doc.transform(weld(), quantize());
  await io.write(path.join(out, 'portal.glb'), doc);
}

// ---------- cristal (fractal espiral) ----------
{
  const s = fs.readFileSync(dae, 'utf8');
  const arr = id => s.match(new RegExp(`id="${id}-array"[^>]*>([^<]*)<`))[1].trim().split(/\s+/).map(Number);
  const P = arr('Cube-mesh-positions'), T = arr('Cube-mesh-map-0');
  const I = s.match(/<p>([^<]*)<\/p>/)[1].trim().split(/\s+/).map(Number);
  const n = I.length / 3, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const SZ = 2.464259; // escala Z do objeto no arquivo original
  for (let k = 0; k < n; k++) {
    const v = I[k * 3], t = I[k * 3 + 2];
    pos.set([P[v * 3], P[v * 3 + 1], P[v * 3 + 2] * SZ], k * 3);
    uv.set([T[t * 2], 1 - T[t * 2 + 1]], k * 2);
  }
  const { doc, mat, tex } = newDoc('Cristal', [['POSITION', 'VEC3', pos], ['TEXCOORD_0', 'VEC2', uv]]);
  mat.setDoubleSided(true).setBaseColorTexture(tex('shell', await sharp(shell).webp({ quality: 88 }).toBuffer()));
  await doc.transform(weld());
  await io.write(path.join(out, 'cristal.glb'), doc);
}
