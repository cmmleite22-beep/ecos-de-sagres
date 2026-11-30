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

# o atlas de fachadas, as paredes, a sujidade e as grades das cidades sao feitos pelo cidade.py
print('feito:', sorted(os.listdir(OUT)))
