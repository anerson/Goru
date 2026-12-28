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

# ---------- nariz e boca: campos locais, somáveis entre si e aos formatos de rosto ----------
NM = {  # base, ponta e raiz do nariz; linha da boca (m)
 "male": dict(base=1.554, tip=1.561, root=1.592, mouth=1.5335), "female": dict(base=1.582, tip=1.589, root=1.616, mouth=1.5600)}
NOSES = {  # alar: largura na base | bridge: largura no dorso | tipy/tipz: ponta (m, -y avança) | hump: dorso (m, - avança)
 "narrow":   dict(alar=-.26, bridge=-.16, tipy=0, tipz=0, hump=0),
 "wide":     dict(alar=.36, bridge=.22, tipy=.0015, tipz=0, hump=0),
 "upturned": dict(alar=-.06, bridge=-.05, tipy=.0005, tipz=.0042, hump=.0024),
 "aquiline": dict(alar=.02, bridge=.02, tipy=-.0010, tipz=-.0030, hump=-.0048),
 "large":    dict(alar=.18, bridge=.14, tipy=-.0070, tipz=-.0015, hump=-.0030),
}
MOUTHS = {  # wide: largura | lips: altura dos lábios | dy: volume (m, - avança) | corner: cantos (m, + sobe)
 "thin":  dict(wide=0, lips=-.38, dy=.0018, corner=0),
 "full":  dict(wide=.03, lips=.42, dy=-.0036, corner=0),
 "wide":  dict(wide=.24, lips=0, dy=0, corner=0),
 "small": dict(wide=-.24, lips=.06, dy=-.0008, corner=0),
 "smile": dict(wide=.10, lips=-.08, dy=.0004, corner=.0042),
}
def _eye(V, sex, a=.016, b=.026):
    m = LM[sex]; x, y, z = V.T
    return ss(a, b, np.sqrt((np.abs(x) - m["ex"])**2 + (y - m["ey"])**2 + (z - m["eye"])**2))
def nose_field(V, sex, name):
    f, m = NOSES[name], NM[sex]; x, y, z = V.T; ax = np.abs(x); D = np.zeros_like(V)
    k = (1 - ss(.015, .028, ax)) * (1 - ss(-.060, -.045, y)) * ss(m["base"] - .007, m["base"] + .002, z) * (1 - ss(m["root"] - .012, m["root"] + .004, z)) * _eye(V, sex)
    u = np.clip((z - m["tip"]) / (m["root"] - m["tip"]), 0, 1); low = 1 - ss(.05, .55, u)
    core = 1 - ss(.004, .017, ax); hump = np.exp(-((u - .42) / .24)**2) * (1 - ss(.003, .013, ax))
    D[:, 0] = x * (f["alar"]*low + f["bridge"]*(1 - low)) * k
    D[:, 1] = (f["tipy"]*low*core + f["hump"]*hump) * k
    D[:, 2] = f["tipz"] * low * core * k
    return D
def mouth_field(V, sex, name):
    f, m = MOUTHS[name], NM[sex]; x, y, z = V.T; ax = np.abs(x); h = z - m["mouth"]; D = np.zeros_like(V)
    near = 1 - ss(-.035, .010, y); lip = (1 - ss(.007, .0165, np.abs(h))) * near; side = 1 - ss(.018, .034, ax)
    D[:, 0] = x * f["wide"] * lip * (1 - ss(.020, .040, ax))
    D[:, 1] = f["dy"] * lip * (1 - ss(.008, .024, ax))
    hh = np.sign(h) * np.maximum(np.abs(h) - .002, 0)   # a linha onde os lábios se tocam não é comprimida
    D[:, 2] = hh * f["lips"] * lip * side + f["corner"] * lip * ss(.007, .020, ax) * (1 - ss(.022, .036, ax))
    return D
