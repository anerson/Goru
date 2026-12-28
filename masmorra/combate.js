// Combate do jogador: quatro espadas elementais, cinco golpes cada, vida, dano e barreiras das salas.
// Os efeitos dos golpes vêm de espada/efeitos.js; aqui ficam o movimento da lâmina em primeira pessoa e as regras.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { icone, explicar } from './icones.js';
import { EfeitosCombate, EFEITOS, ELEMENTOS, DURACAO, escalaPontos, materialParticulas, pontos } from 'espada/efeitos.js';

const $ = i => document.getElementById(i), V = (x, y, z) => new THREE.Vector3(x, y, z), Q = Math.PI / 2, TAU = Math.PI * 2;
export const VIDA = 100;
// golpe: [movimento, dano, recarga em segundos, alcance em metros a partir do corpo do mob, instante do impacto]
// O primeiro de cada espada é o ataque comum; os outros quatro são habilidades.
const LONGE = 16;
export const ESPADAS = {
  fogo: { explosao: ['vertical', 14, 0, 2.8], cruz: ['cruzado', 32, 5, 3], meteoro: ['invocar', 60, 12, LONGE, .95], muralha: ['vertical', 42, 9, 5, .82], fenix: ['vertical', 36, 8, 4] },
  agua: { geiser: ['horizontal', 13, 0, 2.8], mare: ['horizontal', 32, 5, 5, .72], lancas: ['invocar', 46, 9, LONGE], redemoinho: ['giro', 40, 8, 3.4], bolha: ['estocada', 24, 7, 3.2] },
  raio: { trovao: ['estocada', 12, 0, 3.2], gaiola: ['giro', 40, 9, 3.4], plasma: ['estocada', 36, 6, LONGE, .95], passo: ['passo', 34, 5, 5], tempestade: ['invocar', 56, 12, LONGE, .8] },
  espaco: { fenda: ['vertical', 14, 0, 2.8], buraco: ['giro', 44, 10, 3.6], estrelas: ['invocar', 48, 9, LONGE], portais: ['invocar', 44, 8, LONGE, .8], supernova: ['estocada', 62, 13, 5, .75] },
};
const ATORDOA = { bolha: 1.6, gaiola: 1.4, buraco: 1 }, TECLAS = ['Clique', 'Q', 'E', 'R', 'F'], CORES = { fogo: '#ff5a26', agua: '#3d8bff', raio: '#ffc62e', espaco: '#9a5cff' };
// movimentos da espada: [tempo, mão x (frente), y, z, giro, inclinação, rotação do fio]
const R = [0, .95, 0, 0, -.35, 0];
const MOV = {
  horizontal: { hit: .42, corte: [.30, .54], k: [[0, ...R], [.3, .1, 1, 0, 1.9, -1.5, Q], [.54, .5, .95, 0, -1.7, -1.5, Q], [.8, .5, .95, 0, -1.8, -1.5, Q], [1.2, ...R]] },
  vertical: { hit: .47, corte: [.36, .56], k: [[0, ...R], [.36, .05, 1.4, 0, 0, .9, 0], [.56, .5, .95, 0, 0, -2, 0], [.85, .5, .95, 0, 0, -2, 0], [1.25, ...R]] },
  estocada: { hit: .42, corte: [.32, .44], semRastro: true, k: [[0, ...R], [.32, -.4, 1, 0, 0, -Q, Q], [.44, .5, 1, 0, 0, -Q, Q], [.95, .5, 1, 0, 0, -Q, Q], [1.3, ...R]] },
  giro: { hit: .55, corte: [.28, .78], k: [[0, ...R], [.28, .1, .95, 0, .9, -1.5, Q], [.78, .45, .95, 0, .9 - TAU, -1.5, Q], [1.25, 0, .95, 0, -TAU, -.35, 0]] },
  invocar: { hit: .72, corte: [.15, .40], k: [[0, ...R], [.15, 0, .85, 0, 0, -1.2, 0], [.4, 0, 1.2, 0, 0, .05, 0], [1.3, 0, 1.2, 0, 0, .05, 0], [1.7, ...R]] },
  cruzado: { hit: .38, corte: [.28, .68], k: [[0, ...R], [.28, .1, 1.35, 0, .5, .8, 0], [.44, .45, 1, 0, -.4, -2.1, 0], [.52, .45, 1, 0, .4, -2.2, 0], [.68, .4, 1.1, 0, -.4, .4, 0], [.85, .4, 1.1, 0, -.4, .4, 0], [1.25, ...R]] },
  passo: { hit: .42, corte: [.34, .86], k: [[0, ...R], [.34, 0, 1, 0, 0, -Q, Q], [.46, .7, 1, .3, 0, -Q, Q], [.62, .3, 1.05, -.3, 0, -Q, Q], [.80, .7, 1, -.2, 0, -Q, Q], [1.15, .5, 1, -.2, 0, -.35, 0], [1.6, ...R]] },
};

const eY = V(0, 1, 0), eZ = V(0, 0, 1), eixo = (e, a) => new THREE.Quaternion().setFromAxisAngle(e, a);
function chave(mov, t) {
  const k = MOV[mov].k; let i = 1; while (i < k.length - 1 && t > k[i][0]) i++;
  const a = k[i - 1], b = k[i], f = THREE.MathUtils.smoothstep(t, a[0], b[0]), v = a.map((x, n) => x + (b[n] - x) * f);
  return v;
}
function pose(mov, t) { // primeira pessoa: mão recolhida para caber na tela
  const v = chave(mov, t);
  return { p: V(v[1] * .7, v[2] - .95, v[3] * .8), q: eixo(eY, v[4]).multiply(eixo(eZ, v[5])).multiply(eixo(eY, v[6])) };
}
// os efeitos foram feitos para uma etapa final de cor que a masmorra não tem: cada um passa a aplicá-la
const finalizar = o => o.traverse(x => { for (const m of [x.material].flat()) if (m?.isShaderMaterial && !m.userData.fim) { m.userData.fim = true; const f = m.fragmentShader, i = f.lastIndexOf('}'); m.fragmentShader = f.slice(0, i) + '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n' + f.slice(i); } });

// defesa de cada nível de armadura; 100 de defesa corta o dano pela metade
export const DEFESA = [0, 15, 35, 60, 90], recebido = d => 100 / (100 + d);

export function criarCombate({ cena, cam, mundo, mobs, j, rend, altura, som, aoCair, aoLimpar }) {
  const env = new THREE.PMREMGenerator(rend).fromScene(new RoomEnvironment(), .04).texture;
  const fx = new EfeitosCombate(cena); fx.luz.removeFromParent(); fx.luz.distance = 9; cena.add(fx.luz); finalizar(fx.grupo); // luz sempre na cena: ligar e desligar recompilaria tudo
  rend.compileAsync?.(fx.grupo, cam, cena).catch(() => {});
  // mão direita presa à câmera; a frente (+X do movimento) é o fundo da tela
  const vista = new THREE.Group(), apoio = new THREE.Group(), mao = new THREE.Group(); cena.add(vista); vista.add(apoio); apoio.add(mao);
  apoio.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(0, 1, 0), V(1, 0, 0))); apoio.position.set(.3, -.42, -.62);
  let heroi = null; const fora = () => heroi?.grupo.visible, forca = t => { const fim = MOV[atual.mov].k.at(-1)[0]; return THREE.MathUtils.smoothstep(t, 0, .13) * (1 - THREE.MathUtils.smoothstep(t, fim - .35, fim)); };
  const espadas = {}, auras = {}, cargas = {}; let vidaMax = VIDA, el = 'fogo', atual = null, t = 99, trava = 0, vida = VIDA, folga = 0, calma = 0, alvoHud = null, tHud = 0, relogio = 0, vivo = true, defesa = 0;
  const carregador = new GLTFLoader(), falhas = [];
  for (const e in ESPADAS) {
    const l = Array.from({ length: 40 }, () => [V(Math.random() * .08 - .04, .2 + Math.random() * .75, Math.random() * .03 - .015), V().randomDirection().multiplyScalar(.09), Math.random() * 2, .5 + Math.random() * .8, .005 + Math.random() * .008]);
    auras[e] = pontos(l, materialParticulas(ELEMENTOS[e], { laco: 1, grav: ELEMENTOS[e].grav * .12 })); finalizar(auras[e]); mao.add(auras[e]);
    carregador.loadAsync(import.meta.resolve(`espada/espada_${e}.glb`)).then(g => { g.scene.traverse(o => { if (o.isMesh) { o.material.envMap = env; o.material.envMapIntensity = .7; o.frustumCulled = false; } }); mao.add(espadas[e] = g.scene); g.scene.visible = e === el; })
      .catch(x => { falhas.push(e); console.warn('Espada não carregou:', e, x?.message || x); });
  }

  /* barreiras: a saída de cada sala abre quando ela fica limpa */
  const barreiras = {}, tempo = { value: 0 };
  for (const [id, prox] of [['guardioes', 'c1'], ['nave', 'c2'], ['cripta', 'c3'], ['sacadas', 'c4']]) {
    const a = mundo.areas.find(x => x.id === id), b = mundo.areas.find(x => x.id === prox), p = mundo.portas.find(p => (p.a === a.i && p.b === b.i) || (p.a === b.i && p.b === a.i)), c = p.caixa.getCenter(V()), s = p.caixa.getSize(V()), aoLongoX = s.x > s.z;
    const veu = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: tempo, f: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float t,f; varying vec2 q; void main(){ vec2 p=q*vec2(6.,8.); float a=sin(p.x*2.+sin(p.y+t)*1.5)+sin(p.y*1.5-t*2.+sin(p.x*1.7)); float k=smoothstep(.9,1.9,abs(a)); float g=step(.94,fract(q.x*6.))+step(.96,fract(q.y*5.)); gl_FragColor=vec4(vec3(1.,.16,.05)*(.35+k+g*.6),(.3+.4*k+.3*g)*f); }' }));
    veu.position.set(c.x, 2, c.z); if (!aoLongoX) veu.rotation.y = Q; a.grupo.add(veu);
    const caixa = { x0: aoLongoX ? c.x - 2 : c.x - .15, x1: aoLongoX ? c.x + 2 : c.x + .15, z0: aoLongoX ? c.z - .15 : c.z - 2, z1: aoLongoX ? c.z + .15 : c.z + 2, y0: 0, y1: 4 }; mundo.caixas.push(caixa); barreiras[id] = { veu, caixa, aberta: false };
  }
  function abrir(id) { const b = barreiras[id]; if (!b || b.aberta) return; b.aberta = true; b.caixa.y0 = b.caixa.y1 = 0; }
  const vivos = a => mobs.lista.filter(m => m.area === a && !m.morto).length;
  function mobMorreu(m) { const n = vivos(m.area); if (n) return; abrir(m.area.id); vida = vidaMax; aoLimpar?.(m.area); }

  /* painel */
  $('golpes').innerHTML = TECLAS.map((k, i) => `<button data-i="${i}"><i></i><b></b><kbd>${k === 'Clique' ? '' : k}</kbd><em></em></button>`).join('');
  $('espadas').innerHTML = Object.keys(ESPADAS).map((e, i) => `<button data-e="${e}" style="--c:${CORES[e]}">${icone(e)}<kbd>${i + 1}</kbd></button>`).join('');
  for (const [i, b] of [...$('espadas').children].entries()) { const e = b.dataset.e; explicar(b, `Espada de ${ELEMENTOS[e].nome}`, ['Golpes: ' + Object.keys(ESPADAS[e]).map(k => EFEITOS[k].nome).join(', ')], 'Tecla ' + (i + 1)); }
  const num = x => String(x).replace('.', ','), detalhe = id => { const [mov, dano, rec, alc] = ESPADAS[el][id]; return [`Dano ${dano}` + (rec ? `, recarga ${rec} s` : ', sem recarga'), alc >= LONGE ? 'Acerta de longe, em quem está no centro da tela' : mov === 'giro' ? `Acerta em volta de você, até ${num(alc)} m` : `Acerta à frente, até ${num(alc)} m`, ...(ATORDOA[id] ? [`Atordoa por ${num(ATORDOA[id])} s`] : [])]; };
  const botoes = [...$('golpes').children], ids = () => Object.keys(ESPADAS[el]);
  function equipar(e) { if (trava > 0 || !ESPADAS[e]) return; atual = null; el = e; for (const k in ESPADAS) { if (espadas[k]) espadas[k].visible = k === e; auras[k].visible = k === e; }
    $('golpes').style.setProperty('--c', CORES[e]); ids().forEach((id, i) => { botoes[i].children[1].innerHTML = icone(id); explicar(botoes[i], EFEITOS[id].nome, detalhe(id), i ? 'Tecla ' + TECLAS[i] : 'Botão esquerdo do mouse'); }); for (const b of $('espadas').children) b.setAttribute('aria-pressed', b.dataset.e === e); }
  // no toque, a habilidade sai ao soltar: segurar o dedo mostra o que ela faz, sem gastar a recarga
  const lendo = () => document.body.classList.contains('lendo'), SEGURA = 400; let preso = null;
  $('golpes').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || lendo()) return; e.preventDefault(); if (e.pointerType === 'mouse' || b.dataset.i === '0') atacar(+b.dataset.i); else preso = [b, performance.now()]; });
  $('golpes').addEventListener('pointerup', e => { const b = e.target.closest('button'); if (preso && b === preso[0] && performance.now() - preso[1] < SEGURA) atacar(+b.dataset.i); preso = null; }); $('golpes').addEventListener('pointercancel', () => { preso = null; });
  $('espadas').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b && !lendo()) { e.preventDefault(); equipar(b.dataset.e); } });
  const numeros = Array.from({ length: 12 }, () => { const s = document.createElement('span'); $('danos').append(s); return { s, t: 9, p: V() }; }); let nN = 0;
  function numero(v, p, meu) { const n = numeros[nN++ % 12]; n.t = 0; n.p.copy(p); n.s.textContent = typeof v === 'string' ? v : Math.round(v); n.s.className = meu ? 'meu' : ''; }

  /* golpes */
  const frente = () => V(-Math.sin(j.yaw), 0, -Math.cos(j.yaw));
  // distância do jogador ao corpo do mob e o ponto do corpo virado para ele
  function perto(m, x = j.x, z = j.z) { let d = 1e9, p; for (const [a, b, r] of mobs.corpo(m)) { const k = Math.hypot(a - x, b - z) || 1e-3, v = k - r; if (v < d) { d = v; p = V(a + (x - a) / k * r * .9, 0, b + (z - b) / k * r * .9); } } return { m, d: Math.max(0, d), p }; }
  // perto vale o mais próximo; de longe vale quem está no centro da tela
  function alvos(area, alc, volta) { const f = frente(), peso = alc >= LONGE ? 120 : 3; return mobs.lista.filter(m => !m.morto && m.area === area).map(m => perto(m)).filter(q => { if (q.d > alc) return false; if (volta || q.d < .6) return true;
    const x = q.p.x - j.x, z = q.p.z - j.z, n = Math.hypot(x, z) || 1, c = (x * f.x + z * f.z) / n; q.fora = 1 - c; return c > (alc >= LONGE ? .86 : .5); }).sort((a, b) => a.d + (a.fora || 0) * peso - b.d - (b.fora || 0) * peso); }
  let areaJ = null, nGolpe = 0;
  function atacar(i) {
    const id = ids()[i]; if (!vivo || !id || trava > 0 || (cargas[id] || 0) > 0) return false;
    const [mov, dano, rec, alc, hit] = ESPADAS[el][id], M = MOV[mov], h = hit ?? M.hit, f = frente(), l = alvos(areaJ, alc, mov === 'giro'), q = l[0];
    const p = q ? q.p : V(j.x + f.x * (alc >= LONGE ? 7 : 2.4), 0, j.z + f.z * (alc >= LONGE ? 7 : 2.4)), esc = q ? THREE.MathUtils.clamp(q.m.h / 3.2, 1, 2.2) : 1;
    vista.updateMatrixWorld(true); atual = { id, mov, dano, alc, hit: h, p, esc, bateu: false }; t = 0; cargas[id] = rec; trava = h + (i ? .75 : .32); const aFora = fora() ? heroi.golpear(mov, M.hit, M.corte, i ? undefined : nGolpe++) : null;
    fx.iniciar(id, { hit: h, corte: M.corte, semRastro: M.semRastro, impacto: V(p.x, 1.2, p.z), giro: Math.atan2(-f.z, f.x), trajetoria: x => { if (aFora) return aFora(x); const { p, q } = pose(mov, x); return [V(0, .2, 0), V(0, .98, 0)].map(v => v.applyQuaternion(q).add(p).applyMatrix4(apoio.matrixWorld)); } });
    fx.atual.grupo.scale.setScalar(esc); fx.atual.grupo.position.y = j.y + .05; fx.atual.grupo.updateMatrixWorld(true); finalizar(fx.soltas); som?.('corte'); return true;
  }
  function acertar() {
    const a = atual, l = a.alc >= LONGE ? mobs.lista.filter(m => !m.morto && m.area === areaJ).map(m => perto(m, a.p.x, a.p.z)).filter(q => q.d < 1.6 * a.esc) : alvos(areaJ, a.alc, a.mov === 'giro');
    l.forEach((q, i) => { const v = a.dano * (i ? .6 : 1) * (.9 + Math.random() * .2); const entrou = mobs.ferir(q.m, v, ATORDOA[a.id]); numero(entrou ? v : 'Imune', V(q.p.x, Math.min(q.m.h * .75, 3.2), q.p.z)); alvoHud = q.m; tHud = 5; });
    if (l.length) som?.('acerto'); return l.length;
  }
  function ferir(dano, m) { if (!vivo || folga > 0) return; dano *= recebido(defesa); vida -= dano; folga = .35; calma = 4; $('ferida').style.opacity = Math.min(1, .45 + dano / 40); som?.('dor'); heroi?.reagir('ferir', dano / 14); if (vida <= 0) { vida = 0; vivo = false; parar(); heroi?.reagir('cair'); aoCair?.(m); } }
  function parar() { atual = null; t = 99; trava = 0; fx.parar(); fx.luz.intensity = 0; }
  function renascer() { vida = vidaMax; vivo = true; folga = 1.5; parar(); heroi?.reagir('levantar'); for (const k in cargas) cargas[k] = 0; mobs.reiniciar(); }

  function recomecar() { mobs.lista.forEach(mobs.voltar); for (const id in barreiras) { const b = barreiras[id]; b.aberta = false; b.caixa.y0 = 0; b.caixa.y1 = 4; b.veu.visible = true; b.veu.material.uniforms.f.value = 1; } renascer(); }

  const ve = V(); let mostrada = '', alvoNome = '';
  function quadro(dt, area, ativo) {
    relogio += dt; tempo.value = relogio; areaJ = area; if (ativo && mobs.lista.some(m => m.area === area && !m.morto && Math.hypot(m.x - j.x, m.z - j.z) < 14 + m.h)) heroi?.alertar(); escalaPontos.value = altura.value / (2 * Math.tan(cam.fov * Math.PI / 360));
    for (const id in barreiras) { const b = barreiras[id]; if (b.aberta && b.veu.visible) { b.veu.material.uniforms.f.value -= dt * .8; if (b.veu.material.uniforms.f.value <= 0) b.veu.visible = false; } }
    vista.position.copy(cam.position); vista.quaternion.copy(cam.quaternion); vista.visible = ativo;
    if (ativo) { folga -= dt; calma -= dt; trava -= dt; for (const k in cargas) cargas[k] = Math.max(0, cargas[k] - dt); if (vivo && calma <= 0) vida = Math.min(vidaMax, vida + dt * 6); if (atual || t < DURACAO) t += dt; }
    if (atual) { if (!atual.bateu && t >= atual.hit) { atual.bateu = true; acertar(); } if (trava <= 0) atual.solto = true; }
    if (fora()) heroi.quadro(dt, mao, atual && { t, forca: forca(t) });
    else { if (mao.parent !== apoio) apoio.add(mao); const g = pose(atual?.mov || 'horizontal', atual ? t : 0); mao.position.copy(g.p); mao.quaternion.copy(g.q); mao.position.y += Math.sin(relogio * 1.8) * .006 - Math.abs(Math.sin(j.passo / 2.1 * Math.PI)) * .012; } vista.updateMatrixWorld(true);
    if (fx.golpe && t <= DURACAO) fx.atualizar(t); if (t >= DURACAO) fx.luz.intensity = 0; else fx.luz.intensity *= 3;
    if (atual && t >= DURACAO) atual = null; if (atual?.solto && t > MOV[atual.mov].k.at(-1)[0]) atual = null;
    for (const k in auras) if (auras[k].visible) auras[k].material.uniforms.t.value = 10 + relogio;
    // painel
    { const n = Math.ceil(vida) + '/' + vidaMax; if (n !== mostrada) { mostrada = n; const f = vida / vidaMax; $('vida').firstElementChild.style.width = f * 100 + '%'; $('vida').lastElementChild.textContent = n; $('vida').setAttribute('aria-valuenow', Math.round(vida)); $('vida').setAttribute('aria-valuemax', vidaMax); $('vida').classList.toggle('baixa', f < .3); } } $('ferida').style.opacity = Math.max(0, $('ferida').style.opacity - dt * 1.6);
    ids().forEach((id, i) => { const r = ESPADAS[el][id][2], c = cargas[id] || 0; const b = botoes[i], n = c > .05 ? c < 1 ? c.toFixed(1).replace('.', ',') : String(Math.ceil(c)) : ''; if (b.dataset.n !== n) { if (b.dataset.n && !n) { b.classList.remove('pronta'); void b.offsetWidth; b.classList.add('pronta'); } b.dataset.n = n; b.lastElementChild.textContent = n; } b.firstElementChild.style.height = (r ? c / r * 100 : 0) + '%'; });
    if (areaJ?.id === 'chefe') { const b = mobs.lista.find(m => m.tipo === 'draevyra'); if (!b.morto) { alvoHud = b; tHud = 1; } } tHud -= dt; const on = alvoHud && tHud > 0; $('alvo').style.visibility = on ? 'visible' : 'hidden'; if (on) { const F = alvoHud.fases, nome = alvoHud.nome + (F ? `|${alvoHud.etapa + 1}ª fase: ${F[alvoHud.etapa].nome}` : ''); if (nome !== alvoNome) { alvoNome = nome; const [a, b = ''] = nome.split('|'), l = $('alvo').children; l[0].textContent = a; l[1].textContent = b; $('alvo').classList.toggle('chefe', !!F); l[2].lastElementChild.innerHTML = F ? F.slice(1).map(f => `<s style="left:${f.de * 100}%"></s>`).join('') : ''; } $('alvo').lastElementChild.firstElementChild.style.width = alvoHud.vida / alvoHud.vidaMax * 100 + '%'; }
    for (const n of numeros) { if (n.t > 1) { if (n.s.style.display !== 'none') n.s.style.display = 'none'; continue; } n.t += dt; ve.copy(n.p); ve.y += n.t * .8; ve.project(cam); n.s.style.display = ve.z < 1 ? 'block' : 'none'; n.s.style.opacity = Math.min(1, 2 - n.t * 2); n.s.style.transform = `translate(${(ve.x + 1) / 2 * innerWidth}px,${(1 - ve.y) / 2 * innerHeight}px)`; }
  }
  equipar(el);
  return { quadro, atacar, equipar, ferir, renascer, recomecar, mobMorreu, abrir, barreiras, falhas, fx, mao, alvos, set heroi(h) { heroi = h; }, get defesa() { return defesa; }, set defesa(v) { defesa = v; }, get vidaMax() { return vidaMax; }, set vidaMax(v) { vidaMax = v; vida = Math.min(vida, v); }, get vida() { return vida; }, set vida(v) { vida = v; }, get vivo() { return vivo; }, get el() { return el; }, get ocupado() { return trava > 0; }, cargas };
}
