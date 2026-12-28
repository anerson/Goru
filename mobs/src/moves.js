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


/* Bichos de quatro patas (os de duas usam os gestos de masmorra/gente.js). O bicho arma o golpe durante o aviso, solta de uma vez e recolhe
   devagar. As poses são unidas por uma curva só, que passa por elas sem parar, e molas por osso fazem o movimento correr da bacia à cabeça e à ponta da cauda. */
const G=Math.PI/180,lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),TAU=Math.PI*2;
const armado=c=>c===galope?bote[1][1]:c[1][1],Z=[0,0,0];
const mist=(A,B,k,s=1)=>{const o={};for(const n of new Set([...Object.keys(A),...Object.keys(B)])){const u=A[n]||Z,v=B[n]||Z;o[n]=[0,1,2].map(j=>u[j]*s+(v[j]-u[j]*s)*k)}return o};
const emRad=o=>{for(const n in o)o[n]=o[n].map(x=>x*G);return o};
// curva pelas poses: a velocidade em cada pose vem das vizinhas; no impacto ela é a do golpe, então o corpo passa do ponto e volta
function curva(c,p){let s=0;while(s<c.length-2&&p>c[s+1][0])s++;const o={},[a]=c[s],[b]=c[s+1],d=b-a,x=lim((p-a)/d),x2=x*x,x3=x2*x,h0=2*x3-3*x2+1,h1=x3-2*x2+x,h2=3*x2-2*x3,h3=x3-x2,v=(i,n)=>c[i][1][n]||Z;
  const m=(i,n,j)=>i<=0||i>=c.length-1||i===1?0:i===2?1.5*(v(2,n)[j]-v(1,n)[j])/(c[2][0]-c[1][0]):(v(i+1,n)[j]-v(i-1,n)[j])/(c[i+1][0]-c[i-1][0]);
  const nomes=new Set;for(let i=Math.max(0,s-1);i<=Math.min(c.length-1,s+2);i++)for(const n in c[i][1])nomes.add(n);for(const n of nomes)o[n]=[0,1,2].map(j=>h0*v(s,n)[j]+h1*d*m(s,n,j)+h2*v(s+1,n)[j]+h3*d*m(s+1,n,j));return o}
// carga: 0 a 1 durante o aviso (T < 0); depois T é o tempo do ataque, mv = [tipo, início, fim, força] e fim quando os efeitos acabam
export function golpe(i,n,T,mv,carga,fim){const c=MV[i][n],P=armado(c),laco=c===galope;
  if(T<0){const e=1-(1-lim(carga*1.4))**2.4;return emRad(mist({},P,e*(1+.14*carga)))}
  const larg=mv[2]-mv[1]+.45,t0=mv[1]-.1,u=c.length-2,L=c[u][0],tL=t0+L*larg,tF=Math.min(Math.max(fim-.1,tL+.3),tL+1.3);let p=(T-t0)/larg;
  if(T>tL)p=L+(1-L)*(T-tL)/(tF-tL);if(p>=1)return{};const k1=c[1][0];if(p<=k1)return emRad(laco?mist(P,c[1][1],sm(lim(p/k1)),1.14):mist({},P,1.14));
  return emRad(curva(c,p))}
const soma=(o,n,x,y,z)=>{const v=o[n]||Z;o[n]=[v[0]+x*G,v[1]+y*G,v[2]+z*G]};
// atordoado ou morrendo: joelhos cedem, tronco e cabeça caem
export function ceder(o,k){soma(o,'chest',0,4*k,-14*k);soma(o,'head',0,-8*k,-24*k);for(const l of['FN','FF','HN','HF']){soma(o,'thigh'+l,0,0,24*k);soma(o,'shin'+l,0,0,-46*k)}return o}
// parado: respira, troca o peso de perna e acompanha o jogador com a cabeça. olha = [lado, altura] em rad; maior respira mais devagar
export function vivo(t,o,h,olha,k=1){const w=lim(2.6*Math.sqrt(3/h),1,2.6),r=Math.sin(t*w),q=x=>Math.sin(t*w-x),s=Math.sin(t*w*.31),e=Math.max(0,Math.sin(t*.47)*Math.sin(t*.83+1)-.45)*2;
  soma(o,'hips',2*s*k,2.2*s*k,0);soma(o,'chest',-1.6*s*k,-3.2*s*k,1.8*r*k);soma(o,'head',3*e*Math.sin(t*2.3)*k,(5*Math.sin(t*.53)+9*e*Math.sin(t*1.9))*k,(-2*q(.5)-7*e)*k);
  soma(o,'tail',0,12*Math.sin(t*1.7)*k,3*r*k);soma(o,'tail2',0,11*Math.sin(t*1.7-.8)*k,0);soma(o,'tail3',0,10*Math.sin(t*1.7-1.6)*k,0);
  if(olha){soma(o,'chest',0,olha[0]*.4/G,0);soma(o,'head',0,olha[0]*.75/G,olha[1]/G)}return o}
// marcha: o pé apoiado recua em velocidade constante (não escorrega) e volta pelo ar com o joelho dobrado. f = ciclo de 0 a 1
export const MARCHA={5:[.36,.64],6:[.5,.5]};// abertura da perna (rad) e parte do ciclo com o pé no chão: o urso anda, o lobo trota
const FASE={5:{HN:0,FN:.25,HF:.5,FF:.75},6:{HN:0,FF:.04,HF:.5,FN:.54}};
// onde o pé está no ciclo: x de 1 (frente) a -1 (trás), altura de 0 a 1 e quanto a pata pende (rad)
export function pisar(l,f,i){const ap=MARCHA[i][1],u=(f-FASE[i][l]+1)%1,ar=(u-ap)/(1-ap);if(u<ap)return[1-2*u/ap,0,-.4*sm(lim((u/ap-.7)/.3))];
  const m=Math.max(-2.4,-2/ap*(1-ap)),a2=ar*ar,a3=a2*ar;return[(-2*a3+3*a2)*2-1+(2*a3-3*a2+ar)*m,Math.sin(Math.PI*ar**.85)**1.3,ar<.35?-.4-.5*sm(ar/.35):-.9*(1-sm((ar-.35)/.65))]}
export function marcha(o,f,k,i){const c=Math.cos(f*TAU)*k,s=Math.sin(f*TAU)*k,d=Math.sin(f*2*TAU)*k,trote=i>5?1:0;
  soma(o,'hips',(trote?2.5:4.5)*s,(trote?4:7)*c,1.5*d);soma(o,'chest',-(trote?3:5)*s,-(trote?8:13)*c,-3*k+3*d);soma(o,'head',2*s,(trote?4:8)*c,2*k-(trote?5:3)*Math.sin(f*2*TAU-.7)*k);
  soma(o,'tail',0,14*s,8*d);soma(o,'tail2',0,14*Math.sin(f*TAU-.9)*k,9*Math.sin(f*2*TAU-.9)*k);soma(o,'tail3',0,14*Math.sin(f*TAU-1.8)*k,10*Math.sin(f*2*TAU-1.8)*k);return o}
// divide tronco e cabeça entre as juntas novas, para a coluna curvar em vez de girar como uma peça
export function espalhar(o){const parte=(n,m,a,b)=>{const v=o[n];if(v){o[m]=v.map(x=>x*b);o[n]=v.map(x=>x*a)}};parte('chest','torax',.55,.6);parte('head','cranio',.62,.5);return o}
// molas: [Hz, amortecimento] por parte do corpo; est guarda posição e velocidade de cada osso
const MOLA=[[/^hips/,5.5,.8],[/^chest/,4.8,.62],[/^torax/,4.1,.58],[/^head/,3.5,.56],[/^cranio/,2.9,.5],[/^tail$/,2,.42],[/^tail2/,1.7,.36],[/^tail3/,1.45,.32],[/^thigh/,6.5,.8],[/^shin/,5.6,.7],[/^pe/,5,.6],[/^raiz/,7,.8]];const achada={};
export function molas(est,alvo,nomes,dt,r=1){const n=Math.max(1,Math.ceil(dt*90)),h=dt/n;
  for(const k of nomes){const[,f,z]=achada[k]||=MOLA.find(m=>m[0].test(k)),w=f*TAU*r,a=alvo[k]||Z,e=est[k]||=[a[0],a[1],a[2],0,0,0];for(let q=0;q<n;q++)for(let j=0;j<3;j++){e[j+3]=(e[j+3]+w*w*h*(a[j]-e[j]))/(1+2*z*w*h);e[j]+=e[j+3]*h}}return est}
