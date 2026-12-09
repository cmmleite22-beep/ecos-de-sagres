// Salas: criar, entrar, sair, iniciar. Cada operação corre numa transação do Firestore, por isso duas entradas
// ao mesmo tempo nunca passam do limite de jogadores e um PIN nunca serve duas salas.
// As funções recebem a base de dados e o relógio, para se poderem testar contra o emulador.
import { randomInt } from 'node:crypto';
import { FieldValue, Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import {
  CLEANUP_BATCH, COL, JOIN_MAX_ATTEMPTS, JOIN_WINDOW_MS, MIN_PLAYERS, ROOM_TTL_MS, type GameState,
} from './config.js';
import {
  GameError, checkAvatar, checkLang, checkMaxPlayers, checkModes, checkPin, checkSessionId, cleanName, nameKey, randomPin,
} from './validation.js';

export interface Ctx {
  db: Firestore;
  uid: string | undefined;
  now?: () => number;
}

function requireUid(ctx: Ctx): string {
  if (!ctx.uid) throw new GameError('unauthenticated', 'unauthenticated');
  return ctx.uid;
}

const nowOf = (ctx: Ctx) => (ctx.now ? ctx.now() : Date.now());

/** Dados de um jogador tal como ficam visíveis para a sala e para a TV. */
function newPlayer(uid: string, name: string, avatar: string, seat: number, isHost: boolean, t: Timestamp) {
  return {
    uid, name, nameKey: nameKey(name), avatar, seat, isHost,
    connected: true, joinedAt: t, lastSeen: t,
    score: 0, streak: 0, bestStreak: 0, challengesDone: 0, votesWon: 0,
  };
}

export interface CreateRoomInput { lang: unknown; modes: unknown; maxPlayers: unknown; adultContent: unknown; name: unknown; avatar: unknown }

export async function createRoom(ctx: Ctx, input: CreateRoomInput): Promise<{ sessionId: string; pin: string }> {
  const uid = requireUid(ctx);
  const lang = checkLang(input?.lang);
  const modes = checkModes(input?.modes);
  const maxPlayers = checkMaxPlayers(input?.maxPlayers);
  const adultContent = input?.adultContent === true;
  const name = cleanName(input?.name);
  const avatar = checkAvatar(input?.avatar);
  const { db } = ctx;

  await cleanupOldRooms(ctx).catch(() => undefined); // nunca impede a criação

  const sessionRef = db.collection(COL.sessions).doc();
  for (let attempt = 0; attempt < 12; attempt++) {
    const pin = randomPin(() => randomInt(0, 1_000_000) / 1_000_000);
    const pinRef = db.collection(COL.pins).doc(pin);
    const ok = await db.runTransaction(async (tx) => {
      const pinSnap = await tx.get(pinRef);
      const t = nowOf(ctx);
      if (pinSnap.exists && (pinSnap.get('expiresAt') as Timestamp).toMillis() > t) return false; // PIN em uso
      const ts = Timestamp.fromMillis(t);
      const expiresAt = Timestamp.fromMillis(t + ROOM_TTL_MS);
      tx.set(pinRef, { sessionId: sessionRef.id, expiresAt });
      tx.set(sessionRef, {
        pin, state: 'WAITING' satisfies GameState, hostUid: uid, lang, modes, maxPlayers, adultContent,
        memberUids: [uid], tvUids: [], playerCount: 1, nextSeat: 1,
        round: 0, createdAt: ts, updatedAt: ts, expiresAt, version: 1,
      });
      tx.set(sessionRef.collection('players').doc(uid), newPlayer(uid, name, avatar, 0, true, ts));
      return true;
    });
    if (ok) return { sessionId: sessionRef.id, pin };
  }
  throw new GameError('resource-exhausted', 'pin-exhausted');
}

/** Conta tentativas de entrada por utilizador; mais de 10 por minuto são recusadas. */
async function countJoinAttempt(ctx: Ctx, uid: string): Promise<void> {
  const ref = ctx.db.collection(COL.users).doc(uid);
  const allowed = await ctx.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const t = nowOf(ctx);
    const start = snap.exists ? (snap.get('joinWindowStart') as number) : 0;
    const attempts = snap.exists ? (snap.get('joinAttempts') as number) : 0;
    if (t - start > JOIN_WINDOW_MS) {
      tx.set(ref, { joinWindowStart: t, joinAttempts: 1 }, { merge: true });
      return true;
    }
    if (attempts >= JOIN_MAX_ATTEMPTS) return false;
    tx.set(ref, { joinAttempts: attempts + 1 }, { merge: true });
    return true;
  });
  if (!allowed) throw new GameError('resource-exhausted', 'too-many-attempts');
}

export interface JoinRoomInput { pin: unknown; name: unknown; avatar: unknown }

export async function joinRoom(ctx: Ctx, input: JoinRoomInput): Promise<{ sessionId: string; rejoined: boolean }> {
  const uid = requireUid(ctx);
  const pin = checkPin(input?.pin);
  const { db } = ctx;
  await countJoinAttempt(ctx, uid);

  const pinRef = db.collection(COL.pins).doc(pin);
  return db.runTransaction(async (tx) => {
    const pinSnap = await tx.get(pinRef);
    const t = nowOf(ctx);
    if (!pinSnap.exists || (pinSnap.get('expiresAt') as Timestamp).toMillis() <= t) throw new GameError('not-found', 'pin-not-found');
    const sessionRef = db.collection(COL.sessions).doc(pinSnap.get('sessionId') as string);
    const s = await tx.get(sessionRef);
    if (!s.exists) throw new GameError('not-found', 'pin-not-found');
    const state = s.get('state') as GameState;
    if (state === 'CANCELLED' || state === 'FINISHED') throw new GameError('not-found', 'pin-not-found');
    const members = s.get('memberUids') as string[];
    const playerRef = sessionRef.collection('players').doc(uid);
    const ts = Timestamp.fromMillis(t);

    if (members.includes(uid)) {
      // o mesmo telemóvel volta à sala (app fechada, Wi-Fi perdido): mantém pontos e lugar
      tx.update(playerRef, { connected: true, lastSeen: ts });
      tx.update(sessionRef, { updatedAt: ts });
      return { sessionId: sessionRef.id, rejoined: true };
    }

    // validar nome e avatar só para quem é novo: quem volta não precisa de os reenviar
    const name = cleanName(input?.name);
    const avatar = checkAvatar(input?.avatar);
    if (state !== 'WAITING') throw new GameError('failed-precondition', 'game-started');
    if ((s.get('playerCount') as number) >= (s.get('maxPlayers') as number)) throw new GameError('resource-exhausted', 'room-full');
    const others = await tx.get(sessionRef.collection('players').where('nameKey', '==', nameKey(name)).limit(1));
    if (!others.empty) throw new GameError('already-exists', 'name-taken');

    const seat = s.get('nextSeat') as number;
    tx.set(playerRef, newPlayer(uid, name, avatar, seat, false, ts));
    tx.update(sessionRef, {
      memberUids: FieldValue.arrayUnion(uid),
      playerCount: FieldValue.increment(1),
      nextSeat: seat + 1,
      updatedAt: ts,
      version: FieldValue.increment(1),
    });
    return { sessionId: sessionRef.id, rejoined: false };
  });
}

async function readMember(tx: Transaction, ctx: Ctx, sessionId: string, uid: string) {
  const sessionRef = ctx.db.collection(COL.sessions).doc(sessionId);
  const s = await tx.get(sessionRef);
  if (!s.exists || !(s.get('memberUids') as string[]).includes(uid)) throw new GameError('permission-denied', 'not-member');
  return { sessionRef, s };
}

/**
 * Sair da sala. Na sala de espera o jogador sai mesmo (e se for o anfitrião, o papel passa a quem entrou a seguir;
 * se não sobrar ninguém, a sala é cancelada). Com o jogo a decorrer ninguém é eliminado: fica desligado e mantém os pontos.
 */
export async function leaveRoom(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = requireUid(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  const { db } = ctx;
  return db.runTransaction(async (tx) => {
    const { sessionRef, s } = await readMember(tx, ctx, sessionId, uid);
    const state = s.get('state') as GameState;
    const ts = Timestamp.fromMillis(nowOf(ctx));
    const playerRef = sessionRef.collection('players').doc(uid);

    if (state !== 'WAITING') {
      tx.update(playerRef, { connected: false, lastSeen: ts });
      tx.update(sessionRef, { updatedAt: ts });
      return { state };
    }

    const isHost = s.get('hostUid') === uid;
    let newHost: string | null = null;
    if (isHost) {
      const rest = await tx.get(sessionRef.collection('players').orderBy('seat').limit(2));
      newHost = rest.docs.map((d) => d.id).find((id) => id !== uid) ?? null;
    }
    tx.delete(playerRef);
    if (isHost && !newHost) {
      tx.update(sessionRef, {
        state: 'CANCELLED' satisfies GameState, memberUids: [], playerCount: 0, updatedAt: ts, version: FieldValue.increment(1),
      });
      tx.delete(db.collection(COL.pins).doc(s.get('pin') as string));
      return { state: 'CANCELLED' };
    }
    const update: Record<string, unknown> = {
      memberUids: FieldValue.arrayRemove(uid), playerCount: FieldValue.increment(-1), updatedAt: ts, version: FieldValue.increment(1),
    };
    if (newHost) {
      update.hostUid = newHost;
      tx.update(sessionRef.collection('players').doc(newHost), { isHost: true });
    }
    tx.update(sessionRef, update);
    return { state };
  });
}

/** O anfitrião começa o jogo: só na sala de espera e com pelo menos 4 jogadores. O motor (fase 3) continua daqui. */
export async function startGame(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = requireUid(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await readMember(tx, ctx, sessionId, uid);
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    if (s.get('state') !== 'WAITING') throw new GameError('failed-precondition', 'bad-state');
    if ((s.get('playerCount') as number) < MIN_PLAYERS) throw new GameError('failed-precondition', 'not-enough-players');
    const ts = Timestamp.fromMillis(nowOf(ctx));
    tx.update(sessionRef, { state: 'STARTING' satisfies GameState, startedAt: ts, updatedAt: ts, version: FieldValue.increment(1) });
    return { state: 'STARTING' };
  });
}

/** Apaga salas que já expiraram (com jogadores e subcoleções) e os respetivos PINs. */
export async function cleanupOldRooms(ctx: Ctx): Promise<number> {
  const { db } = ctx;
  const old = await db.collection(COL.sessions)
    .where('expiresAt', '<', Timestamp.fromMillis(nowOf(ctx)))
    .limit(CLEANUP_BATCH)
    .get();
  for (const doc of old.docs) {
    const pin = doc.get('pin') as string | undefined;
    if (pin) {
      const pinRef = db.collection(COL.pins).doc(pin);
      await db.runTransaction(async (tx) => {
        const p = await tx.get(pinRef);
        if (p.exists && p.get('sessionId') === doc.id) tx.delete(pinRef); // o PIN pode já ser de outra sala
      });
    }
    await db.recursiveDelete(doc.ref);
  }
  return old.size;
}
