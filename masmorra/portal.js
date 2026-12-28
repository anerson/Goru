import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ===== Ajustes rápidos =====
const COR = 0x19d3c5;      // cor do cristal e da luz que ele joga na pedra
const VELOCIDADE = 0.55;   // giro em radianos por segundo
const ESCALA = 2.2;        // largura da espiral (menor que 2.2 pode mostrar a borda)
const PROFUNDIDADE = 5;    // comprimento do túnel, em metros

const BOCA_Z = 0.95;       // altura da boca do cone no modelo original
const FUNDO_Z = -3.63;     // ápice do cone no modelo original
const CENTRO = new THREE.Vector3(0, 2.05, 0);

const canvas = document.getElementById('cena');
const msg = document.getElementById('msg');
const botao = document.getElementById('pausa');

// Vão do arco: meia-largura medida no próprio modelo, altura por altura.
// A borda entra um pouco na pedra, que cobre a sobra.
function formaDoVao(moldura) {
  const raio = new THREE.Raycaster(), lados = [];
  const mats = [];
  moldura.traverse(o => { if (o.isMesh) { mats.push([o.material, o.material.side]); o.material.side = THREE.DoubleSide; } });
  const mede = (origem, dir) => {
    raio.set(origem, dir);
    return raio.intersectObject(moldura, true)[0]?.distance ?? 0;
  };
  const meio = new THREE.Vector3(0, 2, 0);
  const topo = 2 + mede(meio, new THREE.Vector3(0, 1, 0));
  const base = 2 - mede(meio, new THREE.Vector3(0, -1, 0));
  const N = 48;
  for (let i = 0; i <= N; i++) {
    const y = base + 0.01 + (topo - base - 0.02) * i / N, o = new THREE.Vector3(0, y, 0);
    lados.push([y, mede(o, new THREE.Vector3(-1, 0, 0)), mede(o, new THREE.Vector3(1, 0, 0))]);
  }
  for (const [m, s] of mats) m.side = s;
  const F = 0.03, pts = [];
  lados[0][0] -= F; lados[N][0] += F;
  for (const [y, , d] of lados) pts.push(new THREE.Vector2(d + F, y));
  for (const [y, e] of lados.reverse()) pts.push(new THREE.Vector2(-e - F, y));
  return { forma: new THREE.Shape(pts), base, topo };
}

function noVao(material) {
  material.stencilWrite = true;
  material.stencilFunc = THREE.EqualStencilFunc;
  material.stencilRef = 1;
  return material;
}

// Só as faces de trás são desenhadas: a casca e a tampa somem e fica a forma interna.
function materialCristal(mapa) {
  return noVao(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uMapa: { value: mapa }, uCor: { value: new THREE.Color(COR) }, uTempo: { value: 0 },
      uBoca: { value: BOCA_Z }, uFundo: { value: FUNDO_Z },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vVista; varying float vFundo;
      uniform float uBoca, uFundo;
      void main() {
        vUv = uv;
        vFundo = clamp((uBoca - position.z) / (uBoca - uFundo), 0., 1.);
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vVista = p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vVista; varying float vFundo;
      uniform sampler2D uMapa; uniform vec3 uCor; uniform float uTempo;
      void main() {
        // normal por face: mantém as facetas de cristal
        vec3 n = normalize(cross(dFdx(vVista), dFdy(vVista)));
        vec3 v = normalize(-vVista);
        if (dot(n, v) < 0.) n = -n;
        float concha = texture2D(uMapa, vUv).r;
        float borda = pow(1. - dot(n, v), 3.);
        float luz = max(dot(n, normalize(vec3(-.45, .7, .55))), 0.);
        float brilho = pow(max(dot(reflect(-v, n), normalize(vec3(.35, .6, .7))), 0.), 24.);
        float onda = pow(.5 + .5 * sin(vFundo * 26. - uTempo * 2.4), 6.); // pulso descendo ao fundo
        vec3 c = uCor * (.015 + .42 * luz * luz + .3 * concha * luz);
        c += uCor * borda * .3 * (1. - vFundo);
        c += mix(uCor, vec3(1.), .6) * brilho * .8;
        c += uCor * onda * .16;
        c = mix(c, mix(uCor, vec3(1.), .7) * 1.3, pow(vFundo, 9.));   // núcleo claro
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

function texturaBrilho() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

async function iniciar() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.autoClear = false;
  renderer.setClearColor(0x07090b);

  const loader = new GLTFLoader();
  // texturas via <img>: funciona também em páginas cuja política bloqueia fetch de blob:
  loader.register(parser => {
    parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
    return { name: 'texturas_por_img' };
  });
  const [gPortal, gCristal] = await Promise.all([loader.loadAsync('assets/portal.glb'), loader.loadAsync('assets/cristal.glb')]);

  // --- cena 1: pedra e chão ---
  const cena = new THREE.Scene();
  cena.fog = new THREE.Fog(0x07090b, 9, 24);
  const moldura = gPortal.scene;
  cena.add(moldura);
  moldura.updateMatrixWorld(true);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  moldura.traverse(o => {
    if (!o.isMesh) return;
    o.material.emissiveIntensity = 3;
    for (const k of ['map', 'normalMap', 'roughnessMap']) o.material[k].anisotropy = aniso;
  });
  const chao = new THREE.Mesh(new THREE.CircleGeometry(24, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x3a3a36, roughness: .75, metalness: .1 }));
  cena.add(chao);
  cena.add(new THREE.HemisphereLight(0x9fb4c4, 0x2a2018, 2));
  const chave = new THREE.DirectionalLight(0xffdfbd, 4); chave.position.set(-4, 6, 6); cena.add(chave);
  const tras = new THREE.DirectionalLight(0x8fb0d0, 3); tras.position.set(4, 5, -6); cena.add(tras);
  const luzes = [1, -1].map(s => {
    const l = new THREE.PointLight(COR, 14, 9, 2); l.position.set(0, 1.9, .9 * s); cena.add(l); return l;
  });

  // --- cena 2: vão do arco marcado no stencil ---
  const vao = formaDoVao(moldura);
  const cenaMascara = new THREE.Scene();
  cenaMascara.add(new THREE.Mesh(new THREE.ShapeGeometry(vao.forma), new THREE.MeshBasicMaterial({
    color: 0x04302e, side: THREE.DoubleSide, depthWrite: false, stencilWrite: true,
    stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp,
  })));

  // --- cena 3: interior do cristal, visível só dentro do vão ---
  const cenaCristal = new THREE.Scene();
  const tunel = new THREE.Group(); tunel.position.copy(CENTRO); cenaCristal.add(tunel);
  const giro = new THREE.Group(); tunel.add(giro);
  let cristal; gCristal.scene.traverse(o => { if (o.isMesh) cristal = o; });
  cristal.material = materialCristal(cristal.material.map);
  const ez = PROFUNDIDADE / (BOCA_Z - FUNDO_Z);
  cristal.scale.set(ESCALA, ESCALA, ez);
  cristal.position.set(0, 0, -BOCA_Z * ez);
  cristal.frustumCulled = false;
  giro.add(cristal);

  const brilho = texturaBrilho();
  const nucleo = new THREE.Sprite(noVao(new THREE.SpriteMaterial({
    map: brilho, color: COR, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true })));
  nucleo.position.z = -PROFUNDIDADE * .8; nucleo.scale.setScalar(1.1); tunel.add(nucleo);

  // faíscas puxadas em espiral para o fundo
  const N = 140, sementes = Array.from({ length: N }, () => [Math.random(), Math.random() * Math.PI * 2, .35 + Math.random() * .6]);
  const pos = new Float32Array(N * 3), gFaisca = new THREE.BufferGeometry();
  gFaisca.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const faiscas = new THREE.Points(gFaisca, noVao(new THREE.PointsMaterial({
    map: brilho, color: 0xc9fff8, size: .09, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  faiscas.frustumCulled = false; tunel.add(faiscas);

  // --- câmera ---
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 60);
  const controles = new OrbitControls(camera, canvas);
  controles.target.set(0, 1.9, 0);
  controles.enableDamping = true; controles.enablePan = false;
  controles.minDistance = 3; controles.maxDistance = 16; controles.maxPolarAngle = Math.PI * .5;
  function ajustar(inicio) {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!inicio) return;
    const t = Math.tan(THREE.MathUtils.degToRad(20));
    const d = Math.min(15.5, Math.max(2.25 / t, 1.85 / (t * camera.aspect)) + .5);
    camera.position.set(d * .16, 1.9, d * .987);
  }
  ajustar(true);
  addEventListener('resize', () => ajustar(false));

  let rodando = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rotulo = () => { botao.textContent = rodando ? 'Pausar' : 'Girar'; };
  botao.onclick = () => { rodando = !rodando; rotulo(); };
  rotulo(); botao.hidden = false; msg.hidden = true;

  let antes = performance.now(), t = 0;
  renderer.setAnimationLoop(agora => {
    const dt = Math.min((agora - antes) / 1000, .1); antes = agora;
    if (rodando) t += dt;
    controles.update();
    // sentido da torção do modelo: negativo faz a espiral correr para o fundo
    giro.rotation.z = -t * VELOCIDADE;
    cristal.material.uniforms.uTempo.value = t;
    // visto por trás, o túnel vira para continuar indo para longe da câmera
    tunel.rotation.y = camera.position.z < 0 ? Math.PI : 0;
    const pulso = 1 + .12 * Math.sin(t * 2.4) + .05 * Math.sin(t * 7.1);
    for (const l of luzes) l.intensity = 14 * pulso;
    nucleo.material.opacity = .45 * pulso;
    sementes.forEach(([f, a, r], i) => {
      const k = (f + t * .11) % 1, raio = r * (1 - k) * 1.5, ang = a - t * VELOCIDADE - k * 5;
      pos.set([Math.cos(ang) * raio, Math.sin(ang) * raio, -k * PROFUNDIDADE * .9], i * 3);
    });
    gFaisca.attributes.position.needsUpdate = true;

    renderer.clear();
    renderer.render(cena, camera);
    renderer.render(cenaMascara, camera);
    renderer.clearDepth();
    renderer.render(cenaCristal, camera);
  });
  window.portal = { giro, camera, vao }; // acesso para testes e integração
}

iniciar().catch(e => { console.error(e); msg.hidden = false; msg.textContent = 'Não foi possível carregar o portal. Recarregue a página.'; });
