// Movimentos do esqueleto. Mob olha para +x: z+ levanta braco/recua tronco, z- inclina para frente. Graus.
const n4={};
const corte=[[0,n4],[.2,{chest:[0,-26,12],head:[0,14,-4],armN:[-12,0,62],foreN:[0,0,34],armF:[0,0,-20],thighN:[0,0,20],shinN:[0,0,-22],thighF:[0,0,-8]}],[.36,{hips:[0,6,-5],chest:[0,30,-18],head:[0,-14,8],armN:[0,10,-8],foreN:[0,0,6],armF:[0,0,-34],foreF:[0,0,14],thighN:[0,0,26],shinN:[0,0,-20],thighF:[0,0,-20],shinF:[0,0,-8]}],[.55,{hips:[0,6,-5],chest:[0,34,-20],head:[0,-16,9],armN:[0,12,-14],armF:[0,0,-30],thighN:[0,0,26],shinN:[0,0,-20],thighF:[0,0,-20],shinF:[0,0,-8]}],[1,n4]];
const estocada=[[0,n4],[.2,{chest:[0,-24,6],head:[0,16,0],armN:[0,0,-32],foreN:[0,0,46],thighN:[0,0,10],shinN:[0,0,-20],thighF:[0,0,-10],shinF:[0,0,-10]}],[.34,{hips:[0,5,-6],chest:[0,26,-14],head:[0,-14,10],armN:[0,0,46],foreN:[0,0,12],armF:[0,0,-38],thighN:[0,0,32],shinN:[0,0,-28],thighF:[0,0,-26]}],[.6,{hips:[0,5,-6],chest:[0,26,-14],head:[0,-14,10],armN:[0,0,44],foreN:[0,0,12],armF:[0,0,-38],thighN:[0,0,32],shinN:[0,0,-28],thighF:[0,0,-26]}],[1,n4]];
const invoca=[[0,n4],[.25,{chest:[0,0,11],head:[0,0,10],armN:[-14,0,66],foreN:[0,0,22],armF:[14,0,56],foreF:[0,0,22]}],[.48,{chest:[0,0,13],head:[0,0,12],armN:[-16,0,70],foreN:[0,0,24],armF:[16,0,60],foreF:[0,0,24]}],[.6,{hips:[0,0,-4],chest:[0,8,-16],head:[0,0,6],armN:[0,0,14],foreN:[0,0,8],armF:[0,0,10],thighN:[0,0,12],shinN:[0,0,-22],thighF:[0,0,6],shinF:[0,0,-20]}],[.75,{chest:[0,8,-14],armN:[0,0,10],armF:[0,0,8]}],[1,n4]];
const guarda=[[0,n4],[.18,{hips:[0,0,-3],chest:[0,10,-9],head:[0,-8,7],armN:[0,18,34],foreN:[0,0,46],armF:[0,-18,32],foreF:[0,0,46],thighN:[0,0,20],shinN:[0,0,-34],thighF:[0,0,-6],shinF:[0,0,-18]}],[.75,{hips:[0,0,-4],chest:[0,10,-11],head:[0,-8,8],armN:[0,18,36],foreN:[0,0,48],armF:[0,-18,34],foreF:[0,0,48],thighN:[0,0,20],shinN:[0,0,-34],thighF:[0,0,-6],shinF:[0,0,-18]}],[1,n4]];
const soco=[[0,n4],[.24,{chest:[0,0,15],head:[0,0,8],armN:[-10,0,72],foreN:[0,0,26],armF:[10,0,66],foreF:[0,0,24]}],[.38,{hips:[0,0,-9],chest:[0,0,-28],head:[0,0,14],armN:[0,0,26],foreN:[0,0,6],armF:[0,0,24],foreF:[0,0,6],thighN:[0,0,28],shinN:[0,0,-38],thighF:[0,0,16],shinF:[0,0,-34]}],[.62,{hips:[0,0,-9],chest:[0,0,-26],head:[0,0,13],armN:[0,0,24],armF:[0,0,22],thighN:[0,0,28],shinN:[0,0,-38],thighF:[0,0,16],shinF:[0,0,-34]}],[1,n4]];
const arremesso=[[0,n4],[.22,{chest:[0,-32,12],head:[0,18,0],armN:[-16,0,-34],foreN:[0,0,40],armF:[0,0,34],thighF:[0,0,-14],thighN:[0,0,12]}],[.36,{chest:[0,34,-16],head:[0,-16,8],armN:[0,0,64],foreN:[0,0,6],armF:[0,0,-28],thighN:[0,0,24],shinN:[0,0,-20],thighF:[0,0,-18]}],[.55,{chest:[0,36,-20],head:[0,-16,10],armN:[0,0,30],armF:[0,0,-28],thighN:[0,0,24],shinN:[0,0,-20],thighF:[0,0,-18]}],[1,n4]];
const giro=[[0,n4],[.18,{chest:[0,-24,0],armN:[-38,0,0],armF:[38,0,0]}],[.5,{chest:[0,18,-6],armN:[-52,0,16],foreN:[-8,0,10],armF:[52,0,16],foreF:[8,0,10],thighN:[0,0,14],shinN:[0,0,-26]}],[.8,{chest:[0,16,-4],armN:[-46,0,10],armF:[46,0,10]}],[1,n4]];
const duplo=[[0,n4],corte[1].slice(),[.32,corte[2][1]],[.48,{chest:[0,34,8],head:[0,-10,-4],armN:[0,14,52],foreN:[0,0,28],armF:[0,0,-20],thighN:[0,0,16],shinN:[0,0,-16]}],[.62,{hips:[0,-5,-5],chest:[0,-26,-16],head:[0,12,8],armN:[-24,-10,0],foreN:[0,0,4],armF:[0,0,20],thighF:[0,0,22],shinF:[0,0,-18],thighN:[0,0,-16]}],[1,n4]];
const alt=(a,b)=>[[0,n4],...Array.from({length:7},(_,i)=>[.1+i*.11,i%2?a:b]),[1,n4]];
const corre=alt({hips:[0,8,-4],chest:[0,-10,-16],head:[0,4,12],armN:[0,0,-34],foreN:[0,0,24],armF:[0,0,34],foreF:[0,0,24],thighN:[0,0,36],shinN:[0,0,-26],thighF:[0,0,-28],shinF:[0,0,-34]},{hips:[0,-8,-4],chest:[0,12,-18],head:[0,-6,12],armN:[0,0,34],foreN:[0,0,24],armF:[0,0,-34],foreF:[0,0,24],thighN:[0,0,-28],shinN:[0,0,-34],thighF:[0,0,36],shinF:[0,0,-26]});
const galope=alt({chest:[0,0,7],head:[0,0,6],tail:[0,0,-14],thighFN:[0,0,36],thighFF:[0,0,28],shinFN:[0,0,-6],shinFF:[0,0,-12],thighHN:[0,0,-30],thighHF:[0,0,-24],shinHN:[0,0,-8]},{chest:[0,0,-8],head:[0,0,-4],tail:[0,0,12],thighFN:[0,0,-28],thighFF:[0,0,-22],shinFN:[0,0,-34],shinFF:[0,0,-28],thighHN:[0,0,32],thighHF:[0,0,26],shinHN:[0,0,-14],shinHF:[0,0,-14]});
const gA={chest:[0,-7,9],head:[0,10,4],thighFN:[0,0,-22],shinFN:[0,0,-46],thighHN:[0,0,8]},gB={chest:[0,9,2],head:[0,-10,-8],thighFN:[0,0,48],shinFN:[0,0,4],thighHN:[0,0,-12]},gC={chest:[0,8,-7],head:[0,-6,-8],thighFN:[0,0,14],shinFN:[0,0,-6]};
const fl=o=>Object.fromEntries(Object.entries(o).map(([k,[x,y,z]])=>[k.replace(/F([NF])$/,(_,c)=>'F'+(c=='N'?'F':'N')),[x,-y,z]]));
const garra=[[0,n4],[.2,gA],[.36,gB],[.52,gC],[1,n4]],garra2=[[0,n4],[.14,gA],[.27,gB],[.38,gC],[.48,fl(gA)],[.6,fl(gB)],[.74,fl(gC)],[1,n4]];
const mordida=[[0,n4],[.2,{chest:[0,0,-5],head:[0,-12,20],thighFN:[0,0,12],shinFN:[0,0,-24],thighFF:[0,0,12],shinFF:[0,0,-24]}],[.34,{chest:[0,0,-6],head:[0,0,-20],thighHN:[0,0,-16],thighHF:[0,0,-16]}],[.46,{head:[0,18,-14]}],[.56,{head:[0,-18,-14]}],[.68,{head:[0,14,-10]}],[1,n4]];
const empina=[[0,n4],[.3,{chest:[0,0,12],head:[0,0,10],thighFN:[0,0,34],shinFN:[0,0,-50],thighFF:[0,0,26],shinFF:[0,0,-46],thighHN:[0,0,-14],thighHF:[0,0,-14]}],[.48,{chest:[0,0,-9],head:[0,0,-10],thighFN:[0,0,16],shinFN:[0,0,-6],thighFF:[0,0,16],shinFF:[0,0,-6],thighHN:[0,0,-8]}],[.65,{chest:[0,0,-6],head:[0,0,-6]}],[1,n4]];
const rugido=[[0,n4],[.2,{chest:[0,0,-5],head:[0,0,-14]}],[.35,{chest:[0,0,7],head:[0,0,24]}],[.5,{chest:[0,0,7],head:[0,12,26]}],[.66,{chest:[0,0,7],head:[0,-12,26]}],[.8,{chest:[0,0,6],head:[0,0,22]}],[1,n4]];
const uivo=[[0,n4],[.25,{chest:[0,0,5],head:[0,0,34],tail:[0,0,-22]}],[.8,{chest:[0,0,6],head:[0,0,38],tail:[0,0,-26]}],[1,n4]];
const bote=[[0,n4],[.18,{chest:[0,0,-6],head:[0,0,8],tail:[0,0,-10],thighHN:[0,0,24],shinHN:[0,0,-36],thighHF:[0,0,24],shinHF:[0,0,-36],thighFN:[0,0,14],shinFN:[0,0,-26],thighFF:[0,0,14],shinFF:[0,0,-26]}],[.38,{chest:[0,0,6],head:[0,0,4],tail:[0,0,-20],thighFN:[0,0,46],thighFF:[0,0,38],shinFN:[0,0,-6],thighHN:[0,0,-42],thighHF:[0,0,-36],shinHN:[0,0,-8]}],[.62,{chest:[0,0,-8],head:[0,0,-16],thighFN:[0,0,18],shinFN:[0,0,-20],thighFF:[0,0,18],shinFF:[0,0,-20],thighHN:[0,0,20]}],[1,n4]];
export const MV=[[corte,estocada,guarda,invoca,corre],[arremesso,guarda,invoca,duplo,invoca],[corte,giro,invoca,soco,estocada],[soco,soco,arremesso,guarda,soco],[corte,invoca,invoca,duplo,soco],[garra2,mordida,empina,rugido,galope],[garra,mordida,uivo,bote,garra2]];
export const AMP=[.72,.5,.65,.45,.8,1,1];// so os bracos
const sm=x=>x*x*(3-2*x);
export function pose(clip,p,amp=1){const o={};if(!(p>0&&p<1))return o;let i=0;while(i<clip.length-2&&p>clip[i+1][0])i++;const[a,A]=clip[i],[b,B]=clip[i+1],k=sm((p-a)/(b-a));for(const n of new Set([...Object.keys(A),...Object.keys(B)])){const u=A[n]||[0,0,0],v=B[n]||[0,0,0];o[n]=[0,1,2].map(j=>(u[j]+(v[j]-u[j])*k)*(/^(arm|fore|hand)/.test(n)?amp:1)*Math.PI/180)}return o}
export function idle(t,o){const s=Math.sin(t*2.2),c=Math.cos(t*1.7),D=Math.PI/180,add=(n,z,y=0)=>{o[n]??=[0,0,0];o[n]=[o[n][0],o[n][1]+y*D,o[n][2]+z*D]};add('chest',s*1.3);add('head',-s*1.2,c*2);add('armN',s*2);add('armF',-s*2);add('tail',s*3,c*11);return o}


/* Peso: o mob arma o golpe durante o aviso, solta de uma vez e recolhe devagar. Molas por osso fazem braço, mão, cabeça
   e cauda chegarem depois do tronco e passarem um pouco do ponto, em vez de todos pararem juntos em cada pose. */
const G=Math.PI/180,lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),TAU=Math.PI*2;
const CORRE_P={hips:[0,0,-10],chest:[0,-14,-14],head:[0,10,16],armN:[0,0,-38],foreN:[0,0,30],armF:[0,0,-30],foreF:[0,0,26],thighN:[0,0,34],shinN:[0,0,-52],thighF:[0,0,12],shinF:[0,0,-40]};
const armado=c=>c===corre?CORRE_P:c===galope?bote[1][1]:c[1][1];
const mist=(A,B,k,s=1)=>{const o={};for(const n of new Set([...Object.keys(A),...Object.keys(B)])){const u=A[n]||[0,0,0],v=B[n]||[0,0,0];o[n]=[0,1,2].map(j=>u[j]*s+(v[j]-u[j]*s)*k)}return o};
const emRad=(o,amp)=>{for(const n in o){const a=(/^(arm|fore|hand)/.test(n)?amp:1)*G;o[n]=o[n].map(x=>x*a)}return o};
// carga: 0 a 1 durante o aviso (T < 0); depois T é o tempo do ataque, mv = [tipo, início, fim, força] e fim quando os efeitos acabam
export function golpe(i,n,T,mv,carga,fim){const c=MV[i][n],P=armado(c),laco=c===corre||c===galope;
  if(T<0){const e=1-(1-lim(carga*1.7))**3;return emRad(mist({},P,e*(1+.14*carga)),AMP[i])}
  const larg=mv[2]-mv[1]+.45,t0=mv[1]-.1,u=c.length-2,L=c[u][0],tL=t0+L*larg,tF=Math.min(Math.max(fim-.1,tL+.3),tL+1.3);let p=(T-t0)/larg;
  if(T>tL)p=L+(1-L)*(T-tL)/(tF-tL);if(p>=1)return{};
  const k1=c[1][0];if(p<=k1)return emRad(laco?mist(P,c[1][1],sm(lim(p/k1)),1.14):mist({},P,1.14),AMP[i]);
  let s=1;while(s<u&&p>c[s+1][0])s++;const[a,A0]=c[s],[b,B0]=c[s+1],x=(p-a)/(b-a);
  return emRad(mist(A0,B0,s===1&&!laco?x**2.4:sm(x),s===1&&!laco?1.14:1),AMP[i])}
// grito da virada de fase: encolhe, abre o peito e os braços, e assenta
const GRITO=[[0,n4],[.26,{hips:[0,0,-6],chest:[0,0,-24],head:[0,0,-18],armN:[10,0,24],foreN:[0,0,44],armF:[-10,0,24],foreF:[0,0,44],thighN:[0,0,24],shinN:[0,0,-44],thighF:[0,0,14],shinF:[0,0,-36]}],[.46,{chest:[0,0,18],head:[0,0,24],armN:[-44,0,20],foreN:[0,0,10],armF:[44,0,20],foreF:[0,0,10],thighN:[0,0,14],shinN:[0,0,-10],thighF:[0,0,-14],shinF:[0,0,-8]}],[.8,{chest:[0,0,20],head:[0,0,27],armN:[-48,0,22],foreN:[0,0,12],armF:[48,0,22],foreF:[0,0,12],thighN:[0,0,14],shinN:[0,0,-10],thighF:[0,0,-14],shinF:[0,0,-8]}],[1,n4]];
export const grito=(p,amp)=>pose(GRITO,p,amp);
const soma=(o,n,x,y,z)=>{const v=o[n]||[0,0,0];o[n]=[v[0]+x*G,v[1]+y*G,v[2]+z*G]};
// atordoado ou morrendo: joelhos cedem, tronco e cabeça caem
export function ceder(o,k){soma(o,'chest',0,4*k,-20*k);soma(o,'head',0,-8*k,-22*k);soma(o,'armN',0,0,-10*k);soma(o,'armF',0,0,-14*k);for(const l of['N','F','FN','FF','HN','HF']){soma(o,'thigh'+l,0,0,24*k);soma(o,'shin'+l,0,0,-46*k)}return o}
// parado: respira, troca o peso de perna e acompanha o jogador com a cabeça. olha = [lado, altura] em rad; maior respira mais devagar
export function vivo(t,o,h,olha,k=1){const w=lim(2.6*Math.sqrt(3/h),1,2.6),r=Math.sin(t*w),q=x=>Math.sin(t*w-x),s=Math.sin(t*w*.31);
  soma(o,'hips',1.6*s*k,1.5*s*k,0);soma(o,'chest',-1.2*s*k,-2.2*s*k,2.4*r*k);soma(o,'head',0,0,-1.8*q(.5)*k);
  soma(o,'armN',-1.5*k-1.2*r*k,0,3*q(.7)*k);soma(o,'foreN',0,0,3*k+3*q(1.2)*k);soma(o,'handN',0,0,3*q(1.7)*k);soma(o,'armF',1.5*k+1.2*r*k,0,-2.6*q(.9)*k);soma(o,'foreF',0,0,3*k+2.6*q(1.4)*k);
  soma(o,'thighN',0,0,2.5*(1+s)*k);soma(o,'shinN',0,0,-5*(1+s)*k);soma(o,'thighF',0,0,2.5*(1-s)*k);soma(o,'shinF',0,0,-5*(1-s)*k);soma(o,'tail',0,12*Math.sin(t*1.7)*k,3*r*k);
  if(olha){soma(o,'chest',0,olha[0]*.3/G,0);soma(o,'head',0,olha[0]*.7/G,olha[1]/G)}return o}
// marcha: o pé apoiado recua em velocidade constante (não escorrega) e volta pelo ar com o joelho dobrado. f = ciclo de 0 a 1
export const MARCHA=[[.42,.6],[.42,.6],[.42,.6],[.4,.62],[.4,.62],[.42,.5],[.5,.5]];// abertura da perna (rad) e parte do ciclo com o pé no chão, por mob
const FASE={N:0,F:.5,HN:0,FF:.04,HF:.5,FN:.54};
// onde o pé está no ciclo: x de 1 (frente) a -1 (trás), alto de 0 a 1
export function pisar(l,f,i){const ap=MARCHA[i][1],u=(f+FASE[l]+1)%1,ar=(u-ap)/(1-ap);if(u<ap)return[1-2*u/ap,0];
  const m=-2/ap*(1-ap),a2=ar*ar,a3=a2*ar;return[(-2*a3+3*a2)*2-1+(a3-2*a2+ar)*m+(a3-a2)*m,Math.sin(Math.PI*ar)**1.3]}// sai e chega na velocidade do chão
export function marcha(o,f,k,i){const[ab,ap]=MARCHA[i],qd=i>4,c=Math.cos(f*TAU)*k,s=Math.sin(f*TAU)*k,d=Math.sin(f*2*TAU)*k,sa=Math.sin(ab);
  for(const l of qd?['HN','HF','FN','FF']:['N','F']){const u=(f+FASE[l]+1)%1,ar=(u-ap)/(1-ap),x=u<ap?1-2*u/ap:-Math.cos(Math.PI*ar),dobra=u<ap?0:Math.sin(Math.PI*ar)**.8;
    const v=o['thigh'+l]||[0,0,0],w=o['shin'+l]||[0,0,0],e=1-.7*k;o['thigh'+l]=[v[0],v[1],v[2]*e+(Math.asin(sa*x)+.3*dobra)*k];o['shin'+l]=[w[0],w[1],w[2]*e-(qd?.95:.85)*dobra*k]}
  if(qd){soma(o,'hips',2.5*s,4*c,1.5*d);soma(o,'chest',-3*s,-7*c,-4*k+3*d);soma(o,'head',1.5*s,4*c,2*k-4*d);soma(o,'tail',0,14*s,8*d)}
  else{soma(o,'hips',3*s,7*c,-3*k);soma(o,'chest',-4*s,-13*c,-5*k+1.5*d);soma(o,'head',2*s,6*c,5*k-1.5*d);soma(o,'armN',0,0,-20*c);soma(o,'foreN',0,0,(12*k-9*c));soma(o,'armF',0,0,20*c);soma(o,'foreF',0,0,(12*k+9*c))}return o}
// molas: [Hz, amortecimento] por parte do corpo; est guarda posição e velocidade de cada osso
const MOLA=[[/^hips/,5.5,.8],[/^chest/,4.6,.62],[/^head/,3.4,.6],[/^arm/,4.2,.6],[/^fore/,3.5,.56],[/^hand/,2.9,.52],[/^tail/,1.7,.4],[/^(thigh|shin)/,7,.9],[/^raiz/,7,.8]];const achada={};
export function molas(est,alvo,nomes,dt,r=1){const n=Math.max(1,Math.ceil(dt*90)),h=dt/n;
  for(const k of nomes){const[,f,z]=achada[k]||=MOLA.find(m=>m[0].test(k)),w=f*TAU*r,a=alvo[k]||[0,0,0],e=est[k]||=[a[0],a[1],a[2],0,0,0];for(let q=0;q<n;q++)for(let j=0;j<3;j++){e[j+3]=(e[j+3]+w*w*h*(a[j]-e[j]))/(1+2*z*w*h);e[j]+=e[j+3]*h}}return est}
