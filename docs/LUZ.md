# Quem Apagou o Farol? — dedução social para a TV

(O jogo chamou-se «Luz Falsa» até 29/11/2026; as pastas, os testes e o canal Cast mantêm esse nome.)

Jogo original de dedução social para 4 a 10 pessoas na mesma sala. A TV mostra a ilha e o que é público;
cada telemóvel é secreto e mostra só o que esse jogador sabe.

## A história

Noite de nevoeiro no Ilhéu da Bruma, nos Açores. Os **faroleiros** têm de manter o farol aceso para os navios
passarem ao largo das rochas. Entre eles estão **piratas** disfarçados, que querem apagar a luz para o navio
encalhar e eles saquearem a carga.

## Regras

- No início, cada um vê o papel no telemóvel mantendo o dedo no cartão (soltar esconde-o).
- **Faroleiros**: andam de sala em sala (toque numa sala vizinha do mapa) e fazem as tarefas em minijogos curtos.
  A barra do farol na TV enche com as tarefas de todos. Ganham com a barra cheia ou com todos os piratas fora.
- **Piratas**: fingem fazer tarefas (as deles não contam). Na mochila 🎒 podem sabotar e usar os alçapões
  (Gruta, Moinho, Cais e Casa do Faroleiro). Para apanhar alguém, tocam no nome dessa pessoa quando estão na mesma sala.
  Ganham quando ficam tantos como os faroleiros, ou se o navio encalhar.
- Quem é apanhado vira **gaivota**: ninguém a vê, não vota, mas continua a fazer tarefas (ou a sabotar, se for pirata).
  No sítio fica o **boné** caído.
- Quem encontra um boné dá o alarme; quem está no Largo do Sino pode tocar o sino (uma vez por jogo).
  Discute-se na sala e vota-se no telemóvel. Com empate ou mais votos em saltar, ninguém sai.

### Sabotagens

| Sabotagem | Efeito |
|---|---|
| Apagar o farol | 45 s para alguém reacender no Farol **e** alguém avisar o navio no Rádio. Se não, os piratas ganham. |
| Nevoeiro | 30 s em que os faroleiros só veem vultos (sem nomes) e o feixe não mostra nada. |
| Trancar | Uma sala fica 15 s sem se poder entrar nem sair. |

## O que o torna diferente

1. **Feixe do farol na TV**: roda a cada 14 s e mostra a todos quantos vultos há nas salas ao ar livre.
   Pistas públicas, e os piratas têm de escolher o momento (Gruta, Armazém, Rádio e Farol ficam às escuras).
2. **Diário de bordo** automático em cada telemóvel: onde estiveste, quem chegou, quem saiu para onde,
   quem desapareceu por um alçapão. Nas reuniões a TV mostra o **quadro de pistas**: onde e quando caiu o boné
   (janela de tempo pela maré), o que o feixe viu e as tarefas a dois.
3. **Tarefas a dois** (Içar o bote, Virar as velas): só se fazem com duas pessoas a segurar ao mesmo tempo
   e a TV anuncia os nomes. É um álibi… mas um pirata também pode ajudar para parecer inocente.
4. **Ecrã igual para todos**: as ações de pirata estão na mochila e no toque num jogador (que para os outros
   só serve para acenar). Quem espreita o telemóvel do vizinho não fica a saber nada.
5. **Vigia** (opcional): um faroleiro vê no diário os nomes de quem o feixe ilumina.
6. Movimento por toques (sem joystick), 7 línguas, relógio da noite (21:00…) para todos falarem das mesmas horas.

## Opções do chefe da sala

Língua do jogo (TV), número de piratas (automático: 1 até 6 pessoas, 2 até 9, 3 com 10), tarefas por pessoa,
tempo de discussão e de votação, espera entre capturas, revelar o papel de quem sai, Vigia, votos secretos
e som ambiente na TV (gravações reais de mar, vento, gaivotas, sino de bordo, boia e buzinas, em
`public/luz/tv/sons/`, com os autores em `sons/CREDITOS.md`; fica quase mudo nas reuniões e com mais vento
com o farol apagado). O sino da reunião e a buzina do apagão também são gravações. Teste: `tests/luz-som.mjs`.

**Jogadores automáticos (para experimentar):** 0 a 6 bots (🤖) ocupam os lugares em falta, por isso dá para
jogar com um só telemóvel. Andam pela ilha, fazem tarefas, ajudam nas tarefas a dois, reparam o farol, dão
alarmes e votam com base no que viram. Um bot pirata sabota e só apanha quem está sozinho. Se entrar uma
pessoa com a sala cheia, sai um bot. O código está em `public/luz/bots.js`.

## Entrar pelo código QR (Android e iPhone)

Alguém liga o jogo à TV pelo Chrome do Android (botão do Chromecast), como antes. A TV mostra então um código QR
e o código da sala: os outros leem o QR com a câmara, escrevem o nome e tocam em **Entrar**. Funciona em qualquer
telemóvel com navegador, incluindo iPhone (Safari), onde o Chromecast do Chrome não existe.

- Técnica: `public/shared/online.js`. A TV e os telemóveis ligam-se diretamente por WebRTC; o PeerJS (serviço
  público e grátis, peerjs.com) só serve para o primeiro contacto e, se a rede não deixar a ligação direta, para
  reencaminhar. O identificador da TV é `luzfalsa-` + código. Não precisa de servidor nosso nem de conta.
- Reentrada: quem recarrega a página volta ao mesmo lugar (mesma chave). Se a app da TV reabrir, mantém o mesmo
  código (guardado no Chromecast) e os telemóveis voltam a ligar-se sozinhos durante até 5 minutos.
- Se a TV não conseguir chegar ao PeerJS, o QR volta a ser o antigo (só Chromecast pelo Chrome do Android).
- Teste: `tests/luz-online.mjs` (TV + Android + iPhone, telemóvel recarregado e TV reaberta), com um servidor
  PeerJS local.

## Sair sem querer e voltar

- No telemóvel: dentro de uma sala o jogo fica em ecrã inteiro, o texto não se seleciona (o Chrome abria a pesquisa
  Google ao tocar num nome do mapa), o botão «voltar» pede um segundo toque e a página não recarrega ao arrastar.
- Quem sai e volta a abrir a página reentra sozinho no mesmo lugar (chave guardada no telemóvel). No Chromecast o
  comando junta-se à sessão que já existe em vez de pedir uma nova.
- A TV guarda a partida a cada segundo (`luz.partida`). Se a página da TV for reaberta nos 5 minutos seguintes, a
  partida continua. Sem nenhum telemóvel ligado, o jogo fica em pausa («À espera dos jogadores…») até 5 minutos.

## Técnica

- `public/luz/logica.js` — regras puras (sem DOM), correm na TV e em Node (`tests/luz-logica.mjs`).
- `public/luz/mapa.js` — salas, caminhos, alçapões, tarefas, ângulo do feixe.
- `public/luz/tv/` — receiver Cast + ecrã: `ilha.js` desenha a ilha em Canvas 2D (parte fixa pintada uma vez).
- `public/luz/comando/` — comando (PWA); `minijogos.js` tem os 8 minijogos.
- `public/luz/i18n.js` — textos em pt, pt-BR, en, es, fr, de, zh.
- Canal Cast `urn:x-cast:pt.luzfalsa.game`; servidor de salas igual aos outros jogos (até 10 lugares).

## App Android e manuais

App para a Play Store em `android-luz/` e manuais em PDF nas 7 línguas, descarregáveis no comando (📖 Manual). Ver [ANDROID-LUZ.md](ANDROID-LUZ.md).
Política de privacidade: `public/luz/privacidade.html`.

## Chromecast

Aplicação Cast **6D6CECDF** (publicada, não listada na loja). Receiver:
`https://cmmleite22-beep.github.io/ecos-de-sagres/luz/tv/?cast=1`; sender Chrome: `https://cmmleite22-beep.github.io/ecos-de-sagres/luz/comando/`.
Depois de juntar ao `main`, abre-se o comando no Chrome do telemóvel e toca-se em **Ligar ao Chromecast**.
O modo local (`npm start` e código da sala) continua a funcionar.

## Testes

```
npm start
node tests/luz-logica.mjs     # regras, partidas completas simuladas, textos das 7 línguas
node tests/luz-e2e.mjs        # TV + 5 telemóveis no browser, com capturas em shots/luz
node tests/luz-cast-stub.mjs  # caminho Chromecast simulado
node tests/luz-bots.mjs       # 40 partidas com 1 humano + bots
node tests/luz-bots-e2e.mjs   # TV + 1 telemóvel + 3 bots no browser
node tests/luz-retomar.mjs e2e # sair e voltar: telemóvel fecha, TV recarrega
```

## Sair: anfitrião termina o jogo ou desliga a TV

No telemóvel há um botão ⏻ no canto de baixo (e no Luz Falsa o botão «voltar» do Android abre o mesmo menu).
Qualquer pessoa pode **sair só ela**: o lugar fica guardado e pode voltar a entrar (mas já não reentra sozinha ao
recarregar). O anfitrião (o chefe da sala) tem ainda **Terminar o jogo** (a partida acaba e todos voltam à sala de
espera) e **Desligar a TV** (os telemóveis voltam ao ecrã de entrar, a partida não fica guardada para retomar, a sala
por código fecha e, no Chromecast, a app da TV fecha). Código em `public/shared/sair.js`; teste `tests/sair.mjs`.
