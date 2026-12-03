# Texturas dos gráficos novos da Pedalada

As texturas de `public/pedalada/real/` são montadas a partir de material da [Poly Haven](https://polyhaven.com), publicado com licença CC0 (domínio público, sem obrigação de atribuição).

```
python3 descarregar.py /tmp/originais
python3 montar.py /tmp/originais ../../public/pedalada/real
python3 cidade.py /tmp/originais ../../public/pedalada/real
```

Originais usados: asphalt_02, forrest_ground_01, forest_leaves_02, mossy_rock, mossy_stone_wall, bark_brown_02, pine_bark, rocky_terrain_02, fern_02, grass_medium_02, shrub_03, clay_roof_tiles_02, cobblestone_floor_08, cobblestone_pavement, painted_plaster_wall (texturas); folhas de fir_tree_01, pine_tree_01 e island_tree_02 (só as texturas, as árvores são geradas em `mundo3d-real.js`); céu kloofendal_48d_partly_cloudy_puresky.

As texturas das cidades são feitas pelo `cidade.py`: `paredes.jpg` (reboco fotografado, cantaria, silharia, madeira e quatro azulejos, que se repetem na parede), `fachadas.webp` (janelas, portas e montras desenhadas, que ficam metidas dentro dos vãos), `sujidade.jpg` (escorridos de cada fachada) e `grade.jpg` (ferro das varandas). A calçada portuguesa é feita pelo `montar.py` a partir de uma fotografia de pedra miúda.

A ondulação da água das levadas (`agua_n1.jpg`, `agua_n2.jpg`) vem dos exemplos do [three.js](https://github.com/mrdoob/three.js/tree/r170/examples/textures/water) (`Water_1_M_Normal.jpg` e `Water_2_M_Normal.jpg`, licença MIT), as mesmas que o exemplo `Water2` usa para a água corrente.
