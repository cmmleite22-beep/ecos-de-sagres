# Retoques feitos à mão no mapa livre de Fragoso e Alvarães, a partir do que se vê na rua (imagens de rua usadas só como
# referência visual: aqui não entram dados nem imagens de terceiros, apenas o que foi observado e anotado).
# Coordenadas em graus (latitude, longitude).

# piso verdadeiro de ruas que o mapa livre não indica ou indica mal: (nome, latitude e longitude de um ponto da rua, piso)
# A alcatrão, P paralelo de granito, E terra batida, S trilho
PISOS = [
    ('Rua de Neiva', 41.6200, -8.7120, 'P'),
    ('Rua Couto de São Vicente', 41.60321, -8.68675, 'P'),
    ('Rua de Guilhufe', 41.61554, -8.68864, 'P'),
    ('Rua de Água Levada', 41.61013, -8.69081, 'P'),
    ('Rua do Ruão', 41.61319, -8.69365, 'P'),
]

# casas vistas uma a uma: (latitude, longitude do centro, pisos, cor)
# cores: 1 cal branca, 2 creme, 3 cimento por pintar, 4 granito à vista, 5 azul-claro
CASAS = [
    # Rua de Neiva, da Rua de Tregosa (nascente) para a capela (poente)
    (41.62105, -8.70816, 2, 1), (41.62105, -8.70837, 1, 1),
    (41.62142, -8.70863, 2, 3), (41.62145, -8.70878, 1, 3), (41.62152, -8.70882, 2, 3),
    (41.62104, -8.70904, 2, 1), (41.62166, -8.70908, 2, 1),
    (41.62149, -8.70912, 2, 4), (41.62148, -8.70927, 1, 4), (41.62155, -8.70923, 1, 4), (41.62154, -8.70933, 1, 4),
    (41.62162, -8.70956, 2, 4), (41.62163, -8.70965, 1, 4), (41.62167, -8.7097, 1, 4),
    (41.62133, -8.70995, 2, 1),
    (41.62102, -8.71161, 1, 1), (41.621, -8.71175, 2, 2), (41.6209, -8.71188, 2, 2),
    (41.62077, -8.71204, 2, 1), (41.6207, -8.7121, 1, 1), (41.6207, -8.71221, 2, 1), (41.62061, -8.71227, 2, 1), (41.62048, -8.71248, 2, 1),
    (41.62058, -8.71187, 2, 1),
    (41.62009, -8.7132, 1, 5), (41.62005, -8.71334, 1, 5), (41.61999, -8.71336, 1, 1), (41.61995, -8.71349, 1, 5),
    (41.61965, -8.71336, 2, 2),
    (41.61962, -8.71379, 1, 1), (41.61947, -8.71386, 2, 1),
    (41.61872, -8.71507, 1, 1), (41.61882, -8.71519, 2, 1),
]

# o que há à beira de uma rua, metro a metro: rua -> [(do metro, ao metro, lado, tipo)]
# os metros contam-se a partir da ponta indicada em RUAS; lado E/D é a esquerda/direita de quem vai nesse sentido
# tipos: g muro baixo de granito, G muro alto de suporte em granito, b muro rebocado branco, c muro de blocos de cimento,
#        h sebe, o muro de granito com hortênsias, v vinha em ramada, m campo de milho, t talude de terra com mato
RUAS = {'neiva': ('Rua de Neiva', 41.6200, -8.7120, 41.6214, -8.70791)}  # (nome, ponto da rua, ponta onde se começa a contar)
BERMAS = {
    'neiva': [
        (6, 60, 'D', 'g'), (4, 22, 'E', 'g'), (40, 135, 'E', 't'),
        (95, 125, 'D', 'c'), (132, 196, 'D', 'G'), (140, 200, 'E', 'g'), (200, 214, 'E', 'b'),
        (206, 262, 'E', 'o'), (262, 330, 'E', 'v'), (214, 250, 'D', 'g'), (250, 334, 'D', 'm'),
        (336, 376, 'E', 'b'), (344, 448, 'D', 'b'), (400, 470, 'E', 'G'), (448, 500, 'D', 'h'),
        (474, 540, 'E', 'G'), (500, 545, 'D', 'g'), (548, 590, 'E', 'g'), (566, 650, 'D', 'b'),
        (600, 690, 'E', 'h'), (656, 728, 'D', 'c'), (692, 745, 'E', 'o'), (745, 835, 'E', 't'), (752, 835, 'D', 'm'),
    ],
}

# capelas e outros marcos com modelo próprio: nome do marco -> (latitude, longitude) do edifício no mapa
MARCOS = {'capelaNeiva': (41.61787, -8.71634)}
