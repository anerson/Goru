// Portal da Ilha da Paz para a masmorra: arco de pedra com o interior do cristal girando no vão.
// Roda dentro da página da ilha (three.js 0.147, script comum), chamado pelo gancho de tools/preparar_ilha.py.
// Efeito original em três passadas (portal.js da entrada); aqui é uma só: máscara, limpeza de profundidade e cristal, em ordem.
self.nascimento = ({ THREE, S, U, R, eu, cam, chao, muros, modo, ligaSom, cv, LUG }) => {
  const COR = 0x19d3c5, VELOCIDADE = .55, ESCALA = 2.2, FUNDO = 5, BOCA_Z = .95, FUNDO_Z = -3.63; // iguais aos do portal.js original
  const TAM = 1.6, DEGRAU = .68, MEIO = .82 * TAM, FORA = 1.55 * TAM, GROSSO = .47 * TAM; // degrau de .72 da base fica enterrado
  const PX = -73.5, PZ = 187.8, [NX, NZ] = LUG.praia, giro = Math.atan2(NX - PX, NZ - PZ), c = Math.cos(giro), s = Math.sin(giro);
  const g = new THREE.Group(); g.position.set(PX, chao(PX, -PZ) - DEGRAU * TAM, PZ); g.rotation.y = giro; g.scale.setScalar(TAM); g.name = 'portal'; S.add(g); g.updateMatrixWorld(true);
  const ponto = (x, z) => [PX + x * c + z * s, PZ - x * s + z * c], local = (x, z) => [(x - PX) * c - (z - PZ) * s, (x - PX) * s + (z - PZ) * c];
  for (const l of [-1, 1]) muros.push([[l * MEIO, -GROSSO], [l * FORA, -GROSSO], [l * FORA, GROSSO], [l * MEIO, GROSSO]].map(p => ponto(...p)));
  LUG.praia = [NX, NZ, PX, PZ];
  const st = document.createElement('style'); st.textContent = '#sair{display:none!important}'; document.head.append(st);
  const o = document.createElement('p'); o.id = 'objetivo'; o.textContent = 'O portal à sua frente leva à masmorra.'; document.getElementById('hud').append(o);
  const luzes = [1, -1].map(z => { const l = new THREE.PointLight(COR, 1.5, 14, 1.6); l.position.set(0, 1.9, .9 * z); g.add(l); return l; });
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches; let anima = null;

  // contorno do vão, medido no próprio modelo; a borda entra um pouco na pedra
  function formaDoVao(moldura) {
    const raio = new THREE.Raycaster(), inv = g.matrixWorld.clone().invert(), v = new THREE.Vector3(), mats = [];
    moldura.traverse(q => { if (q.isMesh) { mats.push([q.material, q.material.side]); q.material.side = THREE.DoubleSide; } });
    const mede = (y, dx, dy) => { raio.set(new THREE.Vector3(0, y, 0).applyMatrix4(g.matrixWorld), new THREE.Vector3(dx, dy, 0).transformDirection(g.matrixWorld)); const h = raio.intersectObject(moldura, true)[0]; if (!h) return 0; v.copy(h.point).applyMatrix4(inv); return Math.hypot(v.x, v.y - y); };
    const topo = 2 + mede(2, 0, 1), base = 2 - mede(2, 0, -1), N = 48, F = .03, lados = [];
    for (let i = 0; i <= N; i++) { const y = base + .01 + (topo - base - .02) * i / N; lados.push([y, mede(y, -1, 0), mede(y, 1, 0)]); }
    for (const [m, l] of mats) m.side = l;
    lados[0][0] -= F; lados[N][0] += F;
    const pts = lados.map(([y, , d]) => new THREE.Vector2(d + F, y)).concat(lados.reverse().map(([y, e]) => new THREE.Vector2(-e - F, y)));
    return { forma: new THREE.Shape(pts), base, topo, meio: lados[24][1] };
  }
  const noVao = (m, extra) => Object.assign(m, { stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 1 }, extra);
  const LUZ = 'vec3 fim(vec3 c){ c *= .6; c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.); return c; }'; // tom do original, que a ilha não aplica

  function montar(moldura, cristal) {
    g.add(moldura); moldura.updateMatrixWorld(true);
    moldura.traverse(q => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; q.material.emissiveIntensity = 3; for (const k of ['map', 'normalMap', 'roughnessMap']) if (q.material[k]) q.material[k].anisotropy = 4; } });
    const vao = formaDoVao(moldura), geo = new THREE.ShapeGeometry(vao.forma);
    // 1: marca no estêncil o pedaço do vão que se enxerga
    const mascara = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x04302e, side: THREE.DoubleSide, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp, fog: false })); mascara.renderOrder = 10;
    // 2: dentro da marca, empurra a profundidade para o fundo, para o terreno atrás não cobrir o túnel
    const limpa = new THREE.Mesh(geo, noVao(new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, depthFunc: THREE.AlwaysDepth,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }' }))); limpa.renderOrder = 11;
    // 3: interior do cristal
    const tunel = new THREE.Group(), roda = new THREE.Group(), ez = FUNDO / (BOCA_Z - FUNDO_Z); tunel.position.y = 2.05; tunel.add(roda); g.add(mascara, limpa, tunel);
    cristal.material = noVao(new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { uMapa: { value: cristal.material.map }, uCor: { value: new THREE.Color(COR) }, uTempo: { value: 0 }, uBoca: { value: BOCA_Z }, uFundo: { value: FUNDO_Z } },
      vertexShader: 'varying vec2 vUv; varying vec3 vVista; varying float vFundo; uniform float uBoca, uFundo; void main(){ vUv = uv; vFundo = clamp((uBoca - position.z) / (uBoca - uFundo), 0., 1.); vec4 p = modelViewMatrix * vec4(position, 1.); vVista = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vVista; varying float vFundo; uniform sampler2D uMapa; uniform vec3 uCor; uniform float uTempo; ${LUZ}
        void main(){ vec3 n = normalize(cross(dFdx(vVista), dFdy(vVista))), v = normalize(-vVista); if (dot(n, v) < 0.) n = -n;
          float concha = texture2D(uMapa, vUv).r, borda = pow(1. - dot(n, v), 3.), luz = max(dot(n, normalize(vec3(-.45, .7, .55))), 0.);
          float brilho = pow(max(dot(reflect(-v, n), normalize(vec3(.35, .6, .7))), 0.), 24.), onda = pow(.5 + .5 * sin(vFundo * 26. - uTempo * 2.4), 6.);
          vec3 c = uCor * (.015 + .42 * luz * luz + .3 * concha * luz) + uCor * borda * .3 * (1. - vFundo) + mix(uCor, vec3(1.), .6) * brilho * .8 + uCor * onda * .16;
          c = mix(c, mix(uCor, vec3(1.), .7) * 1.3, pow(vFundo, 9.)); gl_FragColor = vec4(fim(c), 1.);
          #include <encodings_fragment>
        }` }));
    cristal.scale.set(ESCALA, ESCALA, ez); cristal.position.set(0, 0, -BOCA_Z * ez); cristal.rotation.set(0, 0, 0); cristal.frustumCulled = false; cristal.renderOrder = 12; roda.add(cristal);
    const q = document.createElement('canvas'); q.width = q.height = 128; { const x = q.getContext('2d'), d = x.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(.25, 'rgba(255,255,255,.35)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, 128, 128); }
    const halo = new THREE.CanvasTexture(q), aditivo = { map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false };
    const nucleo = new THREE.Sprite(noVao(new THREE.SpriteMaterial({ ...aditivo, color: COR, depthTest: false }))); nucleo.position.z = -FUNDO * .8; nucleo.scale.setScalar(1.1); nucleo.renderOrder = 13; tunel.add(nucleo);
    const N = 140, sem = Array.from({ length: N }, () => [Math.random(), Math.random() * 6.283, .35 + Math.random() * .6]), pos = new Float32Array(N * 3), gf = new THREE.BufferGeometry(); gf.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const fa = new THREE.Points(gf, noVao(new THREE.PointsMaterial({ ...aditivo, color: 0xc9fff8, size: .14 }))); fa.frustumCulled = false; fa.renderOrder = 13; tunel.add(fa);
    anima = t => {
      roda.rotation.z = -t * VELOCIDADE; cristal.material.uniforms.uTempo.value = t; tunel.rotation.y = local(cam.position.x, cam.position.z)[1] < 0 ? Math.PI : 0; // visto por trás, o túnel vira
      const pulso = 1 + .12 * Math.sin(t * 2.4) + .05 * Math.sin(t * 7.1); for (const l of luzes) l.intensity = 1.5 * pulso; nucleo.material.opacity = .45 * pulso;
      sem.forEach(([f, a, r], i) => { const k = (f + t * .11) % 1, raio = r * (1 - k) * 1.5, ang = a - t * VELOCIDADE - k * 5; pos.set([Math.cos(ang) * raio, Math.sin(ang) * raio, -k * FUNDO * .9], i * 3); }); gf.attributes.position.needsUpdate = true;
    };
    anima(0); Object.assign(self.__ilha, { vao, roda, partes: { moldura, mascara, limpa, tunel }, pronto: true });
  }
  self.__ilha = { eu, PX, PZ, giro, g, chao, cam, S };
  const carregador = new THREE.GLTFLoader(); carregador.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'textura-simples' }; }); // sem fetch de blob
  Promise.all(['portal', 'cristal'].map(n => carregador.loadAsync('../portal/' + n + '.glb'))).then(([a, b]) => { let m; b.scene.traverse(q => { if (q.isMesh) m = q; }); montar(a.scene, m); })
    .catch(e => { console.error(e); o.textContent = 'O portal não carregou. Use "Pular para a masmorra", no alto da tela.'; });

  modo(true);
  import('./montaria.js').then(m => m.criarCavaleiro({ THREE, S, eu, cam, chao, muros, R })).then(c => { self.__ilha.cavaleiro = c; o.textContent = 'O portal à sua frente leva à masmorra. Dá para explorar a ilha montado.'; }).catch(e => { eu.fora = eu.vel = undefined; console.warn('Personagem não carregou na ilha:', e?.message || e); }); // sem ele, segue em primeira pessoa
  cv.addEventListener('pointerdown', () => ligaSom());
  let foi = false, antes = 0, t = 0, px = 99, pz = 99;
  (function ver(agora) { const dt = Math.min(.1, (agora - antes) / 1000 || 0); antes = agora || 0; if (!calmo) t += dt; anima?.(t);
    const [x, z] = local(eu.x, eu.z); const cruzou = pz * z < 0 && Math.hypot(x - px, z - pz) < 12 && Math.abs(px + (x - px) * pz / (pz - z)) < MEIO; px = x; pz = z; // com poucos quadros, um passo pula a faixa do portal
    if (!foi && (cruzou || (Math.abs(x) < MEIO && Math.abs(z) < .6))) { foi = true; document.exitPointerLock?.(); parent.postMessage({ goru: 'portal' }, '*'); }
    requestAnimationFrame(ver); })();
  parent.postMessage({ goru: 'ilha-pronta' }, '*');
};
