// Efeitos de combate por elemento (three.js). Nao dependem do personagem:
// recebem a trajetoria da lamina e o ponto de impacto de qualquer animacao.
//   const fx = new EfeitosCombate(cena);
//   fx.iniciar('fogo', { trajetoria: t => [base, ponta], corte: [ini, fim], impacto, hit });
//   fx.atualizar(t);   // segundos desde o inicio do golpe
import * as T from 'three';

export const DURACAO = 1.9;
export const ELEMENTOS = {
  agua:   { nome: 'Água',   tipo: 0, c1: 0xc8f2ff, c2: 0x0a62ff, grav: -5.5 },
  fogo:   { nome: 'Fogo',   tipo: 1, c1: 0xffc04a, c2: 0xff2a00, grav: 1.6 },
  raio:   { nome: 'Raio',   tipo: 2, c1: 0xfff6c0, c2: 0xffb300, grav: -2 },
  espaco: { nome: 'Espaço', tipo: 3, c1: 0xd9b8ff, c2: 0x5a12ff, grav: 0 },
};

const RUIDO = `
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.1)*.3+n(p*4.3)*.15;}`;
const base = (extra) => ({ transparent: true, depthWrite: false, side: T.DoubleSide,
  blending: T.AdditiveBlending, ...extra });
const cores = () => ({ c1: { value: new T.Color() }, c2: { value: new T.Color() },
  tipo: { value: 0 }, t: { value: 0 }, f: { value: 0 } });
const rnd = (a, b) => a + Math.random() * (b - a);
const direcao = () => new T.Vector3().randomDirection();
const suave = (a, b, x) => T.MathUtils.smoothstep(x, a, b);

// Pixels por metro a 1 m da camera: altura do buffer / (2 * tan(fov / 2)). Atualize ao redimensionar.
export const escalaPontos = { value: 700 };

export function materialParticulas() {
  return new T.ShaderMaterial(base({
    uniforms: { ...cores(), grav: { value: 0 }, centro: { value: new T.Vector3() },
      suga: { value: 0 }, laco: { value: 0 }, escala: escalaPontos },
    vertexShader: `attribute vec3 vel;attribute vec3 dado;uniform float t,grav,suga,laco,escala;
      uniform vec3 centro;varying float k;
      void main(){float i=t-dado.x;if(laco>.5)i=mod(i,dado.y);k=i/dado.y;
      vec3 p=position+vel*i+vec3(0,.5*grav*i*i,0);
      if(suga>.5){float e=k*k;vec3 d=position-centro;float a=e*7.;
        d.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xz;p=centro+d*(1.-e);}
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;
      gl_PointSize=(k<0.||k>1.)?0.:dado.z*(1.-k*.6)*escala/-m.z;
      if(k<0.||k>1.)gl_Position=vec4(2,2,2,1);}`,
    fragmentShader: `uniform vec3 c1,c2;varying float k;void main(){
      float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),1.6)*(1.-k)*smoothstep(0.,.08,k);
      gl_FragColor=vec4(mix(c1,c2,min(1.,k*1.6+r*.5))*1.6,a);}`,
  }));
}

export function pontos(lista, mat) { // [posicao, velocidade, nascimento, vida, tamanho]
  const g = new T.BufferGeometry();
  const at = (nome, f) => g.setAttribute(nome, new T.Float32BufferAttribute(lista.flatMap(f), 3));
  at('position', p => p[0].toArray()); at('vel', p => p[1].toArray()); at('dado', p => p.slice(2));
  const o = new T.Points(g, mat); o.frustumCulled = false; return o;
}

const N = 48, JANELA = .24, RAIOS = 7, SEG = 12;

export class EfeitosCombate {
  constructor(cena) {
    this.grupo = new T.Group(); this.grupo.visible = false; cena.add(this.grupo);
    // Rastro da lamina
    const g = new T.BufferGeometry(), uv = [], ix = [];
    for (let i = 0; i < N; i++) { uv.push(i / (N - 1), 0, i / (N - 1), 1);
      if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a, a - 1, a + 1); } }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    this.rastro = new T.Mesh(g, new T.ShaderMaterial(base({ uniforms: cores(),
      vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 c1,c2;uniform float t;uniform int tipo;varying vec2 q;${RUIDO}
        void main(){float k=q.x,v=q.y,a=(1.-k)*smoothstep(0.,.35,v);vec3 c=mix(c2,c1,pow(v,4.)*(1.-k));
        if(tipo==0){float e=fbm(vec2(v*16.,k*3.-t*5.));a*=.35+smoothstep(.45,.65,e);c=mix(c,c1,smoothstep(.6,.75,e));}
        else if(tipo==1){float e=fbm(vec2(v*5.,k*5.-t*7.));a=smoothstep(k,k+.35,e+.3)*smoothstep(0.,.3,v);c=mix(c1,c2,k*1.5);}
        else if(tipo==3){float s=step(.965,h(floor(vec2(k*38.,v*26.))));a*=.55+.5*fbm(q*6.+t);c=mix(c,vec3(1.),s);a+=s*(1.-k);}
        gl_FragColor=vec4(c*1.4,a*smoothstep(1.,.96,v));}` })));
    this.rastro.frustumCulled = false;
    this.particulas = null; this.matP = materialParticulas();
    // Agua: coluna que sobe | Fogo: explosao | Espaco: disco do buraco negro
    const casca = (geo, frag) => new T.Mesh(geo, new T.ShaderMaterial(base({ uniforms: cores(),
      vertexShader: `varying vec2 q;varying vec3 w,nn;void main(){q=uv;w=position;nn=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 c1,c2;uniform float t,f;varying vec2 q;varying vec3 w,nn;${RUIDO}void main(){${frag}}` })));
    this.coluna = casca(new T.CylinderGeometry(1.25, .8, 1, 48, 1, true).translate(0, .5, 0),
      `float a=q.x*6.2832,e=fbm(vec2(cos(a)*3.+5.,q.y*3.-t*6.)+sin(a)*3.);
       float topo=smoothstep(q.y-.12,q.y+.05,e*.9+.25);float s=smoothstep(.5,.68,e);
       gl_FragColor=vec4(mix(c2,c1,s)*1.3,topo*(.3+s*.7)*(1.-f)*smoothstep(0.,.1,1.-q.y));`);
    this.bola = casca(new T.IcosahedronGeometry(1, 5),
      `float e=fbm(w.xy*3.+vec2(w.z*3.,-t*3.));float a=smoothstep(f*.9,f*.9+.25,e+.12);
       gl_FragColor=vec4(mix(c2,c1,smoothstep(.45,.75,e)*(1.-f))*1.5,a*(1.-f)*(.35+.65*abs(nn.z)));`);
    this.disco = casca(new T.RingGeometry(1.05, 2.6, 96, 1),
      `float r=(length(w.xy)-1.05)/1.55,a=atan(w.y,w.x);
       float e=fbm(vec2(cos(a+r*3.+t*7.),sin(a+r*3.+t*7.))*3.+r*4.);
       gl_FragColor=vec4(mix(c1,c2,r*1.4)*1.8,(1.-r)*(.35+e)*f);`);
    this.nucleo = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.MeshBasicMaterial({ color: 0 }));
    // Onda no chao, comum aos quatro
    this.onda = casca(new T.RingGeometry(.02, 1, 64, 1).rotateX(-Math.PI / 2),
      'float r=length(w.xz);gl_FragColor=vec4(mix(c2,c1,r*r)*1.3,pow(r,6.)*(1.-f));');
    // Raio: segmentos instanciados, refeitos a cada 50 ms
    this.raios = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 5),
      new T.MeshBasicMaterial(base({ color: 0xffffff })), RAIOS * SEG);
    this.raios.frustumCulled = false;
    this.luz = new T.PointLight(0xffffff, 0, 3);
    this.grupo.add(this.rastro, this.coluna, this.bola, this.disco, this.nucleo, this.onda, this.raios, this.luz);
  }

  iniciar(id, golpe) {
    const e = this.el = ELEMENTOS[id]; this.golpe = golpe; const { impacto: im, hit, corte } = golpe;
    for (const m of [this.rastro, this.coluna, this.bola, this.disco, this.onda].map(o => o.material).concat(this.matP)) {
      m.uniforms.c1.value.set(e.c1); m.uniforms.c2.value.set(e.c2); m.uniforms.tipo.value = e.tipo; }
    this.raios.material.color.set(e.c1).multiplyScalar(1.5); this.luz.color.set(e.c2); this.luz.position.copy(im);
    this.matP.uniforms.grav.value = e.grav; this.matP.uniforms.centro.value.copy(im);
    this.matP.uniforms.suga.value = +(id === 'espaco');
    const l = [];
    for (let i = 0; i < 130; i++) { // soltas pela lamina durante o corte
      const n = rnd(...corte), [b, p] = golpe.trajetoria(n), pos = b.clone().lerp(p, rnd(.35, 1));
      l.push([pos, direcao().multiplyScalar(rnd(.1, .7)), n, rnd(.4, .9), rnd(.015, .045)]); }
    for (let i = 0; i < 190; i++) { // no impacto
      const d = direcao();
      if (id === 'espaco') l.push([im.clone().addScaledVector(d, rnd(.6, 1.5)), new T.Vector3(), hit + rnd(-.1, .5), rnd(.35, .7), rnd(.02, .05)]);
      else { if (id === 'agua') { d.y = Math.abs(d.y) * 1.8 + .4; } l.push([im.clone(), d.multiplyScalar(rnd(.6, id === 'raio' ? 4 : 2.6)), hit, rnd(.35, 1.1), rnd(.02, id === 'fogo' ? .08 : .05)]); } }
    if (this.particulas) { this.grupo.remove(this.particulas); this.particulas.geometry.dispose(); }
    this.grupo.add(this.particulas = pontos(l, this.matP)); this.quadro = -1;
  }

  parar() { this.grupo.visible = false; }

  atualizar(t) {
    if (t >= DURACAO) return this.parar();
    this.grupo.visible = true;
    const { trajetoria, corte, impacto: im, hit } = this.golpe, id = this.el.tipo, d = t - hit;
    const pos = this.rastro.geometry.attributes.position;
    for (let i = 0; i < N; i++) {
      const [b, p] = trajetoria(T.MathUtils.clamp(t - i / (N - 1) * JANELA, ...corte));
      pos.setXYZ(i * 2, ...b); pos.setXYZ(i * 2 + 1, ...p); }
    pos.needsUpdate = true; this.rastro.visible = t > corte[0] && t < corte[1] + JANELA && id !== 2;
    const uni = (o, f) => { o.material.uniforms.t.value = t; o.material.uniforms.f.value = f; };
    uni(this.rastro, 0); this.matP.uniforms.t.value = t;
    const ativo = (o, dur, ok = true) => { const f = d / dur; o.visible = ok && f >= 0 && f < 1; uni(o, T.MathUtils.clamp(f, 0, 1)); return f; };
    const chao = [im.x, .02, im.z];
    let f = ativo(this.onda, .6); this.onda.position.set(...chao); this.onda.scale.setScalar(.2 + 1.5 * Math.sqrt(Math.max(f, 0)));
    f = ativo(this.coluna, 1, id === 0); this.coluna.position.set(...chao);
    if (this.coluna.visible) this.coluna.scale.set(.32 + f * .35, .05 + 1.9 * Math.sin(Math.PI * Math.pow(f, .6)), .32 + f * .35);
    f = ativo(this.bola, .8, id === 1); this.bola.position.copy(im); this.bola.scale.setScalar(.15 + .75 * Math.pow(Math.max(f, 0), .4));
    // Espaco: cresce, segura e colapsa
    const s = .27 * suave(0, .25, d) * (1 - suave(.7, .9, d)), buraco = id === 3 && s > .001;
    for (const o of [this.nucleo, this.disco]) { o.visible = buraco; o.position.copy(im); o.scale.setScalar(Math.max(s, .001)); }
    this.disco.rotation.set(-1.15, .25, 0); uni(this.disco, 1);
    this.raios.visible = id === 2 && d > -.02 && d < .6;
    if (this.raios.visible && Math.floor(t * 20) !== this.quadro) { this.quadro = Math.floor(t * 20); this.#sortearRaios(trajetoria(t)[1], im, 1 - d / .6); }
    this.luz.intensity = d < 0 ? 0 : 4 * Math.exp(-d * 6) + (id === 3 && d > .7 && d < .95 ? 4 : 0);
  }

  #sortearRaios(ponta, im, forca) {
    const m = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
    for (let r = 0; r < RAIOS; r++) {
      const ini = r < 2 ? new T.Vector3(im.x + rnd(-.5, .5), 3.2, im.z + rnd(-.4, .4)) : r < 4 ? ponta.clone() : im.clone();
      const fim = r < 4 ? im.clone().add(direcao().multiplyScalar(.1)) : im.clone().addScaledVector(direcao(), rnd(.5, 1));
      const amp = ini.distanceTo(fim) * .09; let a = ini;
      for (let i = 0; i < SEG; i++) {
        const b = ini.clone().lerp(fim, (i + 1) / SEG);
        if (i < SEG - 1) b.addScaledVector(direcao(), amp);
        const v = b.clone().sub(a), c = v.length(), raio = (r < 2 ? .016 : .008) * (.35 + .65 * forca);
        q.setFromUnitVectors(Y, v.divideScalar(c || 1));
        m.compose(a.clone().lerp(b, .5), q, new T.Vector3(raio, c, raio));
        this.raios.setMatrixAt(r * SEG + i, m); a = b; } }
    this.raios.instanceMatrix.needsUpdate = true;
  }
}
