// Motor do jogo. O estado só muda aqui, dentro de transações do Firestore, e sempre pela hora do servidor:
// respostas fora de tempo ou repetidas são recusadas, e a pontuação de cada ronda é calculada uma única vez
// (a transação só pontua se a ronda ainda estiver na fase de resposta).
//
// Vista pública (documento da sala, campo `round`): número da ronda, fase, tema, pergunta e opções (só quando
// chega a vez), prazo, e quem já respondeu (sem dizer o quê). A resposta certa e as respostas de cada jogador
// ficam em `secret/` e `actions/`, que ninguém consegue ler, até o servidor as revelar.
import { FieldValue, type DocumentReference, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { COL, GAME, MIN_PLAYERS, PLAYABLE_MODES, type GameState, type Lang, type Mode } from './config.js';
import { prepareRounds, scoreRound, type Bet, type PlayerAction, type PreparedRound } from './engine.js';
import type { Ctx } from './rooms.js';
import { GameError, checkSessionId } from './validation.js';

export type Phase = 'countdown' | 'bet' | 'answer' | 'reveal' | 'over';

interface PublicRound {
  n: number; total: number; phase: Phase; deadline: number; startedAt: number; answered: string[];
  kind?: 'normal' | 'vai'; cat?: string; q?: string; options?: string[];
  reveal?: { correct: number; fastest: string | null; players: Record<string, unknown> };
}

const nowOf = (ctx: Ctx) => (ctx.now ? ctx.now() : Date.now());
const randOf = (ctx: Ctx) => ctx.rand ?? Math.random;

function uidOf(ctx: Ctx): string {
  if (!ctx.uid) throw new GameError('unauthenticated', 'unauthenticated');
  return ctx.uid;
}

async function member(tx: Transaction, ctx: Ctx, sessionId: string, uid: string) {
  const sessionRef = ctx.db.collection(COL.sessions).doc(sessionId);
  const s = await tx.get(sessionRef);
  if (!s.exists || !(s.get('memberUids') as string[]).includes(uid)) throw new GameError('permission-denied', 'not-member');
  return { sessionRef, s };
}

const secretGame = (sessionRef: DocumentReference) => sessionRef.collection('secret').doc('game');
const actionRef = (sessionRef: DocumentReference, n: number, uid: string) => sessionRef.collection('actions').doc(`${n}_${uid}`);

/** Tudo o que uma mudança de fase pode precisar de ler (numa transação, as leituras vêm antes das escritas). */
async function readAll(tx: Transaction, sessionRef: DocumentReference, n: number) {
  const [game, players, actions] = await Promise.all([
    tx.get(secretGame(sessionRef)),
    tx.get(sessionRef.collection('players')),
    tx.get(sessionRef.collection('actions').where('n', '==', n)),
  ]);
  const byUid: Record<string, PlayerAction> = {};
  for (const d of actions.docs) byUid[d.get('uid') as string] = d.data() as PlayerAction;
  return { rounds: ((game.get('rounds') as PreparedRound[] | undefined) ?? []), players: players.docs, actions: byUid };
}
type Loaded = Awaited<ReturnType<typeof readAll>>;

const connected = (players: DocumentSnapshot[]) => players.filter((p) => p.get('connected') !== false).map((p) => p.id);

// ---------- mudanças de fase (só escrevem) ----------

function beginRound(tx: Transaction, sessionRef: DocumentReference, n: number, loaded: Loaded, t: number) {
  const prepared = loaded.rounds[n - 1];
  const base = { n, total: loaded.rounds.length, kind: prepared.kind, cat: prepared.cat, startedAt: t, answered: [] as string[] };
  const round: PublicRound = prepared.kind === 'vai'
    // VAI ou RACHA: primeiro só se vê o tema; a pergunta aparece depois de todos escolherem
    ? { ...base, phase: 'bet', deadline: t + GAME.betMs }
    : { ...base, phase: 'answer', q: prepared.q, options: prepared.options, deadline: t + GAME.answerMs };
  tx.update(sessionRef, { state: 'PLAYING' satisfies GameState, round, updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1) });
}

function openQuestion(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number, bets: Record<string, PlayerAction>) {
  const prepared = loaded.rounds[r.n - 1];
  const anyVai = Object.values(bets).some((a) => a.bet === 'vai');
  const round: PublicRound = {
    n: r.n, total: r.total, kind: 'vai', cat: prepared.cat, phase: 'answer', q: prepared.q, options: prepared.options,
    // se todos jogaram pelo seguro ninguém responde: a pergunta fica só uns segundos no ecrã
    startedAt: t, deadline: t + (anyVai ? GAME.answerMs : GAME.revealMs / 2), answered: [],
  };
  tx.update(sessionRef, { round, updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1) });
}

function reveal(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number, actions: Record<string, PlayerAction>) {
  const prepared = loaded.rounds[r.n - 1];
  const ids = loaded.players.map((p) => p.id);
  const { results, fastest } = scoreRound(prepared.kind, prepared.correct, ids, actions);
  for (const p of loaded.players) {
    const res = results[p.id];
    const played = res.answer !== null; // quem jogou pelo seguro ou não respondeu não mexe na sequência
    const streak = res.correct ? ((p.get('streak') as number) ?? 0) + 1 : played ? 0 : ((p.get('streak') as number) ?? 0);
    tx.update(p.ref, {
      score: ((p.get('score') as number) ?? 0) + res.delta,
      streak,
      bestStreak: Math.max((p.get('bestStreak') as number) ?? 0, streak),
      lastDelta: res.delta,
    });
  }
  const shown = { correct: prepared.correct, fastest, players: results };
  const round: PublicRound = { ...r, phase: 'reveal', startedAt: t, deadline: t + GAME.revealMs, reveal: shown };
  tx.set(sessionRef.collection('rounds').doc(String(r.n)), { n: r.n, kind: prepared.kind, cat: prepared.cat, q: prepared.q, options: prepared.options, ...shown });
  tx.update(sessionRef, { state: 'RESULTS' satisfies GameState, round, updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1) });
}

function finish(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, t: number) {
  tx.update(sessionRef, {
    state: 'FINISHED' satisfies GameState, round: { n: r.n, total: r.total, phase: 'over', deadline: t, startedAt: t, answered: [] },
    finishedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
  });
}

/** Passa à fase seguinte. Quem chama já leu tudo e já confirmou que é a hora. */
function next(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number) {
  switch (r.phase) {
    case 'countdown': beginRound(tx, sessionRef, 1, loaded, t); return;
    case 'bet': openQuestion(tx, sessionRef, r, loaded, t, loaded.actions); return;
    case 'answer': reveal(tx, sessionRef, r, loaded, t, loaded.actions); return;
    case 'reveal': if (r.n >= r.total) finish(tx, sessionRef, r, t); else beginRound(tx, sessionRef, r.n + 1, loaded, t); return;
    case 'over': return;
  }
}

// ---------- ações ----------

/** O anfitrião começa o jogo: só na sala de espera e com pelo menos 4 jogadores. */
export async function startGame(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    if (s.get('state') !== 'WAITING') throw new GameError('failed-precondition', 'bad-state');
    if ((s.get('playerCount') as number) < MIN_PLAYERS) throw new GameError('failed-precondition', 'not-enough-players');
    if (!(s.get('modes') as Mode[]).some((m) => PLAYABLE_MODES.includes(m))) throw new GameError('failed-precondition', 'modes-not-ready');
    const players = await tx.get(sessionRef.collection('players'));
    const t = nowOf(ctx);
    const rounds = prepareRounds(s.get('lang') as Lang, s.get('adultContent') === true, GAME.rounds, randOf(ctx));
    for (const p of players.docs) tx.update(p.ref, { score: 0, streak: 0, bestStreak: 0, lastDelta: 0 });
    tx.set(secretGame(sessionRef), { rounds });
    tx.update(sessionRef, {
      state: 'STARTING' satisfies GameState,
      round: { n: 0, total: rounds.length, phase: 'countdown', startedAt: t, deadline: t + GAME.countdownMs, answered: [] },
      startedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
    });
    return { state: 'STARTING' };
  });
}

/**
 * Avançar quando o tempo acaba. Não há temporizadores no servidor: qualquer telemóvel da sala pede para avançar
 * quando vê o prazo passar, e o servidor só aceita se o prazo passou mesmo e se a fase ainda é a que o telemóvel
 * julga (pedidos repetidos ou atrasados não fazem nada).
 */
export async function advance(ctx: Ctx, input: { sessionId: unknown; n: unknown; phase: unknown }): Promise<{ advanced: boolean }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
    const state = s.get('state') as GameState;
    const r = s.get('round') as PublicRound | undefined;
    if (!r || !['STARTING', 'PLAYING', 'RESULTS'].includes(state)) return { advanced: false };
    if (r.n !== input?.n || r.phase !== input?.phase) return { advanced: false };
    const t = nowOf(ctx);
    if (t < r.deadline) throw new GameError('failed-precondition', 'too-early');
    const loaded = await readAll(tx, sessionRef, r.n);
    next(tx, sessionRef, r, loaded, t);
    return { advanced: true };
  });
}

/** Lê a ronda em curso e confirma que este jogador ainda pode agir nela. */
async function openRound(tx: Transaction, ctx: Ctx, sessionId: string, uid: string, n: unknown, phase: Phase) {
  const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
  const r = s.get('round') as PublicRound | undefined;
  if (s.get('state') !== 'PLAYING' || !r || r.phase !== phase || r.n !== n) throw new GameError('failed-precondition', 'bad-state');
  const t = nowOf(ctx);
  if (t > r.deadline) throw new GameError('failed-precondition', 'too-late');
  const loaded = await readAll(tx, sessionRef, r.n);
  if (!loaded.players.some((p) => p.id === uid)) throw new GameError('permission-denied', 'not-member');
  return { sessionRef, r, t, loaded };
}

/** Escolha secreta VAI ou RACHA. Só se revela com os resultados da ronda. */
export async function submitBet(ctx: Ctx, input: { sessionId: unknown; n: unknown; bet: unknown }): Promise<{ accepted: true }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  if (input?.bet !== 'vai' && input?.bet !== 'racha') throw new GameError('invalid-argument', 'invalid-answer');
  const bet: Bet = input.bet;
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, r, t, loaded } = await openRound(tx, ctx, sessionId, uid, input?.n, 'bet');
    if (loaded.actions[uid]?.bet) throw new GameError('already-exists', 'already-answered');
    const actions = { ...loaded.actions, [uid]: { bet } };
    tx.set(actionRef(sessionRef, r.n, uid), { n: r.n, uid, bet });
    tx.set(sessionRef.collection('private').doc(uid), { n: r.n, bet, answer: null });
    if (connected(loaded.players).every((id) => actions[id]?.bet)) {
      openQuestion(tx, sessionRef, r, loaded, t, actions); // já escolheram todos: não se espera pelo relógio
    } else {
      tx.update(sessionRef, { 'round.answered': FieldValue.arrayUnion(uid), updatedAt: FieldValue.serverTimestamp() });
    }
    return { accepted: true as const };
  });
}

/** Resposta à pergunta (0 a 3). Uma por jogador e por ronda, dentro do prazo. */
export async function submitAnswer(ctx: Ctx, input: { sessionId: unknown; n: unknown; answer: unknown }): Promise<{ accepted: true }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  const answer = input?.answer;
  if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer > 3) throw new GameError('invalid-argument', 'invalid-answer');
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, r, t, loaded } = await openRound(tx, ctx, sessionId, uid, input?.n, 'answer');
    const mine = loaded.actions[uid];
    if (typeof mine?.answer === 'number') throw new GameError('already-exists', 'already-answered');
    const isVai = r.kind === 'vai';
    if (isVai && mine?.bet !== 'vai') throw new GameError('failed-precondition', 'not-your-turn'); // quem jogou pelo seguro só assiste
    const action: PlayerAction = { ...mine, answer, answerMs: t - r.startedAt };
    const actions = { ...loaded.actions, [uid]: action };
    tx.set(actionRef(sessionRef, r.n, uid), { n: r.n, uid, ...action });
    tx.set(sessionRef.collection('private').doc(uid), { n: r.n, bet: mine?.bet ?? null, answer });
    const expected = connected(loaded.players).filter((id) => !isVai || actions[id]?.bet === 'vai');
    if (expected.every((id) => typeof actions[id]?.answer === 'number')) {
      reveal(tx, sessionRef, { ...r, answered: [...r.answered, uid] }, loaded, t, actions);
    } else {
      tx.update(sessionRef, { 'round.answered': FieldValue.arrayUnion(uid), updatedAt: FieldValue.serverTimestamp() });
    }
    return { accepted: true as const };
  });
}

/** O anfitrião pausa o jogo: o relógio para e guarda-se o tempo que faltava. */
export async function pauseGame(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    const state = s.get('state') as GameState;
    const r = s.get('round') as PublicRound | undefined;
    if (!r || !['STARTING', 'PLAYING', 'RESULTS'].includes(state)) throw new GameError('failed-precondition', 'bad-state');
    const t = nowOf(ctx);
    tx.update(sessionRef, {
      state: 'PAUSED' satisfies GameState, paused: { state, remaining: Math.max(0, r.deadline - t), elapsed: t - r.startedAt },
      updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
    });
    return { state: 'PAUSED' };
  });
}

export async function resumeGame(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    const paused = s.get('paused') as { state: GameState; remaining: number; elapsed: number } | undefined;
    if (s.get('state') !== 'PAUSED' || !paused) throw new GameError('failed-precondition', 'bad-state');
    const t = nowOf(ctx);
    tx.update(sessionRef, {
      state: paused.state, paused: FieldValue.delete(),
      // o prazo e o início da fase andam para a frente o tempo que a pausa durou (o bónus de velocidade fica justo)
      'round.deadline': t + paused.remaining, 'round.startedAt': t - paused.elapsed,
      updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
    });
    return { state: paused.state };
  });
}

/** Depois do fim, o anfitrião leva toda a gente de volta à sala de espera para outro jogo (pontos a zero). */
export async function playAgain(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    if (s.get('state') !== 'FINISHED') throw new GameError('failed-precondition', 'bad-state');
    const players = await tx.get(sessionRef.collection('players'));
    // quem saiu a meio do jogo já não volta para a sala de espera: o lugar fica livre para outra pessoa
    const gone = players.docs.filter((p) => p.get('connected') === false && p.id !== uid);
    for (const p of players.docs) {
      if (gone.includes(p)) tx.delete(p.ref);
      else tx.update(p.ref, { score: 0, streak: 0, bestStreak: 0, lastDelta: 0 });
    }
    tx.delete(secretGame(sessionRef));
    tx.update(sessionRef, {
      state: 'WAITING' satisfies GameState, round: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
      ...(gone.length ? { memberUids: FieldValue.arrayRemove(...gone.map((p) => p.id)), playerCount: players.size - gone.length } : {}),
    });
    return { state: 'WAITING' };
  });
}
