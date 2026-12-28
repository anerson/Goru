"""Gera assets/brows/{sexo}_brows.glb: 5 sobrancelhas por sexo, uma malha por estilo, com os morphs de rosto.
Uso: python tools/build_brows.py [male|female]"""
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_hair import *
from faces import *
BOUT = f"{ROOT}/assets/brows"
FIELDS = {f"{p}_{k}": (fn, k) for p, S_, fn in (("face", FACES, face_field), ("nose", NOSES, nose_field), ("eye", EYES, eye_field), ("fine", FINE, fine_field)) for k in S_}
T_ = [0, .3, .62, .82, 1]     # do nariz para a têmpora
PLACE = dict(male=dict(up=.0190, x0=.0105, x1=.0455, fat=1.15), female=dict(up=.0215, x0=.0120, x1=.0450, fat=1.))
BROWS = {  # z: altura da linha central (mm) | w: espessura (mm) | n: fios por lado | len: comprimento do fio (mm)
 "natural":  dict(z=[-1.2, .6, 2.0, 1.2, -1.2], w=[4.6, 5.2, 4.4, 3.0, 1.0], n=170, len=5.2),
 "straight": dict(z=[ .2,  .5,  .7,  .3, -.6], w=[4.6, 5.0, 4.4, 3.2, 1.2], n=170, len=5.0),
 "arched":   dict(z=[-2.0, .8, 4.4, 3.0, -1.6], w=[4.2, 4.4, 3.6, 2.4, .8], n=160, len=4.8),
 "thick":    dict(z=[-1.0, .5, 1.6, .9, -1.2], w=[7.2, 8.0, 7.0, 5.0, 2.0], n=270, len=6.4),
 "thin":     dict(z=[-1.0, .8, 2.8, 1.8, -1.0], w=[2.2, 2.4, 2.0, 1.5, .6], n=110, len=3.8),
}
class Brow:
    def __init__(s, h, name, rng):
        s.h, f, p = h, BROWS[name], PLACE[h.b.sex]; s.V, s.F, s.C = [], [], []; m = h.m
        cx = lambda t: p["x0"] + (p["x1"] - p["x0"]) * t
        cz = lambda t: m["eye"] + p["up"] + np.interp(t, np.linspace(0, 1, 21), s.soft(f["z"])) / 1000
        wd = lambda t: np.interp(t, np.linspace(0, 1, 21), s.soft(f["w"])) / 1000 * p["fat"]
        tan = lambda t: unit(np.array([cx(t+.02) - cx(t-.02), 0, cz(min(1, t+.02)) - cz(max(0, t-.02))]))
        # base contínua, mais estreita que os fios, para não aparecer pele no meio
        G = 22; Q = 5; rows = []
        for t in np.linspace(.03, .97, G):
            k = min(1, t/.14, (1-t)/.10); up = np.array([0, 0, 1.])
            rows.append([s.add(np.array([cx(t), 0, cz(t)]) + up * wd(t) * .36 * k * u, .00035 + .0002*(1-u*u), .8) for u in np.linspace(-1, 1, Q)])
        for a, b in zip(rows, rows[1:]):
            for j in range(Q-1): s.F.append((a[j], b[j], b[j+1], a[j+1]))
        for i in range(f["n"]):
            t = (i + rng.random()) / f["n"]; u = rng.uniform(-1, 1); c = np.array([cx(t), 0, cz(t)]) + np.array([0, 0, 1.]) * wd(t) * .46 * u
            T = tan(t); lift = np.interp(t, [0, .18, .5, 1], [1.15, .62, .30, 0.]) - .30*u*(t > .3) + rng.normal()*.10
            d = T*np.cos(lift) + np.array([0, 0, 1.])*np.sin(lift); L = f["len"]/1000 * rng.uniform(.75, 1.1) * np.interp(t, [0, .2, .8, 1], [.75, 1, .9, .6]); w = rng.uniform(.00036, .00052)
            side = np.array([-d[2], 0, d[0]]); col = rng.uniform(.7, 1.); q = c - d*L*.35; ids = []
            for a, ww, o in ((0, .7, .0003), (.4, 1, .0011), (.75, .7, .0012)):
                pt = q + d*L*a + T*L*.10*a*a; ids.append((s.add(pt + side*w*ww, o, col), s.add(pt - side*w*ww, o, col)))
            tip = s.add(q + d*L + T*L*.10, .0007, col)
            for (a, b), (e, g) in zip(ids, ids[1:]): s.F.append((b, g, e, a))
            s.F.append((ids[-1][1], tip, ids[-1][0]))
    @staticmethod
    def soft(v):
        x = np.interp(np.linspace(0, 1, 21), T_, v)
        for _ in range(6): x[1:-1] += .5*((x[:-2] + x[2:])/2 - x[1:-1])
        return x
    def add(s, p, off, col):
        q, n, _, _ = s.h.head_t.ray_cast((p[0], -.3, p[2]), (0, 1, 0)); assert q is not None and q.y < 0, p
        q = np.array(q); q, n, _, _ = s.h.head_t.find_nearest(q.tolist()); s.V.append(np.array(q) + np.array(n)*off); s.C.append(col); return len(s.V) - 1
    def mirrored(s):
        V = np.array(s.V); k = len(V); R = []
        for p in V:     # o lado direito é reprojetado: a base não é perfeitamente simétrica
            m = p * [-1, 1, 1]; q, n, _, d = s.h.head_t.find_nearest(m.tolist()); o, _, _, dl = s.h.head_t.find_nearest(p.tolist()); R.append(np.array(q) + np.array(n)*dl)
        return np.concatenate([V, R]), s.F + [tuple(i + k for i in f[::-1]) for f in s.F], np.array(s.C*2)

LASH = dict(male=dict(n=46, up=.0052, lo=.0026, w=.00020, curl=.16), female=dict(n=64, up=.0080, lo=.0036, w=.00023, curl=.72))
def lashes(h, sex, rng):
    """Cílios: cada fio nasce na borda da pálpebra e guarda sua raiz, para se mover junto com ela."""
    e, f = EB[sex], LASH[sex]; c, r = np.array(e["c"]), e["r"]; full = BVHTree.FromPolygons(h.b.V.tolist(), h.b.T.tolist()); V, F, C, R = [], [], [], []
    def dirv(az, el): a, b = np.radians([az, el]); return np.array([np.sin(a)*np.cos(b), -np.cos(a)*np.cos(b), np.sin(b)])
    def edge(az, up):   # sai do meio da abertura até encontrar pele rente ao globo
        mid = (lid(sex, az, 1) + lid(sex, az, 0))/2
        for k in np.arange(0, 32, .5):
            d = dirv(az, mid + (k if up else -k)); q, _, _, t = full.ray_cast((c + d*r*.9).tolist(), d.tolist(), r*.45)
            if q is not None: return np.array(q), d
        return None
    for up in (1, 0):
        n = f["n"] if up else f["n"]//2; L0 = f["up"] if up else f["lo"]
        for i in range(n):
            u = (i + rng.uniform(.2, .8))/n; az = -24 + u*(84 if sex == "female" else 80); g = edge(az, up)
            if g is None: continue
            p, d = g; L = L0*rng.uniform(.8, 1.08)*np.interp(u, [0, .25, .7, 1], [.45, .8, 1.08, .85]); fan = np.radians((u - .42)*38 + rng.normal()*4)
            o = np.array([d[0], d[1], 0]); o /= np.linalg.norm(o); o = np.array([o[0]*np.cos(fan) - o[1]*np.sin(fan), o[0]*np.sin(fan) + o[1]*np.cos(fan), 0]); s = np.array([-o[1], o[0], 0]); z = np.array([0, 0, 1. if up else -1.]); ids = []
            for t, w in ((0, 1), (.35, .85), (.7, .5)):
                q = p - d*.0003 + o*L*(t - .22*t*t) + z*L*(-.10*t + f["curl"]*t*t if up else .15*t + .25*t*t); ids.append((len(V), len(V)+1)); V += [q + s*f["w"]*w, q - s*f["w"]*w]
            V.append(p - d*.0003 + o*L*.78 + z*L*(f["curl"] - .10 if up else .40)); 
            for (a, b), (a2, b2) in zip(ids, ids[1:]): F.append((a, b, b2, a2))
            F.append((ids[-1][0], ids[-1][1], len(V)-1)); C += [1]*7; R += [p]*7
    V, R = np.array(V), np.array(R); k = len(V); m = np.array([-1, 1, 1]); W = R*m; dl = []
    for i in range(0, k, 7): q, _, _, _ = full.find_nearest(W[i].tolist()); dl += [np.array(q) - W[i]]*7
    dl = np.array(dl); return np.concatenate([V, V*m + dl]), F + [tuple(i + k for i in f[::-1]) for f in F], np.concatenate([R, W + dl])

def fine(h, V, name):
    """Ajustes da sobrancelha: desloca e reprojeta na pele, mantendo a folga de cada ponto."""
    p, f = PLACE[h.b.sex], BROWS[name]; x = np.abs(V[:, 0]); t = np.clip((x - p["x0"]) / (p["x1"] - p["x0"]), 0, 1); g = np.linspace(0, 1, 21)
    zc = h.m["eye"] + p["up"] + np.interp(t, g, Brow.soft(f["z"]))/1000; out = {}
    for k, dz in dict(brow_height=np.full(len(V), .0024), brow_angle=(t - .45)*.0062, brow_thick=(V[:, 2] - zc)*.38).items():
        D = np.zeros_like(V)
        for i, q in enumerate(V):
            a, n, _, d = h.head_t.find_nearest(q.tolist()); r, n2, _, _ = h.head_t.find_nearest((q + [0, 0, dz[i]]).tolist()); D[i] = np.array(r) + np.array(n2)*d - q
        out["fine_" + k] = D
    return out

def stick(h, V):
    """Deslocamento da própria malha no ponto mais próximo: os fios andam exatamente com o triângulo em que nasceram."""
    I, W = [], []
    for p in V:
        q, _, i, _ = h.head_t.find_nearest(p.tolist()); t = h.ext[i]; a, b, c = h.b.V[t]; q = np.array(q); e, f, g = b - a, c - a, q - a; m = np.array([[e@e, e@f], [e@f, f@f]]); u, v = np.linalg.solve(m, [g@e, g@f]); I.append(t); W.append([1-u-v, u, v])
    I, W = np.array(I), np.array(W); return lambda D: np.einsum("ij,ijk->ik", W, D[I])

def transfer(h, V):
    """Pesos do vértice de pele mais próximo: a sobrancelha acompanha os ossos da expressão."""
    b = h.b; use = np.unique(h.ext); g = {v.index: v.name for v in b.o.vertex_groups}; out = []
    for p in V:
        k = use[np.linalg.norm(b.V[use] - p, axis=1).argmin()]; e = sorted(((x.weight, g[x.group]) for x in b.o.data.vertices[int(k)].groups), reverse=True)[:4]; t = sum(w for w, _ in e); out.append([(n, w/t) for w, n in e])
    return out

if __name__ == "__main__":
    os.makedirs(BOUT, exist_ok=True)
    for sex in sys.argv[1:] or list(SEXES):
        open_base(SRC); h = Head(sex); mesh = {k: fn(h.b.V, sex, kk) for k, (fn, kk) in FIELDS.items()}; mat = material(); mat.name = "Brow"; rig = make_rig(h.b.rig, h.b.shift, "Armature"); obs = []
        for name in BROWS:
            V, F, C = Brow(h, name, np.random.default_rng(3)).mirrored(); n = f"{sex}_brow_{name}"
            me = bpy.data.meshes.new(n); me.from_pydata(V.tolist(), [], F); me.materials.append(mat)
            ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT"); ca.data.foreach_set("color", np.stack([C, C, C, C*0+1], 1).ravel()); me.polygons.foreach_set("use_smooth", [True]*len(me.polygons))
            o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o); o.shape_key_add(name="Basis", from_mix=False); go = stick(h, V)
            for k, (fn, kk) in FIELDS.items():
                D = go(mesh[k])
                if np.abs(D).max() > 1e-4: o.shape_key_add(name=k, from_mix=False).data.foreach_set("co", (V + D).ravel())
            for k, D in fine(h, V, name).items(): o.shape_key_add(name=k, from_mix=False).data.foreach_set("co", (V + D).ravel())
            for i, e in enumerate(transfer(h, V)):
                for gn, w in e: (o.vertex_groups.get(gn) or o.vertex_groups.new(name=gn)).add([i], w, "REPLACE")
            o.parent = rig; o.modifiers.new("Armature", "ARMATURE").object = rig; obs.append(o)
            # folga até a pele, na base e em cada formato de rosto
            r = []
            for fc in [None] + list(FACES):
                X = h.b.V + (face_field(h.b.V, sex, fc) if fc else 0); Y = V + (face_field(V, sex, fc) if fc else 0); t = BVHTree.FromPolygons(X.tolist(), h.ext.tolist()); sd = []
                for p in np.concatenate([Y, [Y[list(f)].mean(0) for f in F]]): q, nn, _, d = t.find_nearest(p.tolist()); sd.append(d if (p - np.array(q)) @ np.array(nn) > 0 else -d)
                r.append((fc or "oval", round(min(sd)*1000, 2), round(max(sd)*1000, 2)))
            print("BROW", sex, name, "tris", sum(len(f)-2 for f in F), "x", (V[:len(V)//2, 0].min()*1000).round(1), (V[:, 0].max()*1000).round(1), "z-olho mm", ((V[:, 2].min()-h.m["eye"])*1000).round(1), ((V[:, 2].max()-h.m["eye"])*1000).round(1), "folga", r, flush=True)
        V, F, R = lashes(h, sex, np.random.default_rng(5)); n = f"{sex}_lashes"; me = bpy.data.meshes.new(n); me.from_pydata(V.tolist(), [], F); me.materials.append(mat); me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.ones(len(V)*4))
        o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o); o.shape_key_add(name="Basis", from_mix=False); go = stick(h, R)
        for k, (fn, kk) in FIELDS.items():
            D = go(mesh[k])
            if np.abs(D).max() > 1e-4: o.shape_key_add(name=k, from_mix=False).data.foreach_set("co", (V + D).ravel())
        for i, e in enumerate(transfer(h, R)):
            for gn, w in e: (o.vertex_groups.get(gn) or o.vertex_groups.new(name=gn)).add([i], w, "REPLACE")
        o.parent = rig; o.modifiers.new("Armature", "ARMATURE").object = rig; obs.append(o); print("LASH", sex, "fios", len(V)//7, "morphs", len(me.shape_keys.key_blocks) - 1, "x", (np.abs(R[:, 0]).min()*1000).round(1), (np.abs(R[:, 0]).max()*1000).round(1))
        bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in obs + [rig]]
        bpy.ops.export_scene.gltf(filepath=f"{BOUT}/{sex}_brows.glb", export_format="GLB", use_selection=True, export_animations=False, export_morph_normal=False, export_vertex_color="MATERIAL", export_copyright="Superfície e esqueleto: niclas.schoepe (Sketchfab), CC-BY 4.0; modificado")
