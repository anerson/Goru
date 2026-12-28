// Baús de recompensa: um por sala. Surge quando a sala fica limpa, abre de perto e entrega a armadura (ou o coração da chefe).
// O lugar é procurado na planta: chão livre perto da saída, sem tapar o caminho da porta.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => x * x * (3 - 2 * x);
const SAIDA = { guardioes: 'c1', nave: 'c2', cripta: 'c3', sacadas: 'c4' }, RAIO = .85, ALCANCE = 2.6, ENTREGA = 2.9;

function lugar(mundo, a) {
  const b = mundo.areas.find(x => x.id === SAIDA[a.id]), p = b && mundo.portas.find(p => (p.a === a.i && p.b === b.i) || (p.a === b.i && p.b === a.i)), c = p ? p.caixa.getCenter(V()) : V(92, 0, 16), s = p?.caixa.getSize(V()), longo = !p || s.x > s.z;
  let melhor = null; const folga = (x, z) => { let f = Math.min(x - a.x0, a.x1 - x, z - a.z0, a.z1 - z); for (const q of mundo.caixas) if (q.y0 < 2 && q.y1 > .05) f = Math.min(f, Math.hypot(x - lim(x, q.x0, q.x1), z - lim(z, q.z0, q.z1))); for (const q of mundo.circulos) if (!q.mob) f = Math.min(f, Math.hypot(x - q.x, z - q.z) - q.r); return f; };
  for (let x = a.x0 + 1.5; x < a.x1 - 1.4; x += .5) for (let z = a.z0 + 1.5; z < a.z1 - 1.4; z += .5) { const f = folga(x, z); if (f < 1.5) continue; const d = Math.hypot(x - c.x, z - c.z), eixo = longo ? Math.abs(x - c.x) : Math.abs(z - c.z), n = p ? Math.abs(d - 4.5) + (eixo < 2 ? 6 : 0) : d; if (!melhor || n < melhor.n) melhor = { x, z, n }; }
  const m = melhor || { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 }; m.yaw = Math.atan2((a.x0 + a.x1) / 2 - m.x, (a.z0 + a.z1) / 2 - m.z); return m;
}

export function criarBaus({ mundo, j, rend, cam, cena, aoAbrir, aoEntregar }) {
  const mad = new THREE.MeshStandardMaterial({ color: 0x4a2d18, roughness: .8 }), ouro = new THREE.MeshStandardMaterial({ color: 0xc79a48, roughness: .38, metalness: .55, emissive: 0x2a1a06 }), dentro = new THREE.MeshBasicMaterial({ color: 0x120a05 });
  const brilho = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), coracao = new THREE.MeshStandardMaterial({ color: 0x7a0010, emissive: 0xd01028, emissiveIntensity: 1.4, roughness: .25 });
  const caixa = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), m); return o; }, carregador = new GLTFLoader().register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'imagem-simples' }; });
  const lista = mundo.areas.filter(a => a.sala).map(a => {
    const p = lugar(mundo, a), g = new THREE.Group(), tampa = new THREE.Group(), mostra = new THREE.Group(), meia = new THREE.CylinderGeometry(.42, .42, 1.3, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    g.add(caixa(1.3, .55, .84, 0, .275, 0, mad), caixa(1.2, .02, .74, 0, .555, 0, dentro)); for (const x of [-.5, 0, .5]) g.add(caixa(.1, .57, .88, x, .285, 0, ouro)); g.add(caixa(1.36, .08, .9, 0, .04, 0, ouro));
    tampa.position.set(0, .56, -.42); const arco = new THREE.Mesh(meia, mad); arco.position.set(0, 0, .42); tampa.add(arco); for (const x of [-.5, 0, .5]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), ouro); f.position.set(x, 0, .42); tampa.add(f); } tampa.add(caixa(.2, .24, .08, 0, -.03, .87, ouro)); g.add(tampa);
    const luz = new THREE.Mesh(new THREE.CylinderGeometry(.75, .45, 2.6, 20, 1, true).translate(0, 1.85, 0), brilho.clone()); g.add(luz, mostra); g.position.set(p.x, 0, p.z); g.rotation.y = p.yaw; g.visible = false; g.name = 'bau-' + a.sala; a.grupo.add(g);
    return { a, sala: a.sala, ...p, g, tampa, luz, mostra, estado: 'fora', t: 0, circ: { x: p.x, z: p.z, r: RAIO - .1, y1: 1 }, item: null };
  });
  const de = n => lista.find(b => b.sala === n);
  function por(b, o) { o.traverse(q => { if (q.isMesh) q.frustumCulled = false; }); b.mostra.add(o); b.item = o; o.visible = b.estado === 'aberto'; }
  function recolher() { for (const b of lista) { b.estado = 'fora'; b.g.visible = false; b.tampa.rotation.x = 0; b.luz.material.opacity = 0; b.mostra.clear(); b.item = null; mundo.circulos = mundo.circulos.filter(c => c !== b.circ); } }
  // id = armadura que aparece ao abrir; sem id, o coração da chefe
  function surgir(n, id) { const b = de(n); if (!b || b.estado !== 'fora') return; b.estado = 'fechado'; b.t = 0; b.g.visible = true; mundo.circulos.push(b.circ);
    if (!id) por(b, new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 1), coracao)); else carregador.loadAsync(import.meta.resolve(`armaduras/glb/leve/${id}.glb`)).then(g => { if (b.estado !== 'fora') { b.escala = .5; por(b, g.scene); rend.compileAsync?.(b.g, cam, cena).catch(() => {}); } }).catch(e => console.warn('Armadura do baú não carregou:', id, e?.message || e)); }
  const perto = () => lista.find(b => b.estado === 'fechado' && b.t > .8 && Math.hypot(b.x - j.x, b.z - j.z) < ALCANCE) || null;
  function abrir(b = perto()) { if (!b || b.estado !== 'fechado') return false; b.estado = 'aberto'; b.t = 0; b.entregue = false; if (b.item) b.item.visible = true; aoAbrir?.(b.sala); return true; }
  function quadro(dt) { for (const b of lista) { if (b.estado === 'fora') continue; b.t += dt; const t = b.t;
    if (b.estado === 'fechado') { const k = lim(t / .8); b.g.position.y = -1.1 * (1 - sm(k)); b.tampa.rotation.x = 0; b.luz.material.opacity = .1 + .05 * Math.sin(t * 3); continue; }
    const k = lim(t / .55); b.tampa.rotation.x = -1.95 * (1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2); b.luz.material.opacity = .5 * lim(t / .4) * (1 - lim((t - ENTREGA) / 1.2)); // a tampa passa do ponto e volta
    if (b.item) { const s = sm(lim((t - .3) / 1.1)), v = sm(lim((t - ENTREGA + .5) / .5)), e = b.escala || 1; b.mostra.scale.setScalar(Math.max(.001, e * (.15 + .85 * s) * (1 - v))); b.mostra.position.set(0, .45 + .75 * s + .04 * Math.sin(t * 2.4), 0); b.mostra.rotation.y = t * 1.5; if (v) { const w = b.g.worldToLocal(V(j.x, j.y + 1.1, j.z)); b.mostra.position.lerp(w, v); } b.item.visible = v < 1; }
    if (!b.entregue && t >= ENTREGA) { b.entregue = true; aoEntregar?.(b.sala); } } }
  return { lista, de, surgir, recolher, perto, abrir, quadro };
}
