import {bHit,bArea,bCast,bFlame,bShot} from './bb.js';
import {V,arc,ring,sigil,pillar,beam,dome,burst,wave,spikes,rock,lance,bolt} from './fx.js';
// Unidade: 1 = altura do mob. O mob esta em x=0 olhando para +x; X e o centro do alvo, no chao.
const SV=['#8fb4ff','#ffffff'],GD=['#ffb84a','#fff6d6'],VI=['#8a3dff','#e9c8ff'],GR=['#2fd98a','#e4ffe9'],IV=['#cfe6ff','#ffffff'],RO=['#ffb7d0','#ffffff'],ST=['#c9975a','#ffe9c4'],RD=['#ff1f3d','#ffd0c4'],BL=['#a1001f','#ff6a6a'],AM=['#ff8a2a','#fff0c2'],SH=['#5a6cff','#dfe6ff'],DU=['#8a7a66','#c9b99f'];
const dust=(at,s,k=1)=>burst(DU,{at,n:40,v:.7*k,g:-.05,size:.3*k,s,d:1,up:.25,normal:1,seed:s*100+3|0});
const P=new Map([[SV,'storm'],[GD,'holy'],[VI,'arcane'],[GR,'nature'],[IV,'ice'],[RD,'blood'],[BL,'blood'],[AM,'fire'],
 [RO,{primary:'#ffffff',secondary:'#ff9cc0',tertiary:'#a83a68',light:'#ffb7d0'}],[ST,{primary:'#ffe9c4',secondary:'#c9975a',tertiary:'#5a3a1c',light:'#c9975a'}],[SH,{primary:'#eef1ff',secondary:'#5a6cff',tertiary:'#1b1f6b',light:'#8a9aff'}]]);
const SO='shadow',R=V(1,-.12,0);
const hit=(c,at,s,k=1)=>bHit(P.get(c),at,s,k>=1.2?.34:.26*k,k>=1.2?'bigImpact1':k<1?'hit1':'hit2');
const big=(c,at,s,k=.36)=>bHit(P.get(c),at,s,k,'bigImpact2');
const area=(c,x,s,r,on)=>bArea(P.get(c)||c,V(x,0,0),s,r,on),cast=(c,from,s,k,dir=R)=>bCast(P.get(c),from,dir,s,k),flame=(c,at,s,k,on)=>bFlame(P.get(c),at,s,k,on),shot=(c,a,b,s,d,k)=>bShot(P.get(c),a,b,s,d,k);
const line=(a,b,n,z=0)=>Array.from({length:n},(_,i)=>V(a+(b-a)*i/(n-1),0,Math.sin(i*2.4)*z));
const circ=(X,r,n)=>Array.from({length:n},(_,i)=>V(X+Math.cos(i/n*6.283)*r,0,Math.sin(i/n*6.283)*r));
const F=[Math.PI/2,0,0];// plano horizontal
// m: movimento do corpo [tipo, inicio, fim, forca]
export const A=[
['Thaldric',15,Math.PI/2,.6,[
 ['Corte Prateado',X=>({m:['avanca',.15,.6,.18],p:[arc(SV,{at:V(.15,.5,0),r:.75,rot:[.35,0,0],s:.3}),hit(SV,V(X,.2,0),.45)]})],
 ['Estocada de Luz',X=>({m:['avanca',.2,.7,.3],p:[cast(SV,V(.3,.5,0),.35,.07)].concat([burst(SV,{at:V(.3,.5,0),v:.5,size:.05,mode:'in',d:.35}),beam(SV,{from:V(.3,.5,0),to:V(X+.35,.15,0),r:.05,s:.35,d:.5}),hit(SV,V(X,.2,0),.45)])})],
 ['Muralha da Vanguarda',X=>({m:['firma',.1,1.3,1],p:[area(SV,0,.1,.55,1)].concat([dome(SV,{at:V(0,.45,0),r:.72,grow:0,hold:1,d:1.5}),sigil(SV,{at:V(0,0,0),r:.75,d:1.5}),ring(SV,{at:V(0,0,0),r:1.1,s:.1})])})],
 ['Julgamento Celeste',X=>({m:['ergue',.1,.8,1],p:[area(GD,X,.3,.3,.8)].concat([sigil(GD,{at:V(X,0,0),r:.45,d:1.4}),pillar(GD,{at:V(X,0,0),r:.28,h:2,s:.5,d:.8}),ring(GD,{at:V(X,0,0),r:.7,s:.55}),hit(GD,V(X,.1,0),.55,1.3)])})],
 ['Investida de Aço',X=>({m:['investe',.15,.9,.45],p:[dust(V(.1,0,0),.2),dust(V(.4,0,0),.4),arc(SV,{at:V(.45,.4,0),r:.6,rot:[-.9,0,0],s:.5}),ring(SV,{at:V(X,0,0),r:.6,s:.6}),hit(SV,V(X,.2,0),.6,1.3)]})]]],
['Zugveil',7,Math.PI/2,.65,[
 ['Adagas do Véu',X=>({m:['avanca',.1,.5,.08],p:[-.16,0,.16].flatMap((z,i)=>[lance(VI,{from:V(.25,.6,z),to:V(X,.2,z*.6),l:.24,r:.022,s:.15+i*.12,d:.28,hold:.25}),hit(VI,V(X,.2,z*.6),.42+i*.12,.6)])})],
 ['Cortina de Sombras',X=>({m:['some',.2,1.2,1],p:[area(SO,0,.05,.42,.9)].concat([burst(['#2a1040','#6b3aa8'],{at:V(0,.3,0),n:90,v:.7,g:-.2,size:.4,d:1.4,normal:1,r:.3}),dome(VI,{at:V(0,.45,0),r:.65,d:1}),hit(VI,V(0,.4,0),.9)])})],
 ['Xeque-Mate',X=>({m:['ergue',.1,.9,1],p:[area(GR,X,.3,.36,.9)].concat([sigil(GR,{at:V(X,0,0),r:.5,d:1.5}),...[0,1,2,3].map(i=>pillar(GR,{at:V(X+Math.cos(i*1.571+.785)*.35,0,Math.sin(i*1.571+.785)*.35),r:.06,h:1,s:.3+i*.1,d:.8})),pillar(GR,{at:V(X,0,0),r:.2,h:1.6,s:.8,d:.6}),hit(GR,V(X,.1,0),.85)])})],
 ['Corte Cruzado',X=>({m:['avanca',.15,.7,.3],p:[arc(VI,{at:V(.35,.45,0),r:.6,rot:[.8,0,0],s:.25}),arc(GR,{at:V(.35,.45,0),r:.6,rot:[-.8,0,0],s:.45,flip:-1}),hit(VI,V(X,.2,0),.4),hit(GR,V(X,.2,0),.6)]})],
 ['Chuva do Último Lance',X=>({m:['ergue',.1,1,1],p:Array.from({length:7},(_,i)=>{const x=X+Math.sin(i*2.1)*.35,z=Math.cos(i*3.7)*.35;return[shot(VI,V(x-.3,1.4,z),V(x,.04,z),.2+i*.11,.35,.17),ring(VI,{at:V(x,0,z),r:.22,s:.55+i*.11,d:.45})]}).flat()})]]],
['Elyndra',8,Math.PI/2,.65,[
 ['Lâmina de Marfim',X=>({m:['avanca',.1,.5,.12],p:[shot(IV,V(.3,.45,0),V(X,.2,0),.35,.4,.2)].concat([arc(IV,{at:V(.2,.5,0),r:.5,rot:F,s:.15,d:.35}),wave(IV,{from:V(.3,.45,0),to:V(X+.3,.25,0),r:.4,s:.35,d:.55}),hit(IV,V(X,.2,0),.75)])})],
 ['Dança do Véu',X=>({m:['gira',.1,1.1,1],p:[bHit('ice',V(.7,.35,.3),.35,.22,'hit1'),bHit(P.get(RO),V(-.6,.5,.4),.55,.22,'hit1'),bHit('ice',V(.5,.65,-.4),.75,.22,'hit1')].concat([0,1,2].map(i=>arc(i%2?RO:IV,{at:V(0,.25+i*.22,0),r:.85-i*.1,rot:[Math.PI/2+.12*(i-1),0,i*2],sweep:5.8,s:.15+i*.18,d:.6,w:.3})))})],
 ['Tempestade de Pétalas',X=>({m:['ergue',.1,1.2,1],p:[area(RO,X,.1,.35,1.1)].concat([burst(RO,{at:V(X,0,0),n:160,v:.45,g:1,size:.05,d:1.5,mode:'spin'}),ring(RO,{at:V(X,0,0),r:.6,s:.1}),ring(RO,{at:V(X,0,0),r:.6,s:.7})])})],
 ['Espinhos Pálidos',X=>({m:['firma',.1,1,1],p:[spikes(['#a9d4ff'],{pts:line(.35,X+.25,11,.08),h:.38,r:.05,s:.2,d:1.2}),ring(IV,{at:V(.3,0,0),r:.4,s:.15}),hit(IV,V(X,.2,0),.65)]})],
 ['Raio de Marfim',X=>({m:['firma',.3,1.2,1],p:[cast(IV,V(.28,.55,0),.42,.08)].concat([burst(IV,{at:V(.28,.55,0),v:.45,size:.045,mode:'in',d:.45}),beam(IV,{from:V(.28,.55,0),to:V(X+.5,.02,0),r:.07,s:.42,d:.85}),ring(IV,{at:V(X+.4,0,0),r:.45,s:.55}),hit(IV,V(X+.2,.12,0),.6)])})]]],
['Stonebound Sentinel',7,Math.PI/2,.65,[
 ['Punho Sísmico',X=>({m:['avanca',.25,.8,.22],p:[big(ST,V(X,.12,0),.35)].concat([ring(ST,{at:V(X,0,0),r:.8,s:.45}),dust(V(X,0,0),.45,1.2),burst(ST,{at:V(X,.05,0),v:.7,g:.8,size:.05,s:.45,seed:21})])})],
 ['Estacas de Pedra',X=>({m:['firma',.1,1,1],p:[hit(ST,V(X,.15,0),.6)].concat([spikes(ST,{pts:line(.4,X+.3,10,.1),h:.45,r:.09,s:.2,d:1.3,solid:'#7d7468',step:.05}),dust(V(.5,0,0),.25),dust(V(X,0,0),.55)])})],
 ['Arremesso de Rocha',X=>({m:['avanca',.1,.6,.12],p:[rock(['#7d7468'],{from:V(.25,.75,0),to:V(X,.1,0),r:.16,s:.25,d:.6,arcH:.3}),ring(ST,{at:V(X,0,0),r:.6,s:.85}),dust(V(X,0,0),.85,1.2),hit(ST,V(X,.1,0),.85,1.2)]})],
 ['Baluarte de Ferro',X=>({m:['firma',.1,1.4,1],p:[area(AM,0,.3,.6,.9)].concat([spikes(ST,{pts:circ(0,.62,14),h:.5,r:.1,s:.1,d:1.5,solid:'#6d6a68',step:.02}),dome(AM,{at:V(0,.45,0),r:.7,grow:0,hold:1,s:.3,d:1.2})])})],
 ['Terremoto',X=>({m:['pula',.05,.5,.25],p:[big(ST,V(0,.1,0),.4,.45)].concat([0,1,2].map(i=>ring(ST,{at:V(0,0,0),r:.8+i*.4,s:.5+i*.16,d:.8})).concat([dust(V(0,0,0),.5,1.6),spikes(ST,{pts:circ(0,.9,12),h:.25,r:.07,s:.6,d:.9,solid:'#7d7468',step:.01})]))})]]],
['Draevyra',20,Math.PI/2,.6,[
 ['Corte Escarlate',X=>({m:['avanca',.2,.75,.2],p:[flame(RD,V(X,.05,0),.6,.18,.5)].concat([arc(RD,{at:V(.15,.5,0),r:.85,rot:[.25,0,0],sweep:3.2,s:.3,d:.55,w:.5}),ring(RD,{at:V(X,0,0),r:.5,s:.55}),hit(RD,V(X,.12,0),.55,1.2)])})],
 ['Juramento de Sangue',X=>({m:['ergue',.1,1.2,1],p:[area(RD,X,.4,.42,1)].concat([sigil(BL,{at:V(X,0,0),r:.6,d:1.8}),...Array.from({length:6},(_,i)=>pillar(RD,{at:V(X+Math.cos(i*1.047)*.42,0,Math.sin(i*1.047)*.42),r:.06,h:1.1,s:.4+i*.09,d:.7})),pillar(RD,{at:V(X,0,0),r:.26,h:2,s:1,d:.7}),burst(RD,{at:V(X,0,0),n:120,v:.5,g:1,size:.035,d:1.7,mode:'spin'})])})],
 ['Lanças Carmesim',X=>({m:['ergue',.1,1,1],p:[hit(RD,V(X+.2,.1,.2),.55,.8),hit(RD,V(X-.25,.1,-.2),.8,.8),hit(RD,V(X,.1,.1),1.1,.8)].concat(Array.from({length:9},(_,i)=>{const x=X+Math.sin(i*2.4)*.4,z=Math.cos(i*4.1)*.4;return[lance(RD,{from:V(x-.4,1.5,z),to:V(x,.18,z),l:.42,r:.022,s:.2+i*.09,d:.28,hold:.6}),ring(RD,{at:V(x,0,z),r:.2,s:.48+i*.09,d:.4})]}).flat())})],
 ['Marcha das Lâminas',X=>({m:['gira',.1,.9,1],p:[shot(RD,V(.3,.4,0),V(X+.2,.12,0),.3,.45,.2)].concat([0,1,2].flatMap(i=>[wave(RD,{from:V(.3,.25+i*.12,0),to:V(X+.4,.15+i*.08,0),r:.42+i*.08,s:.2+i*.22,d:.6,tilt:(i-1)*.35}),hit(RD,V(X,.15,0),.65+i*.22,.8)]))})],
 ['Execução do Pacto',X=>({m:['pula',.1,.75,.5],p:[big(RD,V(X,.15,0),.65,.45),flame(RD,V(X-.25,.05,.2),.95,.17,.5),flame(RD,V(X+.25,.05,.2),1,.17,.5)].concat([burst(RD,{at:V(0,.5,0),v:.8,size:.05,mode:'in',d:.5}),arc(RD,{at:V(.35,.5,0),r:.95,sweep:3.4,rot:[0,0,0],s:.6,d:.5,w:.55,flip:-1}),pillar(RD,{at:V(X,0,0),r:.2,h:2,s:.8,d:.7}),ring(RD,{at:V(X,0,0),r:1.1,s:.8,d:.9}),ring(BL,{at:V(X,0,0),r:.7,s:.95}),spikes(['#a1001f'],{pts:circ(X,.5,12),h:.4,r:.05,s:.85,d:1,step:.01}),...[0,1,2].map(i=>bolt(RD,{from:V(X,1.5,0),to:V(X+(i-1)*.5,0,.3*(i-1)),s:.8+i*.08,seed:i+1,r:.008}))])})]]],
['Urso',5,0,1.15,[
 ['Patada Dupla',X=>({m:['avanca',.15,.7,.25],p:[-1,0,1].flatMap(i=>[arc(AM,{at:V(.6+i*.09,.45,0),r:.55,rot:[.7,0,0],s:.25+.02*i+.02,d:.4,w:.14}),arc(AM,{at:V(.6+i*.09,.45,0),r:.55,rot:[-.7,0,0],s:.55+.02*i,d:.4,w:.14,flip:-1})]).concat([hit(AM,V(X,.2,0),.4),hit(AM,V(X,.2,0),.7)])})],
 ['Mordida Feroz',X=>({m:['avanca',.2,.6,.3],p:[arc(RD,{at:V(X-.35,.35,0),r:.42,sweep:1.6,rot:[0,0,.55],s:.3,d:.35}),arc(RD,{at:V(X-.35,.25,0),r:.42,sweep:1.6,rot:[0,0,-.55],s:.3,d:.35,flip:-1}),hit(RD,V(X,.2,0),.45)]})],
 ['Pisão da Montanha',X=>({m:['empina',.1,.65,.5],p:[big(ST,V(.7,.12,0),.45,.42)].concat([ring(ST,{at:V(.6,0,0),r:1.3,s:.6,d:.8}),ring(ST,{at:V(.6,0,0),r:.9,s:.75}),dust(V(.6,0,0),.6,1.5),spikes(ST,{pts:line(.8,X+.3,8,.2),h:.3,r:.08,s:.65,d:.9,solid:'#7d7468',step:.03})])})],
 ['Rugido',X=>({m:['treme',.2,1.2,1],p:[hit(AM,V(.95,.7,0),.3,1.3),hit(AM,V(.95,.7,0),.75,1.3),cast(AM,V(.9,.7,0),.3,.18)].concat([0,1,2,3].map(i=>dome(AM,{at:V(.9,.7,0),r:.5+i*.2,s:.2+i*.2,d:.7})).concat([dust(V(1,0,0),.4)]))})],
 ['Investida Selvagem',X=>({m:['investe',.15,.9,.8],p:[flame(AM,V(X,.05,0),.65,.2,.45)].concat([dust(V(-.4,0,0),.15,1.2),dust(V(0,0,0),.35,1.2),dust(V(.5,0,0),.5,1.2),ring(AM,{at:V(X,0,0),r:.8,s:.6}),hit(AM,V(X,.25,0),.6,1.4)])})]]],
['Lobo negro',5,Math.PI/2,1.1,[
 ['Garras Sombrias',X=>({m:['avanca',.15,.6,.25],p:[-1,0,1].map(i=>arc(SH,{at:V(.6+i*.09,.4,0),r:.52,rot:[.6,0,0],s:.27+.02*i,d:.4,w:.13})).concat([hit(SH,V(X,.2,0),.45)])})],
 ['Mordida Gelada',X=>({m:['avanca',.2,.6,.3],p:[arc(IV,{at:V(X-.35,.35,0),r:.42,sweep:1.6,rot:[0,0,.55],s:.3,d:.35}),arc(IV,{at:V(X-.35,.25,0),r:.42,sweep:1.6,rot:[0,0,-.55],s:.3,d:.35,flip:-1}),spikes(['#8fd0ff'],{pts:circ(X,.2,8),h:.28,r:.05,s:.45,d:.9,step:.01}),hit(IV,V(X,.2,0),.45)]})],
 ['Uivo da Matilha',X=>({m:['treme',.2,1.3,.5],p:[area(SH,0,.15,.75,1),cast(SH,V(.75,.95,0),.3,.08,V(.6,1,0))].concat([0,1,2].map(i=>dome(SH,{at:V(.7,.85,0),r:.6+i*.3,s:.2+i*.25,d:.8})).concat([sigil(SH,{at:V(0,0,0),r:1,d:1.5}),burst(SH,{at:V(0,0,0),n:90,v:.9,g:1,size:.05,d:1.5,mode:'spin'})]))})],
 ['Bote',X=>({m:['salta',.15,.75,.7],p:[dust(V(-.2,0,0),.15),arc(SH,{at:V(X-.3,.4,0),r:.5,rot:[0,0,0],s:.55,d:.35,flip:-1}),ring(SH,{at:V(X,0,0),r:.7,s:.65}),hit(SH,V(X,.2,0),.65,1.2)]})],
 ['Fúria Lunar',X=>({m:['avanca',.1,1.2,.2],p:[shot(SH,V(.75,.5,0),V(X+.1,.2,0),.9,.35,.24),big(SH,V(X,.2,0),1,.32)].concat([0,1,2,3].flatMap(i=>[wave(SH,{from:V(.7,.45,0),to:V(X+.4,.25,0),r:.32,s:.15+i*.2,d:.45,tilt:i%2?.9:-.9}),hit(SH,V(X,.2,0),.48+i*.2,.7)]))})]]]];
