# Ou Vai, Ou Racha

Jogo de festa para 4 a 10 pessoas. A televisão é o palco (Google Cast) e cada telemóvel é um comando.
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
- 4 a 10 jogadores; a entrada é uma transação, por isso duas entradas simultâneas nunca passam do máximo.
- Nomes de 1 a 16 caracteres, sem repetições na sala (sem distinguir maiúsculas nem acentos).
- Mais de 10 tentativas de entrada por minuto do mesmo telemóvel são recusadas.
- Quem volta com o mesmo telemóvel recupera o lugar e os pontos.
- Na sala de espera, quem sai sai mesmo; se for o anfitrião, o papel passa a quem entrou a seguir. Com o jogo a decorrer ninguém é eliminado: fica «desligado» e mantém os pontos.
- O jogo só começa pelo anfitrião, na sala de espera, com pelo menos 4 jogadores.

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
- **Conteúdo:** `functions-ouvai/src/content/quiz.ts` tem 36 perguntas escritas à mão em pt-PT, en e es (a fase 4 leva-as
  para o Firestore e para as 100). Os modos que o motor ainda não joga aparecem como «Em breve» ao criar o jogo.

Funções: `ovrStartGame`, `ovrAdvance`, `ovrSubmitBet`, `ovrSubmitAnswer`, `ovrPauseGame`, `ovrResumeGame`, `ovrPlayAgain`,
`ovrPing` (acerta o relógio).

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
10 jogadores e joga dois jogos inteiros (4 e 10 jogadores) com as funções verdadeiras; guarda capturas em `web-ouvai/shots/`.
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
