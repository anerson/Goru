import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {OrbitControls} from 'three/addons/controls/OrbitControls.js';import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {A} from './attacks.js';import {MV,AMP,pose,idle} from './moves.js';
import m1 from '../modelos/thaldric.rig.glb';import m2 from '../modelos/zugveil.rig.glb';import m3 from '../modelos/elyndra.rig.glb';import m4 from '../modelos/stoneguard.rig.glb';import m5 from '../modelos/draevyra.rig.glb';import m6 from '../modelos/bear.rig.glb';import m7 from '../modelos/wolf.rig.glb';
const D=[m1,m2,m3,m4,m5,m6,m7],$=i=>document.getElementById(i),v=$('v'),cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:!!window.STILL});r.setPixelRatio(window.STILL?1:Math.min(devicePixelRatio,1.75));r.toneMapping=T.ACESFilmicToneMapping;v.append(r.domElement);
const s=new T.Scene();s.background=new T.Color(0x23272f);s.environment=new T.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;s.environmentIntensity=.7;
const l=new T.DirectionalLight(0xffffff,2.2);l.position.set(3,4,4);s.add(l);
const fl=new T.Mesh(new T.CircleGeometry(3.2,64),new T.MeshStandardMaterial({color:0x3a404a,roughness:1}));fl.rotation.x=-Math.PI/2;fl.position.y=-.004;s.add(fl);
const man=new T.Group(),mt=new T.MeshStandardMaterial({color:0xffd166,emissive:0x664400});{const b=new T.Mesh(new T.CapsuleGeometry(.22,1,6,12),mt);b.position.y=.72;const h=new T.Mesh(new T.SphereGeometry(.17,16,12),mt);h.position.y=1.63;man.add(b,h)}s.add(man);
const cam=new T.PerspectiveCamera(32,1,.01,60),o=new OrbitControls(cam,r.domElement);o.enableDamping=true;o.maxPolarAngle=1.54;
const tmp=new T.Vector3();let clock=0,X=1.2,mi=-1,ai=0,t=0,fx=[],mv=null,end=1.5,body=null,px=1,busy=0,paused=false;const cache=[];
function size(){const w=v.clientWidth,h=v.clientHeight;if(!w||!h)return;r.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();px=h*r.getPixelRatio()/(2*Math.tan(Math.PI*16/180));
 const wide=X+1.9,k=Math.tan(Math.PI*16/180),d=Math.max(wide/2/k/cam.aspect,.85/k)+.5;const c=new T.Vector3((X-.25)/2,.5,0);o.target.copy(c);cam.position.copy(c).add(new T.Vector3(.38,.3,1).normalize().multiplyScalar(d));o.update()}
function clear(){for(const f of fx){s.remove(f.o);f.free?.();f.o.traverse(x=>{x.geometry?.dispose();x.material?.dispose()})}fx=[]}
function setAtk(i){clear();ai=i;t=0;const d=A[mi][4][i][1](X);fx=d.p;mv=d.m;end=Math.max(mv[2]+.3,...fx.map(f=>f.s+f.d))+.55;for(const f of fx){f.o.visible=false;s.add(f.o)}[...$('atk').children].forEach((e,k)=>e.setAttribute('aria-pressed',k==i))}
function at(T0){for(const f of fx){f.tick?.(T0,cam);const p=(T0-f.s)/f.d;f.o.visible=p>=0&&p<1;if(f.o.visible){f.f(p);if(f.o.material?.uniforms?.px)f.o.material.uniforms.px.value=px}}
 if(!body)return;const q=(T0-mv[1]+.1)/(mv[2]-mv[1]+.45),ps=idle(clock,window.PARADO?{}:pose(MV[mi][ai],q,AMP[mi]));for(const k in body.userData.B)body.userData.B[k].rotation.set(...(ps[k]||[0,0,0]));body.position.set(0,0,0);body.rotation.set(0,0,0);body.scale.set(1,1,1);body.visible=true;const [k,a,b,g]=mv,p=cl((T0-a)/(b-a)),u=Math.sin(Math.PI*p);
 if(k=='avanca'){body.position.x=g*Math.sin(Math.PI*p**.6);body.rotation.z=-.16*u}
 else if(k=='investe'){body.position.x=g*(p<.55?(p/.55)**2:1-(p-.55)/.45);body.rotation.z=-.14*u}
 else if(k=='ergue'){body.position.y=.05*u;body.rotation.z=.08*u}
 else if(k=='firma'){body.scale.set(1+.03*u,1-.05*u,1+.03*u)}
 else if(k=='gira')body.rotation.y=-Math.PI*2*(p*p*(3-2*p));
 else if(k=='pula'){body.position.y=g*u;body.position.x=g*.5*u}
 else if(k=='salta'){body.position.y=g*.6*u;body.position.x=g*(p<.7?p/.7:(1-p)/.3);body.rotation.z=.35*Math.cos(Math.PI*p)*u}
 else if(k=='empina'){body.rotation.z=.4*u;body.position.y=.12*u}
 else if(k=='treme'){body.position.x=.012*Math.sin(T0*70)*u;body.rotation.z=.07*u*g}
 else if(k=='some')body.visible=!(p>.15&&p<.85);
 if(body.userData.F.length){const y=body.position.y;body.position.y=0;body.updateMatrixWorld(true);let m=9;for(const[f,b]of body.userData.F)m=Math.min(m,f.getWorldPosition(tmp).y-b);body.position.y=(k=='empina'||k=='avanca'||k=='investe'?0:y)-m}}
async function setMob(i){const id=++busy;clear();if(body){s.remove(body);body=null}mi=i;[...$('mob').children].forEach((e,k)=>e.setAttribute('aria-pressed',k==i));const [n,h,yaw,k]=A[i];X=k+.55;man.scale.setScalar(1/h);man.position.x=X;$('info').textContent=`${n}, ${h} m. Alvo amarelo: pessoa de 1,80 m.`;
 $('atk').replaceChildren(...A[i][4].map(([q],j)=>{const e=document.createElement('button');e.textContent=q;e.onclick=()=>setAtk(j);return e}));setAtk(0);size();
 try{if(!cache[i]){const g=(await new GLTFLoader().parseAsync(D[i].slice().buffer,'')).scene;const a=new T.Group();a.add(g);const B={},F=[];g.updateMatrixWorld(true);g.traverse(x=>{if(x.isBone)B[x.name]=x;if(x.name.startsWith('foot'))F.push(x);if(x.isSkinnedMesh)x.frustumCulled=false});a.userData={B,F:F.map(x=>[x,x.getWorldPosition(new T.Vector3()).y])};cache[i]=a}
 if(id!=busy)return;body=cache[i];s.add(body);t=0;document.body.dataset.ready=i}catch(e){$('info').textContent='Não consegui abrir este mob: '+e.message}}
A.forEach((m,i)=>{const e=document.createElement('button');e.textContent=m[0];e.onclick=()=>setMob(i);$('mob').append(e)});
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Continuar':'Pausar'};
if(window.STILL){window.mob=setMob;const gl=r.getContext();const grab=()=>{r.render(s,cam);const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,b=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);return b};
 const dif=(a,L)=>{const v=L.map(f=>f.o.visible);L.forEach(f=>f.o.visible=false);const b=grab();L.forEach((f,i)=>f.o.visible=v[i]);let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>40)n++;return n/(a.length/4)};
 window.still=j=>{setAtk(j);const L=fx.filter(f=>f.live),q=[.35,.5,.65,.8,1].map(t=>{at(t);const a=grab();return{t,c:dif(a,fx),b:dif(a,L)}});const mc=Math.max(...q.map(x=>x.c)),mb=Math.max(...q.map(x=>x.b));const m=q.reduce((x,y)=>y.c/mc+y.b/(mb||1)>x.c/mc+x.b/(mb||1)?y:x);fx.forEach(f=>f.o.visible=false);let mov=0,pes=0;for(const t of[.3,.45,.6]){at(t);fx.forEach(f=>f.o.visible=false);const a=grab();window.PARADO=1;at(t);fx.forEach(f=>f.o.visible=false);const b=grab();window.PARADO=0;let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>40)n++;mov=Math.max(mov,n/(a.length/4))}at(end-.02);const fim=dif(grab(),fx);at(m.t);r.render(s,cam);return{mov,nome:A[mi][4][j][0],t:m.t,cob:m.c,bb:[L.length,mb],fim,img:r.domElement.toDataURL('image/jpeg',.9)}};size()}
else{new ResizeObserver(size).observe(v);let last=performance.now();r.setAnimationLoop(n=>{const dt=Math.min(.05,(n-last)/1000);last=n;if(!paused){t+=dt;clock+=dt}if(t>end)t=0;if(mv)at(t);o.update();r.render(s,cam)})}
setMob(window.STILL?+location.hash.slice(1):0);
