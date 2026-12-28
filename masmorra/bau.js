// Baús de recompensa: um por sala. Surge quando a sala fica limpa, abre de perto e entrega a armadura (ou o coração da chefe).
// O lugar é procurado na planta: chão livre perto da saída, sem tapar o caminho da porta.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => x * x * (3 - 2 * x);
const SAIDA = { guardioes: 'c1', nave: 'c2', cripta: 'c3', sacadas: 'c4' }, RAIO = .85, ALCANCE = 2.6;
// segundos desde o toque: a tampa força, estoura, o prêmio sobe girando, voa até o jogador e é entregue
const ESTOURO = .55, VOO = 2.75, ENTREGA = 3.3;

function lugar(mundo, a) {
  const b = mundo.areas.find(x => x.id === SAIDA[a.id]), p = b && mundo.portas.find(p => (p.a === a.i && p.b === b.i) || (p.a === b.i && p.b === a.i)), c = p ? p.caixa.getCenter(V()) : V(92, 0, 16), s = p?.caixa.getSize(V()), longo = !p || s.x > s.z;
  let melhor = null; const folga = (x, z) => { let f = Math.min(x - a.x0, a.x1 - x, z - a.z0, a.z1 - z); for (const q of mundo.caixas) if (q.y0 < 2 && q.y1 > .05) f = Math.min(f, Math.hypot(x - lim(x, q.x0, q.x1), z - lim(z, q.z0, q.z1))); for (const q of mundo.circulos) if (!q.mob) f = Math.min(f, Math.hypot(x - q.x, z - q.z) - q.r); return f; };
  for (let x = a.x0 + 1.5; x < a.x1 - 1.4; x += .5) for (let z = a.z0 + 1.5; z < a.z1 - 1.4; z += .5) { const f = folga(x, z); if (f < 1.5) continue; const d = Math.hypot(x - c.x, z - c.z), eixo = longo ? Math.abs(x - c.x) : Math.abs(z - c.z), n = p ? Math.abs(d - 4.5) + (eixo < 2 ? 6 : 0) : d; if (!melhor || n < melhor.n) melhor = { x, z, n }; }
  const m = melhor || { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 }; m.yaw = Math.atan2((a.x0 + a.x1) / 2 - m.x, (a.z0 + a.z1) / 2 - m.z); return m;
}

export function criarBaus({ mundo, j, rend, cam, cena, calmo, aoAbrir, aoEstourar, aoEntregar }) {
  const mad = new THREE.MeshStandardMaterial({ color: 0x4a2d18, roughness: .8 }), ouro = new THREE.MeshStandardMaterial({ color: 0xc79a48, roughness: .38, metalness: .55, emissive: 0x2a1a06 }), dentro = new THREE.MeshBasicMaterial({ color: 0x120a05 });
  const brilho = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), coracao = new THREE.MeshStandardMaterial({ color: 0x7a0010, emissive: 0xd01028, emissiveIntensity: 1.4, roughness: .25 });
  const caixa = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), m); return o; }, carregador = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'imagem-simples' }; });
  const tempo = { value: 0 }, luzRaios = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: tempo, f: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float t,f; varying vec2 q; void main(){ float r=length(q),a=atan(q.y,q.x); float k=pow(.5+.5*sin(a*7.+t*.9),3.)*.6+pow(.5+.5*sin(a*11.-t*1.3+1.),4.)*.5; float c=(k*smoothstep(1.,.15,r)+exp(-r*r*14.)*.9)*smoothstep(1.,.7,r); gl_FragColor=vec4(vec3(1.,.72,.34)*c*f,1.); }' });
  // faíscas: um só conjunto para todos os baús, no espaço da masmorra
  const NF = 170, F = { p: new Float32Array(NF * 3).fill(-99), v: new Float32Array(NF * 3), l: new Float32Array(NF), i: 0 }, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(F.p, 3)); geo.setAttribute('l', new THREE.BufferAttribute(F.l, 1));
  const faiscas = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float l; varying float k; void main(){ k=l; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=l>0.?clamp(70.*(.4+.6*l)/-p.z,1.,40.):0.; }', fragmentShader: 'varying float k; void main(){ float r=length(gl_PointCoord*2.-1.); float a=exp(-r*r*5.)*min(1.,k*2.); gl_FragColor=vec4(mix(vec3(1.,.42,.1),vec3(1.,.92,.65),k)*a*1.6,1.); }' })); faiscas.frustumCulled = false; faiscas.name = 'faiscas'; cena.add(faiscas);
  const solta = (p, n, forca, sobe) => { for (; n > 0; n--) { const i = F.i = (F.i + 1) % NF, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * forca; F.p.set([p.x + Math.cos(a) * .1, p.y, p.z + Math.sin(a) * .1], i * 3); F.v.set([Math.cos(a) * r, sobe * (.4 + Math.random() * .8), Math.sin(a) * r], i * 3); F.l[i] = .6 + Math.random() * .4; } };
  function correr(dt) { let vivas = false; for (let i = 0; i < NF; i++) if (F.l[i] > 0) { vivas = true; F.l[i] -= dt * .75; F.v[i * 3 + 1] -= 6.5 * dt; for (let k = 0; k < 3; k++) F.p[i * 3 + k] += F.v[i * 3 + k] * dt; if (F.p[i * 3 + 1] < .04 && F.v[i * 3 + 1] < 0) { F.p[i * 3 + 1] = .04; F.v[i * 3 + 1] *= -.4; F.v[i * 3] *= .6; F.v[i * 3 + 2] *= .6; } } if (vivas || correr.ant) { geo.attributes.position.needsUpdate = geo.attributes.l.needsUpdate = true; } correr.ant = vivas; }
  const lista = mundo.areas.filter(a => a.sala).map(a => {
    const p = lugar(mundo, a), g = new THREE.Group(), tampa = new THREE.Group(), mostra = new THREE.Group(), meia = new THREE.CylinderGeometry(.42, .42, 1.3, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    g.add(caixa(1.3, .55, .84, 0, .275, 0, mad), caixa(1.2, .02, .74, 0, .555, 0, dentro)); for (const x of [-.5, 0, .5]) g.add(caixa(.1, .57, .88, x, .285, 0, ouro)); g.add(caixa(1.36, .08, .9, 0, .04, 0, ouro));
    tampa.position.set(0, .56, -.42); const arco = new THREE.Mesh(meia, mad); arco.position.set(0, 0, .42); tampa.add(arco); for (const x of [-.5, 0, .5]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), ouro); f.position.set(x, 0, .42); tampa.add(f); } const fecho = caixa(.2, .24, .08, 0, 0, 0, ouro); g.add(tampa, fecho);
    const fresta = new THREE.Mesh(new THREE.BoxGeometry(1.34, .05, .9).translate(0, .57, 0), brilho.clone()), raios = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), luzRaios.clone()); raios.material.uniforms.t = tempo; raios.position.y = 1.2; g.add(fresta, raios);
    const luz = new THREE.Mesh(new THREE.CylinderGeometry(.75, .45, 2.6, 20, 1, true).translate(0, 1.85, 0), brilho.clone()); g.add(luz, mostra); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; g.visible = false; g.name = 'bau-' + a.sala; a.grupo.add(g);
    return { a, sala: a.sala, ...p, g, tampa, fecho, fresta, raios, luz, mostra, estado: 'fora', t: 0, circ: { x: p.x, z: p.z, r: RAIO - .1, y1: 1 }, item: null };
  });
  const de = n => lista.find(b => b.sala === n);
  function por(b, o) { o.traverse(q => { if (q.isMesh) q.frustumCulled = false; }); b.mostra.add(o); b.item = o; o.visible = b.estado === 'aberto'; }
  function repouso(b) { b.tampa.rotation.set(0, 0, 0); b.g.scale.setScalar(1); b.g.rotation.set(0, b.yaw, 0); b.fecho.position.set(0, .53, .45); b.fecho.rotation.set(0, 0, 0); b.fecho.visible = true; b.fresta.material.opacity = 0; b.raios.material.uniforms.f.value = 0; }
  function recolher() { for (const b of lista) { b.estado = 'fora'; b.g.visible = false; repouso(b); b.luz.material.opacity = 0; b.mostra.clear(); b.item = null; mundo.circulos = mundo.circulos.filter(c => c !== b.circ); } }
  // id = armadura que aparece ao abrir; sem id, o coração da chefe
  function surgir(n, id) { const b = de(n); if (!b || b.estado !== 'fora') return; b.estado = 'fechado'; b.t = 0; b.g.visible = true; repouso(b); b.pousou = false; mundo.circulos.push(b.circ);
    if (!id) por(b, new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 1), coracao)); else carregador.loadAsync(import.meta.resolve(`armaduras/glb/leve/${id}.glb`)).then(g => { if (b.estado !== 'fora') { b.escala = .5; por(b, g.scene); rend.compileAsync?.(b.g, cam, cena).catch(() => {}); } }).catch(e => console.warn('Armadura do baú não carregou:', id, e?.message || e)); }
  const perto = () => lista.find(b => b.estado === 'fechado' && b.t > .8 && Math.hypot(b.x - j.x, b.z - j.z) < ALCANCE) || null;
  function abrir(b = perto()) { if (!b || b.estado !== 'fechado') return false; b.estado = 'aberto'; b.t = 0; b.entregue = b.estourou = false; b.giro = 0; if (b.item) b.item.visible = false; aoAbrir?.(b.sala); return true; }
  const boca = V(), daqui = V(), mola = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; // passa do ponto e volta
  function quadro(dt) { tempo.value += dt; correr(dt); for (const b of lista) { if (b.estado === 'fora') continue; b.t += dt; const t = b.t, g = b.g, R = b.raios; boca.set(b.x, .75, b.z); R.rotation.y = Math.atan2(cam.position.x - b.x, cam.position.z - b.z) - b.yaw;
    if (b.estado === 'fechado') { // sobe do chão, assenta com peso e, de tempos em tempos, dá um pulinho com luz na fresta
      const k = lim(t / .75), q = lim((t - .75) / .4); g.position.y = -1.1 * (1 - sm(k)) + (calmo ? 0 : .16 * Math.sin(Math.PI * k) * k); const a = .12 * Math.sin(q * Math.PI * 2) * (1 - q); if (t > .75 && !b.pousou) { b.pousou = true; solta(boca.setY(.1), 18, 2, 1); }
      const u = calmo ? 0 : (t % 3.2) - 2.6, h = u > 0 && t > 3 ? Math.sin(u / .6 * Math.PI) : 0; g.scale.set(1 + a * .6, 1 - a, 1 + a * .6); g.position.y += .07 * h * Math.abs(Math.sin(u * 16)); g.rotation.z = .035 * h * Math.sin(u * 34); b.tampa.rotation.x = -.07 * h * Math.abs(Math.sin(u * 17)); b.fresta.material.opacity = .25 + .12 * Math.sin(t * 3) + .5 * h; b.luz.material.opacity = .07 + .03 * Math.sin(t * 3); continue; }
    const f = lim(t / ESTOURO), d = t - ESTOURO;
    if (d < 0) { const n = calmo ? 0 : f * f; g.position.y = .05 * n * Math.abs(Math.sin(t * 38)); g.rotation.set(0, b.yaw + .02 * n * Math.sin(t * 47), .05 * n * Math.sin(t * 61)); g.scale.set(1 + .05 * n, 1 - .09 * n, 1 + .05 * n); b.tampa.rotation.x = -.13 * n * Math.abs(Math.sin(t * 29)); b.fresta.material.opacity = .3 + .7 * f; b.raios.material.uniforms.f.value = .25 * f; if (Math.random() < dt * 40 * f) solta(boca, 1, 1.4, 1.6); continue; } // a tampa força contra o fecho
    if (!b.estourou) { b.estourou = true; b.giro = 11; solta(boca, 85, 2.6, 5.2); if (b.item) b.item.visible = true; aoEstourar?.(b.sala); }
    const salto = lim(d / .42), pulo = calmo ? 0 : Math.exp(-d * 7) * Math.sin(d * 26); g.position.y = Math.max(0, .1 * pulo); g.rotation.set(0, b.yaw, 0); g.scale.set(1 - .1 * pulo, 1 + .16 * pulo, 1 - .1 * pulo); b.tampa.rotation.x = -2 * mola(salto) + .16 * Math.exp(-Math.max(0, d - .42) * 5) * Math.sin(Math.max(0, d - .42) * 19); // abre com tudo, bate atrás e balança
    if (d < 1.2) { b.fecho.position.set(.25 * d, Math.max(.05, .53 + 2.6 * d - 5.5 * d * d), .45 + 1.7 * Math.min(d, .55)); b.fecho.rotation.set(d * 11, 0, d * 7); } else b.fecho.visible = d < 4;
    const v = lim((t - VOO) / (ENTREGA - VOO)), some = 1 - lim((t - ENTREGA) / 1.1); b.fresta.material.opacity = .8 * some; b.luz.material.opacity = .42 * lim(d / .2) * some; R.material.uniforms.f.value = (.85 + 1.4 * Math.exp(-d * 6)) * some * (1 - .5 * v); R.scale.setScalar(.6 + .4 * lim(d / .3)); R.position.y = .7 + .9 * sm(lim(d / .8));
    if (b.item) { const s = lim(d / .85), e = b.escala || 1; b.giro += ((v ? 14 : 1.1) - b.giro) * Math.min(1, dt * (v ? 6 : 2.6)); b.mostra.rotation.y += b.giro * dt; const alto = .45 + 1.0 * mola(s) + .05 * Math.sin(d * 2.6) * s, w = v * v * (3 - 2 * v); // sobe, passa um pouco do ponto e flutua; depois faz um arco até o peito do jogador
      b.mostra.position.set(0, alto + .55 * Math.sin(Math.PI * w), 0); if (v) { daqui.set(j.x, j.y + 1.15, j.z); g.worldToLocal(daqui); daqui.y += .55 * Math.sin(Math.PI * w); b.mostra.position.lerp(daqui, w); } b.mostra.scale.setScalar(Math.max(.001, e * (.1 + .9 * lim(mola(s), 0, 1.1)) * (1 - .8 * w))); b.item.visible = t < ENTREGA; if (b.item.visible && Math.random() < dt * (v ? 90 : 14)) solta(b.mostra.getWorldPosition(daqui), 1, .5, .6); }
    if (!b.entregue && t >= ENTREGA) { b.entregue = true; solta(daqui.set(j.x, j.y + 1.1, j.z), 45, 2.4, 2.6); aoEntregar?.(b.sala); } } }
  for (const b of lista) repouso(b);
  return { lista, de, surgir, recolher, perto, abrir, quadro };
}
