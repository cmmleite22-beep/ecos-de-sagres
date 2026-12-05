# Mapa livre de Fragoso e Alvarães (BTT)

Gera os dados do «Fragoso e Alvarães: mapa livre»: a rede de todos os caminhos das duas freguesias
(ruas, estradões de terra e trilhos), em que o jogador escolhe a direção em cada cruzamento. Parte-se
de junto à Igreja Matriz de Fragoso e não há meta.

**Fontes (mapas de licença livre; nunca dados nem imagens do Google):**

- Limites das freguesias, caminhos, edifícios, uso do solo e locais: [Overture Maps](https://overturemaps.org),
  que junta o © OpenStreetMap (ODbL) e contornos de edifícios de licença aberta.
- Relevo: Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 e © Airbus Defence and Space GmbH 2014-2018,
  fornecido ao abrigo do programa COPERNICUS pela União Europeia e pela ESA).

A linha de créditos vai dentro de `circuito-fragoso.js` e aparece no cartão do circuito.

## Como gerar

```sh
pip install pyarrow fsspec aiohttp requests numpy scipy shapely rasterio matplotlib
mkdir /tmp/fragoso && cd /tmp/fragoso
export BBOX=-8.78,-8.665,41.58,41.66
python3 <repo>/tools/pedalada-fragoso/obter.py transportation/segment transportation/connector buildings/building base/land base/land_use base/water places/place
# os limites (divisions/division_area) ficam em /tmp/fragoso/div/ e o relevo (mosaico N41 W009 do Copernicus) em /tmp/fragoso/dem.tif
IMAGEM=/tmp/fragoso/rede.png python3 <repo>/tools/pedalada-fragoso/gerar.py /tmp/fragoso <repo>/public/pedalada
```

## O que sai

- `public/pedalada/circuito-fragoso.js`: os nós e os troços da rede (175 km, 1358 troços, 755 cruzamentos),
  cada troço com piso (A asfalto, P paralelo, E estradão de terra, S trilho), zona (s aldeia, a campo,
  f floresta), nome da rua e altitudes; o nó de partida; as igrejas.
- `public/pedalada/reais/fragoso-relevo.bin`: altitudes de 30 em 30 m.
- `public/pedalada/reais/fragoso-edificios.json`: contornos dos edifícios a menos de 90 m de um caminho.

## Como se joga com isto

`circuitos.js` (secção «mapa livre») escreve a linha por onde se vai à frente do ciclista: em cada
cruzamento segue a direito, a não ser que o jogador escolha outra saída (`proximaEscolha`,
`escolherRede`); nos becos dá meia-volta. `rumo.js` desenha as setas, `mundo3d-mapa.js`
(`carregarRede`) dá ao motor o terreno, os edifícios e os outros caminhos à vista, e a TV segue as
escolhas do telemóvel (`aplicarEscolhas`).

Para fazer outro mapa livre: mudar a caixa (`BBOX`), as freguesias e o ponto de partida no cimo de
`gerar.py`, e acrescentar o circuito em `circuitos.js` com `real: '<nome>'` e `livre: true`.

## Retoques à mão (`retoques.py`)

O mapa livre nem sempre diz o piso certo (uma rua «paved» tanto é alcatrão como paralelo) e não sabe
de que cor é cada casa nem o que há à beira da rua. O que foi visto rua a rua fica anotado em
`retoques.py` e o `gerar.py` aplica-o:

- `PISOS`: o piso verdadeiro de uma rua (por nome e um ponto dela);
- `CASAS`: pisos e cor de casas concretas (cal, creme, cimento por pintar, granito à vista, azul-claro);
- `RUAS` e `BERMAS`: o que há de cada lado, metro a metro (muros de granito, de reboco ou de blocos,
  sebes, hortênsias, vinha em ramada, milho, taludes), exportado como linhas em `bermas`;
- `MARCOS`: edifícios com modelo próprio (a capela ao fundo da Rua de Neiva).

As imagens de rua servem só de referência visual para estas notas: não se copiam imagens nem dados.
Feita assim até agora: a Rua de Neiva (Fragoso), de ponta a ponta.
