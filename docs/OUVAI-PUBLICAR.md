# Ou Vai, Ou Racha — publicar na Play Store

Guia da fase 6. Tudo o que aqui está em **por fazer** é feito na consola (Firebase, Google Cloud, Play Console) e só com
o sim do dono do projeto. Nada disto põe segredos no código: os identificadores do Firebase e do Cast são públicos.

## 1. O que está pronto no repositório

| O quê | Onde |
| --- | --- |
| AAB assinado (e APK) | release `ouvai-android` do GitHub, publicada pelo workflow «App Android Ou Vai, Ou Racha» a cada push no `main`. `versionCode` = número da execução, `versionName` = `0.1.<n>` |
| Pacote | `pt.ouvaiouracha.app`, minSdk 24, targetSdk 36 |
| Política de privacidade (pt, en, es) | `https://risca-e-arrisca.web.app/ouvai/privacidade.html` (fonte `public/ouvai/privacidade.html`) |
| Textos da ficha (pt-PT, en-US, es-ES) | `android-ouvai/loja/fichas.json`: nome, descrição curta (≤ 80), descrição completa, frase do gráfico |
| Ícone 512×512 | `android-ouvai/loja/icone-512.png` |
| Gráfico de destaque 1024×500 | `android-ouvai/loja/<língua>/feature-graphic-1024x500.png` |
| Capturas do telemóvel (9:16, app Android) | `android-ouvai/loja/telemovel/phone-*.png` (só em português: o conteúdo de teste da app é português) |
| Capturas da TV (1920×1080, servem para tablets de 7 e 10") | `android-ouvai/loja/<língua>/tv-*.png` |

As imagens refazem-se com:

```sh
# capturas da TV numa língua (pt-PT, en ou es), com os emuladores
cd web-ouvai && OUVAI_LANG=en OUVAI_SHOTS=/tmp/loja/en OVR_TEST_SPEED=2 npx firebase emulators:exec \
  --only firestore,auth,functions:ouvai --project demo-ouvai --config ../firebase.json "node test/loja.mjs"
# capturas da app: capturas.zip da release ouvai-android (ScreenshotsTest)
node android-ouvai/loja/graficos-loja.mjs <pasta-do-capturas.zip> /tmp/loja
```

## 2. App Check

Registado a 9/12/2026: app Android com Play Integrity (SHA-256 da chave de assinatura da Play e da chave de upload) e
app Web com reCAPTCHA Enterprise (chave do site em `public/ouvai/config.js`). **Ainda não obriga**: as funções aceitam
pedidos sem App Check até se ligar a variável (ponto 4). Os passos ficam para referência.

1. Firebase › App Check › Apps › app Android `pt.ouvaiouracha.app` › **Play Integrity** › registar com a SHA-256 da
   chave de assinatura da Play (Play Console › Integridade da app › Assinatura de apps) e com a da chave de upload.
2. Firebase › App Check › app Web › **reCAPTCHA Enterprise** › criar a chave do site para os domínios
   `risca-e-arrisca.web.app` e `cmmleite22-beep.github.io`; pôr a chave do site em `public/ouvai/config.js` como
   `appCheckSiteKey` (é pública).
3. Deixar uns dias em observação: Firebase › App Check › APIs › Cloud Functions mostra pedidos verificados e não verificados.
4. Quando quase todos forem verificados: definir `OVR_ENFORCE_APPCHECK=true` nas funções (ficheiro
   `functions-ouvai/.env`) e publicar. A partir daí, quem não tiver App Check é recusado pelo servidor.
   Atenção: o APK de depuração e o comando web sem a chave do site deixam de conseguir jogar.

## 3. Chaves de API

Google Cloud › APIs e serviços › Credenciais, projeto `risca-e-arrisca`:

- **Feito a 9/12/2026:** «Android key (auto created by Firebase)» restrita a «Apps Android», pacote `pt.ouvaiouracha.app`
  com a SHA-1 da Play App Signing (`03:B4:0E:…:72:31`) e a da chave de upload (`D7:FC:CF:…:8C:A2`). As APIs permitidas
  já incluíam Identity Toolkit, Token Service, Cloud Firestore, Firebase App Check e Firebase Installations.
  A app Android passou a usar esta chave (`android-ouvai/firebase.properties`); até aí usava a chave do browser.
  Um APK assinado com outra chave (por exemplo de depuração local) deixa de conseguir falar com o Firebase.
- **Por fazer, com cuidado:** «Browser key» (27/11) é partilhada com o comando web do Ou Vai e com os outros jogos
  que usam o Firebase. Só se deve restringir a referenciadores HTTP depois de confirmar todos os sítios que a usam
  (`https://risca-e-arrisca.web.app/*`, `https://cmmleite22-beep.github.io/*` e eventuais outros domínios).

## 4. Play Console (por fazer, com o sim do dono)

1. **Criar app**: nome «Ou Vai, Ou Racha: Party Game», língua predefinida a escolher (sugestão en-US, como as outras apps),
   Jogo, Gratuita.
2. **Ficha da loja** nas 3 línguas com os textos e imagens do ponto 1. Categoria: Jogos › Festa (Party) ou Trivia.
3. **Conteúdo da app**:
   - Política de privacidade: o endereço acima.
   - Anúncios: não. Compras na app: sim (produto único `anfitriao`, ver ponto 7).
   - Acesso: sem restrições (sem contas; a autenticação é anónima).
   - Público-alvo: **decisão do dono**. Sugestão 13+ como as outras apps; o conteúdo para adultos vem desligado e só o
     anfitrião o liga, mas existe, por isso não se recomenda incluir menores de 13.
   - Questionário IARC: preenchido pelo dono (sem violência, sem jogo a dinheiro; interação entre utilizadores na mesma
     sala, sem chat livre; os nomes são escolhidos pelos jogadores).
   - Segurança dos dados: ver ponto 5.
4. **Teste fechado** (Alpha): carregar o AAB da release `ouvai-android`, notas da versão nas 3 línguas, lista de testadores
   (por exemplo «Grupo de teste - Cubi»), países. Fica em rascunho; **enviar para revisão só com o sim do dono**.
5. Depois de 14 dias de teste fechado com 12 testadores, pedir acesso à produção.

## 5. Segurança dos dados (respostas)

| Dado | Recolhido | Partilhado | Para quê | Obrigatório |
| --- | --- | --- | --- | --- |
| Identificador anónimo (Firebase Auth) | sim | não | funcionalidade da app | sim |
| Alcunha e avatar escolhidos | sim (outras informações › nome) | não (só se mostram aos jogadores da mesma sala) | funcionalidade | sim |
| Atividade no jogo (respostas, votos, pontos, último sinal de vida) | sim (atividade na app) | não | funcionalidade | sim |
| Dados de integridade do dispositivo (App Check / Play Integrity) | sim (identificadores do dispositivo) | não | segurança, prevenção de fraude | sim |
| Histórico de compras (hash do token da Google Play, n.º da encomenda, jogos grátis usados) | sim (informações financeiras › histórico de compras) | não | funcionalidade da app | sim |

Encriptados em trânsito: sim. Pedido de eliminação: cada sala, com os jogadores e as jogadas, é apagada depois de 12 horas, na limpeza
seguinte (o servidor limpa as salas antigas quando alguém cria uma sala nova); não há contas. Sem localização, contactos, fotografias, microfone nem anúncios.

## 6. Antes de enviar para revisão

- [ ] Jogo verdadeiro com a TV (Chromecast/Google TV) e telemóveis, do princípio ao fim, sem falhas.
- [ ] App Check registado (ponto 2, pelo menos em observação) e chaves restringidas (ponto 3).
- [ ] Ficha revista pelo dono nas 3 línguas.

## 7. Jogos grátis e compra «Anfitrião»

Modelo (decisão do dono, 9/12/2026): quem cria a sala tem **8 jogos grátis** por telemóvel (identificador anónimo), com os 4
modos; depois, compra única **«Anfitrião» a 3,99 €** desbloqueia jogos ilimitados. Convidados nunca pagam. Sem anúncios e sem
subscrição.

- Servidor: `functions-ouvai/src/access.ts`. Conta ao começar o jogo (`ovrStartGame`), sempre ao telemóvel que criou a sala
  (`ownerUid`), mesmo que o papel de anfitrião passe a outro. `ovrHostStatus` diz quantos faltam; `ovrRegisterPurchase`
  confirma o token com a Google Play Developer API (`purchases.products.get`), reconhece a compra (acknowledge) e marca o
  telemóvel como pago. Cada compra serve no máximo 5 telemóveis (restaurar com a mesma conta Google). Coleções
  `ovr_hosts` e `ovr_purchases` (id = SHA-256 do token), fechadas aos clientes nas regras.
- A função corre com a conta de serviço `risca-pagamentos@risca-e-arrisca.iam.gserviceaccount.com` (a mesma do Risca e do
  Farol). **Na Play Console, essa conta tem de ter acesso à app Ou Vai, Ou Racha** (ver informações da app, ver dados
  financeiros, gerir encomendas); sem isso a verificação falha e a compra não desbloqueia.
- App: `data/PlayBillingStore.kt` (Play Billing 9.2.1), janela «Desbloquear o jogo» quando o servidor responde
  `needs-unlock`, e «Restaurar compra» nas Definições.
- Play Console, depois de juntar: carregar um AAB com a biblioteca de faturação, criar o produto único `anfitriao`
  (preço 3,99 € em Portugal), dar acesso à conta de serviço, e acrescentar o histórico de compras na segurança dos dados.
