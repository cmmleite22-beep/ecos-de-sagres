# Volta real: caminho mais curto na rede de estradas (OpenStreetMap, via Overture) entre pontos de passagem.
import heapq, collections, numpy as np, shapely, shapely.ops
from comum import ler

CUSTO = {'primary': 1.3, 'secondary': 1.0, 'tertiary': 1.0, 'residential': 1.1, 'unclassified': 1.1, 'living_street': 1.3, 'pedestrian': 1.6,
         'service': 2.5, 'track': 3, 'footway': 12, 'path': 15, 'cycleway': 3, 'unknown': 3, 'trunk': 3}

def rede(pasta):
    seg = [s for s in ler(pasta + '/transportation_segment.parquet') if s['subtype'] == 'road']
    G = collections.defaultdict(list); pos = {}
    for si, s in enumerate(seg):
        c = CUSTO.get(s['class'])
        if c is None: continue
        cs = sorted(s['connectors'] or [], key=lambda k: k['at'])
        for a, b in zip(cs, cs[1:]):
            if b['at'] - a['at'] <= 0: continue
            sub = shapely.ops.substring(s['g'], a['at'], b['at'], normalized=True)
            pts = np.array(sub.coords)
            pos[a['connector_id']] = pts[0]; pos[b['connector_id']] = pts[-1]
            G[a['connector_id']].append((b['connector_id'], sub.length * c, sub.length, si, pts))
            G[b['connector_id']].append((a['connector_id'], sub.length * c, sub.length, si, pts[::-1]))
    return seg, G, pos

def caminho(G, a, b, usados):
    D = {a: 0}; ant = {}; h = [(0, a)]
    while h:
        d, u = heapq.heappop(h)
        if u == b: break
        if d > D.get(u, 1e18): continue
        for v, c, l, si, pts in G[u]:
            if (u, v) in usados: c *= 20  # a volta não repete troços
            nd = d + c
            if nd < D.get(v, 1e18): D[v] = nd; ant[v] = (u, si, pts, l); heapq.heappush(h, (nd, v))
    path = []; u = b
    while u != a: p = ant[u]; path.append((p[0], u, p[1], p[2], p[3])); u = p[0]
    return path[::-1]

def tracar(pasta, wps):
    """Devolve (pontos Nx2, índice do segmento de cada ponto, segmentos, nomes das ruas com metros, comprimento)."""
    seg, G, pos = rede(pasta)
    ids = list(pos); P = np.array([pos[i] for i in ids])
    ns = [ids[int(np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - y)))] for x, y in wps]
    pts = []; quais = []; nomes = []; usados = set(); tot = 0
    for a, b in zip(ns, ns[1:] + ns[:1]):
        for u, v, si, p, l in caminho(G, a, b, usados):
            usados.add((u, v)); usados.add((v, u)); tot += l
            q = p if not pts else p[1:]
            pts.append(q); quais += [si] * len(q)
            n = seg[si]['nome'] or '(' + seg[si]['class'] + ')'
            if not nomes or nomes[-1][0] != n: nomes.append([n, 0])
            nomes[-1][1] += l
    return np.vstack(pts), np.array(quais), seg, nomes, tot
