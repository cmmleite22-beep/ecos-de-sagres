# Monta o vídeo de promoção a partir do que gravar.mjs deixou na pasta (tv/, <nome>/, cenas.json).
# Uso: python3 android-luz/loja/video/montar.py video-farol saida.mp4
import json, os, sys, subprocess, bisect
from PIL import Image, ImageDraw, ImageFont, ImageFilter

PASTA, SAIDA = sys.argv[1], sys.argv[2]
AQUI = os.path.dirname(os.path.abspath(__file__))
FPS = 30
W, H = 1920, 1080
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FS = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
AMARELO = (255, 210, 74)

dados = json.load(open(os.path.join(PASTA, 'cenas.json')))
cenas = dados['cenas']
listas = {}
def lista(nome):
    if nome not in listas:
        l = json.load(open(os.path.join(PASTA, nome, 'lista.json')))
        listas[nome] = ([t for t, _ in l], [n for _, n in l])
    return listas[nome]
cache = {}
def imagem(nome, t):
    ts, ns = lista(nome)
    i = max(0, bisect.bisect_right(ts, t) - 1)
    k = (nome, ns[i])
    if k not in cache:
        if len(cache) > 400: cache.clear()
        cache[k] = Image.open(os.path.join(PASTA, nome, ns[i])).convert('RGB')
    return cache[k]

def fundo():
    g = Image.new('RGB', (W, H), (8, 18, 34))
    d = ImageDraw.Draw(g)
    for y in range(H):
        a = y / H
        d.line([(0, y), (W, y)], fill=(int(8 + 10 * a), int(18 + 22 * a), int(34 + 36 * a)))
    return g
FUNDO = fundo()

def legenda(img, txt, sobre=False):
    d = ImageDraw.Draw(img, 'RGBA')
    f = ImageFont.truetype(FB, 50)
    w = d.textlength(txt, font=f)
    while w > W - 160:
        f = ImageFont.truetype(FB, f.size - 2); w = d.textlength(txt, font=f)
    x, y = (W - w) / 2, 34
    if sobre:
        d.rounded_rectangle([x - 34, y - 16, x + w + 34, y + f.size + 22], 22, fill=(6, 14, 28, 215))
    d.text((x, y), txt, font=f, fill=AMARELO)

def moldura_tel(tel):
    th = 880
    tw = round(tel.width * th / tel.height)
    t = tel.resize((tw, th), Image.LANCZOS)
    m = Image.new('RGBA', (tw + 28, th + 28), (0, 0, 0, 0))
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, tw + 27, th + 27], 44, fill=(20, 22, 28, 255), outline=(70, 76, 90, 255), width=3)
    mask = Image.new('L', (tw, th), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, tw - 1, th - 1], 32, fill=255)
    m.paste(t, (14, 14), mask)
    return m

def sombra(img, caixa, r=30):
    s = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(s).rounded_rectangle(caixa, r, fill=(0, 0, 0, 150))
    img.paste(s.filter(ImageFilter.GaussianBlur(18)), (0, 0), s.filter(ImageFilter.GaussianBlur(18)))

def quadro(c, t):
    if c.get('tvFoco') or not c.get('tel'):
        img = imagem('tv', t).resize((W, H), Image.LANCZOS)
        legenda(img, c['legenda'], sobre=True)
        return img
    img = FUNDO.copy()
    tel = moldura_tel(imagem(c['tel'], t))
    tx = W - 60 - tel.width
    ty = 140 + (H - 140 - tel.height) // 2 + 4
    tvw = tx - 60 - 60
    tvh = round(tvw * 9 / 16)
    tvx, tvy = 60, 140 + (H - 140 - tvh) // 2
    sombra(img, [tvx + 8, tvy + 14, tvx + tvw + 8, tvy + tvh + 14], 20)
    sombra(img, [tx + 8, ty + 14, tx + tel.width + 8, ty + tel.height + 14], 44)
    tv = imagem('tv', t).resize((tvw, tvh), Image.LANCZOS)
    img.paste((40, 46, 60), [tvx - 6, tvy - 6, tvx + tvw + 6, tvy + tvh + 6])
    img.paste(tv, (tvx, tvy))
    img.paste(tel, (tx, ty), tel)
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FR, 26)
    d.text((tvx + tvw / 2, tvy + tvh + 22), 'TV', font=f, fill=(150, 165, 190), anchor='mt')
    d.text((tx + tel.width / 2, ty + tel.height + 8), 'Phone', font=f, fill=(150, 165, 190), anchor='mt')
    legenda(img, c['legenda'])
    return img

def cartao(titulo, linhas, icone=True):
    img = FUNDO.copy()
    d = ImageDraw.Draw(img)
    y = 210
    if icone:
        ic = Image.open(os.path.join(AQUI, '..', 'icone-512.png')).convert('RGBA').resize((300, 300), Image.LANCZOS)
        img.paste(ic, ((W - 300) // 2, 150), ic); y = 500
    f = ImageFont.truetype(FS, 92)
    d.text((W / 2, y), titulo, font=f, fill=AMARELO, anchor='mt')
    y += 140
    for i, l in enumerate(linhas):
        f2 = ImageFont.truetype(FB if i == 0 else FR, 46 if i == 0 else 40)
        d.text((W / 2, y), l, font=f2, fill=(235, 240, 250), anchor='mt'); y += 70
    return img

# tempos de cada cena: [início, fim, máximo de segundos (fica o fim da cena)]
MAX = {'Move room to room by tapping the map': 5, 'Was it the Pirate?': 5.5, 'Scan the QR code and join from any phone': 6, 'The host picks the rules': 4}
segs = []
for i, (a, b) in enumerate(zip(cenas, cenas[1:])):
    ini, fim = a['t'], b['t']
    m = MAX.get(a['legenda'], 6.5) * 1000
    if fim - ini > m: ini = fim - m
    segs.append((a, ini, fim))

proc = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                         '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', SAIDA], stdin=subprocess.PIPE)
anterior = None
def escreve(img):
    global anterior
    proc.stdin.write(img.tobytes()); anterior = img
def transicao(nova, n=9):
    if anterior is None: return
    for k in range(1, n + 1):
        escreve(Image.blend(anterior, nova, k / (n + 1)))

ab = cartao('Who Put Out the Lighthouse?', ['A social deduction party game for your TV', '4–10 players · phones are the controllers'])
for _ in range(int(3.5 * FPS)): escreve(ab)
for c, ini, fim in segs:
    n = int((fim - ini) / 1000 * FPS)
    primeiro = quadro(c, ini)
    transicao(primeiro)
    for k in range(n):
        escreve(quadro(c, ini + k * 1000 / FPS))
fe = cartao('Who Put Out the Lighthouse?', ['Play on Chromecast and Android TV', '7 languages · guests always play free', 'Full and kids’ manuals included'])
transicao(fe, 15)
for _ in range(int(4.5 * FPS)): escreve(fe)
proc.stdin.close(); proc.wait()
print('feito', SAIDA)
