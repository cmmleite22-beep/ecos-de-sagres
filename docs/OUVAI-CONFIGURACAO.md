# Ou Vai, Ou Racha — configuração externa

Nada disto é segredo: são identificadores públicos. A segurança vem das regras do Firestore e das funções.
Sem estes valores a app compila e abre, mas avisa que não está ligada ao servidor (não finge que funciona).

## 1. Firebase (fase 1)

Projeto: `risca-e-arrisca` (o mesmo dos outros jogos, já no plano Blaze).

1. **Ativar a autenticação anónima**: consola Firebase → Authentication → Sign-in method → Anónimo → Ativar.
2. **Registar a app Android**: consola Firebase → Definições do projeto → As suas apps → Adicionar app → Android,
   nome do pacote `pt.ouvaiouracha.app`. Não é preciso descarregar o `google-services.json` para o projeto;
   bastam três valores que aparecem nesse ficheiro:
   - `project_info.project_id` → `projectId`
   - `client[0].client_info.mobilesdk_app_id` → `appId`
   - `client[0].api_key[0].current_key` → `apiKey`
3. Criar o ficheiro `android-ouvai/firebase.properties` com esses valores e juntá-lo ao repositório:

   ```properties
   projectId=risca-e-arrisca
   appId=1:1027394540234:android:xxxxxxxxxxxxxxxx
   apiKey=AIza...
   ```
4. **Publicar as funções e as regras**: acontece sozinho ao juntar ao `main` (workflow «Publicar no Firebase Hosting»,
   passo das funções, que já está ativo para os outros jogos). A conta `github-deploy` precisa das permissões que já
   tem para publicar funções; as funções do Ou Vai, Ou Racha são todas chamáveis (HTTPS), sem agendamentos nem gatilhos.
5. Recomendado antes de publicar na loja (fase 6): restringir a chave de API à app Android (pacote + SHA-1) na
   consola Google Cloud e ativar o App Check com Play Integrity.

## 2. Google Cast (fase 2)

O Application ID nunca é inventado: vem de `android-ouvai/cast.properties` (`appId=XXXXXXXX`) e de
`public/ouvai/config.js`. Os passos para registar o recetor ficam em `docs/OUVAI-CAST.md` na fase 2.

## 3. Assinatura

O CI usa a chave `OUVAI_KEYSTORE_B64` / `OUVAI_KEYSTORE_PASS` se existir nos segredos do repositório; senão usa a
chave fixa do Risca e Arrisca que já lá está (`RISCA_KEYSTORE_B64`), como as outras apps.
