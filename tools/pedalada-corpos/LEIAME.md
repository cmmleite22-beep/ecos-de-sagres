# Corpos dos ciclistas da Pedalada

Os corpos (homem, mulher, menino, menina) nascem da malha base do MakeHuman, com os seus alvos de
género, idade, músculo e peso, o esqueleto e os pesos. Tudo isso é CC0 (ver `LICENSE.ASSETS.md` em
https://github.com/makehumancommunity/makehuman). A textura do olho também vem de lá.

    git clone --depth 1 https://github.com/makehumancommunity/makehuman /tmp/mh
    pip install numpy scipy pillow
    python3 gerar.py /tmp/mh/makehuman/data ../../public/pedalada/corpos    # malhas, ossos e pesos
    python3 pintar.py ../../public/pedalada/corpos                           # máscaras do equipamento, pele, relevo

`gerar.py` fecha os dedos (mão a agarrar a manete), transforma os pés em sapatos e junta os 163 ossos do
MakeHuman nos 17 que a app anima. `pintar.py` decide as regiões do equipamento no corpo em 3D e desenha-as
no espaço uv. A app lê tudo em `public/pedalada/mundo3d-corpo-real.js`.

Em avaliação: a app só usa estes corpos com `?corpos=novos`; a página `public/pedalada/previa-ciclistas.html`
mostra os seis ciclistas (jogador e bot) de frente, de lado e de costas.
