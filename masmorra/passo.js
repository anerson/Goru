// Andar e correr do personagem. Os clipes de heroi.glb trazem tronco e braços; quadril e pernas são refeitos aqui, neste
// esqueleto: pé apoiado em velocidade constante, quadril baixo no apoio da corrida (e alto no da caminhada), joelho, calcanhar e ponta.
// Serve às duas versões do three.js (masmorra e ilha), por isso THREE vem de fora.
const TAU = Math.PI * 2, G = Math.PI / 180, lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => x * x * (3 - 2 * x);
/* meio = metade do apoio (em pernas), apoio = parte do ciclo no chão, sobe = altura do pé no ar, chega/sai = inclinação do pé,
   baixa = quanto o quadril desce, bob = balanço (positivo: alto no apoio), giro/tomba = pelve em graus, junto = pés mais perto do centro */
const JEITO = {
  Andar: { meio: .46, apoio: .6, sobe: .11, chega: -16, sai: 36, ar: 40, baixa: .06, bob: .016, giro: 5, tomba: 2.5, lado: .02, junto: .85, braco: 1.35 },
  Correr: { meio: .54, apoio: .27, sobe: .46, chega: -4, sai: 40, ar: 62, baixa: .1, bob: -.038, giro: 8, tomba: 3, lado: .012, junto: .8, braco: 1.6 },
};

export function refazerPasso(T, corpo, clipes, osso) {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), eixo = (e, g) => Q().setFromAxisAngle(e, g * G);
  const ossos = Object.values(osso), antes = ossos.map(b => [b, b.quaternion.clone(), b.position.clone()]), pai = corpo.parent, onde = [corpo.position.clone(), corpo.quaternion.clone()];
  pai?.remove(corpo); corpo.position.set(0, 0, 0); corpo.quaternion.identity(); corpo.updateMatrixWorld(true);
  const pos = b => b.getWorldPosition(V()), giro = b => b.getWorldQuaternion(Q()), por = (b, q) => { b.quaternion.copy(giro(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); };
  const base = (d, h) => { const y = d.clone().normalize(), x = h.clone().addScaledVector(y, -h.dot(y)).normalize(); return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, V().crossVectors(x, y))); };
  const hip = pos(osso.Hips), hipQ = giro(osso.Hips), pernas = ['Left', 'Right'].map(l => { const [U, S, F, D] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map(n => osso[l + n]), a = pos(U), b = pos(S), c = pos(F), d = pos(D);
    return { l, U, S, F, D, a, l1: a.distanceTo(b), l2: b.distanceTo(c), h: c.y - d.y, d: d.z - c.z, sola: d.y, pe: giro(F), ponta: D.quaternion.clone(), Bu: base(b.clone().sub(a), X).invert().multiply(giro(U)), Bs: base(c.clone().sub(b), X).invert().multiply(giro(S)) }; });
  const L = pernas[0].l1 + pernas[0].l2, metros = {}, faltou = {}, N = 32, mix = new T.AnimationMixer(corpo), novos = clipes.map(c => {
    const J = JEITO[c.name]; if (!J) return c; const meio = J.meio * L; metros[c.name] = 2 * meio / J.apoio; faltou[c.name] = 0;
    const ac = mix.clipAction(c).play(), t = [], reg = new Map(ossos.map(b => [b, []])), hp = [], cru = [];
    for (let i = 0; i < N; i++) { mix.setTime(c.duration * i / N); cru.push(new Map(ossos.map(b => [b, b.quaternion.clone()]))); } ac.stop();
    for (const n of ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']) { const b = osso[n]; if (!b) continue; const m = cru[0].get(b).clone(); for (let i = 1; i < N; i++) m.slerp(cru[i].get(b), 1 / (i + 1)); const inv = m.clone().invert(); // balanço maior em torno da pose média
      for (const q of cru) { const d = inv.clone().multiply(q.get(b)); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const a = 2 * Math.acos(lim(d.w, -1, 1)), s = Math.sqrt(1 - d.w * d.w); if (s > 1e-4) q.get(b).copy(m).multiply(Q().setFromAxisAngle(V(d.x / s, d.y / s, d.z / s), a * J.braco)); } }
    for (let i = 0; i < N; i++) {
      const f = i / N, c1 = Math.cos(TAU * f), c2 = Math.cos(TAU * (f - .25)); osso.Hips.quaternion.copy(antes.find(a => a[0] === osso.Hips)[1]);
      for (const [b, q] of cru[i]) if (b !== osso.Hips) b.quaternion.copy(q); osso.Hips.quaternion.copy(cru[i].get(osso.Hips)); corpo.updateMatrixWorld(true); const tronco = giro(osso.Spine);
      // esquerdo no meio do apoio em f = 0,5; direito em f = 0
      const alvos = pernas.map((p, k) => { const u = (f - (k ? 0 : .5) + J.apoio / 2 + 2) % 1, A = J.apoio; let x, y = 0, g;
        if (u < A) { const q = u / A; x = meio * (1 - 2 * q); g = q < .2 ? J.chega * (1 - q / .2) : q > .62 ? J.sai * sm((q - .62) / .38) : 0; }
        else { const r = (u - A) / (1 - A), m = -2 / A * (1 - A), r2 = r * r, r3 = r2 * r; x = meio * ((-2 * r3 + 3 * r2) * 2 - 1 + (r3 - 2 * r2 + r + r3 - r2) * m); y = J.sobe * L * Math.sin(Math.PI * r ** .8) ** 1.4; g = r < .3 ? J.sai + (J.ar - J.sai) * sm(r / .3) : J.ar + (J.chega - J.ar) * sm((r - .3) / .7); }
        const a = g * G, s = Math.sin(a), co = Math.cos(a), sobe = g > 0 ? p.h * co + p.d * s : p.h * co - .06 * s, z = g > 0 ? p.h * s - p.d * co : -p.d * co; // gira na ponta do pé, ou no calcanhar
        return { p, g, em: V(p.a.x * J.junto, p.sola + y + sobe, x + p.d + z) }; });
      let hy = hip.y - J.baixa * L + J.bob * L * Math.cos(2 * TAU * f); const hx = -J.lado * c1;
      osso.Hips.position.copy(osso.Hips.parent.worldToLocal(V(hip.x + hx, hy, hip.z))); por(osso.Hips, eixo(Y, -J.giro * c2).multiply(eixo(Z, -J.tomba * c1)).multiply(hipQ));
      for (const { p, em } of alvos) { const d = pos(p.U).distanceTo(em); faltou[c.name] = Math.max(faltou[c.name], d - L); }
      por(osso.Spine, eixo(Y, J.giro * .8 * c2).multiply(tronco));
      for (const { p, em, g } of alvos) { const H = pos(p.U), d = em.clone().sub(H), D = lim(d.length(), .1, L * .998); d.normalize(); const q = (p.l1 ** 2 + D * D - p.l2 ** 2) / (2 * D), s = Math.sqrt(Math.max(0, p.l1 ** 2 - q * q)), polo = V(Math.sign(p.a.x) * .12, 0, 1); polo.addScaledVector(d, -polo.dot(d)).normalize();
        const K = H.clone().addScaledVector(d, q).addScaledVector(polo, s), fim = H.clone().addScaledVector(d, D), eixoJ = V().crossVectors(d, polo).normalize(); if (eixoJ.x < 0) eixoJ.negate();
        por(p.U, base(K.clone().sub(H), eixoJ).multiply(p.Bu)); por(p.S, base(fim.sub(K), eixoJ).multiply(p.Bs)); por(p.F, eixo(X, g).multiply(p.pe)); p.D.quaternion.copy(p.ponta); }
      for (const [b, l] of reg) l.push(b.quaternion.clone()); hp.push(osso.Hips.position.clone()); t.push(c.duration * f);
    }
    t.push(c.duration); hp.push(hp[0]); const trilhas = [];
    for (const [b, l] of reg) { l.push(l[0].clone()); for (let i = 1; i < l.length; i++) if (l[i].dot(l[i - 1]) < 0) l[i].set(-l[i].x, -l[i].y, -l[i].z, -l[i].w); trilhas.push(new T.QuaternionKeyframeTrack(b.uuid + '.quaternion', t, l.flatMap(q => [q.x, q.y, q.z, q.w]))); }
    trilhas.push(new T.VectorKeyframeTrack(osso.Hips.uuid + '.position', t, hp.flatMap(p => [p.x, p.y, p.z]))); return new T.AnimationClip(c.name, c.duration, trilhas);
  });
  mix.stopAllAction(); mix.uncacheRoot(corpo); for (const [b, q, p] of antes) { b.quaternion.copy(q); b.position.copy(p); } corpo.position.copy(onde[0]); corpo.quaternion.copy(onde[1]); pai?.add(corpo); corpo.updateMatrixWorld(true);
  return { clipes: novos, metros, faltou };
}

// andar e correr dividem a mesma fase, que avança pela distância percorrida: a perna nunca gira mais que o chão
export function criarPassada(acao, metros) {
  let f = 0; acao.Andar.timeScale = acao.Correr.timeScale = 0;
  return { mistura: 0, passo: 1, quadro(vel, dt) { const r = this.mistura = sm(lim((vel - 1.3) / 4.6)), k = sm(lim(vel / 1.1)), m = metros.Andar + (metros.Correr - metros.Andar) * r; this.passo = m / 2; f = (f + vel * dt / (m * Math.max(.45, k))) % 1; this.fase = f;
    for (const n of ['Andar', 'Correr']) acao[n].time = f * acao[n].getClip().duration; return { Parado: 1 - k, Andar: k * (1 - r), Correr: k * r }; } };
}
