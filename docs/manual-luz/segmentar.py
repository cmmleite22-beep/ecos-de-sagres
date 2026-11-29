# Divide um manual em português (HTML) num modelo com {{id}} e na lista de textos a traduzir.
# Uso: python3 segmentar.py manual-pt-fonte.html m  ->  manual.modelo.html + textos/manual.pt.json
import json, re, sys, os
src, pref = sys.argv[1], sys.argv[2]
nome = os.path.basename(src).split('-')[0]
html = open(src, encoding='utf8').read()
INLINE = {'b', 'br', 'span', 'i', 'em', 'strong', 'a'}
SKIP = {'style', 'script'}
toks = re.split(r'(<[^>]+>)', html)
out, run, textos, ids, skip = [], [], {}, {}, None
fecho_bloco = False
def tag(t):
    m = re.match(r'</?\s*([a-zA-Z0-9]+)', t); return m.group(1).lower() if m else ''
def flush():
    global run
    s = ''.join(run); run = []
    if not s: return
    core = s.strip()
    if not re.search(r'[^\W\d_]', re.sub(r'<[^>]+>', '', core)) or (core.startswith('<span class="num"')):
        out.append(s); return
    # tags inline soltas no início/fim que não fecham dentro do segmento ficam fora
    lead = s[:len(s) - len(s.lstrip())]; trail = s[len(s.rstrip()):]
    if core not in ids:
        ids[core] = f'{pref}{len(ids) + 1:03d}'; textos[ids[core]] = core
    out.append(lead + '{{' + ids[core] + '}}' + trail)
for t in toks:
    if not t: continue
    if t.startswith('<'):
        n = tag(t)
        if skip:
            out.append(t)
            if t.startswith('</') and n == skip: skip = None
            continue
        if n in SKIP and not t.startswith('</'): flush(); out.append(t); skip = n; continue
        global_fb = None
        if n == 'span' and re.search(r'class="(num|n)"', t): fecho_bloco = True; flush(); out.append(t); continue
        if n == 'span' and t.startswith('</') and fecho_bloco: fecho_bloco = False; flush(); out.append(t); continue
        if n in INLINE: run.append(t); continue
        flush(); out.append(t)
    else:
        if skip: out.append(t)
        else: run.append(t)
flush()
modelo = ''.join(out)
# segmentos com tags desequilibradas: avisa
for k, v in textos.items():
    a = len(re.findall(r'<(b|span|i|em|strong|a)[\s>]', v)); f = len(re.findall(r'</(b|span|i|em|strong|a)>', v))
    if a != f: print('AVISO desequilibrado', k, v[:80])
open(f'{nome}.modelo.html', 'w', encoding='utf8').write(modelo)
os.makedirs('textos', exist_ok=True)
json.dump(textos, open(f'textos/{nome}.pt.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(nome, len(textos), 'textos', sum(len(v) for v in textos.values()), 'carateres')
