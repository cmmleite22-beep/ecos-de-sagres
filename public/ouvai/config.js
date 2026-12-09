// Ou Vai, Ou Racha — configuração pública da TV e do comando web (não há segredos aqui:
// a segurança está nas regras do Firestore e nas funções do servidor). Ver docs/OUVAI-CONFIGURACAO.md.
window.OUVAI_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyBeuQVU4tD536GYOwk8yiQydySqUc2BRro',
    authDomain: 'risca-e-arrisca.firebaseapp.com',
    projectId: 'risca-e-arrisca',
    appId: '1:1027394540234:web:b6055586893aa624209a33',
  },
  functionsRegion: 'europe-west1',
  // App Check: chave do site reCAPTCHA Enterprise (pública; só aceita risca-e-arrisca.web.app e cmmleite22-beep.github.io)
  appCheckSiteKey: '6LdKdEMuAAAAAI119hH6_ytJ-UBA6sVdy6JC__wi',
  // Google Cast: ID da app registada na consola Cast e canal de mensagens do jogo
  castAppId: '877F0ADB',
  castNamespace: 'urn:x-cast:pt.ouvaiouracha.game',
  // endereço que o código QR da TV abre
  joinUrl: 'https://risca-e-arrisca.web.app/ouvai/entrar/',
};
