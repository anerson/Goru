import * as THREE from 'three';
import { lerKit, construir } from './mundo.js';
import { mover, chao } from './fisica.js';
import { criarMobs } from './mobs.js';
import { DEFESA, recebido, criarCombate } from './combate.js';
import { criarHeroi, ARMADURAS, ELEMENTOS } from './heroi.js';
import { criarBaus } from './bau.js';
import { C } from './planta.js';

const $ = i => document.getElementById(i), toque = matchMedia('(pointer:coarse)').matches, calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NL = toque ? 5 : 8; // luzes de tocha simultâneas

async function baixar(url) {
  const r = await fetch(url); if (!r.ok) throw Error('HTTP ' + r.status);
  const l = r.body.getReader(), ps = []; let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; ps.push(value); n += value.length; $('estado').textContent = `Carregando pedras: ${(n / 1048576).toFixed(1).replace('.', ',')} MB`; }
  const u = new Uint8Array(n); let o = 0; for (const p of ps) { u.set(p, o); o += p.length; } return u.buffer;
}

const lembrar = (k, v) => { try { if (v === undefined) return localStorage.getItem('goru-' + k); localStorage.setItem('goru-' + k, v); } catch { return null; } }; // sem armazenamento, só não lembra

async function iniciar(salvo) {
  const kit = lerKit(await baixar('./kit.bin')); $('estado').textContent = 'Erguendo as salas'; await new Promise(r => setTimeout(r, 30));
  const rend = new THREE.WebGLRenderer({ canvas: $('tela'), antialias: !toque, powerPreference: 'high-performance' });
  let pr = Math.min(devicePixelRatio, toque ? 1.25 : 1.5); rend.setPixelRatio(pr);
  rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = 1.05; rend.shadowMap.enabled = true; rend.shadowMap.type = THREE.PCFShadowMap;
  const cena = new THREE.Scene(); cena.background = new THREE.Color(0x0a0c12); cena.fog = new THREE.FogExp2(0x0a0c12, .017);
  const cam = new THREE.PerspectiveCamera(72, 1, .06, 110); cam.rotation.order = 'YXZ';

  const tempo = { value: 0 }, altura = { value: 800 };
  const matChama = cor => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tempo, altura, cor: { value: new THREE.Color(cor) } },
    vertexShader: 'attribute float t; uniform float altura; varying float s, v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); s=position.x*3.7+position.z*2.3; v=exp(p.z*.022); gl_Position=projectionMatrix*p; gl_PointSize=t*altura*.62/-p.z; }',
    fragmentShader: `uniform float tempo; uniform vec3 cor; varying float s, v;
      void main(){ vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float w=sin(tempo*9.+s+p.y*5.)*.09+sin(tempo*15.+s*2.+p.y*9.)*.05; float k=clamp((p.y+.42)/1.05,0.,1.);
      float l=.24*sqrt(max(k,0.))*(1.-k)*2.1; float f=smoothstep(l,l*.25,abs(p.x+w*k))*step(.001,l)*step(-.42,p.y); float halo=exp(-dot(p,p)*5.)*.3*max(0.,1.-dot(p,p));
      vec3 c=mix(cor*1.6,vec3(1.,.95,.75)*2.,smoothstep(.5,0.,k)*f)*f+cor*halo; gl_FragColor=vec4(c*v,1.); }`,
  });
  const mundo = construir(cena, kit, matChama), salas = mundo.areas.filter(a => a.sala);

  const mobs = criarMobs({ cena, mundo, rend, toque, altura, ferirJogador: (d, m) => combate.ferir(d, m), aoMorrer: m => combate.mobMorreu(m),
    aoFase: (m, n) => { golpeSom('fase'); placa(m.fases[n].nome, `${n + 1}ª fase: afaste-se da onda`); } });
  const placa = (a, b) => { $('sala').textContent = a; $('uso').textContent = b; $('placa').classList.remove('on'); void $('placa').offsetWidth; $('placa').classList.add('on'); };

  /* luzes: um conjunto fixo que acompanha o jogador */
  cena.add(new THREE.HemisphereLight(0x8c98b8, 0x3a2c22, .42));
  const pontos = Array.from({ length: NL }, () => { const l = new THREE.PointLight(0xffffff, 0, 13, 1.7); cena.add(l); return l; });
  const focos = [0, 1].map(() => {
    const l = new THREE.SpotLight(0xffffff, 0, 60, .95, .9, 1.6); l.castShadow = true; l.shadow.mapSize.setScalar(toque ? 1024 : 2048); l.shadow.autoUpdate = false;
    l.shadow.camera.near = .5; l.shadow.bias = -.0004; l.shadow.normalBias = .05; cena.add(l, l.target); l.sala = null; return l;
  });
  const p0 = { x: 8, y: 0, z: -6.8 }, j = { ...p0, yaw: Math.PI, pitch: 0, vx: 0, vz: 0, vy: 0, ar: false, passo: 0 };
  let ativo = false, atual = null; mundo.runas.forEach(r => { r.visible = false; });
  if (salvo?.p) Object.assign(j, salvo.p);

  /* combate: morrer ou vencer abre o aviso do fim */
  function aviso(titulo, texto, ...bs) { travou = false; document.exitPointerLock?.(); pausar(); document.body.classList.add('fim'); $('fim').firstElementChild.textContent = titulo; $('fim').children[1].textContent = texto;
    [...$('fim').querySelectorAll('button')].forEach((b, i) => { b.textContent = bs[i][0]; b.onclick = () => { document.body.classList.remove('fim'); bs[i][1](); }; }); $('fim').querySelector('button').focus(); }
  const combate = criarCombate({ cena, cam, mundo, mobs, j, rend, altura, som: tipo => golpeSom(tipo),
    aoCair: m => { const n = atual.sala || 1; aviso('Você caiu', `${m.nome} venceu desta vez. As salas já limpas continuam limpas e a armadura é sua.`, ['Tentar a sala de novo', () => { combate.renascer(); irPara(n); entrar(); }], ['Renascer na ilha', () => { combate.renascer(); irParaIlha(); }]); },
    aoLimpar: a => { lembrar('limpa', a.sala); surgirBau(a.sala); placa(a.id === 'chefe' ? 'Draevyra caiu' : 'Sala limpa', 'Há um baú esperando por você'); } });
  const vencer = () => setTimeout(() => aviso('Masmorra vencida', 'Draevyra caiu e a catedral está em silêncio.', ['Jogar de novo', () => { recomecar(); irPara(1); entrar(); }], ['Voltar à ilha', () => { recomecar(); irParaIlha(); }]), 2600);
  const recomecar = () => { baus.recolher(); lembrar('limpa', 0); combate.recomecar(); };

  /* baú: guarda a armadura da sala; o da chefe guarda o coração dela, que aumenta a vida */
  const VIDA_CORACAO = 125; let ganho = null;
  const baus = criarBaus({ mundo, j, rend, cam, cena,
    aoAbrir: n => { golpeSom('bau'); ganho = conquistar(n); }, // salva ao abrir: sair no meio da animação não perde o prêmio
    aoEntregar: n => { combate.vida = combate.vidaMax;
      if (n === 5) { placa(ganho ? 'Coração de Draevyra' : 'Vida restaurada', ganho ? `Sua vida máxima agora é ${combate.vidaMax}` : 'O coração já é seu'); vencer(); }
      else if (ganho) { const antes = combate.defesa; vestirArmadura(ganho); const [el, k] = ganho.split('-'); placa(ARMADURAS[el][k - 1], `Defesa ${antes} para ${combate.defesa}: você recebe ${Math.round(100 - 100 * recebido(combate.defesa))}% menos dano`); }
      else placa('Vida restaurada', 'Você já tem a armadura deste baú'); } });
  const surgirBau = n => baus.surgir(n, n === 5 ? null : veste.replace(/\d$/, n + 1));

  /* personagem: visto de trás por padrão; V alterna com a primeira pessoa */
  let heroi = null, fora = true, veste = salvo?.veste || lembrar('veste') || 'fogo-1';
  // salas vencidas em ordem (0 a 5): a sala n entrega o nível n + 1, nos quatro elementos
  let vencidas = Math.min(5, Math.max(0, Math.floor(+(salvo?.vencidas ?? lembrar('salas')) || 0))); const nivelMax = () => Math.min(5, vencidas + 1);
  const nivel = () => +veste.split('-')[1]; if (!/^(fogo|agua|raio|espaco)-[1-5]$/.test(veste)) veste = 'fogo-1'; if (nivel() > nivelMax()) veste = veste.replace(/\d$/, nivelMax()); combate.defesa = DEFESA[nivel() - 1];
  if (vencidas >= 5) combate.vida = combate.vidaMax = VIDA_CORACAO;
  function conquistar(sala) { // devolve a armadura nova (ou 'coracao'), ou nada se o baú desta sala já tinha sido aberto antes
    if (sala <= vencidas) return null; vencidas = sala; lembrar('salas', vencidas); listarSalas(); armario(); resumo(); if (sala === 5) { combate.vida = combate.vidaMax = VIDA_CORACAO; return 'coracao'; } return veste.replace(/\d$/, nivelMax());
  }
  if (+lembrar('limpa') === vencidas + 1 && vencidas < 5) { mobs.limpar(vencidas + 1); combate.abrir(salas.find(s => s.sala === vencidas + 1).id); surgirBau(vencidas + 1); } // venceu a sala, mas saiu sem abrir o baú
  const alternarCamera = () => { fora = !fora; $('camera').setAttribute('aria-pressed', !fora); };
  async function vestirArmadura(id) { if (+id.split('-')[1] > nivelMax()) return; veste = id; combate.defesa = DEFESA[nivel() - 1]; armario(); resumo(); try { if (await heroi.trocar(id)) { lembrar('veste', id); armario(); } } catch (e) { console.warn('Armadura não carregou:', id, e?.message || e); $('estado').textContent = 'Essa armadura não carregou. Escolha de novo.'; } }
  function armario() { const [el, n] = veste.split('-');
    $('armario').innerHTML = `<div role="group" aria-label="Elemento da armadura">${Object.entries(ELEMENTOS).map(([k, nome]) => `<button data-v="${k}-${n}" aria-pressed="${k === el}">${nome}</button>`).join('')}</div><div role="group" aria-label="Armadura">${ARMADURAS[el].map((nome, i) => `<button data-v="${el}-${i + 1}" aria-pressed="${i + 1 == n}"${i < nivelMax() ? '' : ' disabled'}>${nome}<small>${i < nivelMax() ? 'Defesa ' + DEFESA[i] : 'Vença a sala ' + i}</small></button>`).join('')}</div>`; }
  $('armario').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) { vestirArmadura(v); $('armario').querySelector(`[data-v="${v}"]`)?.focus(); } }; $('camera').onclick = alternarCamera;

  /* criador: abre por cima do menu e devolve a receita do personagem */
  let quem = salvo?.quem || (() => { try { return JSON.parse(lembrar('personagem')); } catch { return null; } })(), elmo = lembrar('elmo') !== 'nao', criador = null, depois = null, semCriar = false;
  const pintarQuem = () => { $('elmo').setAttribute('aria-pressed', elmo); $('criar').textContent = quem ? 'Mudar personagem' : 'Criar personagem'; }; pintarQuem();
  const rotulo = () => novo ? quem || semCriar ? 'Nascer na ilha' : 'Criar personagem e jogar' : 'Continuar';
  $('elmo').onclick = () => { elmo = !elmo; lembrar('elmo', elmo ? 'sim' : 'nao'); heroi?.mostrarElmo(elmo); pintarQuem(); };
  function abrirCriador(fim) { if (criador) return; depois = fim; criador = document.createElement('iframe'); criador.id = 'criador'; criador.title = 'Criador de personagem'; criador.src = import.meta.resolve('personagem/index.html') + '?jogo#corpo'; criador.onload = () => criador?.contentWindow.focus(); document.body.append(criador); }
  $('criar').onclick = () => abrirCriador();
  async function trocarHeroi() {
    const novoHeroi = await criarHeroi({ cena, cam, mundo, rend, j, receita: quem, elmo }), velho = heroi; await novoHeroi.trocar(veste).catch(e => console.warn('Armadura não carregou:', e?.message || e));
    heroi = novoHeroi; combate.heroi = heroi; velho?.sair();
  }
  addEventListener('message', async e => { if (!criador || e.source !== criador.contentWindow || e.data?.goru !== 'personagem') return;
    criador.remove(); criador = null; const S = e.data.S, seguir = depois; depois = null; semCriar = true; focus(); if (!S) { $('entrar').textContent = rotulo(); return; }
    const primeiro = !quem; quem = S; lembrar('personagem', JSON.stringify(S)); if (primeiro) { elmo = false; lembrar('elmo', 'nao'); } pintarQuem(); // quem acabou de fazer um rosto quer vê-lo
    $('entrar').disabled = $('criar').disabled = true; $('estado').textContent = 'Vestindo o personagem'; try { await trocarHeroi(); resumo(); } catch (x) { console.warn(x); $('estado').textContent = 'O personagem não carregou. Tente de novo.'; }
    $('entrar').disabled = $('criar').disabled = false; $('entrar').textContent = rotulo(); seguir?.(); });

  const areaEm = (x, z) => mundo.areas[mundo.solo.get(Math.floor(x / C) + ',' + Math.floor(z / C))];
  const dist = a => Math.hypot(Math.max(a.x0 - j.x, 0, j.x - a.x1), Math.max(a.z0 - j.z, 0, j.z - a.z1));
  function ambiente(dt) {
    const a = areaEm(j.x, j.z) || atual;
    if (a !== atual) {
      atual = a; mundo.areas.forEach((b, i) => { b.grupo.visible = a.perto.has(i); }); if (mundo.portao) mundo.portao.g.visible = a.perto.has(mundo.areas.length - 1);
      if (a.sala) { placa(a.nome, `Sala ${a.sala} de 5`); if (!ativo) $('placa').classList.remove('on'); }
      document.querySelectorAll('#salas button').forEach(b => b.setAttribute('aria-current', b.dataset.s == a.sala));
      desenharMapa();
    }
    const quero = [...salas].sort((p, q) => dist(p) - dist(q)).slice(0, 2);
    for (const f of focos) if (f.sala && !quero.includes(f.sala)) f.sala = null;
    for (const s of quero) if (!focos.some(f => f.sala === s)) {
      const f = focos.find(f => !f.sala), l = s.luz; f.sala = s; f.color.setHex(l.cor); f.position.set(...l.de); f.target.position.set(...l.para); f.target.updateMatrixWorld(); f.intensity = l.forca * .3;
      const v = s.grupo.visible; s.grupo.visible = true; f.shadow.needsUpdate = true; f.volta = () => { s.grupo.visible = v; };
    }
    const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 1.5); cena.fog.color.lerp(new THREE.Color(a.nevoa), k); cena.background.copy(cena.fog.color);
    // tochas mais próximas, com queda suave na troca
    const t = []; for (const i of a.perto) for (const l of mundo.areas[i].luzes) t.push([(l.x - j.x) ** 2 + (l.y - j.y - 1.6) ** 2 + (l.z - j.z) ** 2, l]);
    t.sort((p, q) => p[0] - q[0]); const corte = Math.sqrt(t[NL]?.[0] ?? 1e6);
    pontos.forEach((p, i) => { if (!t[i]) { p.intensity = 0; return; } const [d, l] = t[i]; p.position.set(l.x, l.y + .1, l.z); p.color.copy(l.cor);
      const s = l.x * 7 + l.z * 3, q = calmo ? 1 : 1 + .1 * Math.sin(tempo.value * 11 + s) + .07 * Math.sin(tempo.value * 23 + s * 2); p.intensity = 17 * l.luz * q * Math.min(1, (corte - Math.sqrt(d)) / 2.5); });
  }

  // só desenha a sala atual e as que aparecem por uma porta dentro da tela
  const tronco = new THREE.Frustum(), mvp = new THREE.Matrix4();
  function recortar() {
    cam.updateMatrixWorld(); tronco.setFromProjectionMatrix(mvp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const ve = new Set([atual.i, areaEm(cam.position.x, cam.position.z)?.i ?? atual.i]), fila = [...ve]; // a câmera pode estar na sala de trás
    while (fila.length) { const i = fila.pop(); for (const p of mundo.portas) { const o = p.a === i ? p.b : p.b === i ? p.a : -1; if (o < 0 || ve.has(o) || !atual.perto.has(o) || !tronco.intersectsBox(p.caixa)) continue; ve.add(o); fila.push(o); } }
    mundo.areas.forEach((a, i) => { a.grupo.visible = ve.has(i); });
  }

  /* mapa */
  const mapa = $('mapa'), g = mapa.getContext('2d', { willReadFrequently: true }); let limpo;
  const PM = 2.6, MX = v => (v + 4) * PM, MZ = v => (v + 5) * PM;
  function desenharMapa() {
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 200, 120);
    for (const a of mundo.areas) { g.fillStyle = a === atual ? '#c8401f' : a.sala ? '#8d8576' : '#5c564c'; g.fillRect(MX(a.x), MZ(a.z), a.w * PM, a.d * PM);
      if (a.sala) { g.fillStyle = a === atual ? '#fff' : '#14110f'; g.font = '700 15px Grenze, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.sala, MX(a.x + a.w / 2), MZ(a.z + a.d / 2)); } }
    limpo = g.getImageData(0, 0, mapa.width, mapa.height);
  }
  function seta() { g.putImageData(limpo, 0, 0); g.save(); g.translate(MX(j.x / 2), MZ(j.z / 2)); g.rotate(-j.yaw); g.fillStyle = '#ffe9c4'; g.strokeStyle = '#14110f'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 4); g.lineTo(0, 2); g.lineTo(-4, 4); g.closePath(); g.fill(); g.stroke(); g.restore(); }

  /* entrada do jogador */
  let segura = false; const tec = new Set(), alav = { x: 0, y: 0 };
  const olhar = (dx, dy, s) => { j.yaw -= dx * s; j.pitch = Math.max(-1.45, Math.min(1.45, j.pitch - dy * s)); };
  const ENTRADAS = { 1: [8, 1.6, Math.PI], 2: [8, 39.6, Math.PI], 3: [33.6, 56, -Math.PI / 2], 4: [46, 30.4, 0], 5: [73.6, 16, -Math.PI / 2] };
  function irPara(n) { if (!combate.vivo) combate.renascer(); [j.x, j.z, j.yaw] = ENTRADAS[n]; j.pitch = 0.06; j.y = 0; j.vy = 0; if (n == 5) mundo.portao.abre = 1; ambiente(1); }
  function entrar() { ativo = true; document.body.classList.add('jogo'); som(); if (!toque) try { $('tela').requestPointerLock()?.catch?.(() => {}); } catch { /* sem trava: arrastar para olhar */ } }
  function pausar() { ativo = segura = false; j.vx = j.vz = 0; tec.clear(); alav.x = alav.y = 0; document.body.classList.remove('jogo'); $('entrar').textContent = 'Continuar'; }
  let novo = !salvo?.p; // primeira vez: começa na entrada
  /* ilha: o personagem nasce lá e o portal traz para a entrada da masmorra */
  let ilha = null; 
  const resumo = () => { $('estado').textContent = vencidas >= 5 ? 'Masmorra vencida. Todas as armaduras são suas.' : vencidas ? `Salas vencidas: ${vencidas} de 5` : 'Cinco salas. Cada uma guarda uma armadura melhor.'; const [el, n] = veste.split('-'); $('nome').textContent = ARMADURAS[el][n - 1]; $('defesa').textContent = 'Defesa ' + combate.defesa; };
  $('controles').innerHTML = (toque ? [['Lado esquerdo', 'Andar'], ['Lado direito', 'Olhar'], ['Botões à direita', 'Golpes'], ['Botões coloridos', 'Trocar de espada'], ['Abrir baú', 'Aparece perto dele']] : [['W A S D', 'Andar'], ['Shift', 'Correr'], ['Espaço', 'Pular'], ['Mouse', 'Olhar'], ['Clique', 'Golpe'], ['Q E R F', 'Habilidades'], ['1 a 4', 'Trocar de espada'], ['G', 'Abrir baú'], ['V', 'Câmera'], ['Esc', 'Menu']]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const abas = [...document.querySelectorAll('#abas button')], aba = b => abas.forEach(q => { const on = q === b; q.setAttribute('aria-selected', on); q.tabIndex = on ? 0 : -1; $(q.dataset.p).hidden = !on; });
  $('abas').onclick = e => { const b = e.target.closest('button'); if (b) aba(b); }; $('abas').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const b = abas[(abas.indexOf(document.activeElement) + d + abas.length) % abas.length]; aba(b); b.focus(); } }; aba(abas[0]);
  const zerar = () => { if (!vencidas && !+lembrar('limpa')) return; pausar(); aviso('Começar do zero?', 'Você perde as armaduras e o progresso nas salas. O personagem continua o mesmo.', ['Começar do zero', () => { vencidas = 0; lembrar('salas', 0); combate.vidaMax = 100; recomecar(); listarSalas(); vestirArmadura(veste.replace(/\d$/, 1)); resumo(); irPara(1); entrar(); }], ['Cancelar', () => {}]); };
  // o que fazer agora: fica no canto, embaixo do mapa
  let metaTxt = ''; function meta() { const a = atual, b = a?.sala && baus.de(a.sala), n = a?.sala ? mobs.lista.filter(m => m.area === a && !m.morto).length : 0, viva = s => mobs.lista.some(m => m.area === s && !m.morto), prox = salas.find(s => s.sala > (a?.sala || (vencidas < 5 ? vencidas : 0)) && viva(s));
    const t = n ? a.id === 'chefe' ? 'Derrote Draevyra' : `Derrote os inimigos: ${n === 1 ? 'resta 1' : 'restam ' + n}` : b?.estado === 'fechado' ? 'Abra o baú' : prox ? 'Siga para: ' + prox.nome : 'Masmorra vencida'; if (t !== metaTxt) $('meta').textContent = metaTxt = t;
    const p = ativo && baus.perto(); if (p !== noBau) { noBau = p; $('acao').hidden = !p; } } let noBau = false;
  const abrirBau = () => ativo && baus.abrir(); $('acao').addEventListener('pointerdown', e => { e.preventDefault(); abrirBau(); });
  async function irParaIlha() {
    if (ilha) return; pausar(); $('entrar').disabled = true; $('estado').textContent = 'Abrindo a Ilha da Paz';
    const tem = await fetch('./ilha/index.html').then(r => r.ok, () => false); $('entrar').disabled = false;
    if (!tem) { chegar(); return; } // sem os arquivos da ilha, começa direto na masmorra
    ilha = document.createElement('iframe'); ilha.id = 'ilha'; ilha.title = 'Ilha da Paz, onde o personagem nasce'; ilha.allow = 'fullscreen; autoplay'; ilha.src = './ilha/index.html#' + new URLSearchParams({ veste, elmo: +elmo, ...(quem && { quem: JSON.stringify(quem) }) }); ilha.onload = () => ilha?.contentWindow.focus();
    document.body.append(ilha); document.body.classList.add('na-ilha');
  }
  function chegar() { ilha?.remove(); ilha = null; document.body.classList.remove('na-ilha'); novo = false; if (!combate.vivo) combate.renascer(); Object.assign(j, p0, { yaw: Math.PI, pitch: 0, vy: 0, ar: false }); ambiente(1); resumo(); focus(); entrar(); }
  addEventListener('message', e => { if (!ilha || e.source !== ilha.contentWindow) return;
    if (e.data?.goru === 'portal') chegar(); else if (e.data?.goru === 'ilha-pronta') mobs.lista.filter(m => m.area.id === 'guardioes').forEach(mobs.vestir); });
  $('pular').onclick = chegar;
  $('entrar').onclick = () => { if (!novo) entrar(); else if (quem || semCriar) irParaIlha(); else abrirCriador(irParaIlha); }; $('menu').onclick = () => { document.exitPointerLock?.(); pausar(); };
  let travou = false; document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) travou = true; else if (travou) { travou = false; pausar(); } });
  function listarSalas() { $('salas').innerHTML = '<button data-s="ilha">Ilha da Paz</button>' + salas.map(s => `<button data-s="${s.sala}"${s.sala > vencidas + 1 ? ` disabled title="Vença a sala ${s.sala - 1}"` : ''}>${s.sala}. ${s.nome}</button>`).join('') + '<button id="novo">Começar do zero</button>'; } listarSalas();
  $('salas').onclick = e => { const n = e.target.dataset?.s; if (e.target.id === 'novo') zerar(); else if (n === 'ilha') irParaIlha(); else if (n) { novo = false; irPara(n); entrar(); } };
  addEventListener('keydown', e => { if (!ativo) return; tec.add(e.code); if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (/^Digit[1-4]$/.test(e.code)) combate.equipar(['fogo', 'agua', 'raio', 'espaco'][e.code[5] - 1]); const h = ['KeyQ', 'KeyE', 'KeyR', 'KeyF'].indexOf(e.code); if (h >= 0 && !e.repeat) combate.atacar(h + 1); if (e.code === 'KeyG' && !e.repeat) abrirBau(); if (e.code === 'KeyV' && !e.repeat) alternarCamera(); if (e.code === 'Escape') pausar(); });
  addEventListener('keyup', e => tec.delete(e.code)); addEventListener('blur', () => tec.clear());
  const dedos = new Map(), tela = $('tela');
  tela.addEventListener('pointerdown', e => { if (!ativo) return; if (e.pointerType === 'mouse' && e.button === 0) segura = true; if (e.pointerType === 'mouse' && !document.pointerLockElement) try { tela.requestPointerLock()?.catch?.(() => {}); } catch { /* arrastar para olhar */ }
    const andar = e.pointerType !== 'mouse' && e.clientX < innerWidth * .45 && ![...dedos.values()].some(d => d.andar);
    dedos.set(e.pointerId, { andar, x: e.clientX, y: e.clientY }); if (!document.pointerLockElement) try { tela.setPointerCapture(e.pointerId); } catch { /* ok */ } if (andar) { $('alav').style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; } });
  tela.addEventListener('pointermove', e => {
    if (document.pointerLockElement) { if (Math.abs(e.movementX) < 400) olhar(e.movementX, e.movementY, .0021); return; }
    const d = dedos.get(e.pointerId); if (!d) return;
    if (d.andar) { let x = (e.clientX - d.x) / 52, y = (e.clientY - d.y) / 52; const n = Math.max(1, Math.hypot(x, y)); alav.x = x / n; alav.y = y / n; $('alav').firstElementChild.style.transform = `translate(${alav.x * 36}px,${alav.y * 36}px)`; }
    else { olhar(e.clientX - d.x, e.clientY - d.y, .0048); d.x = e.clientX; d.y = e.clientY; } });
  const solta = e => { if (e.pointerType === 'mouse') segura = false; if (dedos.get(e.pointerId)?.andar) { alav.x = alav.y = 0; $('alav').style.display = 'none'; $('alav').firstElementChild.style.transform = ''; } dedos.delete(e.pointerId); };
  tela.addEventListener('pointerup', solta); tela.addEventListener('pointercancel', solta);

  /* som sintetizado: vento grave e passos com eco */
  let ac, bruto, eco;
  function som() {
    if (ac) { ac.resume(); return; }
    try {
      ac = new AudioContext(); const sr = ac.sampleRate; bruto = ac.createBuffer(1, sr * 4, sr); const d = bruto.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = ac.createBuffer(2, sr * 2, sr); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 4; }
      eco = ac.createConvolver(); eco.buffer = ir; const ge = ac.createGain(); ge.gain.value = .5; eco.connect(ge).connect(ac.destination);
      const v = ac.createBufferSource(); v.buffer = bruto; v.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; const gv = ac.createGain(); gv.gain.value = .12; v.connect(f).connect(gv).connect(ac.destination); v.start();
    } catch { ac = null; }
  }
  function pisada() { if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime; s.buffer = bruto; f.type = 'bandpass'; f.frequency.value = 260 + Math.random() * 160; v.gain.setValueAtTime(.22, t); v.gain.exponentialRampToValueAtTime(.001, t + .11); s.connect(f).connect(v); v.connect(ac.destination); v.connect(eco); s.start(t, Math.random() * 3, .14); }

  function golpeSom(tipo) { if (!ac) return; const [f0, f1, dur, vol] = { corte: [900, 2600, .16, .16], acerto: [420, 90, .22, .5], dor: [180, 60, .3, .6], fase: [70, 300, 1.4, .9], bau: [240, 1500, .7, .35] }[tipo], s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime;
    s.buffer = bruto; f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(v); v.connect(ac.destination); v.connect(eco); s.start(t, Math.random() * 3, dur + .05); }

  function passo(dt) {
    let x = alav.x, z = alav.y; const K = (...c) => c.some(k => tec.has(k));
    if (K('KeyW', 'ArrowUp')) z--; if (K('KeyS', 'ArrowDown')) z++; if (K('KeyA', 'ArrowLeft')) x--; if (K('KeyD', 'ArrowRight')) x++;
    const n = Math.hypot(x, z), v = n > .05 ? (K('ShiftLeft', 'ShiftRight') ? 7.2 : 4) / Math.max(1, n) : 0, c = Math.cos(j.yaw), s = Math.sin(j.yaw), k = Math.min(1, dt * (v ? 11 : 15)); // ganha e perde velocidade em cerca de um décimo de segundo
    j.vx += ((x * c + z * s) * v - j.vx) * k; j.vz += ((z * c - x * s) * v - j.vz) * k; if (!v && Math.hypot(j.vx, j.vz) < .15) j.vx = j.vz = 0;
    if (j.vx || j.vz) { const a = j.x, b = j.z, l = fora && heroi ? heroi.passada.passo : 2.1; mover(mundo, j, j.vx * dt, j.vz * dt); if (!j.ar) { j.passo += Math.hypot(j.x - a, j.z - b); if (j.passo > l) { j.passo = 0; pisada(); } } }
    const h = chao(mundo, j.x, j.z, j.y);
    if (!j.ar && K('Space')) { j.vy = 4.6; j.ar = true; }
    if (j.ar || j.y > h + .3) { j.ar = true; j.vy -= 14 * dt; j.y += j.vy * dt; if (j.y <= h) { j.y = h; j.vy = 0; j.ar = false; } } else j.y = h;
    const P = mundo.portao; if (!P.abre && Math.hypot(j.x - 71.5, j.z - 16) < 7) P.abre = .001;
  }
  let olhoY = j.y;
  function quadro(dt) {
    tempo.value += calmo ? 0 : dt; if (ativo) passo(dt);
    const P = mundo.portao; if (P.abre) { P.abre = Math.min(1, P.abre + dt / 2.2); P.g.position.y = .1 + 4.1 * P.abre; P.caixa.y0 = 4 * P.abre; P.caixa.y1 = 4 + 4 * P.abre; }
    olhoY += (j.y - olhoY) * Math.min(1, dt * 14); const b = ativo && !calmo ? Math.sin(j.passo / 2.1 * 6.283) * .025 : 0;
    cam.position.set(j.x, olhoY + 1.66 + b, j.z); cam.rotation.set(j.pitch, j.yaw, 0); if (heroi) { heroi.grupo.visible = fora; if (fora && ativo) heroi.camera(dt, olhoY); else if (fora) heroi.vitrine(calmo ? 0 : tempo.value); } else if (!ativo && !calmo) cam.rotation.y += Math.sin(tempo.value * .2) * .12;
    if (atual) recortar(); ambiente(dt); mobs.quadro(dt, j, cam, atual, ativo); if (ativo) baus.quadro(dt); meta(); if (ativo && segura) combate.atacar(0); combate.quadro(dt, atual, ativo); rend.render(cena, cam); for (const f of focos) if (f.volta) { f.volta(); f.volta = null; } seta();
  }
  function tamanho() { const w = innerWidth, h = innerHeight; rend.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 84 : 72; cam.updateProjectionMatrix(); altura.value = h * pr; }
  addEventListener('resize', tamanho); tamanho();
  if (!salvo?.p) { j.x = 8; j.z = 41; } ambiente(1);
  $('estado').textContent = 'Chamando o personagem'; armario();
  try { heroi = await criarHeroi({ cena, cam, mundo, rend, j, receita: quem, elmo }); combate.heroi = heroi; await vestirArmadura(veste); } catch (e) { console.warn('Personagem não carregou:', e?.message || e); fora = false; abas.slice(0, 2).forEach(b => { b.hidden = true; }); aba(abas[2]); $('camera').hidden = true; }
  quadro(0);
  document.body.classList.add('pronto'); $('entrar').disabled = false; $('entrar').textContent = rotulo(); resumo();
  window.claude?.hot?.snapshot?.(() => ({ vencidas, veste, quem, p: { x: j.x, y: j.y, z: j.z, yaw: j.yaw, pitch: j.pitch } }));
  let ant = performance.now(), lento = 0, manual = false;
  rend.setAnimationLoop(t => { if (manual) return; if (ilha) { ant = t; return; } const dt = Math.min(.05, Math.max(0, (t - ant) / 1000)); lento = lento * .97 + (t - ant) * .03; ant = t;
    if (lento > 30 && pr > .7) { pr = Math.max(.7, pr * .85); rend.setPixelRatio(pr); tamanho(); lento = 16; } // baixa a resolução se o aparelho não aguenta
    quadro(dt); });
  window.__m = { baus, conquistar, recomecar, get vencidas() { return vencidas; }, get veste() { return veste; }, abrirCriador, trocarHeroi, get quem() { return quem; }, set quem(v) { quem = v; }, mundo, j, rend, cena, cam, mobs, combate, get heroi() { return heroi; }, vestirArmadura, alternarCamera, recortar, chegar, irParaIlha, irPara, quadro, ambiente, mover, chao, parar: () => { manual = true; } };
}
const falha = e => { console.error(e); $('estado').textContent = 'Não consegui abrir a masmorra: ' + (e?.message || e) + '. Este aparelho precisa de WebGL 2.'; };
const comecar = d => iniciar(d || {}).catch(falha);
if (window.claude?.hot?.ready) window.claude.hot.ready(comecar); else comecar(window.claude?.hot?.data);
