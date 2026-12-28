"""Leitura da base e medições corporais (usa bpy + numpy)."""
import bpy, numpy as np

SEXES = {
    "male":   dict(mesh="Male_Basemesh_01", eyes="MaleBasemesh_Eyes_01", rig="Male_Basemesh_Rig_01"),
    "female": dict(mesh="FemaleBasemesh_01", eyes="Female_Eyes", rig="Female_Basemesh_Rig"),
}

def open_base(path):
    # use_scripts=False: o .blend traz scripts do Rigify e nenhum precisa rodar.
    bpy.ops.wm.open_mainfile(filepath=path, use_scripts=False)

def world_co(o):
    n = len(o.data.vertices); a = np.empty(n * 3); o.data.vertices.foreach_get("co", a)
    M = np.array(o.matrix_world)
    return a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]

def tris(o):
    o.data.calc_loop_triangles()
    t = np.empty(len(o.data.loop_triangles) * 3, int); o.data.loop_triangles.foreach_get("vertices", t)
    t = t.reshape(-1, 3)
    return t[:, ::-1] if np.linalg.det(np.array(o.matrix_world)[:3, :3]) < 0 else t

def volume(V, T):
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6)

def hull_perimeter(P):
    P = sorted(map(tuple, np.round(P, 6)))
    def half(pts):
        h = []
        for p in pts:
            while len(h) > 1 and (h[-1][0]-h[-2][0])*(p[1]-h[-2][1]) - (h[-1][1]-h[-2][1])*(p[0]-h[-2][0]) <= 0: h.pop()
            h.append(p)
        return h[:-1]
    h = np.array(half(P) + half(P[::-1]))
    return float(np.linalg.norm(h - np.roll(h, 1, 0), axis=1).sum())

def girth(V, T, point, normal, keep):
    """Circunferência (fita métrica = casco convexo) do corte plano, só nos vértices `keep`."""
    n = np.asarray(normal, float); n /= np.linalg.norm(n)
    d = (V - point) @ n; pts = []
    TT = T[keep[T].all(1)]
    for i, j in ((0, 1), (1, 2), (2, 0)):
        a, b = TT[:, i], TT[:, j]; m = (d[a] < 0) != (d[b] < 0); a, b = a[m], b[m]
        pts.append(V[a] + (d[a] / (d[a] - d[b]))[:, None] * (V[b] - V[a]))
    P = np.concatenate(pts)
    if len(P) < 3: return float("nan")
    u = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u)
    return hull_perimeter(np.stack([P @ u, P @ np.cross(n, u)], 1))
