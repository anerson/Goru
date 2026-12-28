"""Gera a mesma espada em 4 elementos: espada_<elemento>.glb (sem dependencias). Unidade: metro.
Origem = centro do punho | +Y = ponta da lamina | +X = guarda | Z = espessura.
Uso: python3 gerar_espada.py"""
import json, math, os, struct
from collections import Counter

MATS = {  # cor base RGB linear, metal, rugosidade, emissivo, forca
    "aco":     ((.33, .38, .47), 1, .32, None, 0),
    "fio":     ((.80, .86, .95), 1, .16, None, 0),
    "ouro":    ((.78, .47, .13), 1, .30, None, 0),
    "couro":   ((.075, .030, .022), 0, .80, None, 0),
    "energia": None,  # definido por elemento
}
ELEMENTOS = {  # emissivo da energia, forca, cor do fio
    "agua":   ((.00, .45, 1.0), 2.6, (.62, .82, 1.0)),
    "fogo":   ((1.0, .07, .00), 1.5, (1.0, .72, .52)),
    "raio":   ((1.0, .72, .02), 1.4, (1.0, .95, .70)),
    "espaco": ((.36, .03, 1.0), 1.8, (.76, .66, 1.0)),
}
PARTES = []

def sub(a, b): return tuple(x - y for x, y in zip(a, b))
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dot(a, b): return sum(x * y for x, y in zip(a, b))
def chave(p): return tuple(round(x, 6) + 0.0 for x in p)

def parte(nome, tris):
    """Descarta degenerados, orienta para fora e exige malha fechada."""
    tris = [(t, m) for t, m in tris if len({chave(p) for p in t}) == 3]
    vol = sum(dot(a, cross(b, c)) for (a, b, c), _ in tris) / 6
    if vol < 0:
        tris = [((a, c, b), m) for (a, b, c), m in tris]
    ar = Counter((chave(t[i]), chave(t[(i+1) % 3])) for t, _ in tris for i in range(3))
    abertas = sum(n != ar[(b, a)] for (a, b), n in ar.items())
    assert not abertas, f"{nome}: {abertas} arestas abertas"
    PARTES.append((nome, tris, abs(vol)))

def loft(nome, aneis, mat):
    """Liga aneis de pontos; mat(i, j) escolhe o material de cada faixa."""
    n, tris = len(aneis[0]), []
    for i in range(len(aneis) - 1):
        for j in range(n):
            a, b = aneis[i][j], aneis[i][(j+1) % n]
            d, c = aneis[i+1][j], aneis[i+1][(j+1) % n]
            tris += [((a, b, c), mat(i, j)), ((a, c, d), mat(i, j))]
    for anel, k, inv in ((aneis[0], 0, True), (aneis[-1], len(aneis)-2, False)):
        centro = tuple(sum(p[x] for p in anel) / n for x in range(3))
        for j in range(n):
            a, b = anel[j], anel[(j+1) % n]
            tris.append((((centro, b, a) if inv else (centro, a, b)), mat(k, j)))
    parte(nome, tris)

def interp(tab, y):
    for a, b in zip(tab, tab[1:]):
        if y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return [p + (q - p) * t for p, q in zip(a[1:], b[1:])]
    return list(tab[-1][1:])

def elipse(y, rx, rz, n=16):
    return [(rx*math.cos(2*math.pi*k/n), y, rz*math.sin(2*math.pi*k/n)) for k in range(n)]

# --- Lamina: y, meia largura, meia espessura, meia largura do sulco, fundo do sulco
PERFIL = [
    (.125, .030, .0100, .0060, .0045), (.165, .030, .0100, .0060, .0045),
    (.195, .047, .0095, .0065, .0040), (.260, .038, .0090, .0065, .0040),
    (.420, .034, .0085, .0060, .0038), (.600, .039, .0080, .0052, .0036),
    (.740, .045, .0075, .0036, .0036), (.830, .040, .0068, .0000, .0068),
    (.910, .025, .0055, .0000, .0055), (.985, .000, .0000, .0000, .0000)]
ys = sorted({p[0] for p in PERFIL} | {.225, .34, .51, .67, .79, .87, .95})
aneis = []
for y in ys:
    w, t, s, f = interp(PERFIL, y)
    lado = [(w, 0), (.60*w, t), (s*1.7, t), (s, f), (-s, f), (-s*1.7, t), (-.60*w, t)]
    aneis.append([(x, y, z) for x, z in lado + [(-x, -z) for x, z in lado]])
loft("lamina", aneis, lambda i, j: {0: "fio", 6: "fio", 3: "energia"}.get(j % 7, "aco"))

# --- Guarda: duas asas curvas que sobem em direcao a lamina
for lado in (1, -1):
    aneis = []
    for k in range(9):
        t = k / 8
        x, y = lado*(.018 + .125*t), .105 + .010*t + .058*t**3
        h, e = .020*(1-t)**.7 + .0055*math.sin(math.pi*t) + .0008, .015*(1-t)**.6 + .0012
        aneis.append([(x, y+h, 0), (x, y+h*.4, e), (x, y-h*.4, e),
                      (x, y-h, 0), (x, y-h*.4, -e), (x, y+h*.4, -e)])
    loft("asa_direita" if lado > 0 else "asa_esquerda", aneis, lambda i, j: "ouro")
loft("bloco_guarda", [elipse(y, r, z, 8) for y, r, z in
     ((.074, .020, .015), (.084, .030, .021), (.120, .034, .023), (.140, .024, .016))],
     lambda i, j: "ouro")

def gema(nome, c, rx, ry, rz, n=6):
    x0, y0, z0 = c
    an = [(x0+rx*math.cos(2*math.pi*k/n+math.pi/2), y0+ry*math.sin(2*math.pi*k/n+math.pi/2), z0)
          for k in range(n)]
    f, b = (x0, y0, z0+rz), (x0, y0, z0-rz)
    parte(nome, [t for k in range(n) for t in
          (((an[k], an[(k+1) % n], f), "energia"), ((an[(k+1) % n], an[k], b), "energia"))])
gema("gema_frente", (0, .105, .021), .013, .019, .011)
gema("gema_tras", (0, .105, -.021), .013, .019, .011)

# --- Punho com gomos de couro, e pomo
g = []
for k in range(33):
    t = k / 32
    r = .0140 + .0022*math.sin(math.pi*t) + (.0016 if k % 4 in (1, 2) else 0)
    g.append(elipse(-.085 + .165*t, r*1.12, r*.92))
loft("punho", g, lambda i, j: "couro")
loft("pomo", [elipse(y, r, r*.85, 8) for y, r in
     ((-.128, .010), (-.118, .022), (-.102, .025), (-.090, .017), (-.080, .019))],
     lambda i, j: "ouro")
gema("gema_pomo", (0, -.130, 0), .009, .018, .009)

# --- GLB: normais planas, uma primitiva por material
def exportar(elemento):
    emissivo, brilho, fio = ELEMENTOS[elemento]
    materiais = {**MATS, "fio": (fio, 1, .16, None, 0),
                 "energia": (tuple(c * .3 for c in emissivo), 0, .35, emissivo, brilho)}
    buf, views, acc, prims, mats = b"", [], [], [], []
    for m, (cor, metal, rug, emi, forca) in materiais.items():
        pos, nor = [], []
        for _, tris, _ in PARTES:
            for t, tm in tris:
                if tm != m: continue
                n = cross(sub(t[1], t[0]), sub(t[2], t[0])); l = math.sqrt(dot(n, n))
                assert l > 1e-12, "triangulo sem area"
                pos += t; nor += [tuple(x / l for x in n)] * 3
        for dados, ehpos in ((pos, True), (nor, False)):
            b = b"".join(struct.pack("<3f", *p) for p in dados)
            views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(b), "target": 34962})
            a = {"bufferView": len(views)-1, "componentType": 5126, "count": len(dados), "type": "VEC3"}
            if ehpos:
                f32 = [struct.unpack("<3f", struct.pack("<3f", *p)) for p in dados]
                a["min"] = [min(p[i] for p in f32) for i in range(3)]
                a["max"] = [max(p[i] for p in f32) for i in range(3)]
            acc.append(a); buf += b
        prims.append({"attributes": {"POSITION": len(acc)-2, "NORMAL": len(acc)-1}, "material": len(mats)})
        md = {"name": m, "pbrMetallicRoughness": {"baseColorFactor": [*cor, 1],
              "metallicFactor": metal, "roughnessFactor": rug}}
        if emi:
            md["emissiveFactor"] = list(emi)
            md["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": forca}}
        mats.append(md)
    doc = {"asset": {"version": "2.0", "generator": "gerar_espada.py"}, "scene": 0,
           "extensionsUsed": ["KHR_materials_emissive_strength"],
           "scenes": [{"nodes": [0]}], "nodes": [{"name": "Espada", "mesh": 0}],
           "meshes": [{"name": "Espada", "primitives": prims}], "materials": mats,
           "buffers": [{"byteLength": len(buf)}], "bufferViews": views, "accessors": acc}
    js = json.dumps(doc, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
    glb = struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(buf)) + struct.pack("<I4s", len(js), b"JSON") \
          + js + struct.pack("<I4s", len(buf), b"BIN\0") + buf
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f"espada_{elemento}.glb"), "wb") as fp: fp.write(glb)
    print(f"espada_{elemento}.glb", len(glb), "bytes")

for e in ELEMENTOS: exportar(e)
for nome, tris, vol in PARTES: print(f"{nome:14} {len(tris):5} tris  {vol*1e6:7.1f} cm3  fechada")
print("total", sum(len(t) for _, t, _ in PARTES), "tris")
