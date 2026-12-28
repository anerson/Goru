// O personagem na Ilha da Paz: visto de trás, vestido, a pé ou montado. Roda dentro da página da ilha (three.js 0.147).
// Os modelos das montarias ficam em masmorra/montarias/ (fora do git; veja o README).
import { vestir } from 'armaduras/vestir.js';
import { criarCorpo, valida } from 'personagem/corpo.js';
import { refazerPasso, criarPassada } from '../passo.js';

export const MONTARIAS = [ // [pasta, nome, comprimento para a câmera, assento quando o modelo não traz o osso 'ride']
  ['61037', 'Blue Stars Unicorn', 2.7], ['41076', 'Rena Sagrada', 1.8], ['61012', 'Otik Nars', 2.6], ['200846', 'Moto Corta-Vento', 2.9],
  ['200830', 'Tricerátopo Mecânico', 4.2], ['61092', 'War Spider', 5.2], ['61078', 'Redclaw Scorpion', 6.2], ['46087', 'Riso de Porudock', 2.6, [0, 1.5, .55]],
];
const ANDA = 5.56, CORRE = 11.11, PULO = 7.2, $ = i => document.getElementById(i);
const volta = a => Math.atan2(Math.sin(a), Math.cos(a)), limita = (x, a, b) => Math.min(b, Math.max(a, x));

export async function criarCavaleiro({ THREE, S, eu, cam, chao, muros, R }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), eY = V(0, 1, 0), eX = V(1, 0, 0);
  const carregador = new THREE.GLTFLoader(); carregador.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'textura-simples' }; });
  // reflexo simples de céu e areia, para o metal da armadura não ficar preto
  const mundoLuz = new THREE.Scene(); mundoLuz.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 d; void main(){ vec3 n = normalize(d); vec3 c = mix(vec3(.42,.36,.26), mix(vec3(.75,.85,.92), vec3(.22,.42,.75), clamp(n.y, 0., 1.)), smoothstep(-.08, .08, n.y)); c += vec3(3.,2.7,2.2) * smoothstep(.93, .99, dot(n, normalize(vec3(.5,.7,.5)))); gl_FragColor = vec4(c, 1.); }' })));
  const env = new THREE.PMREMGenerator(R).fromScene(mundoLuz, .03).texture;
  const pintar = (o, montaria) => o.traverse(q => { if (!q.isMesh) return; q.frustumCulled = false; for (const m of [q.material].flat()) { m.envMap = env; m.envMapIntensity = montaria ? .25 : .7; if (montaria) { m.metalness = 0; m.roughness = .85; } } });
  const sombra = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); S.add(s); return s; })();

  const url = n => import.meta.resolve('armaduras/glb/leve/' + n + '.glb'), pedido = new URLSearchParams(location.hash.slice(1)), elmo = pedido.get('elmo') !== '0'; let g = await carregador.loadAsync(url('heroi')), feito = null;
  try { const S = JSON.parse(pedido.get('quem')); if (valida(S)) g = feito = await criarCorpo(S, { THREE, heroi: g, carregar: u => carregador.loadAsync(u) }); } catch (e) { console.warn('Personagem criado não carregou, fica o provisório:', e?.message || e); }
  const corpo = g.scene, heroi = new THREE.Group(); pintar(corpo); heroi.add(corpo); heroi.visible = false; S.add(heroi);
  const osso = {}; corpo.traverse(o => { if (o.isBone) osso[o.name.replace(/^mixamorig/, '')] = o; });
  const passos = refazerPasso(THREE, corpo, g.animations, osso), mixer = new THREE.AnimationMixer(corpo), acao = Object.fromEntries(passos.clipes.filter(a => a.name !== 'Atacar').map(a => [a.name, mixer.clipAction(a).play()])), peso = { Parado: 1, Andar: 0, Correr: 0, Pular: 0 };
  acao.Pular.timeScale = 0; acao.Pular.time = .476; const passada = criarPassada(acao, passos.metros);
  let eq = null; const veste = /veste=([a-z]+-[1-5])/.exec(location.hash)?.[1] || 'fogo-1';
  carregador.loadAsync(url(veste)).then(a => { pintar(a.scene); eq = vestir(corpo, a.scene, a.animations); for (const s of eq.suportes) if (s.parent === osso.Head) s.visible = elmo; feito?.ajustar(eq, elmo); }).catch(e => console.warn('Armadura não carregou:', e?.message || e));

  /* montaria */
  const cache = {}; let qual = 0, m = null, montado = false, chamando = false;
  const buscar = i => cache[i] ||= carregador.loadAsync('../montarias/' + MONTARIAS[i][0] + '/modelo.glb').then(g => {
    const o = new THREE.Group(), s = g.scene, mx = new THREE.AnimationMixer(s), a = {}; pintar(s, true); o.add(s); o.visible = false; o.rotation.order = 'YXZ'; S.add(o);
    for (const c of g.animations) { a[c.name] = mx.clipAction(c).play(); a[c.name].setEffectiveWeight(c.name === 'Em pé' ? 1 : 0); } if (a.Pulo) a.Pulo.timeScale = 0;
    mx.update(0); s.updateMatrixWorld(true); let ride = null; s.traverse(q => { if (/^ride/i.test(q.name)) ride = q; });
    return { i, o, mx, a, p: { 'Em pé': 1, Andar: 0, Cavalgada: 0, 'Passo para trás': 0, Pulo: 0 }, ride, repouso: ride ? ride.getWorldQuaternion(Q()).invert() : null, assento: V(...(MONTARIAS[i][3] || [0, 0, 0])) };
  }).catch(e => { delete cache[i]; throw e; });
  async function montar(i = qual) {
    if (chamando || eu.nada) return false; chamando = true; painel();
    try { const n = await buscar(i); if (m && m !== n) m.o.visible = false; m = n; qual = i; montado = m.o.visible = true; eu.pulo = m.a.Pulo ? PULO : 0; eu.raio = .45; }
    catch (e) { console.warn('Montaria não carregou:', e?.message || e); avisar('Essa montaria não carregou. Tente outra.'); } chamando = false; painel(); return montado;
  }
  function descer() { montado = false; eu.pulo = undefined; eu.raio = 0; if (m) { m.o.visible = true; m.parada = [eu.x, eu.z]; const s = Math.sin(eu.rumo + Math.PI / 2), c = Math.cos(eu.rumo + Math.PI / 2), x = eu.x - s * 1.6, z = eu.z - c * 1.6; if (Math.abs(chao(x, -z) - eu.y) < 1 && !dentro(x, z)) { eu.x = x; eu.z = z; } } painel(); }
  const alternar = () => montado ? descer() : montar();
  const trocar = i => { qual = (i + MONTARIAS.length) % MONTARIAS.length; $('qual').value = qual; if (montado) montar(qual); };

  const hud = $('hud'), nota = $('objetivo'); hud.insertAdjacentHTML('afterbegin', `<button id="montar">Montar</button><select id="qual" aria-label="Montaria">${MONTARIAS.map((q, i) => `<option value="${i}">${q[1]}</option>`).join('')}</select><button id="visao" aria-pressed="false">Primeira pessoa</button>`);
  const st = document.createElement('style'); st.textContent = '#qual{font:inherit;min-height:44px;padding:6px 10px;border-radius:4px;max-width:200px}#hud.calado p{display:none}@media(pointer:coarse){#visao,#ir,#som2,#dica{display:none}#hud{gap:6px 8px;left:12px;right:12px;bottom:12px}#hud button,#qual{padding:6px 10px;font-size:15px}#qual{max-width:150px}}'; document.head.append(st);
  // as instruções somem depois de lidas e voltam quando há aviso novo
  let relogio = 0; const avisar = txt => { if (txt) nota.textContent = txt; hud.classList.remove('calado'); clearTimeout(relogio); relogio = setTimeout(() => hud.classList.add('calado'), 9000); };
  if (matchMedia('(pointer:coarse)').matches) { $('qual').insertAdjacentHTML('afterend', '<button id="salta">Pular</button>'); const tecla = tipo => dispatchEvent(new KeyboardEvent(tipo, { code: 'Space' })); $('salta').onpointerdown = e => { e.preventDefault(); tecla('keydown'); }; $('salta').onpointerup = $('salta').onpointercancel = $('salta').onpointerleave = () => tecla('keyup'); }
  function painel() { $('montar').textContent = chamando ? 'Chamando' : montado ? 'Desmontar' : 'Montar'; $('montar').disabled = chamando; $('qual').value = qual; }
  let fora = true; const visao = () => { fora = !fora; $('visao').setAttribute('aria-pressed', !fora); };
  $('montar').onclick = e => { alternar(); e.target.blur(); }; $('qual').onchange = e => { trocar(+e.target.value); e.target.blur(); }; $('visao').onclick = e => { visao(); e.target.blur(); };
  addEventListener('keydown', e => { if (!eu.on || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyG') alternar(); else if (e.code === 'KeyH') trocar(qual + 1); else if (e.code === 'KeyV') visao(); });
  const ajuda = document.createElement('p'); ajuda.textContent = 'G monta e desmonta, H troca de montaria, V muda a câmera.'; if (!matchMedia('(pointer:coarse)').matches) nota.after(ajuda);

  /* movimento: a ilha pergunta a velocidade a cada passo */
  let re = false; eu.rumo = eu.yaw;
  eu.vel = (corre, forca = 0) => montado ? (re ? ANDA : corre || forca > .97 ? CORRE : ANDA) : corre ? 8 : 4;

  /* câmera: encurta em casa, muro e barranco */
  const caixas = muros.map(w => [Math.min(...w.map(p => p[0])), Math.max(...w.map(p => p[0])), Math.min(...w.map(p => p[1])), Math.max(...w.map(p => p[1])), w]);
  function dentro(x, z) { for (const [a, b, c, d, w] of caixas) { if (x < a || x > b || z < c || z > d) continue; let k = false; for (let i = 0, j = w.length - 1; i < w.length; j = i++) if ((w[i][1] > z) !== (w[j][1] > z) && x < (w[j][0] - w[i][0]) * (z - w[i][1]) / (w[j][1] - w[i][1]) + w[i][0]) k = !k; if (k) return true; } return false; }
  let dist = 3.4; const pivo = V(), dir = V(), pt = V();
  function camera(dt, altura, longe) {
    pivo.set(eu.x, eu.y + altura, eu.z); dir.set(Math.sin(eu.yaw) * Math.cos(eu.pitch), -Math.sin(eu.pitch), Math.cos(eu.yaw) * Math.cos(eu.pitch)); let s = 0;
    while (s < longe) { const n = Math.min(longe, s + .25); pt.copy(pivo).addScaledVector(dir, n); const c = chao(pt.x, -pt.z); if (pt.y < Math.max(c, -.9) + .3 || (pt.y < c + 7 && dentro(pt.x, pt.z))) break; s = n; }
    dist = s < dist ? s : dist + (s - dist) * Math.min(1, dt * 5); cam.position.copy(pivo).addScaledVector(dir, dist); return dist > .8;
  }

  const guardado = new Map(), qa = Q(), qb = Q(), qc = Q(), p = V(), quadril = V(), e3 = new THREE.Euler(); let ax = eu.x, az = eu.z, vel = 0, incl = 0, t = 0;
  const SENTADO = { LeftUpLeg: [-1.05, .1, .62], RightUpLeg: [-1.05, -.1, -.62], LeftLeg: [1.25, 0, 0], RightLeg: [1.25, 0, 0], LeftFoot: [-.25, 0, 0], RightFoot: [-.25, 0, 0], LeftArm: [-.5, 0, -.2], RightArm: [-.5, 0, .2], LeftForeArm: [-.9, 0, 0], RightForeArm: [-.9, 0, 0], Spine: [.06, 0, 0] };
  const pesar = (alvo, w, nome, k) => { let soma = 0; for (const n in w) { w[n] += ((n === nome ? 1 : 0) - w[n]) * k; soma += w[n]; } for (const n in w) alvo[n]?.setEffectiveWeight(w[n] / soma); };
  // chamado pela ilha uma vez por quadro, depois do passo e antes do desenho
  eu.fora = dt => {
    t += dt; for (const [b, q] of guardado) b.quaternion.copy(q); guardado.clear();
    const dx = eu.x - ax, dz = eu.z - az, passo = Math.hypot(dx, dz), salto = passo > 3; ax = eu.x; az = eu.z; if (dt > 0) vel += ((salto ? 0 : passo / dt) - vel) * Math.min(1, dt * 9);
    if (montado && eu.nada) { descer(); m.o.visible = false; avisar('A montaria não nada: ficou na praia. Aperte Montar quando sair da água.'); }
    if (salto) { eu.rumo = eu.yaw; if (m && !montado) m.o.visible = false; }
    else if (passo > .002) { const vai = Math.atan2(-dx, -dz); re = montado && Math.abs(volta(vai - eu.yaw)) > 2.4; eu.rumo += volta((re ? eu.yaw : vai) - eu.rumo) * Math.min(1, dt * (montado ? 6 : 11)); }
    const naPrimeira = !fora, base = corpo.position; base.set(0, 0, 0); corpo.rotation.set(0, 0, 0);

    if (m?.o.visible) {
      if (montado) {
        const c = Math.cos(eu.rumo), s = Math.sin(eu.rumo), h1 = chao(eu.x - s * .8, -(eu.z - c * .8)), h2 = chao(eu.x + s * .8, -(eu.z + c * .8)), alvo = eu.chao ? limita(Math.atan2(h1 - h2, 1.6), -.6, .6) : 0; incl += (alvo - incl) * Math.min(1, dt * 8);
        m.o.position.set(eu.x, eu.y, eu.z); m.o.rotation.set(incl, eu.rumo, 0);
      }
      const v = montado ? vel : 0, ar = montado && !eu.chao && !eu.nada && m.a.Pulo; pesar(m.a, m.p, ar ? 'Pulo' : v < .3 ? 'Em pé' : re ? 'Passo para trás' : v > 7.6 ? 'Cavalgada' : 'Andar', Math.min(1, dt * 10));
      m.a.Andar.timeScale = m.a['Passo para trás'].timeScale = limita(v / ANDA, .3, 1.4); m.a.Cavalgada.timeScale = limita(v / CORRE, .5, 1.3); if (ar) m.a.Pulo.time = .1 + .6 * limita((PULO - eu.vy) / (2 * PULO), 0, 1);
      m.mx.update(dt); m.o.updateMatrixWorld(true);
    }
    const solo = passada.quadro(montado ? 0 : vel, dt); peso.Pular += ((!montado && !eu.chao && !eu.nada ? 1 : 0) - peso.Pular) * Math.min(1, dt * 11); for (const n in solo) peso[n] = solo[n] * (1 - peso.Pular); for (const n in peso) acao[n].setEffectiveWeight(peso[n]); mixer.update(dt);
    if (montado) {
      for (const n in SENTADO) { const b = osso[n]; guardado.set(b, b.quaternion.clone()); b.quaternion.setFromEuler(e3.set(...SENTADO[n])); }
      if (m.ride) { m.ride.getWorldPosition(p); m.ride.getWorldQuaternion(qa).multiply(m.repouso); m.o.getWorldQuaternion(qb); qa.multiply(qc.copy(qb).invert()); } // quanto o assento girou além do corpo da montaria
      else { p.copy(m.assento); m.o.localToWorld(p); qa.identity(); }
      const ang = 2 * Math.acos(Math.min(1, Math.abs(qa.w))); if (ang > .45) qa.slerp(qc.identity(), 1 - .45 / ang);
      heroi.quaternion.copy(qa).multiply(qc.setFromAxisAngle(eY, eu.rumo + Math.PI)).multiply(qb.setFromAxisAngle(eX, -incl)); quadril.copy(osso.Hips.position); quadril.y -= .1; heroi.position.copy(p).sub(quadril.applyQuaternion(heroi.quaternion));
    } else { base.y = -.34 * peso.Pular; heroi.quaternion.setFromAxisAngle(eY, eu.rumo + Math.PI); heroi.position.set(eu.x, eu.y, eu.z); }
    const altura = montado ? Math.max(1.75, heroi.position.y - eu.y + 1.75) : 1.65;
    const longe = montado ? 3.2 + MONTARIAS[m.i][2] * .8 : 3.4; if (naPrimeira) { cam.position.y = eu.y + altura; heroi.visible = false; } else heroi.visible = camera(dt, altura, longe);
    eq?.atualizar(Math.min(dt, .1)); const larg = montado ? 1.2 + MONTARIAS[m.i][2] * .55 : 1.3; sombra.position.set(eu.x, chao(eu.x, -eu.z) + .05, eu.z); sombra.scale.setScalar(larg); sombra.visible = !eu.nada;
  };
  painel(); avisar();
  return { passos, passada, heroi, corpo, osso, montar, descer, trocar, visao, dentro, get m() { return m; }, get montado() { return montado; }, get eq() { return eq; }, get vel() { return vel; }, get re() { return re; }, get dist() { return dist; } };
}
