# Pedalada — gera os corpos dos ciclistas a partir da malha base do MakeHuman (CC0).
#
# Uso:  python3 gerar.py <pasta makehuman/data> <pasta de saída>
#
# Para cada tipo (homem, mulher, crianca) aplica os alvos do MakeHuman (género, idade, músculo, peso,
# proporções e alguns detalhes de atleta), calcula as articulações do esqueleto do MakeHuman, junta os
# pesos dos 163 ossos nos 17 ossos que a Pedalada anima e grava:
#   <tipo>.bin  posições, uv, normais, índices dos ossos, pesos e triângulos
#   <tipo>.json contagens, desvios no .bin, ossos em pose de descanso e marcas (olhos, alturas)
# As regiões do equipamento (camisola, calções, luvas, sapatos, meias) e as texturas saem de pintar.py.
import json, os, sys, struct
import numpy as np

DATA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/mh/makehuman/data'
SAIDA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '../../public/pedalada/corpos')
os.makedirs(SAIDA, exist_ok=True)

# ---------- malha base ----------
def ler_obj(caminho):
    v, vt, faces, grupo = [], [], [], None
    for linha in open(caminho):
        p = linha.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': grupo = p[1]
        elif p[0] == 'f':
            f = [(int(a.split('/')[0]) - 1, int(a.split('/')[1]) - 1) for a in p[1:]]
            faces.append((grupo, f))
    return np.array(v, np.float64), np.array(vt, np.float64), faces

V0, VT, FACES = ler_obj(os.path.join(DATA, '3dobjs/base.obj'))
NV = len(V0)

def ler_alvo(nome):
    d = np.zeros((NV, 3))
    for linha in open(os.path.join(DATA, 'targets', nome)):
        if linha.startswith('#') or not linha.strip(): continue
        p = linha.split()
        d[int(p[0])] = [float(p[1]), float(p[2]), float(p[3])]
    return d

# ---------- valores das macros (como em apps/human.py do MakeHuman) ----------
def macros(gender, age, muscle, weight, height, prop, cup=0.5, firm=0.5):
    m = {'male': gender, 'female': 1 - gender}
    if age < 0.5:
        m['old'] = 0; m['baby'] = max(0, 1 - age * 5.333); m['young'] = max(0, (age - 0.1875) * 3.2)
        m['child'] = max(0, min(1, 5.333 * age) - m['young'])
    else:
        m['child'] = m['baby'] = 0; m['old'] = max(0, age * 2 - 1); m['young'] = 1 - m['old']
    for nome, x in (('muscle', muscle), ('weight', weight)):
        m['max' + nome] = max(0, x * 2 - 1); m['min' + nome] = max(0, 1 - x * 2); m['average' + nome] = 1 - m['max' + nome] - m['min' + nome]
    m['maxheight'] = max(0, height * 2 - 1); m['minheight'] = max(0, 1 - height * 2)
    m['idealproportions'] = max(0, prop * 2 - 1); m['uncommonproportions'] = max(0, 1 - prop * 2)
    m['maxcup'] = max(0, cup * 2 - 1); m['mincup'] = max(0, 1 - cup * 2); m['averagecup'] = 1 - m['maxcup'] - m['mincup']
    m['maxfirmness'] = max(0, firm * 2 - 1); m['minfirmness'] = max(0, 1 - firm * 2); m['averagefirmness'] = 1 - m['maxfirmness'] - m['minfirmness']
    m['caucasian'] = 1.0; m['african'] = 0.0; m['asian'] = 0.0; m['universal'] = 1.0
    return m

def peso_alvo(nome, m):
    w = 1.0
    for t in nome[:-7].split('-'):
        if t not in m: return 0.0
        w *= m[t]
        if w == 0: return 0.0
    return w

_cache = {}
def alvo(nome):
    if nome not in _cache: _cache[nome] = ler_alvo(nome)
    return _cache[nome]

def aplicar_macros(V, m):
    for pasta in ('macrodetails', 'macrodetails/height', 'macrodetails/proportions', 'breast'):
        for f in sorted(os.listdir(os.path.join(DATA, 'targets', pasta))):
            if not f.endswith('.target'): continue
            if pasta == 'macrodetails' and not (f.startswith('universal') or f.split('-')[0] in ('caucasian', 'african', 'asian')): continue
            if pasta == 'breast' and not ('cup' in f): continue
            w = peso_alvo(f, m)
            if w > 1e-4: V += w * alvo(pasta + '/' + f)
    return V

def detalhe(V, nome, x):
    """x em [-1, 1]: aplica <nome>-decr ou <nome>-incr (com l-/r- para os membros)."""
    if abs(x) < 1e-6: return V
    lado = 'incr' if x > 0 else 'decr'
    pasta, base = nome.split('/')
    for pre in (['l-', 'r-'] if pasta == 'armslegs' else ['']):
        V += abs(x) * alvo(f'{pasta}/{pre}{base}-{lado}.target')
    return V

def aplicar(V, nome, x):
    if abs(x) > 1e-6: V += x * alvo(nome)
    return V

# ---------- tipos de corpo ----------
TIPOS = {
    # atleta de estrada: magro, pernas fortes, ombros proporcionados
    'homem': dict(macro=(1.0, 0.5, 0.84, 0.42, 0.5, 0.9), det=[
        ('armslegs/upperleg-muscle', 0.9), ('armslegs/lowerleg-muscle', 0.9), ('armslegs/lowerarm-muscle', 0.5),
        ('armslegs/upperarm-muscle', 0.2), ('armslegs/upperarm-shoulder-muscle', 0.2), ('torso/torso-vshape', 0.25),
        ('stomach/stomach-tone', 0.0), ('armslegs/upperleg-fat', -0.3), ('armslegs/lowerleg-fat', -0.3), ('torso/torso-muscle-pectoral', 0.15)],
        um=['stomach/stomach-pregnant-decr.target', 0.25]),
    'mulher': dict(macro=(0.0, 0.5, 0.68, 0.42, 0.55, 0.9), cup=0.42, firm=0.75, det=[
        ('armslegs/upperleg-muscle', 0.7), ('armslegs/lowerleg-muscle', 0.7), ('armslegs/lowerarm-muscle', 0.3),
        ('armslegs/upperarm-muscle', 0.15), ('armslegs/upperarm-shoulder-muscle', 0.15), ('armslegs/upperleg-fat', -0.25),
        ('armslegs/lowerleg-fat', -0.2)], um=['stomach/stomach-pregnant-decr.target', 0.3]),
    # criança de 9 a 10 anos (idade 0,17 ≈ 9 anos no MakeHuman): proporções infantis, sem músculo marcado
    'crianca': dict(macro=(0.62, 0.172, 0.5, 0.45, 0.62, 0.75), det=[('armslegs/lowerleg-muscle', 0.15), ('armslegs/upperleg-muscle', 0.1)], um=None),
    'menina': dict(macro=(0.3, 0.172, 0.5, 0.45, 0.6, 0.75), det=[('armslegs/lowerleg-muscle', 0.12), ('armslegs/upperleg-muscle', 0.08)], um=None),
}

# ---------- esqueleto ----------
SK = json.load(open(os.path.join(DATA, 'rigs/default.mhskel')))
PESOS = json.load(open(os.path.join(DATA, 'rigs/default_weights.mhw')))['weights']

def junta(V, nome):
    return V[SK['joints'][nome]].mean(axis=0)
def cabeca_osso(V, b): return junta(V, SK['bones'][b]['head'])
def cauda_osso(V, b): return junta(V, SK['bones'][b]['tail'])

# ossos da Pedalada (o mesmo nome e ordem que mundo3d-corpo.js usa)
NOMES = ['bacia', 'lombar', 'peito', 'pescoco', 'cabeca', 'coxaE', 'pernaE', 'peE', 'bracoE', 'anteE', 'maoE', 'coxaD', 'pernaD', 'peD', 'bracoD', 'anteD', 'maoD']
# na Pedalada o lado «E» fica em +z; com a figura virada para +x, isso é o lado direito do MakeHuman (.R)
def destino(osso):
    lado = 'E' if osso.endswith('.R') else 'D' if osso.endswith('.L') else ''
    o = osso.split('.')[0]
    if o in ('root', 'spine05'): return 'bacia'
    if o.startswith('pelvis'): return 'bacia'
    if o in ('spine04', 'spine03'): return 'lombar'
    if o in ('spine02', 'spine01') or o.startswith('clavicle') or o.startswith('breast'): return 'peito'
    if o.startswith('neck'): return 'pescoco'
    if o.startswith('shoulder01'): return [('peito', 0.55), ('braco' + lado, 0.45)]  # o ombro divide-se entre o tronco e o braço
    if o.startswith('upperarm'): return 'braco' + lado
    if o.startswith('lowerarm'): return 'ante' + lado
    if o.startswith('wrist') or o.startswith('metacarpal') or o.startswith('finger'): return 'mao' + lado
    if o.startswith('upperleg'): return 'coxa' + lado
    if o.startswith('lowerleg'): return 'perna' + lado
    if o.startswith('foot') or o.startswith('toe'): return 'pe' + lado
    return 'cabeca'

# MakeHuman: decímetros, y para cima, virado para +z, lado esquerdo em +x  →  Pedalada: metros, virado para +x
def converter(p):
    p = np.asarray(p, np.float64) * 0.1
    return np.stack([p[..., 2], p[..., 1], -p[..., 0]], -1)

# ---------- malha só do corpo (sem ajudantes) ----------
corpo_faces = [f for g, f in FACES if g == 'body']
usados = sorted({vi for f in corpo_faces for vi, _ in f})

def construir(tipo, cfg):
    V = V0.copy()
    g, a, mu, w, h, pr = cfg['macro']
    m = macros(g, a, mu, w, h, pr, cfg.get('cup', 0.5), cfg.get('firm', 0.5))
    aplicar_macros(V, m)
    for nome, x in cfg['det']: detalhe(V, nome, x)
    if cfg.get('um'): aplicar(V, cfg['um'][0], cfg['um'][1])
    fechar_maos(V)

    # vértices: um por par (posição, uv), porque a malha do MakeHuman tem costuras de uv
    chave, pos_i, uv_i, tri = {}, [], [], []
    for f in corpo_faces:
        ids = []
        for vi, ti in f:
            k = (vi, ti)
            if k not in chave:
                chave[k] = len(pos_i); pos_i.append(vi); uv_i.append(ti)
            ids.append(chave[k])
        for i in range(1, len(ids) - 1): tri.append([ids[0], ids[i], ids[i + 1]])
    pos_i = np.array(pos_i); tri = np.array(tri, np.uint32)
    P = converter(V[pos_i]); UV = VT[np.array(uv_i)]
    # pés no chão
    chao = P[:, 1].min(); P[:, 1] -= chao

    # pesos: soma dos ossos do MakeHuman que vão para o mesmo osso da Pedalada; ficam os 4 maiores
    W = np.zeros((NV, len(NOMES)))
    for osso, lista in PESOS.items():
        d = destino(osso)
        for nome, f in (d if isinstance(d, list) else [(d, 1.0)]):
            j = NOMES.index(nome)
            for vi, pw in lista: W[vi, j] += pw * f
    Wv = W[pos_i]
    ordem = np.argsort(-Wv, axis=1)[:, :4]
    pw = np.take_along_axis(Wv, ordem, 1)
    s = pw.sum(1, keepdims=True); s[s == 0] = 1; pw = pw / s
    dedos = np.zeros(NV)
    for osso, lista in PESOS.items():
        o = osso.split('.')[0]
        if o.startswith('finger') and o[-1] in '23':
            for vi, pw_ in lista: dedos[vi] += pw_
    dedos = dedos[pos_i]
    sem = Wv.sum(1) == 0
    if sem.any(): print(tipo, 'vértices sem peso:', sem.sum())

    # ossos em pose de descanso: [cabeça, cauda]
    J = lambda b: converter(cabeca_osso(V, b)) - [0, chao, 0]
    T = lambda b: converter(cauda_osso(V, b)) - [0, chao, 0]
    ossos = {
        'bacia': [J('root'), J('spine04')], 'lombar': [J('spine04'), J('spine02')], 'peito': [J('spine02'), J('neck01')],
        'pescoco': [J('neck01'), J('head')], 'cabeca': [J('head'), T('head')],
    }
    for lado, mh in (('E', 'R'), ('D', 'L')):
        ossos['coxa' + lado] = [J(f'upperleg01.{mh}'), J(f'lowerleg01.{mh}')]
        ossos['perna' + lado] = [J(f'lowerleg01.{mh}'), J(f'foot.{mh}')]
        ossos['pe' + lado] = [J(f'foot.{mh}'), T(f'toe3-1.{mh}')]
        ossos['braco' + lado] = [J(f'upperarm01.{mh}'), J(f'lowerarm01.{mh}')]
        ossos['ante' + lado] = [J(f'lowerarm01.{mh}'), J(f'wrist.{mh}')]
        pulso = J(f'wrist.{mh}'); ossos['mao' + lado] = [pulso, pulso + (J(f'finger3-1.{mh}') - pulso) * 1.45]
    ossos = {k: [list(map(float, x)) for x in v] for k, v in ossos.items()}

    # olhos (malha de olho do MakeHuman, ajustada como roupa .mhclo)
    olho = olhos(V, chao)
    # sapatos: dedos alisados num só volume, um pouco mais cheio, e sola plana
    sapatos(P, tri, pos_i, Wv, ossos)

    altura = float(P[:, 1].max())
    # medidas da cabeça, para o capacete, os óculos e o cabelo assentarem em cada tipo de corpo
    ey = float(olho['P'][:, 1].mean()); ex = float(olho['P'][:, 0].mean())
    cb = P[Wv[:, NOMES.index('cabeca')] > 0.9]
    alto = cb[cb[:, 1] > ey + 0.02]
    testa = cb[(np.abs(cb[:, 1] - (ey + 0.05)) < 0.008) & (np.abs(cb[:, 2]) < 0.02)]
    cab = dict(topo=float(cb[:, 1].max()), tras=float(alto[:, 0].min()), testa=float(testa[:, 0].max()), larg=float(np.abs(alto[:, 2]).max()),
               olho=[ex, ey], olhoZ=float(np.abs(olho['P'][:, 2]).mean()), base=ossos['cabeca'][0])
    meta = dict(tipo=tipo, nv=len(P), nt=len(tri), altura=altura, ossos=ossos, nomes=NOMES, olhos=olho['meta'], cabeca=cab)
    olho['dedos'] = dedos
    return P, UV, pos_i, tri, ordem.astype(np.uint8), pw, meta, olho, V

def rot(eixo, ang):
    eixo = eixo / np.linalg.norm(eixo); x, y, z = eixo; c, s_ = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s_, x*z*C + y*s_], [y*x*C + z*s_, c + y*y*C, y*z*C - x*s_], [z*x*C - y*s_, z*y*C + x*s_, c + z*z*C]])

# ângulo de cada falange (rad): mão a agarrar o corpo da manete
CURVA = {1: (0.25, 0.35, 0.3), 2: (0.85, 1.05, 0.55), 3: (0.95, 1.1, 0.6), 4: (1.0, 1.1, 0.6), 5: (1.05, 1.1, 0.6)}
def fechar_maos(V):
    """Fecha os dedos com o esqueleto do MakeHuman (cinemática direta + pesos), na pose de descanso."""
    B = SK['bones']
    J = {b: cabeca_osso(V, b) for b in B}; Tl = {b: cauda_osso(V, b) for b in B}
    novo = V.copy(); soma_w = np.zeros(NV); acum = np.zeros_like(V)
    for s in ('L', 'R'):
        pulso = J['wrist.' + s]
        n = np.cross(J['finger2-1.' + s] - pulso, J['finger5-1.' + s] - pulso); n /= np.linalg.norm(n)
        centro_x = 0.0
        if np.sign(n[0]) == np.sign(pulso[0]): n = -n  # a palma fica virada para o meio do corpo
        M = {}
        def transf(b):
            if b in M: return M[b]
            pai = B[b]['parent']
            Mp = transf(pai) if pai and (pai.startswith('finger') or pai.startswith('metacarpal')) else (np.eye(3), np.zeros(3))
            R, t = np.eye(3), np.zeros(3)
            nome = b.split('.')[0]
            if nome.startswith('finger'):
                dedo, fal = int(nome[6]), int(nome[8])
                d = Tl[b] - J[b]; d /= np.linalg.norm(d)
                eixo = np.cross(d, n) if dedo > 1 else np.cross(d, n) * 0.6 + d * 0.0
                ang = CURVA[dedo][fal - 1]
                R = rot(eixo, ang); t = J[b] - R @ J[b]
            # composição: primeiro a própria rotação, depois a do pai
            Rp, tp = Mp
            M[b] = (Rp @ R, Rp @ t + tp)
            return M[b]
        for b in B:
            if not b.endswith('.' + s): continue
            nome = b.split('.')[0]
            if not (nome.startswith('finger') or nome.startswith('metacarpal')): continue
            R, t = transf(b)
            for vi, w in PESOS.get(b, []):
                acum[vi] += w * (R @ V[vi] + t); soma_w[vi] += w
    m = soma_w > 0
    V[m] = acum[m] + (1 - soma_w[m])[:, None] * V[m]
    return V

def vizinhos(tri, n):
    import scipy.sparse as sp
    i = np.concatenate([tri[:, 0], tri[:, 1], tri[:, 2], tri[:, 1], tri[:, 2], tri[:, 0]])
    j = np.concatenate([tri[:, 1], tri[:, 2], tri[:, 0], tri[:, 0], tri[:, 1], tri[:, 2]])
    A = sp.coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr(); A.data[:] = 1
    return A

def sapatos(P, tri, pos_i, Wv, ossos):
    """Os pés do MakeHuman são descalços: alisa os dedos (sapato fechado), engrossa um pouco e aplana a sola."""
    pe = Wv[:, NOMES.index('peE')] + Wv[:, NOMES.index('peD')]
    torn = min(ossos['peE'][0][1], ossos['peD'][0][1])
    zona = (pe > 0.3) | (P[:, 1] < torn + 0.02)
    # vértices repetidos (costuras de uv) andam juntos: trabalha-se nas posições únicas
    uniq, inv = np.unique(pos_i, return_inverse=True)
    U = np.zeros((len(uniq), 3)); np.add.at(U, inv, P); cnt = np.bincount(inv); U /= cnt[:, None]
    Z = np.zeros(len(uniq), bool); np.add.at(Z, inv, zona)
    A = vizinhos(inv[tri], len(uniq))
    deg = np.asarray(A.sum(1)).ravel(); deg[deg == 0] = 1
    # biqueira: os dedos passam a um só volume liso — cada vértice vai para a casca de uma secção oval do pé
    for s in 'ED':
        torn, ponta = np.array(ossos['pe' + s][0]), np.array(ossos['pe' + s][1])
        lado = (U[:, 2] > 0) == (s == 'E')
        x0 = torn[0] + 0.5 * (ponta[0] - torn[0])
        m = Z & lado & (U[:, 0] > x0)
        if not m.any(): continue
        X = U[m]; xmax = X[:, 0].max()
        bordas = np.linspace(x0, xmax + 1e-6, 11); cen = (bordas[:-1] + bordas[1:]) / 2
        ext = []
        for i in range(10):
            f = (X[:, 0] >= bordas[i]) & (X[:, 0] <= bordas[i + 1])
            q = X[f] if f.any() else X
            ext.append([q[:, 1].min(), q[:, 1].max(), q[:, 2].min(), q[:, 2].max()])
        ext = np.array(ext)
        # a ponta fecha em arco: as medidas encolhem até zero na ponta
        e = np.stack([np.interp(X[:, 0], cen, ext[:, k]) for k in range(4)], 1)
        fecho = np.sqrt(np.clip(1 - ((X[:, 0] - x0) / (xmax - x0 + 0.004)) ** 2.6, 0.02, 1))
        cy, cz = (e[:, 0] + e[:, 1]) / 2, (e[:, 2] + e[:, 3]) / 2
        hy, hz = (e[:, 1] - e[:, 0]) / 2 + 1e-5, (e[:, 3] - e[:, 2]) / 2 + 1e-5
        hy_f = np.interp(X[:, 0], [x0, xmax], [hy.max(), hy.max() * 0.8]) * fecho
        hz_f = np.interp(X[:, 0], [x0, xmax], [np.interp(x0, cen, (ext[:, 3] - ext[:, 2]) / 2), np.interp(x0, cen, (ext[:, 3] - ext[:, 2]) / 2) * 0.86]) * fecho
        dy, dz = (X[:, 1] - cy) / hy, (X[:, 2] - cz) / hz
        r = (np.abs(dy) ** 2.4 + np.abs(dz) ** 2.4) ** (1 / 2.4) + 1e-6
        # centro da secção: fixo ao longo do pé, para a biqueira não ondular
        cyf = np.interp(X[:, 0], [x0, xmax], [np.interp(x0, cen, (ext[:, 0] + ext[:, 1]) / 2), np.interp(x0, cen, (ext[:, 0] + ext[:, 1]) / 2) * 0.85])
        czf = np.interp(X[:, 0], cen, np.convolve((ext[:, 2] + ext[:, 3]) / 2, np.ones(3) / 3, mode='same') if False else (ext[:, 2] + ext[:, 3]) / 2)
        alvo = np.stack([X[:, 0], cyf + dy / r * hy_f, czf + dz / r * hz_f], 1)
        k = np.clip((X[:, 0] - x0) / 0.018, 0, 1)[:, None]
        U[m] = X * (1 - k) + alvo * k
    for i in range(6):
        L = (A @ U) / deg[:, None]
        U[Z] = U[Z] * 0.5 + L[Z] * 0.5
    # engrossar ao longo da normal e sola plana
    N = np.zeros_like(U); t = inv[tri]
    fn = np.cross(U[t[:, 1]] - U[t[:, 0]], U[t[:, 2]] - U[t[:, 0]])
    for k in range(3): np.add.at(N, t[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    U[Z] += N[Z] * 0.006
    sola = Z & (U[:, 1] < 0.018)
    U[sola, 1] = np.maximum(0.0, U[sola, 1] * 0.25)
    P[:] = U[inv]

def olhos(V, chao):
    d = os.path.join(DATA, 'eyes/low-poly')
    vo, vto, fo = ler_obj(os.path.join(d, 'low-poly.obj'))
    linhas = [l.split() for l in open(os.path.join(d, 'low-poly.mhclo'))]
    esc, refs, a_ler = {}, [], False
    for p in linhas:
        if not p or p[0].startswith('#'): continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): esc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
        elif p[0] == 'verts': a_ler = True
        elif a_ler and len(p) == 9:
            refs.append([int(p[0]), int(p[1]), int(p[2]), float(p[3]), float(p[4]), float(p[5]), float(p[6]), float(p[7]), float(p[8])])
        elif a_ler and len(p) == 1:
            refs.append([int(p[0]), int(p[0]), int(p[0]), 1, 0, 0, 0, 0, 0])
    s = np.array([abs(V[esc[e][0]][i] - V[esc[e][1]][i]) / esc[e][2] for i, e in enumerate('xyz')])
    pos = np.array([r[3] * V[r[0]] + r[4] * V[r[1]] + r[5] * V[r[2]] + np.array(r[6:9]) * s for r in refs])
    P = converter(pos) - [0, chao, 0]
    chave, uv, ids_p, tri = {}, [], [], []
    for _, f in fo:
        ids = []
        for vi, ti in f:
            if (vi, ti) not in chave: chave[(vi, ti)] = len(ids_p); ids_p.append(vi); uv.append(vto[ti])
            ids.append(chave[(vi, ti)])
        for i in range(1, len(ids) - 1): tri.append([ids[0], ids[i], ids[i + 1]])
    P = P[np.array(ids_p)]
    return dict(P=P.astype(np.float32), UV=np.array(uv, np.float32), tri=np.array(tri, np.uint32),
                meta=dict(nv=len(P), nt=len(tri), centro=list(map(float, P.mean(0)))))

def normais(P, tri):
    N = np.zeros_like(P)
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    fn = np.cross(b - a, c - a)
    for i in range(3): np.add.at(N, tri[:, i], fn)
    return N

def gravar(tipo, P, UV, pos_i, tri, si, sw, meta, olho):
    # normais: soma pelas posições originais (os vértices repetidos nas costuras de uv ficam com a mesma normal)
    N = np.zeros((pos_i.max() + 1, 3))
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    fn = np.cross(b - a, c - a)
    for i in range(3): np.add.at(N, pos_i[tri[:, i]], fn)
    N = N[pos_i]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    partes, off = [], {}
    def junta_parte(nome, arr):
        b = arr.tobytes(); pad = (-len(b)) % 4
        off[nome] = [sum(len(x) for x in partes), len(b)]
        partes.append(b + b'\0' * pad)
    junta_parte('pos', P.astype(np.float32)); junta_parte('uv', UV.astype(np.float32)); junta_parte('nor', N.astype(np.float32))
    junta_parte('si', si); junta_parte('sw', np.round(sw * 255).astype(np.uint8))
    junta_parte('tri', tri.astype(np.uint16 if meta['nv'] < 65536 else np.uint32))
    junta_parte('olhoPos', olho['P']); junta_parte('olhoUv', olho['UV']); junta_parte('olhoTri', olho['tri'].astype(np.uint16))
    meta['bin'] = off
    open(os.path.join(SAIDA, tipo + '.bin'), 'wb').write(b''.join(partes))
    json.dump(meta, open(os.path.join(SAIDA, tipo + '.json'), 'w'))

def reduzir(P, UV, pos_i, tri, si, sw, alvo):
    """Versão leve da malha (TV e bots ao longe): simplificação por quádricas com as costuras de uv fixas,
    e cada vértice novo herda uv e pesos do vértice original mais próximo."""
    import pyfqmr
    from scipy.spatial import cKDTree
    s = pyfqmr.Simplify()
    s.setMesh(P.astype(np.float64), tri.astype(np.int32))
    s.simplify_mesh(target_count=alvo, aggressiveness=6, preserve_border=True, verbose=False)
    V2, F2, _ = s.getMesh()
    arv = cKDTree(P)
    perto = arv.query_ball_point(V2, 1e-7)
    _, mais = arv.query(V2)
    cand = [c if c else [int(m)] for c, m in zip(perto, mais)]
    chave, novos, tri2 = {}, [], []
    for f in F2:
        # nos vértices repetidos nas costuras escolhe-se a cópia cuja uv está mais perto das outras pontas
        ref = [UV[cand[v][0]] for v in f]
        esc = []
        for k, v in enumerate(f):
            c = cand[v]
            if len(c) > 1:
                outros = [UV[cand[f[j]][0]] for j in range(3) if j != k and len(cand[f[j]]) == 1] or [ref[(k + 1) % 3]]
                c = [min(c, key=lambda i: sum(np.abs(UV[i] - o).sum() for o in outros))]
            esc.append(c[0])
        ids = []
        for v, o in zip(f, esc):
            if (v, o) not in chave: chave[(v, o)] = len(novos); novos.append((v, o))
            ids.append(chave[(v, o)])
        tri2.append(ids)
    novos = np.array(novos)
    return V2[novos[:, 0]], UV[novos[:, 1]], novos[:, 0], np.array(tri2, np.uint32), si[novos[:, 1]], sw[novos[:, 1]]

if __name__ == '__main__':
    import pickle
    for tipo, cfg in TIPOS.items():
        P, UV, pos_i, tri, si, sw, meta, olho, V = construir(tipo, cfg)
        gravar(tipo, P, UV, pos_i, tri, si, sw, meta, olho)
        # guarda o necessário para pintar.py (regiões do equipamento)
        pickle.dump(dict(P=P, UV=UV, tri=tri, pos_i=pos_i, si=si, sw=sw, meta=meta, olhoP=olho['P'], dedos=olho['dedos']), open(os.path.join('/tmp', 'corpo-' + tipo + '.pkl'), 'wb'))
        print(tipo, 'vértices', meta['nv'], 'triângulos', meta['nt'], 'altura %.3f m' % meta['altura'])
        P2, UV2, pi2, tri2, si2, sw2 = reduzir(P, UV, pos_i, tri, si, sw, 6000)
        meta2 = dict(meta, nv=len(P2), nt=len(tri2))
        gravar(tipo + '-leve', P2, UV2, pi2, tri2, si2, sw2, meta2, olho)
        m_ = json.load(open(os.path.join(SAIDA, tipo + '.json'))); m_['leve'] = dict(nv=meta2['nv'], nt=meta2['nt'], bin=meta2['bin']); json.dump(m_, open(os.path.join(SAIDA, tipo + '.json'), 'w'))
        os.remove(os.path.join(SAIDA, tipo + '-leve.json'))
        print('   versão leve: vértices', len(P2), 'triângulos', len(tri2))
