// Gera ataques.html: um arquivo so, com codigo e modelos embutidos.
import {build} from 'esbuild';import fs from 'fs';import {fileURLToPath} from 'url';
const aqui=fileURLToPath(new URL('.',import.meta.url));
const falta=['thaldric','zugveil','elyndra','stoneguard','draevyra','bear','wolf'].filter(n=>!fs.existsSync(aqui+`modelos/${n}.rig.glb`));
if(falta.length){console.error('Faltam modelos em mobs/modelos: '+falta.map(n=>n+'.rig.glb').join(', ')+'. Veja o README.');process.exit(1)}
const r=await build({entryPoints:[aqui+'src/visualizador.js'],bundle:true,minify:true,loader:{'.glb':'binary'},write:false,logLevel:'warning'});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
fs.writeFileSync(aqui+'ataques.html',fs.readFileSync(aqui+'pagina.html','utf8').replace('<!--CODIGO-->',()=>`<script>${js}</script>`));console.log('ataques.html pronto');
