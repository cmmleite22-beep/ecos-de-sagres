# Pedalada — circuitos para bicicleta estática

App Android (e página web) que liga à bicicleta estática por Bluetooth e simula circuitos em 3D,
com a **resistência da bicicleta comandada pela app** nas subidas e descidas. A TV pode mostrar o
circuito por Chromecast.

## Como funciona
- **Bicicleta:** protocolo Bluetooth padrão FTMS (o mesmo do Zwift e do Kinomap). A app pede o
  controlo e envia a inclinação da estrada («simulação», código 0x11). Se a bicicleta não aceitar,
  envia o nível de resistência (0x04). Se não aceitar nenhum, a app diz no ecrã em que nível pôr.
- **Dificuldade:** 100 % = inclinação real; com menos, as subidas custam menos. As descidas
  enviam metade, para a bicicleta nunca ficar solta de todo.
- **Física:** massa do ciclista + bicicleta, inércia das rodas, gravidade, rolamento, ar (a
  densidade cai com a altitude), travões nas curvas e acima de 70 km/h, mudanças automáticas,
  ciclista de pé nas rampas fortes e encolhido nas descidas.
- **Circuitos:** 10 anéis fechados (10 a 60 km, alguns com 2 ou 3 voltas) + circuito surpresa do
  dia + treino livre. Depois da meta pode-se continuar a dar voltas.
- **Chromecast:** app Cast `23A2856F` (publicada), receiver em
  `https://cmmleite22-beep.github.io/ecos-de-sagres/pedalada/tv/?cast=1`. A TV desenha o mundo 3D
  em modo leve; o telemóvel envia o estado 4 vezes por segundo e deixa de desenhar o 3D.

## Ficheiros
- `public/pedalada/` — interface (também é o conteúdo da app Android): `ftms.js` (protocolo),
  `ligacao.js` (Bluetooth nativo / Web Bluetooth / bicicleta simulada), `circuitos.js` (perfis,
  traçado e física), `mundo3d.js` (Three.js), `app.js`, `tv/` (receiver Cast).
- `android-pedalada/` — app nativa: WebView com os ficheiros acima + `BikeBridge.java`
  (Bluetooth GATT e Chromecast).
- `tests/pedalada-e2e.mjs` — testes do protocolo, da física e de voltas completas com a
  bicicleta simulada.

## Instalar
O workflow `android-pedalada.yml` compila o APK e publica-o na release `pedalada-<ramo>`
(ou `pedalada` a partir do main). Sem o segredo `PEDALADA_KEYSTORE_B64` a chave é temporária,
por isso para atualizar é preciso desinstalar a versão anterior.

## Versão com o motor 3D novo

- `mundo3d.js` desenha o mundo; `mundo3d-temas.js` tem um cenário por circuito (céu, luz, vegetação,
  aldeias, mar, lagoas, mar de nuvens), `mundo3d-modelos.js` os modelos (árvores, casas, ciclista) e
  `mundo3d-efeitos.js` o céu, a água, as texturas e os efeitos de velocidade.
- Três níveis de qualidade: alta e média no telemóvel (desce sozinha se o aparelho não aguentar ~30
  imagens por segundo; `?qualidade=alta|media` fixa-a) e leve no Chromecast (`?leve=1`).
- O relevo é exagerado 1,8× na imagem e a berma da estrada tem a cor da inclinação, como o gráfico.
- Botão de câmara (atrás, perto, guiador, de lado, aérea, de frente); a TV segue a escolha.
- Calorias: trabalho mecânico ÷ 4184 ÷ 0,24 (rendimento humano de 24 %). Cada volta fica registada
  com distância, tempo, velocidade, potência, cadência, pulsação média e calorias (treino livre: de 5 em 5 km).
- `som.js` + `sons/` (créditos em `sons/CREDITOS.md`).
- A app Android fica em ecrã inteiro e escolhe a TV numa lista da própria página.
- `postais.js` desenha em SVG a ilustração de cada circuito (sem imagens externas).
- Circuitos reais (`real: 'viana'`): o traçado, o relevo e os edifícios vêm de mapas de licença livre (OpenStreetMap/Overture
  e Copernicus DEM, nunca Google); os dados geram-se com `tools/pedalada-viana` e os créditos aparecem no cartão do circuito.
  O som de fundo muda com a zona do percurso e o sino ouve-se ao chegar à basílica.
- Perfil de potência: cada pedalada guarda a melhor média de watts em 5 s, 30 s, 1, 5, 10, 20 e 60 min
  (amostras de 1 em 1 segundo). O limiar (FTP) é o maior entre a melhor hora e 95 % dos melhores 20 min
  (ou 90 % de 10 min, ou 82 % de 5 min) e as zonas são percentagens do FTP.
- As pedaladas podem ser apagadas uma a uma (na janela das voltas) ou todas, sempre com um segundo toque.
- Perfis de ciclista, sem password: cada um tem o seu histórico, peso, dificuldade e perfil de potência
  (chaves `pedalada.p.<id>.*`; o primeiro perfil usa as chaves antigas).
- Ciclista configurável por perfil (`ciclista`: tipo homem/mulher/menino/menina, cores da camisola, pele e cabelo);
  `mundo.definirCiclista()` recria o modelo, e a TV recebe-o na mensagem `circuito`.
- A procura Bluetooth só lista dispositivos FTMS ou com nome de bicicleta/rolo; «Mostrar tudo» tira o filtro.

## Corrida na passadeira

- No início escolhe-se a atividade: **Bicicleta** ou **Corrida** (`pedalada.atividade`). Na corrida a app liga-se a uma
  passadeira Bluetooth FTMS: lê a velocidade em *Treadmill Data* (0x2ACD) e, se a passadeira aceitar, muda-lhe a
  inclinação (comando 0x03, dentro da gama 0x2AD5, nunca abaixo de 0 %, no máximo de 4 em 4 s).
- **Segurança:** a app nunca manda arrancar, parar nem mudar a velocidade do tapete. A velocidade é sempre a que a
  pessoa escolhe na passadeira.
- Passadeira sem FTMS ou que não envia a velocidade: aparecem os botões + e − para escolher a velocidade no ecrã.
- Distância da corrida: 2, 5, 10, 21 km ou sem fim, sobre qualquer circuito. Parciais de 1 em 1 km, ritmo em min/km,
  calorias pelas fórmulas do ACSM (andar/correr, com inclinação). As corridas não entram no perfil de potência.
- No mundo 3D (`mundo.definirModo('corrida')`) o jogador é um corredor com as cores do perfil; há outros corredores e
  ciclistas na estrada e pessoas a caminhar no passeio, nos dois sentidos. A TV recebe `corrida` na mensagem `circuito`.
- Câmaras: há uma vista nova «Atrás, de longe», e a imagem sobe metade da altura do painel (`painel` em
  `mundo.atualizar`) para o ciclista não ficar tapado. Balizas com refletor de 8 em 8 m dão a noção de velocidade.

## Caminhada, guiador e afinações (29/11/2026)

- Terceira atividade **Caminhada**: usa a mesma passadeira que a corrida, com metas de 1, 2, 3, 5 km ou sem fim; no
  mundo 3D (`definirModo('caminhada')`) a figura vai pelo passeio.
- Vista «Guiador»: o corpo esconde-se e aparece um guiador próprio (`criarGuiador` em `mundo3d-modelos.js`).
- De pé, as mãos e os pés acompanham o balanço da bicicleta (`comBici`). O quadro foi redesenhado para não tocar na roda.
- Definições do perfil (aspeto, peso, nome, apagar) num submenu (`#janela-definicoes`).
- Os botões do lado escondem-se ao fim de 5 s e voltam ao tocar; em pausa ficam à vista.
- Cartões dos circuitos: o perfil de inclinação tem contorno (`contorno: true` em `Cena.desenharPerfil`).
- Parado (velocidade abaixo de 0,3 m/s) o ciclista põe o pé esquerdo no chão e a bicicleta inclina-se um pouco (`parado` em `animar`).
- Vista «Guiador» com o ecrã deitado: campo de visão mais fechado e ombros mais baixos, para as mangas não aparecerem enormes junto aos olhos.

## Play Store

- A compilação (`android-pedalada.yml`) gera `pedalada.apk` e `pedalada.aab` (o AAB é o que a Play Console pede). Assina com o segredo `PEDALADA_KEYSTORE_B64`/`PEDALADA_KEYSTORE_PASS`; se não existir, usa a chave fixa do Risca e Arrisca (`RISCA_KEYSTORE_B64`, nome `risca`). Só sem nenhuma das duas é que usa uma chave temporária.
- O número da versão é o número da compilação (`versionCode` = número da execução, `versionName` = `1.0.<número>`).
- Política de privacidade: `public/pedalada/privacidade.html` (publicada em `https://cmmleite22-beep.github.io/ecos-de-sagres/pedalada/privacidade.html`).
- Ficha da loja em `android-pedalada/loja/`: textos em `fichas.json` (pt-PT, pt-BR, en-US, fr-FR, es-ES e de-DE), ícone 512 e, numa pasta por língua, gráfico de destaque 1024×500 e capturas 1080×1920, geradas por `node android-pedalada/loja/capturas-loja.mjs`.

## Versão completa (compra na app)

- Só na app Android. Os primeiros treinos são grátis (`TREINOS_GRATIS` em `public/pedalada/config.js`, 3); conta cada treino que fica guardado no histórico (`pedalada.treinos`, todos os perfis juntos). Depois, `comecar()` abre `#janela-loja` em vez de começar.
- A compra é única, produto `completa` na Google Play (o preço define-se na Play Console). `Loja.java` (vista pela página como `window.LojaNative`: `estado()` e `comprar()`) fala com a Google Play Billing e responde com `Pedalada.nativo({t:'loja', ok, completa, pendente, preco, msg})`. A página guarda `pedalada.completa` para funcionar sem internet; cada resposta completa da Google Play atualiza esse valor (um reembolso volta a bloquear).
- No site (sem `LojaNative`) não há limite.
- Termos de utilização: `public/pedalada/termos.html`.

## Línguas

- A app está escrita em português de Portugal. `public/pedalada/i18n.js` traduz o que aparece no ecrã para português do Brasil, inglês, francês, espanhol e alemão: observa a página e troca cada texto pela tradução da tabela `T` (os números ficam de fora: `# km`). O que não estiver na tabela aparece em português.
- A língua inicial é a do telemóvel (outras línguas caem no inglês); muda-se no fundo do ecrã inicial e fica guardada (`pedalada.lingua`). A TV usa a língua do telemóvel, que vai nas mensagens Cast (`lingua`).
- Para ver textos por traduzir: `COLETAR=/tmp/textos.json node tests/pedalada-e2e.mjs` junta todos os textos que apareceram no ecrã durante os testes.
- Textos novos: escrever em português no código e acrescentar uma linha à tabela `T`.

## Treino com o ecrã bloqueado

O ciclo do treino corre no desenho do ecrã; com a app escondida, um relógio (`setInterval` em `app.js`) continua as contas e o envio para a TV. Na app Android, `TreinoService` (serviço em primeiro plano do tipo `connectedDevice`, com notificação e wake lock) mantém a app acordada durante o treino; liga-se em `BikeNative.treino(true)` ao começar e desliga-se ao terminar. Na Play Console isto obriga a declarar o serviço em primeiro plano.

## Mapa livre de Fragoso e Alvarães (04/12/2026)
- Circuito de BTT sem meta: toda a rede de ruas, estradões e trilhos das freguesias de Fragoso
  (Barcelos) e Alvarães (Viana do Castelo), 175 km, tirada de mapas livres (OpenStreetMap/Overture e
  relevo Copernicus). Parte-se de junto à Igreja Matriz de Fragoso.
- Antes de cada cruzamento aparecem setas com o nome de cada rua (ou o tipo de piso); toca-se na
  que se quer (teclas ← → no computador). Sem escolher, segue-se a direito; nos becos dá-se meia-volta.
- A TV mostra as mesmas setas e segue as escolhas do telemóvel.
- Dados e instruções: `tools/pedalada-fragoso/LEIAME.md`.
- 05/12/2026: Igreja Matriz de Fragoso com modelo próprio (`igrejaFragoso`); mini-mapa sem fundo
  (`Rumo.mapa` em rumo.js, um toque troca perto/inteiro); no mapa livre os botões do lado só aparecem
  com dois toques e as direções ficam à direita com o ecrã deitado; os caminhos do lado assentam na
  malha do terreno (antes, um terço dos pontos ficava tapado); retoques à mão por rua
  (tools/pedalada-fragoso/retoques.py): Rua de Neiva refeita de ponta a ponta.
