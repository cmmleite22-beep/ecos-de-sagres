# Quem Apagou o Farol? — app Android e Play Store

A app Android é o **comando do anfitrião** (o telemóvel que liga ao Chromecast). A TV continua a ser a página no Chromecast
e os outros jogadores entram pelo código QR em qualquer telemóvel, sem instalar nada.
É uma *Trusted Web Activity* (TWA), como a do Risca e Arrisca: abre `https://risca-e-arrisca.web.app/luz/comando/?app=1`
em ecrã inteiro com o Chrome por baixo, por isso o Chromecast funciona como no browser e as melhorias do site chegam logo à app.

- Código: `android-luz/` (pacote `pt.quemapagouofarol.app`, nome da app traduzido nas 7 línguas).
- Compilação: workflow **App Android Quem Apagou o Farol** (`.github/workflows/android-luz.yml`), sempre que `android-luz/`
  muda no `main` ou à mão. Gera `quem-apagou-o-farol.apk` e `quem-apagou-o-farol.aab` na release `farol-android`.
- Assinatura: usa a mesma chave de upload do Risca (segredos `RISCA_KEYSTORE_B64` e `RISCA_KEYSTORE_PASS`, alias `risca`).
  A impressão SHA-256 dessa chave já está em `public/.well-known/assetlinks.json` para o pacote novo.

## Manuais em PDF

O comando tem **📖 Manual** (no ecrã de entrada) com o manual completo e o manual para crianças, na língua escolhida.
Os PDF estão em `public/luz/manual/<língua>/manual.pdf` e `criancas.pdf` (pt, pt-BR, en, es, fr, de, zh).

Para os refazer (por exemplo, depois de mudar o jogo):

```
npm start
for L in pt pt-BR en es fr de zh; do LINGUA=$L OUT=<pasta>/$L node tests/luz-e2e.mjs; LINGUA=$L OUT=<pasta>/$L node tests/luz-bots-e2e.mjs; done
python3 docs/manual-luz/segmentar.py docs/manual-luz/manual-pt-fonte.html m     # só se o texto português mudou
python3 docs/manual-luz/segmentar.py docs/manual-luz/criancas-pt-fonte.html c
python3 docs/manual-luz/gerar.py <pasta>            # gera os 14 PDF e copia-os para public/luz/manual/
```

As traduções estão em `docs/manual-luz/textos/<manual|criancas>.<língua>.txt`, uma linha por texto, com o mesmo
identificador da versão portuguesa. As páginas que não cabem no A4 são reduzidas automaticamente.

## Ficha da loja

Em `android-luz/loja/`:
- `fichas.json`: nome (máx. 30), descrição curta (máx. 80), texto do gráfico e descrição completa em en-US (predefinida),
  pt-PT, pt-BR, es-ES, fr-FR, de-DE e zh-CN. Em alemão a loja usa «Wer löschte das Leuchtfeuer?» porque o nome do jogo passa dos 30 caracteres.
- `icone-512.png` (ícone), `<língua>/feature-graphic-1024x500.png`, 6 capturas de telemóvel (1080x1920, 9:16 como a Play Store exige) e 4 da TV (1920x1080, servem também para tablet) por língua.
- `node android-luz/loja/graficos-loja.mjs <pasta-das-capturas>` refaz o gráfico e as capturas.

## Publicar na Play Store

1. *Criar app* na Play Console com o nome em inglês «Who Put Out the Lighthouse?», idioma predefinido inglês (EUA), jogo, grátis.
2. Carregar o `.aab` da release `farol-android` num teste fechado (12 ou mais testadores durante 14 dias). Ativar a Play App Signing.
3. Feito: o SHA-256 da chave de assinatura da Google (15:78:1C:…) já está no
   `public/.well-known/assetlinks.json`, ao lado da chave de upload. App na Play Console: ID 4973462252626670700.
4. Ficha da loja nas 7 línguas com os ficheiros acima.
5. Política de privacidade: `https://risca-e-arrisca.web.app/luz/privacidade.html`.
6. Segurança dos dados: nenhum dado recolhido nem partilhado (nomes e ações só passam entre telemóveis e TV durante o jogo; sem contas, compras, anúncios ou análise).
7. Classificação de conteúdo (IARC): jogo de dedução, sem violência gráfica; «capturar» é tirar o boné e virar gaivota.
   Público-alvo: se incluir menores de 13 anos aplica-se a política *Famílias*.
