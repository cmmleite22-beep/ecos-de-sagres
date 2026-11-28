// Luz Falsa — configuração partilhada entre a TV e o comando.
// Reutiliza o servidor de salas e o modo estático do Ecos de Sagres (../shared/config.js).
export { wsUrl, STATIC_MODE } from '../shared/config.js';

export const LUZ = {
  // ID da aplicação Cast deste jogo (https://cast.google.com/publish → Add new application → Custom Receiver,
  // URL https://cmmleite22-beep.github.io/ecos-de-sagres/luz/tv/?cast=1). Enquanto for 'CHANGE_ME',
  // o botão Chromecast fica escondido e joga-se pelo código da sala (npm start).
  CAST_APP_ID: 'CHANGE_ME',
  CAST_NAMESPACE: 'urn:x-cast:pt.luzfalsa.game',
  MAX_PLAYERS: 10,
  MIN_PLAYERS: 4,
};

// Protocolo (JSON, igual em WebSocket e no canal Cast). A TV é a autoridade: guarda os papéis secretos
// e manda a cada telemóvel só o que esse jogador pode saber.
// Comando -> TV
//   { t:'join', name, key }        entrar (no WS o servidor já trata o join)
//   { t:'settings', ... }          só o chefe da sala, no lobby
//   { t:'start' }  { t:'again' }
//   { t:'go', room }               caminhar para uma sala vizinha
//   { t:'tunnel', room }           naufragador: alçapão para outra sala com alçapão
//   { t:'done', task }             minijogo terminado
//   { t:'pair', task } { t:'help', owner } { t:'hold', on }   tarefas a dois
//   { t:'catch', target }          naufragador apanha alguém na mesma sala
//   { t:'sabo', kind, room? }      naufragador: 'apagao' | 'nevoeiro' | 'portas'
//   { t:'fix', part }              'farol' | 'radio' (durante o apagão)
//   { t:'report' }  { t:'bell' }   boné encontrado / tocar o sino
//   { t:'vote', target }           id ou 'skip'
// TV -> Comando
//   { t:'welcome', id, name, color }   { t:'lobby', ... }   { t:'st', ... } (estado pessoal)
//   { t:'buzz', ms }
