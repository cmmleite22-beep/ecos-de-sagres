# Gera os dados reais do mapa livre de Fragoso (Barcelos) e Alvarães (Viana do Castelo) para a Pedalada:
#   - a rede de todos os caminhos das duas freguesias (estradas, ruas, caminhos de terra e trilhos do OpenStreetMap, via
#     Overture Maps), com os cruzamentos, o piso e a altitude de cada ponto (Copernicus DEM GLO-30);
#   - o relevo da zona (grelha de 30 m) e os edifícios junto aos caminhos (contornos reais), por quadrículas de 200 m.
# Uso: BBOX=-8.78,-8.665,41.58,41.66 python3 obter.py divisions/division_area transportation/segment buildings/building
#      base/land base/land_use base/water (na pasta de trabalho, com o dem.tif do Copernicus) e depois
#      python3 gerar.py <pasta de trabalho> <public/pedalada>
import sys, json, math, os, zlib, collections, numpy as np, rasterio, shapely, shapely.ops, pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import Point, LineString, Polygon
from shapely.strtree import STRtree
from scipy.ndimage import gaussian_filter, grey_opening

PASTA, SAIDA = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retoques as RT
LON0, LAT0 = -8.69568, 41.61064  # a Igreja Matriz de Fragoso é a origem
KX = math.cos(math.radians(LAT0)) * 111320.0; KY = 111132.0
FREGUESIAS = ('Fragoso', 'Alvarães')

def metros(g): return shapely.transform(g, lambda c: np.column_stack([(c[:, 0] - LON0) * KX, (c[:, 1] - LAT0) * KY]))
def ler(tab, graus=False):
    out = []
    for r in pq.read_table(PASTA + '/' + tab).to_pylist():
        g = wkb.loads(r['geometry']); r['g'] = g if graus else metros(g); r['nome'] = (r.get('names') or {}).get('primary'); out.append(r)
    return out

# ---------- limite das freguesias ----------
div = [r for r in ler('div/divisions_division_area.parquet') if r['subtype'] == 'locality' and r['nome'] in FREGUESIAS]
AREA = shapely.ops.unary_union([r['g'] for r in div]); BORDA = AREA.buffer(60)
print('área', round(AREA.area / 1e6, 1), 'km²', [round(v) for v in AREA.bounds])

# ---------- relevo ----------
CEL = 30.0
bx0, by0, bx1, by1 = AREA.bounds
X0, Y0 = math.floor((bx0 - 900) / CEL) * CEL, math.floor((by0 - 900) / CEL) * CEL
nx, ny = int((bx1 + 900 - X0) / CEL) + 2, int((by1 + 900 - Y0) / CEL) + 2
X1, Y1 = X0 + (nx - 1) * CEL, Y0 + (ny - 1) * CEL
gx, gy = np.meshgrid(X0 + np.arange(nx) * CEL, Y0 + np.arange(ny) * CEL)
with rasterio.open(PASTA + '/dem.tif') as ds:
    dem = ds.read(1).astype('float32'); T = ~ds.transform
    col, lin = T * (gx / KX + LON0, gy / KY + LAT0)
    c0, l0 = np.floor(col - 0.5).astype(int), np.floor(lin - 0.5).astype(int); fc, fl = col - 0.5 - c0, lin - 0.5 - l0
    g = lambda l, c: dem[np.clip(l, 0, dem.shape[0] - 1), np.clip(c, 0, dem.shape[1] - 1)]
    alt = (g(l0, c0) * (1 - fc) + g(l0, c0 + 1) * fc) * (1 - fl) + (g(l0 + 1, c0) * (1 - fc) + g(l0 + 1, c0 + 1) * fc) * fl
# o modelo de superfície inclui casas e copas: uma abertura morfológica tira os altos estreitos e fica o chão
chao = gaussian_filter(grey_opening(alt, size=(5, 5)), 1.0)
estrada = gaussian_filter(chao, 1.6)  # as estradas não acompanham cada cova: seguem o relevo alisado
def amostra(grelha, x, y):
    u, v = (np.asarray(x) - X0) / CEL, (np.asarray(y) - Y0) / CEL
    i, j = np.clip(np.floor(u).astype(int), 0, nx - 2), np.clip(np.floor(v).astype(int), 0, ny - 2); a, b = u - i, v - j
    return (grelha[j, i] * (1 - a) + grelha[j, i + 1] * a) * (1 - b) + (grelha[j + 1, i] * (1 - a) + grelha[j + 1, i + 1] * a) * b
print('relevo', nx, 'x', ny, 'altitude', round(float(chao.min())), 'a', round(float(chao.max())), 'm')

# ---------- uso do solo ----------
terra = ler('base_land.parquet'); uso = ler('base_land_use.parquet')
pol = lambda l: [t['g'] for t in l if t['g'].geom_type in ('Polygon', 'MultiPolygon')]
FLOR = shapely.ops.unary_union(pol([t for t in terra if t['subtype'] in ('forest', 'shrub', 'wood')] + [t for t in uso if t.get('class') in ('forest', 'wood')]))
shapely.prepare(FLOR)

# ---------- rede de caminhos ----------
# piso de cada caminho: A alcatrão, P paralelo de granito, E estradão de terra, S trilho estreito
def pisoDe(r):
    c = r.get('class'); sup = [s['value'] for s in (r.get('road_surface') or []) if s.get('value')]
    s = sup[0] if sup else None
    if c in ('path', 'footway', 'bridleway', 'cycleway', 'pedestrian'): return 'P' if s == 'paving_stones' else 'A' if s == 'paved' else 'S'
    if s == 'paving_stones': return 'P'
    if s in ('unpaved', 'dirt', 'gravel'): return 'E'
    if c == 'track': return 'A' if s == 'paved' else 'E'
    return 'A'
segs = [r for r in ler('transportation_segment.parquet', True) if r['subtype'] == 'road' and r['class'] not in ('motorway', 'steps', 'trunk') and r['g'].geom_type == 'LineString']
pecas = []  # (nó a, nó b, linha em metros, piso, nome, classe)
nAuto = 0
for r in segs:
    gm = metros(r['g'])
    if not gm.intersects(BORDA): continue
    cs = sorted([(c['at'], c['connector_id']) for c in (r.get('connectors') or [])])
    if len(cs) < 2: continue
    for (a0, ida), (a1, idb) in zip(cs[:-1], cs[1:]):
        if a1 - a0 < 1e-9: continue
        l = shapely.ops.substring(gm, a0, a1, normalized=True)
        if l.geom_type != 'LineString' or l.length < 0.5: continue
        if not l.within(BORDA):
            # sai do mapa: fica só a parte de dentro (o caminho acaba aí, e dá-se meia-volta)
            dentro = l.intersection(BORDA)
            for q in (dentro.geoms if hasattr(dentro, 'geoms') else [dentro]):
                if q.geom_type != 'LineString' or q.length < 8: continue
                pa, pb = Point(q.coords[0]), Point(q.coords[-1]); nAuto += 1
                na = ida if pa.distance(Point(l.coords[0])) < 0.05 else idb if pa.distance(Point(l.coords[-1])) < 0.05 else 'x%da' % nAuto
                nb = idb if pb.distance(Point(l.coords[-1])) < 0.05 else ida if pb.distance(Point(l.coords[0])) < 0.05 else 'x%db' % nAuto
                pecas.append([na, nb, q, pisoDe(r), r['nome'], r['class']])
            continue
        pecas.append([ida, idb, l, pisoDe(r), r['nome'], r['class']])
# retoques à mão: o piso verdadeiro das ruas que foram vistas uma a uma (retoques.py)
emM = lambda lat, lon: Point((lon - LON0) * KX, (lat - LAT0) * KY)
nRet = 0
for nome, lat, lon, piso in RT.PISOS:
    ref = emM(lat, lon)
    for p in pecas:
        if p[4] == nome and p[2].distance(ref) < 1200: p[3] = piso; nRet += 1
print('pisos retocados em', nRet, 'peças')
# o que há à beira das ruas vistas: linhas paralelas ao eixo, do lado e nos metros anotados
BERMAS = []
for chave, (nome, lat, lon, lat0, lon0) in RT.RUAS.items():
    ref = emM(lat, lon); l = shapely.ops.linemerge([p[2] for p in pecas if p[4] == nome and p[2].distance(ref) < 1200])
    if l.geom_type != 'LineString': l = max(l.geoms, key=lambda q: q.length)
    if Point(l.coords[0]).distance(emM(lat0, lon0)) > Point(l.coords[-1]).distance(emM(lat0, lon0)): l = LineString(list(l.coords)[::-1])
    print('rua', nome, round(l.length), 'm')
    for s0, s1, lado, tipo in RT.BERMAS.get(chave, []):
        tr = shapely.ops.substring(l, s0, min(s1, l.length))
        if tr.geom_type != 'LineString' or tr.length < 2: continue
        d = 3.0 if tipo in 'gGbc' else 3.4 if tipo in 'ho' else 3.8
        par = tr.offset_curve(d if lado == 'E' else -d)
        if par.geom_type != 'LineString': par = max(par.geoms, key=lambda q: q.length)
        if par.is_empty or par.length < 2: continue
        n = max(1, int(round(par.length / 4.0)))
        pts = [par.interpolate(k / n, normalized=True) for k in range(n + 1)]
        BERMAS.append([tipo] + [int(round(v * 10)) for q in pts for v in (q.x, -q.y)])
print('peças', len(pecas), 'km', round(sum(p[2].length for p in pecas) / 1000, 1))

# só a parte ligada à igreja
viz = collections.defaultdict(list)
for i, p in enumerate(pecas): viz[p[0]].append(i); viz[p[1]].append(i)
arv = STRtree([p[2] for p in pecas])
iIni = min(arv.query(Point(0, 0).buffer(150)), key=lambda i: pecas[i][2].distance(Point(0, 0)) + (0 if pecas[i][3] in 'AP' else 60))
vistos = set([iIni]); fila = [iIni]
while fila:
    i = fila.pop()
    for n in pecas[i][:2]:
        for j in viz[n]:
            if j not in vistos: vistos.add(j); fila.append(j)
pecas = [pecas[i] for i in sorted(vistos)]
print('ligadas à igreja', len(pecas), 'km', round(sum(p[2].length for p in pecas) / 1000, 1))

# junta as peças seguidas (nós com só dois caminhos do mesmo piso) num só troço
def juntar(pecas):
    while True:
        viz = collections.defaultdict(list)
        for i, p in enumerate(pecas): viz[p[0]].append(i); viz[p[1]].append(i)
        feito = False; mortos = set()
        for n, l in viz.items():
            if len(l) != 2 or l[0] == l[1] or l[0] in mortos or l[1] in mortos: continue
            p, q = pecas[l[0]], pecas[l[1]]
            if p[3] != q[3] or p[0] == p[1] or q[0] == q[1]: continue
            cp = list(p[2].coords) if p[1] == n else list(p[2].coords)[::-1]; a = p[0] if p[1] == n else p[1]
            cq = list(q[2].coords) if q[0] == n else list(q[2].coords)[::-1]; b = q[1] if q[0] == n else q[0]
            if a == b: continue
            pecas[l[0]] = [a, b, LineString(cp + cq[1:]), p[3], p[4] if p[2].length >= q[2].length else q[4], p[5]]
            mortos.add(l[1]); feito = True
        pecas = [p for i, p in enumerate(pecas) if i not in mortos]
        if not feito: return pecas
pecas = juntar(pecas)
print('troços', len(pecas))

# vértices: simplifica (0,4 m), mas com um ponto pelo menos de 20 em 20 m para a altitude acompanhar o relevo
def vertices(l):
    l = l.simplify(0.4); c = np.array(l.coords); out = [c[0]]
    for a, b in zip(c[:-1], c[1:]):
        n = max(1, int(math.ceil(np.hypot(*(b - a)) / 20.0)))
        for k in range(1, n + 1): out.append(a + (b - a) * k / n)
    return np.array(out)
nos = {}; arestas = []; nomes = []; iNome = {}
def no(nid, xy):
    if nid not in nos: nos[nid] = [len(nos), xy[0], xy[1]]
    return nos[nid][0]
linhas = []
for a, b, l, piso, nome, classe in pecas:
    v = vertices(l); ia, ib = no(a, v[0]), no(b, v[-1])
    v[0] = nos[a][1:]; v[-1] = nos[b][1:]
    m = l.interpolate(0.5, normalized=True)
    casas = 0  # contado mais abaixo
    if nome and nome not in iNome: iNome[nome] = len(nomes); nomes.append(nome)
    arestas.append({'a': ia, 'b': ib, 'v': v, 'piso': piso, 'nome': iNome.get(nome, -1), 'l': l, 'classe': classe, 'flor': bool(shapely.contains_xy(FLOR, m.x, m.y))})
    linhas.append(l)
REDE = shapely.ops.unary_union(linhas)
grau = collections.Counter(); [grau.update([e['a'], e['b']]) for e in arestas]
print('nós', len(nos), 'cruzamentos', sum(1 for g in grau.values() if g >= 3), 'becos', sum(1 for g in grau.values() if g == 1), 'km', round(REDE.length / 1000, 1),
      'por piso', {k: round(sum(e['l'].length for e in arestas if e['piso'] == k) / 1000, 1) for k in 'APES'})

# ---------- edifícios (até 90 m de um caminho), por quadrículas de 200 m ----------
QUAD = 200.0
arvR = STRtree(linhas)
eds = [b for b in ler('buildings_building.parquet') if b['g'].geom_type in ('Polygon', 'MultiPolygon')]
cand = []
for b in eds:
    for p in (b['g'].geoms if b['g'].geom_type == 'MultiPolygon' else [b['g']]):
        if p.area < 12 or not p.centroid.within(BORDA): continue
        j = arvR.nearest(p)
        if linhas[j].distance(p) > 90: continue
        cand.append((b, p))
arvP = STRtree([c[1] for c in cand])
faixas = {k: shapely.ops.unary_union([e['l'].buffer({'A': 3.3, 'P': 2.9, 'E': 2.6, 'S': 1.2}[k]) for e in arestas if e['piso'] == k]) for k in 'APES'}
FAIXA = shapely.ops.unary_union(list(faixas.values())); shapely.prepare(FAIXA)
quad = {}; nEd = 0; nPts = 0; casasPerto = np.zeros(len(arestas))
IGREJAS = {}; MARCOS = {'igreja': [0, 0]}
for b, p in cand:
    p = shapely.simplify(p, 0.8)
    if not p.is_valid: p = p.buffer(0)
    if p.intersects(FAIXA): p = p.difference(FAIXA)  # os caminhos ficam livres
    if p.is_empty: continue
    if p.geom_type == 'MultiPolygon': p = max(p.geoms, key=lambda q: q.area)
    if p.geom_type != 'Polygon' or p.area < 10: continue
    p = shapely.geometry.polygon.orient(Polygon(p.exterior), 1.0)
    xy = np.array(p.exterior.coords)[:-1]
    if len(xy) < 3 or len(xy) > 40: xy = np.array(shapely.geometry.polygon.orient(Polygon(p.minimum_rotated_rectangle.exterior), 1.0).exterior.coords)[:-1]
    area = p.area; h = b.get('height'); nf = b.get('num_floors'); r = (zlib.crc32(str(b['id']).encode()) % 1000) / 1000.0  # (sempre igual, para o mapa não mudar de cada vez que se gera)
    pisos = int(nf) if nf else max(1, int(round(h / 3.1))) if h else (1 if area < 60 else 2 if r > 0.35 else 1) if area < 900 else 2
    cor = 0
    for lat, lon, pz, cr in RT.CASAS:
        if p.distance(emM(lat, lon)) < 3: pisos, cor = pz, cr; break
    esc = 0
    for k in range(len(xy)):
        a, c = xy[k], xy[(k + 1) % len(xy)]; m = (a + c) / 2; t = c - a; L = np.hypot(*t)
        if L < 0.3: esc |= 1 << k; continue
        fora = Point(m + np.array([t[1], -t[0]]) / L * 0.7)
        if any(cand[j][1].contains(fora) for j in arvP.query(fora) if cand[j][0] is not b): esc |= 1 << k
    igreja = b.get('class') in ('church', 'chapel', 'cathedral') or (b['nome'] or '').startswith(('Igreja', 'Capela'))
    c = p.centroid
    if igreja and b['nome']: IGREJAS[b['nome']] = [round(c.x, 1), round(-c.y, 1)]
    quad.setdefault('%d,%d' % (math.floor(c.x / QUAD), math.floor(-c.y / QUAD)), []).append([pisos, esc, (1 if igreja else 2 if area > 900 else 0) + 8 * cor] + [int(round(v * 10)) for q in xy for v in (q[0], -q[1])])
    nEd += 1; nPts += len(xy)
    for nm, (lat, lon) in RT.MARCOS.items():
        if p.distance(emM(lat, lon)) < 4:
            # fica no centro do contorno, virado ao longo do lado maior, com a fachada para o caminho mais próximo
            rr = np.array(p.minimum_rotated_rectangle.exterior.coords)[:4]; la, lb = rr[1] - rr[0], rr[2] - rr[1]; eixo = la if np.hypot(*la) > np.hypot(*lb) else lb; eixo = eixo / np.hypot(*eixo)
            pf = np.array([c.x, c.y]) + eixo * 6; pt_ = np.array([c.x, c.y]) - eixo * 6
            if FAIXA.distance(Point(pt_)) < FAIXA.distance(Point(pf)): eixo = -eixo
            MARCOS[nm] = [round(c.x, 1), round(-c.y, 1), 0, round(math.atan2(eixo[0], -eixo[1]), 3)]
    for j in arvR.query(p.buffer(40)): casasPerto[j] += 1
print('edifícios', nEd, 'vértices', nPts, 'igrejas', IGREJAS)

# zona de cada troço: f floresta, s aldeia (casas à beira do caminho), a campo
for i, e in enumerate(arestas):
    dens = casasPerto[i] / max(40.0, e['l'].length) * 100
    e['zona'] = 's' if dens >= 2.2 else 'f' if e['flor'] else 'a'
print('zonas', {k: round(sum(e['l'].length for e in arestas if e['zona'] == k) / 1000, 1) for k in 'sfa'})

# ---------- ficheiros ----------
os.makedirs(SAIDA + '/reais', exist_ok=True)
dm = lambda v: int(round(float(v) * 10))
listaNos = sorted(nos.values())
A = []
for e in arestas:
    v = e['v']; alt = amostra(estrada, v[:, 0], v[:, 1])
    x = np.round(v[:, 0] * 10).astype(int); z = np.round(-v[:, 1] * 10).astype(int); h = np.round(alt * 10).astype(int)
    # [nó a, nó b, piso+zona, nome, dx, dz, altitude, dx, dz, altitude, ...] (decímetros; o primeiro ponto é o nó a)
    fl = [int(h[0])]
    for k in range(1, len(x)): fl += [int(x[k] - x[k - 1]), int(z[k] - z[k - 1]), int(h[k])]
    A.append([e['a'], e['b'], e['piso'] + e['zona'], e['nome']] + fl)
# onde se começa: o caminho mais perto da igreja
ini = min(range(len(arestas)), key=lambda i: arestas[i]['l'].distance(Point(0, 0)) + (0 if arestas[i]['piso'] in 'AP' else 60))
eI = arestas[ini]; noI = eI['a'] if Point(eI['v'][0]).distance(Point(0, 0)) < Point(eI['v'][-1]).distance(Point(0, 0)) else eI['b']
dados = {
    'rede': {'nos': [v for n in listaNos for v in (dm(n[1]), dm(-n[2]))], 'arestas': A, 'nomes': nomes, 'inicio': noI},
    'marcos': MARCOS, 'bermas': BERMAS, 'igrejas': IGREJAS,
    'relevo': {'nx': nx, 'nz': ny, 'x0': X0, 'z0': -Y1, 'cel': CEL, 'ficheiro': 'reais/fragoso-relevo.bin'}, 'edificios': 'reais/fragoso-edificios.json',
    'creditos': '© OpenStreetMap contributors (ODbL), Overture Maps Foundation, Microsoft · Copernicus DEM GLO-30 © DLR/Airbus, ESA',
}
open(SAIDA + '/circuito-fragoso.js', 'w').write('// Dados reais do mapa livre de Fragoso e Alvarães (gerados por tools/pedalada-fragoso/gerar.py; não editar à mão).\n'
    '// Caminhos e edifícios: © OpenStreetMap contributors (ODbL), via Overture Maps. Relevo: Copernicus DEM GLO-30.\n'
    '(function (P) { P.Reais = P.Reais || {}; P.Reais.fragoso = ' + json.dumps(dados, separators=(',', ':'), ensure_ascii=False) + '; })(typeof window !== \'undefined\' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));\n')
np.round(chao[::-1] * 10).astype('<i2').tofile(SAIDA + '/reais/fragoso-relevo.bin')
json.dump({'quad': QUAD, 'celulas': quad}, open(SAIDA + '/reais/fragoso-edificios.json', 'w'), separators=(',', ':'))
for f in ('circuito-fragoso.js', 'reais/fragoso-relevo.bin', 'reais/fragoso-edificios.json'): print(f, round(os.path.getsize(SAIDA + '/' + f) / 1024), 'KB')

# ---------- imagem de conferência ----------
if os.environ.get('IMAGEM'):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(16, 14)); ax.imshow(chao, extent=(X0, X1, Y0, Y1), origin='lower', cmap='terrain', alpha=0.5)
    for e in arestas: ax.plot(e['v'][:, 0], e['v'][:, 1], color={'A': '#333', 'P': '#a33', 'E': '#a70', 'S': '#0a0'}[e['piso']], lw=1.2 if e['zona'] != 's' else 2)
    ax.plot(*AREA.exterior.xy if AREA.geom_type == 'Polygon' else AREA.convex_hull.exterior.xy, 'b--', lw=0.6); ax.plot(0, 0, 'r*', ms=16); ax.set_aspect('equal')
    fig.savefig(os.environ['IMAGEM'], dpi=70, bbox_inches='tight')
