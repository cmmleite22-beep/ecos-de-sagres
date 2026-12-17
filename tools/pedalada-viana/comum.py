# Projeção local (metros) à volta de Viana do Castelo e leitura dos dados descarregados por obter.py.
import math, numpy as np, pyarrow.parquet as pq, shapely
from shapely import wkb
LON0, LAT0 = -8.83, 41.70
KX = math.cos(math.radians(LAT0)) * 111320.0
KY = 111132.0

def ler(tab):
    """Lê uma tabela da Overture e devolve as linhas com a geometria em metros (x = este, y = norte)."""
    out = []
    for r in pq.read_table(tab).to_pylist():
        g = wkb.loads(r['geometry'])
        r['g'] = shapely.transform(g, lambda c: np.column_stack([(c[:, 0] - LON0) * KX, (c[:, 1] - LAT0) * KY]))
        r['nome'] = (r.get('names') or {}).get('primary')
        out.append(r)
    return out
