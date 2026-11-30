#!/usr/bin/env python3
"""Monta as texturas dos graficos novos da Pedalada a partir de material CC0 da Poly Haven.
Uso: python3 montar.py <pasta com os ficheiros originais> <pasta de saida>
Os originais descarregam-se com descarregar.py (nomes <asset>__<mapa>.jpg)."""
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
random.seed(7)

Image.MAX_IMAGE_PIXELS = None  # a fotografia do ceu e grande
def abrir(nome, modo='RGB'):
    caminho = os.path.join(SRC, nome)
    if not os.path.exists(caminho): caminho = caminho.rsplit('.', 1)[0] + '.png'  # os mapas dos modelos vem em PNG
    return Image.open(caminho).convert(modo)

def guardar_jpg(im, nome, q=82):
    im.convert('RGB').save(os.path.join(OUT, nome), quality=q, optimize=True)

def chao(asset, saida, tam=1024, cor=None):
    d = abrir(asset + '__Diffuse.jpg').resize((tam, tam), Image.LANCZOS)
    if cor: d = cor(d)
    guardar_jpg(d, saida + '.jpg')
    n = abrir(asset + '__nor_gl.jpg').resize((tam, tam), Image.LANCZOS)
    guardar_jpg(n, saida + '_n.jpg', 85)

# ---------- chao, estrada, casca, muro ----------
chao('asphalt_02', 'asfalto')
def verde(im):
    # o chao de bosque original e acastanhado: puxa-se para o verde humido de Sintra
    a = np.asarray(im).astype(np.float32) * np.array([0.80, 1.04, 0.66], np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
chao('forrest_ground_01', 'erva', cor=verde)
# vista aerea de prado com afloramentos: da variedade ao longe, sem repeticao visivel
guardar_jpg(abrir('rocky_terrain_02__Diffuse.jpg').resize((512, 512), Image.LANCZOS), 'macro.jpg', 84)
chao('forest_leaves_02', 'folhada')
chao('mossy_rock', 'rocha')
chao('mossy_stone_wall', 'muro')
chao('bark_brown_02', 'casca', 512)
chao('pine_bark', 'casca_pinho', 512)

# ---------- recortes com transparencia ----------
def rgba(asset, dif, alfa):
    d = abrir(f'{asset}__{dif}.jpg')
    a = abrir(f'{asset}__{alfa}.jpg', 'L').resize(d.size)
    d.putalpha(a)
    return d

def componentes(im, minimo=900, limiar=110):
    """Separa os recortes de um atlas (componentes ligados do canal alfa)."""
    a = np.array(im.getchannel('A')) > limiar
    h, w = a.shape
    visto = np.zeros_like(a, bool)
    caixas = []
    for y0 in range(0, h, 4):
        for x0 in range(0, w, 4):
            if a[y0, x0] and not visto[y0, x0]:
                pilha = [(y0, x0)]; visto[y0, x0] = True
                x1 = x2 = x0; y1 = y2 = y0; n = 0
                while pilha:
                    y, x = pilha.pop(); n += 1
                    x1 = min(x1, x); x2 = max(x2, x); y1 = min(y1, y); y2 = max(y2, y)
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (2, 0), (-2, 0), (0, 2), (0, -2)):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < h and 0 <= xx < w and a[yy, xx] and not visto[yy, xx]:
                            visto[yy, xx] = True; pilha.append((yy, xx))
                if n >= minimo: caixas.append((x1, y1, x2 + 1, y2 + 1, n))
    return [im.crop(c[:4]) for c in sorted(caixas, key=lambda c: -c[4])]

def tingir(im, f, sat=1.0):
    r, g, b, a = im.split()
    rgb = Image.merge('RGB', (r, g, b))
    rgb = ImageEnhance.Brightness(rgb).enhance(f)
    if sat != 1.0: rgb = ImageEnhance.Color(rgb).enhance(sat)
    rgb.putalpha(a)
    return rgb

def colar(tela, recorte, cx, cy, ang, esc, brilho=1.0):
    r = recorte.resize((max(2, int(recorte.width * esc)), max(2, int(recorte.height * esc))), Image.LANCZOS)
    r = tingir(r, brilho).rotate(ang, expand=True, resample=Image.BICUBIC)
    tela.alpha_composite(r, (int(cx - r.width / 2), int(cy - r.height / 2)))

def ramo_folhas(folhas, tam=512, n=46, esc=0.34):
    """Um ramo visto de frente: galhos a abrir da base e folhas ao longo deles."""
    t = Image.new('RGBA', (tam, tam), (0, 0, 0, 0))
    ds = ImageDraw.Draw(t)
    base = (tam * 0.5, tam * 0.97)
    pontos = []
    for g in range(7):
        ang = math.radians(-90 + (g - 3) * 19 + random.uniform(-6, 6))
        comp = tam * random.uniform(0.62, 0.9)
        x, y = base
        passos = 9
        for i in range(passos):
            a2 = ang + math.radians(random.uniform(-9, 9))
            nx, ny = x + math.cos(a2) * comp / passos, y + math.sin(a2) * comp / passos
            ds.line([(x, y), (nx, ny)], fill=(58, 44, 30, 255), width=max(1, int(5 * (1 - i / passos)) + 1))
            x, y = nx, ny
            if i > 1: pontos.append((x, y, a2))
    random.shuffle(pontos)
    # folhas de tras (mais escuras) primeiro
    for k, (x, y, a2) in enumerate(pontos[:n]):
        f = random.choice(folhas)
        lado = random.choice((-1, 1))
        colar(t, f, x + random.uniform(-14, 14), y + random.uniform(-14, 14), -math.degrees(a2) - 90 + lado * random.uniform(25, 80), esc * random.uniform(0.75, 1.2), 0.62 + 0.5 * k / n)
    return t

def ramo_agulhas(raminhos, tam=512, n=16, esc=0.9):
    """Ramo de conifera: raminhos em leque, a pender um pouco."""
    t = Image.new('RGBA', (tam, tam), (0, 0, 0, 0))
    ds = ImageDraw.Draw(t)
    ds.line([(tam * 0.5, tam * 0.98), (tam * 0.5, tam * 0.12)], fill=(60, 46, 34, 255), width=5)
    for k in range(n):
        y = tam * (0.9 - 0.8 * k / n)
        for lado in (-1, 1):
            f = random.choice(raminhos)
            ang = lado * random.uniform(48, 78)
            e = esc * (0.55 + 0.45 * (1 - k / n)) * random.uniform(0.85, 1.1)
            alc = f.height * e * 0.45
            colar(t, f, tam * 0.5 - math.sin(math.radians(ang)) * alc, y - math.cos(math.radians(ang)) * alc, ang, e, 0.7 + 0.4 * random.random())
    colar(t, raminhos[0], tam * 0.5, tam * 0.16, 0, esc * 0.6, 1.05)
    return t

folhas = [f for f in componentes(rgba('island_tree_02', 'leaves_diff', 'leaves_alpha')) if f.height > 60][:8]
at = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
at.alpha_composite(ramo_folhas(folhas, n=120, esc=0.22), (0, 0))
at.alpha_composite(ramo_folhas(folhas, n=100, esc=0.25), (512, 0))
abeto = [f for f in componentes(rgba('fir_tree_01', 'twig_diff', 'twig_alpha'), 500) if f.width < 400 and f.height < 400][:5]
abeto = [f if f.height >= f.width else f.rotate(90, expand=True) for f in abeto]
at.alpha_composite(ramo_agulhas(abeto, esc=0.75), (0, 512))
_p = rgba('pine_tree_01', 'twig_diff', 'twig_alpha')
pinho = componentes(_p.crop((0, 0, int(_p.width * 0.19), int(_p.height * 0.45))), 500)[:1]
def tufo_pinho(tam=512):
    t = Image.new('RGBA', (tam, tam), (0, 0, 0, 0))
    for k in range(34):
        f = random.choice(pinho)
        ang = random.uniform(-150, 150)
        r = tam * random.uniform(0.05, 0.3)
        colar(t, f, tam * 0.5 + math.sin(math.radians(-ang)) * r, tam * 0.52 - math.cos(math.radians(ang)) * r * 0.8, ang, 0.9 * random.uniform(0.8, 1.2), 0.6 + 0.55 * k / 34)
    return t
at.alpha_composite(tufo_pinho(), (512, 512))

def sangrar(im, voltas=6):
    """Espalha a cor para fora do recorte, para nao aparecerem orlas escuras ao reduzir a textura."""
    a = im.getchannel('A')
    base = im.copy()
    cor = Image.new('RGBA', im.size, (0, 0, 0, 0))
    for _ in range(voltas):
        esb = base.filter(ImageFilter.GaussianBlur(4))
        arr = np.array(esb).astype(np.float32)
        al = arr[..., 3:4] / 255.0
        arr[..., :3] = np.where(al > 0.01, arr[..., :3] / np.maximum(al, 0.01), 0)
        arr[..., 3] = np.where(al[..., 0] > 0.01, 255, 0)
        esb = Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')
        esb.alpha_composite(base)
        base = esb
    r, g, b, _ = base.split()
    return Image.merge('RGBA', (r, g, b, a))

sangrar(at).save(os.path.join(OUT, 'copas.webp'), quality=86, method=6)

# ---------- plantas rasteiras: fetos, erva alta, tufos, hera ----------
ra = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
fetos = [f for f in componentes(rgba('fern_02', 'Diffuse', 'Alpha'), 2000)][:6]
def caber(f, w, h):
    e = min(w / f.width, h / f.height)
    return f.resize((int(f.width * e), int(f.height * e)), Image.LANCZOS)
for i in range(2):
    f = caber(fetos[i], 240, 500)
    ra.alpha_composite(f, (i * 256 + (256 - f.width) // 2, 512 - f.height))
laminas = [f for f in componentes(rgba('grass_medium_02', 'Diffuse', 'Alpha'), 400) if f.height > f.width * 3][:9]
def tufo_erva(tam=512, n=60, alto=0.8):
    t = Image.new('RGBA', (tam, tam), (0, 0, 0, 0))
    for k in range(n):
        f = random.choice(laminas)
        e = tam * alto * random.uniform(0.45, 1.0) / f.height
        r = f.resize((max(2, int(f.width * e * 1.6)), max(2, int(f.height * e))), Image.LANCZOS)
        if random.random() < 0.5: r = r.transpose(Image.FLIP_LEFT_RIGHT)
        ang = random.gauss(0, 16)
        r = tingir(r, 0.6 + 0.6 * k / n, 1.25).rotate(ang, expand=True, resample=Image.BICUBIC)
        x = tam * 0.5 + random.gauss(0, tam * 0.16) - math.sin(math.radians(ang)) * r.height * 0.5
        t.alpha_composite(r, (int(max(0, min(tam - r.width, x - r.width / 2))), tam - r.height))
    return t
if laminas:
    ra.alpha_composite(tufo_erva(), (512, 0))
    ra.alpha_composite(tufo_erva(n=45, alto=0.55), (0, 512))
hera = [f for f in componentes(rgba('shrub_03', 'Diffuse', 'Alpha'), 1500) if f.width < 320][:7]
def arbusto(tam=512):
    t = Image.new('RGBA', (tam, tam), (0, 0, 0, 0))
    for k in range(70):
        f = random.choice(hera)
        ang = random.uniform(0, 360)
        r = tam * 0.4 * math.sqrt(random.random())
        th = random.uniform(0, 6.283)
        colar(t, f, tam * 0.5 + math.cos(th) * r, tam * 0.55 + math.sin(th) * r * 0.8, ang, 0.36 * random.uniform(0.7, 1.2), 0.55 + 0.6 * k / 70)
    return t
ra.alpha_composite(arbusto(), (512, 512))
sangrar(ra).save(os.path.join(OUT, 'rasteiras.webp'), quality=86, method=6)

# ---------- ceu ----------
ceu = abrir('sky48.jpg').resize((4096, 2048), Image.LANCZOS).crop((0, 0, 4096, 1024))
guardar_jpg(ceu, 'ceu.jpg', 86)
guardar_jpg(ceu.resize((1024, 256), Image.LANCZOS), 'ceu_leve.jpg', 80)

# ---------- cidade: telha, calcada portuguesa, paralelo de granito e atlas de fachadas ----------
chao('clay_roof_tiles_02', 'telha', 512)
chao('cobblestone_floor_08', 'paralelo')

def calcada():
    """Calcada portuguesa: cubos de calcario claro com ondas de basalto, a partir de uma fotografia de pedra miuda."""
    base = np.asarray(abrir('cobblestone_pavement__Diffuse.jpg').resize((1024, 1024), Image.LANCZOS)).astype(np.float32)
    lum = base.mean(axis=2, keepdims=True)
    claro = np.clip(222 + (lum - lum.mean()) * 1.5, 0, 255) * np.array([1.0, 0.985, 0.94], np.float32)
    y, x = np.mgrid[0:1024, 0:1024] / 1024.0
    onda = ((y * 4 + 0.16 * np.sin(x * 2 * np.pi * 2)) % 1.0)
    escuro = (np.abs(onda - 0.5) < 0.2)[..., None]
    # a fronteira entre branco e preto segue as pedras: desloca-se com a luminancia da fotografia
    escuro = ((np.abs(onda - 0.5) - (lum[..., 0] - lum.mean()) / 900.0) < 0.2)[..., None]
    out = np.where(escuro, claro * 0.34, claro * 0.93)
    guardar_jpg(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), 'calcada.jpg', 84)
    guardar_jpg(abrir('cobblestone_pavement__nor_gl.jpg').resize((1024, 1024), Image.LANCZOS), 'calcada_n.jpg', 85)
calcada()

def fachadas():
    C, S = 512, 2                      # celula final e sobreamostragem do desenho
    T = C * S
    reboco = np.asarray(abrir('painted_plaster_wall__Diffuse.jpg').resize((T, T), Image.LANCZOS)).astype(np.float32)
    grao = reboco.mean(axis=2) / reboco.mean()            # so o grao, a volta de 1
    rnd = random.Random(11)

    def nova(cor=(236, 234, 230)):
        im = Image.fromarray(np.clip(grao[..., None] * np.array(cor, np.float32), 0, 255).astype(np.uint8))
        return {'im': im, 'd': ImageDraw.Draw(im), 'mk': Image.new('L', (T, T), 255), 'h': Image.new('L', (T, T), 128), 'ao': Image.new('L', (T, T), 0)}
    def R(c, x0, y0, x1, y1, cor, alt=None, mk=0, raio=0):
        """retangulo em fracoes da celula, com y a contar de baixo"""
        cx = [x0 * T, (1 - y1) * T, x1 * T, (1 - y0) * T]
        if raio: c['d'].rounded_rectangle(cx, raio * T, fill=cor)
        else: c['d'].rectangle(cx, fill=cor)
        ImageDraw.Draw(c['mk']).rectangle(cx, fill=mk)
        if alt is not None: ImageDraw.Draw(c['h']).rectangle(cx, fill=alt)
    def sombra(c, x0, y0, x1, y1, forca=110):
        ImageDraw.Draw(c['ao']).rectangle([x0 * T, (1 - y1) * T, x1 * T, (1 - y0) * T], fill=forca)
    def pedra(v=0): return (226 + v, 216 + v, 196 + v)
    def vidro(c, x0, y0, x1, y1, luz=False):
        n = 24
        for i in range(n):
            f = i / (n - 1)
            cor = (int(34 + 46 * f), int(44 + 50 * f), int(58 + 52 * f)) if not luz else (int(250 - 60 * f), int(214 - 70 * f), int(150 - 70 * f))
            R(c, x0, y0 + (y1 - y0) * (1 - (i + 1) / n), x1, y0 + (y1 - y0) * (1 - i / n), cor, 84)
        if not luz and rnd.random() < 0.7:   # cortina
            k = rnd.uniform(0.35, 0.8)
            R(c, x0, y0 + (y1 - y0) * (1 - k), x1, y1, (150, 152, 150) if rnd.random() < 0.5 else (112, 118, 124), 84)
    def caixilho(c, x0, y0, x1, y1, colunas=2, linhas=3, cor=(244, 244, 240), g=0.008):
        for i in range(colunas + 1):
            x = x0 + (x1 - x0) * i / colunas
            R(c, x - g, y0, x + g, y1, cor, 112)
        for j in range(linhas + 1):
            y = y0 + (y1 - y0) * j / linhas
            R(c, x0, y - g * 0.9, x1, y + g * 0.9, cor, 112)
    def janela(c, x0, y0, x1, y1, varanda=False, portadas=None, colunas=2, linhas=3):
        m = 0.04
        sombra(c, x0 - m - 0.01, y0 - 0.05, x1 + m + 0.03, y1 + m, 70)
        R(c, x0 - m, y0 - (0 if varanda else m), x1 + m, y1 + m, pedra(), 168)
        R(c, x0 - m - 0.012, y1 + m, x1 + m + 0.012, y1 + m + 0.022, pedra(8), 190)   # verga saliente
        vidro(c, x0, y0, x1, y1)
        caixilho(c, x0, y0, x1, y1, colunas, linhas)
        if portadas:
            for (a, b) in ((x0 - m - 0.125, x0 - m - 0.005), (x1 + m + 0.005, x1 + m + 0.125)):
                sombra(c, a + 0.01, y0 - 0.02, b + 0.02, y1, 60)
                R(c, a, y0, b, y1, portadas, 176)
                esc = tuple(int(v * 0.72) for v in portadas)
                for k in range(16): R(c, a + 0.01, y0 + (y1 - y0) * (k + 0.55) / 16, b - 0.01, y0 + (y1 - y0) * (k + 0.8) / 16, esc, 170)
        if varanda:
            sombra(c, x0 - 0.13, y0 - 0.14, x1 + 0.15, y0 - 0.02, 150)
            R(c, x0 - 0.12, y0 - 0.035, x1 + 0.12, y0, pedra(-12), 236)       # laje
            R(c, x0 - 0.12, y0 - 0.05, x1 + 0.12, y0 - 0.035, pedra(-50), 226)
            ferro = (30, 32, 34)
            R(c, x0 - 0.115, y0 + 0.285, x1 + 0.115, y0 + 0.3, ferro, 214)   # corrimao
            R(c, x0 - 0.115, y0 + 0.02, x1 + 0.115, y0 + 0.03, ferro, 214)
            nb = 17
            for k in range(nb + 1):
                x = x0 - 0.115 + (x1 - x0 + 0.23) * k / nb
                R(c, x - 0.004, y0, x + 0.004, y0 + 0.29, ferro, 210)
        else:
            R(c, x0 - m - 0.02, y0 - m - 0.02, x1 + m + 0.02, y0 - m, pedra(-6), 196)   # peitoril
    def soco(c):
        R(c, 0, 0, 1, 0.13, (150, 146, 138), 150)
        for k in range(4): R(c, k / 4 - 0.002, 0, k / 4 + 0.002, 0.13, (112, 108, 100), 136)
        R(c, 0, 0.128, 1, 0.136, (118, 114, 106), 160)
    def porta(c, cor):
        x0, x1, y1 = 0.3, 0.7, 0.8
        sombra(c, x0 - 0.06, 0, x1 + 0.08, y1 + 0.05, 80)
        R(c, x0 - 0.05, 0, x1 + 0.05, y1 + 0.05, pedra(), 170)
        R(c, x0, 0.02, x1, y1, cor, 100)
        esc = tuple(int(v * 0.7) for v in cor)
        R(c, 0.497, 0.02, 0.503, y1 - 0.16, esc, 92)
        for (a, b) in ((x0 + 0.03, 0.47), (0.53, x1 - 0.03)):
            for (p, q) in ((0.08, 0.3), (0.34, 0.6)): R(c, a, p, b, q, esc, 94)
        vidro(c, x0 + 0.02, y1 - 0.14, x1 - 0.02, y1 - 0.02)             # bandeira
        caixilho(c, x0 + 0.02, y1 - 0.14, x1 - 0.02, y1 - 0.02, 4, 1, cor)
        R(c, 0.515, 0.38, 0.53, 0.42, (190, 160, 70), 120)               # puxador
        R(c, x0 - 0.07, 0, x1 + 0.07, 0.025, pedra(-30), 200)            # soleira
    def montra(c, toldo):
        sombra(c, 0.06, 0, 0.96, 0.8, 80)
        R(c, 0.07, 0, 0.93, 0.79, pedra(-4), 168)
        vidro(c, 0.1, 0.14, 0.62, 0.74, luz=True)
        caixilho(c, 0.1, 0.14, 0.62, 0.74, 2, 1, (60, 44, 34), 0.007)
        R(c, 0.1, 0.02, 0.62, 0.14, (70, 50, 38), 150)
        R(c, 0.66, 0.02, 0.9, 0.74, (66, 46, 34), 104)                    # porta da loja
        vidro(c, 0.69, 0.3, 0.87, 0.7, luz=True)
        if toldo:
            sombra(c, 0.04, 0.5, 0.98, 0.66, 120)
            for k in range(12):
                R(c, 0.05 + 0.9 * k / 12, 0.64, 0.05 + 0.9 * (k + 1) / 12, 0.78, toldo if k % 2 == 0 else (240, 238, 230), 232)
            R(c, 0.05, 0.62, 0.95, 0.64, tuple(int(v * 0.7) for v in toldo), 226)
        else: R(c, 0.07, 0.8, 0.93, 0.92, (44, 52, 60), 176)               # tabuleta
    def arcada(c):
        sombra(c, 0.12, 0, 0.9, 0.9, 60)
        R(c, 0.13, 0, 0.87, 0.6, pedra(), 170)
        c['d'].ellipse([0.13 * T, (1 - 0.9) * T, 0.87 * T, (1 - 0.3) * T], fill=pedra()); ImageDraw.Draw(c['mk']).ellipse([0.13 * T, 0.1 * T, 0.87 * T, 0.7 * T], fill=0); ImageDraw.Draw(c['h']).ellipse([0.13 * T, 0.1 * T, 0.87 * T, 0.7 * T], fill=170)
        for i in range(20):
            f = i / 19; cor = (int(20 + 60 * f), int(20 + 56 * f), int(24 + 50 * f))
            R(c, 0.18, 0.6 * (1 - (i + 1) / 20), 0.82, 0.6 * (1 - i / 20), cor, 40)
        c['d'].ellipse([0.18 * T, (1 - 0.85) * T, 0.82 * T, (1 - 0.35) * T], fill=(20, 20, 24)); ImageDraw.Draw(c['h']).ellipse([0.18 * T, 0.15 * T, 0.82 * T, 0.65 * T], fill=40)
        R(c, 0.18, 0, 0.82, 0.6, None) if False else None
        for i in range(20):
            f = i / 19; cor = (int(20 + 60 * f), int(20 + 56 * f), int(24 + 50 * f))
            R(c, 0.18, 0.6 * (1 - (i + 1) / 20), 0.82, 0.6 * (1 - i / 20), cor, 40)
        R(c, 0.11, 0.57, 0.19, 0.6, pedra(8), 196); R(c, 0.81, 0.57, 0.89, 0.6, pedra(8), 196)   # impostas
    def azulejo(c, tipo):
        n = 16; q = T // n
        az = Image.new('RGB', (q, q), (238, 240, 240)); d = ImageDraw.Draw(az)
        if tipo == 'A':
            azul = (36, 78, 150)
            d.polygon([(q / 2, q * 0.1), (q * 0.9, q / 2), (q / 2, q * 0.9), (q * 0.1, q / 2)], outline=azul, width=max(2, q // 14))
            d.ellipse([q * 0.36, q * 0.36, q * 0.64, q * 0.64], fill=azul)
            for (a, b) in ((0, 0), (q, 0), (0, q), (q, q)): d.ellipse([a - q * 0.2, b - q * 0.2, a + q * 0.2, b + q * 0.2], fill=(70, 120, 190))
        elif tipo == 'B':
            d.rectangle([0, 0, q, q], fill=(232, 222, 170))
            d.ellipse([q * 0.12, q * 0.12, q * 0.88, q * 0.88], outline=(40, 80, 140), width=max(2, q // 12))
            d.line([(0, 0), (q, q)], fill=(60, 120, 90), width=max(2, q // 16)); d.line([(q, 0), (0, q)], fill=(60, 120, 90), width=max(2, q // 16))
            d.ellipse([q * 0.4, q * 0.4, q * 0.6, q * 0.6], fill=(180, 120, 40))
        else:
            verde = (28, 104, 84)
            d.rectangle([0, 0, q, q], fill=(226, 236, 228))
            d.polygon([(q / 2, 0), (q, q / 2), (q / 2, q), (0, q / 2)], fill=verde)
            d.ellipse([q * 0.34, q * 0.34, q * 0.66, q * 0.66], fill=(226, 236, 228))
        d.rectangle([0, 0, q - 1, q - 1], outline=(196, 198, 196), width=1)
        for i in range(n):
            for j in range(n): c['im'].paste(az, (i * q, j * q))
        a = np.asarray(c['im']).astype(np.float32) * (0.9 + 0.1 * grao[..., None])
        c['im'] = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); c['d'] = ImageDraw.Draw(c['im'])
        c['mk'] = Image.new('L', (T, T), 0)
    def cornija(c):
        faixas = [(0, 0.2, 0, 150), (0.2, 0.3, -24, 176), (0.3, 0.52, 4, 200), (0.52, 0.6, -30, 214), (0.6, 0.86, 8, 236), (0.86, 1, -18, 246)]
        for (a, b, v, h) in faixas: R(c, 0, a, 1, b, pedra(v), h)
    def silharia(c, v=0):
        R(c, 0, 0, 1, 1, pedra(v), 150)
        a = np.asarray(c['im']).astype(np.float32) * (0.86 + 0.14 * grao[..., None] ** 3)
        c['im'] = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); c['d'] = ImageDraw.Draw(c['im'])
        for j in range(6):
            R(c, 0, j / 6 - 0.004, 1, j / 6 + 0.004, pedra(v - 46), 120)
            for i in range(3): x = (i + (0.5 if j % 2 else 0)) / 3; R(c, x - 0.004, j / 6, x + 0.004, (j + 1) / 6, pedra(v - 46), 120)
    def electrico(c):
        R(c, 0, 0, 1, 1, (238, 190, 30), 150)
        R(c, 0, 0.56, 1, 1, (244, 242, 232), 150)
        R(c, 0, 0.53, 1, 0.56, (120, 70, 30), 170); R(c, 0, 0.0, 1, 0.07, (40, 40, 44), 120)
        for k in range(6):
            x0 = 0.03 + k * 0.162
            vidro(c, x0, 0.58, x0 + 0.135, 0.9)
            R(c, x0 - 0.008, 0.57, x0, 0.91, (120, 70, 30), 170); R(c, x0 + 0.135, 0.57, x0 + 0.143, 0.91, (120, 70, 30), 170)
        R(c, 0, 0.93, 1, 1, (228, 226, 216), 190)

    celulas = []
    def fecha(c): celulas.append(c)
    # linha 0: andares de cima em reboco (a cor do predio entra pela mascara)
    c = nova(); janela(c, 0.31, 0.1, 0.69, 0.8, varanda=True); fecha(c)
    c = nova(); janela(c, 0.33, 0.3, 0.67, 0.78); fecha(c)
    c = nova(); janela(c, 0.35, 0.28, 0.65, 0.78, portadas=(44, 96, 66)); fecha(c)
    c = nova(); fecha(c)
    # linha 1: res do chao
    c = nova(); soco(c); porta(c, (34, 74, 54)); fecha(c)
    c = nova(); soco(c); montra(c, (150, 40, 36)); fecha(c)
    c = nova(); arcada(c); fecha(c)
    c = nova(); soco(c); montra(c, None); fecha(c)
    # linha 2: fachadas de azulejo
    c = nova(); azulejo(c, 'A'); janela(c, 0.31, 0.1, 0.69, 0.8, varanda=True); fecha(c)
    c = nova(); azulejo(c, 'A'); janela(c, 0.33, 0.3, 0.67, 0.78); fecha(c)
    c = nova(); azulejo(c, 'B'); janela(c, 0.31, 0.1, 0.69, 0.8, varanda=True); fecha(c)
    c = nova(); azulejo(c, 'C'); janela(c, 0.33, 0.3, 0.67, 0.78); fecha(c)
    # linha 3: cornija, cantaria, electrico, porta vermelha
    c = nova(); cornija(c); c['mk'] = Image.new('L', (T, T), 0); fecha(c)
    c = nova(); silharia(c); c['mk'] = Image.new('L', (T, T), 0); fecha(c)
    c = nova(); electrico(c); c['mk'] = Image.new('L', (T, T), 0); fecha(c)
    c = nova(); soco(c); porta(c, (120, 34, 30)); fecha(c)

    atlas = Image.new('RGB', (C * 4, C * 4)); alturas = Image.new('L', (C * 4, C * 4)); mascara = Image.new('L', (C * 4, C * 4))
    for i, c in enumerate(celulas):
        ao = np.asarray(c['ao'].filter(ImageFilter.GaussianBlur(T * 0.02))).astype(np.float32) / 255.0
        rgb = np.asarray(c['im']).astype(np.float32)
        mk = np.asarray(c['mk']).astype(np.float32) / 255.0
        # a sombra so escurece a parede (onde a mascara deixa), para as varandas e vergas ganharem relevo
        rgb = rgb * (1 - 0.55 * ao[..., None] * np.maximum(mk[..., None], 0.35))
        im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).resize((C, C), Image.LANCZOS)
        x, y = (i % 4) * C, (i // 4) * C
        mascara.paste(c['mk'].resize((C, C), Image.LANCZOS), (x, y))
        atlas.paste(im, (x, y)); alturas.paste(c['h'].filter(ImageFilter.GaussianBlur(S * 1.2)).resize((C, C), Image.LANCZOS), (x, y))
    atlas.save(os.path.join(OUT, 'fachadas.webp'), quality=90, method=6)
    # mascara do reboco (onde entra a cor do predio), a parte: a transparencia de uma imagem pode perder a cor por baixo
    guardar_jpg(mascara.resize((C * 2, C * 2), Image.LANCZOS), 'fachadas_m.jpg', 88)
    h = np.asarray(alturas).astype(np.float32) / 255.0
    gx = np.gradient(h, axis=1) * 9.0; gy = -np.gradient(h, axis=0) * 9.0
    nz = 1.0 / np.sqrt(gx * gx + gy * gy + 1)
    nrm = np.stack([(-gx * nz) * 0.5 + 0.5, (-gy * nz) * 0.5 + 0.5, nz * 0.5 + 0.5], axis=2)
    guardar_jpg(Image.fromarray((nrm * 255).astype(np.uint8)), 'fachadas_n.jpg', 88)
fachadas()
print('feito:', sorted(os.listdir(OUT)))
