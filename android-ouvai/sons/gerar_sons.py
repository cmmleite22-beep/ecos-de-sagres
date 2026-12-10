#!/usr/bin/env python3
"""
Gera os efeitos de som da app (sintetizados aqui, sem gravações de terceiros).

    python3 android-ouvai/sons/gerar_sons.py

Escreve app/src/main/res/raw/sfx_*.wav (22 050 Hz, mono, 16 bits). São curtos e baixos de propósito:
numa sala há vários telemóveis e a TV também tem som.
"""
import math
import os
import random
import struct
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'app', 'src', 'main', 'res', 'raw')
RATE = 22050


def note(n):
    """Frequência da nota MIDI n (69 = Lá 440 Hz)."""
    return 440.0 * 2 ** ((n - 69) / 12)


def env(t, dur, attack=0.008, release=None):
    release = release if release is not None else dur * 0.6
    if t < attack:
        return t / attack
    if t > dur - release:
        return max(0.0, (dur - t) / release)
    return 1.0


def tone(freq, dur, kind='sine', vol=0.5, attack=0.006, release=None, slide=0.0):
    out = []
    phase = 0.0
    for i in range(int(dur * RATE)):
        t = i / RATE
        f = freq * (1 + slide * t / dur)
        phase += 2 * math.pi * f / RATE
        if kind == 'sine':
            s = math.sin(phase) + 0.25 * math.sin(2 * phase)
        elif kind == 'square':
            s = 0.6 * (1 if math.sin(phase) >= 0 else -1) + 0.4 * math.sin(phase)
        else:  # triângulo suave
            s = 2 / math.pi * math.asin(math.sin(phase))
        out.append(s * vol * env(t, dur, attack, release))
    return out


def mix(*tracks, offsets=None):
    offsets = offsets or [0.0] * len(tracks)
    n = max(int(o * RATE) + len(t) for t, o in zip(tracks, offsets))
    out = [0.0] * n
    for t, o in zip(tracks, offsets):
        k = int(o * RATE)
        for i, v in enumerate(t):
            out[k + i] += v
    return out


def noise(dur, vol=0.3, seed=1):
    rnd = random.Random(seed)
    return [rnd.uniform(-1, 1) * vol * env(i / RATE, dur, 0.002, dur * 0.9) for i in range(int(dur * RATE))]


def save(name, samples, gain=0.55):
    peak = max(1e-9, max(abs(s) for s in samples))
    k = gain / peak
    path = os.path.join(OUT, name + '.wav')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s * k)) * 32767)) for s in samples))
    print(name, os.path.getsize(path), 'bytes')


SOUNDS = {
    # é a minha vez: dois toques a subir
    'sfx_turn': lambda: mix(tone(note(76), 0.12, 'sine'), tone(note(81), 0.22, 'sine'), offsets=[0, 0.09]),
    # escolha feita: um toque curto e seco
    'sfx_tap': lambda: mix(tone(note(84), 0.07, 'tri', release=0.05), noise(0.02, 0.15)),
    # acertei: arpejo luminoso
    'sfx_correct': lambda: mix(*[tone(note(n), 0.3, 'sine') for n in (72, 76, 79, 84)], offsets=[0, 0.07, 0.14, 0.21]),
    # errei: dois tons graves a descer
    'sfx_wrong': lambda: mix(tone(note(52), 0.18, 'square', 0.35), tone(note(47), 0.3, 'square', 0.35, slide=-0.08), offsets=[0, 0.16]),
    # VAI: subida rápida e um golpe
    'sfx_vai': lambda: mix(tone(note(60), 0.28, 'square', 0.25, slide=1.0), noise(0.08, 0.35, 3), tone(note(72), 0.25, 'sine'), offsets=[0, 0.26, 0.26]),
    # RACHA: acorde suave e baixo, «fico pelo seguro»
    'sfx_racha': lambda: mix(tone(note(57), 0.35, 'tri'), tone(note(64), 0.35, 'tri', 0.35)),
    # vitória: fanfarra curta
    'sfx_win': lambda: mix(*[tone(note(n), d, 'sine') for n, d in ((72, 0.16), (76, 0.16), (79, 0.16), (84, 0.7))],
                           tone(note(79), 0.7, 'tri', 0.25), offsets=[0, 0.14, 0.28, 0.42, 0.42]),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, make in SOUNDS.items():
        save(name, make())
