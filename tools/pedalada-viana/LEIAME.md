# Circuito real de Viana do Castelo

Gera os dados do circuito «Viana do Castelo: do Lima a Santa Luzia» a partir de mapas de licença livre:
o traçado segue as ruas verdadeiras, o relevo é o do terreno e os edifícios ficam no sítio, com a forma
e a altura que têm.

**Fontes (nunca dados nem imagens do Google):**

- Ruas, edifícios, água, uso do solo e árvores: [Overture Maps](https://overturemaps.org) (edição 2026-11-18.0),
  que junta o © OpenStreetMap (ODbL) e os contornos de edifícios da Microsoft (ODbL).
- Relevo: Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018,
  fornecido ao abrigo do programa COPERNICUS pela União Europeia e pela ESA).

A linha de créditos vai dentro de `circuito-viana.js` e aparece no cartão do circuito.

## Como gerar

```sh
pip install pyarrow fsspec aiohttp requests numpy scipy shapely rasterio matplotlib
mkdir /tmp/viana && cd /tmp/viana
python3 <repo>/tools/pedalada-viana/obter.py transportation/segment buildings/building base/water base/land base/land_use base/infrastructure places/place
# o relevo (mosaico N41 W009) vem de copernicus-dem-30m.s3.amazonaws.com e fica em /tmp/viana/dem.tif
python3 <repo>/tools/pedalada-viana/gerar.py /tmp/viana <repo>/public/pedalada
```

`MAPA=/tmp/viana/conf python3 gerar.py …` escreve também imagens de conferência (percurso, cidade e perfil).

## O que sai

- `public/pedalada/circuito-viana.js`: o traçado (pontos de 5 em 5 m), as altitudes, a zona (cidade, aldeia,
  campo, floresta, costa) e o piso de cada 100 m, e a posição dos monumentos.
- `public/pedalada/reais/viana-relevo.bin`: grelha de altitudes de 30 m (Int16, decímetros).
- `public/pedalada/reais/viana-edificios.json`: contornos dos edifícios a menos de 125 m do percurso, por troço
  de 400 m, com os pisos (os do mapa quando existem; senão estimados pelo tamanho e pela vizinhança) e as árvores isoladas.

## Como é feito

- `rota.py` liga os pontos de passagem pelas ruas (caminho mais curto, a evitar passeios e trilhos) e `gerar.py`
  tira os becos de ida e volta, suaviza as esquinas (raio mínimo de cerca de 7 m) e reamostra.
- O relevo é limpo dos edifícios (abertura morfológica) e a altitude da estrada é suavizada.
- No motor, `mundo3d-mapa.js` lê os ficheiros; `mundo3d-cidade.js` (`construirReais`) levanta cada edifício do
  seu contorno, com fachada de granito e cal para o lado da rua; os monumentos (basílica de Santa Luzia,
  Gil Eannes, forte de Santiago da Barra, chafariz, farol de Montedor) são modelos feitos à mão em
  `mundo3d-modelos.js`, e a ponte Eiffel é desenhada em `mundo3d-cidade.js`.

## Paisagem urbana (segunda ronda)

`gerar.py` exporta ainda para `reais/viana-edificios.json`, por troço de 400 m: `margens` (a linha de água verdadeira, em
pedaços até 60 m; o primeiro número diz se é cais de cidade), `zonas` (jardins `j`, relvados `r`, canteiros `f` e praças
`p`, com o contorno), `bancos`, `muros` e `pontoes`. O motor (`mundo3d-mapa.js` → `margem`, `chaoEm`, `extra`) usa-os para
levantar o cais de granito, pintar o chão e pôr árvores, canteiros, bancos e vasos de flores (`mobiliarioReal` em
`mundo3d-cidade.js`).
