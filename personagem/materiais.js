// Materiais do personagem (pele, olhos, cabelo, sobrancelha), usados pelo criador e pelo jogo.
// A pele é pintada por pixel a partir de _BASE; não há textura. Recebe o THREE de quem chama: serve no 0.147 (ilha), 0.170 (criador) e 0.187 (masmorra).
export const ALTURA = { male: 170, female: 172 }, MARCA = { male: {eye:1.597, nose:1.566, mouth:1.533, chin:1.503}, female: {eye:1.618, nose:1.594, mouth:1.560, chin:1.530} };
export function criarMateriais(THREE) {
const antiga = THREE.ColorManagement?.enabled === undefined ? THREE.ColorManagement?.legacyMode !== false : !THREE.ColorManagement.enabled, cor = (c, v) => { c.set(v); return antiga ? c.convertSRGBToLinear() : c; };
const lashM = new THREE.MeshStandardMaterial({color:0x120c0a, roughness:.6, side:THREE.DoubleSide}), skinM = new THREE.MeshStandardMaterial({roughness:.5}), hairM = new THREE.MeshStandardMaterial({roughness:.5, vertexColors:true, side:THREE.DoubleSide}), browM = new THREE.MeshStandardMaterial({roughness:.7, vertexColors:true, side:THREE.DoubleSide});
// íris e pupila pintadas pela direção do olhar; a malha original não tem textura
const iris = {value:new THREE.Color()}, irisK = {value:1}, eyeC = {value:new THREE.Vector3()}, eyeR = {value:.0145}, eyeM = new THREE.MeshStandardMaterial({color:0xf4f1ec, roughness:.07});
eyeM.onBeforeCompile = s => {
  Object.assign(s.uniforms, {iris, eyeC, eyeR, irisK});
  s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vP;uniform vec3 iris;uniform vec3 eyeC;uniform float eyeR;uniform float irisK;').replace('#include <color_fragment>',
    `#include <color_fragment>
vec2 q = vec2(abs(vP.x) - eyeC.x, vP.y - eyeC.y); float e = length(q)/eyeR, r = e/irisK;
diffuseColor.rgb *= mix(vec3(1.), vec3(.80,.62,.58), smoothstep(.55,1.,e)*.75);
if (vP.z > eyeC.z) { float t = atan(q.y,q.x), fb = .5+.5*sin(t*37.+3.*sin(t*9.))*sin(t*23.+1.7), k = 1. - smoothstep(.41,.455,r);
  vec3 c = iris*(.55 + .75*fb*smoothstep(.16,.30,r)); c *= mix(1.5, .8, smoothstep(-.35,.35,q.y/eyeR)); c = mix(c, iris*1.5+.03, (1.-smoothstep(.02,.07,abs(r-.225)))*.45);
  c *= 1. - .78*smoothstep(.34,.43,r); c = mix(c, vec3(.006), 1. - smoothstep(.165,.195,r)); diffuseColor.rgb = mix(diffuseColor.rgb, c, k); }`);
};
/* pele: tudo pintado por pixel a partir de _BASE, a posição do ponto na malha-base. Por isso acompanha corpo, morphs e pose. */
const LIPS = {female:{up:[8.2,8.6,7.6,6.3,5.2,3.4,.2,-2], lo:[9.6,9.4,8.6,7.6,6.4,4.6,1.2,-2]}, male:{up:[4.9,5.3,5.1,4.7,4.0,2.6,.1,-2], lo:[8.4,8.2,7.7,6.8,5.5,3.6,.8,-2]}};   // borda dos lábios, mm, a cada 4 mm
const LIDS = {female:[18,5,.0044], male:[5.5,15,.009]}, EYEC = {female:[.029,-.0512,1.6175], male:[.0269,-.0469,1.597]};
const U = Object.fromEntries(Object.entries({uM:0, uChin:0, uMouth:0, uNose:0, uEye:new THREE.Vector3(), uLid:new THREE.Vector3(), uUp:Array(8).fill(0), uLo:Array(8).fill(0), uLip:new THREE.Color(), uShade:new THREE.Color(), uHair:new THREE.Color(), uA:new THREE.Vector4(), uB:new THREE.Vector4()}).map(([k,value]) => [k,{value}]));
function paintSkin(S) {
  const m = MARCA[S.sex], p = k => (S.paint[k] ?? 0)/100; U.uM.value = +(S.sex === 'male'); U.uChin.value = m.chin; U.uMouth.value = S.sex === 'male' ? 1.5335 : 1.56; U.uNose.value = S.sex === 'male' ? 1.561 : 1.589; U.uEye.value.set(...EYEC[S.sex]); U.uLid.value.set(...LIDS[S.sex]);
  U.uUp.value = LIPS[S.sex].up; U.uLo.value = LIPS[S.sex].lo; cor(U.uLip.value, S.lipcolor); cor(U.uShade.value, S.shadecolor); cor(U.uHair.value, S.haircolor); U.uA.value.set(p('freckle'), p('flush'), p('shine'), S.sex === 'male' ? p('beard') : 0); U.uB.value.set(p('lipstick'), p('shade'), p('liner'), p('blush'));
}
const GLSL = `varying float vU; varying vec3 vB; varying float vAO; uniform float uM,uChin,uMouth,uNose; uniform vec3 uEye,uLid,uLip,uShade,uHair; uniform float uUp[8],uLo[8]; uniform vec4 uA,uB;
float sCloth,sLip,sRough,sH;
float h31(ivec3 p){ uvec3 v = uvec3(p)*uvec3(1597334673u,3812015801u,2798796415u); uint n = (v.x^v.y^v.z)*1597334673u; n ^= n>>15; n *= 2246822519u; n ^= n>>13; return float(n)*(1./4294967295.); }
float vn(vec3 p){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f*f*(3.-2.*f); ivec2 o = ivec2(0,1);
  return mix(mix(mix(h31(i),h31(i+o.yxx),f.x),mix(h31(i+o.xyx),h31(i+o.yyx),f.x),f.y),mix(mix(h31(i+o.xxy),h31(i+o.yxy),f.x),mix(h31(i+o.xyy),h31(i+o.yyy),f.x),f.y),f.z); }
float g3(vec3 p, vec3 c, vec3 s){ p = (p-c)/s; return exp(-dot(p,p)); }
float dots(vec3 p, float dens, float r0, float r1){ ivec3 i = ivec3(floor(p)); float m = 0.; for (int x=-1;x<2;x++) for (int y=-1;y<2;y++) for (int z=-1;z<2;z++) { ivec3 c = i+ivec3(x,y,z); float a = h31(c); if (a > dens) continue;
  vec3 o = vec3(c)+.15+.7*vec3(h31(c+101),h31(c+211),h31(c+307)); float r = mix(r0,r1,h31(c+401)); m = max(m,(1.-smoothstep(r*.45,r,distance(p,o)))*(.45+.55*h31(c+503))); } return m; }`;
const SKINC = `{ vec3 b = vB, a = vec3(abs(b.x),b.y,b.z), c = diffuseColor.rgb; float px = length(fwidth(b)), near = 1.-smoothstep(.00022,.0009,px), aa = fwidth(vU)+1e-5; sCloth = smoothstep(.5-aa,.5+aa,vU);
  float lum = dot(c,vec3(.3,.6,.1)), front = 1.-smoothstep(-.02,.03,b.y), face = front*smoothstep(uChin-.012,uChin+.01,b.z); vec3 red = c*mix(vec3(1.10,.66,.60),vec3(1.12,.80,.76),smoothstep(.05,.35,lum));
  float n1 = vn(b*42.), n2 = vn(b*118.+7.), n3 = vn(b*430.+3.); c *= 1.+(n1-.5)*.10+(n2-.5)*.09+(n3-.5)*.07*near; 
  float hot = .55*g3(a,vec3(.045,-.045,uNose+.002),vec3(.017,.03,.016)) + .6*g3(a,vec3(0.,-.09,uNose),vec3(.015,.022,.011)) + .30*g3(a,vec3(0.,-.07,uChin+.006),vec3(.02,.03,.012)) + .5*smoothstep(.066,.076,a.x)*step(uChin,b.z)*(1.-smoothstep(uEye.z+.02,uEye.z+.04,b.z));
  c = mix(c,red,clamp(hot*(.55+uA.y*1.1)+n2*.12+uA.y*.25*face*n1,0.,.95));
  vec3 e = a-uEye; float dist = length(e), az = degrees(atan(e.x,-e.y)), el = degrees(atan(e.z,length(e.xy))), lid = uLid.x-uLid.z*(az-uLid.y)*(az-uLid.y), eyeR = 1.-smoothstep(.0185,.026,dist);
  c = mix(c,c*vec3(.86,.76,.79),.55*eyeR*smoothstep(-52.,-34.,el)*(1.-smoothstep(-26.,-18.,el)));   // olheira leve
  c = mix(c,red*.93,.45*eyeR*smoothstep(lid-2.,lid+3.,el)*(1.-smoothstep(lid+14.,lid+30.,el)));
  if (uA.x > 0. && face > 0.) { float z = clamp(g3(a,vec3(.036,-.055,uNose+.012),vec3(.026,.04,.015))+.85*g3(a,vec3(0.,-.085,uNose+.012),vec3(.013,.04,.018))+.3*face,0.,1.); float f = max(dots(b*270.,.16+.34*uA.x,.22,.62),.7*dots(b*430.+9.,.10+.3*uA.x,.2,.55)); c = mix(c,c*mix(vec3(.62,.44,.34),vec3(.55,.42,.36),smoothstep(.1,.5,lum)),f*z*(.35+.65*uA.x)*(1.-eyeR)); }
  if (uB.w > 0.) c = mix(c,mix(c,vec3(.74,.17,.17),.42),uB.w*g3(a,vec3(.050,-.040,uNose+.010),vec3(.018,.035,.015)));
  if (uB.y > 0.) c = mix(c,uShade*(.75+.5*n2),uB.y*.85*smoothstep(lid-3.,lid+1.,el)*(1.-smoothstep(lid+14.,lid+36.,el))*(1.-smoothstep(.0195,.027,dist))*(1.-smoothstep(58.,78.,az)));
  float hx = a.x*250., t = fract(hx); int i = int(min(hx,6.)); float up = mix(uUp[i],uUp[i+1],t), lo = mix(uLo[i],uLo[i+1],t), h = (b.z-uMouth)*1000., sd = min(up-h,h+lo); if (hx > 6.9) sd = -3.;
  sLip = smoothstep(-.55,.55,sd)*(1.-smoothstep(-.045,-.03,b.y)); float line = vn(vec3(b.x*1500.,b.z*170.,4.));
  vec3 lipN = mix(c*vec3(.86,.55,.54),c*vec3(.98,.72,.70),smoothstep(.02,.2,lum)*.4); c = mix(c,lipN*(.93+.14*line),sLip*.85); c = mix(c,uLip*(.88+.2*line),sLip*uB.x*.92); c *= 1.-.45*sLip*exp(-h*h*1.6);
  if (uA.w > 0.) { float jaw = smoothstep(.0,.012,mix(uMouth+.012,uEye.z-.012,smoothstep(.030,.066,a.x))-b.z)*smoothstep(uChin-.050,uChin-.018,b.z)*(1.-smoothstep(.012,.03,b.y)); jaw *= (1.-smoothstep(-.8,.4,sd))*(1.-.55*g3(a,vec3(0.,b.y,uMouth-.0125),vec3(.006,1.,.003))) * (.8+.4*n1); jaw = clamp(jaw,0.,1.);
    float st = smoothstep(.52,.80,vn(b*vec3(1500.,1500.,900.)))*near; vec3 hair = uHair*.45+vec3(.012,.012,.016); c = mix(c,hair,jaw*uA.w*(.34+.5*st)); }
  c = mix(c,vec3(.012,.009,.009),clamp((.30+uB.z)*smoothstep(lid-7.,lid-2.,el)*(1.-smoothstep(lid+1.+uB.z*3.,lid+3.5+uB.z*(4.+max(az,0.)*.07),el))*(1.-smoothstep(.0175,.0195,dist)),0.,.93));
  float tz = g3(a,vec3(0.,-.085,uNose+.012),vec3(.013,.05,.03))+.7*g3(a,vec3(0.,-.07,uEye.z+.05),vec3(.04,.04,.02))+.5*g3(a,vec3(.045,-.045,uEye.z-.020),vec3(.014,.03,.01));
  sRough = .62-.10*tz+(n3-.5)*.12*near-uA.z*(.16+.12*tz); sRough = mix(sRough,.36-.08*uB.x,sLip); sH = near*((vn(b*1250.)*.6+vn(b*700.+5.)*.8)*.000055*(1.-sLip)+line*.00016*sLip);
  diffuseColor.rgb = mix(c,vec3(.10,.115,.15)*(1.+.9*(1.-smoothstep(.55,.57,vU))),sCloth); sRough = mix(sRough,.85,sCloth); sH *= 1.-sCloth; }`;
skinM.onBeforeCompile = s => {
  Object.assign(s.uniforms, U); const rep = (k,v) => { s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, v); };
  s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nattribute float _under; attribute vec3 _base; attribute float _ao; varying float vU; varying vec3 vB; varying float vAO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvU = _under; vB = _base; vAO = _ao; transformed += objectNormal*.0022*smoothstep(.5,.54,_under);');
  rep('common','#include <common>\n'+GLSL); rep('color_fragment','#include <color_fragment>\n'+SKINC); rep('roughnessmap_fragment','float roughnessFactor = clamp(sRough,.2,1.);');
  rep('normal_fragment_maps',`#include <normal_fragment_maps>
{ vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp), R1 = cross(sy,normal), R2 = cross(normal,sx); float det = dot(sx,R1); vec3 g = sign(det)*(dFdx(sH)*R1+dFdy(sH)*R2); if (abs(det) > 1e-14) normal = normalize(abs(det)*normal-g); }`);
  // luz que atravessa a pele: a passagem para a sombra fica avermelhada
  rep('lights_physical_pars_fragment', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );','float nl = saturate(dot(' + (/geometryNormal/.test(THREE.ShaderChunk.lights_physical_pars_fragment) ? 'geometryNormal' : 'geometry.normal') + ',directLight.direction)), bd = smoothstep(0.,.22,nl)*(1.-smoothstep(.22,.62,nl)); reflectedLight.directDiffuse += (irradiance + (1.-sCloth)*bd*vec3(.13,.028,.012)*directLight.color) * BRDF_Lambert( material.diffuseColor );'));
  rep('aomap_fragment','{ float o = mix(1.,vAO,.9); vec3 k = pow(vec3(o),mix(vec3(.8,1.1,1.15),vec3(1.),sCloth)); reflectedLight.indirectDiffuse *= k; reflectedLight.indirectSpecular *= .6*o*o; reflectedLight.directDiffuse *= mix(vec3(1.),k,.45); reflectedLight.directSpecular *= .55*mix(1.,o,.7); }');
};
// arco da testa e altura da sobrancelha somados: afasta os fios da pele
const lift = {value:0}; browM.onBeforeCompile = s => { s.uniforms.lift = lift; s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nuniform float lift;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.z += lift;'); };
function medirOlhos(p) { // centro e raio do olho esquerdo
  const mn = [9,9,9], mx = [-9,-9,-9]; for (let i = 0; i < p.count; i++) { if (p.getX(i) <= 0) continue; [p.getX(i),p.getY(i),p.getZ(i)].forEach((v,j) => { mn[j] = Math.min(mn[j],v); mx[j] = Math.max(mx[j],v); }); }
  eyeC.value.set(...mn.map((v,j) => (v+mx[j])/2)); eyeR.value = (mx[1]-mn[1])/2;
}
function pintar(S) {
  const f = k => Math.abs(S.fine[k] ?? 0)/100; lift.value = .0007*f('brow_ridge')*Math.min(1, f('brow_height') + f('brow_angle'));
  paintSkin(S); cor(skinM.color, S.skin); cor(hairM.color, S.haircolor); cor(iris.value, S.eyes); irisK.value = 1 + (S.fine.iris ?? 0)*.002; cor(browM.color, S.haircolor).multiplyScalar(.75);
}
return { lashM, skinM, hairM, browM, eyeM, medirOlhos, pintar, MARCA };
}
/* receita -> pesos dos formatos de rosto e tamanho da cabeça */
export const formatos = S => ({...(S.face !== 'oval' && {['face_'+S.face]:S.power/100}), ...(S.eyeshape !== 'original' && {['eye_'+S.eyeshape]:1}), ...(S.nose !== 'original' && {['nose_'+S.nose]:1}), ...(S.mouth !== 'original' && {['mouth_'+S.mouth]:1}), ...Object.fromEntries(Object.entries(S.fine).filter(([k]) => !/^(iris|head)/.test(k)).map(([k,v]) => ['fine_'+k, v/100]))});
export const cabeca = S => { const a = 1 + (S.fine.head_size ?? 0)*.0006, b = 1 + (S.fine.head_width ?? 0)*.0006; return {size:+a.toFixed(3), width:+(a*b).toFixed(3)}; };
