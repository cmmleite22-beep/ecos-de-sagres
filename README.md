# Ecos de Sagres

Aventura de ação **na primeira pessoa**, cooperativa para 1 a 4 jogadores, inspirada em Tomb Raider e Uncharted.
O jogo aparece na **TV (Chromecast ou qualquer browser)** em ecrã dividido e os **telemóveis Android são os comandos**.

- 📜 Guião: [docs/GUIAO.md](docs/GUIAO.md)
- 🎮 Design do jogo: [docs/GDD.md](docs/GDD.md)
- 🏗️ Arquitetura e decisão sobre os gráficos: [docs/ARQUITETURA.md](docs/ARQUITETURA.md)
- 🥊 Jogo de luta 1 contra 1 *Fúria Atlântica* (mesma base TV + telemóveis): [docs/LUTA.md](docs/LUTA.md) · TV em `/luta/tv/`
- ✏️ Jogo de desenhar e adivinhar *Risca e Arrisca* (2 a 8 pessoas): [docs/RISCA.md](docs/RISCA.md) · TV em `/risca/tv/` · app Android: [docs/ANDROID-RISCA.md](docs/ANDROID-RISCA.md)
- 🗼 **Novo:** jogo de dedução social *Quem Apagou o Farol?* (antes «Luz Falsa»), faroleiros contra piratas (4 a 10 pessoas): [docs/LUZ.md](docs/LUZ.md) · TV em `/luz/tv/`

## Experimentar já (rede de casa, 5 minutos)

Precisas de um computador com [Node.js 18+](https://nodejs.org).

```bash
npm install
npm start
```

1. **TV:** abre `http://localhost:8080/tv/` no computador e põe em ecrã inteiro (F11). Para o ver na TV:
   - liga o PC à TV por HDMI, **ou**
   - no Chrome, menu ⋮ → **Transmitir…** → escolhe o Chromecast → *Transmitir separador*. É a forma mais rápida de testar com um Chromecast, mas tem mais atraso do que o modo receiver descrito abaixo.
2. **Telemóveis:** ligados ao mesmo Wi-Fi, leem o código QR que aparece na TV (ou abrem o endereço mostrado e escrevem o código de 4 letras).
3. Escolhe a personagem e carrega em **COMEÇAR**.
4. Opcional: no Chrome do Android, menu ⋮ → **Adicionar ao ecrã principal** instala o comando como app.

No PC também se joga com teclado e rato: WASD, rato (clica no ecrã), Espaço, Shift, E, F/clique para disparar e Enter para começar.
Qualidade gráfica: `?q=high` (PC) ou `?q=cast` (leve). O Chromecast escolhe `cast` automaticamente.

## Correr diretamente no Chromecast (grátis, GitHub Pages)

O jogo também está publicado em HTTPS no GitHub Pages, sem servidor e sem custos de alojamento:

- TV (receiver Cast): `https://cmmleite22-beep.github.io/ecos-de-sagres/tv/?cast=1`
- Comando: `https://cmmleite22-beep.github.io/ecos-de-sagres/controller/`

Neste modo não há salas nem QR: os telemóveis ligam-se pelo botão **Ligar ao Chromecast** (Chrome no Android) e as mensagens vão pelo canal Cast. O primeiro telemóvel abre o jogo na TV e os outros juntam-se à mesma sessão.
Cada `push` para `main` publica automaticamente (`.github/workflows/pages.yml`).

Registo na Google (uma vez, 5 USD):
1. <https://cast.google.com/publish> → pagar o registo de programador.
2. **Add new application → Custom Receiver**, nome "Ecos de Sagres", URL `https://cmmleite22-beep.github.io/ecos-de-sagres/tv/?cast=1`.
3. **Add new Device** com o número de série do Chromecast (está na caixa ou em Google Home › dispositivo › Definições › Informações do dispositivo). Depois de registar, desliga e volta a ligar o Chromecast (pode levar ~15 min a ficar ativo).
4. Copia o *Application ID* para `public/shared/config.js` → `CAST_APP_ID` e faz push.

O modo local (`npm start` + QR) continua a funcionar como antes e pode usar-se ao mesmo tempo.

## Testes

```bash
npm start &
NODE_PATH=$(npm root -g) node tests/e2e.mjs   # requer Playwright instalado globalmente
```
O teste abre a TV e dois telemóveis simulados e verifica movimento, mira, tiros, dano inimigo, portão cooperativo, escalada, pedra rolante e vitória. Grava capturas em `shots/`.

## Estrutura

```
server/server.js        servidor HTTP + salas WebSocket
public/tv/              o jogo (Three.js) — também é o Cast Web Receiver
public/controller/      o comando (PWA para Android) — também é o Cast Web Sender
public/shared/          configuração e protocolo
docs/                   guião, GDD, arquitetura
tests/                  testes ponta-a-ponta (Playwright)
```
