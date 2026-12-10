#!/usr/bin/env python3
"""
Gera as animações Lottie da app (originais, desenhadas aqui em código, sem ficheiros de terceiros).

    python3 android-ouvai/animacoes/gerar_lottie.py

Escreve app/src/main/res/raw/anim_*.json. Cores iguais às do tema (ui/theme/Theme.kt).
Para ver as animações: node web-ouvai/test/lottie-frames.mjs (desenha fotogramas com lottie-web).
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'app', 'src', 'main', 'res', 'raw')
FR = 60
W = H = 400
C = (200, 200)


def rgb(hexcode):
    h = hexcode.lstrip('#')
    return [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)] + [1]


GREEN, RED, ORANGE, PURPLE, YELLOW, WHITE, INK = (
    rgb('28C88A'), rgb('F04E62'), rgb('FF7138'), rgb('7B45FF'), rgb('FFD447'), rgb('FFFFFF'), rgb('11101C'))

# ---------- propriedades ----------


def static(v):
    return {'a': 0, 'k': v}


def anim(*frames, ease=(0.33, 0.0, 0.2, 1.0)):
    """frames: (t, valor) ...; a curva vale para todos os segmentos (o último fotograma só tem t e s)."""
    ks = []
    for i, (t, v) in enumerate(frames):
        v = v if isinstance(v, list) else [v]
        k = {'t': t, 's': v}
        if i < len(frames) - 1:
            k['o'] = {'x': ease[0], 'y': ease[1]}
            k['i'] = {'x': ease[2], 'y': ease[3]}
        ks.append(k)
    return {'a': 1, 'k': ks}


SPRING = (0.34, 0.0, 0.3, 1.0)


def transform(p=(0, 0), s=None, r=None, o=None):
    return {'ty': 'tr', 'p': static(list(p)), 'a': static([0, 0]),
            's': s or static([100, 100]), 'r': r or static(0), 'o': o or static(100),
            'sk': static(0), 'sa': static(0)}


def group(*items, tr=None, nm='g'):
    return {'ty': 'gr', 'nm': nm, 'it': list(items) + [tr or transform()]}


def ellipse(w, h=None, p=(0, 0)):
    return {'ty': 'el', 'd': 1, 's': static([w, h or w]), 'p': static(list(p))}


def rect(w, h, r=0, p=(0, 0)):
    return {'ty': 'rc', 'd': 1, 's': static([w, h]), 'p': static(list(p)), 'r': static(r)}


def path(points, closed=True):
    n = len(points)
    return {'ty': 'sh', 'd': 1, 'ks': static({'c': closed, 'v': [list(p) for p in points],
                                                'i': [[0, 0]] * n, 'o': [[0, 0]] * n})}


def fill(c, o=None):
    return {'ty': 'fl', 'c': static(c), 'o': o or static(100), 'r': 1}


def stroke(c, w):
    return {'ty': 'st', 'c': static(c), 'o': static(100), 'w': static(w), 'lc': 2, 'lj': 2, 'ml': 4}


def trim(end):
    return {'ty': 'tm', 's': static(0), 'e': end, 'o': static(0), 'm': 1}


def layer(nm, shapes, op, p=C, s=None, r=None, o=None, ip=0):
    return {'ddd': 0, 'ind': 0, 'ty': 4, 'nm': nm, 'sr': 1,
            'ks': {'o': o or static(100), 'r': r or static(0), 'p': static([p[0], p[1], 0]),
                   'a': static([0, 0, 0]), 's': s or static([100, 100, 100])},
            'ao': 0, 'shapes': shapes, 'ip': ip, 'op': op, 'st': 0, 'bm': 0}


def comp(nm, op, layers):
    for i, l in enumerate(layers):
        l['ind'] = i + 1
    return {'v': '5.7.4', 'fr': FR, 'ip': 0, 'op': op, 'w': W, 'h': H, 'nm': nm, 'ddd': 0, 'assets': [], 'layers': layers}


def pop(t0=0, t1=14, t2=22, peak=112):
    """Escala a crescer com ressalto: 0 → peak → 100."""
    return anim((t0, [0, 0, 100]), (t1, [peak, peak, 100]), (t2, [100, 100, 100]), ease=SPRING)


def burst(op, color, n=10, start=8, r0=95, r1=165, size=16, seed=1):
    """Pontos que saltam do centro para fora e desaparecem."""
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n + rnd.uniform(-0.15, 0.15)
        p0 = (C[0] + r0 * math.cos(a), C[1] + r0 * math.sin(a))
        p1 = (C[0] + r1 * math.cos(a), C[1] + r1 * math.sin(a))
        l = layer(f'faisca{i}', [group(ellipse(size), fill(color))], op, p=p0,
                  s=anim((start, [0, 0, 100]), (start + 10, [100, 100, 100]), (start + 26, [30, 30, 100])),
                  o=anim((start, 100), (start + 18, 100), (start + 28, 0)))
        l['ks']['p'] = anim((start, [p0[0], p0[1], 0]), (start + 26, [p1[0], p1[1], 0]))
        out.append(l)
    return out


def ring(op, color, start=4):
    """Anel que se expande e desvanece atrás do símbolo."""
    return layer('anel', [group(ellipse(240), stroke(color, 10))], op,
                 s=anim((start, [60, 60, 100]), (start + 28, [135, 135, 100])),
                 o=anim((start, 90), (start + 28, 0)))


# ---------- animações ----------


def correct():
    op = 60
    check = group(path([(-52, 2), (-14, 40), (58, -38)], closed=False), stroke(WHITE, 26),
                  trim(anim((12, 0), (30, 100))), nm='visto')
    badge = layer('selo', [check, group(ellipse(200), fill(GREEN))], op, s=pop())
    return comp('acerto', op, [badge, ring(op, GREEN)] + burst(op, YELLOW, seed=3))


def wrong():
    op = 60
    a = group(path([(-40, -40), (40, 40)], closed=False), stroke(WHITE, 26), trim(anim((10, 0), (22, 100))))
    b = group(path([(40, -40), (-40, 40)], closed=False), stroke(WHITE, 26), trim(anim((18, 0), (30, 100))))
    shake = anim((30, 0), (34, -10), (38, 9), (42, -6), (46, 4), (50, 0))
    badge = layer('selo', [a, b, group(ellipse(200), fill(RED))], op, s=pop(), r=shake)
    return comp('erro', op, [badge, ring(op, RED)])


def vai():
    op = 60
    bolt = [(18, -92), (-46, 10), (-4, 10), (-22, 92), (48, -18), (4, -18)]
    rays = []
    for i in range(8):
        a = 2 * math.pi * i / 8
        p0 = (118 * math.cos(a), 118 * math.sin(a))
        p1 = (160 * math.cos(a), 160 * math.sin(a))
        rays.append(group(path([p0, p1], closed=False), stroke(YELLOW, 12), trim(anim((10, 0), (24, 100)))))
    sym = layer('raio', [group(path(bolt), fill(WHITE)), group(ellipse(196), fill(ORANGE))], op,
                s=pop(peak=118), r=anim((0, -25), (22, 0), ease=SPRING))
    glow = layer('raios', rays, op, o=anim((10, 100), (40, 100), (56, 0)),
                 r=anim((10, 0), (56, 20)))
    return comp('vai', op, [sym, glow, ring(op, ORANGE)])


def racha():
    op = 60
    shield = [(0, -78), (62, -52), (56, 20), (0, 80), (-56, 20), (-62, -52)]
    line = group(path([(0, -46), (0, 50)], closed=False), stroke(PURPLE, 14), trim(anim((14, 0), (28, 100))))
    sym = layer('escudo', [line, group(path(shield), fill(WHITE)), group(ellipse(196), fill(PURPLE))], op,
                s=pop(peak=108))
    # o escudo «respira» devagar: jogar pelo seguro
    sym['ks']['s'] = anim((0, [0, 0, 100]), (14, [108, 108, 100]), (22, [100, 100, 100]),
                          (40, [104, 104, 100]), (58, [100, 100, 100]), ease=SPRING)
    return comp('racha', op, [sym, ring(op, PURPLE)])


def star(r_out=92, r_in=40, n=5):
    pts = []
    for i in range(2 * n):
        r = r_out if i % 2 == 0 else r_in
        a = -math.pi / 2 + math.pi * i / n
        pts.append((round(r * math.cos(a), 2), round(r * math.sin(a), 2)))
    return pts


def win():
    op = 120
    rnd = random.Random(7)
    colors = [YELLOW, ORANGE, GREEN, PURPLE, RED, WHITE]
    confetti = []
    for i in range(26):
        a = -math.pi / 2 + rnd.uniform(-1.25, 1.25)
        v = rnd.uniform(150, 260)
        start = rnd.randint(6, 16)
        p0 = (C[0], C[1] + 10)
        apex = (C[0] + v * 0.95 * math.cos(a), C[1] + v * 0.8 * math.sin(a))
        end = (C[0] + v * 1.4 * math.cos(a), H + 30)
        l = layer(f'confete{i}', [group(rect(rnd.choice([10, 14]), rnd.choice([20, 26]), 3), fill(rnd.choice(colors)))], op, p=p0,
                  r=anim((start, rnd.randint(0, 90)), (op, rnd.choice([-1, 1]) * rnd.randint(360, 720))),
                  o=anim((start, 100), (op - 20, 100), (op - 4, 0)))
        l['ks']['p'] = anim((start, [p0[0], p0[1], 0]), (start + 24, [apex[0], apex[1], 0]), (op, [end[0], end[1], 0]),
                            ease=(0.2, 0.6, 0.6, 1.0))
        confetti.append(l)
    trophy = layer('estrela', [group(path(star(84, 36)), fill(YELLOW)),
                               group(path(star()), fill(INK)),
                               group(ellipse(210), fill(WHITE, static(14)))], op,
                   s=pop(4, 20, 30, 120), r=anim((4, -90), (30, 0), ease=SPRING))
    shine = layer('brilho', [group(ellipse(250), stroke(YELLOW, 8))], op,
                  s=anim((20, [80, 80, 100]), (60, [120, 120, 100]), (100, [80, 80, 100])),
                  o=anim((20, 0), (40, 70), (100, 0)))
    return comp('vitoria', op, [trophy, shine] + confetti)


ANIMS = {'anim_correct': correct, 'anim_wrong': wrong, 'anim_vai': vai, 'anim_racha': racha, 'anim_win': win}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, f in ANIMS.items():
        with open(os.path.join(OUT, name + '.json'), 'w') as fh:
            json.dump(f(), fh, separators=(',', ':'))
        print(name, os.path.getsize(os.path.join(OUT, name + '.json')), 'bytes')
