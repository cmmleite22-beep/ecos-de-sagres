# Ou Vai, Ou Racha

Jogo de festa para 4 a 10 pessoas. A televisão é o palco (Google Cast) e cada telemóvel é um comando.
Slogan: «Não vale ficar a assistir!»

Estado: **Fase 2 de 6** (fase 1 mais Google Cast, recetor da TV, comando web pelo QR e sala de espera sincronizada).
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
10 jogadores e guarda capturas em `web-ouvai/shots/`. Como a TV se liga a uma sala está em [OUVAI-CAST.md](OUVAI-CAST.md).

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
