"""Gera 5 cabelos por sexo (assets/hair/*.glb), em mechas 3D presas ao mesmo esqueleto dos corpos.
Uso: python tools/build_hair.py [male|female]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_bodies import *
from faces import LM, ss
from mathutils.bvhtree import BVHTree
HOUT = f"{ROOT}/assets/hair"
unit = lambda v: v / (np.linalg.norm(v) + 1e-12)

class Head:
    def __init__(s, sex):
        b = s.b = Body(sex); s.m = LM[sex]; V = b.V
        g = {v.index: v.name for v in b.o.vertex_groups}
        ear = np.array([sum(e.weight for e in v.groups if "ear" in g[e.group]) for v in b.o.data.vertices])
        s.ear_top = V[(ear > .5), 2].max(); s.ear = ear
        p = np.arange(b.n)   # componente principal, sem partes internas da cabeça
        while True:
            q = p.copy(); np.minimum.at(q, b.E[:, 0], p[b.E[:, 1]]); np.minimum.at(q, b.E[:, 1], p[b.E[:, 0]])
            if (q == p).all(): break
            p = q
        ok = (p == np.bincount(p).argmax()) & ~b.inner; s.ext = b.T[ok[b.T].all(1)]
        s.f = s.scalp(V) - .06 * ear
        N = np.zeros_like(V); c = b.normals(V)
        for i in range(3): np.add.at(N, b.T[:, i], c)
        s.N = N / (np.linalg.norm(N, axis=1)[:, None] + 1e-12)
        s.head_t = BVHTree.FromPolygons(V.tolist(), s.ext.tolist())
        up = s.ext[(V[s.ext][:, :, 2] > .9).all(1)]
        s.col = [s.head_t] + [BVHTree.FromPolygons(b.fit(V_[n])[0].tolist(), up.tolist()) for n in ("average", "athletic", "muscular", "heavy")]
        s.cap_mesh()
    def scalp(s, P):
        """> 0 dentro do couro cabeludo. A linha do cabelo é uma altura em função da profundidade y."""
        m, e = s.m, s.ear_top; h = m["hair"]
        Y = [-.075, -.050, -.036, -.022, -.012, -.002, .010, .036, .050, .065, .10]
        Z = [h+.001, h-.001, h-.006, h-.022, e-.002, e-.012, e+.004, e+.002, e-.035, m["chin"]+.026, m["chin"]+.020]
        return P[:, 2] - np.interp(P[:, 1], Y, Z)
    def cap_mesh(s):
        """Recorta a malha exatamente na linha do cabelo (corte de triângulos pelo campo escalar)."""
        V, f = s.b.V, s.f; P, F, idx = [], [], {}
        def vid(a, b=None):
            k = (a, a) if b is None else (min(a, b), max(a, b))
            if k not in idx:
                if b is None: q = (V[a], s.N[a], f[a])
                else:
                    a, b = k; t = f[a] / (f[a] - f[b]); q = (V[a] + t*(V[b]-V[a]), unit(s.N[a] + t*(s.N[b]-s.N[a])), 0.)
                idx[k] = len(P); P.append(q)
            return idx[k]
        for t in s.ext:
            if V[t, 2].min() < s.m["chin"]: continue
            poly = []
            for i in range(3):
                a, b = int(t[i]), int(t[(i+1) % 3])
                if f[a] > 0: poly.append(vid(a))
                if (f[a] > 0) != (f[b] > 0): poly.append(vid(a, b))
            F += [(poly[0], poly[i], poly[i+1]) for i in range(1, len(poly)-1)]
        s.cP, s.cN, s.cf = (np.array([q[i] for q in P]) for i in range(3)); s.cF = np.array(F)
    def cap(s, th):
        return s.cP + s.cN * (.0006 + th * ss(0, .012, s.cf))[:, None]
    def roots(s, n, rng, fmin=.002):
        A = s.cP[s.cF]; w = np.linalg.norm(np.cross(A[:, 1]-A[:, 0], A[:, 2]-A[:, 0]), axis=1); k = rng.choice(len(w), n*14, p=w/w.sum())
        r = rng.random((n*14, 2)); r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]; B = np.stack([1-r.sum(1), r[:, 0], r[:, 1]], 1)
        P = (A[k]*B[:, :, None]).sum(1); N = (s.cN[s.cF][k]*B[:, :, None]).sum(1); ok = (s.cf[s.cF][k]*B).sum(1) > fmin; P, N = P[ok], N[ok]
        sel = [0]; d = np.linalg.norm(P - P[0], axis=1)
        while len(sel) < n: i = int(d.argmax()); sel.append(i); d = np.minimum(d, np.linalg.norm(P - P[i], axis=1))
        return P[sel], N[sel] / np.linalg.norm(N[sel], axis=1)[:, None]
    def push(s, p, off):
        for t in s.col if p[2] < s.m["chin"] + .01 else s.col[:1]:
            q, n, _, dist = t.find_nearest(p.tolist())
            if q is None: continue
            n = np.array(n); sd = np.sign((p - q) @ n) * dist
            if sd < off: p = np.array(q) + n * off if sd < off*.3 or dist < 1e-5 else p + unit(p - q) * (off - sd)
        return p
    def off_face(s, p, side, hw):
        """Mantém mechas compridas fora do rosto."""
        if p[1] < .0 and s.m["chin"] - .06 < p[2] and abs(p[0]) < hw:
            arc = s.m["hair"] + .002 - .05*(abs(p[0]) / hw)**3   # moldura em arco: cruza a testa por cima, desce na têmpora
            if p[2] < arc:
                p = p.copy()
                if p[2] > s.m["hair"] - .03: p[2] = arc
                else: p[0] = side * hw
        return p

def lock(h, p, n, L, comb, rng, off=.006, lift=0., grav=.5, seg=9, curl=0., turns=3., tuck=0., facehw=.060, target=None):
    """Integra uma mecha da raiz à ponta, com penteado, gravidade e colisão."""
    path = [p - n*.001]; q = p + n*off; st = L / seg; side = (np.sign(comb[0]) if L > .1 else np.sign(p[0])) or 1.
    d = unit(comb - (comb @ n)*n + n*lift)
    for i in range(seg):
        t = i / seg
        if target is not None: d = unit(unit(target - q) + .0*d)
        else: d = unit(d + np.array([0, 0, -1]) * grav * (t + .15) + tuck * t * np.array([-side*1., .0, 0]))
        if facehw and q[2] < h.m["chin"] + .015 and L > .2:   # comprimento cai pelas costas, sem abrir sobre os ombros
            d = unit(d + np.array([-np.sign(q[0]) * ss(.05, .10, abs(q[0])) * .9, .75 * (1 - ss(.10, .16, q[1])), -.3]))
        q = q + d * st; q2 = h.push(q, off * (1 if i else .8))
        if facehw: q2 = h.off_face(q2, side, facehw)
        d = unit(d * .4 + unit(q2 - path[-1]) * .6) if i else d
        path.append(q2); q = q2
        if target is not None and np.linalg.norm(target - q) < st: path.append(target.copy()); break
    P = np.array(path)
    for _ in range(3): P[2:-1] += .5 * ((P[1:-2] + P[3:]) / 2 - P[2:-1])
    if curl:
        k = 2; t = np.linspace(0, len(P)-1, (len(P)-1)*k+1 if L < .1 else int(turns*7)+1); P = np.stack([np.interp(t, np.arange(len(P)), P[:, j]) for j in range(3)], 1)
        T = np.gradient(P, axis=0); a = rng.random()*6.28; s = np.linspace(0, 1, len(P)); w = a + s*turns*6.28*rng.choice([-1, 1])
        for i in range(1, len(P)):
            u = unit(np.cross(T[i], [.3, .9, .2])); v = unit(np.cross(T[i], u)); P[i] += curl * min(1, s[i]*4) * (np.cos(w[i])*u + np.sin(w[i])*v)
    P[1:] = [h.push(x, off*.6) for x in P[1:]]
    if facehw: P[1:] = [h.off_face(x, side, facehw - .003) for x in P[1:]]
    return P

def tube(h, P, w, th, blunt=.25, root=.7):
    """Mecha achatada de seção em losango, afinando na ponta."""
    n = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-12; t = np.linspace(0, 1, n)
    prof = np.interp(t, [0, .2, .65, 1], [root, 1, .95, blunt]); V, F = [], []; prev = None
    for i in range(n):
        q, nn, _, _ = h.head_t.find_nearest(P[i].tolist()); o = P[i] - np.array(q); o = unit(o) if np.linalg.norm(o) > .002 else np.array(nn)
        s = np.cross(T[i], o); s = unit(s) if np.linalg.norm(s) > .15 or prev is None else prev
        if prev is not None: s = unit(s*.5 + prev*.5*(1 if s @ prev >= 0 else -1)) if s @ prev >= 0 else unit(-s*.5 + prev*.5)
        prev = s; o = unit(np.cross(s, T[i])); 
        if o @ (P[i] - np.array(q)) < 0: o = -o
        V += [P[i] + s*w/2*prof[i], P[i] + o*th*prof[i], P[i] - s*w/2*prof[i], P[i] - o*th*.35*prof[i]]
    for i in range(n-1):
        for j in range(4): a, b = i*4+j, i*4+(j+1) % 4; F.append((a, b, b+4, a+4))
    F += [(3, 2, 1, 0), tuple((n-1)*4 + j for j in range(4))]
    V = np.array(V); c = V[list(F[0])]; ctr = P[0]
    if np.cross(c[1]-c[0], c[2]-c[0]) @ (c.mean(0) - ctr if np.linalg.norm(c.mean(0)-ctr) > 1e-9 else T[0]) < 0: F = [f[::-1] for f in F]
    return V, F

def style(h, name, rng):
    """Devolve (espessura da capa, [(caminho, largura, espessura)])."""
    m, R = h.m, []; X, Yb, D = np.array([1., 0, 0]), np.array([0, 1., 0]), np.array([0, 0, -1.])
    j = lambda a, b: rng.uniform(a, b); topz = h.b.V[:, 2].max()
    top = lambda p: ss(h.ear_top + .015, topz - .012, p[2]); sg = lambda p, c=0: 1. if p[0] >= c else -1.
    front = lambda p: 1 - ss(-.045, .01, p[1])
    if name == "buzz": return .0035, []
    if name == "short":          # risca lateral
        P, N = h.roots(420, rng)
        for p, n in zip(P, N):
            t = top(p); s = -1. if p[0] < .024 else 1.
            c = X*s*(1.0*t + .1) + Yb*(.35 + .5*(1-t)) + D*(1-t)*1.1 - Yb*front(p)*t*.35
            R.append((lock(h, p, n, .020 + .040*t + j(0, .006), c, rng, off=j(.004, .006) + .007*t, lift=.15 + .35*t, grav=.45, seg=5, facehw=.05), .013, .004))
        return .004, R
    if name == "quiff":
        P, N = h.roots(420, rng)
        for p, n in zip(P, N):
            t = top(p); f = front(p)*t
            c = Yb*(.9*t + .4) + D*(1-t)*1.2 + X*p[0]*3*t
            R.append((lock(h, p, n, .016 + t*(.040 + .025*f) + j(0, .006), c, rng, off=j(.003, .005) + t*(.006 + .010*f), lift=.15 + t*.4 + f*1.8, grav=.25, seg=6, facehw=.05), .013, .0045))
        return .0035, R
    if name == "curly":
        P, N = h.roots(320, rng)
        for p, n in zip(P, N):
            t = top(p); c = rng.normal(size=3)*.8 + D*.3 + Yb*.2
            R.append((lock(h, p, n, .030 + .028*t, c, rng, off=.006 + .011*t + j(0, .006), lift=.9, grav=.3, seg=5, curl=.0065, turns=1.8, facehw=.055), .009, .0042))
        return .008, R
    if name == "pixie":
        P, N = h.roots(420, rng)
        for p, n in zip(P, N):
            t = top(p); s = -1. if p[0] < .022 else 1.; f = front(p)
            c = X*s*(.9*t + .1) - Yb*f*t*.6 + Yb*(1-f)*.6 + D*(.3 + 1.1*(1-t))
            R.append((lock(h, p, n, .030 + .038*t + j(0, .008), c, rng, off=j(.004, .007) + .007*t, lift=.15 + .3*t, grav=.7, seg=6, facehw=.046), .014, .0042))
        return .004, R
    if name in ("long", "bob", "wavy"):
        L0, part, N0 = dict(long=(.24 if h.b.sex == "male" else .40, 0. if h.b.sex == "female" else .012, 340), bob=(.150, .020, 420), wavy=(.30, .015, 300))[name]
        P, N = h.roots(N0, rng)
        end = m["chin"] - {"bob": .012}.get(name, 0)
        for p, n in zip(P, N):
            s = sg(p, part); f = front(p); t = top(p)
            c = X*s*(1.0*t + .15) + Yb*(.25 + .55*f + .5*(1-t)*f) + D*(.35 + .8*(1-t))
            L = max(.03, (p[2] - end) + .055*t + j(-.004, .006)) if name == "bob" else (L0 - .055*(1-t)) * j(.93, 1.05)
            R.append((lock(h, p, n, L, c, rng, off=.005 + .010*t + j(0, .006) + (.006 if name == "wavy" else 0), lift=.2 + .25*t, grav=1.1, seg=9 if name == "bob" else 12,
                           curl=.010 if name == "wavy" else 0., turns=j(2.5, 3.2), tuck=.22 if name == "bob" else 0., facehw=.063), .017 if name != "wavy" else .017, .0055), )
        return .006, R
    if name == "ponytail":
        tie = np.array([0, h.b.V[h.f > 0, 1].max() + .012, m["hair"] - .012]); P, N = h.roots(330, rng)
        for p, n in zip(P, N):
            o = tie + rng.normal(size=3)*.004; R.append((lock(h, p, n, np.linalg.norm(tie-p)*1.35 + .01, o - p, rng, off=j(.003, .0055), grav=0, seg=9, facehw=0, target=o), .014, .0035))
        for i in range(70):   # rabo
            a = i*2.399; r = .014*np.sqrt((i+.5)/70); p = tie + np.array([np.cos(a)*r, .002, np.sin(a)*r]); d = unit(np.array([np.cos(a)*.25, 1., .25 + np.sin(a)*.3]))
            pts = [p]; q = p.copy(); L = j(.25, .31)
            for k in range(14): d = unit(d + D*.42); q = q + d*L/14; q = h.push(q, .008 + r*.6); pts.append(q)
            pp = np.array(pts); sp = np.interp(np.linspace(0, 1, 15), [0, .3, .75, 1], [1, 1.9, 1.7, .6]); pp[:, 0] = np.cos(a)*r*sp
            R.append((pp, .014, .005))
        th = np.linspace(0, 6.2832, 17); R.append((np.stack([np.cos(th)*.016, np.full(17, tie[1]+.004), tie[2] + np.sin(th)*.016], 1), .012, .005))
        return .0035, R
STYLES = dict(male=("buzz", "short", "quiff", "curly", "long"), female=("pixie", "bob", "long", "wavy", "ponytail"))

def build(h, name):
    rng = np.random.default_rng(7); th, R = style(h, name, rng); V, F, C = [h.cap(th)], [tuple(map(int, f)) for f in h.cF], [np.full(len(h.cP), .72)]; k = len(h.cP)
    for P, w, t in R:
        v, f = tube(h, P, w * rng.uniform(.85, 1.15), t, root=1 if name == "ponytail" else .7); V.append(v); F += [tuple(i + k for i in x) for x in f]; k += len(v); C.append(np.full(len(v), rng.uniform(.7, 1.)))
    return np.concatenate(V), F, np.concatenate(C), R

def material():
    m = bpy.data.materials.new("Hair"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .5
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; x = nt.nodes.new("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = "MULTIPLY"; x.inputs["Factor"].default_value = 1
    x.inputs[7].default_value = (.10, .055, .03, 1); nt.links.new(a.outputs["Color"], x.inputs[6]); nt.links.new(x.outputs[2], b.inputs["Base Color"]); return m

def export(h, name, V, F, C, mat):
    b = h.b; n = f"{b.sex}_hair_{name}"; rig = make_rig(b.rig, b.shift, "Armature"); me = bpy.data.meshes.new(n); me.from_pydata(V.tolist(), [], F); me.materials.append(mat)
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.stack([C, C, C, C*0+1], 1).ravel()); me.polygons.foreach_set("use_smooth", [True]*len(me.polygons))
    o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o); hg, sg_ = o.vertex_groups.new(name="DEF-spine.006"), o.vertex_groups.new(name="DEF-spine.003")
    w = ss(h.m["chin"] - .11, h.m["chin"] - .01, V[:, 2])     # comprimento abaixo do queixo passa a seguir o tronco
    for i, x in enumerate(w.tolist()):
        if x > 0: hg.add([i], x, "ADD")
        if x < 1: sg_.add([i], 1 - x, "ADD")
    o.parent = rig; o.modifiers.new("Armature", "ARMATURE").object = rig; bpy.ops.object.select_all(action="DESELECT"); rig.select_set(True); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f"{HOUT}/{n}.glb", export_format="GLB", use_selection=True, export_animations=False, export_vertex_color="MATERIAL",
                              export_copyright="Couro cabeludo e esqueleto: niclas.schoepe (Sketchfab), CC-BY 4.0; modificado")
    for x in (o, rig): bpy.data.objects.remove(x)

if __name__ == "__main__":
    os.makedirs(HOUT, exist_ok=True); sexes = sys.argv[1:] or list(SEXES)
    for sex in sexes:
        open_base(SRC); h = Head(sex); mat = material()
        for name in STYLES[sex]:
            V, F, C, R = build(h, name); export(h, name, V, F, C, mat)
            print("HAIR", sex, name, "tris", sum(len(f)-2 for f in F), "bbox", V.min(0).round(3), V.max(0).round(3), flush=True)
