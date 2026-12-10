// Ou Vai, Ou Racha — funções chamáveis (Firebase Cloud Functions v2, região europe-west1, codebase «ouvai»).
// Os telemóveis (app Android e comando web) nunca escrevem o estado do jogo: pedem uma ação aqui e o servidor
// valida o utilizador, o estado e o tempo antes de escrever no Firestore.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { advance, finishTurn, pauseGame, playAgain, resumeGame, startGame, submitAnswer, submitBet, submitVote } from './game.js';
import { createRoom, joinRoom, leaveRoom, type Ctx } from './rooms.js';
import { attachTv, createTvInvite } from './tv.js';
import { kickPlayer, sweepRoom } from './presence.js';
import { GameError } from './validation.js';
import { emulatorVerifier, googlePlayVerifier, hostStatus, registerPurchase } from './access.js';
import { GoogleAuth } from 'google-auth-library';

initializeApp();
const db = getFirestore();

// App Check: a app Android (Play Integrity) e as páginas (reCAPTCHA Enterprise) enviam um atestado com cada pedido.
// Enquanto OVR_ENFORCE_APPCHECK não for «true» (ficheiro functions-ouvai/.env), os pedidos sem atestado continuam a
// ser aceites e só ficam registados: primeiro confirma-se na consola que os telemóveis verdadeiros passam.
const ENFORCE_APP_CHECK = process.env.OVR_ENFORCE_APPCHECK === 'true';
const OPTIONS = { region: 'europe-west1', maxInstances: 10, memory: '256MiB' as const, timeoutSeconds: 20, invoker: 'public', enforceAppCheck: ENFORCE_APP_CHECK };

/** Liga uma operação a uma função chamável e traduz os erros de jogo para o formato que a app entende. */
function callable<I, O>(op: (ctx: Ctx, input: I) => Promise<O>, options: Omit<typeof OPTIONS, 'memory'> & { memory: '256MiB' | '512MiB'; serviceAccount?: string } = OPTIONS) {
  return onCall(options, async (req: CallableRequest<I>) => {
    try {
      const result = await op({ db, uid: req.auth?.uid }, req.data);
      return { ...result, serverNow: Date.now() };
    } catch (e) {
      if (e instanceof GameError) throw new HttpsError(e.code, e.reason, { reason: e.reason });
      console.error(e);
      throw new HttpsError('internal', 'internal', { reason: 'internal' });
    }
  });
}

export const ovrCreateRoom = callable(createRoom);
export const ovrJoinRoom = callable(joinRoom);
export const ovrLeaveRoom = callable(leaveRoom);
// começar o jogo lê a biblioteca de conteúdos (milhares de documentos) numa instância que pode estar a arrancar:
// mais memória (e CPU) e mais prazo que as outras funções, para nunca acabar em «Sem ligação»
export const ovrStartGame = callable(startGame, { ...OPTIONS, memory: '512MiB', timeoutSeconds: 60 });
/** Jogo: avançar quando o tempo acaba, escolher VAI ou RACHA, responder, pausar, retomar e jogar outra vez. */
export const ovrAdvance = callable(advance);
export const ovrSubmitBet = callable(submitBet);
export const ovrSubmitAnswer = callable(submitAnswer);
/** Modos novos: votar (desafio, bluff e «Quem É Que…?») e acabar a atuação antes do tempo. */
export const ovrSubmitVote = callable(submitVote);
export const ovrFinishTurn = callable(finishTurn);
export const ovrPauseGame = callable(pauseGame);
export const ovrResumeGame = callable(resumeGame);
export const ovrPlayAgain = callable(playAgain);
/** Presença: marcar ausentes e trocar de anfitrião; o anfitrião retirar um jogador. */
export const ovrSweep = callable(sweepRoom);
export const ovrKickPlayer = callable(kickPlayer);
/** O anfitrião pede um convite para a TV; a TV usa-o para passar a poder ler a sala. */
export const ovrCreateTvInvite = callable(createTvInvite);
export const ovrAttachTv = callable(attachTv);
/** Hora do servidor, para os telemóveis e a TV acertarem os temporizadores. */
// Compra única «Anfitrião»: a confirmação com a Google Play corre com a conta de serviço risca-pagamentos, que tem de
// ter acesso a esta app na Play Console (Utilizadores e autorizações). No emulador usa tokens de teste.
const playAuth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
const play = process.env.FUNCTIONS_EMULATOR === 'true' ? emulatorVerifier : googlePlayVerifier(() => playAuth.getClient() as never);
export const ovrHostStatus = callable((ctx) => hostStatus(ctx));
export const ovrRegisterPurchase = callable((ctx, input: { purchaseToken: unknown }) => registerPurchase(ctx, input, play), { ...OPTIONS, serviceAccount: 'risca-pagamentos@' });

export const ovrPing = callable(async () => ({ ok: true }));
