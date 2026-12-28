// Efeitos de combate (three.js): 4 elementos, 5 golpes cada. Nao dependem do
// personagem: recebem a trajetoria da lamina e o ponto de impacto.
//   const fx = new EfeitosCombate(cena);
//   fx.iniciar('meteoro', { trajetoria: t => [base, ponta], corte: [ini, fim], hit, impacto });
//   fx.atualizar(t);   // segundos desde o inicio do golpe, ate DURACAO
// Cada golpe e montado em coordenadas locais: alvo em x=z=0, chao em y=0,
// e o ataque vem de -X (gire com golpe.giro).
import * as T from 'three';

export const DURACAO = 2.9;
export const ELEMENTOS = {
  agua:   { nome: 'Água',   tipo: 0, c1: 0xa8ecff, c2: 0x0088e0, grav: -5.5 },
  fogo:   { nome: 'Fogo',   tipo: 1, c1: 0xffc04a, c2: 0xff2a00, grav: 1.6 },
  raio:   { nome: 'Raio',   tipo: 2, c1: 0xfff6c0, c2: 0xffb300, grav: -2 },
  espaco: { nome: 'Espaço', tipo: 3, c1: 0xd9b8ff, c2: 0x5a12ff, grav: 0 },
};

const RUIDO = `
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15;}`;
const base = extra => ({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, ...extra });
const V = (x, y, z) => new T.Vector3(x, y, z), TAU = Math.PI * 2, EY = V(0, 1, 0);
const rnd = (a, b) => a + Math.random() * (b - a), direcao = () => new T.Vector3().randomDirection();
const suave = (a, b, x) => T.MathUtils.smoothstep(x, a, b), lista = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const volta = (n, r, y, fase = 0) => lista(n, i => V(Math.cos(i / n * TAU + fase) * r, y, Math.sin(i / n * TAU + fase) * r));

// Pixels por metro a 1 m da camera: altura do buffer / (2 * tan(fov / 2)). Atualize ao redimensionar.
export const escalaPontos = { value: 700 };

// modo 0: balistica | 1: sugada para o centro | 2: orbita subindo
export function materialParticulas(el, { grav = el.grav, modo = 0, laco = 0, centro = V(0, 0, 0) } = {}) {
  return new T.ShaderMaterial(base({
    uniforms: { c1: { value: new T.Color(el.c1) }, c2: { value: new T.Color(el.c2) }, t: { value: 0 },
      grav: { value: grav }, modo: { value: modo }, laco: { value: laco }, centro: { value: centro }, escala: escalaPontos },
    vertexShader: `attribute vec3 vel,dado;uniform float t,grav,laco,escala;uniform int modo;uniform vec3 centro;varying float k;
      mat2 g(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
      void main(){float i=t-dado.x;if(laco>.5)i=mod(i,dado.y);k=i/dado.y;
      vec3 p=position+vel*i+vec3(0,.5*grav*i*i,0);
      if(modo==1){float e=k*k;vec3 d=position-centro;d.xz=g(e*7.)*d.xz;p=centro+d*(1.-e);}
      if(modo==2){p=position+vec3(0,vel.y*i,0);p.xz=g(vel.x*i)*p.xz*(1.+vel.z*i);}
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;
      gl_PointSize=dado.z*(1.-k*.6)*escala/-m.z;if(k<0.||k>1.)gl_Position=vec4(2,2,2,1);}`,
    fragmentShader: `uniform vec3 c1,c2;varying float k;void main(){
      float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),1.6)*(1.-k)*smoothstep(0.,.08,k);
      gl_FragColor=vec4(mix(c1,c2,min(1.,k*1.6+r*.5))*1.6,a);}` }));
}

export function pontos(l, mat) { // l: [posicao, velocidade, nascimento, vida, tamanho]
  const g = new T.BufferGeometry(), at = (nome, f) => g.setAttribute(nome, new T.Float32BufferAttribute(l.flatMap(f), 3));
  at('position', p => p[0].toArray()); at('vel', p => p[1].toArray()); at('dado', p => p.slice(2));
  const o = new T.Points(g, mat); o.frustumCulled = false; return o;
}

const VERT = `varying vec2 q;varying vec3 w,nn;void main(){q=uv;w=position;nn=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const COLUNA =
      `float a=q.x*6.2832,e=fbm(vec2(cos(a)*3.+5.,q.y*3.-t*6.)+sin(a)*3.);
       float topo=smoothstep(q.y-.12,q.y+.05,e*.9+.25);float s=smoothstep(.5,.68,e);
       gl_FragColor=vec4(mix(c2,c1,s)*1.3,topo*(.3+s*.7)*(1.-f)*smoothstep(0.,.1,1.-q.y));`;
const DISCO =
      `float r=(length(w.xy)-1.05)/1.55,a=atan(w.y,w.x);
       float e=fbm(vec2(cos(a+r*3.+t*7.),sin(a+r*3.+t*7.))*3.+r*4.);
       gl_FragColor=vec4(mix(c1,c2,r*1.4)*1.8,(1.-r)*(.35+e)*f);`;
const MARCA =
      `float r=length(w.xz),a=atan(w.z,w.x),m=0.,s=0.;if(r>1.)discard;vec2 u=vec2(cos(a),sin(a));
       if(tipo==0){float o=sin(r*26.-f*16.+n(u*3.)*1.2);s=smoothstep(.55,1.,o);m=(s*.8+.12)*smoothstep(1.,.75,r)*smoothstep(.15,.3,r);}
       else if(tipo==1){float e=abs(fbm(w.xz*5.+3.)-.5);s=smoothstep(.07,.0,e);float b=.75+.3*n(u*4.);
         m=(s+.25*fbm(w.xz*8.+t))*smoothstep(b,b-.35,r);}
       else if(tipo==2){float z=a*9./6.2832+(fbm(vec2(r*7.,floor(t*18.)))-.5)*1.3;float g=abs(fract(z)-.5)*r*2.;
         s=smoothstep(.09,.0,g);m=s*smoothstep(1.,.6,r)*(.5+.5*h(vec2(floor(z),floor(t*18.))));}
       else{float o=sin(a*3.+log(r+.05)*7.+t*9.);s=smoothstep(.3,1.,o);m=(s*.8+.1)*smoothstep(1.,.55,r)*smoothstep(.05,.3,r);}
       gl_FragColor=vec4(mix(c2,c1,s*.7)*1.3,m*(1.-f)*smoothstep(0.,.06,f));`;
// Vortice: listras diagonais subindo
const FUNIL = `float a=q.x*6.2832-q.y*7.+t*11.;float e=fbm(vec2(cos(a),sin(a))*2.2+vec2(q.y*2.,0.));float s=smoothstep(.5,.7,e);
  gl_FragColor=vec4(mix(c2,c1,s)*1.2,(.16+s*.75)*smoothstep(0.,.12,q.y)*smoothstep(1.,.7,q.y)*smoothstep(0.,.15,f)*smoothstep(1.,.75,f));`;
const BOLHA = `float r=1.-abs(nn.z);float e=fbm(w.xy*2.5+vec2(t*1.5,w.z*2.));
  vec3 c=mix(c2,c1,r)+.25*cos(6.*e+vec3(0,2,4));gl_FragColor=vec4(c,.10+pow(r,2.2)*.95+smoothstep(.62,.7,e)*.25);`;
const CRISTAL = `vec3 fn=normalize(cross(dFdx(w),dFdy(w)));float r=.5+.5*dot(fn,normalize(vec3(.5,.35,.8)));gl_FragColor=vec4(mix(c2*.45,c1*1.25,r*r)*(.6+r*.7),(.55+.45*r)*(1.-smoothstep(.7,1.,f)));`;
const MEIALUA = `float r=length(w.xy),b=length(w.xy+vec2(.42,0.));float m=smoothstep(1.,.93,r)*smoothstep(.93,1.06,b);
  float e=fbm(vec2(atan(w.y,w.x)*4.,r*8.-t*6.));gl_FragColor=vec4(mix(c2,c1,smoothstep(.75,1.,r)+smoothstep(.5,.7,e)*.5)*1.4,m*(.5+e)*smoothstep(0.,.1,f)*smoothstep(1.,.7,f));`;
const TALHO = `float l=1.-w.x*w.x;float g=abs(w.y)/(l*.13+.001);float e=fbm(vec2(w.x*7.-t*3.,w.y*18.));
  float m=smoothstep(1.,.25,g+e*.5*f)*step(w.x,f*14.-1.)*step(.001,l)*smoothstep(1.,.5,f);gl_FragColor=vec4(mix(c1*1.8,c2*1.4,smoothstep(.0,.7,g)),m);`;
const CORTINA = `float y=q.y,e=fbm(vec2(w.x*3.2,y*2.2-t*3.2))+.35*n(vec2(w.x*9.,y*5.-t*6.));float x=w.x*.5+.5;
  float v=smoothstep(x-.02,x+.12,f*3.)*smoothstep(1.,.65,f);float k=e*1.1-y*1.15-(1.-v)*1.2;float m=smoothstep(0.,.16,k)*smoothstep(1.,.85,abs(w.x)+(e-.5)*.25);
  gl_FragColor=vec4(mix(vec3(.55,.02,0.),mix(vec3(1.,.22,.01),vec3(1.4,.75,.14),smoothstep(.45,.95,k)),smoothstep(.0,.4,k)),m*.9*smoothstep(0.,.08,y+(e-.5)*.12));`;
const ROCHA = `float e=abs(fbm(w.xy*4.+w.z*3.)-.5);float s=smoothstep(.09,0.,e);gl_FragColor=vec4(mix(vec3(.05,.02,.015),c1*1.8,s)+c2*pow(1.-abs(nn.z),2.)*1.5,1.);`;
const PLASMA = `float e=abs(fbm(w.xy/length(w)*3.+vec2(w.z*4.,t*4.))-.5);float s=smoothstep(.10,0.,e),r=1.-abs(nn.z);
  gl_FragColor=vec4(mix(c2,c1,s)*(1.+s),.22+s+pow(r,2.)*.8);`;
const FENDA = `float l=max(0.,1.-w.x*w.x);float a=smoothstep(0.,.14,f)*smoothstep(1.,.78,f);float b=(n(vec2(w.x*9.,3.))-.5)*.10;
  float g=abs(w.y+b)/(l*.30*a+.0005);if(g>1.7||l<=0.)discard;vec2 u=w.xy*7.+vec2(t*.5,0.);float s=step(.93,h(floor(w.xy*48.+t)));
  vec3 d=mix(vec3(.01,.0,.04),vec3(.38,.05,.75),smoothstep(.42,.75,fbm(u*.6)))+s*vec3(.9,.85,1.);
  float o=smoothstep(.72,1.,g)*smoothstep(1.7,1.,g);gl_FragColor=vec4(mix(d,c1*2.,o),g<1.?1.:o*.9);`;
const PORTAL = `float r=length(w.xy),a=atan(w.y,w.x);float e=fbm(vec2(cos(a+r*5.-t*5.),sin(a+r*5.-t*5.))*2.+2.);float o=smoothstep(.72,.9,r)*smoothstep(1.,.93,r);
  if(r>1.)discard;gl_FragColor=vec4(mix(mix(vec3(.01,0.,.05),c2,smoothstep(.45,.75,e)*.8),c1*1.7,o),max(.92*step(r,.9),o));`;
const ESTRELA = `vec2 p=abs(w.xy);float r=length(p);float s=max(0.,.05/(p.x*p.y*22.+r*r*2.2+.035)-.045);gl_FragColor=vec4(mix(c2,vec3(1.),min(1.,s*.8))*1.5,min(1.,s)*smoothstep(1.,.6,r));`;
const RAIOS_LUZ = `float r=length(w.xy),a=atan(w.y,w.x);float e=pow(n(vec2(a*5.+9.,1.))*n(vec2(a*13.+20.,4.)),1.3)*3.;
  gl_FragColor=vec4(mix(c1,c2,r)*1.7,min(1.,(e*(1.-r)+.08/(r+.05)*(1.-r)))*(1.-f)*smoothstep(1.,.5,r));`;
const CASCA_NOVA = `float e=fbm(w.xy*3.+vec2(w.z*4.,t));float s=smoothstep(.09,0.,abs(e-.5)),r=1.-abs(nn.z);
  gl_FragColor=vec4(mix(c2,c1,s)*1.3,(s*.6+pow(r,3.)*.9)*(1.-f)*(1.-f));`;
const ANEL = `float r=length(w.xy);gl_FragColor=vec4(mix(c2,c1,smoothstep(.8,1.,r))*1.5,smoothstep(.55,.97,r)*smoothstep(1.,.97,r)*(1.-f));`;
const RASTRO_LUZ = `gl_FragColor=vec4(mix(c2,c1,q.y)*1.4,(1.-q.y)*.0+pow(q.y,2.)*.8);`;

let mascaraAve; // silhueta da fenix, pena por pena
function ave() {
  if (mascaraAve) return mascaraAve;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.fillStyle = '#fff'; x.filter = 'blur(2px)';
  const pena = (px, py, ang, comp, larg) => { x.save(); x.translate(px, py); x.rotate(ang); x.beginPath(); x.moveTo(0, -larg);
    x.quadraticCurveTo(comp * .6, -larg * 1.5, comp, 0); x.quadraticCurveTo(comp * .6, larg * 1.1, 0, larg); x.fill(); x.restore(); };
  for (const l of [1, -1]) { x.save(); x.translate(256, 0); x.scale(l, 1);
    for (let i = 0; i < 11; i++) { const u = i / 10; pena(16 + u * 118, 238 - Math.sin(u * 2.2) * 70, 1.25 - u * 1.75, 95 + u * 40, 12); }
    x.lineWidth = 30; x.strokeStyle = '#fff'; x.lineCap = 'round'; x.beginPath(); x.moveTo(8, 238); x.quadraticCurveTo(80, 150, 140, 172); x.stroke();
    for (let i = 0; i < 3; i++) pena(4, 310, 1.5 - i * .24, 175 - i * 28, 10); x.restore(); }
  x.beginPath(); x.ellipse(256, 262, 24, 66, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(256, 178, 15, 32, 0, 0, TAU); x.fill();
  x.beginPath(); x.arc(259, 146, 17, 0, TAU); x.fill(); x.beginPath(); x.moveTo(270, 136); x.lineTo(300, 150); x.lineTo(268, 157); x.fill();
  for (let i = -1; i < 2; i++) pena(254, 132, -1.9 + i * .35, 34, 4);
  return mascaraAve = new T.CanvasTexture(c);
}

// ---------------------------------------------------------------- Golpe: conjunto de camadas
class Golpe {
  constructor(el) { this.el = el; this.grupo = new T.Group(); this.camadas = []; this.luzes = [[0, 4]]; this.ponta = V(0, 0, 0); }
  // Visivel de `ini` ate `ini + dur` (segundos em relacao ao impacto); f vai de 0 a 1.
  add(obj, ini, dur, upd) { obj.visible = false; this.grupo.add(obj); this.camadas.push({ obj, ini, dur, upd }); return obj; }
  casca(geo, frag, extra) {
    return new T.Mesh(geo, new T.ShaderMaterial(base({ vertexShader: VERT, ...extra,
      uniforms: { c1: { value: new T.Color(this.el.c1) }, c2: { value: new T.Color(this.el.c2) }, t: { value: 0 }, f: { value: 0 },
        tipo: { value: this.el.tipo }, ...extra?.uniforms },
      fragmentShader: `uniform vec3 c1,c2;uniform float t,f;varying vec2 q;varying vec3 w,nn;uniform int tipo;uniform sampler2D mapa;${RUIDO}void main(){${frag}}` })));
  }
  // Plano que encara a camera; rz inclina.
  placa(lx, ly, frag, rz = 0, extra) {
    const o = this.casca(new T.PlaneGeometry(2, 2), frag, extra), q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), rz), p = V(0, 0, 0), s = V(0, 0, 0);
    o.userData.tam = V(lx, ly, 1); o.scale.copy(o.userData.tam); o.frustumCulled = false;
    o.onBeforeRender = (_r, _c, cam) => { p.setFromMatrixPosition(o.matrixWorld); o.matrixWorld.compose(p, cam.quaternion.clone().multiply(q), s.copy(o.scale)); };
    return o;
  }
  marca(ini, dur, raio, x = 0, z = 0) {
    const o = this.casca(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), MARCA); o.position.set(x, .02, z);
    return this.add(o, ini, dur, f => o.scale.setScalar(raio * (this.el.tipo === 3 ? 1.1 - .5 * f : .2 + .8 * Math.min(1, Math.sqrt(f * 3)))));
  }
  particulas(l, op) {
    const ini = Math.min(...l.map(p => p[2])), fim = Math.max(...l.map(p => p[2] + p[3]));
    return this.add(pontos(l, materialParticulas(this.el, op)), ini, fim - ini);
  }
  estouro(ini, n, vel, p = V(0, .95, 0), cima = 0, tam = .05) {
    return this.particulas(lista(n, () => { const d = direcao(); if (cima) d.y = Math.abs(d.y) * 1.6 + cima;
      return [p.clone(), d.multiplyScalar(rnd(vel * .25, vel)), ini + rnd(0, .04), rnd(.35, 1), rnd(.02, tam)]; }));
  }
  chamas(l, pal = 0) {
    const ini = Math.min(...l.map(p => p[2])), fim = Math.max(...l.map(p => p[2] + p[3]));
    return this.add(pontos(l, new T.ShaderMaterial(base({ blending: T.NormalBlending,
      uniforms: { t: { value: 0 }, pal: { value: pal }, escala: escalaPontos },
      vertexShader: `attribute vec3 vel,dado;uniform float t,escala,pal;varying float k,s;
        void main(){float i=t-dado.x;k=i/dado.y;s=dado.z*97.;float m=1.-exp(-i*5.);
        vec4 p=modelViewMatrix*vec4(position+vel*m*.3+vec3(0,i*i*.5*(1.-pal),0),1.);gl_Position=projectionMatrix*p;
        gl_PointSize=dado.z*(.35+m)*escala/-p.z;if(k<0.||k>1.)gl_Position=vec4(2,2,2,1);}`,
      
      fragmentShader: `uniform float t,pal;varying float k,s;${RUIDO}void main(){
        vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float e=fbm(p*4.5+vec2(s,s*1.7+t*2.2));
        float d=e+.55-r*.8-k*.75;float a=smoothstep(.12,.26,d)*smoothstep(1.,.8,r);if(a<.01)discard;
        float q=smoothstep(.15,.75,d)*(1.-k*.7);
        vec3 c=mix(vec3(.22,.015,.0),vec3(1.,.13,.0),smoothstep(0.,.3,q));
        c=mix(c,vec3(1.6,.62,.06),smoothstep(.25,.55,q));c=mix(c,vec3(2.,1.5,.7),smoothstep(.6,.9,q));
        if(pal>.5)c=mix(vec3(.018,.018,.034),vec3(.30,.30,.42),q*1.3);gl_FragColor=vec4(c,a*.92);}` }))), ini, fim - ini);
  }
  explosao(ini, p, tam = 1, n = 46) {
    return this.chamas(lista(n, () => { const d = direcao(); d.y = d.y * .8 + .35;
      return [p.clone().addScaledVector(d, .08), d.multiplyScalar(rnd(.5, 2.6) * tam), ini + rnd(0, .1), rnd(.6, 1.05), rnd(.5, 1) * tam]; }));
  }
  // Descargas refeitas 20 vezes por segundo; gerar(d) devolve [de, ate, espessura]
  raios(ini, dur, max, gerar) {
    const SEG = 12, o = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 5),
      new T.MeshBasicMaterial(base({ color: new T.Color(this.el.c1).multiplyScalar(1.5) })), max * SEG);
    const m = new T.Matrix4(), q = new T.Quaternion(); let quadro; o.frustumCulled = false;
    return this.add(o, ini, dur, (f, d) => {
      const k = Math.floor(d * 20); if (k === quadro) return; quadro = k; let n = 0;
      for (const [de, ate, esp] of gerar(d, f).slice(0, max)) { const amp = de.distanceTo(ate) * .09; let a = de;
        for (let i = 0; i < SEG; i++) { const b = de.clone().lerp(ate, (i + 1) / SEG); if (i < SEG - 1) b.addScaledVector(direcao(), amp);
          const v = b.clone().sub(a), c = v.length(); q.setFromUnitVectors(EY, v.divideScalar(c || 1));
          o.setMatrixAt(n++, m.compose(a.clone().lerp(b, .5), q, V(esp, c, esp))); a = b; } }
      o.count = n; o.instanceMatrix.needsUpdate = true; });
  }
}

const ALVO = V(0, .95, 0), copia = () => ALVO.clone();
const lamina = () => new T.OctahedronGeometry(1).scale(.07, .62, .025);
const mirar = (o, dir) => o.quaternion.setFromUnitVectors(EY, dir.clone().normalize());

// ---------------------------------------------------------------- Os 20 golpes
export const EFEITOS = {
  // ---- AGUA
  geiser: { nome: 'Gêiser', el: 'agua', montar(g) {
    const c = g.casca(new T.CylinderGeometry(1.25, .8, 1, 48, 1, true).translate(0, .5, 0), COLUNA);
    g.add(c, 0, 1, f => c.scale.set(.32 + f * .35, .05 + 1.9 * Math.sin(Math.PI * Math.pow(f, .6)), .32 + f * .35));
    g.estouro(0, 190, 2.6, copia(), .4); g.marca(0, 1.1, 1.4);
  } },
  mare: { nome: 'Maré Cortante', el: 'agua', montar(g) {
    // Onda que quebra: um perfil em gancho esticado de lado a lado
    const geo = new T.PlaneGeometry(2, 1, 48, 28), pa = geo.attributes.position, uv = geo.attributes.uv;
    const perfil = new T.CatmullRomCurve3([V(-.7, 0, 0), V(-.4, .2, 0), V(-.12, .6, 0), V(.1, .95, 0), V(.4, 1.06, 0), V(.62, .9, 0), V(.6, .7, 0)]);
    for (let i = 0; i < pa.count; i++) { const u = uv.getX(i) * 2 - 1, c = perfil.getPoint(uv.getY(i)), b = 1 - .6 * u * u; pa.setXYZ(i, c.x * b - .45 * u * u, c.y * b, u * 1.05); }
    geo.computeVertexNormals();
    const onda = g.casca(geo, `float e=fbm(vec2(q.x*9.,q.y*3.-t*3.)),r=fbm(vec2(q.x*22.,q.y*2.-t*4.));float s=max(smoothstep(.62,.95,q.y+(e-.5)*.5),smoothstep(.55,.68,r)*.75);
      vec3 c=mix(mix(c2*.35,c2,q.y),c1*1.25,s);float a=(.72+.28*s)*smoothstep(1.,.86,abs(q.x*2.-1.)+(e-.5)*.2)*smoothstep(1.02,.93,q.y+(r-.5)*.15);
      gl_FragColor=vec4(c,a*smoothstep(0.,.15,f)*smoothstep(1.,.7,f));`, { blending: T.NormalBlending });
    g.add(onda, -.3, .95, f => { onda.position.x = -.9 + f * 2; onda.scale.setScalar(.6 + .65 * Math.sin(Math.min(1, f * 1.4) * Math.PI * .6)); });
    const lua = g.casca(new T.PlaneGeometry(2, 2), MEIALUA); lua.rotation.x = -Math.PI / 2; lua.scale.setScalar(.85);
    g.add(lua, -.3, .8, f => lua.position.set(-1.1 + f * 2.9, 1.0, 0));
    g.particulas(lista(170, () => { const s = rnd(0, 1); return [V(-.9 + s * 2, rnd(.05, .9), rnd(-.8, .8)), V(rnd(.3, 1.4), rnd(.8, 2.4), rnd(-.4, .4)), -.3 + s * .8, rnd(.35, .7), rnd(.02, .05)]; }));
    g.marca(0, 1, 1);
  } },
  lancas: { nome: 'Chuva de Lanças', el: 'agua', montar(g) {
    g.luzes = [[0, 3], [.25, 3], [.5, 3]];
    [V(0, 0, .22), ...volta(5, .5, 0, .4), ...volta(5, .85, 0, .9)].forEach((p, i) => { const ini = i * .055, q = V(rnd(-.35, -.15), 1, rnd(-.12, .12)).normalize();
      const o = g.casca(new T.OctahedronGeometry(1).scale(.05, .55, .05), CRISTAL, { blending: T.NormalBlending }); mirar(o, q);
      g.add(o, ini - .22, 1.35, (f, d) => { const k = Math.min(1, (d - ini + .22) / .22); o.position.copy(p).addScaledVector(q, .42 + 3 * (1 - k)); });
      g.marca(ini, .8, .32, p.x, p.z); g.estouro(ini, 22, 1.8, V(p.x, .05, p.z), .7, .04); });
  } },
  redemoinho: { nome: 'Redemoinho', el: 'agua', montar(g) {
    for (const [r, h, v] of [[1, 2, 1], [.7, 1.75, -1.5]]) { const o = g.casca(new T.CylinderGeometry(.85 * r, .22 * r, h, 48, 12, true).translate(0, h / 2, 0), FUNIL);
      g.add(o, -.05, 1.6, (f, d) => { o.rotation.y = -d * v; const s = suave(0, .2, f); o.scale.set(s, .3 + .7 * s, s); o.position.x = Math.sin(d * 5) * .05; }); }
    g.particulas(lista(240, () => { const y = rnd(0, 1.3), a = rnd(0, TAU), r = .25 + y * .35; return [V(Math.cos(a) * r, y, Math.sin(a) * r), V(rnd(7, 11), rnd(.5, 1.1), .5), rnd(0, 1), rnd(.4, .7), rnd(.02, .05)]; }), { modo: 2, grav: 0 });
    g.marca(0, 1.5, 1.1);
  } },
  bolha: { nome: 'Prisão de Bolha', el: 'agua', montar(g) {
    g.luzes = [[0, 2], [.95, 5]];
    const o = g.casca(new T.IcosahedronGeometry(1, 24), BOLHA); o.position.y = .82;
    g.add(o, 0, .95, (f, d) => { const s = .8 * suave(0, .3, d) + .06 * suave(.75, .95, d), k = .035 * Math.sin(d * 24) * (1 - f * .4); o.scale.set(s * (1 + k), s * (1 - k), s * (1 + k)); });
    g.particulas(lista(90, () => { const p = direcao().multiplyScalar(rnd(.1, .55)); p.y += .7; return [p, V(0, rnd(.1, .4), 0), rnd(.2, .7), rnd(.2, .4), rnd(.03, .07)]; }), { grav: .4 });
    g.particulas(lista(230, () => { const d = direcao(); return [V(0, .82, 0).addScaledVector(d, .82), d.multiplyScalar(rnd(.6, 2.4)), .95, rnd(.4, .9), rnd(.02, .06)]; }));
    g.marca(.95, 1, 1.4);
  } },
  // ---- FOGO
  explosao: { nome: 'Explosão Solar', el: 'fogo', montar(g) { g.explosao(0, copia()); g.estouro(0, 190, 2.6, copia(), 0, .08); g.marca(0, 1.2, 1.4); } },
  cruz: { nome: 'Corte Cruzado', el: 'fogo', montar(g) {
    g.luzes = [[0, 4], [.24, 5]];
    [[0, -.8], [.24, .8]].forEach(([ini, rz]) => { const o = g.placa(1.35, 1.35, TALHO, rz); o.position.y = .95; g.add(o, ini, 1.1);
      g.particulas(lista(110, () => { const u = rnd(-1, 1), p = V(Math.cos(rz) * u * 1.2, .95 + Math.sin(rz) * u * 1.2, .05); return [p, direcao().multiplyScalar(rnd(.1, .9)), ini + (u + 1) * .035, rnd(.4, 1), rnd(.02, .06)]; })); });
    g.explosao(.28, copia(), .5, 22); g.marca(.24, 1.1, .9);
  } },
  meteoro: { nome: 'Meteoro', el: 'fogo', montar(g) {
    const de = V(-1.5, 3.9, -.9), ate = V(0, .25, .15), o = g.casca(new T.IcosahedronGeometry(.3, 3), ROCHA, { blending: T.NormalBlending, depthWrite: true });
    const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const v = V(pa.getX(i), pa.getY(i), pa.getZ(i)); v.multiplyScalar(1 + .16 * Math.sin(v.x * 17 + v.y * 11) * Math.cos(v.z * 14)); pa.setXYZ(i, v.x, v.y, v.z); }
    o.geometry.computeVertexNormals();
    g.add(o, -.5, .5, f => { o.position.lerpVectors(de, ate, f * f * .4 + f * .6); o.rotation.set(f * 5, f * 3, 0); });
    g.chamas(lista(70, i => { const f = i / 70; return [de.clone().lerp(ate, f * f * .4 + f * .6).addScaledVector(direcao(), .1), direcao().multiplyScalar(.5), -.5 + f * .5, rnd(.3, .55), rnd(.35, .65)]; }));
    g.explosao(0, V(0, .35, .1), 1.35, 60); g.estouro(0, 220, 4, V(0, .3, .1), .3, .08); g.marca(0, 1.6, 1.8); g.luzes = [[0, 8]];
    const a = g.casca(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ANEL.replace('w.xy', 'w.xz')); a.position.y = .04; g.add(a, 0, .5, f => a.scale.setScalar(.2 + 2.4 * Math.sqrt(f)));
  } },
  muralha: { nome: 'Muralha de Chamas', el: 'fogo', montar(g) {
    g.luzes = [[0, 4], [.3, 4], [.6, 3]];
    for (const [z, h, s] of [[-.12, 1.55, 1], [.12, 1.25, -1]]) { const o = g.casca(new T.PlaneGeometry(2, 1, 1, 1).translate(0, .5, 0), CORTINA, { blending: T.NormalBlending }); o.scale.set(1.35 * s, h, 1); if (s < 0) o.material.fragmentShader = o.material.fragmentShader.replace('w.x*.5+.5', '-w.x*.5+.5'); o.position.set(.25, 0, z); g.add(o, -.3, 1.8); }
    g.chamas(lista(45, () => { const s = rnd(0, 1); return [V(-1.05 + s * 2.6, rnd(.05, .3), rnd(-.16, .16)), V(0, rnd(.5, 2), 0), -.3 + s * .6 + rnd(0, .7), rnd(.4, .7), rnd(.25, .5)]; }));
    g.particulas(lista(170, () => { const s = rnd(0, 1); return [V(-1.05 + s * 2.6, rnd(0, .5), rnd(-.2, .2)), V(rnd(-.2, .2), rnd(.6, 1.6), rnd(-.2, .2)), -.3 + s * .6 + rnd(0, .8), rnd(.4, .9), rnd(.02, .05)]; }));
    for (const [x, i] of [[-.7, -.2], [.1, 0], [.9, .2]]) g.marca(i, 1.5, .65, x);
  } },
  fenix: { nome: 'Fênix', el: 'fogo', montar(g) {
    const o = g.placa(1.35, 1.35, `float m=texture2D(mapa,q).r;float e=fbm(vec2(w.x*4.,w.y*4.-t*3.));float v=smoothstep(0.,.18,f)*smoothstep(1.,.65,f);
        float k=m*(.65+e*.7)-(1.-v)*1.1;float a=smoothstep(.28,.5,k);float z=fbm(vec2(w.x*7.,w.y*7.-t*4.))+.45*(1.-abs(w.x))-.1;gl_FragColor=vec4(mix(mix(vec3(.6,.02,0.),vec3(1.,.24,.01),smoothstep(.25,.55,z)),vec3(1.5,.85,.18),smoothstep(.6,.95,z)),a);`, 0,
      { blending: T.NormalBlending, uniforms: { mapa: { value: ave() } }, vertexShader: VERT.replace('gl_Position', 'vec3 p=position;float b=sin(t*9.)*.28;p.y+=b*pow(abs(p.x),1.5);p.x*=1.-abs(b)*.35;gl_Position').replace('vec4(position,1.)', 'vec4(p,1.)').replace('varying vec2 q;', 'uniform float t;varying vec2 q;') });
    o.geometry = new T.PlaneGeometry(2, 2, 32, 1);
    g.add(o, .02, 1.7, f => { o.position.set(0, .95 + 1 * suave(.05, .8, f), .1); o.scale.setScalar(.5 + .85 * suave(0, .25, f)); });
    g.explosao(0, V(0, .6, 0), .7, 30); g.marca(0, 1.4, 1.2);
    g.particulas(lista(230, () => { const s = rnd(0, 1), x = rnd(-1, 1); return [V(x, 1 + s * .8 + Math.abs(x) * .2, rnd(-.1, .2)), V(rnd(-.3, .3), rnd(-.8, -.1), rnd(-.2, .2)), .15 + s * 1.1, rnd(.4, .9), rnd(.02, .06)]; }), { grav: -.3 }); g.luzes = [[0, 5], [.5, 4]];
  } },
  // ---- RAIO
  trovao: { nome: 'Trovão', el: 'raio', montar(g) {
    g.raios(-.02, .62, 7, (d, f) => lista(7, r => { const esp = (r < 2 ? .016 : .008) * (1 - .65 * f);
      return r < 2 ? [V(rnd(-.5, .5), 3.6, rnd(-.4, .4)), copia(), esp] : r < 4 ? [g.ponta.clone(), copia(), esp] : [copia(), copia().addScaledVector(direcao(), rnd(.5, 1)), esp]; }));
    g.estouro(0, 190, 4); g.marca(0, .6, 1.4);
  } },
  gaiola: { nome: 'Gaiola Elétrica', el: 'raio', montar(g) {
    g.luzes = [[0, 3], [.35, 3], [.7, 3], [1.1, 6]]; const N = 8, topo = V(0, 2, 0);
    g.raios(0, 1.1, N * 3, (d, f) => { const r = .72 - .25 * suave(.75, 1, f), n = Math.ceil(N * suave(0, .22, f)), a = d * 1.2, pe = volta(N, r, .03, a), meio = volta(N, r * 1.08, 1, a);
      return lista(n, i => [[pe[i], meio[i], .009], [meio[i], topo, .009], [meio[i], meio[(i + 1) % N], .006]]).flat(); });
    g.raios(1.1, .3, 14, (d, f) => lista(14, () => [copia(), copia().addScaledVector(direcao(), rnd(.7, 1.5)), .012 * (1 - f)]));
    g.estouro(1.1, 200, 4.5); g.marca(0, 1.3, 1.1); g.marca(1.1, .6, 1.6);
  } },
  plasma: { nome: 'Esfera de Plasma', el: 'raio', montar(g) {
    const o = g.casca(new T.IcosahedronGeometry(1, 12), PLASMA), p = f => V(-.8 + .8 * suave(.35, 1, f), 1 + .1 * Math.sin(f * 9), 0);
    g.add(o, -.6, .6, f => { o.position.copy(p(f)); o.scale.setScalar(.27 * suave(0, .4, f) + .001); });
    g.raios(-.6, .6, 7, (d, f) => lista(7, () => [p(f), p(f).addScaledVector(direcao(), rnd(.3, .6)), .005]));
    const b = g.casca(new T.IcosahedronGeometry(1, 12), PLASMA.replace('.8);', '.8)*(1.-f);').replace('.22+s+pow(r,2.)*.8)', '(.22+s+pow(r,2.)*.8)*(1.-f))').replace('*(1.-f))*(1.-f);', '*(1.-f));')); b.position.copy(ALVO);
    g.add(b, 0, .6, f => b.scale.setScalar(.25 + .85 * Math.sqrt(f)));
    g.raios(0, .6, 14, (d, f) => lista(14, () => { const e = direcao(); return [copia().addScaledVector(e, .2), copia().addScaledVector(e, rnd(.8, 1.4)), .011 * (1 - f)]; }));
    g.estouro(0, 200, 4); g.marca(0, .8, 1.5);
  } },
  passo: { nome: 'Passo Relâmpago', el: 'raio', montar(g) {
    const P = [V(-1.35, 1, 0), V(.75, 1, .45), V(-.75, 1.05, -.5), V(.7, 1, -.35)], T0 = [-.06, .10, .26]; g.luzes = T0.map(x => [x + .06, 4]);
    T0.forEach((ini, i) => { g.raios(ini, .75 - i * .05, 4, (d, f) => lista(4, k => { const y = V(0, (k - 1.5) * .09, 0); return [P[i].clone().add(y), P[i + 1].clone().add(y), (k ? .005 : .013) * (1 - f)]; }));
      g.estouro(ini + .06, 80, 3.5); });
    g.raios(.5, .4, 12, (d, f) => lista(12, () => [copia(), copia().addScaledVector(direcao(), rnd(.5, 1.2)), .011 * (1 - f)])); g.marca(.5, .7, 1.4); g.estouro(.5, 130, 4);
  } },
  tempestade: { nome: 'Tempestade', el: 'raio', montar(g) {
    g.chamas(lista(55, () => { const a = rnd(0, TAU), r = Math.sqrt(rnd(0, 1)) * 1.25; return [V(Math.cos(a) * r, 2.0 + rnd(-.08, .15), Math.sin(a) * r * .7), V(rnd(-.4, .4), 0, 0), -.55 + rnd(0, .35), rnd(1.9, 2.2), rnd(.7, 1.1)]; }), 1);
    const pe = [V(-.7, 0, .4), V(.8, 0, .3), V(-.3, 0, -.6), V(.6, 0, -.5), V(-.8, 0, -.1), V(.25, 0, .6), V(0, .95, 0)]; g.luzes = pe.map((_, i) => [i * .15, i === 6 ? 7 : 3]);
    pe.forEach((p, i) => { const ini = i * .15, fim = i === 6; g.raios(ini, fim ? .5 : .2, 5, (d, f) => { const c = V(p.x * .8, 1.95, p.z * .8), m = c.clone().lerp(p, .5);
        return [[c, p, (fim ? .02 : .012) * (1 - f * .6)], [m, m.clone().add(V(rnd(-.5, .5), -.5, rnd(-.3, .3))), .005], [c, p, .005], [c, V(rnd(-1, 1), 2, rnd(-.6, .6)), .006], [c, V(rnd(-1, 1), 2, rnd(-.6, .6)), .006]]; });
      g.marca(ini, .5, fim ? 1.4 : .45, p.x, p.z); g.estouro(ini, fim ? 150 : 35, 3.2, p.clone().setY(p.y + .05), .2); });
  } },
  // ---- ESPACO
  buraco: { nome: 'Buraco Negro', el: 'espaco', succao: d => suave(0, .25, d) * (1 - suave(.7, .9, d)), montar(g) {
    g.luzes = [[0, 4], [.75, 5]]; const nuc = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.MeshBasicMaterial({ color: 0 }));
    const disco = g.casca(new T.RingGeometry(1.05, 2.6, 96, 1), DISCO.replace('*f);', ');')); disco.rotation.set(-1.15, .25, 0);
    for (const o of [nuc, disco]) { o.position.copy(ALVO); g.add(o, 0, .9, (f, d) => o.scale.setScalar(Math.max(.27 * this.succao(d), .001))); }
    g.particulas(lista(220, () => [copia().addScaledVector(direcao(), rnd(.6, 1.5)), V(0, 0, 0), rnd(-.1, .5), rnd(.35, .7), rnd(.02, .05)]), { modo: 1, centro: copia() }); g.marca(0, 1, 1.4);
  } },
  fenda: { nome: 'Corte Dimensional', el: 'espaco', montar(g) {
    g.luzes = [[0, 5], [1.25, 4]]; const o = g.placa(1.45, 1.45, FENDA, .85, { blending: T.NormalBlending }); o.position.set(0, 1, .12); g.add(o, 0, 1.4);
    const l = g.placa(1.7, 1.7, TALHO, .85); l.position.set(0, 1, .14); g.add(l, -.02, .4);
    g.particulas(lista(260, () => { const p = direcao().multiplyScalar(rnd(.6, 1.5)); p.y += 1; return [p, V(0, 0, 0), rnd(.1, .8), rnd(.35, .6), rnd(.02, .05)]; }), { modo: 1, centro: V(0, 1, .1) }); g.estouro(1.35, 110, 2.2); g.marca(0, 1.4, 1.2);
  } },
  estrelas: { nome: 'Chuva de Estrelas', el: 'espaco', montar(g) {
    const dir = V(-.55, 1, -.25).normalize(), pos = [V(-.6, 0, .4), V(.5, 0, .5), V(0, .9, .1), V(-.3, 0, -.5), V(.9, 0, 0), V(-.9, 0, 0), V(.3, 0, -.6), V(.15, 0, .75), V(0, 1.2, 0)]; g.luzes = pos.map((_, i) => [i * .1, 2.5]);
    pos.forEach((p, i) => { const ini = i * .1, k = i % 4 === 2 ? 1.5 : 1, e = g.placa(.26 * k, .26 * k, ESTRELA), c = g.casca(new T.CylinderGeometry(.001, .045 * k, 1.3, 10, 1, true).translate(0, .65, 0), RASTRO_LUZ.replaceAll('q.y', '(1.-q.y)')); mirar(c, dir);
      const mov = o => g.add(o, ini - .3, .3, f => o.position.copy(p).addScaledVector(dir, 3 * (1 - f))); mov(e); mov(c);
      const b = g.placa(.5 * k, .5 * k, ESTRELA, i); b.position.copy(p).y += .06; g.add(b, ini, .35, f => b.scale.setScalar(.6 * k * (1 - f) + .001));
      g.marca(ini, .8, .35 * k, p.x, p.z); g.estouro(ini, 32, 2, p.clone().setY(p.y + .05), .1, .045); });
  } },
  portais: { nome: 'Portais Espectrais', el: 'espaco', montar(g) {
    const N = 6; g.luzes = lista(N, i => [i * .1, 3]);
    lista(N, i => { const a = i / N * TAU + .5, d = V(Math.cos(a), i % 2 ? .75 : .15, Math.sin(a) * .8).normalize(), p = copia().addScaledVector(d, 1.05), ini = i * .1;
      const o = g.casca(new T.PlaneGeometry(2, 2), PORTAL, { blending: T.NormalBlending }); o.position.copy(p); o.quaternion.setFromUnitVectors(V(0, 0, 1), d.clone().negate());
      g.add(o, ini - .4, 1.5, f => o.scale.setScalar(.34 * suave(0, .18, f) * (1 - suave(.8, 1, f)) + .001));
      const l = g.casca(lamina(), CRISTAL); mirar(l, d.clone().negate());
      g.add(l, ini - .15, 1.05, (f, dd) => { const k = suave(-.15, 0, dd - ini); l.position.copy(p).addScaledVector(d, -.62 * k); l.scale.setScalar(.25 + .75 * k); });
      g.estouro(ini, 32, 2.4, copia().addScaledVector(d, .15)); }); g.marca(0, 1.4, 1.2); g.estouro(.65, 120, 2.6);
  } },
  supernova: { nome: 'Supernova', el: 'espaco', montar(g) {
    g.luzes = [[0, 9]]; const e = g.placa(.6, .6, ESTRELA); e.position.copy(ALVO); g.add(e, -.4, .42, f => e.scale.setScalar(.15 + .75 * f * f));
    g.particulas(lista(150, () => [copia().addScaledVector(direcao(), rnd(.6, 1.3)), V(0, 0, 0), rnd(-.45, -.25), rnd(.2, .28), rnd(.03, .06)]), { modo: 1, centro: copia() });
    const c = g.casca(new T.IcosahedronGeometry(1, 16), CASCA_NOVA); c.position.copy(ALVO); g.add(c, 0, 1.2, f => c.scale.setScalar(.1 + 1.35 * Math.pow(f, .45)));
    const r = g.placa(1.7, 1.7, RAIOS_LUZ); r.position.copy(ALVO); g.add(r, 0, 1);
    const a = g.casca(new T.PlaneGeometry(2, 2), ANEL); a.position.copy(ALVO); a.rotation.set(-1.2, .25, 0); g.add(a, 0, .8, f => a.scale.setScalar(.1 + 2 * Math.sqrt(f)));
    g.estouro(0, 260, 3.4, copia(), 0, .07); g.marca(0, 1.3, 1.6);
  } },
};

const N = 48, JANELA = .24;

export class EfeitosCombate {
  constructor(cena) {
    this.grupo = new T.Group(); this.grupo.visible = false; cena.add(this.grupo); this.golpes = {};
    const g = new T.BufferGeometry(), uv = [], ix = [];
    for (let i = 0; i < N; i++) { uv.push(i / (N - 1), 0, i / (N - 1), 1); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1); } }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.rastro = new T.Mesh(g, new T.ShaderMaterial(base({
      uniforms: { c1: { value: new T.Color() }, c2: { value: new T.Color() }, t: { value: 0 }, tipo: { value: 0 } },
      vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 c1,c2;uniform float t;uniform int tipo;varying vec2 q;${RUIDO}
        void main(){float k=q.x,v=q.y,a=(1.-k)*smoothstep(0.,.35,v);vec3 c=mix(c2,c1,pow(v,4.)*(1.-k));
        if(tipo==0){float e=fbm(vec2(v*16.,k*3.-t*5.));a*=.35+smoothstep(.45,.65,e);c=mix(c,c1,smoothstep(.6,.75,e));}
        else if(tipo==1){float e=fbm(vec2(v*5.,k*5.-t*7.));a=smoothstep(k,k+.35,e+.3)*smoothstep(0.,.3,v);c=mix(c1,c2,k*1.5);}
        else if(tipo==3){float s=step(.965,h(floor(vec2(k*38.,v*26.))));a*=.55+.5*fbm(q*6.+t);c=mix(c,vec3(1.),s);a+=s*(1.-k);}
        gl_FragColor=vec4(c*1.4,a*smoothstep(1.,.96,v));}` })));
    this.rastro.frustumCulled = false; this.luz = new T.PointLight(0xffffff, 0, 3); this.grupo.add(this.rastro, this.luz);
    // Monta tudo de uma vez para nao travar no primeiro uso
    for (const id in EFEITOS) { const e = EFEITOS[id], golpe = this.golpes[id] = new Golpe(ELEMENTOS[e.el]); e.montar(golpe); golpe.grupo.visible = false; this.grupo.add(golpe.grupo); }
  }

  iniciar(id, golpe) {
    this.parar(); this.id = id; this.golpe = golpe; const e = ELEMENTOS[EFEITOS[id].el], g = this.atual = this.golpes[id], u = this.rastro.material.uniforms;
    g.grupo.visible = true; g.grupo.position.set(golpe.impacto.x, 0, golpe.impacto.z); g.grupo.rotation.y = golpe.giro ?? 0; g.grupo.updateMatrixWorld(true);
    u.c1.value.set(e.c1); u.c2.value.set(e.c2); u.tipo.value = e.tipo; this.luz.color.set(e.c2); this.luz.position.copy(golpe.impacto).add(V(0, .1, .3));
    const l = lista(130, () => { const n = rnd(...golpe.corte), [b, p] = golpe.trajetoria(n);
      return [b.clone().lerp(p, rnd(.35, 1)), direcao().multiplyScalar(rnd(.1, .7)), n, rnd(.4, .9), rnd(.015, .045)]; });
    if (this.soltas) { this.grupo.remove(this.soltas); this.soltas.geometry.dispose(); this.soltas.material.dispose(); }
    this.grupo.add(this.soltas = pontos(l, materialParticulas(e)));
  }

  // 0 a 1: quanto o alvo esta sendo engolido (buraco negro)
  succao(t) { return EFEITOS[this.id]?.succao?.(t - this.golpe.hit) ?? 0; }

  parar() { this.grupo.visible = false; if (this.atual) this.atual.grupo.visible = false; }

  atualizar(t) {
    if (t >= DURACAO) return this.parar();
    this.grupo.visible = this.atual.grupo.visible = true;
    const { trajetoria, corte, hit, semRastro } = this.golpe, d = t - hit, pos = this.rastro.geometry.attributes.position;
    this.rastro.visible = !semRastro && t > corte[0] && t < corte[1] + JANELA;
    if (this.rastro.visible) { for (let i = 0; i < N; i++) { const [b, p] = trajetoria(T.MathUtils.clamp(t - i / (N - 1) * JANELA, ...corte)); pos.setXYZ(i * 2, ...b); pos.setXYZ(i * 2 + 1, ...p); }
      pos.needsUpdate = true; this.rastro.material.uniforms.t.value = t; }
    this.soltas.material.uniforms.t.value = t; this.atual.grupo.worldToLocal(this.atual.ponta.copy(trajetoria(t)[1]));
    for (const { obj, ini, dur, upd } of this.atual.camadas) { const f = (d - ini) / dur; obj.visible = f >= 0 && f < 1; if (!obj.visible) continue;
      const u = obj.material.uniforms; if (u?.t) u.t.value = obj.isPoints ? d : t; if (u?.f) u.f.value = f; upd?.(f, d); }
    this.luz.intensity = this.atual.luzes.reduce((s, [i, k]) => s + (d < i ? 0 : k * Math.exp(-(d - i) * 6)), 0);
  }
}
