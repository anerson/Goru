import sys,glob
d,o=sys.argv[2],sys.argv[3]
src=open(sys.argv[1]).read().split("R=nodes(")[0]
sys.argv=['x',glob.glob(d+'/*.fbx')[0]]
exec(src)
import struct,json,array
def g(n,k):return [c for c in n[2] if c[0]==k]
R=nodes(27,len(b)-160)
geo=[c for r in R if r[0]=='Objects' for c in r[2] if c[0]=='Geometry'][0]
v=g(geo,'Vertices')[0][1][0];p=g(geo,'PolygonVertexIndex')[0][1][0]
L=g(geo,'LayerElementUV')[0];uv=g(L,'UV')[0][1][0];ui=g(L,'UVIndex');ui=ui[0][1][0] if ui else range(len(p))
print('uv',g(L,'MappingInformationType')[0][1],g(L,'ReferenceInformationType')[0][1],len(uv)//2,'corners',len(p))
P=array.array('f');U=array.array('f');I=array.array('I');mp={};cur=[]
for k,i in enumerate(p):
    e=i<0;i=~i if e else i;u=ui[k];key=(i,u);q=mp.get(key)
    if q is None:
        q=mp[key]=len(mp);P.extend((v[3*i],v[3*i+2],-v[3*i+1]));U.extend((uv[2*u],1-uv[2*u+1]))
    cur.append(q)
    if e:
        for m in range(1,len(cur)-1):I.extend((cur[0],cur[m],cur[m+1]))
        cur=[]
im=[open(glob.glob(d+'/*.fbm/*_'+n+'.JPEG')[0],'rb').read() for n in('basecolor','normal','rm')]
bl=[P.tobytes(),U.tobytes(),I.tobytes()]+im;B=b'';bv=[]
for x in bl:bv.append({"buffer":0,"byteOffset":len(B),"byteLength":len(x)});B+=x+b'\0'*(-len(x)%4)
n=len(mp)
j={"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{"POSITION":0,"TEXCOORD_0":1},"indices":2,"material":0}]}],"materials":[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicRoughnessTexture":{"index":2}},"normalTexture":{"index":1}}],"textures":[{"source":0},{"source":1},{"source":2}],"images":[{"bufferView":3+k,"mimeType":"image/jpeg"} for k in range(3)],"buffers":[{"byteLength":len(B)}],"bufferViews":bv,"accessors":[{"bufferView":0,"componentType":5126,"count":n,"type":"VEC3","min":[min(P[k::3]) for k in range(3)],"max":[max(P[k::3]) for k in range(3)]},{"bufferView":1,"componentType":5126,"count":n,"type":"VEC2"},{"bufferView":2,"componentType":5125,"count":len(I),"type":"SCALAR"}]}
J=json.dumps(j).encode();J+=b' '*(-len(J)%4)
open(o,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+B)
print('verts',n,'tris',len(I)//3)
