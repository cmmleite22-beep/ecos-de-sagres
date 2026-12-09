# Ou Vai, Ou Racha

Jogo de festa para 4 a 10 pessoas. A televisão é o palco (Google Cast) e cada telemóvel é um comando.
Slogan: «Não vale ficar a assistir!»

Estado: **Fase 1 de 6** (estrutura, identidade visual, navegação, criar e entrar numa sala, servidor básico).
O plano completo está em [OUVAI-PLANO.md](OUVAI-PLANO.md) e a configuração externa em [OUVAI-CONFIGURACAO.md](OUVAI-CONFIGURACAO.md).

## Onde está cada coisa

| Pasta | O que é |
| --- | --- |
| `android-ouvai/` | App Android nativa: Kotlin, Jetpack Compose, Material 3, MVVM |
| `android-ouvai/domain/` | Domínio em Kotlin puro: modelos, regras de validação, casos de uso |
| `android-ouvai/app/` | Ecrãs, ViewModels e ligação ao Firebase |
| `functions-ouvai/` | Servidor: Cloud Functions em TypeScript (codebase `ouvai`, região `europe-west1`) |
| `firestore.rules` | Regras de segurança; as coleções `ovr_*` são as deste jogo |
| `ouvai-assets/` | Identidade visual gerada por código: logótipo, ícone, 12 avatares, tipos de letra |
| `public/ouvai/` | Ficheiros web: imagens agora; recetor da TV e comando web a partir da fase 2 |
| `.github/workflows/android-ouvai.yml` | Testes do servidor e da app, APK e AAB |

## Arquitetura em três frases

1. Os telemóveis nunca escrevem o estado do jogo: chamam funções (`ovrCreateRoom`, `ovrJoinRoom`, `ovrLeaveRoom`, `ovrStartGame`) e o servidor valida tudo dentro de transações.
2. Os telemóveis (e, na fase 2, a TV) leem em tempo real a vista pública da sala no Firestore; as regras só deixam ler quem é da sala.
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

### App Android

```bash
cd android-ouvai
gradle :domain:test :app:testDebugUnitTest   # domínio, ViewModels e interface (Compose + Robolectric)
gradle :app:assembleDebug                    # APK de depuração
```

Precisa de JDK 21, Gradle 9.6 e do Android SDK 36. No GitHub Actions isto corre sozinho a cada push
(workflow «App Android Ou Vai, Ou Racha») e o APK fica na release `ouvai-android` (ou `ouvai-android-<ramo>`).

### Identidade visual

```bash
cd ouvai-assets && npm ci && npm run build
```

Volta a gerar os avatares, o logótipo e o ícone (SVG para a web, VectorDrawable para o Android). Os tipos de letra
Bungee e Nunito têm licença OFL (ver `ouvai-assets/fonts/`).
