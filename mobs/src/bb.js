// Ponte para os efeitos do Binbun3D (porte three-binbun-vfx, CC0). O modulo de raios nao e usado.
import * as T from 'three';
import {HitEffect} from './vendor/src/effects/hit.js';import {Flame} from './vendor/src/effects/flame.js';import {Projectile,Area,Cast} from './vendor/src/effects/elemental.js';
const H=1/60;
function live(e,{s,d,close,k,at,move}){const g=new T.Group();g.add(e);g.scale.setScalar(k);if(at)g.position.copy(at);let last=null,closed=false;
 const start=()=>{for(const m of e.emitters){m.emitting=false;m._alive.fill(0)}e._clip=null;closed=false;if(e.play)e.play();else{e._emitting=false;e.open()}last=0};
 const f={o:g,s,d,live:true,tick(T0,cam){const x=T0-s;if(x<0||x>=d){last=null;return}if(last===null||x<last)start();cam.updateMatrixWorld();
  while(last<x){const dt=Math.min(H,x-last);last+=dt;if(move)move(g,last);if(close!==undefined&&!closed&&last>=close){closed=true;e.close()}e.update(dt,cam);if(x-last<1e-6)break}},f(){},free(){e.dispose()}};return f}
export const bHit=(palette,at,s,k=.3,variant='hit2')=>live(new HitEffect({variant,palette}),{s,d:1.1,k,at});
export const bArea=(palette,at,s,r=.4,on=.8)=>live(new Area({palette,emitting:false,speedScale:1.7,particlesAmount:40}),{s,d:on+.6,close:on,k:r/1.4,at});
export const bCast=(palette,from,dir,s,k=.09)=>{const e=new Cast({palette});e.pointAlong(dir);return live(e,{s,d:.8,k,at:from})};
export const bFlame=(palette,at,s,k=.2,on=.8)=>live(new Flame({palette,emitting:false,particlesAmount:20,lifetime:.7}),{s,d:on+.7,close:on,k,at});
export const bShot=(palette,from,to,s,trip=.4,k=.25)=>{const e=new Projectile({palette,emitting:false,speedScale:2.2,particlesAmount:36});e.pointAlong(to.clone().sub(from));return live(e,{s,d:trip+.3,close:trip*.9,k,move:(g,x)=>g.position.lerpVectors(from,to,Math.min(1,x/trip))})};
