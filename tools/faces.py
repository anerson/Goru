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
    m, f = LM[sex], FACES[name] if isinstance(name, str) else name; x, y, z = V.T; u = (z - m["chin"]) / (m["eye"] - m["chin"])
    front = 1 - ss(-.005, .045, y); below = ss(m["chin"] - .045, m["chin"] - .002, z)
    k = front * below
    d = np.sqrt((np.abs(x) - m["ex"])**2 + (y - m["ey"])**2 + (z - m["eye"])**2); k = k * ss(.018, .034, d)
    D = np.zeros_like(V); low = 1 - ss(.05, .75, u)
    D[:, 0] = x * np.interp(u, U, f["width"]) * k
    D[:, 1] = f["dy"] * low * k
    D[:, 2] = f["dz"] * low * k
    c = np.exp(-((np.abs(x) - .042)**2 + (y + .035)**2 + (z - (m["chin"] + .62*(m["eye"] - m["chin"])))**2) / (2*.018**2)) * k * ss(.006, .022, np.abs(x))   # zero no centro: os lábios não podem saltar de lado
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
    f, m = NOSES[name] if isinstance(name, str) else name, NM[sex]; x, y, z = V.T; ax = np.abs(x); D = np.zeros_like(V)
    k = (1 - ss(.015, .028, ax)) * (1 - ss(-.060, -.045, y)) * ss(m["base"] - .007, m["base"] + .002, z) * (1 - ss(m["root"] - .012, m["root"] + .004, z)) * _eye(V, sex)
    u = np.clip((z - m["tip"]) / (m["root"] - m["tip"]), 0, 1); low = 1 - ss(.05, .55, u)
    core = 1 - ss(.004, .017, ax); hump = np.exp(-((u - .42) / .24)**2) * (1 - ss(.003, .013, ax))
    D[:, 0] = x * (f["alar"]*low + f["bridge"]*(1 - low)) * k
    D[:, 1] = (f["tipy"]*low*core + f["hump"]*hump) * k
    D[:, 2] = f["tipz"] * low * core * k
    return D
def mouth_field(V, sex, name):
    f, m = MOUTHS[name] if isinstance(name, str) else name, NM[sex]; x, y, z = V.T; ax = np.abs(x); h = z - m["mouth"]; D = np.zeros_like(V)
    near = 1 - ss(-.035, .010, y); lip = (1 - ss(.007, .0165, np.abs(h))) * near; side = 1 - ss(.018, .034, ax)
    D[:, 0] = x * f["wide"] * lip * (1 - ss(.020, .040, ax))
    D[:, 1] = f["dy"] * lip * (1 - ss(.008, .024, ax))
    hh = np.sign(h) * np.maximum(np.abs(h) - .002, 0)   # a linha onde os lábios se tocam não é comprimida
    D[:, 2] = hh * np.where(h > 0, f.get("upper", f["lips"]), f.get("lower", f["lips"])) * lip * side + f["corner"] * lip * ss(.007, .020, ax) * (1 - ss(.022, .036, ax))
    return D

# ---------- olhos: as pálpebras giram sobre o globo (raio constante), então não furam nem descolam ----------
EB = {  # centro do globo, raio (m); pálpebra superior/inferior originais no centro do olho (graus)
 "male": dict(c=(.0269, -.0469, 1.5970), r=.0145, up=3., lo=-23.5), "female": dict(c=(.0290, -.0512, 1.6175), r=.0144, up=17.5, lo=-21.)}
EYES = {  # up/lo: abertura desejada no centro (graus) | out/inn: desvio do canto externo/interno (graus, + sobe)
 "almond":   dict(up=17, lo=-20, out=6, inn=-2),
 "round":    dict(up=26, lo=-28, out=0, inn=0),
 "narrow":   dict(up=7, lo=-13, out=2, inn=0),
 "upturned": dict(up=17, lo=-17, out=13, inn=-4),
 "droopy":   dict(up=12, lo=-23, out=-7, inn=2),
}
def eye_field(V, sex, name):
    f, m = EYES[name] if isinstance(name, str) else name, EB[sex]; s = np.where(V[:, 0] < 0, -1., 1.); P = V * np.stack([s, s*0+1, s*0+1], 1) - np.array(m["c"])
    d = np.linalg.norm(P, axis=1) + 1e-12; el = np.degrees(np.arcsin(np.clip(P[:, 2]/d, -1, 1))); az = np.degrees(np.arctan2(P[:, 0], -P[:, 1]))
    w = np.clip(1 - ((az - 8) / 56)**2, 0, 1)**1.2; mid = -8.; U = mid + (m["up"] - mid)*w; L = mid + (m["lo"] - mid)*w
    du, dl = (f.get("dup", f["up"] - m["up"]))*w, (f.get("dlo", f["lo"] - m["lo"]))*w; t = np.clip((el - L) / np.maximum(U - L, 1e-6), 0, 1)
    lid = np.where(el > U, du*(1 - ss(0, 48, el - U)), np.where(el < L, dl*(1 - ss(0, 40, L - el)), dl + (du - dl)*t))
    cor = (f["out"]*ss(5, 58, az) + f["inn"]*ss(5, 45, -az)) * (1 - ss(12, 58, np.abs(el - mid)))
    k = (1 - ss(1.25*m["r"], 1.95*m["r"], d)) * (1 - ss(72, 100, np.abs(az))); e = np.radians(el + (lid + cor)*k); a = np.radians(az + f.get("wid", 0)*(ss(10, 58, az) - .5*ss(10, 45, -az))*(1 - ss(20, 60, np.abs(el - mid)))*k)
    Q = d[:, None] * np.stack([np.cos(e)*np.sin(a), -np.cos(e)*np.cos(a), np.sin(e)], 1); D = Q - P; D[:, 0] *= s
    return np.where(k[:, None] > 0, D, 0.)


LID = {"male": (5.5, 15, .009, -25, .0026), "female": (18., 5, .0044, -23.5, .003)}   # borda das pálpebras originais, medida na malha
def lid(sex, az, up):
    a = LID[sex]; return a[0] - a[2]*(az - a[1])**2 if up else a[3] + a[4]*(az - 5)**2

# ---------- ossos do rosto: relevos locais ----------
def bone_field(V, sex, f):
    m, n = LM[sex], NM[sex]; x, y, z = V.T; ax = np.abs(x); s = np.sign(x); D = np.zeros_like(V); front = 1 - ss(-.012, .030, y); eye = _eye(V, sex, .0165, .028)
    c = np.exp(-(((ax - .050)/.015)**2 + ((z - (m["eye"] - .024))/.0105)**2)) * front * eye      # maçã do rosto
    D[:, 0] += s * .75 * f.get("cheekbone", 0) * c; D[:, 1] -= .65 * f.get("cheekbone", 0) * c
    r = np.exp(-((z - (m["eye"] + .0165))/.0105)**2) * (1 - ss(.034, .054, ax)) * front * eye     # arco acima dos olhos
    D[:, 1] -= f.get("ridge", 0) * r
    k = (1 - ss(m["chin"] + .012, m["chin"] + .024, z)) * ss(m["chin"] - .03, m["chin"] - .004, z) * (1 - ss(-.045, -.020, y)) * (1 - ss(.026, .046, ax))
    D[:, 0] += x * f.get("chin", 0) * k
    return D

# ---------- ajustes finos: um morph por controle deslizante, usado de -1 a 1 ----------
_f = dict(width=[0]*6, dz=0, dy=0, full=0); _n = dict(alar=0, bridge=0, tipy=0, tipz=0, hump=0); _m = dict(wide=0, lips=0, dy=0, corner=0); _e = dict(up=0, lo=0, dup=0, dlo=0, out=0, inn=0)
FINE = {
 "eye_open":   (eye_field, _e | dict(dup=5, dlo=-4)),        "eye_angle":  (eye_field, _e | dict(out=5, inn=-2)), "eye_width": (eye_field, _e | dict(wid=3.5)),
 "nose_length":(nose_field, _n | dict(tipz=-.0034)),         "nose_base":  (nose_field, _n | dict(alar=.22)),       "nose_ridge": (nose_field, _n | dict(bridge=.24)),
 "nose_bridge":(nose_field, _n | dict(hump=-.0034)),         "nose_tip":   (nose_field, _n | dict(tipy=-.0045)),
 "lip_upper":  (mouth_field, _m | dict(upper=.30, lower=0)), "lip_lower":  (mouth_field, _m | dict(upper=0, lower=.30)), "mouth_width": (mouth_field, _m | dict(wide=.16)),
 "chin_length":(face_field, _f | dict(dz=-.009)),            "chin_front": (face_field, _f | dict(dy=-.0055)),
 "cheekbone": (bone_field, dict(cheekbone=.0045)), "brow_ridge": (bone_field, dict(ridge=.0027)), "chin_width": (bone_field, dict(chin=.24)), "lip_volume": (mouth_field, _m | dict(dy=-.0026)),
 "jaw_width":  (face_field, _f | dict(width=[.18, .18, .08, 0, 0, 0])), "cheeks": (face_field, _f | dict(width=[0, .04, .09, .07, 0, 0], full=.004)),
}
def fine_field(V, sex, k): return FINE[k][0](V, sex, FINE[k][1])
