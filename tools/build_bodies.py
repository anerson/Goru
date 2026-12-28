"""Gera 5 tipos de corpo por sexo a partir de assets/source/HumanBasemesh.blend.
Uso: python tools/build_bodies.py   (requer: pip install bpy)
Só a superfície é deformada: topologia, UV, pesos e juntas são idênticos entre as variações do mesmo sexo."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from body_common import *
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
from faces import FINE, fine_field, FACES, NOSES, MOUTHS, EYES, face_field, nose_field, mouth_field, eye_field

SRC, OUT = f"{ROOT}/assets/source/HumanBasemesh.blend", f"{ROOT}/assets/bodies"

# Alturas de controle do tronco (m): quadril baixo, quadril, ventre, cintura, costelas, peito, axila, ombro
TZ = [.86, .93, 1.01, 1.09, 1.18, 1.27, 1.35, 1.42]
# Cadeia da perna: virilha, coxa, joelho, panturrilha, tornozelo | braço: ombro, meio, cotovelo, antebraço, punho
LT, AT = [0, .35, 1, 1.35, 2], [0, .45, 1, 1.3, 2]
# side/front/back = crescimento relativo; bumps (m) seguem a normal: (centro, raio, amplitude)
V_ = {
 "slim": dict(bmi=(16.9, 17.6), detail=.75, side=[-.03,-.04,-.05,-.05,-.04,-.04,-.03,-.02], front=[-.04,-.06,-.10,-.08,-.03,-.06,-.04,0], back=[-.08,-.08,-.04,-.03,-.03,-.03,-.03,0],
     leg=[-.07,-.09,-.02,-.08,0], arm=[-.05,-.12,-.04,-.08,0], bumps={}),
 "average": dict(bmi=(22.5, 21.8), detail=.6, side=[.08,.10,.16,.18,.12,.08,.04,.01], front=[.10,.16,.30,.28,.16,.10,.05,0], back=[.08,.08,.10,.10,.08,.06,.04,0],
     leg=[.13,.13,.07,.10,.03], arm=[.10,.16,.08,.12,.03], bumps=dict(neck=.003)),
 "athletic": dict(bmi=(23.6, 21.9), detail=1.3, side=[.06,.06,.05,.06,.14,.18,.10,.02], front=[.05,.05,.05,.06,.12,.16,.08,0], back=[.10,.12,.08,.08,.14,.16,.10,0],
     leg=[.14,.17,.06,.14,.02], arm=[.12,.15,.06,.12,.03], bumps=dict(delt=.010, pec=.006, trap=.006, lat=.008, glute=.007, quad=.005, calf=.004, neck=.003)),
 "muscular": dict(bmi=(28.0, 24.5), detail=1.55, side=[.10,.10,.10,.12,.24,.30,.18,.04], front=[.08,.08,.10,.12,.20,.26,.14,0], back=[.16,.18,.14,.16,.26,.28,.18,0],
     leg=[.26,.36,.10,.24,.03], arm=[.20,.33,.10,.24,.05], bumps=dict(delt=.022, pec=.014, trap=.017, lat=.012, glute=.012, quad=.010, calf=.007, neck=.009)),
 "heavy": dict(bmi=(33.0, 33.0), detail=.3, side=[.26,.30,.38,.46,.38,.26,.13,.03], front=[.30,.45,.68,.76,.55,.34,.16,.02], back=[.20,.20,.26,.32,.32,.26,.16,.02],
     leg=[.50,.62,.36,.42,.14], arm=[.34,.50,.28,.34,.08], bumps=dict(belly=.018, flank=.018, chest=.020, glute=.014, chin=.012, neck=.010, cheek=.006)),
}
BUMPS = {  # lado esquerdo (+x); o direito é espelhado. Frente = -y
 "delt": ((.200,.055,1.385),.055), "pec": ((.080,-.080,1.290),.055), "trap": ((.075,.075,1.450),.045), "lat": ((.135,.085,1.250),.065),
 "glute": ((.080,.140,.910),.065), "quad": ((.120,-.055,.700),.085), "calf": ((.150,.110,.390),.055), "neck": ((.045,.040,1.480),.040),
 "belly": ((0,-.080,1.040),.095), "flank": ((.140,.050,1.040),.070), "chest": ((.080,-.095,1.250),.060), "chin": ((0,-.020,1.485),.035), "cheek": ((.045,-.035,1.555),.024),
}
NAMES = dict(male=("slim","average","athletic","muscular","heavy"), female=("slim","average","athletic","muscular","heavy"))

class Body:
    def __init__(s, sex):
        c = SEXES[sex]; s.sex = sex
        s.o, s.eyes, s.rig = (bpy.data.objects[c[k]] for k in ("mesh", "eyes", "rig"))
        s.drop_loose()
        s.V = world_co(s.o); s.T = tris(s.o)
        s.shift = np.array([s.rig.matrix_world.translation.x, 0, s.V[:, 2].min()]); s.V = s.V - s.shift
        s.J = {b.name: np.array(s.rig.matrix_world @ b.head_local) - s.shift for b in s.rig.data.bones}
        s.E = np.array([e.vertices[:] for e in s.o.data.edges]); s.n = len(s.V)
        s.deg = np.bincount(s.E.ravel(), minlength=s.n)[:, None]
        s.weights(); s.inner = s.find_inner()
    def drop_loose(s):
        import bmesh
        bm = bmesh.new(); bm.from_mesh(s.o.data)
        v = [x for x in bm.verts if not x.link_faces]; s.removed = len(v)
        bmesh.ops.delete(bm, geom=v, context="VERTS")
        # Triangula uma vez só, na base: senão o exportador escolhe diagonais diferentes em cada corpo
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="BEAUTY"); bm.to_mesh(s.o.data); bm.free()
    def smooth(s, X, it, lam=.6):
        X = X.astype(float).copy(); X = X[:, None] if X.ndim == 1 else X
        for _ in range(it):
            A = np.zeros_like(X); np.add.at(A, s.E[:, 0], X[s.E[:, 1]]); np.add.at(A, s.E[:, 1], X[s.E[:, 0]])
            X += lam * (A / s.deg - X)
        return X
    def find_inner(s):
        """Vértices internos da cabeça (boca, garganta): cercados de malha em quase todas as direções."""
        from mathutils.bvhtree import BVHTree
        t = BVHTree.FromPolygons(s.V.tolist(), s.T.tolist()); r = np.random.default_rng(0).normal(size=(48, 3))
        r /= np.linalg.norm(r, axis=1)[:, None]; m = np.zeros(s.n, bool)
        for i in np.where((s.V[:, 2] > 1.42) & (np.abs(s.V[:, 0]) < .1))[0]:
            m[i] = np.mean([t.ray_cast((s.V[i] + d*.002).tolist(), d.tolist())[0] is not None for d in r]) > .8
        return m
    def weights(s):
        g = {v.index: v.name for v in s.o.vertex_groups}; R = {k: np.zeros(s.n) for k in ("torso","leg","arm","fixed")}
        for v in s.o.data.vertices:
            for e in v.groups:
                b = g[e.group].replace("DEF-", "")
                k = ("leg" if b.startswith(("thigh","shin")) else "arm" if b.startswith(("upper_arm","forearm")) else
                     "torso" if b in ("spine","spine.001","spine.002","spine.003") or b.startswith(("pelvis","breast","shoulder")) else "fixed")
                R[k][v.index] += e.weight
        t = sum(R.values()); s.W = {k: s.smooth(x / t, 4)[:, 0] for k, x in R.items()}
    def chain(s, X, names):
        """Vetor radial até a cadeia de ossos e parâmetro contínuo ao longo dela."""
        best = np.full(s.n, 9e9); rad = np.zeros((s.n, 3)); par = np.zeros(s.n)
        for i in range(2):
            a, b = s.J[names[i]], s.J[names[i+1]]; d = b - a
            t = ((X - a) @ d) / (d @ d); tc = np.clip(t, 0, 1); r = X - a - tc[:, None] * d; q = np.linalg.norm(r, axis=1)
            r -= np.outer(r @ d / (d @ d), d); m = q < best; best[m] = q[m]; rad[m] = r[m]; par[m] = i + tc[m]
        return rad, par
    def displacement(s, p):
        V, W = s.V, s.W; sg = np.where(V[:, 0] < 0, -1., 1.); X = V * np.stack([sg, sg*0+1, sg*0+1], 1); D = np.zeros_like(V)
        low = s.smooth(V, 12)
        z = X[:, 2]; yc = np.interp(z, [.86, 1.1, 1.3, 1.42], [.04, .015, .03, .05]); dy = X[:, 1] - yc
        f = 1 / (1 + np.exp(dy / .02))
        tor = np.stack([X[:, 0] * np.interp(z, TZ, p["side"]), dy * (f*np.interp(z, TZ, p["front"]) + (1-f)*np.interp(z, TZ, p["back"])), 0*z], 1)
        D += W["torso"][:, None] * tor
        for k, nm, ts in (("leg", ("DEF-thigh.L","DEF-shin.L","DEF-foot.L"), LT), ("arm", ("DEF-upper_arm.L","DEF-forearm.L","DEF-hand.L"), AT)):
            r, t = s.chain(X, nm); D += (W[k] * np.interp(t, ts, p[k]))[:, None] * r
        N = np.zeros_like(V); c = np.cross(low[s.T[:, 1]] - low[s.T[:, 0]], low[s.T[:, 2]] - low[s.T[:, 0]])
        for i in range(3): np.add.at(N, s.T[:, i], c)
        N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12; N[:, 0] *= sg
        for k, a in p["bumps"].items():
            if k == "cheek": continue
            c, r = BUMPS[k]; D += (a * np.exp(-((X - np.array(c))**2).sum(1) / (2*r*r)))[:, None] * N
        D[:, 0] *= sg
        # Rosto acima da boca, mãos e pés ficam intactos (olhos e dedos não podem sair do lugar)
        cheek = p["bumps"].get("cheek", 0) * np.exp(-((X - np.array(BUMPS["cheek"][0]))**2).sum(1) / (2*BUMPS["cheek"][1]**2))
        u = np.clip((z - 1.47) / .10, 0, 1); D *= (1 - u*u*(3 - 2*u))[:, None]
        D += cheek[:, None] * N * np.stack([sg, sg*0+1, sg*0+1], 1)
        D = s.smooth(D, 14)
        D *= (1 - np.clip((z - 1.570) / .02, 0, 1))[:, None]
        D[s.inner] = 0
        body = np.clip(1 - W["fixed"], 0, 1)[:, None] * (1 - np.clip((z - 1.42) / .06, 0, 1))[:, None]
        return D, s.smooth(body, 4) * (V - low) * (p["detail"] - 1)
    def apply(s, D, det, g):
        X = s.V + g * D + det
        # Coxas não atravessam o plano médio: a folga interna é comprimida suavemente
        m = (s.W["leg"] > .02) & (np.abs(s.V[:, 0]) > .004); s0 = np.sign(s.V[m, 0]); x0 = np.abs(s.V[m, 0]); d = X[m, 0]*s0 - x0
        room = x0 - .003; X[m, 0] = s0 * (x0 + np.where(d < 0, -room * np.tanh(-d / room), d))
        X[:, 2] = np.where(s.V[:, 2] < .1, s.V[:, 2], X[:, 2])
        return X
    def fit(s, p):
        H = np.ptp(s.V[:, 2]); target = p["bmi"][s.sex == "female"] * H * H / 1000  # densidade ~1 kg/L
        D, det = s.displacement(p); lo, hi = 0., 3.
        for _ in range(30):
            g = (lo + hi) / 2; v = volume(s.apply(D, det, g), s.T)
            lo, hi = (g, hi) if (v < target) == (p["bmi"][0] > 18) else (lo, g)
        return s.repair(s.apply(D, det, g)), g
    def crossings(s, X):
        from mathutils.bvhtree import BVHTree
        t = BVHTree.FromPolygons(X.tolist(), s.T.tolist())
        return {(a, b) for a, b in t.overlap(t) if a < b and not set(s.T[a]) & set(s.T[b])}
    def normals(s, X):
        return np.cross(X[s.T[:, 1]] - X[s.T[:, 0]], X[s.T[:, 2]] - X[s.T[:, 0]])
    def repair(s, X, rounds=40):
        """Atenua a deformação só onde surgem interseções ou faces invertidas que a base não tinha."""
        if not hasattr(s, "base_x"): s.base_x, s.base_n = s.crossings(s.V), s.normals(s.V)
        for _ in range(rounds):
            bad = {f for p in s.crossings(X) - s.base_x for f in p}
            bad |= set(np.where((s.normals(X) * s.base_n).sum(1) < 0)[0].tolist())
            if not bad: break
            m = np.zeros(s.n); m[s.T[list(bad)]] = 1
            for _ in range(3): np.maximum.at(m, s.E[:, 0], m[s.E[:, 1]]*.9); np.maximum.at(m, s.E[:, 1], m[s.E[:, 0]]*.9)
            m = np.clip(s.smooth(m, 4), 0, 1); d = X - s.V
            X = s.V + d * (1 - .15*m) + (s.smooth(d, 3) - d) * m * .5
        return X

def make_rig(src, shift, name):
    """Esqueleto limpo: só ossos DEF, reconectados pela hierarquia do Rigify, sem controles nem constraints."""
    a = bpy.data.armatures.new(name); o = bpy.data.objects.new(name, a); bpy.context.collection.objects.link(o)
    bones = src.data.bones; de = {b.name for b in bones if b.use_deform}
    def parent(b):
        q = b.parent
        while q:
            for c in (q.name, "DEF-" + q.name.split("-", 1)[-1]):
                if c in de and c != b.name: return c
            q = q.parent
        n = b.name
        return None if n == "DEF-spine" else "DEF-spine"
    bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode="EDIT")
    M = Matrix.Translation([-x for x in shift]) @ src.matrix_world
    for b in bones:
        if b.name in de:
            e = a.edit_bones.new(b.name); e.head, e.tail = M @ b.head_local, M @ b.tail_local
            e.align_roll((M.to_3x3() @ b.matrix_local.to_3x3()).col[2])
    for n in de: 
        p = parent(bones[n])
        if p: a.edit_bones[n].parent = a.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    return o

def under(b, o):
    """Roupa íntima pintada: campo escalar em _UNDER (dentro > 0.5), recortado no shader com borda lisa."""
    x, y, z = np.abs(b.V[:, 0]), b.V[:, 1], b.V[:, 2]; mid = (x < .006) & (z > .7) & (z < 1.) ; zc = z[mid].min()
    if b.sex == "male": f = np.minimum(.975 - z, z - (zc - .085))
    else:
        f = np.minimum(.968 - z, z - (zc - .012 + .38*np.maximum(x - .035, 0)))
        top = np.minimum(z - 1.205, np.maximum(1.335 - z, np.minimum(1.47 - z, .013 - np.abs(x - .078)))); f = np.maximum(f, np.minimum(top, (b.W["torso"] - .55)*.06))
    f = np.where((x < .24) & (b.W["arm"] < .5), f, -.05); print("UNDER", b.sex, "virilha z", round(float(zc), 3), "verts", int((f > 0).sum()))
    a = o.data.attributes.new("_UNDER", "FLOAT", "POINT"); a.data.foreach_set("value", np.clip(.5 + f/.08, 0, 1).astype(np.float32))

def skin_attrs(b, o, Ve):
    """_BASE: posição na malha-base (mesmos marcos em todos os corpos), para pintar a pele por pixel. _AO: sombra de contato."""
    a = o.data.attributes.new("_BASE", "FLOAT_VECTOR", "POINT"); a.data.foreach_set("vector", b.V.astype(np.float32).ravel())
    if not hasattr(b, "ao"):
        R, n = .12, 48; k = np.arange(n) + .5; r = np.sqrt(k/n); t = k*2.399963; L = np.stack([r*np.cos(t), r*np.sin(t), np.sqrt(1 - r*r)], 1)
        bvh = BVHTree.FromPolygons(np.concatenate([b.V, Ve]).tolist(), b.T.tolist() + (tris(b.eyes) + len(b.V)).tolist()); me = o.data; N = np.zeros_like(b.V); F = np.cross(b.V[b.T[:, 1]] - b.V[b.T[:, 0]], b.V[b.T[:, 2]] - b.V[b.T[:, 0]])
        for i in range(3): np.add.at(N, b.T[:, i], F)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; b.ao = np.ones(len(b.V))
        out = np.median(np.einsum("ij,ij->i", N, b.V - b.V.mean(0)) > 0); N = N if out > .5 else -N
        for i, (p, q) in enumerate(zip(b.V, N)):
            u = np.cross(q, [1, 0, 0] if abs(q[0]) < .8 else [0, 1, 0]); u /= np.linalg.norm(u); D = L[:, :1]*u + L[:, 1:2]*np.cross(q, u) + L[:, 2:]*q; o_ = (p + q*.0012).tolist(); s = 0
            for d in D:
                h = bvh.ray_cast(o_, d.tolist(), R)[3]
                if h is not None: s += 1 - h/R
            b.ao[i] = 1 - s/n
        z = b.V[:, 2]; print("AO", b.sex, "min/med/max", b.ao.min().round(2), np.median(b.ao).round(2), b.ao.max().round(2))
    a = o.data.attributes.new("_AO", "FLOAT", "POINT"); a.data.foreach_set("value", b.ao.astype(np.float32))

def make_mesh(src, X, name, rig, keys=None):
    me = src.data.copy(); me.name = name
    if np.linalg.det(np.array(src.matrix_world)[:3, :3]) < 0: me.flip_normals()
    me.vertices.foreach_set("co", X.ravel()); 
    if "custom_normal" in me.attributes: me.attributes.remove(me.attributes["custom_normal"])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for g in src.vertex_groups: o.vertex_groups.new(name=g.name)
    if keys:
        o.shape_key_add(name="oval", from_mix=False)
        for k, D in keys.items(): o.shape_key_add(name=k, from_mix=False).data.foreach_set("co", (X + D).ravel())
    o.parent = rig; o.modifiers.new("Armature", "ARMATURE").object = rig
    return o

def main():
    open_base(SRC); os.makedirs(OUT, exist_ok=True); info = {}
    for sex in SEXES:
        b = Body(sex); Ve = world_co(b.eyes) - b.shift; faces = {f"{p}_{k}": fn(b.V, sex, k) for p, S_, fn in (("face", FACES, face_field), ("nose", NOSES, nose_field), ("mouth", MOUTHS, mouth_field), ("eye", EYES, eye_field), ("fine", FINE, fine_field)) for k in S_}
        for name in NAMES[sex]:
            X, g = b.fit(V_[name]); n = f"{sex}_{name}"
            rig = make_rig(b.rig, b.shift, "Armature"); m = make_mesh(b.o, X, n, rig, faces); under(b, m); skin_attrs(b, m, Ve); e = make_mesh(b.eyes, Ve, n + "_eyes", rig)
            bpy.ops.object.select_all(action="DESELECT")
            for o in (rig, m, e): o.select_set(True)
            bpy.ops.export_scene.gltf(filepath=f"{OUT}/{n}.glb", export_format="GLB", use_selection=True, export_animations=False, export_attributes=True, export_yup=True,
                                      export_copyright="Base: niclas.schoepe (Sketchfab), CC-BY 4.0; modificado")
            info[n] = dict(gain=round(g, 3), volume_l=round(volume(X, b.T)*1000, 1), removed_loose=b.removed)
            for o in (m, e, rig): bpy.data.objects.remove(o)
    print(json.dumps(info, indent=1))
if __name__ == "__main__": main()
