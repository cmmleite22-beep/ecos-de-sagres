#!/usr/bin/env python3
"""Texturas das cidades da Pedalada (Ribeira do Porto, Baixa de Lisboa).
Uso: python3 cidade.py <pasta com os ficheiros originais> <pasta de saida>
Faz: paredes.jpg + paredes_n.jpg (reboco, cantaria, silharia, madeira e quatro azulejos, que se repetem na parede),
     fachadas.webp + fachadas_m.jpg + fachadas_n.jpg (janelas, portas e montras, que ficam metidas dentro do vao),
     sujidade.jpg (escorridos e humidade de cada fachada) e grade.jpg (ferro das varandas, como recorte)."""
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, OUT = sys.argv[1], sys.argv[2]
rnd = random.Random(11)
rs = np.random.RandomState(5)

def abrir(nome): return Image.open(os.path.join(SRC, nome)).convert('RGB')
def jpg(im, nome, q=86): im.convert('RGB').save(os.path.join(OUT, nome), quality=q, optimize=True)
def ruido(n, escala, seed):
    """ruido suave que se repete nas margens (tamanho n, celulas de <escala> pixeis)"""
    r = np.random.RandomState(seed).rand(max(2, n // escala), max(2, n // escala)).astype(np.float32)
    im = Image.fromarray((r * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)
    a = np.asarray(im).astype(np.float32) / 255.0
    return a - a.mean()
def normais(h, forca):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * forca; gy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) * forca
    nz = 1.0 / np.sqrt(gx * gx + gy * gy + 1)
    return np.stack([(-gx * nz) * 0.5 + 0.5, (-gy * nz) * 0.5 + 0.5, nz * 0.5 + 0.5], axis=2)

# ---------------------------------------------------------------- paredes (repetem-se)
N = 496; G = 8   # conteudo e margem de cada celula: a margem repete o outro lado, para a repeticao nao ter costura

def cel_reboco():
    f = np.asarray(abrir('painted_plaster_wall__Diffuse.jpg').resize((N, N), Image.LANCZOS)).astype(np.float32)
    lum = f.mean(axis=2); g = lum / lum.mean()
    g = 1 + (g - 1) * 1.5 + ruido(N, 124, 3) * 0.10 + ruido(N, 31, 4) * 0.05
    rgb = np.clip(g, 0.72, 1.12)[..., None] * np.array([236, 234, 229], np.float32)
    return rgb, np.clip(g, 0.7, 1.2) * 0.5
def granito():
    g = 1 + ruido(N, 4, 7) * 0.16 + ruido(N, 2, 8) * 0.12 + ruido(N, 62, 9) * 0.10
    pintas = (rs.rand(N, N) > 0.985).astype(np.float32)
    g = g - pintas * 0.14
    return np.clip(g, 0.6, 1.2)
def cel_pedra():
    g = granito()
    return g[..., None] * np.array([222, 219, 212], np.float32), g * 0.5
def cel_silharia():
    g = granito(); h = np.full((N, N), 0.62, np.float32)
    lin, col = 4, 2
    for j in range(lin):
        for i in range(col + 1):
            x0 = int(((i - (0.5 if j % 2 else 0)) / col) * N); x1 = x0 + N // col; y0 = j * N // lin; y1 = y0 + N // lin
            v = rnd.uniform(-0.07, 0.07)
            g[y0:y1, max(0, x0):max(0, min(N, x1))] += v
    rgb = g[..., None] * np.array([218, 214, 206], np.float32)
    junta = np.zeros((N, N), np.float32)
    for j in range(lin):
        y0 = j * N // lin; junta[max(0, y0 - 2):y0 + 3, :] = 1
        for i in range(col + 1):
            x0 = int(((i - (0.5 if j % 2 else 0)) / col) * N)
            if 0 <= x0 < N: junta[y0:y0 + N // lin, max(0, x0 - 2):x0 + 3] = 1
    junta[N - 2:, :] = 1; junta[:, N - 2:] = np.maximum(junta[:, N - 2:], 0)
    js = np.asarray(Image.fromarray((junta * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32) / 255
    rgb *= (1 - 0.5 * js)[..., None]
    return rgb, (g * 0.25 + 0.5) * (1 - 0.8 * js)
def cel_madeira():
    veio = np.repeat(rs.rand(1, N).astype(np.float32), N, axis=0)
    veio = np.asarray(Image.fromarray((veio * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
    g = 1 + (veio - 0.5) * 0.12 + ruido(N, 62, 12) * 0.06
    h = np.full((N, N), 0.6, np.float32)
    for i in range(6):
        x = i * N // 6; g[:, max(0, x - 1):x + 2] *= 0.72; h[:, max(0, x - 2):x + 3] = 0.3
    return g[..., None] * np.array([240, 240, 238], np.float32), h

def azulejo(tipo):
    q = 124; Q = q * 3
    bra = (240, 241, 238); azul = (30, 66, 140); azulc = (86, 128, 190); ama = (226, 176, 52)
    im = Image.new('RGB', (Q, Q), bra); d = ImageDraw.Draw(im)
    def c(cx, cy, r, **k): d.ellipse([(cx - r) * Q, (cy - r) * Q, (cx + r) * Q, (cy + r) * Q], **k)
    if tipo == 'A':   # padrao azul e branco: flor ao centro, quartos de roseta nos cantos, folhas nas diagonais
        for (a, b) in ((0, 0), (1, 0), (0, 1), (1, 1)):
            c(a, b, 0.36, fill=azul); c(a, b, 0.27, fill=bra); c(a, b, 0.2, fill=azulc); c(a, b, 0.09, fill=bra)
        for k in range(4):
            an = k * math.pi / 2
            px, py = 0.5 + 0.2 * math.cos(an), 0.5 + 0.2 * math.sin(an)
            c(px, py, 0.105, fill=azul)
        c(0.5, 0.5, 0.11, fill=bra); c(0.5, 0.5, 0.06, fill=ama)
        for (a, b) in ((0.5, 0.06), (0.5, 0.94), (0.06, 0.5), (0.94, 0.5)): c(a, b, 0.045, fill=azulc)
    elif tipo == 'B':  # amarelo e azul
        d.rectangle([0, 0, Q, Q], fill=(244, 238, 214))
        w = int(Q * 0.07)
        d.line([(0, 0), (Q, Q)], fill=azul, width=w); d.line([(Q, 0), (0, Q)], fill=azul, width=w)
        c(0.5, 0.5, 0.33, fill=ama); c(0.5, 0.5, 0.25, fill=(244, 238, 214)); c(0.5, 0.5, 0.13, fill=azul); c(0.5, 0.5, 0.055, fill=ama)
        for (a, b) in ((0, 0), (1, 0), (0, 1), (1, 1)): c(a, b, 0.16, fill=ama); c(a, b, 0.09, fill=azul)
    elif tipo == 'C':  # verde garrafa em relevo, de uma so cor
        d.rectangle([0, 0, Q, Q], fill=(34, 98, 74))
        d.polygon([(Q * 0.5, Q * 0.1), (Q * 0.9, Q * 0.5), (Q * 0.5, Q * 0.9), (Q * 0.1, Q * 0.5)], fill=(48, 124, 94))
        d.polygon([(Q * 0.5, Q * 0.26), (Q * 0.74, Q * 0.5), (Q * 0.5, Q * 0.74), (Q * 0.26, Q * 0.5)], fill=(26, 82, 62))
    else:              # estrela azul de oito pontas com centro ocre
        for k in range(8):
            an = k * math.pi / 4
            d.polygon([(Q * 0.5, Q * 0.5), (Q * (0.5 + 0.2 * math.cos(an - 0.4)), Q * (0.5 + 0.2 * math.sin(an - 0.4))), (Q * (0.5 + 0.44 * math.cos(an)), Q * (0.5 + 0.44 * math.sin(an))), (Q * (0.5 + 0.2 * math.cos(an + 0.4)), Q * (0.5 + 0.2 * math.sin(an + 0.4)))], fill=azul if k % 2 == 0 else azulc)
        c(0.5, 0.5, 0.1, fill=(196, 132, 44))
        for (a, b) in ((0, 0), (1, 0), (0, 1), (1, 1)): c(a, b, 0.12, fill=azul); c(a, b, 0.06, fill=bra)
    az = np.asarray(im.resize((q, q), Image.LANCZOS)).astype(np.float32)
    rgb = np.zeros((N, N, 3), np.float32); h = np.full((N, N), 0.6, np.float32)
    yy, xx = np.mgrid[0:q, 0:q] / q
    vidrado = 1 + 0.05 * (0.5 - yy) + 0.03 * (0.5 - xx)        # o vidrado e mais claro em cima, a esquerda
    for j in range(4):
        for i in range(4):
            rgb[j * q:(j + 1) * q, i * q:(i + 1) * q] = az * (vidrado * rnd.uniform(0.93, 1.05))[..., None]
    for k in range(5):
        p = min(N - 1, k * q)
        rgb[max(0, p - 1):p + 1, :] = (176, 172, 160); rgb[:, max(0, p - 1):p + 1] = (176, 172, 160)
        h[max(0, p - 2):p + 2, :] = 0.35; h[:, max(0, p - 2):p + 2] = 0.35
    rgb *= (1 + ruido(N, 62, 20 + ord(tipo)) * 0.08)[..., None]
    return rgb, h

celulas = [cel_reboco(), cel_pedra(), cel_silharia(), cel_madeira(), azulejo('A'), azulejo('B'), azulejo('C'), azulejo('D')]
C = N + 2 * G
atlas = np.zeros((2 * C, 4 * C, 3), np.float32); atlasN = np.zeros((2 * C, 4 * C, 3), np.float32)
forcas = [1.6, 1.4, 5.0, 3.0, 4.0, 4.0, 4.0, 4.0]
for k, (rgb, h) in enumerate(celulas):
    x, y = (k % 4) * C, (k // 4) * C
    atlas[y:y + C, x:x + C] = np.pad(np.clip(rgb, 0, 255), ((G, G), (G, G), (0, 0)), mode='wrap')
    hs = np.asarray(Image.fromarray((np.clip(h, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
    atlasN[y:y + C, x:x + C] = np.pad(normais(hs, forcas[k]), ((G, G), (G, G), (0, 0)), mode='wrap') * 255
jpg(Image.fromarray(atlas.astype(np.uint8)), 'paredes.jpg', 88)
jpg(Image.fromarray(atlasN.astype(np.uint8)), 'paredes_n.jpg', 86)

# ---------------------------------------------------------------- sujidade de cada fachada
def sujidade():
    n = 512
    s = 1 + ruido(n, 128, 31) * 0.16 + ruido(n, 40, 32) * 0.07
    esc = np.zeros((n, n), np.float32)
    for k in range(46):               # escorridos a partir da cornija e dos peitoris
        x = rnd.randrange(n); larg = rnd.randint(2, 9); y0 = rnd.choice([0, 0, 0, rnd.randrange(n // 2)]); comp = rnd.randint(40, 230); f = rnd.uniform(0.08, 0.26)
        for y in range(y0, min(n, y0 + comp)):
            for dx in range(-larg, larg + 1): esc[y, (x + dx) % n] = max(esc[y, (x + dx) % n], f * (1 - (y - y0) / comp) * (1 - abs(dx) / (larg + 1)))
    esc = np.asarray(Image.fromarray((esc * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32) / 255
    s -= esc
    y = np.mgrid[0:n, 0:n][0] / n
    s -= 0.10 * np.clip(1 - y / 0.05, 0, 1)                                       # sombra suja por baixo da cornija
    hum = np.clip((y - (0.93 + ruido(n, 64, 33) * 0.08)) / 0.05, 0, 1)             # humidade junto ao chao
    s -= 0.2 * hum
    jpg(Image.fromarray((np.clip(s, 0.45, 1.1) / 1.1 * 255).astype(np.uint8)), 'sujidade.jpg', 84)
sujidade()

# ---------------------------------------------------------------- grade de ferro das varandas (branco = ferro)
def grade():
    W, H, S = 512, 256, 4
    im = Image.new('L', (W * S, H * S), 0); d = ImageDraw.Draw(im)
    def R(x0, y0, x1, y1): d.rectangle([x0 * W * S, y0 * H * S, x1 * W * S, y1 * H * S], fill=255)
    R(0, 0.0, 1, 0.07); R(0, 0.2, 1, 0.235); R(0, 0.80, 1, 0.835); R(0, 0.94, 1, 1)
    nb = 8
    for k in range(nb):
        x = (k + 0.5) / nb
        R(x - 0.011, 0, x + 0.011, 1)
        # voluta entre barras, no friso de cima e no de baixo; argola a meio
        for (cy, r) in ((0.135, 0.055), (0.887, 0.045)):
            cx = k / nb
            for cxx in (cx, cx + 1):
                d.ellipse([(cxx * W - r * H) * S, (cy - r) * H * S, (cxx * W + r * H) * S, (cy + r) * H * S], outline=255, width=int(0.018 * H * S))
        d.ellipse([(x * W - 0.07 * H) * S, 0.45 * H * S, (x * W + 0.07 * H) * S, 0.59 * H * S], outline=255, width=int(0.02 * H * S))
        cx = k / nb
        for cxx in (cx, cx + 1):
            d.line([(cxx * W * S, 0.3 * H * S), (cxx * W * S, 0.74 * H * S)], fill=255, width=int(0.012 * W * S))
    jpg(im.resize((W, H), Image.LANCZOS), 'grade.jpg', 90)
grade()

# ---------------------------------------------------------------- atlas de vaos e de fachadas planas
CE, S = 512, 2
T = CE * S
reb = np.asarray(abrir('painted_plaster_wall__Diffuse.jpg').resize((T, T), Image.LANCZOS)).astype(np.float32)
grao = reb.mean(axis=2) / reb.mean()
FONTE = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'

def nova(cor=(236, 234, 230), mk=255):
    im = Image.fromarray(np.clip(grao[..., None] * np.array(cor, np.float32), 0, 255).astype(np.uint8))
    return {'im': im, 'd': ImageDraw.Draw(im), 'mk': Image.new('L', (T, T), mk), 'h': Image.new('L', (T, T), 128), 'ao': Image.new('L', (T, T), 0)}
def R(c, x0, y0, x1, y1, cor, alt=None, mk=0):
    """retangulo em fracoes da celula, com y a contar de baixo"""
    cx = [x0 * T, (1 - y1) * T, x1 * T, (1 - y0) * T]
    c['d'].rectangle(cx, fill=cor)
    ImageDraw.Draw(c['mk']).rectangle(cx, fill=mk)
    if alt is not None: ImageDraw.Draw(c['h']).rectangle(cx, fill=alt)
def sombra(c, x0, y0, x1, y1, forca=110):
    ImageDraw.Draw(c['ao']).rectangle([x0 * T, (1 - y1) * T, x1 * T, (1 - y0) * T], fill=forca)
def pedra(v=0): return (226 + v, 216 + v, 196 + v)
def sobrepor(c, camada):
    c['im'] = Image.alpha_composite(c['im'].convert('RGBA'), camada).convert('RGB'); c['d'] = ImageDraw.Draw(c['im'])

def vidro(c, x0, y0, x1, y1, interior='escuro', cortina=None):
    """vidro com o escuro da casa por tras, o reflexo do ceu, a sombra da verga e, as vezes, cortinas"""
    n = 40
    for i in range(n):
        f = i / (n - 1)                                  # 0 em cima
        if interior == 'loja': cor = (int(92 - 44 * f), int(70 - 34 * f), int(46 - 20 * f))
        else: cor = (int(30 + 26 * f), int(38 + 30 * f), int(50 + 34 * f))
        R(c, x0, y1 - (y1 - y0) * (i + 1) / n, x1, y1 - (y1 - y0) * i / n, cor, 84, 128)
    cam = Image.new('RGBA', (T, T), (0, 0, 0, 0)); d = ImageDraw.Draw(cam)
    X = lambda v: v * T
    Y = lambda v: (1 - v) * T
    if cortina == 'renda':
        k = rnd.uniform(0.55, 1.0)
        d.rectangle([X(x0), Y(y0 + (y1 - y0) * k), X(x1), Y(y0)], fill=(232, 230, 222, 150))
        nd = 9
        for j in range(nd):
            xa = x0 + (x1 - x0) * j / nd
            d.rectangle([X(xa), Y(y0 + (y1 - y0) * k), X(xa + (x1 - x0) / nd * 0.42), Y(y0)], fill=(255, 255, 250, 60))
    elif cortina == 'lados':
        for (a, b) in ((x0, x0 + (x1 - x0) * 0.24), (x1 - (x1 - x0) * 0.24, x1)):
            d.rectangle([X(a), Y(y1), X(b), Y(y0)], fill=(206, 190, 160, 215))
            for j in range(3): d.line([(X(a + (b - a) * (j + 0.5) / 3), Y(y1)), (X(a + (b - a) * (j + 0.5) / 3), Y(y0))], fill=(150, 134, 108, 160), width=3)
    elif cortina == 'portadas':
        a, b = x0, x0 + (x1 - x0) * 0.5
        d.rectangle([X(a), Y(y1), X(b), Y(y0)], fill=(118, 96, 70, 240))
        for j in range(4): d.rectangle([X(a + 0.012), Y(y0 + (y1 - y0) * (j + 0.9) / 4), X(b - 0.012), Y(y0 + (y1 - y0) * (j + 0.12) / 4)], outline=(84, 66, 46, 255), width=4)
    # reflexo do ceu: uma faixa clara em diagonal
    w = (x1 - x0)
    d.polygon([(X(x0 + w * 0.05), Y(y1)), (X(x0 + w * 0.5), Y(y1)), (X(x0 + w * 0.2), Y(y0)), (X(x0 - w * 0.25), Y(y0))], fill=(170, 196, 224, 34))
    d.polygon([(X(x0 + w * 0.62), Y(y1)), (X(x0 + w * 0.74), Y(y1)), (X(x0 + w * 0.44), Y(y0)), (X(x0 + w * 0.32), Y(y0))], fill=(170, 196, 224, 26))
    # sombra da verga e da ombreira
    for i in range(10):
        d.rectangle([X(x0), Y(y1 - (y1 - y0) * 0.012 * i), X(x1), Y(y1 - (y1 - y0) * 0.012 * (i + 1))], fill=(0, 0, 0, int(120 * (1 - i / 10))))
    rec = Image.new('L', (T, T), 0); ImageDraw.Draw(rec).rectangle([X(x0), Y(y1), X(x1), Y(y0)], fill=255)
    cam.putalpha(Image.composite(cam.getchannel('A'), Image.new('L', (T, T), 0), rec))
    sobrepor(c, cam)

def pinazios(c, x0, y0, x1, y1, colunas, linhas, cor, g=0.012):
    esc = tuple(int(v * 0.72) for v in cor)
    for i in range(colunas + 1):
        x = x0 + (x1 - x0) * i / colunas
        R(c, x - g, y0, x + g, y1, cor, 150); R(c, x + g * 0.5, y0, x + g, y1, esc, 150)
    for j in range(linhas + 1):
        y = y0 + (y1 - y0) * j / linhas
        R(c, x0, y - g * 0.8, x1, y + g * 0.8, cor, 150); R(c, x0, y - g * 0.8, x1, y - g * 0.3, esc, 150)

def caixilharia(c, cor, cortina, sacada):
    """janela de duas folhas com bandeira; a celula inteira e o vao"""
    esc = tuple(int(v * 0.74) for v in cor)
    R(c, 0, 0, 1, 1, cor, 190)                                   # aro
    R(c, 0.03, 0.02, 0.97, 0.985, esc, 170)
    yb = 0.76 if sacada else 0.72                                # travessa da bandeira
    base = 0.2 if sacada else 0.035
    for (a, b) in ((0.055, 0.488), (0.512, 0.945)):
        R(c, a, 0.035, b, yb - 0.015, cor, 180)
        if sacada:                                               # almofada de madeira em baixo
            R(c, a + 0.045, 0.06, b - 0.045, base - 0.03, esc, 160); R(c, a + 0.07, 0.075, b - 0.07, base - 0.045, cor, 176)
        vidro(c, a + 0.04, base, b - 0.04, yb - 0.045, cortina=cortina)
        pinazios(c, a + 0.04, base, b - 0.04, yb - 0.045, 2, 4 if sacada else 3, cor, 0.008)
    R(c, 0.488, 0.035, 0.512, yb - 0.015, cor, 196); R(c, 0.506, 0.035, 0.512, yb - 0.015, esc, 190)   # batente
    R(c, 0.03, yb - 0.015, 0.97, yb + 0.015, cor, 200)
    vidro(c, 0.075, yb + 0.03, 0.925, 0.955)
    pinazios(c, 0.075, yb + 0.03, 0.925, 0.955, 4, 1, cor, 0.008)
    R(c, 0.52, 0.36, 0.535, 0.4, (176, 150, 80), 205)             # fecho

def porta(c, cor):
    esc = tuple(int(v * 0.62) for v in cor); cla = tuple(min(255, int(v * 1.25 + 8)) for v in cor)
    R(c, 0, 0, 1, 1, esc, 150)
    yb = 0.78
    for (a, b) in ((0.04, 0.492), (0.508, 0.96)):
        R(c, a, 0.03, b, yb - 0.01, cor, 176)
        for (p, q) in ((0.07, 0.25), (0.29, 0.52), (0.56, 0.74)):   # almofadas em relevo
            R(c, a + 0.06, p, b - 0.06, q, esc, 150); R(c, a + 0.085, p + 0.012, b - 0.085, q - 0.012, cor, 186)
            R(c, a + 0.085, q - 0.02, b - 0.085, q - 0.012, cla, 190)
    R(c, 0.492, 0.03, 0.508, yb - 0.01, esc, 140)
    R(c, 0, yb - 0.01, 1, yb + 0.02, cor, 200)
    vidro(c, 0.06, yb + 0.04, 0.94, 0.965)                         # bandeira com ferro
    for k in range(7):
        x = 0.06 + 0.88 * k / 6; R(c, x - 0.006, yb + 0.04, x + 0.006, 0.965, (28, 30, 30), 120)
    R(c, 0.06, yb + 0.1, 0.94, yb + 0.112, (28, 30, 30), 120)
    R(c, 0.04, 0.0, 0.96, 0.05, (60, 56, 50), 196)                 # rodape gasto
    for x in (0.455, 0.53): R(c, x, 0.4, x + 0.018, 0.44, (196, 164, 78), 220)   # puxadores
    # veio da madeira e desgaste
    a = np.asarray(c['im']).astype(np.float32)
    veio = np.repeat(rs.rand(1, T).astype(np.float32), T, axis=0)
    veio = np.asarray(Image.fromarray((veio * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255
    a *= (0.93 + 0.14 * veio)[..., None]
    c['im'] = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); c['d'] = ImageDraw.Draw(c['im'])

def montra(c, cor, nome, tipo):
    esc = tuple(int(v * 0.66) for v in cor); cla = tuple(min(255, int(v * 1.3 + 10)) for v in cor)
    R(c, 0, 0, 1, 1, cor, 176)
    # tabuleta com letras douradas
    R(c, 0.02, 0.84, 0.98, 0.985, esc, 190); R(c, 0.035, 0.855, 0.965, 0.97, cor, 180)
    f = ImageFont.truetype(FONTE, int(T * 0.075))
    w = c['d'].textlength(nome, font=f)
    c['d'].text(((T - w) / 2 + 2, T * (1 - 0.955) + 2), nome, font=f, fill=(40, 30, 14))
    c['d'].text(((T - w) / 2, T * (1 - 0.955)), nome, font=f, fill=(222, 188, 104))
    R(c, 0, 0.815, 1, 0.84, cla, 214)
    # montra a esquerda, porta a direita
    R(c, 0.03, 0.03, 0.66, 0.2, esc, 160); R(c, 0.06, 0.05, 0.33, 0.18, cor, 180); R(c, 0.36, 0.05, 0.63, 0.18, cor, 180)   # rodape almofadado
    vidro(c, 0.05, 0.22, 0.64, 0.79, interior='loja')
    cam = Image.new('RGBA', (T, T), (0, 0, 0, 0)); d = ImageDraw.Draw(cam)
    for pr in range(3):                                           # prateleiras com mercadoria na penumbra
        yb = 0.27 + pr * 0.155
        d.rectangle([0.07 * T, (1 - yb) * T, 0.62 * T, (1 - yb + 0.008) * T], fill=(120, 92, 60, 200))
        x = 0.08
        while x < 0.6:
            wd = rnd.uniform(0.018, 0.045); ht = rnd.uniform(0.05, 0.12) if tipo == 0 else rnd.uniform(0.07, 0.1)
            cr = rnd.choice([(150, 60, 44), (196, 160, 84), (70, 100, 70), (200, 196, 180), (60, 80, 120), (120, 70, 40)])
            d.rectangle([x * T, (1 - yb - ht) * T, (x + wd) * T, (1 - yb) * T], fill=cr + (170,))
            x += wd + rnd.uniform(0.004, 0.02)
    d.polygon([(0.1 * T, 0.21 * T), (0.3 * T, 0.21 * T), (0.16 * T, 0.78 * T), (0.05 * T, 0.78 * T)], fill=(190, 210, 232, 30))
    sobrepor(c, cam)
    pinazios(c, 0.05, 0.22, 0.64, 0.79, 2, 1, cor, 0.009)
    R(c, 0.05, 0.66, 0.64, 0.675, cor, 180)
    R(c, 0.7, 0.03, 0.96, 0.8, esc, 150); R(c, 0.72, 0.03, 0.94, 0.78, cor, 176)
    vidro(c, 0.75, 0.3, 0.91, 0.75, interior='loja'); R(c, 0.75, 0.07, 0.91, 0.26, esc, 160); R(c, 0.77, 0.09, 0.89, 0.24, cor, 180)
    R(c, 0.735, 0.4, 0.75, 0.5, (196, 164, 78), 220)
    R(c, 0, 0, 1, 0.03, (70, 66, 60), 200)

# ----- celulas planas (filas de tras, margem oposta, pilares, eletrico): janela e porta ja desenhadas no reboco
def janela_plana(c, x0, y0, x1, y1):
    m = 0.045
    sombra(c, x0 - m - 0.01, y0 - 0.06, x1 + m + 0.03, y1 + m, 70)
    R(c, x0 - m, y0 - m, x1 + m, y1 + m, pedra(), 168)
    R(c, x0 - m - 0.012, y1 + m, x1 + m + 0.012, y1 + m + 0.022, pedra(8), 190)
    vidro(c, x0, y0, x1, y1, cortina=rnd.choice([None, 'renda']))
    pinazios(c, x0, y0, x1, y1, 2, 3, (242, 242, 238), 0.008)
    R(c, x0 - m - 0.02, y0 - m - 0.02, x1 + m + 0.02, y0 - m, pedra(-6), 196)
def soco(c):
    R(c, 0, 0, 1, 0.13, (150, 146, 138), 150)
    R(c, 0, 0.128, 1, 0.136, (118, 114, 106), 160)
def porta_plana(c, cor):
    x0, x1, y1 = 0.3, 0.7, 0.8
    sombra(c, x0 - 0.06, 0, x1 + 0.08, y1 + 0.05, 80)
    R(c, x0 - 0.05, 0, x1 + 0.05, y1 + 0.05, pedra(), 170)
    R(c, x0, 0.02, x1, y1, cor, 100)
    esc = tuple(int(v * 0.7) for v in cor)
    R(c, 0.497, 0.02, 0.503, y1 - 0.16, esc, 92)
    for (a, b) in ((x0 + 0.03, 0.47), (0.53, x1 - 0.03)):
        for (p, q) in ((0.08, 0.3), (0.34, 0.6)): R(c, a, p, b, q, esc, 94)
    vidro(c, x0 + 0.02, y1 - 0.14, x1 - 0.02, y1 - 0.02)
def arcada(c):
    sombra(c, 0.12, 0, 0.9, 0.9, 60)
    R(c, 0.13, 0, 0.87, 0.6, pedra(), 170)
    c['d'].ellipse([0.13 * T, 0.1 * T, 0.87 * T, 0.7 * T], fill=pedra()); ImageDraw.Draw(c['mk']).ellipse([0.13 * T, 0.1 * T, 0.87 * T, 0.7 * T], fill=0); ImageDraw.Draw(c['h']).ellipse([0.13 * T, 0.1 * T, 0.87 * T, 0.7 * T], fill=170)
    c['d'].ellipse([0.18 * T, 0.15 * T, 0.82 * T, 0.65 * T], fill=(22, 22, 26)); ImageDraw.Draw(c['h']).ellipse([0.18 * T, 0.15 * T, 0.82 * T, 0.65 * T], fill=40)
    for i in range(20):
        f = i / 19; cor = (int(22 + 52 * f), int(22 + 48 * f), int(26 + 42 * f))
        R(c, 0.18, 0.6 * (1 - (i + 1) / 20), 0.82, 0.6 * (1 - i / 20), cor, 40)
    R(c, 0.4, 0.0, 0.6, 0.36, (60, 44, 30), 60); R(c, 0.42, 0.02, 0.58, 0.34, (84, 62, 40), 60)       # porta ao fundo da arcada
    R(c, 0.11, 0.57, 0.19, 0.6, pedra(8), 196); R(c, 0.81, 0.57, 0.89, 0.6, pedra(8), 196)
def cornija(c):
    for (a, b, v, h) in [(0, 0.2, 0, 150), (0.2, 0.3, -24, 176), (0.3, 0.52, 4, 200), (0.52, 0.6, -30, 214), (0.6, 0.86, 8, 236), (0.86, 1, -18, 246)]: R(c, 0, a, 1, b, pedra(v), h)
def silharia(c):
    R(c, 0, 0, 1, 1, pedra(), 150)
    a = np.asarray(c['im']).astype(np.float32) * (0.86 + 0.14 * grao[..., None] ** 3)
    c['im'] = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); c['d'] = ImageDraw.Draw(c['im'])
    for j in range(6):
        R(c, 0, j / 6 - 0.004, 1, j / 6 + 0.004, pedra(-46), 120)
        for i in range(3): x = (i + (0.5 if j % 2 else 0)) / 3; R(c, x - 0.004, j / 6, x + 0.004, (j + 1) / 6, pedra(-46), 120)
def electrico(c):
    R(c, 0, 0, 1, 1, (232, 184, 30), 150)
    R(c, 0, 0.56, 1, 1, (242, 240, 230), 150)
    R(c, 0, 0.53, 1, 0.56, (120, 70, 30), 170); R(c, 0, 0.0, 1, 0.07, (40, 40, 44), 120)
    for k in range(6):
        x0 = 0.03 + k * 0.162
        vidro(c, x0, 0.58, x0 + 0.135, 0.9)
        R(c, x0 - 0.008, 0.57, x0, 0.91, (120, 70, 30), 170); R(c, x0 + 0.135, 0.57, x0 + 0.143, 0.91, (120, 70, 30), 170)
    R(c, 0, 0.93, 1, 1, (226, 224, 214), 190)
    R(c, 0, 0.3, 1, 0.315, (150, 30, 26), 150)

BRANCO = (240, 240, 236); VERDE = (38, 84, 60); BORDO = (112, 36, 34)
cels = []
# linha 0: vaos de andar (a celula e o vao inteiro, fica metida na parede)
c = nova(mk=0); caixilharia(c, BRANCO, 'renda', False); cels.append(c)        # g1
c = nova(mk=0); caixilharia(c, BRANCO, 'lados', False); cels.append(c)        # g2
c = nova(mk=0); caixilharia(c, BRANCO, 'renda', True); cels.append(c)         # s1
c = nova(mk=0); caixilharia(c, VERDE, 'portadas', True); cels.append(c)       # s2
# linha 1: portas e montras
c = nova(mk=0); porta(c, VERDE); cels.append(c)                               # pA
c = nova(mk=0); porta(c, BORDO); cels.append(c)                               # pB
c = nova(mk=0); montra(c, (30, 52, 44), 'MERCEARIA', 0); cels.append(c)       # mA
c = nova(mk=0); montra(c, (96, 32, 30), 'LIVRARIA', 1); cels.append(c)        # mB
# linha 2: planas
c = nova(); arcada(c); cels.append(c)
c = nova(); janela_plana(c, 0.33, 0.3, 0.67, 0.78); cels.append(c)
c = nova(); soco(c); porta_plana(c, (34, 74, 54)); cels.append(c)
c = nova(); cels.append(c)                                                    # liso
# linha 3
c = nova(mk=0); cornija(c); c['mk'] = Image.new('L', (T, T), 0); cels.append(c)
c = nova(mk=0); silharia(c); c['mk'] = Image.new('L', (T, T), 0); cels.append(c)
c = nova(mk=0); electrico(c); cels.append(c)
c = nova(mk=0); caixilharia(c, (60, 44, 34), None, False); cels.append(c)     # g3: madeira escura

atlas = Image.new('RGB', (CE * 4, CE * 4)); alturas = Image.new('L', (CE * 4, CE * 4)); mascara = Image.new('L', (CE * 4, CE * 4))
for i, c in enumerate(cels):
    ao = np.asarray(c['ao'].filter(ImageFilter.GaussianBlur(T * 0.02))).astype(np.float32) / 255.0
    rgb = np.asarray(c['im']).astype(np.float32)
    mk = np.asarray(c['mk']).astype(np.float32) / 255.0
    rgb = rgb * (1 - 0.55 * ao[..., None] * np.maximum((mk > 0.9)[..., None], 0.35))
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).resize((CE, CE), Image.LANCZOS)
    x, y = (i % 4) * CE, (i // 4) * CE
    mascara.paste(c['mk'].resize((CE, CE), Image.BILINEAR), (x, y))
    atlas.paste(im, (x, y)); alturas.paste(c['h'].filter(ImageFilter.GaussianBlur(S * 1.2)).resize((CE, CE), Image.LANCZOS), (x, y))
atlas.save(os.path.join(OUT, 'fachadas.webp'), quality=90, method=6)
# mascara a parte: branco = reboco (leva a cor do predio), cinzento = vidro (brilha), preto = o resto
jpg(mascara.resize((CE * 2, CE * 2), Image.BILINEAR), 'fachadas_m.jpg', 90)
h = np.asarray(alturas).astype(np.float32) / 255.0
gx = np.gradient(h, axis=1) * 9.0; gy = -np.gradient(h, axis=0) * 9.0
nz = 1.0 / np.sqrt(gx * gx + gy * gy + 1)
jpg(Image.fromarray((np.stack([(-gx * nz) * 0.5 + 0.5, (-gy * nz) * 0.5 + 0.5, nz * 0.5 + 0.5], axis=2) * 255).astype(np.uint8)), 'fachadas_n.jpg', 88)
print('cidade feita')
