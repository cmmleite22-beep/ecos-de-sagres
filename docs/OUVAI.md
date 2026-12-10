# Ou Vai, Ou Racha

Jogo de festa para 2 a 10 pessoas (bluff e «Quem É Que…?» a partir de 4). A televisão é o palco (Google Cast) e cada telemóvel é um comando.
Slogan: «Não vale ficar a assistir!»

Estado: **Fase 3 de 6** (fases 1 e 2 mais o motor de jogo: quiz «Sabes ou Não Sabes?», VAI ou RACHA, pontuação no servidor,
resultados, pausa, fim de jogo e jogar outra vez, na TV, na app Android e no comando web).
A configuração externa está em [OUVAI-CONFIGURACAO.md](OUVAI-CONFIGURACAO.md).

## Onde está cada coisa

| Pasta | O que é |
| --- | --- |
| `android-ouvai/` | App Android nativa: Kotlin, Jetpack Compose, Material 3, MVVM |
| `android-ouvai/domain/` | Domínio em Kotlin puro: modelos, regras de validação, casos de uso |
| `android-ouvai/app/` | Ecrãs, ViewModels e ligação ao Firebase |
| `functions-ouvai/` | Servidor: Cloud Functions em TypeScript (codebase `ouvai`, região `europe-west1`) |
| `firestore.rules` | Regras de segurança; as coleções `ovr_*` são as deste jogo |
| `ouvai-assets/` | Identidade visual gerada por código: logótipo, ícone, 12 avatares, tipos de letra |
| `web-ouvai/` | Código-fonte TypeScript do recetor da TV e do comando web, com os seus testes |
| `public/ouvai/` | O que é publicado: `tv/` (recetor Cast), `entrar/` (comando web), `config.js`, imagens e tipos de letra |
| `.github/workflows/android-ouvai.yml` | Testes do servidor e da app, APK e AAB |

## Arquitetura em três frases

1. Os telemóveis nunca escrevem o estado do jogo: chamam funções (`ovrCreateRoom`, `ovrJoinRoom`, `ovrLeaveRoom`, `ovrStartGame`, `ovrCreateTvInvite`) e o servidor valida tudo dentro de transações.
2. Os telemóveis e a TV leem em tempo real a vista pública da sala no Firestore; as regras só deixam ler quem é da sala.
3. Respostas certas e respostas dos jogadores ficam em coleções que ninguém lê (`secret`, `actions`); só o servidor as usa.

### Dados (Firestore)

| Documento | Lê | Conteúdo |
| --- | --- | --- |
| `ovr_sessions/{sala}` | membros e TV | estado, PIN, anfitrião, idioma, modos, máximo, `memberUids`, `tvUids` |
| `ovr_sessions/{sala}/players/{uid}` | membros e TV | nome, avatar, lugar, anfitrião, ligado, pontos |
| `ovr_sessions/{sala}/private/{uid}` | só o próprio | o que só esse jogador pode ver |
| `ovr_sessions/{sala}/rounds/{n}` | membros e TV | resultados já revelados |
| `ovr_sessions/{sala}/actions/*`, `secret/*` | ninguém | respostas, votos, respostas certas |
| `ovr_pins/{pin}` | ninguém | PIN de 6 algarismos → sala |
| `ovr_users/{uid}` | ninguém | contagem de tentativas de entrada |

Estados da sessão: `WAITING`, `STARTING`, `PLAYING`, `VOTING`, `RESULTS`, `PAUSED`, `FINISHED`, `CANCELLED`.

### Regras das salas (validadas no servidor)

- PIN de 6 algarismos, único entre salas ativas; uma sala expira ao fim de 12 horas e é apagada quando alguém cria outra.
- 2 a 10 jogadores (a lotação escolhida vai de 4 a 10); a entrada é uma transação, por isso duas entradas simultâneas nunca passam do máximo.
- Nomes de 1 a 16 caracteres, sem repetições na sala (sem distinguir maiúsculas nem acentos).
- Mais de 10 tentativas de entrada por minuto do mesmo telemóvel são recusadas.
- Quem volta com o mesmo telemóvel recupera o lugar e os pontos.
- Na sala de espera, quem sai sai mesmo; se for o anfitrião, o papel passa a quem entrou a seguir. Com o jogo a decorrer ninguém é eliminado: fica «desligado» e mantém os pontos.
- O jogo só começa pelo anfitrião, na sala de espera: com quiz ou desafios bastam 2 jogadores; o bluff e o «Quem É Que…?» só entram com 4 ou mais (abaixo disso ficam de fora desse jogo, e com só esses modos a sala espera por 4).

### Jogo (fase 3)

Um jogo tem 8 rondas de quiz. De 3 em 3 rondas há **VAI ou RACHA**: primeiro só se vê o tema e cada jogador escolhe em
segredo; quem diz VAI responde (certo +200, errado ou sem resposta −100), quem diz RACHA fica de fora (0). Nas outras
rondas uma resposta certa vale +100 e uma errada 0. A resposta certa mais rápida que valeu pontos ganha +25.

| Fase (`round.phase`) | Estado da sessão | Duração | O que se vê |
| --- | --- | --- | --- |
| `countdown` | `STARTING` | 5 s | contagem |
| `bet` (só VAI ou RACHA) | `PLAYING` | 12 s | tema; quem já escolheu (sem dizer o quê) |
| `answer` | `PLAYING` | 20 s | pergunta e 4 opções; quem já respondeu |
| `reveal` | `RESULTS` | 10 s | resposta certa, pontos da ronda, classificação |
| `over` | `FINISHED` | — | classificação final; o anfitrião pode jogar outra vez |

- **Só o servidor decide.** As perguntas baralhadas e as respostas certas ficam em `secret/game`; as respostas e escolhas
  em `actions/`; ninguém as consegue ler. O campo público `round` só recebe a resposta certa e os resultados na revelação.
  Cada jogador lê a sua própria jogada em `private/{uid}` (serve para a recuperar se a app fechar).
- **Tempo do servidor.** Não há funções agendadas: quando o prazo de uma fase passa, os telemóveis da sala chamam
  `ovrAdvance` (cada um com um pequeno atraso consoante o lugar). O servidor confirma a hora e a fase, por isso pedidos
  repetidos ou atrasados não fazem nada e a ronda é pontuada uma única vez. Quando todos os jogadores ligados já
  responderam, a ronda avança logo.
- **Recusas:** resposta repetida (`already-answered`), fora de tempo (`too-late`), de outra ronda ou fase (`bad-state`),
  inválida (`invalid-answer`), de quem jogou pelo seguro (`not-your-turn`) e de quem não é da sala (`not-member`).
- **Pausa:** só o anfitrião; o relógio para e, ao retomar, falta o mesmo tempo.
- **Ninguém é eliminado:** quem perde a ligação não trava a ronda e mantém os pontos; se o anfitrião sair a meio, o papel
  passa ao jogador ligado seguinte (que pode ser alguém no comando web). Em «jogar outra vez», quem saiu liberta o lugar.
- **Conteúdo:** ver a fase 4, a seguir.

Funções: `ovrStartGame`, `ovrAdvance`, `ovrSubmitBet`, `ovrSubmitAnswer`, `ovrPauseGame`, `ovrResumeGame`, `ovrPlayAgain`,
`ovrPing` (acerta o relógio).

## Fase 4: os quatro modos e os conteúdos

O anfitrião escolhe o número de rondas ao criar o jogo (5, 8, 10, 15 ou 20; o servidor aceita de 3 a 20). Sem escolha (apps antigas), com um só modo o jogo tem 8 rondas e com vários tem 10. Os modos alternam pela ordem quiz, desafio, bluff,
votação. De 3 em 3 rondas há VAI ou RACHA, que só calha em quiz ou desafio (se a ronda for de outro modo, passa para
a seguinte que sirva).

| Modo | Fases | Quem age | Pontos |
| --- | --- | --- | --- |
| «Sabes ou Não Sabes?» (`quiz`) | `answer` (20 s) | todos respondem | certa +100, mais rápido +25; VAI certo +200, VAI errado −100 |
| «Faz-te à Vida!» (`challenges`) | `show` (45 s) e `vote` (15 s) | um jogador atua (roda pelos lugares); os outros votam se cumpriu | cumprido +100 (o empate favorece quem atuou); votar não dá pontos |
| desafio VAI ou RACHA | `bet` (12 s), depois `show` e `vote` | quem vai atuar só vê o tipo de desafio e escolhe | VAI cumprido +200, VAI falhado −100, RACHA passa a vez com 0 |
| «Papo ou Verdade?» (`bluff`) | `tell` (30 s) e `vote` (15 s) | um jogador recebe a afirmação e apresenta-a; os outros votam verdade ou papo | quem acerta +50; quem apresenta +100 se enganar pelo menos metade de quem votou |
| «Quem É Que…?» (`who`) | `vote` (20 s) | todos votam em segredo noutro jogador | +50 a quem votou no mais votado (num empate, a todos os que votaram nos primeiros) |

- **Estado `VOTING`** durante as fases `vote`. Quem atua (ou o anfitrião) pode acabar `show` e `tell` antes do tempo
  com `ovrFinishTurn`; os votos entram por `ovrSubmitVote` (`yes`, `no`, ou o identificador de outro jogador).
- **Segredos.** No bluff, a afirmação e a verdade só vão para `private/{uid}` de quem apresenta; a afirmação só passa
  para a vista pública na votação, e a verdade só na revelação. Os votos ficam em `actions/` até à revelação; no
  «Quem É Que…?» a revelação mostra a contagem, nunca quem votou em quem. Um desafio que ninguém fez (RACHA) não é mostrado.
- **Conteúdos** (em `functions-ouvai/src/content/`, escritos à mão em pt-PT, en e es, sem tradução automática):
  128 perguntas de quiz em 12 temas (`quiz.ts` e `quiz-more.ts`), 54 desafios de 7 tipos (`challenges.ts`), 32 afirmações,
  metade verdadeiras, com explicação (`bluff.ts`), e 38 perguntas sociais (`who.ts`). Os conteúdos marcados `adult`
  só saem se o anfitrião ligar essa opção ao criar o jogo. Acrescentar conteúdos é acrescentar linhas e publicar as
  funções; a app não precisa de ser atualizada. O objetivo combinado para o quiz são 1000 perguntas, por lotes.
- **Sem repetições na mesma sala:** `secret/used` guarda o que já saiu; em «jogar outra vez» os conteúdos já vistos só
  voltam quando os novos se esgotam.
- **Regras dos conteúdos:** nada perigoso, humilhante ou discriminatório; as perguntas sociais nunca são sobre aparência,
  dinheiro, saúde, origem ou vida íntima.

## Fase 5: animações, sons, classificação e pódio

- **TV** (`web-ouvai/src/tv/fx.ts`, `sound.ts`): cada ecrã novo entra animado (classe `.enter`) e com som. Os nove sons (entrada, começo, tique, pergunta, VAI ou RACHA, resposta, revelação, fim, pausa) são sintetizados com Web Audio: não há ficheiros de áudio. Como o Chromecast pode bloquear o som até haver um gesto, cada som tenta retomar o áudio e qualquer toque ou tecla desbloqueia-o; se continuar bloqueado, o jogo segue sem som. Ainda não foi ouvido num Chromecast verdadeiro.
- **Classificação**: na revelação, a TV mostra primeiro a classificação como estava, depois as linhas deslizam para o lugar novo, os pontos contam até ao valor novo e aparecem setas ▲/▼ de quem subiu ou desceu. Na 1.ª ronda, com todos a zero, não há setas.
- **Música de concurso na TV** (`web-ouvai/src/tv/music.ts`, `instruments.ts`): faixas originais compostas no código (bateria, baixo, acordes e sinos sintetizados; nenhum ficheiro nem obra de terceiros). Sala de espera (Dó maior, 116 bpm), a pensar (Lá menor com relógio; acelera para 126 bpm nos últimos 5 s), VAI ou RACHA (Ré menor, tambores), rufar de tambores quando todos já responderam ou o prazo chega a zero, revelação (Fá maior) e fanfarra de vitória no fim. A contagem inicial fica só com os tiques. Na revelação a plateia aplaude se alguém ganhou pontos (som `applause`), senão ouve-se um «ohhh» (`fail`); no fim há palmas depois da fanfarra. A música baixa sozinha por baixo dos sons do jogo e quase desaparece em pausa. O volume escolhe-se no comando da TV (ou nos botões de volume do telemóvel com Cast).
- **Fim do jogo**: pódio (2.º à esquerda, 1.º ao centro, 3.º à direita, sobem do 3.º para o 1.º), papelinhos e som de festa na TV; no comando web e na app, o meu lugar em destaque («Ganhaste!», «Empate no 1.º lugar!», «Ficaste em N.º lugar») e o mesmo pódio na app.
- **Telemóveis**: não tocam sons (dez telemóveis a tocar era barulho); vibram. Regras iguais no comando web (`shared/feel.ts`) e na app (`domain/model/Feel.kt`): é a minha vez (toque), ganhei pontos (dois toques), perdi pontos (toque longo), fim do jogo (festa).
- **Menos movimento**: com «reduzir movimento» pedido no sistema, a TV e o comando web não animam. Na app Android as animações seguem a escala de animações do Android.
- **Testes**: `web-ouvai/test/e2e-fx.mjs` (9 passos em Chromium, mede o sinal dos sons num OfflineAudioContext), `test/unit/fx.test.ts`, `FeelTest.kt` e 4 testes de interface no `AppUiTest.kt`.

## Fase 6: qualidade e publicação

- **Prémios do fim** (`awardsFor` em `functions-ouvai/src/engine.ts`): maior sequência de acertos, mais corajoso (VAI ganhos),
  estrela dos desafios, mestre do papo (quantos enganou) e detetive (bluffs apanhados). Empates partilham o prémio;
  sem mérito mínimo não há prémio. TV, comando web e app mostram-nos no fim.
- **Roleta do modo** na TV no início de cada ronda (animação em código, sem Lottie; desliga-se com «menos movimento»).
- **Presença**: cada telemóvel escreve o seu `lastSeen` a cada 25 s (as regras só deixam escrever esse campo, com a hora
  do servidor). Quem não dá sinal há mais de 70 s fica «Sem sinal» (`away`) e, se for o anfitrião, o anfitrião passa para
  o jogador presente com o lugar mais baixo. O servidor verifica isto em `ovrAdvance` (durante o jogo) e em `ovrSweep`,
  que os telemóveis chamam fora do jogo quando veem alguém parado ou quando voltam depois de perder a rede.
- **Retirar jogador** (`ovrKickPlayer`): só o anfitrião; o jogador sai da sala e não pode voltar a entrar nela.
  Na app há o botão «Retirar» na sala de espera, com confirmação.
- **Cenários de falha** testados de ponta a ponta (`test/e2e-falhas.mjs`, `test/e2e-presence.mjs`): Wi-Fi a cair num
  comando, TV fechada e reaberta (retoma a sala sozinha), comando fechado e reaberto, anfitrião que desaparece.
- **App Check** preparado mas não obrigatório (Play Integrity na app de lançamento, reCAPTCHA Enterprise no web se houver
  `appCheckSiteKey`; o servidor só obriga com `OVR_ENFORCE_APPCHECK=true`).
- **Medição no servidor verdadeiro** (`scripts/ouvai-carga.mjs`, workflow «Ou Vai, Ou Racha — medir o servidor verdadeiro»):
  sala com 10 jogadores e 10 respostas ao mesmo tempo. Resultado de 9/12/2026: todas aceites; com o servidor já quente,
  cada resposta demora entre 0,5 e 3 s (mediana 1,4 s), porque todas atualizam a mesma sala numa transação e esperam
  pela vez; a revelação aparece logo a seguir à última resposta.
- **Publicação**: política de privacidade em `public/ouvai/privacidade.html`, ficha e imagens em `android-ouvai/loja/`,
  passos e respostas da Play Console em [OUVAI-PUBLICAR.md](OUVAI-PUBLICAR.md).

## Como testar

### Servidor (corre em qualquer computador com Node 22 e Java)

```bash
cd functions-ouvai
npm ci
npm test        # compila, testes unitários e testes de integração no emulador do Firestore
```

### TV e comando web

```bash
cd functions-ouvai && npm ci && npm run build   # as funções verdadeiras correm no emulador
cd ../web-ouvai && npm ci
npm run build       # verifica os tipos e gera public/ouvai/tv/tv.js e public/ouvai/entrar/entrar.js
npm run test:unit   # regras, mensagens do canal Cast, textos nas três línguas
npm run test:e2e    # browsers reais (Playwright) contra os emuladores de Auth, Firestore e Functions
```

O teste de ponta a ponta abre a TV a 1920×1080 e iPhones em três línguas, lê o código QR da TV, enche uma sala com
10 jogadores, joga dois jogos inteiros de quiz (4 e 10 jogadores) e um jogo de 10 rondas com os quatro modos
(`test/e2e-modes.mjs`), sempre com as funções verdadeiras; guarda capturas em `web-ouvai/shots/`.
Nesses testes o relógio do servidor anda duas vezes mais depressa (`OVR_TEST_SPEED`, que só é aceite dentro do emulador). Como a TV se liga a uma sala está em [OUVAI-CAST.md](OUVAI-CAST.md).

### App Android

```bash
cd android-ouvai
gradle :domain:test :app:testDebugUnitTest   # domínio, ViewModels e interface (Compose + Robolectric)
gradle :app:assembleDebug                    # APK de depuração
```

Precisa de JDK 21, Gradle 9.6 e do Android SDK 37. No GitHub Actions isto corre sozinho a cada push
(workflow «App Android Ou Vai, Ou Racha») e o APK fica na release `ouvai-android` (ou `ouvai-android-<ramo>`).

### Identidade visual

```bash
cd ouvai-assets && npm ci && npm run build
```

Volta a gerar os avatares, o logótipo e o ícone (SVG para a web, VectorDrawable para o Android). Os tipos de letra
Bungee e Nunito têm licença OFL (ver `ouvai-assets/fonts/`).


## Animações e som na app Android

- **Lottie** (`com.airbnb.android:lottie-compose`): cinco animações originais em `android-ouvai/app/src/main/res/raw/anim_*.json`
  (acerto, erro, VAI, RACHA, vitória), desenhadas em código por `android-ouvai/animacoes/gerar_lottie.py`. Para as mudar,
  edita o script e volta a correr `python3 android-ouvai/animacoes/gerar_lottie.py`.
- **Transições**: os ecrãs da app entram a deslizar (navegação), a sala de espera passa ao jogo com um esbatido e cada fase
  do jogo entra a deslizar e a aparecer (`AnimatedContent` em `GameScreen.kt`).
- **Animações nativas** (Compose): batida da contagem, temporizador que fica vermelho e bate nos últimos 5 s, opção escolhida
  com ressalto, cartão do resultado, pontos a contar, setas da classificação e pódio.
- **Efeitos de som**: sete sons curtos sintetizados por `android-ouvai/sons/gerar_sons.py` (`res/raw/sfx_*.wav`), tocados
  pelo SoundPool só nos momentos de cada jogador (a minha vez, a minha escolha, como me correu, o fim). Interruptor
  «Efeitos de som» nas Definições (ligado por omissão). O ambiente do jogo continua na TV.
