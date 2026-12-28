import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify,quantize,textureCompress,prune,dedup,normals} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
await MeshoptSimplifier.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [,,F,N,ALVO]=process.argv;await go(F,N,+ALVO||60000);
async function go(f,name,target){const d=await io.read(f);let t=0;for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives())t+=p.getIndices().getCount()/3;
await d.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:Math.min(1,target/t),error:name=='wolf'?0.02:0.02}),...(name=='wolf'?[normals({overwrite:true}),weld()]:[]),dedup(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:80}),quantize());
let u=0;for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives())u+=p.getIndices().getCount()/3;
const b=await io.writeBinary(d);fs.writeFileSync(name+'.min.glb',b);console.log(name,t,'->',u,(b.length/1e6).toFixed(2)+'MB')}
