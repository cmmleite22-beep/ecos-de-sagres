# Pedalada — pinta as máscaras do equipamento e os mapas dos corpos gerados por gerar.py.
#
# Uso:  python3 pintar.py <pasta de saída>     (lê /tmp/corpo-<tipo>.pkl deixados por gerar.py)
#
# Para cada tipo de corpo desenha, no espaço uv da malha:
#   <tipo>-mascara.webp  R = camisola, G = calções, B = acessórios; o valor é o código do desenho
#                        camisola: 255 cor principal, 128 cor secundária, 0 acento
#                        calções:  255 cor dos calções, 0 acento (elástico da perna)
#                        acessórios: 255 sapato, 150 luva, 90 meia, 0 preto (sola, fecho, tiras)
#   <tipo>-pele.webp     RGB que multiplica a cor da pele (lábios, sombras suaves); A = cabelo, sobrancelhas, barba
#   <tipo>-relevo.webp   R = relevo (costuras, bainhas, bolsos, fecho), G = rugosidade
# e acrescenta a <tipo>.json a caixa onde a app escreve o número nas costas.
# As regiões decidem-se no corpo em 3D (pesos dos ossos, posição ao longo de cada osso, normal), por isso
# servem para qualquer tipo de corpo sem pintar à mão.
import json, os, pickle, sys
import numpy as np
from PIL import Image, ImageFilter

SAIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../public/pedalada/corpos')
S = 2048
NOMES = ['bacia', 'lombar', 'peito', 'pescoco', 'cabeca', 'coxaE', 'pernaE', 'peE', 'bracoE', 'anteE', 'maoE', 'coxaD', 'pernaD', 'peD', 'bracoD', 'anteD', 'maoD']
I = {n: i for i, n in enumerate(NOMES)}

def rasterizar(UV, tri, campos):
    """Interpola os campos por vértice para cada texel coberto por um triângulo. Devolve (campos por texel, cobertura)."""
    nC = campos.shape[1]
    out = np.zeros((S, S, nC), np.float32); cob = np.zeros((S, S), bool)
    px = np.stack([UV[:, 0] * S - 0.5, (1 - UV[:, 1]) * S - 0.5], 1)
    for t in tri:
        a, b, c = px[t[0]], px[t[1]], px[t[2]]
        x0 = int(max(0, np.floor(min(a[0], b[0], c[0])) - 1)); x1 = int(min(S - 1, np.ceil(max(a[0], b[0], c[0])) + 1))
        y0 = int(max(0, np.floor(min(a[1], b[1], c[1])) - 1)); y1 = int(min(S - 1, np.ceil(max(a[1], b[1], c[1])) + 1))
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        w2 = 1 - w0 - w1
        e = -0.6 / max(1.0, np.sqrt(abs(den)))  # margem de meio texel, para as ilhas de uv não deixarem frestas
        m = (w0 >= e) & (w1 >= e) & (w2 >= e)
        dentro = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        m &= dentro | ~cob[y0:y1 + 1, x0:x1 + 1]
        if not m.any(): continue
        val = w0[..., None] * campos[t[0]] + w1[..., None] * campos[t[1]] + w2[..., None] * campos[t[2]]
        sub = out[y0:y1 + 1, x0:x1 + 1]; sub[m] = val[m]
        cob[y0:y1 + 1, x0:x1 + 1] |= m
    return out, cob

def alargar(img, cob, n=10):
    """Estica as cores para fora das ilhas de uv (evita riscas nas costuras ao filtrar a textura)."""
    img = img.copy(); cob = cob.copy()
    for _ in range(n):
        novo = np.zeros_like(img, np.float32); cnt = np.zeros(cob.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            c = np.roll(cob, (dy, dx), (0, 1)); v = np.roll(img, (dy, dx), (0, 1))
            novo += v * c[..., None]; cnt += c
        m = (~cob) & (cnt > 0)
        img[m] = (novo[m] / cnt[m][:, None]).astype(img.dtype)
        cob |= m
    return img

def t_osso(p, a, b):
    d = b - a
    return ((p - a) @ d) / (d @ d)

def suave(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0, 1); return t * t * (3 - 2 * t)

def ruido(sem, n=S):
    r = np.random.default_rng(sem).random((n, n)).astype(np.float32)
    return r

def pintar(tipo):
    D = pickle.load(open(f'/tmp/corpo-{tipo}.pkl', 'rb'))
    P, UV, tri, pos_i, si, sw, meta = D['P'], D['UV'], D['tri'], D['pos_i'], D['si'], D['sw'], D['meta']
    O = {k: np.array(v) for k, v in meta['ossos'].items()}
    crianca = tipo in ('crianca', 'menina'); mulher = tipo == 'mulher'
    h = meta['altura'] / 1.75
    # pesos completos e normais por vértice
    W = np.zeros((len(P), 17), np.float32)
    for k in range(4): W[np.arange(len(P)), si[:, k]] += sw[:, k]
    N = np.zeros((pos_i.max() + 1, 3)); fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    for k in range(3): np.add.at(N, pos_i[tri[:, k]], fn)
    N = N[pos_i]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    # cavidades: compara a malha com ela própria alisada (fino e largo); reentrâncias escurecem, saliências clareiam
    import scipy.sparse as sp
    uniq, inv = np.unique(pos_i, return_inverse=True)
    U = np.zeros((len(uniq), 3)); np.add.at(U, inv, P); U /= np.bincount(inv)[:, None]
    Nu = np.zeros((len(uniq), 3)); np.add.at(Nu, inv, N); Nu /= np.linalg.norm(Nu, axis=1, keepdims=True) + 1e-12
    ti = inv[tri]
    ii = np.concatenate([ti[:, 0], ti[:, 1], ti[:, 2], ti[:, 1], ti[:, 2], ti[:, 0]]); jj = np.concatenate([ti[:, 1], ti[:, 2], ti[:, 0], ti[:, 0], ti[:, 1], ti[:, 2]])
    Adj = sp.coo_matrix((np.ones(len(ii)), (ii, jj)), shape=(len(uniq), len(uniq))).tocsr(); Adj.data[:] = 1
    deg = np.asarray(Adj.sum(1)).ravel(); deg[deg == 0] = 1
    def alisar(X, k):
        for _ in range(k): X = 0.5 * X + 0.5 * (Adj @ X) / deg[:, None]
        return X
    U3, U14, U40 = alisar(U, 3), alisar(U, 14), alisar(U, 40)
    cav = np.einsum('ij,ij->i', U3 - U, Nu) / 0.0012 * 0.5 + np.einsum('ij,ij->i', U14 - U, Nu) / 0.004 * 0.6 + np.einsum('ij,ij->i', U40 - U, Nu) / 0.012 * 0.6
    cav = np.clip(alisar(cav[:, None], 1)[:, 0], -1.2, 1.6)[inv]
    campos = np.concatenate([P, N, W, D['dedos'][:, None], cav[:, None]], 1).astype(np.float32)
    F, cob = rasterizar(UV, tri, campos)
    p, n, w, dedos, cav = F[..., 0:3], F[..., 3:6], F[..., 6:23], F[..., 23], F[..., 24]
    n = n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    wb = lambda *ns: sum(w[..., I[k]] for k in ns)
    bracoW, anteW, maoW = wb('bracoE', 'bracoD'), wb('anteE', 'anteD'), wb('maoE', 'maoD')
    coxaW, pernaW, peW = wb('coxaE', 'coxaD'), wb('pernaE', 'pernaD'), wb('peE', 'peD')
    cabW = wb('pescoco', 'cabeca')
    lado = np.where(z >= 0, 'E', 'D')
    def t_lado(osso):
        tE = t_osso(p.reshape(-1, 3), O[osso + 'E'][0], O[osso + 'E'][1]).reshape(S, S)
        tD = t_osso(p.reshape(-1, 3), O[osso + 'D'][0], O[osso + 'D'][1]).reshape(S, S)
        return np.where(z >= 0, tE, tD)
    tBr, tAn, tMao, tCx, tPn = t_lado('braco'), t_lado('ante'), t_lado('mao'), t_lado('coxa'), t_lado('perna')
    ancaY = O['coxaE'][0][1]; ombroY = O['bracoE'][0][1]; tornY = O['peE'][0][1]
    # bainha da camisola: por cima da anca à frente e mais comprida atrás (a cauda tapa o fundo das costas ao pedalar)
    bainha = ancaY + 0.085 * h - 0.1 * h * suave(0.1, -0.5, n[..., 0])
    manga = 0.50 if not crianca else 0.46             # a manga acaba a meio do braço
    perna_calcao = 0.80 if not mulher else 0.74       # os calções acabam acima do joelho
    if crianca: perna_calcao = 0.72

    # ---------- regiões ----------
    braco_todo = bracoW + anteW + maoW
    perna_toda = coxaW + pernaW + peW
    nuca = O['peito'][1]
    yGola = nuca[1] + 0.03 * h - 0.5 * (x - nuca[0])          # mais alta atrás, mais baixa à frente
    pescoco = (y > yGola) & (np.abs(z) < 0.1 * h) & (braco_todo < 0.5)
    tronco = (braco_todo < 0.5) & (perna_toda < 0.5) & ~pescoco
    cam = (tronco & (y > bainha)) | ((braco_todo >= 0.5) & (bracoW + wb('peito') > anteW + maoW) & (tBr < manga) & ~pescoco)
    calc = (~cam) & ~pescoco & (cabW < 0.42) & (braco_todo < 0.5) & (y <= bainha) & ((pernaW + peW) < 0.5) & ((coxaW < 0.5) | (tCx < perna_calcao))
    calc |= (~cam) & (coxaW + wb('bacia') >= 0.5) & (pernaW < 0.5) & (tCx < perna_calcao) & (braco_todo < 0.5) & (y <= bainha)
    sapato = (y < tornY + 0.03 * h) & (perna_toda > 0.5)
    sola = sapato & (y < 0.014) & (n[..., 1] < -0.35)
    meia = (~sapato) & (pernaW + peW > 0.5) & (tPn > (0.74 if not crianca else 0.7))
    luva = (maoW + anteW > 0.5) & (((maoW > 0.5) & (tMao < 0.78)) | ((anteW >= 0.5) & (tAn > 0.94)))
    # as luvas de ciclismo deixam de fora as duas últimas falanges dos dedos
    luva = (maoW + anteW > 0.5) & (((maoW > 0.5) & (dedos < 0.45)) | ((anteW >= 0.5) & (tAn > 0.94)))
    cam &= cob; calc &= cob; sapato &= cob; meia &= cob; luva &= cob

    # códigos: camisola 255 principal, 170 secundária, 85 acento; calções 255 e 128 (elástico);
    # acessórios 255 sapato, 200 luva, 140 meia, 70 preto (sola e tiras)
    lateral = cam & tronco & (np.abs(n[..., 2]) > 0.74) & False
    peitoY = ombroY - 0.165 * h
    # faixa no peito e nas costas (os lados ficam na cor principal: debaixo do braço a malha estica e a faixa ficava irregular)
    centro = np.abs(n[..., 2]) < 0.6
    faixa = cam & tronco & centro & (np.abs(y - peitoY) < 0.036 * h)
    filete = cam & tronco & centro & ((np.abs(y - (peitoY + 0.045 * h)) < 0.006 * h) | (np.abs(y - (peitoY - 0.045 * h)) < 0.006 * h))
    punho = cam & (braco_todo >= 0.5) & (tBr > manga - 0.07)
    gola = cam & (y > yGola - 0.014 * h) & (np.abs(z) < 0.1 * h) & (braco_todo < 0.5) & (y > nuca[1] - 0.09 * h)
    fim_cam = cam & tronco & (y < bainha + 0.022 * h)
    R = np.where(cam, 255, 0).astype(np.uint8)
    R[lateral | faixa] = 170
    R[filete | punho | gola] = 85
    elastico = calc & (coxaW >= 0.5) & (tCx > perna_calcao - 0.055)
    G = np.where(calc, 255, 0).astype(np.uint8); G[elastico] = 128
    B = np.zeros((S, S), np.uint8); B[meia] = 140; B[luva] = 200; B[sapato] = 255; B[sola] = 70
    for s in 'ED':  # sapato: duas tiras no peito do pé
        tPe = t_osso(p.reshape(-1, 3), O['pe' + s][0], O['pe' + s][1]).reshape(S, S)
        ms = sapato & ((z >= 0) == (s == 'E')) & (n[..., 1] > 0.35)
        B[ms & ((np.abs(tPe - 0.42) < 0.035) | (np.abs(tPe - 0.2) < 0.03))] = 70
    masc = alargar(np.stack([R, G, B], -1).astype(np.float32), cob)
    # ao alargar, os códigos misturam-se nas margens: volta-se ao código mais próximo
    cods = np.array([0, 70, 85, 128, 140, 170, 200, 255], np.float32)
    masc = cods[np.abs(masc[..., None] - cods).argmin(-1)].astype(np.uint8)
    Image.fromarray(masc, 'RGB').save(os.path.join(SAIDA, f'{tipo}-mascara.png'))

    # ---------- pele e cabelo ----------
    olho = D['olhoP'].mean(0); ex, ey = olho[0], olho[1]
    kc = np.linalg.norm(O['cabeca'][1] - O['cabeca'][0]) / 0.154   # tamanho da cabeça em relação ao homem
    cabeca = cabW > 0.5
    frente = n[..., 0]
    rd = ruido(3)
    pele = np.full((S, S, 3), 255, np.float32)
    # variação suave do tom e sombra nas dobras (onde a normal aponta para baixo)
    larga = np.asarray(Image.fromarray((ruido(5, 64) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC), np.float32) / 255
    pele *= (0.94 + 0.08 * larga)[..., None]
    pele *= (1 - 0.1 * suave(0.2, 0.9, -n[..., 1]))[..., None]
    pele *= np.clip(1 - 0.2 * cav, 0.62, 1.1)[..., None]
    # joelhos, cotovelos e nós dos dedos um pouco mais rosados
    rosado = (suave(0.12, 0.0, np.abs(tCx - 1.0)) * (coxaW + pernaW > 0.6) * (frente > 0.2) * 0.35 + suave(0.1, 0.0, np.abs(tBr - 1.0)) * (bracoW + anteW > 0.6) * (frente < 0) * 0.3)
    pele[..., 1] *= 1 - 0.1 * rosado; pele[..., 2] *= 1 - 0.12 * rosado
    # cara: lábios, faces, pálpebras
    bocaY = ey - 0.0695 * kc
    labios = cabeca & (frente > 0.25) & (np.abs(z) < 0.026 * kc * (1 - 0.6 * np.abs((y - bocaY) / (0.011 * kc)) ** 2).clip(0, 1)) & (np.abs(y - bocaY) < 0.0105 * kc) & (x > ex + 0.004 * kc)
    lab = np.asarray(Image.fromarray((labios * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2 * S / 1024)), np.float32) / 255
    cor_lab = np.array([0.80, 0.52, 0.50] if (mulher or crianca) else [0.80, 0.60, 0.56], np.float32)
    pele = pele * (1 - lab[..., None]) + pele * cor_lab * lab[..., None]
    face = cabeca & (frente > 0.2)
    bochecha = np.exp(-(((y - (ey - 0.04 * kc)) / (0.022 * kc)) ** 2 + ((np.abs(z) - 0.048 * kc) / (0.022 * kc)) ** 2)) * face
    pele[..., 1] *= 1 - 0.12 * bochecha; pele[..., 2] *= 1 - 0.14 * bochecha
    orbita = np.exp(-(((y - (ey + 0.004 * kc)) / (0.012 * kc)) ** 2 + ((np.abs(z) - 0.032 * kc) / (0.02 * kc)) ** 2)) * face
    pele *= (1 - 0.16 * orbita)[..., None]
    # linha das pestanas
    pestana = face & (np.abs(y - (ey + 0.0065 * kc)) < 0.0016 * kc) & (np.abs(np.abs(z) - 0.032 * kc) < 0.016 * kc)

    # cabelo: couro cabeludo (curto), sobrancelhas, pestanas e barba por fazer no homem
    hx, hy = x - ex, y - ey
    linha = np.where(hx > -0.035 * kc, 0.062 * kc + 0.012 * kc * (np.abs(z) / (0.06 * kc)) ** 2 * 0 - 0.02 * kc * suave(0.03 * kc, 0.075 * kc, np.abs(z)),   # testa e têmporas
             np.where(hx > -0.105 * kc, 0.02 * kc - 0.05 * kc * suave(-0.06 * kc, -0.105 * kc, hx), -0.065 * kc))                                         # por cima da orelha até à nuca
    cabelo = suave(-0.004, 0.006, hy - linha + (rd - 0.5) * 0.006) * cabeca
    # a orelha fica de fora
    orelha = np.exp(-(((hx + 0.085 * kc) / (0.022 * kc)) ** 2 + ((hy + 0.012 * kc) / (0.034 * kc)) ** 2)) * (np.abs(z) > 0.06 * kc)
    cabelo *= 1 - suave(0.35, 0.6, orelha)
    arco = ey + 0.0235 * kc + 0.006 * kc * np.cos((np.abs(z) - 0.03 * kc) / (0.03 * kc) * 1.4)
    sobr = face & (np.abs(y - arco) < (0.0036 if not mulher else 0.0026) * kc) & (np.abs(z) > 0.011 * kc) & (np.abs(z) < 0.056 * kc) & (hx > -0.03 * kc)
    sb = np.asarray(Image.fromarray((sobr * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0 * S / 1024)), np.float32) / 255
    cab_a = np.maximum(cabelo, sb * 0.85)
    cab_a = np.maximum(cab_a, pestana * 0.8)
    if tipo == 'homem':
        barba = face & (y < ey - 0.045 * kc) & (y > ey - 0.135 * kc) & ~labios
        barba_s = np.asarray(Image.fromarray((barba * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4 * S / 1024)), np.float32) / 255
        cab_a = np.maximum(cab_a, barba_s * 0.16 * (0.5 + rd))
    # fios: riscas finas no cabelo, escurecem a camada de multiplicar
    fios = 0.82 + 0.18 * np.asarray(Image.fromarray((ruido(9, 256) * 255).astype(np.uint8)).resize((S, S), Image.BILINEAR), np.float32) / 255
    cab_a = np.clip(cab_a * np.where(cabelo > 0.5, fios, 1), 0, 1)
    pele_img = alargar(np.clip(pele, 0, 255), cob).astype(np.uint8)
    Image.fromarray(pele_img, 'RGB').save(os.path.join(SAIDA, f'{tipo}-pele.png'))

    # ---------- relevo (R) e rugosidade (G) ----------
    alt = np.full((S, S), 128, np.float32)
    def borda(m, larg=1.6 * S / 1024):
        im = Image.fromarray((m * 255).astype(np.uint8))
        return np.abs(np.asarray(im.filter(ImageFilter.GaussianBlur(larg)), np.float32) / 255 - 0.5) < 0.42
    roupa = cam | calc | meia | luva | sapato
    # a roupa fica um pouco acima da pele: degrau em todas as bainhas
    grosso = np.asarray(Image.fromarray((roupa * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.3 * S / 1024)), np.float32) / 255
    alt += 46 * grosso
    alt += 18 * (np.asarray(Image.fromarray(((sapato & ~sola) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5 * S / 1024)), np.float32) / 255)
    # costuras: painéis laterais, faixa, fecho à frente, bolsos atrás
    costura = np.zeros((S, S), bool)
    costura |= cam & tronco & (np.abs(np.abs(n[..., 2]) - 0.74) < 0.03)
    fecho = cam & tronco & (frente > 0.5) & (np.abs(z) < 0.0035)
    bolsoY0, bolsoY1 = ancaY + 0.0 * h, ancaY + 0.13 * h
    costas = cam & tronco & (frente < -0.45)
    larg_b = 0.105 * h
    bolsos = costas & (((np.abs(y - bolsoY1) < 0.0028) & (np.abs(z) < larg_b)) | ((y > bolsoY0) & (y < bolsoY1) & ((np.abs(np.abs(z) - larg_b / 3) < 0.0022) | (np.abs(np.abs(z) - larg_b) < 0.0022))))
    costura |= bolsos
    costura |= calc & (np.abs(np.abs(n[..., 2]) - 0.8) < 0.025) & (coxaW > 0.5)       # painel lateral dos calções
    cs = np.asarray(Image.fromarray((costura * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8 * S / 1024)), np.float32) / 255
    alt -= 34 * cs
    alt -= 40 * (np.asarray(Image.fromarray((fecho * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7 * S / 1024)), np.float32) / 255)
    # elásticos (punho, perna, gola, bainha) ligeiramente salientes
    el = punho | elastico | gola | fim_cam
    alt += 14 * (np.asarray(Image.fromarray((el * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0 * S / 1024)), np.float32) / 255)
    # grão fino: tecido e poros
    alt += (rd - 0.5) * np.where(roupa, 9, 5)
    rug = np.full((S, S), 150, np.float32)             # pele
    rug[cam | calc | meia] = 200; rug[luva] = 185; rug[sapato] = 95; rug[sola] = 210
    rug[cab_a > 0.5] = 175; rug[labios] = 105
    rel = np.stack([np.clip(alt, 0, 255), rug, cab_a * 255], -1)  # B = cabelo, sobrancelhas e barba
    rel = alargar(rel, cob).astype(np.uint8)
    Image.fromarray(rel, 'RGB').save(os.path.join(SAIDA, f'{tipo}-relevo.png'))

    # ---------- número nas costas: para cada texel da caixa, as coordenadas (s, t) dentro dela ----------
    numY = ombroY - 0.29 * h; meiaL, meiaA = 0.105 * h, 0.08 * h
    m = cob & costas & (np.abs(z) < meiaL) & (np.abs(y - numY) < meiaA)
    num = np.zeros((S, S, 4), np.uint8)
    num[..., 0] = np.clip((0.5 - z / (2 * meiaL)) * 255, 0, 255) * m      # visto de trás, o lado +z fica à esquerda
    num[..., 1] = np.clip((0.5 - (y - numY) / (2 * meiaA)) * 255, 0, 255) * m
    num[..., 2] = 255 * m; num[..., 3] = 255
    ys, xs = np.nonzero(m); caixa = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    Image.fromarray(num, 'RGBA').convert('RGB').save(os.path.join(SAIDA, f'{tipo}-numero.png'))
    erro = 0.0
    meta_p = os.path.join(SAIDA, tipo + '.json'); mj = json.load(open(meta_p))
    # (z, y) em metros → pixels da textura (0..1, com o v a crescer para baixo)
    mj['numero'] = dict(caixa=caixa, res=S)
    mj['marcas'] = dict(bainha=float(ancaY + 0.085 * h), peitoY=float(peitoY), olho=[float(ex), float(ey)], kc=float(kc), anca=float(ancaY), ombro=float(ombroY))
    json.dump(mj, open(meta_p, 'w'))
    for nome in ('mascara', 'pele', 'relevo', 'numero'):
        im = Image.open(os.path.join(SAIDA, f'{tipo}-{nome}.png'))
        im.save(os.path.join(SAIDA, f'{tipo}-{nome}.webp'), lossless=(nome in ('mascara', 'numero')), quality=90, method=6)
        os.remove(os.path.join(SAIDA, f'{tipo}-{nome}.png'))
    print(tipo, 'cobertura %.0f%%' % (cob.mean() * 100), 'caixa do número', caixa)

if __name__ == '__main__':
    for t in (sys.argv[2:] or ['homem', 'mulher', 'crianca', 'menina']): pintar(t)
