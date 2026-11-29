# Vídeos da Pedalada

Gravam a app num ecrã simulado (Playwright), imagem a imagem, com o relógio da página em pausa
(`page.clock`), porque o 3D sem placa gráfica é lento de mais para gravar em tempo real.

    node android-pedalada/loja/video/cartoes.mjs   # cartões de abertura e fecho (c-*.png)
    node android-pedalada/loja/video/decl.mjs      # declaração do serviço em primeiro plano (f-decl/)
    node android-pedalada/loja/video/promo.mjs     # promoção da loja (f-promo-1 … 4/)

Correm na pasta atual e deixam lá as imagens; junta-se tudo com o ffmpeg a 24 imagens por segundo.
O vídeo da declaração está publicado em `public/pedalada-video/declaracao.mp4`.
