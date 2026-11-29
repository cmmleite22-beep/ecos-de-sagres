# Gera os manuais em PDF (completo e para crianças) em todas as línguas, a partir dos modelos e das capturas.
# 1) capturas:  for L in pt pt-BR en es fr de zh; do LINGUA=$L OUT=/tmp/cap/$L node tests/luz-e2e.mjs; LINGUA=$L OUT=/tmp/cap/$L node tests/luz-bots-e2e.mjs; done
# 2) manuais:   python3 docs/manual-luz/gerar.py /tmp/cap [línguas…]   ->  public/luz/manual/<língua>/manual.pdf e criancas.pdf
import json, os, re, subprocess, sys, shutil
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..'))
CAP = sys.argv[1]
LINGUAS = sys.argv[2:] or ['pt', 'pt-BR', 'en', 'es', 'fr', 'de', 'zh']
HTML_LANG = {'pt': 'pt-PT', 'pt-BR': 'pt-BR', 'en': 'en', 'es': 'es', 'fr': 'fr', 'de': 'de', 'zh': 'zh-Hans'}
TMP = os.path.join('/tmp', 'manual-luz')
INTEIRAS = {'entrar', 'sala', 'sala-bots', 'apagao', 'mochila-pirata', 'gaivota', 'bone', 'tarefa-taps'}

def imagens(lang, dest):
    os.makedirs(dest, exist_ok=True)
    for f in os.listdir(os.path.join(CAP, lang)):
        if not f.endswith('.png'): continue
        im = Image.open(os.path.join(CAP, lang, f)).convert('RGB')
        if f.startswith('telemovel'):
            # corta o fundo vazio por baixo do conteúdo (ignora o botão ⏻ fixo no canto de baixo)
            g = im.convert('L'); w, h = g.size; px = g.load(); fim = 0
            for y in range(0, h - 260, 4):
                row = [px[x, y] for x in range(40, w - 40, 6)]
                if max(row) - min(row) > 45: fim = y
            minimo = 900 if f[10:-4] not in INTEIRAS else h  # estas ficam inteiras: o manual mostra-as recortadas por cima
            im = im.crop((0, 0, w, max(minimo, min(h, fim + 70))))
            im = im.resize((620, round(im.height * 620 / im.width)), Image.LANCZOS)
        else:
            im = im.resize((1100, round(im.height * 1100 / im.width)), Image.LANCZOS)
        im.save(os.path.join(dest, f[:-4] + '.jpg'), quality=82, optimize=True)
    # o minijogo sorteado varia de partida para partida: o manual usa o que calhou
    if not os.path.exists(os.path.join(dest, 'telemovel-tarefa-taps.jpg')):
        outra = [f for f in os.listdir(dest) if f.startswith('telemovel-tarefa-') and 'a-dois' not in f]
        if outra: shutil.copy(os.path.join(dest, outra[0]), os.path.join(dest, 'telemovel-tarefa-taps.jpg'))

def ler_txt(p):
    # uma linha por texto: «m001 texto traduzido» (o identificador, um espaço e o texto)
    d = {}
    for linha in open(p, encoding='utf8'):
        linha = linha.rstrip('\n')
        if linha.strip() and not linha.startswith('#'):
            k, _, v = linha.partition(' '); d[k] = v.strip()
    return d

def preencher(doc, lang):
    modelo = open(os.path.join(AQUI, f'{doc}.modelo.html'), encoding='utf8').read()
    pt = json.load(open(os.path.join(AQUI, 'textos', f'{doc}.pt.json'), encoding='utf8'))
    tr = pt if lang == 'pt' else ler_txt(os.path.join(AQUI, 'textos', f'{doc}.{lang}.txt'))
    falta = [k for k in pt if k not in tr]
    if falta: print(f'  {doc}.{lang}: faltam {len(falta)} textos (fica o português):', falta[:5])
    html = re.sub(r'\{\{(\w+)\}\}', lambda m: tr.get(m.group(1), pt[m.group(1)]), modelo)
    html = re.sub(r'<html lang="[^"]*">', f'<html lang="{HTML_LANG[lang]}">', html, count=1)
    if lang == 'zh':
        html = html.replace('</head>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;700;900&family=ZCOOL+KuaiLe&display=swap">\n'
            '<style>body{font-family:"Noto Sans SC",Nunito,sans-serif} h1,h2,h3,h4,.serif,.cover .facts b{font-family:"ZCOOL KuaiLe","Noto Sans SC",serif!important} b{font-weight:900}</style>\n</head>')
    return html

trabalho = []
for lang in LINGUAS:
    d = os.path.join(TMP, lang)
    shutil.rmtree(d, ignore_errors=True)
    imagens(lang, os.path.join(d, 'img'))
    out = os.path.join(RAIZ, 'public', 'luz', 'manual', lang)
    os.makedirs(out, exist_ok=True)
    for doc in ('manual', 'criancas'):
        p = os.path.join(d, doc + '.html')
        open(p, 'w', encoding='utf8').write(preencher(doc, lang))
        trabalho.append({'html': p, 'pdf': os.path.join(out, doc + '.pdf')})
json.dump(trabalho, open(os.path.join(TMP, 'trabalho.json'), 'w'))
subprocess.run(['node', os.path.join(AQUI, 'imprimir.mjs'), os.path.join(TMP, 'trabalho.json')], check=True, cwd=RAIZ)
