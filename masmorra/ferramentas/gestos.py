"""Tira das animações do KayKit (CC0, Kay Lousberg) os gestos usados no jogo e grava masmorra/gestos-dados.js.
uso: python3 -I gestos.py <pasta com rig-*.glb> <saida.js>
Cada gesto guarda, a 30 quadros por segundo: o giro de cada parte em relação à pose em T (no espaço do modelo, olhando para +z),
a posição do quadril e das pontas dos pés em pernas, e quanto cada pé encosta no chão. Os ciclos começam quando o pé direito toca à frente."""
import sys, json, struct, base64
import numpy as np
TIPO = {5126: 'f4', 5120: 'i1', 5122: 'i2', 5121: 'u1', 5123: 'u2', 5125: 'u4'}; TAM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
CANAIS = [('hips',), ('spine',), ('chest',), ('head',), ('upperarm.l',), ('lowerarm.l',), ('hand.l',), ('upperarm.r',), ('lowerarm.r',), ('hand.r',), ('foot.l',), ('foot.r',)]
# nome no jogo: [arquivo, clipe, laço, instante armado, instante do impacto]
L, LG, M, MG = 'rig-large-combat-melee', 'rig-large-general', 'rig-medium-combat-melee', 'rig-medium-general'
GESTOS = {
  'parado': [MG, 'Idle_A', 1], 'ofega': [MG, 'Idle_B', 1], 'guarda': [M, 'Melee_Unarmed_Idle', 1], 'anda': ['rig-medium-movement-basic', 'Walking_A', 2], 'trota': ['rig-medium-movement-basic', 'Running_A', 2], 'corre': ['rig-medium-movement-basic', 'Running_B', 2],
  'ar': ['rig-medium-movement-basic', 'Jump_Idle', 1], 'pousa': ['rig-medium-movement-basic', 'Jump_Land', 0], 'salta': ['rig-medium-movement-basic', 'Jump_Start', 0],
  'talho': [M, 'Melee_1H_Attack_Chop', 0, .48, .61], 'diagonal': [M, 'Melee_1H_Attack_Slice_Diagonal', 0, .29, .4], 'horizontal': [M, 'Melee_1H_Attack_Slice_Horizontal', 0, .18, .28], 'estoca': [M, 'Melee_1H_Attack_Stab', 0, .3, .42],
  'gira': [M, 'Melee_2H_Attack_Spin', 0, .5, .7], 'ergue': ['rig-medium-combat-ranged', 'Ranged_Magic_Raise', 0, .15, .6], 'conjura': ['rig-medium-combat-ranged', 'Ranged_Magic_Spellcasting_Long', 0, 1.2, 1.62], 'evoca': ['rig-medium-combat-ranged', 'Ranged_Magic_Summon', 0, 2.7, 3.35], 'arremessa': [MG, 'Throw', 0, .5, .74],
  'dor': [MG, 'Hit_A', 0], 'cai': [MG, 'Death_B', 0], 'pega': [MG, 'PickUp', 0], 'usa': [MG, 'Interact', 0],
  'Gparado': [LG, 'Idle_A', 1], 'Ganda': ['rig-large-movement-basic', 'Walking_A', 2], 'Gcorta': [L, 'Melee_1H_Slash', 0, .3, .62], 'Gestoca': [L, 'Melee_1H_Stab', 0, .5, .66], 'Gmartela': [L, 'Melee_2H_Slam', 0, .62, .93], 'Gsoca': [L, 'Melee_Unarmed_Punch', 0, .4, .53],
  'Gescudo': [L, 'Melee_Block_Attack', 0, .2, .38], 'Gduplo': [L, 'Melee_Dualwield_Slash', 0, .36, .5], 'Gcombo': [L, 'Melee_Dualwield_SlashCombo', 0, .3, 1.0], 'Gdor': [LG, 'Hit_A', 0], 'Gcai': [LG, 'Death_A', 0], 'Gforca': ['rig-large-simulation', 'Flexing', 0],
}
def qm(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz], -1)
inv = lambda q: q * np.array([-1, -1, -1, 1.]); nl = lambda q: q / np.linalg.norm(q, axis=-1, keepdims=True)
def rot(q, v): v = np.asarray(v, float); v = np.concatenate([v, np.zeros(v.shape[:-1] + (1,))], -1); return qm(qm(q, np.broadcast_to(v, q.shape)), inv(q))[..., :3]
class Arq:
    def __init__(s, f):
        b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20+n]); s.B = b[28+n:]; N = s.N = s.j['nodes']; s.pai = {c: i for i, k in enumerate(N) for c in k.get('children', [])}; s.clip = {a['name']: a for a in s.j['animations']}
        s.ordem = []; v = lambda i: (s.ordem.append(i), [v(c) for c in N[i].get('children', [])]); [v(i) for i in range(len(N)) if i not in s.pai]
    def acc(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t = TIPO[a['componentType']]; k = TAM[a['type']]; z = np.dtype(t).itemsize
        return np.ndarray((a['count'], k), t, s.B, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', z*k), z)).astype(float) / ({'i1': 127, 'i2': 32767}.get(t, 1) if a.get('normalized') else 1)
    def mundo(s, nome=None, fps=30):
        dur = 0; tr = {}
        for c in s.clip[nome]['channels'] if nome else []:
            m = s.clip[nome]['samplers'][c['sampler']]; t = s.acc(m['input']).ravel(); dur = max(dur, t[-1]); tr[c['target']['node'], c['target']['path']] = t, s.acc(m['output'])
        n = max(1, int(round(dur*fps)) + 1); T = np.linspace(0, dur, n); R = {}; P = {}
        for i in s.ordem:
            k = s.N[i]
            def am(path, d):
                if (i, path) not in tr: return np.tile(np.array(k.get(path, d), float), (n, 1))
                t, v = tr[i, path]
                if len(t) == 1: return np.tile(v[0], (n, 1))
                if path == 'rotation':
                    for q in range(1, len(v)):
                        if v[q] @ v[q-1] < 0: v[q] *= -1
                h = np.clip(np.searchsorted(t, T, 'right') - 1, 0, len(t) - 2); u = np.clip((T - t[h]) / (t[h+1] - t[h]), 0, 1)[:, None]; return v[h]*(1-u) + v[h+1]*u
            q, p = nl(am('rotation', [0, 0, 0, 1])), am('translation', [0, 0, 0])
            if i in s.pai: a = s.pai[i]; P[i] = P[a] + rot(R[a], p); R[i] = nl(qm(R[a], q))
            else: P[i], R[i] = p, q
        return T, {s.N[i].get('name'): R[i] for i in R}, {s.N[i].get('name'): P[i] for i in P}
def main(pasta, saida):
    A = {}; arq = lambda f: A.setdefault(f, Arq(f'{pasta}/{f}.glb')); fora = {}
    TP = {g: arq(f'rig-{g}-general').mundo('T-Pose') for g in ('medium', 'large')}
    for nome, (f, c, laco, *tempo) in GESTOS.items():
        _, R0, P0 = TP['large' if 'large' in f else 'medium']; T, R, P = arq(f).mundo(c); perna = P0['upperleg.l'][0, 1] - P0['foot.l'][0, 1]; n = len(T)
        Q = np.stack([qm(R[k], np.tile(inv(R0[k][0]), (n, 1))) for k, in CANAIS], 1); H = (P['hips'] - P0['hips'][0]) / perna; pes = []; toca = []
        for l in 'lr':
            pe, ponta = P['foot.'+l], P['toes.'+l]; d = P0['toes.'+l][0] - P0['foot.'+l][0]; G = qm(R['foot.'+l], np.tile(inv(R0['foot.'+l][0]), (n, 1)))
            sola = np.minimum(ponta[:, 1], (pe + rot(G, np.tile([0, d[1], -.35*d[2]], (n, 1))))[:, 1]) - P0['toes.'+l][0, 1]
            pes.append((ponta - P0['toes.'+l][0]) / perna); toca.append(np.clip(1.6 - (sola - min(0, sola.min())) / perna / .035, 0, 1))
        if laco == 2: # ciclo: começa quando o pé direito toca à frente
            Q, H = Q[:-1], H[:-1]; pes = [p[:-1] for p in pes]; toca = [t[:-1] for t in toca]; n -= 1; s = toca[1] > .5
            g = next(i for i in range(n) if s[i] and not s[i-1]); rol = lambda a: np.roll(a, -g, 0); Q, H = rol(Q), rol(H); pes = [rol(p) for p in pes]; toca = [rol(t) for t in toca]; H[:, 2] -= H[:, 2].mean()
            Q = np.concatenate([Q, Q[:1]]); H = np.concatenate([H, H[:1]]); pes = [np.concatenate([p, p[:1]]) for p in pes]; toca = [np.concatenate([t, t[:1]]) for t in toca]; n += 1
        for b in range(12):
            for i in range(1, n):
                if Q[i, b] @ Q[i-1, b] < 0: Q[i, b] *= -1
        q16 = (Q.reshape(n, 48) * 32767).round().astype('<i2'); p16 = (np.concatenate([H, *pes, toca[0][:, None], toca[1][:, None]], 1) * 8192).round().clip(-32767, 32767).astype('<i2')
        fora[nome] = {'n': n, 'dur': round(float(T[-1]), 4), 'laco': int(laco > 0), **({'arma': tempo[0], 'bate': tempo[1]} if tempo else {}), 'd': base64.b64encode(np.concatenate([q16, p16], 1).tobytes()).decode()}
        print(f"{nome:11s} {n:3d} quadros {T[-1]:.2f}s", 'quadril y', H[:, 1].min().round(2), H[:, 1].max().round(2), 'ponta E z', pes[0][:, 2].min().round(2), pes[0][:, 2].max().round(2), 'alto', pes[0][:, 1].max().round(2), 'toca', [round(float(t.mean()), 2) for t in toca])
    # a espada em relação à mão, na pose em T
    slot = TP['medium'][1]['handslot.r'][0]
    open(saida, 'w').write('// Gerado por masmorra/ferramentas/gestos.py a partir das animações do KayKit (Kay Lousberg, kaylousberg.com), licença CC0 1.0.\nexport const EMPUNHA = ' + json.dumps([round(float(x), 5) for x in slot]) + ';\nexport const DADOS = ' + json.dumps(fora, separators=(',', ':')) + ';\n')
main(*sys.argv[1:3])
