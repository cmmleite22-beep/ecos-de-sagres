#!/usr/bin/env python3
"""Descarrega da Poly Haven (polyhaven.com, licenca CC0) os originais que o montar.py usa.
Uso: python3 descarregar.py <pasta de destino>
Os ficheiros ficam com o nome <asset>__<mapa>.jpg; o ceu fica como sky48.jpg."""
import json, os, sys, urllib.request, urllib.parse

DEST = sys.argv[1]
os.makedirs(DEST, exist_ok=True)
API = 'https://api.polyhaven.com/files/'

TEXTURAS = {  # asset: mapas (resolucao 1k, JPG)
    'asphalt_02': ['Diffuse', 'nor_gl'], 'forrest_ground_01': ['Diffuse', 'nor_gl'], 'forest_leaves_02': ['Diffuse', 'nor_gl'],
    'mossy_rock': ['Diffuse', 'nor_gl'], 'mossy_stone_wall': ['Diffuse', 'nor_gl'], 'bark_brown_02': ['Diffuse', 'nor_gl'],
    'pine_bark': ['Diffuse', 'nor_gl'], 'rocky_terrain_02': ['Diffuse'],
    'clay_roof_tiles_02': ['Diffuse', 'nor_gl'], 'cobblestone_floor_08': ['Diffuse', 'nor_gl'], 'cobblestone_pavement': ['Diffuse', 'nor_gl'], 'painted_plaster_wall': ['Diffuse'],
    'fern_02': ['Diffuse', 'Alpha'], 'grass_medium_02': ['Diffuse', 'Alpha'], 'shrub_03': ['Diffuse', 'Alpha'],
}
MODELOS = {  # asset: mapas das folhas que vem com o modelo (so se usam as texturas, nao a malha)
    'fir_tree_01': ['twig_diff', 'twig_alpha'], 'pine_tree_01': ['twig_diff', 'twig_alpha'], 'island_tree_02': ['leaves_diff', 'leaves_alpha'],
}
CEU = 'kloofendal_48d_partly_cloudy_puresky'

def ler(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'pedalada-montagem'})
    with urllib.request.urlopen(req, timeout=120) as r: return r.read()

def guardar(url, nome):
    destino = os.path.join(DEST, nome)
    if not os.path.exists(destino):
        with open(destino, 'wb') as f: f.write(ler(url))
    print(nome, os.path.getsize(destino))

def procurar(no, sufixo):
    """Procura em toda a lista de ficheiros do asset um JPG ou PNG de 1k cujo nome acabe em <sufixo>_1k."""
    if isinstance(no, dict):
        for k, v in no.items():
            if isinstance(v, dict) and 'url' in v and k.rsplit('.', 1)[0].endswith(sufixo + '_1k'): return v['url']
            r = procurar(v, sufixo)
            if r: return r
    return None

for asset, mapas in TEXTURAS.items():
    d = json.loads(ler(API + asset))
    for m in mapas:
        r = d[m].get('1k') or d[m]['2k']
        guardar(r['jpg']['url'], f'{asset}__{m}.jpg')
for asset, mapas in MODELOS.items():
    d = json.loads(ler(API + asset))
    for m in mapas:
        url = procurar(d, m)
        if not url: print('em falta:', asset, m); continue
        ext = urllib.parse.urlparse(url).path.rsplit('.', 1)[1]
        guardar(url, f'{asset}__{m}.{ext}')
guardar(json.loads(ler(API + CEU))['tonemapped']['url'], 'sky48.jpg')
