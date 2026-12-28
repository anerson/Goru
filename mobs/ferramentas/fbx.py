import sys,struct,zlib
b=open(sys.argv[1],'rb').read(); v=struct.unpack('<I',b[23:27])[0]; print('fbx',v); big=v>=7500
H=25 if big else 13
def props(o,n):
    r=[]
    for _ in range(n):
        t=chr(b[o]);o+=1
        if t in 'YCILFD':
            s={'Y':'h','C':'?','I':'i','L':'q','F':'f','D':'d'}[t];z=struct.calcsize(s);r.append(struct.unpack('<'+s,b[o:o+z])[0]);o+=z
        elif t in 'SR':
            l=struct.unpack('<I',b[o:o+4])[0];r.append(b[o+4:o+4+l] if t=='R' else b[o+4:o+4+l].decode('utf8','replace'));o+=4+l
        else:
            c,e,l=struct.unpack('<III',b[o:o+12]);o+=12;d=b[o:o+l];o+=l
            if e:d=zlib.decompress(d)
            r.append(struct.unpack('<%d%s'%(c,{'f':'f','d':'d','l':'q','i':'i','b':'b'}[t]),d))
    return r
def nodes(o,end):
    out=[]
    while o<end:
        e,n,pl=struct.unpack('<QQQ' if big else '<III',b[o:o+H-1]);
        if e==0:break
        l=b[o+H-1];nm=b[o+H:o+H+l].decode();q=o+H+l
        out.append((nm,props(q,n),nodes(q+pl,e)));o=e
    return out
R=nodes(27,len(b)-160)
def g(n,k):return [c for c in n[2] if c[0]==k]
for r in R:
    if r[0]=='Objects':
        from collections import Counter
        print(Counter((c[0],c[1][-1]) for c in r[2])); 
        names={}
        for c in r[2]:
            if c[0]=='Geometry':
                V=g(c,'Vertices');P=g(c,'PolygonVertexIndex')
                if V and P:
                    v=V[0][1][0];p=P[0][1][0];q=0;t=0
                    for i in p:
                        q+=1
                        if i<0:t+=q-2;q=0
                    names[c[1][0]]=(len(v)//3,t,[round(min(v[k::3]),1) for k in range(3)],[round(max(v[k::3]),1) for k in range(3)])
            if c[0]=='Model':names[c[1][0]]=c[1][1].split('\0')[0]+' <'+c[1][2]+'>'
            if c[0] in('Material','AnimationStack','Texture'):print(c[0],c[1][1].split('\0')[0])
        G=names
    if r[0]=='Connections':
        for c in r[2]:
            a=c[1]
            if a[1] in G and isinstance(G[a[1]],tuple):print('MESH',G.get(a[2]),'verts/tris/min/max',G[a[1]])
