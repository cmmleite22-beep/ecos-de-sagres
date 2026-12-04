# Gera os dados reais do circuito de Viana do Castelo para a Pedalada:
#   - traçado da volta (estradas do OpenStreetMap, via Overture Maps) e altitudes (Copernicus DEM GLO-30);
#   - relevo de toda a zona (grelha de 30 m) com o rio e o mar;
#   - edifícios junto ao percurso (contornos reais), árvores isoladas, zonas (cidade, campo, floresta, praia).
# Uso: python3 obter.py ... (descarrega para a pasta de trabalho) e depois python3 gerar.py <pasta de trabalho> <public/pedalada>
import sys, json, math, os, numpy as np, rasterio, shapely, shapely.ops
from shapely.geometry import Point, LineString, Polygon, box
from shapely.strtree import STRtree
from scipy.ndimage import gaussian_filter, gaussian_filter1d, grey_opening, minimum_filter
from comum import ler, LON0, LAT0, KX, KY
import rota as R

PASTA, SAIDA = sys.argv[1], sys.argv[2]
WPS = [(692, -590), (315, -865), (134, -701), (-6, -1040), (-474, -1162), (-526, -1025), (-1088, -777), (-1470, -740), (-1480, 150), (-2330, 2500),
       (-2880, 4850), (-3700, 5420), (-3780, 4780), (-3540, 3830), (-1560, 1700), (-432, 593), (-600, 500), (-426, 250), (-250, -30), (100, -150)]
if os.environ.get('CURTA'):  # variante sem Montedor
    WPS = [(692, -590), (315, -865), (134, -701), (-6, -1040), (-474, -1162), (-526, -1025), (-1088, -777), (-1470, -740), (-1480, 150), (-1560, 1700),
           (-432, 593), (-600, 500), (-426, 250), (-250, -30), (100, -150)]
PASSO = 5.0

# ---------- traçado ----------
bruto, quais, seg, nomes, total = R.tracar(PASTA, WPS)
print('volta bruta', round(total), 'm'); print(' > '.join(f"{n} {round(l)}" for n, l in nomes))
def reamostrar(p, passo, fechado=True):
    if fechado: p = np.vstack([p, p[:1]])
    d = np.hypot(*np.diff(p, axis=0).T); keep = np.r_[True, d > 1e-6]; p = p[keep]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    n = int(round(s[-1] / passo)); t = np.arange(n) * (s[-1] / n)
    return np.column_stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]), s, t
fino, sB, tF = reamostrar(bruto, 1.0)
# tira os becos: sítios onde o caminho vai e volta pela mesma rua
from scipy.spatial import cKDTree as _KD
def semBecos(p):
    while True:
        pares = _KD(p).query_pairs(2.0, output_type='ndarray')
        pares = pares[(np.abs(pares[:, 1] - pares[:, 0]) > 25) & (np.abs(pares[:, 1] - pares[:, 0]) < 450)] if len(pares) else pares
        if not len(pares): return p
        i, j = sorted(pares[np.argmax(np.abs(pares[:, 1] - pares[:, 0]))])
        print('  beco cortado:', j - i, 'm em', p[i].round()); p = np.vstack([p[:i], p[j:]])
nAntes = len(fino); fino = semBecos(fino)
if len(fino) != nAntes: fino, sB2, tF2 = reamostrar(fino, 1.0); semMeta = True
else: semMeta = False
# classe e piso de cada metro da volta
_bf, _sb, _tb = reamostrar(bruto, 1.0)
_q = np.r_[quais, quais[:1]][np.r_[True, np.hypot(*np.diff(np.vstack([bruto, bruto[:1]]), axis=0).T) > 1e-6]]
_segB = _q[np.clip(np.searchsorted(_sb, _tb, side='right'), 0, len(_q) - 1)]
segF = _segB[_KD(_bf).query(fino)[1]]  # o segmento de estrada mais próximo de cada metro da volta
# curvas arredondadas: média gaussiana ao longo da volta (as esquinas das ruas ficam com ~12 m de raio)
suav = np.column_stack([gaussian_filter1d(fino[:, k], 8.0, mode='wrap') for k in (0, 1)])
# onde ainda ficam curvas com menos de 10 m de raio (esquinas a 90°, rotundas), arredonda-se mais, só aí
forte = np.column_stack([gaussian_filter1d(fino[:, k], 15.0, mode='wrap') for k in (0, 1)])
for _ in range(3):
    d1 = np.roll(suav, -3, 0) - np.roll(suav, 3, 0); ru = np.unwrap(np.arctan2(d1[:, 0], d1[:, 1])); curv = np.abs(np.gradient(ru))
    w = gaussian_filter1d((curv > 1 / 10.0).astype(float), 10.0, mode='wrap'); w = np.clip(w * 2.5, 0, 1)[:, None]
    suav = suav * (1 - w) + forte * w
    suav = np.column_stack([gaussian_filter1d(suav[:, k], 3.0, mode='wrap') for k in (0, 1)])
tr, sS, tS = reamostrar(suav, PASSO)
N = len(tr); VOLTA = sS[-1]
print('volta suavizada', round(VOLTA, 1), 'm,', N, 'pontos de', round(VOLTA / N, 3), 'm')
d1 = np.roll(tr, -1, 0) - tr; rumo = np.arctan2(d1[:, 0], d1[:, 1]); dr = np.angle(np.exp(1j * (np.roll(rumo, -1) - rumo)))
raio = PASSO / np.maximum(1e-6, np.abs(dr))
for i in np.where((raio < 11) & (raio <= np.minimum(np.roll(raio, 1), np.roll(raio, -1))))[0]: print('  curva apertada: raio', round(float(raio[i]), 1), 'm em s =', i * 5, tr[i].round())
print('raio mínimo', round(float(np.min(PASSO / np.maximum(1e-6, np.abs(dr)))), 1), 'm; rotação total', round(float(dr.sum() / (2 * math.pi)), 2), 'voltas')
segT = segF[np.clip(np.round(tS / VOLTA * len(fino)).astype(int), 0, len(fino) - 1)]

# ---------- relevo ----------
X0, X1, Y0, Y1, CEL = -5600.0, 2600.0, -3100.0, 7400.0, 30.0
nx, ny = int((X1 - X0) / CEL) + 1, int((Y1 - Y0) / CEL) + 1
gx, gy = np.meshgrid(X0 + np.arange(nx) * CEL, Y0 + np.arange(ny) * CEL)
with rasterio.open(PASTA + '/dem.tif') as ds:
    dem = ds.read(1).astype('float32'); T = ~ds.transform
    col, lin = T * (gx / KX + LON0, gy / KY + LAT0)
    c0, l0 = np.floor(col - 0.5).astype(int), np.floor(lin - 0.5).astype(int); fc, fl = col - 0.5 - c0, lin - 0.5 - l0
    g = lambda l, c: dem[np.clip(l, 0, dem.shape[0] - 1), np.clip(c, 0, dem.shape[1] - 1)]
    alt = (g(l0, c0) * (1 - fc) + g(l0, c0 + 1) * fc) * (1 - fl) + (g(l0 + 1, c0) * (1 - fc) + g(l0 + 1, c0 + 1) * fc) * fl
# o modelo de superfície inclui prédios e copas: uma abertura morfológica tira os altos estreitos e fica o chão
c5 = grey_opening(alt, size=(5, 5)); c9 = grey_opening(alt, size=(11, 11)); w = np.clip((45 - c5) / 25, 0, 1)
chao = gaussian_filter(w * c9 + (1 - w) * c5, 1.0)  # na planície da cidade os quarteirões são grandes: abertura maior
# água: polígonos do mar e do rio
agua = [w['g'] for w in ler(PASTA + '/base_water.parquet') if w['subtype'] in ('ocean', 'river', 'water', 'lake') and w['g'].geom_type in ('Polygon', 'MultiPolygon') and w['g'].area > 20000]
aguaU = shapely.ops.unary_union(agua)
shapely.prepare(aguaU)
molhado = shapely.contains_xy(aguaU, gx.ravel(), gy.ravel()).reshape(gx.shape)
print('relevo', nx, 'x', ny, 'água', round(float(molhado.mean()) * 100), '%; altitude máx', round(float(chao.max())))
chao = np.where(molhado, -6.0, np.maximum(chao, 0.6))
def altEm(x, y):
    u, v = (np.asarray(x) - X0) / CEL, (np.asarray(y) - Y0) / CEL
    i, j = np.clip(np.floor(u).astype(int), 0, nx - 2), np.clip(np.floor(v).astype(int), 0, ny - 2); a, b = u - i, v - j
    return (chao[j, i] * (1 - a) + chao[j, i + 1] * a) * (1 - b) + (chao[j + 1, i] * (1 - a) + chao[j + 1, i + 1] * a) * b
# altitude da estrada: a do chão, alisada (a estrada não acompanha cada cova) e nunca dentro de água
altR = np.maximum(altEm(tr[:, 0], tr[:, 1]), 2.2)
altR = gaussian_filter1d(altR, 24.0, mode='wrap')
sub = np.diff(np.r_[altR, altR[:1]]); print('subida por volta', round(float(sub[sub > 0].sum())), 'm; altitude', round(float(altR.min()), 1), 'a', round(float(altR.max()), 1), 'm; rampa máx', round(float(np.max(gaussian_filter1d(sub / PASSO * 100, 6, mode='wrap'))), 1), '%')

# ---------- distância de cada sítio à volta ----------
from scipy.spatial import cKDTree
arv = cKDTree(tr)
def naVolta(x, y):
    """Devolve (s em metros, afastamento lateral com sinal: positivo à direita, distância)."""
    d, i = arv.query(np.column_stack([np.atleast_1d(x), np.atleast_1d(y)]))
    t = np.roll(tr, -1, 0)[i] - tr[i]; t = t / np.maximum(1e-9, np.hypot(t[:, 0], t[:, 1]))[:, None]
    v = np.column_stack([np.atleast_1d(x), np.atleast_1d(y)]) - tr[i]
    return i * (VOLTA / N) + (v * t).sum(1), v[:, 0] * t[:, 1] - v[:, 1] * t[:, 0], d

# ---------- edifícios ----------
MARCOS = {  # monumentos modelados à mão (o contorno do OpenStreetMap sai da lista de edifícios)
    'basilica': (-426, 172), 'gileannes': (-6, -1050), 'forte': (-646, -1234), 'chafariz': (145, -708), 'pacos': (163, -695), 'misericordia': (155, -672),
    'farol': (-3615, 5677), 'moinho1': (-3787, 5430), 'moinho2': (-3819, 5438),
}
FORA = ['Santuário de Santa Luzia', 'Paços Municipais de Viana do Castelo', 'Igreja da Misericórdia', 'Farol de Montedor', 'Moinho de Cima', 'Moinho do Marinheiro']
eds = [b for b in ler(PASTA + '/buildings_building.parquet') if b['g'].geom_type in ('Polygon', 'MultiPolygon')]
corredor = LineString(np.vstack([tr, tr[:1]])).buffer(3.9)
saida = {}; nEd = 0; nPts = 0; contornos = []
cand = []
for b in eds:
    for p in (b['g'].geoms if b['g'].geom_type == 'MultiPolygon' else [b['g']]):
        c = p.centroid; s, lat, d = naVolta(c.x, c.y)
        if d[0] > 125 + math.sqrt(p.area) / 2 or p.area < 12: continue
        if b['nome'] in FORA: continue
        cand.append((b, p, s[0], lat[0], d[0]))
arvP = STRtree([c[1] for c in cand])
urb = np.zeros(int(VOLTA // 100) + 1)
for b, p, s, lat, d in cand:
    p = shapely.simplify(p, 0.8)
    if not p.is_valid: p = p.buffer(0)
    p = p.difference(corredor)  # a estrada do circuito fica livre
    if p.is_empty: continue
    if p.geom_type == 'MultiPolygon': p = max(p.geoms, key=lambda q: q.area)
    if p.geom_type != 'Polygon' or p.area < 10: continue
    p = shapely.geometry.polygon.orient(Polygon(p.exterior), 1.0)  # sentido contrário ao dos ponteiros (visto de cima, y = norte)
    xy = np.array(p.exterior.coords)[:-1]
    if len(xy) < 3 or len(xy) > 40: xy = np.array(shapely.geometry.polygon.orient(Polygon(p.minimum_rotated_rectangle.exterior), 1.0).exterior.coords)[:-1]
    # pisos: os do OpenStreetMap quando existem; senão, estimados pelo tamanho e pelo sítio (centro histórico mais alto do que as aldeias)
    area = p.area; viz = len(arvP.query(p.buffer(25)))
    h = b.get('height'); nf = b.get('num_floors')
    if nf: pisos = int(nf); est = 0
    elif h: pisos = max(1, int(round(h / 3.1))); est = 0
    else:
        r = (hash(b['id']) % 1000) / 1000.0; est = 1
        if area > 900: pisos = 2 + (r > 0.6)
        elif viz >= 9: pisos = 3 + (r > 0.72) - (r < 0.22)
        elif viz >= 5: pisos = 2 + (r > 0.6)
        elif area < 45: pisos = 1
        else: pisos = 1 + (r > 0.45)
    # paredes encostadas a outro edifício não se desenham
    esc = 0
    for k in range(len(xy)):
        a, c = xy[k], xy[(k + 1) % len(xy)]; m = (a + c) / 2; t = c - a; L = np.hypot(*t)
        if L < 0.3: esc |= 1 << k; continue
        nrm = np.array([t[1], -t[0]]) / L  # para fora (polígono anti-horário)
        fora = Point(m + nrm * 0.7)
        if any(cand[j][1].contains(fora) for j in arvP.query(fora) if cand[j][1] is not p and cand[j][0] is not b): esc |= 1 << k
    k = int(s // 400)
    saida.setdefault(k, []).append([pisos, esc, 1 if (b.get('class') in ('church', 'chapel', 'cathedral')) else 2 if area > 900 else 0] + [int(round(v * 10)) for q in xy for v in (q[0], -q[1])])
    nEd += 1; nPts += len(xy); contornos.append(xy)
    if d < 45: urb[int(min(len(urb) - 1, max(0, s) // 100))] += 1
print('edifícios', nEd, 'vértices', nPts, 'com pisos do mapa', sum(1 for b in eds if b.get('num_floors')))

# ---------- zonas (de 100 em 100 m): c = cidade, s = subúrbio/aldeia, f = floresta, p = praia/costa, a = campo ----------
terra = ler(PASTA + '/base_land.parquet'); uso = ler(PASTA + '/base_land_use.parquet')
flor = shapely.ops.unary_union([t['g'] for t in terra if t['subtype'] in ('forest', 'shrub') and t['g'].geom_type in ('Polygon', 'MultiPolygon')])
areal = shapely.ops.unary_union([t['g'] for t in terra if t['subtype'] == 'sand' and t['g'].geom_type in ('Polygon', 'MultiPolygon')])
zonas = ''; piso = ''
for i in range(len(urb)):
    j = int(min(N - 1, (i * 100 + 50) / (VOLTA / N))); P = Point(tr[j]); u = urb[i] + 0.5 * (urb[i - 1] + urb[(i + 1) % len(urb)])
    z = 'c' if u >= 14 else 's' if u >= 4 else 'f' if (flor.distance(P) < 25 or altR[j] > 75) else 'p' if (areal.distance(P) < 160 or aguaU.distance(P) < 130) else 'a'
    # a cidade de Viana é o princípio e o fim da volta; fora dela, o casario denso é de aldeia (Areosa, Carreço, Montedor)
    if not os.environ.get('CURTA'): z = 'c' if (i * 100 < 2300 or i * 100 > 22400) else 's' if z == 'c' else z
    zonas += z
    sg = seg[segT[j]]; sup = [x.get('value') for x in (sg['road_surface'] or [])]
    piso += 'p' if ('paving_stones' in sup or sg['class'] in ('pedestrian', 'living_street', 'footway')) else 't' if (sg['class'] in ('track', 'path') or 'unpaved' in sup or 'gravel' in sup) else 'a'
print('zonas', zonas); print('piso ', piso)

# árvores isoladas do mapa (alamedas, jardins) perto do percurso
arvores = {}
for t in terra:
    if t['subtype'] == 'tree' and t['g'].geom_type == 'Point':
        s, lat, d = naVolta(t['g'].x, t['g'].y)
        if d[0] < 120 and abs(lat[0]) > 5.5: arvores.setdefault(int(max(0, s[0]) // 400), []).extend([int(round(t['g'].x)), int(round(-t['g'].y))])
# monumentos: posição e a ponte Eiffel (o troço da estrada com esse nome que fica sobre o rio)
marcos = {k: [v[0], -v[1], round(float(naVolta(*v)[0][0]) % VOLTA, 1)] for k, v in MARCOS.items()}
# o chafariz fica no meio da praça, por onde passa a linha do mapa: desvia-se para a berma
_s, _l, _d = naVolta(*MARCOS['chafariz']); _i = int(_s[0] / (VOLTA / N)) % N; _t = tr[(_i + 1) % N] - tr[_i]; _t /= np.hypot(*_t); _n = np.array([_t[1], -_t[0]])
if abs(_l[0]) < 12: _p = np.array(MARCOS['chafariz']) + _n * ((-12 if _l[0] < 0 else 12) - _l[0]); marcos['chafariz'] = [round(float(_p[0]), 1), round(float(-_p[1]), 1), marcos['chafariz'][2]]
pe = [s for s in ler(PASTA + '/transportation_segment.parquet') if s['nome'] == 'Ponte Eiffel'][0]['g']
rio = pe.intersection(aguaU); rio = max(rio.geoms, key=lambda q: q.length) if rio.geom_type != 'LineString' else rio
a, c = np.array(rio.coords[0]), np.array(rio.coords[-1]); print('ponte Eiffel sobre a água', round(rio.length), 'm', a.round(), c.round())
if a[1] < c[1]: a, c = c, a  # começa na margem norte (a da cidade)
marcos['ponte'] = [round(float(a[0]), 1), round(float(-a[1]), 1), round(float(c[0]), 1), round(float(-c[1]), 1), round(float(naVolta(a[0], a[1])[0][0]) % VOLTA, 1)]
for k, v in MARCOS.items(): s, lat, d = naVolta(*v); print(' ', k, 's =', round(float(s[0])), 'lat =', round(float(lat[0])), 'alt', round(float(altEm(*v)), 1))

# ---------- paisagem urbana: margens, jardins, praças, muros, bancos, filas de árvores e pontões ----------
# Tudo vem do mapa e fica por troço de 400 m (o do ponto do percurso mais próximo), em decímetros, com z = −norte.
def trocoDe(x, y): return int(max(0, naVolta(x, y)[0][0]) % VOLTA // 400)
def pts(c): return [int(round(v * 10)) for q in c for v in (q[0], -q[1])]
naCidade = lambda sv: sv < 2300 or sv > 22400
faixa = LineString(np.vstack([tr, tr[:1]]))
extra = {}
def junta(tipo, k, v): extra.setdefault(tipo, {}).setdefault(str(k), []).append(v)
def pedacos(linha, comp):
    n = max(1, int(math.ceil(linha.length / comp)))
    return [shapely.ops.substring(linha, i * linha.length / n, (i + 1) * linha.length / n) for i in range(n)]
# margens: a linha de água (rio e mar) a menos de 150 m do percurso; cada pedaço fica com a água à esquerda (em x, norte)
orla = aguaU.boundary.intersection(faixa.buffer(150))
nCais = 0
for l in (orla.geoms if hasattr(orla, 'geoms') else [orla]):
    if l.geom_type != 'LineString' or l.length < 8: continue
    for pc in pedacos(shapely.simplify(l, 1.0), 60):
        c = np.array(pc.coords)
        if len(c) < 2: continue
        m = pc.interpolate(0.5, normalized=True); i = max(0, min(len(c) - 2, len(c) // 2 - 1)); t = c[i + 1] - c[i]; t = t / max(1e-9, np.hypot(*t))
        if not aguaU.contains(Point(m.x - t[1] * 1.5, m.y + t[0] * 1.5)): c = c[::-1]
        sv, lat, d = naVolta(m.x, m.y)
        # 1 = cais de cidade (muro de granito); 0 = margem natural (praia, rocha)
        junta('margens', trocoDe(m.x, m.y), [1 if naCidade(float(sv[0]) % VOLTA) else 0] + pts(c)); nCais += 1
# jardins e relvados (j = jardim ou parque, r = relvado, f = canteiro), praças e zonas pedonais (p)
corredorLargo = faixa.buffer(140)
nJ = 0
def poligonos(g): return list(g.geoms) if g.geom_type == 'MultiPolygon' else [g] if g.geom_type == 'Polygon' else []
for t in uso + terra:
    cl = t.get('class'); tp = 'j' if cl in ('park', 'garden', 'village_green', 'playground', 'cemetery') else 'r' if cl in ('grass', 'grassland', 'meadow') else 'f' if cl == 'flowerbed' else 'p' if cl in ('pedestrian', 'plaza') else None
    if not tp or t['g'].geom_type not in ('Polygon', 'MultiPolygon'): continue
    g = t['g'] if t['g'].is_valid else t['g'].buffer(0)
    g = g.intersection(corredorLargo).difference(corredor)
    for pol in poligonos(g):
        pol = shapely.simplify(Polygon(pol.exterior), 1.2)
        if pol.is_empty or pol.area < (6 if tp == 'f' else 40) or len(pol.exterior.coords) > 80: 
            if pol.is_empty or pol.area < 40: continue
            pol = shapely.simplify(pol, 4)
        r = pol.representative_point()
        junta('zonas', trocoDe(r.x, r.y), [tp] + pts(list(pol.exterior.coords)[:-1])); nJ += 1
# mobiliário e linhas do mapa: bancos, muros, filas de árvores e pontões
infra = ler(PASTA + '/base_infrastructure.parquet')
nB = 0
for t in infra:
    g = t['g']; cl = t.get('class')
    if cl == 'bench' and g.geom_type == 'Point':
        sv, lat, d = naVolta(g.x, g.y)
        if d[0] < 90 and abs(lat[0]) > 4.6: extra.setdefault('bancos', {}).setdefault(str(trocoDe(g.x, g.y)), []).extend(pts([(g.x, g.y)])); nB += 1
    elif cl in ('wall', 'city_wall', 'pier') and g.geom_type == 'LineString':
        g = g.intersection(faixa.buffer(110)).difference(corredor)
        for l in (g.geoms if hasattr(g, 'geoms') else [g]):
            if l.geom_type != 'LineString' or l.length < 4: continue
            for pc in pedacos(shapely.simplify(l, 0.6), 80):
                m = pc.interpolate(0.5, normalized=True); junta('pontoes' if cl == 'pier' else 'muros', trocoDe(m.x, m.y), pts(pc.coords))
for t in terra:
    if t.get('class') == 'tree_row' and t['g'].geom_type == 'LineString':
        g = t['g'].intersection(faixa.buffer(120))
        for l in (g.geoms if hasattr(g, 'geoms') else [g]):
            if l.geom_type != 'LineString' or l.length < 6: continue
            for d0 in np.arange(0, l.length, 8.5):
                q0 = l.interpolate(d0); sv, lat, d = naVolta(q0.x, q0.y)
                if abs(lat[0]) > 5.5 or d[0] > 8: arvores.setdefault(trocoDe(q0.x, q0.y), []).extend([int(round(q0.x)), int(round(-q0.y))])
print('margens', nCais, 'jardins e praças', nJ, 'bancos', nB, 'muros', sum(len(v) for v in extra.get('muros', {}).values()), 'pontões', sum(len(v) for v in extra.get('pontoes', {}).values()))

# ---------- ficheiros ----------
os.makedirs(SAIDA + '/reais', exist_ok=True)
q = lambda v: [int(x) for x in np.round(np.asarray(v) * 10)]
dx = np.diff(np.round(tr[:, 0] * 10)).astype(int).tolist(); dz = np.diff(np.round(-tr[:, 1] * 10)).astype(int).tolist()
passoAlt = 2  # altitudes de 10 em 10 m
dados = {
    'volta': round(float(VOLTA), 1), 'passo': round(float(VOLTA / N), 4), 'x0': q([tr[0, 0]])[0], 'z0': q([-tr[0, 1]])[0], 'dx': dx, 'dz': dz,
    'alt': q(altR[::passoAlt]), 'zonas': zonas, 'piso': piso, 'marcos': marcos,
    'relevo': {'nx': nx, 'nz': ny, 'x0': X0, 'z0': -Y1, 'cel': CEL, 'ficheiro': 'reais/viana-relevo.bin'}, 'edificios': 'reais/viana-edificios.json',
    'creditos': '© OpenStreetMap contributors (ODbL), Overture Maps Foundation, Microsoft · Copernicus DEM GLO-30 © DLR/Airbus, ESA',
}
open(SAIDA + '/circuito-viana.js', 'w').write('// Dados reais do circuito de Viana do Castelo (gerados por tools/pedalada-viana/gerar.py; não editar à mão).\n'
    '// Estradas e edifícios: © OpenStreetMap contributors (ODbL), via Overture Maps. Relevo: Copernicus DEM GLO-30.\n'
    '(function (P) { P.Reais = P.Reais || {}; P.Reais.viana = ' + json.dumps(dados, separators=(',', ':'), ensure_ascii=False) + '; })(typeof window !== \'undefined\' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));\n')
# relevo: Int16 em decímetros, linhas de norte para sul (z a crescer)
np.round(chao[::-1] * 10).astype('<i2').tofile(SAIDA + '/reais/viana-relevo.bin')
json.dump({'troco': 400, 'lista': saida, 'arvores': arvores, **extra}, open(SAIDA + '/reais/viana-edificios.json', 'w'), separators=(',', ':'))
for f in ('circuito-viana.js', 'reais/viana-relevo.bin', 'reais/viana-edificios.json'): print(f, round(os.path.getsize(SAIDA + '/' + f) / 1024), 'KB')

# ---------- imagem de conferência ----------
if os.environ.get('MAPA'):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    for nome, lim in (('geral', (X0, X1, Y0, Y1)), ('cidade', (-1700, 1000, -1400, 800))):
        fig, ax = plt.subplots(figsize=(15, 15 * (lim[3] - lim[2]) / (lim[1] - lim[0])))
        ax.imshow(chao, extent=(X0, X1, Y0, Y1), origin='lower', cmap='terrain', vmin=-40, vmax=320)
        for c in contornos: ax.fill(c[:, 0], c[:, 1], color='#333', lw=0)
        ax.plot(tr[:, 0], tr[:, 1], color='r', lw=1.6)
        for i in range(0, N, int(1000 / PASSO)): ax.text(tr[i, 0], tr[i, 1], str(i * PASSO / 1000), color='b', fontsize=9, weight='bold')
        for k, v in MARCOS.items(): ax.plot(v[0], v[1], 'm*'); ax.text(v[0], v[1], k, color='m', fontsize=7)
        ax.set_xlim(lim[0], lim[1]); ax.set_ylim(lim[2], lim[3]); fig.savefig(os.environ['MAPA'] + '-' + nome + '.png', dpi=70, bbox_inches='tight'); plt.close(fig)
    fig, ax = plt.subplots(figsize=(15, 3)); ax.fill_between(np.arange(N) * PASSO / 1000, altR, color='#8a6'); ax.grid(); fig.savefig(os.environ['MAPA'] + '-perfil.png', dpi=70, bbox_inches='tight')
