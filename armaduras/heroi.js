// Personagem original com esqueleto de nomes Mixamo e cinco animações. Troque pelo seu quando tiver um.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ESQUELETO, partesDoCorpo } from './armaduras.js';

const { sin, cos, PI, max, min } = Math, TAU = 2 * PI;
const FILHO = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head' };
for (const l of ['Left', 'Right']) Object.assign(FILHO, { [l + 'Shoulder']: l + 'Arm', [l + 'Arm']: l + 'ForeArm', [l + 'ForeArm']: l + 'Hand', [l + 'UpLeg']: l + 'Leg', [l + 'Leg']: l + 'Foot', [l + 'Foot']: l + 'ToeBase' });

export function criarHeroi() {
  const nomes = Object.keys(ESQUELETO), ossos = {}, raiz = new THREE.Group(); raiz.name = 'Heroi';
  for (const n of nomes) {
    const [p, pai] = ESQUELETO[n], b = ossos[n] = new THREE.Bone(); b.name = 'mixamorig' + n; b.position.copy(p);
    if (pai) { b.position.sub(ESQUELETO[pai][0]); ossos[pai].add(b); }
  }
  const seg = n => { const a = ESQUELETO[n][0]; return new THREE.Line3(a, FILHO[n] ? ESQUELETO[FILHO[n]][0] : a.clone().add(new THREE.Vector3(0, .1, 0))); };
  const geos = partesDoCorpo().map(([g, lista]) => {
    const P = g.attributes.position, si = [], sw = [], q = new THREE.Vector3(), c = new THREE.Vector3(), S = lista.map(seg);
    for (let k = 0; k < P.count; k++) {
      q.fromBufferAttribute(P, k);
      const w = S.map((l, i) => { l.closestPointToPoint(q, true, c); return [nomes.indexOf(lista[i]), 1 / (c.distanceTo(q) ** 6 + 1e-10)]; }).sort((a, b) => b[1] - a[1]).slice(0, 4);
      while (w.length < 4) w.push([0, 0]);
      const t = w.reduce((a, x) => a + x[1], 0); for (const [i, v] of w) { si.push(i); sw.push(v / t); }
    }
    const o = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) o.setAttribute(a, g.attributes[a]);
    o.setIndex([...g.index.array]); o.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); o.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return o;
  });
  const corpo = new THREE.SkinnedMesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ name: 'Corpo', color: '#25242b', roughness: .75, metalness: .15 }));
  corpo.name = 'Corpo'; corpo.castShadow = true; corpo.frustumCulled = false; raiz.add(corpo, ossos.Hips); raiz.updateMatrixWorld(true);
  corpo.bind(new THREE.Skeleton(nomes.map(n => ossos[n])));
  raiz.animations = Object.entries(ACOES).map(([n, a]) => gravar(n, a, ossos, raiz));
  return raiz;
}

/* ---------- animações ---------- */
// Cada pose é { osso: [x, y, z] } em radianos. Perna ou braço para a frente = x negativo; joelho dobra com x positivo.
const REPOUSO = { LeftArm: [.05, 0, -.3], RightArm: [.05, 0, .3], LeftForeArm: [-.3, 0, 0], RightForeArm: [-.3, 0, 0], LeftUpLeg: [-.06, .12, .07], RightUpLeg: [.05, -.12, -.07], LeftLeg: [.1, 0, 0], RightLeg: [.06, 0, 0] };
function passada(f, o) {
  const p = { Spine: [o.inclina, 0, 0], Spine1: [0, -.1 * sin(f) * o.giro, 0], Spine2: [0, -.14 * sin(f) * o.giro, 0], Hips: [0, .1 * sin(f) * o.giro, 0], Head: [-o.inclina * .8, .12 * sin(f) * o.giro, 0] };
  for (const [l, s, g] of [['Left', 1, f], ['Right', -1, f + PI]]) {
    const coxa = -o.passo * sin(g) - o.passo * .12, joelho = o.dobra0 + o.dobra * max(0, cos(g)) ** 1.4;
    p[l + 'UpLeg'] = [coxa, 0, .03 * s]; p[l + 'Leg'] = [joelho, 0, 0]; p[l + 'Foot'] = [-(coxa + joelho) * (.75 - .55 * max(0, cos(g))) - .12 * max(0, sin(g)), 0, 0];
    p[l + 'Arm'] = [o.braco * sin(g) + .05, 0, -.26 * s]; p[l + 'ForeArm'] = [-o.cotovelo - .25 * max(0, -sin(g)), 0, 0];
  }
  return p;
}
const suaviza = t => t * t * (3 - 2 * t);
function quadros(t, lista) { // mistura entre poses-chave
  let i = 0; while (i < lista.length - 2 && t > lista[i + 1][0]) i++;
  const [ta, a] = lista[i], [tb, b] = lista[i + 1], k = suaviza(min(1, max(0, (t - ta) / (tb - ta)))), r = {};
  for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) r[n] = [0, 1, 2].map(j => (a[n]?.[j] || 0) * (1 - k) + (b[n]?.[j] || 0) * k);
  return r;
}
const AGACHA = { ...REPOUSO, Spine: [.35, 0, 0], Head: [-.3, 0, 0], LeftUpLeg: [-.95, .12, .07], RightUpLeg: [-.95, -.12, -.07], LeftLeg: [1.5, 0, 0], RightLeg: [1.5, 0, 0], LeftFoot: [-.55, 0, 0], RightFoot: [-.55, 0, 0], LeftArm: [.7, 0, -.15], RightArm: [.7, 0, .15] };
const NOAR = { ...REPOUSO, Spine: [.1, 0, 0], LeftUpLeg: [-.9, 0, .06], LeftLeg: [1.2, 0, 0], RightUpLeg: [.1, 0, -.06], RightLeg: [.6, 0, 0], LeftFoot: [.3, 0, 0], RightFoot: [.5, 0, 0], LeftArm: [-.9, 0, .3], RightArm: [-.5, 0, -.35], LeftForeArm: [-.5, 0, 0], RightForeArm: [-.6, 0, 0] };
const BASE = { LeftUpLeg: [-.55, .1, .08], LeftLeg: [.65, 0, 0], LeftFoot: [-.1, 0, 0], RightUpLeg: [.35, -.25, -.12], RightLeg: [.3, 0, 0], RightFoot: [-.55, 0, 0], LeftArm: [-.3, 0, -.1], LeftForeArm: [-1.1, 0, 0] };
const ACOES = {
  Parado: { dur: 4, pose: t => { const r = sin(t * TAU); return { ...REPOUSO, Spine1: [.012 * r, 0, 0], Spine2: [-.02 * r, .03 * sin(t * TAU + 1), 0], Head: [.015 * r, .06 * sin(t * TAU), 0], LeftArm: [.05 + .02 * r, 0, -.3 + .015 * r], RightArm: [.05 + .02 * r, 0, .3 - .015 * r], LeftFoot: [-.04, 0, 0], RightFoot: [-.11, 0, 0] }; } },
  Andar: { dur: 1.05, pose: t => passada(t * TAU, { passo: .42, dobra: .75, dobra0: .1, inclina: .05, braco: .38, cotovelo: .3, giro: 1 }) },
  Correr: { dur: .68, pose: t => passada(t * TAU, { passo: .78, dobra: 1.35, dobra0: .28, inclina: .24, braco: .75, cotovelo: 1.35, giro: 1.5 }), alto: t => .055 * Math.abs(cos(t * TAU)) },
  Atacar: { dur: 1.3, pose: t => quadros(t, [[0, REPOUSO],
    [.3, { ...BASE, Spine: [-.12, -.25, 0], Spine2: [-.12, -.45, 0], Head: [.1, .55, 0], RightArm: [-2.5, 0, .1], RightForeArm: [-1.3, 0, 0] }],
    [.36, { ...BASE, Spine: [-.14, -.28, 0], Spine2: [-.12, -.5, 0], Head: [.1, .6, 0], RightArm: [-2.6, 0, .1], RightForeArm: [-1.4, 0, 0] }],
    [.5, { ...BASE, Spine: [.32, .3, 0], Spine2: [.2, .45, 0], Head: [-.3, -.4, 0], RightArm: [-.55, 0, -.1], RightForeArm: [-.15, 0, 0], LeftArm: [.6, 0, -.05] }],
    [.62, { ...BASE, Spine: [.36, .34, 0], Spine2: [.2, .5, 0], Head: [-.3, -.45, 0], RightArm: [-.35, 0, -.15], RightForeArm: [-.15, 0, 0], LeftArm: [.65, 0, -.05] }], [1, REPOUSO]]) },
  Pular: { dur: 1.4, pose: t => quadros(t, [[0, REPOUSO], [.2, AGACHA], [.34, NOAR], [.6, NOAR], [.74, AGACHA], [1, REPOUSO]]), alto: t => { const k = (t - .26) / .42; return k > 0 && k < 1 ? 4 * k * (1 - k) * .55 : 0; } },
};
export const NOMES_ACOES = Object.keys(ACOES);

const SOLA = [[0, -.1, -.07], [0, -.1, .1], [.01, -.1, .18]].map(p => new THREE.Vector3(...p));
function gravar(nome, a, ossos, raiz) { // amostra a pose e assenta o pé mais baixo no chão
  const N = Math.ceil(a.dur * 30), tempos = [], q = {}, pos = [], usa = Object.keys(ossos).filter(n => n !== 'Hips'), v = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = a.pose(t); tempos.push(t * a.dur);
    for (const n in ossos) ossos[n].rotation.set(...(p[n] || [0, 0, 0]));
    ossos.Hips.position.copy(ESQUELETO.Hips[0]); raiz.updateMatrixWorld(true);
    let y = 1e9; for (const l of ['Left', 'Right']) for (const s of SOLA) y = min(y, ossos[l + 'Foot'].localToWorld(v.copy(s)).y);
    pos.push(0, ossos.Hips.position.y - y + (a.alto?.(t) || 0), 0);
    for (const n of [...usa, 'Hips']) (q[n] ||= []).push(...ossos[n].quaternion.toArray());
  }
  for (const n in ossos) ossos[n].quaternion.identity(); ossos.Hips.position.copy(ESQUELETO.Hips[0]); raiz.updateMatrixWorld(true);
  return new THREE.AnimationClip(nome, a.dur, [new THREE.VectorKeyframeTrack('mixamorigHips.position', tempos, pos), ...Object.entries(q).map(([n, l]) => new THREE.QuaternionKeyframeTrack(`mixamorig${n}.quaternion`, tempos, l))]);
}
