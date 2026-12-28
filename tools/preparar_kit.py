"""Converte o Gothic Interior Kit (.blend) em masmorra/kit.bin para o visualizador web.

Uso:  pip install bpy numpy
      python -I tools/preparar_kit.py Gothic_Kit_for_sketchfab.blend masmorra/kit.bin

Para cada peça: aplica rotação/escala, reduz polígonos, calcula oclusão ambiente por
vértice e grava num binário compacto (cabeçalho JSON + buffers quantizados).
Eixos de saída: Y para cima, frente da peça para +Z (padrão three.js).
"""
import json, math, random, struct, sys
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# nome no .blend -> (nome no jogo, fração de polígonos mantida)
PECAS = {
    'Plane.006': ('parede', .42), 'Wall2': ('janela', .42), 'Plane.008': ('piso', 1),
    'corn': ('pilastra', .7), 'corn2': ('misula', .6), 'Column2.001': ('canto', .6),
    'Circle.007': ('coluna', .8), 'Cube.014': ('pilar', .6), 'Cube.009': ('pedestal', 1),
    'Cube.006': ('vitral', .35), 'GIK_Arch1': ('arco', 1), 'GIK_Window': ('moldura', .6),
    'MinWindow': ('rosacea', .5), 'Statue1': ('estatua1', .2), 'Statue2': ('estatua2', .22),
    'Cube.003': ('balaustrada', .7), 'Cube.012': ('corrimao', .7), 'GIK_LongStair1': ('sacada', .45),
    'GIK_CornerStair1.004': ('rampa', .5), 'GIK_DownWall.001': ('arcada', .5),
    'GIK_UpperWall.001': ('friso', .6), 'GIK_LongStair1.001': ('parapeito', 1),
}
RAIOS = 28
random.seed(7)
HEMI = []
for i in range(RAIOS):  # hemisfério com peso cosseno
    r = math.sqrt((i + .5) / RAIOS); a = i * 2.399963
    HEMI.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r)))


def oclusao(bvh, p, n, alcance):
    t = n.orthogonal().normalized(); b = n.cross(t); luz = 0
    o = p + n * .004
    for x, y, z in HEMI:
        h = bvh.ray_cast(o, t * x + b * y + n * z, alcance)
        luz += 1 if h[0] is None else (h[3] / alcance) ** 2 * .8
    return luz / RAIOS


def main(origem, destino):
    bpy.ops.wm.open_mainfile(filepath=origem, use_scripts=False)
    cab, corpo = [], bytearray()
    for nome, (alvo, fracao) in PECAS.items():
        o = bpy.data.objects[nome]
        if fracao < 1:
            m = o.modifiers.new('red', 'DECIMATE'); m.ratio = fracao
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = bpy.data.meshes.new_from_object(ev)
        mat = o.matrix_world.copy(); mat.translation = (0, 0, 0)
        me.transform(mat); me.calc_loop_triangles()
        V = [v.co.copy() for v in me.vertices]
        bvh = BVHTree.FromPolygons(V, [t.vertices[:] for t in me.loop_triangles])
        slots = [s.name for s in o.material_slots]
        nl = me.corner_normals
        alcance = .9
        ao_cache, grupos = {}, {False: ([], {}, []), True: ([], {}, [])}
        for t in me.loop_triangles:
            mn = slots[t.material_index] if slots else ''
            vidro = mn == 'BLACK'
            verts, mapa, idx = grupos[vidro]
            for li, vi in zip(t.loops, t.vertices):
                n = nl[li].vector
                k = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1), t.material_index)
                if k not in mapa:
                    ka = k[:4]
                    if ka not in ao_cache:
                        nn = Vector(n)
                        ao_cache[ka] = oclusao(bvh, V[vi], nn.normalized() if nn.length > .01 else Vector((0, 0, 1)), alcance)
                    tom = .82 if mn in ('M1',) else 1
                    mapa[k] = len(verts); p = V[vi]
                    verts.append((p.x, p.z, -p.y, n.x, n.z, -n.y, ao_cache[ka] * tom))
                idx.append(mapa[k])
        for vidro, (verts, _, idx) in grupos.items():
            if not idx: continue
            A = np.array(verts, dtype=np.float64); I = np.array(idx, dtype=np.uint32)
            mn, mx = A[:, :3].min(0), A[:, :3].max(0)
            esc = float(np.abs(A[:, :3]).max())
            pos = np.zeros((len(A), 4), '<i2'); pos[:, :3] = np.round(A[:, :3] / esc * 32767)
            nor = np.zeros((len(A), 4), 'i1'); nor[:, :3] = np.round(A[:, 3:6] * 127)
            nor[:, 3] = np.round(np.clip(A[:, 6], 0, 1) * 127)  # oclusão viaja no w da normal
            corpo.extend(b'\0' * (-len(corpo) % 4)); base = len(corpo)
            corpo += pos.tobytes() + nor.tobytes() + I.astype('<u4').tobytes()
            cab.append(dict(nome=alvo + ('_vidro' if vidro else ''), v=len(A), i=len(I), off=base, esc=esc,
                            min=[round(float(x), 4) for x in mn], max=[round(float(x), 4) for x in mx]))
            print(f"{cab[-1]['nome']:15s} tris {len(I)//3:6d} verts {len(A):6d} ao medio {A[:,6].mean():.2f}")
    j = json.dumps(cab, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(destino, 'wb') as f:
        f.write(struct.pack('<I', len(j)) + j + corpo)
    print('total', len(j) + len(corpo) + 4, 'bytes')


main(sys.argv[1], sys.argv[2])
