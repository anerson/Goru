// Junta demo.js, efeitos.js e os GLBs em visualizar.html (abre sem internet).
const fs = require('fs'), path = require('path'), ids = ['agua', 'fogo', 'raio', 'espaco'], nomes = ['Água', 'Fogo', 'Raio', 'Espaço'];
const GLBS = Object.fromEntries(ids.map(i => [i, fs.readFileSync(path.join(__dirname, `espada_${i}.glb`)).toString('base64')]));
const js = require('esbuild').buildSync({ entryPoints: [path.join(__dirname, 'demo.js')], bundle: true, minify: true, write: false,
  define: { GLBS: 'GLBS_DADOS' } }).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.writeFileSync(path.join(__dirname, 'visualizar.html'), `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Espada elemental</title>
<meta name="claude:search" content="Demonstração 3D de quatro espadas elementais (água, fogo, raio e espaço), cada uma com cinco golpes de efeito especial contra um poste de treino em uma arena de pedra. Escolha a espada, clique no golpe e gire a câmera. Teste de efeitos de combate para jogo.">
<style>body{margin:0;overflow:hidden;background:#0d1017;color:#dfe5ee;font:15px system-ui,sans-serif}canvas{display:block;touch-action:none}
#fps{position:fixed;left:16px;top:16px;color:#aab4c3;font-variant-numeric:tabular-nums}footer{position:fixed;inset:auto 0 0;padding:16px;text-align:center}p{margin:0 0 12px;color:#aab4c3}div{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}#golpes{margin-bottom:12px}#golpes button{flex:0 1 auto;min-height:44px;padding:0 14px}
#elementos{flex-wrap:nowrap}button{flex:0 1 120px;min-height:48px;padding:0 8px;font:inherit;font-weight:600;color:inherit;background:#1a202c;border:2px solid #394355;border-radius:8px;cursor:pointer}
button:hover{background:#262e3d}button[aria-pressed=true]{border-color:var(--c)}button:focus-visible{outline:3px solid #fff;outline-offset:2px}</style></head>
<body><output id="fps"></output><footer><p id="aviso" aria-live="polite">Carregando</p><div id="golpes"></div><div id="elementos">${ids.map((i, k) =>
  `<button disabled data-id="${i}" style="--c:${['#3d8bff', '#ff5a26', '#ffc62e', '#9a5cff'][k]}">${nomes[k]}</button>`).join('')}</div></footer>
<script>const GLBS_DADOS=${JSON.stringify(GLBS)};${js}</script></body></html>`);
