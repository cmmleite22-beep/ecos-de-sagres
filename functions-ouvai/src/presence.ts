// Presença em tempo real e anfitrião que retira jogadores.
//
// Sem funções agendadas nem gatilhos: cada telemóvel escreve o seu «lastSeen» (as regras só deixam escrever esse campo,
// com a hora do servidor) e a limpeza de quem desapareceu é feita dentro das transações que já existem (avançar de fase)
// ou quando um telemóvel repara que alguém deixou de dar sinal e pede ovrSweep.
import { FieldValue, Timestamp, type DocumentReference, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { COL, PRESENCE, type GameState } from './config.js';
import type { Ctx } from './rooms.js';
import { checkSessionId, GameError } from './validation.js';

const nowOf = (ctx: Ctx) => (ctx.now ? ctx.now() : Date.now());

function uidOf(ctx: Ctx): string {
  if (!ctx.uid) throw new GameError('unauthenticated', 'unauthenticated');
  return ctx.uid;
}

const seenAt = (p: DocumentSnapshot) => {
  const v = p.get('lastSeen');
  return v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : 0;
};

/** Quem está ligado mas não dá sinal há mais de PRESENCE.staleMs (nunca quem pediu: esse acabou de dar sinal). */
export function stalePlayers(players: readonly DocumentSnapshot[], t: number, except: string | null): DocumentSnapshot[] {
  return players.filter((p) => p.id !== except && p.get('connected') !== false && seenAt(p) < t - PRESENCE.staleMs);
}

/**
 * Marca como ausentes os jogadores que deixaram de dar sinal e, se o anfitrião for um deles, passa o papel ao jogador
 * presente que entrou primeiro. Só escreve: quem chama já leu a sala e os jogadores na mesma transação.
 * Devolve se mudou alguma coisa.
 */
export function sweep(tx: Transaction, sessionRef: DocumentReference, s: DocumentSnapshot, players: readonly DocumentSnapshot[], t: number, caller: string | null): boolean {
  const gone = stalePlayers(players, t, caller);
  if (!gone.length) return false;
  const ts = Timestamp.fromMillis(t);
  for (const p of gone) tx.update(p.ref, { connected: false, away: true });
  const hostUid = s.get('hostUid') as string;
  const goneIds = new Set(gone.map((p) => p.id));
  const update: Record<string, unknown> = { updatedAt: ts, version: FieldValue.increment(1) };
  if (goneIds.has(hostUid)) {
    const heir = players
      .filter((p) => !goneIds.has(p.id) && p.get('connected') !== false)
      .sort((a, b) => (a.get('seat') as number) - (b.get('seat') as number))[0];
    if (heir) {
      tx.update(heir.ref, { isHost: true });
      players.filter((p) => p.id === hostUid).forEach((p) => tx.update(p.ref, { isHost: false }));
      update.hostUid = heir.id;
    }
  }
  tx.update(sessionRef, update);
  return true;
}

/**
 * Um telemóvel viu alguém sem dar sinal (ou viu-se a si próprio como ausente, depois de perder a rede): o servidor
 * confirma com a sua hora, marca os ausentes, troca de anfitrião se for preciso e volta a pôr presente quem pediu.
 */
export async function sweepRoom(ctx: Ctx, input: { sessionId: unknown }): Promise<{ changed: boolean; hostUid: string }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const sessionRef = ctx.db.collection(COL.sessions).doc(sessionId);
    const s = await tx.get(sessionRef);
    if (!s.exists || !(s.get('memberUids') as string[]).includes(uid)) throw new GameError('permission-denied', 'not-member');
    const state = s.get('state') as GameState;
    if (state === 'CANCELLED') throw new GameError('failed-precondition', 'bad-state');
    const players = (await tx.get(sessionRef.collection('players'))).docs;
    const t = nowOf(ctx);
    const me = players.find((p) => p.id === uid);
    let changed = false;
    if (me) {
      // quem volta depois de perder a rede fica outra vez presente (quem saiu de propósito volta pelo PIN)
      const back = me.get('connected') === false && me.get('away') === true;
      tx.update(me.ref, back ? { lastSeen: Timestamp.fromMillis(t), connected: true, away: false } : { lastSeen: Timestamp.fromMillis(t) });
      changed = back;
    }
    const swept = sweep(tx, sessionRef, s, players, t, uid);
    if (changed && !swept) tx.update(sessionRef, { updatedAt: Timestamp.fromMillis(t), version: FieldValue.increment(1) });
    return { changed: changed || swept, hostUid: s.get('hostUid') as string };
  });
}

/**
 * O anfitrião retira um jogador da sala (por exemplo, alguém que entrou por engano). O jogador sai de vez:
 * deixa de poder ler a sala e não pode voltar a entrar com o mesmo telemóvel.
 */
export async function kickPlayer(ctx: Ctx, input: { sessionId: unknown; uid: unknown }): Promise<{ playerCount: number }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  const target = input?.uid;
  if (typeof target !== 'string' || !target || target.length > 128) throw new GameError('invalid-argument', 'invalid-player');
  return ctx.db.runTransaction(async (tx) => {
    const sessionRef = ctx.db.collection(COL.sessions).doc(sessionId);
    const s = await tx.get(sessionRef);
    if (!s.exists || !(s.get('memberUids') as string[]).includes(uid)) throw new GameError('permission-denied', 'not-member');
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    if (target === uid) throw new GameError('invalid-argument', 'invalid-player');
    if (s.get('state') === 'CANCELLED') throw new GameError('failed-precondition', 'bad-state');
    const playerRef = sessionRef.collection('players').doc(target);
    const p = await tx.get(playerRef);
    if (!p.exists || !(s.get('memberUids') as string[]).includes(target)) throw new GameError('not-found', 'invalid-player');
    const count = (s.get('playerCount') as number) - 1;
    tx.delete(playerRef);
    tx.update(sessionRef, {
      memberUids: FieldValue.arrayRemove(target), bannedUids: FieldValue.arrayUnion(target), playerCount: count,
      updatedAt: Timestamp.fromMillis(nowOf(ctx)), version: FieldValue.increment(1),
    });
    return { playerCount: count };
  });
}
