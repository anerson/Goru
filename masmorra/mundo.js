import * as THREE from 'three';
import { C, ANDAR, AREAS, SPAWNS } from './planta.js';

/* ---------- kit ---------- */
export function lerKit(buf) {
  const n = new DataView(buf).getUint32(0, true), base = 4 + n, kit = {};
  for (const a of JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))) {
    const o = base + a.off, pos = new Int16Array(buf, o, a.v * 4), nor = new Int8Array(buf, o + a.v * 8, a.v * 4);
    const p = new Float32Array(a.v * 3), ao = new Float32Array(a.v), k = a.esc / 32767;
    for (let i = 0; i < a.v; i++) {
      for (let j = 0; j < 3; j++) p[i * 3 + j] = pos[i * 4 + j] * k;
      ao[i] = nor[i * 4 + 3] / 127;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, o + a.v * 12, a.i), 1));
    kit[a.nome] = g;
  }
  return kit;
}
const comAO = g => (g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)), g);

/* ---------- materiais ---------- */
function ruido(N = 256) { // ruído periódico: R manchas largas, G grão fino
  const oit = (f, s) => {
    const g = new Float32Array(f * f); let x = s;
    for (let i = 0; i < g.length; i++) { x = (x * 16807) % 2147483647; g[i] = x / 2147483647; }
    return (u, v) => {
      u *= f; v *= f; const i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const q = (m, n) => g[(n % f) * f + m % f];
      return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
  };
  const R = [4, 8, 16, 32].map((f, i) => oit(f, 11 + i)), G = [16, 32, 64, 128].map((f, i) => oit(f, 71 + i)), d = new Uint8Array(N * N * 4);
  const soma = (l, u, v) => { let s = 0, a = .5, t = 0; for (const f of l) { s += f(u, v) * a; t += a; a *= .6; } return s / t; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4; d[k] = soma(R, i / N, j / N) * 255; d[k + 1] = soma(G, i / N, j / N) * 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

function pedra(tex) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 });
  m.onBeforeCompile = s => {
    s.uniforms.tRuido = { value: tex };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ao; varying float vAo; varying vec3 vWp, vWn;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWp = (modelMatrix * wp4).xyz; vAo = ao; vWn = inverseTransformDirection(transformedNormal, viewMatrix);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tRuido; varying float vAo; varying vec3 vWp, vWn;
        vec2 tri(vec3 p, vec3 b){ return texture2D(tRuido,p.zy).rg*b.x + texture2D(tRuido,p.xz).rg*b.y + texture2D(tRuido,p.xy).rg*b.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vWn)), vec3(5.)); bw /= bw.x+bw.y+bw.z;
        float mancha = tri(vWp*.11, bw).r, grao = tri(vWp*.55, bw).g;
        float umido = smoothstep(.62,.4,mancha) * smoothstep(1.6,0.,vWp.y);
        diffuseColor.rgb *= mix(.5,1.2,smoothstep(.25,.75,mancha)) * mix(.65,1.2,grao) * mix(.28,1.,vAo);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.55,.66,.55), umido*.7);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .38, umido*smoothstep(.7,.95,vWn.y));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          float h = grao*.03, hx = dFdx(h), hy = dFdy(h);
          vec3 r1 = cross(dy,normal), r2 = cross(normal,dx); float det = dot(dx,r1);
          vec3 g = sign(det)*(hx*r1+hy*r2);
          float perto = smoothstep(16.,4.,length(vViewPosition));
          normal = normalize(abs(det)*normal - g*perto); }`);
  };
  return m;
}

function vitralTex(rosa) { // vidro em losangos com chumbo; cor vem da instância
  const c = document.createElement('canvas'); c.width = 256; c.height = rosa ? 256 : 512; const g = c.getContext('2d'), W = c.width, H = c.height;
  let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#888'; g.fillRect(0, 0, W, H); g.strokeStyle = '#080808'; g.lineWidth = 5;
  const cel = ps => { const l = 34 + r() * 62; g.fillStyle = `hsl(${r() * 50 + (r() < .2 ? 170 : 0)} 28% ${l}%)`; g.beginPath(); ps.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.fill(); g.stroke(); };
  if (rosa) for (let k = 5; k > 0; k--) for (let i = 0, n = 6 + k * 3; i < n; i++) {
    const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, R = k * 27, p = (t, q) => [128 + Math.cos(t) * q, 128 + Math.sin(t) * q]; cel([p(a, R), p(b, R), p(b, R - 27), p(a, R - 27)]);
  } else for (let j = -1; j < 14; j++) for (let i = -1; i < 6; i++) {
    const x = i * 52 + (j % 2 ? 26 : 0), y = j * 40; cel([[x, y], [x + 26, y - 40], [x + 52, y], [x + 26, y + 40]]);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function runaTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256); g.strokeStyle = '#fff'; g.lineCap = 'round';
  const anel = (r, l) => { g.lineWidth = l; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
  anel(244, 8); anel(196, 4); anel(90, 4);
  g.lineWidth = 5; for (const o of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 4; i++) g.lineTo(Math.cos(o + i * 2.0944) * 194, Math.sin(o + i * 2.0944) * 194); g.stroke(); }
  let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 18; i++) { g.save(); g.rotate(i / 18 * 6.2832); g.translate(0, -220); g.beginPath(); g.moveTo(-9 * r(), -15); g.lineTo(0, 15); for (let k = 0; k < 2; k++) { g.moveTo(0, -12 + r() * 20); g.lineTo(12 - r() * 24, -12 + r() * 24); } g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- abóbada ogival ---------- */
const R0 = 1.28125, perfil = t => Math.sqrt(Math.max(0, R0 * R0 - (Math.min(1, Math.abs(t)) + R0 - 1) ** 2)) / 1.25;
function abobada(lx, lz, sobe) {
  const N = 16, a = lx / 2, b = lz / 2, us = []; for (let i = -N; i <= N; i++) us.push(Math.sin(i / N * Math.PI / 2));
  const P = [], I = [], M = us.length;
  for (const v of us) for (const u of us) P.push(u * a, sobe * Math.max(perfil(u), perfil(v)), v * b);
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) {
    const p = j * M + i, q = p + 1, r = p + M, s = r + 1;
    if ((i < N) === (j < N)) I.push(p, q, s, p, s, r); else I.push(p, q, r, q, s, r); // vira para baixo
  }
  const teto = new THREE.BufferGeometry(); teto.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); teto.setIndex(I); teto.computeVertexNormals();
  const tubo = (f, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(us.filter((_, i) => i % 2 === 0).map(f)), 28, r, 6);
  const y = t => sobe * perfil(t) - .04, nerv = [
    tubo(t => new THREE.Vector3(t * a, y(t), t * b), .11), tubo(t => new THREE.Vector3(t * a, y(t), -t * b), .11),
    tubo(t => new THREE.Vector3(t * a, y(t), b), .15), tubo(t => new THREE.Vector3(t * a, y(t), -b), .15),
    tubo(t => new THREE.Vector3(a, y(t), t * b), .15), tubo(t => new THREE.Vector3(-a, y(t), t * b), .15),
    new THREE.SphereGeometry(.3, 10, 8).translate(0, sobe - .06, 0)];
  return [comAO(teto), ...nerv.map(comAO)];
}
function luneta(l, sobe) {
  const s = new THREE.Shape(); s.moveTo(-l / 2, 0); s.lineTo(l / 2, 0);
  for (let i = 1; i <= 40; i++) { const t = Math.sin((1 - i / 20) * Math.PI / 2); s.lineTo(t * l / 2, sobe * perfil(t) + .1); }
  return comAO(new THREE.ShapeGeometry(s));
}

/* ---------- montagem ---------- */
export function construir(cena, kit, matChama) {
  const tex = ruido(), mPedra = pedra(tex), mFerro = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: .55, metalness: .7 });
  const mVid = new THREE.MeshBasicMaterial({ map: vitralTex(false) }), mRosa = new THREE.MeshBasicMaterial({ map: vitralTex(true) });
  const mFeixe = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float f; varying vec3 c; void main(){ f=uv.y; c=instanceColor; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float f; varying vec3 c; void main(){ gl_FragColor=vec4(c*f*f*.075,1.); }',
  });
  const mRuna = new THREE.MeshBasicMaterial({ map: runaTex(), color: 0xff4a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const feixe = (() => { // prisma de luz que entra pela janela
    const P = [], U = [], I = [], w = .42, a = [[-w, 1], [w, 1], [w, 3.1], [-w, 3.1]], d = [0, -4.6, 6];
    a.forEach(([x, y], i) => { const [x2, y2] = a[(i + 1) % 4], k = P.length / 3; P.push(x, y, 0, x2, y2, 0, x2 * 1.5, y2 + d[1], d[2], x * 1.5, y + d[1], d[2]); U.push(0, 1, 0, 1, 0, 0, 0, 0); I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  })();
  const suporte = new THREE.LatheGeometry([[0, 0], [.03, .02], [.035, .5], [.11, .62], [.09, .64], [0, .6]].map(p => new THREE.Vector2(...p)), 10);
  const braseiro = new THREE.LatheGeometry([[0, 0], [.3, 0], [.28, .06], [.06, .16], [.05, .8], [.12, .88], [.42, 1.12], [.44, 1.2], [.36, 1.18], [0, 1]].map(p => new THREE.Vector2(...p)), 16);
  const lustre = new THREE.TorusGeometry(1.1, .05, 6, 32).rotateX(Math.PI / 2), corrente = new THREE.CylinderGeometry(.018, .018, 1, 5).translate(0, .5, 0);
  const caixa = comAO(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0));
  const EX = { ferroTocha: [suporte, mFerro], braseiro: [braseiro, mFerro], lustre: [lustre, mFerro], corrente: [corrente, mFerro], caixa: [caixa, mPedra],
    vid: [new THREE.PlaneGeometry(1, 2.5), mVid], rosaV: [new THREE.CircleGeometry(.56, 24), mRosa], feixe: [feixe, mFeixe], runa: [new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mRuna] };

  const mundo = { areas: [], caixas: [], circulos: [], solo: new Map(), runas: [], portao: null };
  AREAS.forEach((A, i) => { for (let z = A.z; z < A.z + A.d; z++) for (let x = A.x; x < A.x + A.w; x++) mundo.solo.set(x + ',' + z, i); });
  const dono = (x, z) => mundo.solo.get(x + ',' + z);
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), cor = new THREE.Color();
  // paredes: [dx, dz, rotação]; a frente do kit (+Z) aponta para dentro da sala
  const LADOS = [[0, -1, 0], [-1, 0, Math.PI / 2], [0, 1, Math.PI], [1, 0, -Math.PI / 2]];
  let semente = 3; const rnd = () => (semente = semente * 16807 % 2147483647) / 2147483647;

  AREAS.forEach((A, ai) => {
    const grupo = new THREE.Group(), lotes = {}, chamas = [], X0 = A.x * C, Z0 = A.z * C, LX = A.w * C, LZ = A.d * C;
    grupo.name = A.id;
    const por = (n, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, tinta = A.pedra, rx = 0) => {
      E.set(rx, ry, 0, 'YXZ');
      (lotes[n] ||= []).push([new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E).clone(), new THREE.Vector3(sx, sy, sz)), tinta]);
    };
    const bloco = (x0, x1, z0, z1, y0, y1) => mundo.caixas.push({ x0, x1, z0, z1, y0, y1 });
    const circ = (x, z, r, y1 = 99) => mundo.circulos.push({ x, z, r, y1 });
    // ponto na parede: s ao longo dela, f para dentro da sala
    const naParede = (L, cx, cz, s, f) => { const c = Math.cos(L[2]), n = Math.sin(L[2]); return [cx + s * c + f * n, cz - s * n + f * c]; };
    const chama = (x, y, z, t = 1, luz = 1) => chamas.push({ x, y, z, t, luz });
    const tocha = (L, x, z, y) => { const [a, b] = naParede(L, x, z, 0, .42), [p, q] = naParede(L, x, z, 0, .16); por('ferroTocha', p, y - .55, q, L[2], 1, 1, 1, 0xffffff, .42); chama(a, y + .16, b); };
    const bras = (x, z, y = 0) => { por('braseiro', x, y, z, 0, 1, 1, 1, 0xffffff); chama(x, y + 1.38, z, 1.7, 1.3); circ(x, z, .45); };
    const est = (n, x, z, ry, e = 1, y = 0, ped = e) => { por('pedestal', x, y, z, ry, ped, .7, ped); por(n, x, y + .8, z, ry, e); const r = .52 * ped; bloco(x - r, x + r, z - r, z + r, 0, 9); };
    const lus = (x, y, z, topo, e = 1) => { por('lustre', x, y, z, 0, e, 1, e, 0xffffff); por('corrente', x, y, z, 0, 1, topo - y, 1, 0xffffff);
      for (let i = 0; i < 3; i++) por('corrente', x, y + 1.1 * e, z, i * 2.094, 1, 1.55 * e, 1, 0xffffff, 2.36);
      for (let i = 0; i < 8; i++) chama(x + Math.cos(i * .785) * 1.1 * e, y + .16, z + Math.sin(i * .785) * 1.1 * e, .34, i ? 0 : 2); };

    // piso
    for (let z = 0; z < A.d; z++) for (let x = 0; x < A.w; x++) {
      cor.setHex(A.pedra).multiplyScalar(.72 + rnd() * .22);
      por('piso', X0 + x * 2 + 1, 0, Z0 + z * 2 + 1, Math.floor(rnd() * 4) * Math.PI / 2, 1, 1, 1, cor.getHex());
      if (!A.sala) por('piso', X0 + x * 2 + 1, ANDAR, Z0 + z * 2 + 1, 0, 1, 1, 1, A.pedra, Math.PI);
    }
    // paredes
    for (const L of LADOS) {
      const horiz = L[1] !== 0, n = horiz ? A.w : A.d, portas = [];
      for (let i = 0; i < n; i++) {
        const cx = horiz ? A.x + i : L[0] < 0 ? A.x : A.x + A.w - 1, cz = horiz ? (L[1] < 0 ? A.z : A.z + A.d - 1) : A.z + i;
        const aberto = dono(cx + L[0], cz + L[1]) !== undefined; if (aberto) portas.push(i);
        const wx = (cx + .5 + L[0] / 2) * C, wz = (cz + .5 + L[1] / 2) * C;
        for (let t = 0; t < (A.andares || 1); t++) {
          if (aberto && !t) continue;
          const jan = A.sala && (t ? i % 2 === (t + (n % 4 ? 1 : 0)) % 2 : A.id === 'guardioes' && (i === 1 || i === n - 2));
          por((jan ? 'janela' : 'parede') + (t ? '_leve' : ''), wx, t * ANDAR, wz, L[2]); // andares de cima usam a peça leve
          if (jan) {
            const [vx, vz] = naParede(L, wx, wz, 0, -.29); por('vid', vx, t * ANDAR + 2.2, vz, L[2], 1.3, 1.2, 1, A.vidro);
            if (L === LADOS[0] || L === LADOS[1]) por('feixe', wx, t * ANDAR, wz, L[2], 1, 1, 1, A.vidro);
          }
        }
      }
      // pilastras nas juntas pares; nos corredores, mísulas que seguram o teto
      for (let i = 0; i <= n; i += 2) {
        if (portas.includes(i) && portas.includes(i - 1)) continue;
        const px = horiz ? X0 + i * 2 : L[0] < 0 ? X0 : X0 + LX, pz = horiz ? (L[1] < 0 ? Z0 : Z0 + LZ) : Z0 + i * 2;
        const ponta = i === 0 || i === n;
        if (A.sala) { if (ponta && !horiz) continue; for (let t = 0; t < A.andares; t++) por(t ? 'pilastra_leve' : 'pilastra', px, t * ANDAR, pz, L[2]); }
        else if (n > 2 && !ponta) { por('misula', px, 0, pz, L[2]); if (i % 4 === 2) tocha(L, ...naParede(L, px, pz, 0, .14), 2.1); }
      }
      if (portas.length && A.sala) { // arco do portal, no lado da sala
        const m = (portas[0] + portas.length / 2) * 2, px = horiz ? X0 + m : L[0] < 0 ? X0 : X0 + LX, pz = horiz ? (L[1] < 0 ? Z0 : Z0 + LZ) : Z0 + m;
        por('arco', px, 0, pz, L[2], 1.27, .82, 1.1);
        for (const s of [-1.9, 1.9]) { const [a, b] = naParede(L, px, pz, s, 0); bloco(a - (horiz ? .2 : .35), a + (horiz ? .2 : .35), b - (horiz ? .35 : .2), b + (horiz ? .35 : .2), 0, 9); }
        for (const s of [-2.9, 2.9]) tocha(L, ...naParede(L, px, pz, s, 0), 2.3);
      }
    }
    if (A.sala) {
      const alt = A.andares * ANDAR, som = (b, o) => b.reduce((r, v) => (r.push(r.at(-1) + v * C), r), [o]), bx = som(A.baiasX, X0), bz = som(A.baiasZ, Z0);
      // cantos com mísulas
      for (const [x, z, r] of [[X0, Z0, 0], [X0, Z0 + LZ, Math.PI / 2], [X0 + LX, Z0 + LZ, Math.PI], [X0 + LX, Z0, -Math.PI / 2]]) por('canto', x, alt - ANDAR, z, r);
      // abóbadas + lunetas com rosácea
      bx.slice(1).forEach((x1, i) => bz.slice(1).forEach((z1, j) => {
        const lx = x1 - bx[i], lz = z1 - bz[j], k = `ab${lx}_${lz}_${A.sobe}`;
        if (!EX[k + '_0']) abobada(lx, lz, A.sobe).forEach((g, q) => EX[k + '_' + q] = [g, mPedra]);
        for (let q = 0; q < 8; q++) por(k + '_' + q, bx[i] + lx / 2, alt, bz[j] + lz / 2);
      }));
      for (const L of LADOS) {
        const h = L[1] !== 0, b = h ? bx : bz;
        for (let i = 1; i < b.length; i++) {
          const l = b[i] - b[i - 1], m = (b[i] + b[i - 1]) / 2, k = `lu${l}_${A.sobe}`; EX[k] ||= [luneta(l, A.sobe), mPedra];
          const px = h ? m : L[0] < 0 ? X0 : X0 + LX, pz = h ? (L[1] < 0 ? Z0 : Z0 + LZ) : m, e = Math.min(l / 2, A.sobe) * .62 / .6, cy = alt + e * .6 + .16;
          por(k, px, alt, pz, L[2]);
          const [a, c] = naParede(L, px, pz, 0, .03), [p, q] = naParede(L, px, pz, 0, .07); por('rosaV', a, cy, c, L[2], e, e, 1, A.vidro); por('rosacea_leve', p, cy, q, L[2], e);
        }
      }
      // colunas
      for (const x of bx.slice(1, -1)) for (const z of bz.slice(1, -1)) {
        if (A.coluna === 'pilar') { por('pilar', x, ANDAR * .28, z, 0, .9, ANDAR / 3.57, .9); bloco(x - .42, x + .42, z - .42, z + .42, 0, 9); }
        else { const e = [1.35, 1.9, 2.9, 3.6][A.andares - 1]; por('coluna', x, 0, z, 0, e, alt / 3.3, e); circ(x, z, .29 * e); }
      }
    }

    /* mobília de cada sala */
    const W = -Math.PI / 2, O = Math.PI / 2;
    if (A.id === 'guardioes') {
      for (const z of [11, 17]) { est('estatua1', -4.9, z, O); est('estatua1', 20.9, z, W); }
      est('estatua2', -4.4, 26.4, Math.PI * .75); est('estatua2', 20.4, 26.4, -Math.PI * .75);
      lus(8, 7.6, 14, 10.5, 1.3); lus(-2, 7.4, 14, 10.5); lus(18, 7.4, 14, 10.5);
      for (const x of [2, 14]) bras(x, 1.4); for (const x of [-4, 20]) for (const z of [4, 23.4]) bras(x, z);
    }
    if (A.id === 'nave') {
      for (let z = 40; z <= 72; z += 4) for (const [x, r, L] of [[X0, O, LADOS[1]], [X0 + LX, W, LADOS[3]]]) {
        const l = x > X0; if (l && Math.abs(z - 56) <= 4) continue; // vão da porta leste e tochas
        por('arcada', x + (l ? -.2 : .2), 0, z, r, 1.03, 1, 1); por('friso', x + (l ? -.18 : .18), 2.27, z, r, 1.1, 1, 1);
        bloco(l ? x - .45 : x, l ? x : x + .45, z - 1.7, z + 1.7, 0, 3);
        if (z % 8 === 4) tocha(L, x, z + 2, 2.6);
      }
      por('arco', 8, .36, 73.6, Math.PI, 1.05, 1.05, 1); por('vitral', 8, .5, 73.72, Math.PI, 1.9, 1.55, 1.2); por('vid', 8, 2.9, 73.78, Math.PI, 2, 1.7, 1, A.vidro);
      por('caixa', 8, 0, 72.4, 0, 6, .18, 3.2); por('caixa', 8, .18, 72.8, 0, 5, .18, 2.4); bloco(5, 11, 70.8, 74, 0, .18); bloco(5.5, 10.5, 71.6, 74, 0, .36);
      est('estatua2', 8, 72.7, Math.PI, 1.25, .36, 1.1); bras(5.9, 71.9, .36); bras(10.1, 71.9, .36);
      for (const z of [46, 56, 66]) lus(8, 9.6, z, 14.7, 1.4);
    }
    if (A.id === 'cripta') {
      for (const L of LADOS) for (let i = 1; i <= 7; i++) {
        const s = (i - .5) * 4, px = L[1] ? X0 + s : L[0] < 0 ? X0 : X0 + LX, pz = L[1] ? (L[1] < 0 ? Z0 : Z0 + LZ) : Z0 + s;
        if (i === 4 && (L === LADOS[0] || L === LADOS[1])) continue; // portas
        const [a, b] = naParede(L, px, pz, 0, .2), [c, d] = naParede(L, px, pz, 0, .12);
        por('vitral', a, .5, b, L[2], 1.05, .95, 1); por('vid', c, 1.95, d, L[2], 1, 1.02, 1, A.vidro);
      }
      for (const [x, z] of [[39, 49], [53, 49], [39, 63], [53, 63], [46, 63.4]]) { por('pedestal', x, 0, z, 0, 1.05, .8, 2.1); por('caixa', x, .92, z, .06, 1.02, .12, 2.1); bloco(x - .55, x + .55, z - 1.08, z + 1.08, 0, 1.04); }
      est('estatua1', 59, 56, W, .95); est('estatua1', 46, 69, Math.PI, .95);
      for (const [x, z] of [[34, 44], [58, 44], [34, 68], [58, 68], [39, 56], [53, 56]]) bras(x, z);
    }
    if (A.id === 'sacadas') {
      for (const x of [38, 42.2]) { por('sacada', x, 0, 2.05); bloco(x - 2.4, x + 2.34, .55, 3.6, 0, 1.86); for (const z of [.65, 3.45]) bloco(x - 2.4, x + 2.34, z - .1, z + .1, 0, 3); }
      por('rampa', 34.24, 0, 2.05); // 2,0 -> 3,2 m
      for (let i = 0; i < 12; i++) { const x = 32.4 + i * .2875; bloco(x, x + .2875, .7, 3.4, 0, 3.2 - (i + .5) * .1); for (const z of [.85, 3.25]) bloco(x, x + .2875, z - .1, z + .1, 0, 4.3 - i * .1); }
      por('caixa', 31.22, 0, 2.1, 0, 2.4, 3.18, 3.9, 0x8d8792); bloco(30, 32.42, 0, 4.05, 0, 3.2);
      por('arcada', 31.25, 0, 4.1, 0, .7, 1, 1); por('friso', 31.25, 2.27, 4.1, 0, .75, 1.1, 1);
      por('balaustrada', 31.25, 4.05, 3.95, 0, 1.12, .85, .8); bloco(30, 32.42, 3.85, 4.1, 0, 4.2);
      for (let i = 0; i < 10; i++) { const x = 44.5 + i * .35, h = 1.86 * (1 - i / 10); por('caixa', x + .175, 0, 2.05, 0, .35, h, 2.7, 0x9f98a4); bloco(x, x + .35, .7, 3.4, 0, h); for (const z of [.75, 3.35]) bloco(x, x + .35, z - .1, z + .1, 0, h + 1); }
      for (const z of [.78, 3.32]) for (const i of [0, 1]) por('corrimao', 45.375 + 1.75 * i, 2.38 - .93 * i, z, 0, .93, .93, .8);
      est('estatua1', 31.1, 30.9, Math.PI * .75); est('estatua1', 60.9, 30.9, -Math.PI * .75); est('estatua2', 31, 16, O, 1.1);
      bras(35, 30.6); bras(57, 30.6); bras(60.9, 22); bras(60.9, 6); lus(46, 9.8, 16, 14.9, 1.5); lus(35, 9.4, 16, 14.9); lus(57, 9.4, 16, 14.9);
    }
    if (A.id === 'chefe') {
      for (let i = 0; i < 5; i++) { const x = 112 + i * .45, h = .18 * (i + 1); por('caixa', (x + 124) / 2, 0, 16, 0, 124 - x, h, 36 - (i ? .02 : 0), 0x9c8f8b); bloco(x, 124, -2, 34, 0, h); }
      for (const z of [-1, 1, 3, 5, 7, 9, 23, 25, 27, 29, 31, 33]) { por('balaustrada', 114.1, 1.78, z, O, 1, .88, .85); bloco(113.95, 114.25, z - 1, z + 1, 0, 1.95); }
      por('arco', 123.6, .9, 16, W, 1.75, 1.6, 1.6); por('vitral', 123.75, 1, 16, W, 3.4, 2.7, 1.6); por('vid', 123.7, 5.3, 16, W, 3.6, 3, 1, A.vidro);
      est('estatua2', 121.4, 16, W, 2.1, .9, 2);
      por('pedestal', 118, .9, 16, 0, 1.2, .8, 3); bloco(117.4, 118.6, 14.4, 17.6, 0, 1.85);
      for (const z of [.2, 31.8]) for (const x of [77, 87, 98, 110]) est(x === 87 || x === 110 ? 'estatua2' : 'estatua1', x, z, z < 16 ? 0 : Math.PI, 1.5, 0, 1.4);
      for (const z of [9, 23]) { bras(115.6, z, .9); bras(109.5, z); }
      for (const z of [6.5, 25.5]) for (const x of [76, 87, 98]) bras(x, z);
      for (const x of [84, 98, 110]) lus(x, 14.6, 16, 19.9, 2);
      // grade que sobe quando o jogador chega
      const g = new THREE.Group(), barra = new THREE.BoxGeometry(.07, 4, .07).translate(0, 2, 0), trav = new THREE.BoxGeometry(.05, .08, 4), ponta = new THREE.ConeGeometry(.06, .2, 4).rotateX(Math.PI).translate(0, -.05, 0);
      for (let i = 0; i < 13; i++) for (const q of [barra, ponta]) { const m = new THREE.Mesh(q, mFerro); m.position.z = -1.92 + i * .32; g.add(m); }
      for (const y of [.6, 1.6, 2.6, 3.6]) { const m = new THREE.Mesh(trav, mFerro); m.position.y = y; g.add(m); }
      g.position.set(71.5, .1, 16); cena.add(g);
      mundo.portao = { g, caixa: { x0: 71.35, x1: 71.65, z0: 14, z1: 18, y0: 0, y1: 4 }, abre: 0 }; mundo.caixas.push(mundo.portao.caixa);
    }
    for (const [x, z, r, y = 0] of SPAWNS[A.id] || []) por('runa', x, y + .035, z, 0, r, 1, r, 0xffffff);

    /* lotes instanciados */
    // peças pesadas vão em 4 quadrantes, para a placa pular os que estão fora da tela
    const partes = Object.entries(lotes).flatMap(([n, l]) => {
      if (!A.sala || !['parede', 'janela', 'pilastra', 'piso'].includes(n.replace('_leve', ''))) return [[n, l]];
      const q = [[], [], [], []]; for (const e of l) { const m = e[0].elements; q[(m[12] > X0 + LX / 2 ? 1 : 0) + (m[14] > Z0 + LZ / 2 ? 2 : 0)].push(e); } return q.filter(l => l.length).map(l => [n, l]);
    });
    for (const [n, l] of partes) {
      const [g, m] = EX[n] || [kit[n] || kit[n.replace('_leve', '')], mPedra], im = new THREE.InstancedMesh(g, m, l.length);
      l.forEach(([mat, t], i) => { im.setMatrixAt(i, mat); im.setColorAt(i, cor.setHex(t)); });
      im.castShadow = m === mPedra || n === 'braseiro' || n === 'lustre'; im.receiveShadow = m === mPedra; im.computeBoundingSphere(); im.name = n;
      if (n === 'vid' || n === 'rosaV') l.forEach(([, t], i) => im.setColorAt(i, cor.setHex(t).multiplyScalar(2.1)));
      if (n === 'runa') mundo.runas.push(im);
      grupo.add(im);
    }
    // chamas
    if (chamas.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(chamas.flatMap(c => [c.x, c.y, c.z]), 3));
      g.setAttribute('t', new THREE.Float32BufferAttribute(chamas.map(c => c.t), 1));
      const p = new THREE.Points(g, matChama(A.tocha)); p.frustumCulled = false; grupo.add(p);
    }
    cena.add(grupo);
    mundo.areas.push({ ...A, i: ai, grupo, x0: X0, x1: X0 + LX, z0: Z0, z1: Z0 + LZ, luzes: chamas.filter(c => c.luz).map(c => ({ ...c, cor: new THREE.Color(A.tocha) })) });
  });
  // vizinhança: só desenha a área atual e as que se enxergam daqui (até 2 portas)
  const viz = mundo.areas.map(() => new Set());
  for (const [k, i] of mundo.solo) { const [x, z] = k.split(',').map(Number); for (const L of LADOS) { const j = dono(x + L[0], z + L[1]); if (j !== undefined && j !== i) viz[i].add(j); } }
  mundo.areas.forEach((a, i) => { a.perto = new Set([i]); for (const j of viz[i]) { a.perto.add(j); for (const k of viz[j]) a.perto.add(k); } });
  // portas entre áreas: [área a, área b, caixa do vão]
  const vaos = new Map();
  for (const [k, i] of mundo.solo) { const [x, z] = k.split(',').map(Number); for (const L of [[1, 0], [0, 1]]) { const j = dono(x + L[0], z + L[1]); if (j === undefined || j === i) continue;
    const c = i < j ? i + ',' + j : j + ',' + i, v = vaos.get(c) || vaos.set(c, { a: i, b: j, caixa: new THREE.Box3() }).get(c), px = (x + L[0]) * C, pz = (z + L[1]) * C;
    v.caixa.expandByPoint(new THREE.Vector3(px - .3, 0, pz - .3)).expandByPoint(new THREE.Vector3(px + (L[0] ? .3 : C + .3), ANDAR + .3, pz + (L[1] ? .3 : C + .3))); } }
  mundo.portas = [...vaos.values()];
  // portas alinhadas: da entrada se vê o fundo da nave
  const id = n => mundo.areas.findIndex(a => a.id === n); mundo.areas[id('entrada')].perto.add(id('nave')); mundo.areas[id('nave')].perto.add(id('entrada'));
  return mundo;
}
