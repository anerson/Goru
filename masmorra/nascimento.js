// Portal da Ilha da Paz para a masmorra. Roda dentro da página da ilha (three.js 0.147, script comum),
// chamado pelo gancho que tools/preparar_ilha.py coloca nela.
self.nascimento = ({ THREE, S, U, eu, chao, muros, modo, ligaSom, cv, LUG }) => {
  const PX = -73.5, PZ = 187.8, [NX, NZ] = LUG.praia, giro = Math.atan2(NX - PX, NZ - PZ), y = chao(PX, -PZ); // frente virada para onde o jogador nasce
  const g = new THREE.Group(); g.position.set(PX, y - .15, PZ); g.rotation.y = giro; g.name = 'portal'; S.add(g);
  const pedra = new THREE.MeshLambertMaterial({ color: '#6f6a66' });
  const ogiva = (l, h, b) => { const f = new THREE.Path(); f.moveTo(-l, 0); f.lineTo(-l, b); f.quadraticCurveTo(-l, h - .5, 0, h); f.quadraticCurveTo(l, h - .5, l, b); f.lineTo(l, 0); f.closePath(); return f; };
  const arco = new THREE.Shape(ogiva(2.3, 5.6, 3).getPoints(24)); arco.holes.push(new THREE.Path(ogiva(1.6, 4.7, 2.8).getPoints(24)));
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(arco, { depth: 1, bevelSize: .08, bevelThickness: .08, bevelSegments: 1 }).translate(0, 0, -.5), pedra); m.castShadow = m.receiveShadow = true; g.add(m);
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, .3, 2.4), pedra); base.position.y = 0; base.receiveShadow = true; g.add(base);
  const veu = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(ogiva(1.6, 4.7, 2.8).getPoints(24))), new THREE.ShaderMaterial({
    side: 2, transparent: true, depthWrite: false, uniforms: { t: U.t }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float t;varying vec2 p;void main(){vec2 q=p-vec2(0.,2.2);float r=length(q),a=atan(q.y,q.x);float o=.5+.5*sin(a*3.+r*5.-t*3.);float k=.5+.5*sin(a*5.-r*8.+t*2.);vec3 c=mix(vec3(.12,.01,.02),vec3(1.,.28,.1),o*k+.25*exp(-r*r));gl_FragColor=vec4(c,.94);}' }));
  g.add(veu); const luz = new THREE.PointLight('#ff5a2c', 1.6, 16, 1.6); luz.position.set(0, 2.4, 1.2); g.add(luz);
  const c = Math.cos(giro), s = Math.sin(giro), ponto = (x, z) => [PX + x * c + z * s, PZ - x * s + z * c];
  for (const l of [-1, 1]) muros.push([[l * 1.6, -.5], [l * 2.3, -.5], [l * 2.3, .5], [l * 1.6, .5]].map(p => ponto(...p)));
  LUG.praia = [NX, NZ, PX, PZ];
  const st = document.createElement('style'); st.textContent = '#sair{display:none!important}'; document.head.append(st);
  const o = document.createElement('p'); o.id = 'objetivo'; o.textContent = 'O portal vermelho à sua frente leva à masmorra.'; document.getElementById('hud').append(o);
  modo(true); cv.addEventListener('pointerdown', () => ligaSom());
  let foi = false;
  (function ver() { const dx = eu.x - PX, dz = eu.z - PZ, x = dx * c - dz * s, z = dx * s + dz * c;
    if (!foi && Math.abs(x) < 1.6 && Math.abs(z) < .7) { foi = true; document.exitPointerLock?.(); parent.postMessage({ goru: 'portal' }, '*'); }
    requestAnimationFrame(ver); })();
  parent.postMessage({ goru: 'ilha-pronta' }, '*'); self.__ilha = { eu, PX, PZ, giro, g, chao };
};
