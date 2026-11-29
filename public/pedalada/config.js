// Configuração da Pedalada partilhada pelo telemóvel, pela TV e pela app Android (o build lê daqui o ID Cast).
(function (raiz) {
  raiz.config = {
    // ID da aplicação Cast (consola Google Cast → Custom Receiver com o endereço de tv/?cast=1).
    // Enquanto for 'CHANGE_ME' o botão da TV fica escondido.
    CAST_APP_ID: '23A2856F',
    CAST_NAMESPACE: 'urn:x-cast:pt.pedalada.app',
  };
})(window.Pedalada = window.Pedalada || {});
