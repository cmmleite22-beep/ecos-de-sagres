# Ou Vai, Ou Racha — Google Cast

A televisão é um **Custom Web Receiver** do Google Cast: uma página web (`public/ouvai/tv/`) que o Chromecast abre.
A app Android é o **sender**. Nada é simulado: sem um Chromecast (ou TV com Chromecast integrado) a app diz que
não há TV e mostra a sala, com código QR, no telemóvel do anfitrião.

## Registo (feito a 9/12/2026)

Consola [Google Cast SDK](https://cast.google.com/publish/):

| Campo | Valor |
| --- | --- |
| Tipo | Custom Receiver |
| Nome | Ou Vai, Ou Racha |
| Application ID | `877F0ADB` |
| Receiver Application URL | `https://risca-e-arrisca.web.app/ouvai/tv/` |
| Sender Android | `pt.ouvaiouracha.app` |
| Estado | Published, não listada (funciona em qualquer Chromecast, sem registar aparelhos) |

Se o ID mudar, altera-se em dois sítios: `android-ouvai/cast.properties` e `public/ouvai/config.js`.
Depois de publicar ou alterar a app na consola, cada Chromecast pode demorar uns minutos (ou precisar de reiniciar)
até a reconhecer.

## Como a TV chega à sala

```
anfitrião (app)            servidor (funções)              TV (recetor)
      │  ovrCreateTvInvite ──────▶ guarda só o resumo do convite (2 min, uso único)
      │◀──────────── convite
      │  canal Cast: {type:"attach", sessionId, invite} ─────────────▶
      │                           ◀────────────── ovrAttachTv (sessão anónima da TV)
      │                           junta a TV a tvUids da sala
      │◀───────────────────────── canal Cast: {type:"attached", sessionId}
      │                                                TV lê a sala no Firestore, em tempo real
```

- O canal Cast (`urn:x-cast:pt.ouvaiouracha.game`) leva só a sala e o convite. O estado do jogo nunca passa por ele:
  a TV lê a mesma vista pública que os telemóveis, e as regras do Firestore só a deixam ler essa sala.
- A TV não é um jogador e não pode chamar nenhuma ação de jogo. Respostas certas e respostas privadas estão em
  coleções que ninguém lê, por isso a TV não as consegue mostrar antes de o servidor as revelar.
- Um convite serve uma vez e dura 2 minutos. Sempre que a ligação Cast volta (Wi-Fi que caiu, app reaberta),
  a app pede um convite novo e reenvia a sala sozinha.
- Se a TV recarregar a meio, retoma a sala sozinha (a identidade anónima fica guardada no Chromecast).
- Ficam com acesso de leitura no máximo as 3 últimas identidades de TV de cada sala.

## O que acontece quando algo falha

| Situação | Comportamento |
| --- | --- |
| Telemóvel sem serviços Google ou sem ID Cast | A app diz que não consegue ligar a uma TV e mostra PIN e QR no telemóvel |
| Nenhuma TV encontrada | A lista explica que telemóvel e TV têm de estar no mesmo Wi-Fi |
| A TV não responde em 15 s ou recusa o convite | «A TV não respondeu», com botão «Tentar outra vez» |
| Wi-Fi do telemóvel cai | O Cast tenta retomar; ao voltar, a sala é reenviada |
| O anfitrião sai da sala | A sessão Cast dele termina e a app da TV fecha; o novo anfitrião pode ligar a TV |
| A TV fica sem Internet | Faixa «Sem ligação à Internet» na TV; ao voltar, o Firestore sincroniza |
| Sala fechada ou terminada | A TV mostra «A sala foi fechada» |

## Código QR e entrada sem app

O QR da TV (e o do telemóvel do anfitrião, quando não há TV) é
`https://risca-e-arrisca.web.app/ouvai/entrar/?pin=123456`.

- **iPhone, ou Android sem a app**: abre o comando web no navegador, com o PIN já preenchido.
- **Android com a app instalada**: a ligação abre a app em «Entrar num jogo» com o PIN preenchido (App Links,
  verificados por `public/.well-known/assetlinks.json` com a impressão digital da chave de assinatura).

## Testar numa TV verdadeira

1. Instalar o APK da release `ouvai-android` num telemóvel Android ligado ao mesmo Wi-Fi do Chromecast.
2. Criar jogo → na sala de espera tocar em «Ligar à TV» → escolher a TV.
3. A TV mostra o logótipo, o código QR, o PIN e o anfitrião. Ler o QR com outro telemóvel e entrar.
4. Desligar e voltar a ligar o Wi-Fi do telemóvel do anfitrião: a TV deve continuar na sala.
