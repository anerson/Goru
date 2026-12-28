"""Formatos de rosto: campo de deformação contínuo sobre a cabeça. Crânio, orelhas (parte alta) e olhos não se movem,
para que cabelo e olhos sirvam em todos. O rosto original é o "oval"."""
import numpy as np
LM = {  # marcos (m): queixo, olhos, topo da testa (linha do cabelo), centro do olho x/y
 "male": dict(chin=1.503, eye=1.597, hair=1.655, ex=.027, ey=-.047), "female": dict(chin=1.530, eye=1.618, hair=1.682, ex=.030, ey=-.052)}
U = [0, .35, .7, 1, 1.25, 1.5]   # 0 = queixo, 1 = linha dos olhos
FACES = {  # width: alargamento por altura | dz: queixo (m, + sobe) | dy: queixo (m, - avança) | full: volume da bochecha (m)
 "round":   dict(width=[.14, .20, .17, .09, .03, 0], dz=.006, dy=.002, full=.004),
 "square":  dict(width=[.34, .30, .12, .03, .04, 0], dz=.001, dy=-.002, full=-.001),
 "heart":   dict(width=[-.24, -.20, -.04, .07, .08, 0], dz=-.004, dy=-.002, full=0),
 "long":    dict(width=[-.05, -.08, -.09, -.07, -.03, 0], dz=-.015, dy=0, full=-.002),
 "diamond": dict(width=[-.20, -.12, .05, .12, .01, 0], dz=-.003, dy=0, full=-.003),
}
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t*t*(3 - 2*t)
def face_field(V, sex, name):
    m, f = LM[sex], FACES[name]; x, y, z = V.T; u = (z - m["chin"]) / (m["eye"] - m["chin"])
    front = 1 - ss(-.005, .045, y); below = ss(m["chin"] - .045, m["chin"] - .002, z)
    k = front * below
    d = np.sqrt((np.abs(x) - m["ex"])**2 + (y - m["ey"])**2 + (z - m["eye"])**2); k = k * ss(.018, .034, d)
    D = np.zeros_like(V); low = 1 - ss(.05, .75, u)
    D[:, 0] = x * np.interp(u, U, f["width"]) * k
    D[:, 1] = f["dy"] * low * k
    D[:, 2] = f["dz"] * low * k
    c = np.exp(-((np.abs(x) - .042)**2 + (y + .035)**2 + (z - (m["chin"] + .62*(m["eye"] - m["chin"])))**2) / (2*.018**2)) * k
    D[:, 0] += np.sign(x) * .7 * f["full"] * c; D[:, 1] -= .7 * f["full"] * c
    return D
