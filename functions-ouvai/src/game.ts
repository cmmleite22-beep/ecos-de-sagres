// Motor do jogo. O estado só muda aqui, dentro de transações do Firestore, e sempre pela hora do servidor:
// respostas fora de tempo ou repetidas são recusadas, e a pontuação de cada ronda é calculada uma única vez
// (a transação só pontua se a ronda ainda estiver na fase de resposta).
//
// Vista pública (documento da sala, campo `round`): número da ronda, fase, tema, pergunta e opções (só quando
// chega a vez), prazo, e quem já respondeu (sem dizer o quê). A resposta certa e as respostas de cada jogador
// ficam em `secret/` e `actions/`, que ninguém consegue ler, até o servidor as revelar.
import { loadLibraryWithin } from './library.js';
import { loadScoring, parseScoring, publicPoints } from './settings.js';
import { FieldValue, type DocumentReference, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { COL, GAME, PLAYABLE_MODES, minPlayersFor, modesFor, type GameState, type Lang, type Mode } from './config.js';
import { sweep } from './presence.js';
import { awardsFor, prepareGame, teamStandings, scoreBluff, scoreChallenge, scoreRound, scoreWho, type Bet, type PlayerAction, type PlayerResult, type PlayerStats, type PreparedRound } from './engine.js';

const ZERO_STATS = { vaiWins: 0, challengesDone: 0, fooled: 0, caught: 0 };
import type { Ctx } from './rooms.js';
import { readAccess } from './access.js';
import { GameError, checkSessionId } from './validation.js';

export type Phase = 'countdown' | 'bet' | 'answer' | 'show' | 'tell' | 'vote' | 'reveal' | 'over';

interface PublicRound {
  n: number; total: number; phase: Phase; deadline: number; startedAt: number; answered: string[];
  /** Modo da ronda; quem atua (desafio e bluff); tema ou tipo; texto da pergunta, desafio ou afirmação quando já se pode ver. */
  mode?: Mode; actor?: string | null;
  kind?: 'normal' | 'vai'; cat?: string; q?: string; options?: string[];
  /** Nome do tema na língua da sala; desafio em grupo. */
  catName?: string; group?: boolean;
  reveal?: Record<string, unknown>;
}

/** Tema da ronda como vai para o ecrã: código, nome na língua da sala e se é um desafio em grupo. */
const catOf = (p: PreparedRound) => ({ cat: p.cat, ...(p.catName ? { catName: p.catName } : {}), ...(p.group ? { group: true } : {}) });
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
const secretUsed = (sessionRef: DocumentReference) => sessionRef.collection('secret').doc('used');
const actionRef = (sessionRef: DocumentReference, n: number, uid: string) => sessionRef.collection('actions').doc(`${n}_${uid}`);
const privateRef = (sessionRef: DocumentReference, uid: string) => sessionRef.collection('private').doc(uid);

/** Tudo o que uma mudança de fase pode precisar de ler (numa transação, as leituras vêm antes das escritas). */
async function readAll(tx: Transaction, sessionRef: DocumentReference, n: number) {
  const [game, players, actions] = await Promise.all([
    tx.get(secretGame(sessionRef)),
    tx.get(sessionRef.collection('players')),
    tx.get(sessionRef.collection('actions').where('n', '==', n)),
  ]);
  const byUid: Record<string, PlayerAction> = {};
  for (const d of actions.docs) byUid[d.get('uid') as string] = d.data() as PlayerAction;
  return { rounds: ((game.get('rounds') as PreparedRound[] | undefined) ?? []), scoring: parseScoring(game.get('scoring')), players: players.docs, actions: byUid };
}
type Loaded = Awaited<ReturnType<typeof readAll>>;
type Actions = Record<string, PlayerAction>;

const connected = (players: DocumentSnapshot[]) => players.filter((p) => p.get('connected') !== false).map((p) => p.id);
const modeOf = (r: { mode?: Mode }): Mode => r.mode ?? 'quiz';
/** Quem vota numa ronda: no desafio e no bluff todos menos quem atua; no «Quem É Que…?» todos. */
const voters = (r: PublicRound, players: DocumentSnapshot[]) => connected(players).filter((id) => modeOf(r) === 'who' || id !== r.actor);

// ---------- mudanças de fase (só escrevem) ----------

function write(tx: Transaction, sessionRef: DocumentReference, state: GameState, round: PublicRound) {
  tx.update(sessionRef, { state, round, updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1) });
}

function beginRound(tx: Transaction, sessionRef: DocumentReference, n: number, loaded: Loaded, t: number) {
  const prepared = loaded.rounds[n - 1];
  const mode = modeOf(prepared);
  const base = { n, total: loaded.rounds.length, mode, kind: prepared.kind, ...catOf(prepared), startedAt: t, answered: [] as string[] };
  if (mode === 'quiz') {
    write(tx, sessionRef, 'PLAYING', prepared.kind === 'vai'
      // VAI ou RACHA: primeiro só se vê o tema; a pergunta aparece depois de todos escolherem
      ? { ...base, phase: 'bet', deadline: t + GAME.betMs }
      : { ...base, phase: 'answer', q: prepared.q, options: prepared.options, deadline: t + GAME.answerMs });
    return;
  }
  if (mode === 'who') {
    write(tx, sessionRef, 'VOTING', { ...base, phase: 'vote', q: prepared.q, deadline: t + GAME.whoMs });
    return;
  }
  // desafio e bluff: atua um jogador de cada vez, rodando pelos lugares de quem está ligado
  const seats = loaded.players.filter((p) => p.get('connected') !== false).sort((a, b) => (a.get('seat') as number) - (b.get('seat') as number));
  const actor = seats.length ? seats[(prepared.turn ?? 0) % seats.length].id : null;
  if (mode === 'challenges') {
    write(tx, sessionRef, 'PLAYING', prepared.kind === 'vai'
      // VAI ou RACHA: quem atua só vê o tipo de desafio e decide se arrisca
      ? { ...base, actor, phase: 'bet', deadline: t + GAME.betMs }
      : { ...base, actor, phase: 'show', q: prepared.q, deadline: t + GAME.showMs });
    return;
  }
  // bluff: só quem apresenta recebe a afirmação (e fica a saber se é verdade); os outros só a veem na votação
  if (actor) tx.set(privateRef(sessionRef, actor), { n, bet: null, answer: null, vote: null, text: prepared.q, truth: prepared.truth === true });
  write(tx, sessionRef, 'PLAYING', { ...base, actor, phase: 'tell', deadline: t + GAME.tellMs });
}

function openQuestion(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number, bets: Actions) {
  const prepared = loaded.rounds[r.n - 1];
  const anyVai = Object.values(bets).some((a) => a.bet === 'vai');
  write(tx, sessionRef, 'PLAYING', {
    n: r.n, total: r.total, mode: 'quiz', kind: 'vai', ...catOf(prepared), phase: 'answer', q: prepared.q, options: prepared.options,
    // se todos jogaram pelo seguro ninguém responde: a pergunta fica só uns segundos no ecrã
    startedAt: t, deadline: t + (anyVai ? GAME.answerMs : GAME.revealMs / 2), answered: [],
  });
}

/** Desafio VAI ou RACHA: depois da escolha, ou se atua (VAI) ou se passa logo aos resultados (RACHA). */
function afterChallengeBet(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number, actions: Actions) {
  const prepared = loaded.rounds[r.n - 1];
  if (r.actor && actions[r.actor]?.bet === 'vai') {
    write(tx, sessionRef, 'PLAYING', { ...r, phase: 'show', q: prepared.q, startedAt: t, deadline: t + GAME.showMs, answered: [] });
  } else {
    reveal(tx, sessionRef, r, loaded, t, actions);
  }
}

/** Acabou a atuação (desafio) ou a apresentação (bluff): os outros votam. No bluff a afirmação passa a ver-se na TV. */
function openVote(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number) {
  const prepared = loaded.rounds[r.n - 1];
  write(tx, sessionRef, 'VOTING', { ...r, phase: 'vote', q: prepared.q, startedAt: t, deadline: t + GAME.voteMs, answered: [] });
}

/** Revela a ronda e dá os pontos. Corre uma única vez por ronda, dentro da transação que muda a fase. */
function reveal(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number, actions: Actions) {
  const prepared = loaded.rounds[r.n - 1];
  const mode = modeOf(prepared);
  const ids = loaded.players.map((p) => p.id);
  const actor = r.actor ?? null;
  let results: Record<string, PlayerResult>;
  let shown: Record<string, unknown>;
  if (mode === 'quiz') {
    const scored = scoreRound(prepared.kind, prepared.correct ?? 0, ids, actions, loaded.scoring);
    results = scored.results;
    shown = { correct: prepared.correct ?? 0, fastest: scored.fastest };
  } else if (mode === 'challenges') {
    const { results: res, ...rest } = scoreChallenge(prepared.kind, actor, ids, actions, loaded.scoring);
    results = res;
    shown = rest;
  } else if (mode === 'bluff') {
    const { results: res, ...rest } = scoreBluff(prepared.truth === true, actor, ids, actions, loaded.scoring);
    results = res;
    shown = { ...rest, truth: prepared.truth === true, why: prepared.why ?? '' };
  } else {
    const { results: res, ...rest } = scoreWho(ids, actions, loaded.scoring);
    results = res;
    shown = rest;
  }
  for (const p of loaded.players) {
    const res = results[p.id];
    const update: Record<string, unknown> = { score: ((p.get('score') as number) ?? 0) + res.delta, lastDelta: res.delta };
    if (mode === 'quiz') {
      const played = res.answer !== null; // quem jogou pelo seguro ou não respondeu não mexe na sequência
      const streak = res.correct ? ((p.get('streak') as number) ?? 0) + 1 : played ? 0 : ((p.get('streak') as number) ?? 0);
      update.streak = streak;
      update.bestStreak = Math.max((p.get('bestStreak') as number) ?? 0, streak);
      if (prepared.kind === 'vai' && res.bet === 'vai' && res.correct) update.vaiWins = FieldValue.increment(1);
    } else if (mode === 'challenges' && p.id === actor && res.correct) {
      update.challengesDone = FieldValue.increment(1);
    } else if (mode === 'bluff') {
      if (p.id === actor) { if (shown.fooled) update.fooled = FieldValue.increment(shown.fooled as number); }
      else if (res.correct) update.caught = FieldValue.increment(1);
    }
    tx.update(p.ref, update);
  }
  shown = { ...shown, players: results };
  // um desafio que ninguém fez (RACHA) não se mostra: pode voltar a sair noutro jogo
  const text = mode === 'challenges' && shown.skipped === true ? {} : { q: prepared.q };
  const round: PublicRound = { ...r, ...text, phase: 'reveal', startedAt: t, deadline: t + GAME.revealMs, reveal: shown };
  tx.set(sessionRef.collection('rounds').doc(String(r.n)), {
    n: r.n, mode, kind: prepared.kind, ...catOf(prepared), actor, ...text, ...(prepared.options ? { options: prepared.options } : {}), ...shown,
  });
  write(tx, sessionRef, 'RESULTS', round);
}

function finish(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number) {
  const awards = awardsFor(loaded.players.map((p) => ({ id: p.id, stats: p.data() as Partial<PlayerStats> })));
  // equipas: só quando os jogadores têm o campo «team» (preparado para uma versão futura)
  const teams = teamStandings(loaded.players.map((p) => ({ id: p.id, team: p.get('team'), score: p.get('score') })));
  tx.update(sessionRef, {
    state: 'FINISHED' satisfies GameState, awards, ...(teams ? { teams } : {}), round: { n: r.n, total: r.total, phase: 'over', deadline: t, startedAt: t, answered: [] },
    finishedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
  });
}

/** Passa à fase seguinte. Quem chama já leu tudo e já confirmou que é a hora. */
function next(tx: Transaction, sessionRef: DocumentReference, r: PublicRound, loaded: Loaded, t: number) {
  switch (r.phase) {
    case 'countdown': beginRound(tx, sessionRef, 1, loaded, t); return;
    case 'bet': if (modeOf(r) === 'challenges') afterChallengeBet(tx, sessionRef, r, loaded, t, loaded.actions); else openQuestion(tx, sessionRef, r, loaded, t, loaded.actions); return;
    case 'answer': reveal(tx, sessionRef, r, loaded, t, loaded.actions); return;
    case 'show': case 'tell': openVote(tx, sessionRef, r, loaded, t); return;
    case 'vote': reveal(tx, sessionRef, r, loaded, t, loaded.actions); return;
    case 'reveal': if (r.n >= r.total) finish(tx, sessionRef, r, loaded, t); else beginRound(tx, sessionRef, r.n + 1, loaded, t); return;
    case 'over': return;
  }
}

// ---------- ações ----------

/**
 * O anfitrião começa o jogo, só na sala de espera. Com quiz ou desafios bastam 2 jogadores;
 * abaixo de 4 o bluff e a votação ficam de fora deste jogo (voltam quando a sala tiver 4).
 */
/** Tempo máximo à espera dos conteúdos do Firestore ao começar (o prazo do pedido é maior: ver index.ts). */
const LIBRARY_BUDGET_MS = 8_000;

export async function startGame(ctx: Ctx, input: { sessionId: unknown }): Promise<{ state: GameState }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  // conteúdos do Firestore (lidos antes da transação, com cache): ver library.ts
  const [lib, scoring] = await Promise.all([loadLibraryWithin(ctx.db, LIBRARY_BUDGET_MS, nowOf(ctx)), loadScoring(ctx.db, nowOf(ctx))]);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    if (s.get('state') !== 'WAITING') throw new GameError('failed-precondition', 'bad-state');
    const chosen = (s.get('modes') as Mode[]).filter((m) => PLAYABLE_MODES.includes(m));
    if (!chosen.length) throw new GameError('failed-precondition', 'modes-not-ready');
    const count = s.get('playerCount') as number;
    if (count < minPlayersFor(chosen)) throw new GameError('failed-precondition', 'not-enough-players');
    const modes = modesFor(chosen, count);
    const [players, seen, oldActions, oldPrivate] = await Promise.all([
      tx.get(sessionRef.collection('players')), tx.get(secretUsed(sessionRef)),
      tx.get(sessionRef.collection('actions')), tx.get(sessionRef.collection('private')),
    ]);
    // jogos grátis / compra: conta sempre para quem criou a sala, mesmo que o papel de anfitrião tenha passado a outro
    const { consume } = await readAccess(tx, ctx, (s.get('ownerUid') as string | undefined) ?? uid);
    consume();
    const t = nowOf(ctx);
    // a sala recorda o que já saiu («Jogar outra vez» não repete perguntas nem desafios enquanto houver novos)
    const used = ((seen.get('ids') as string[] | undefined) ?? []);
    const rounds = prepareGame(s.get('lang') as Lang, s.get('adultContent') === true, modes, randOf(ctx), new Set(used), (s.get('rounds') as number | undefined) ?? null, lib);
    tx.set(secretUsed(sessionRef), { ids: [...used, ...rounds.map((r) => r.id)].slice(-GAME.rememberUsed) });
    // as respostas e votos do jogo anterior («Jogar outra vez») usam os mesmos números de ronda: sem isto,
    // o servidor achava que toda a gente já tinha respondido
    // (e cada telemóvel mostrava a sua resposta antiga na ronda com o mesmo número)
    for (const d of [...oldActions.docs, ...oldPrivate.docs]) tx.delete(d.ref);
    for (const p of players.docs) tx.update(p.ref, { score: 0, streak: 0, bestStreak: 0, lastDelta: 0, ...ZERO_STATS });
    tx.set(secretGame(sessionRef), { rounds, scoring });
    tx.update(sessionRef, {
      state: 'STARTING' satisfies GameState, awards: FieldValue.delete(), teams: FieldValue.delete(), points: publicPoints(scoring),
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
    if (!r || !['STARTING', 'PLAYING', 'VOTING', 'RESULTS'].includes(state)) return { advanced: false };
    if (r.n !== input?.n || r.phase !== input?.phase) return { advanced: false };
    const t = nowOf(ctx);
    if (t < r.deadline) throw new GameError('failed-precondition', 'too-early');
    const loaded = await readAll(tx, sessionRef, r.n);
    // quem deixou de dar sinal fica ausente (e o anfitrião passa a outro) antes de mudar de fase
    sweep(tx, sessionRef, s, loaded.players, t, uid);
    next(tx, sessionRef, r, loaded, t);
    return { advanced: true };
  });
}

/** Lê a ronda em curso e confirma que este jogador ainda pode agir nela. */
async function openRound(tx: Transaction, ctx: Ctx, sessionId: string, uid: string, n: unknown, ...phases: Phase[]) {
  const { sessionRef, s } = await member(tx, ctx, sessionId, uid);
  const r = s.get('round') as PublicRound | undefined;
  const state = s.get('state');
  if ((state !== 'PLAYING' && state !== 'VOTING') || !r || !phases.includes(r.phase) || r.n !== n) throw new GameError('failed-precondition', 'bad-state');
  const t = nowOf(ctx);
  if (t > r.deadline) throw new GameError('failed-precondition', 'too-late');
  const loaded = await readAll(tx, sessionRef, r.n);
  if (!loaded.players.some((p) => p.id === uid)) throw new GameError('permission-denied', 'not-member');
  return { sessionRef, s, r, t, loaded };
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
    tx.set(privateRef(sessionRef, uid), { n: r.n, bet, answer: null });
    if (modeOf(r) === 'challenges') {
      // no desafio só escolhe quem vai atuar, e a escolha vê-se logo (é ela que decide se há atuação)
      if (r.actor !== uid) throw new GameError('failed-precondition', 'not-your-turn');
      afterChallengeBet(tx, sessionRef, r, loaded, t, actions);
      return { accepted: true as const };
    }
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
    tx.set(privateRef(sessionRef, uid), { n: r.n, bet: mine?.bet ?? null, answer });
    const expected = connected(loaded.players).filter((id) => !isVai || actions[id]?.bet === 'vai');
    if (expected.every((id) => typeof actions[id]?.answer === 'number')) {
      reveal(tx, sessionRef, { ...r, answered: [...r.answered, uid] }, loaded, t, actions);
    } else {
      tx.update(sessionRef, { 'round.answered': FieldValue.arrayUnion(uid), updatedAt: FieldValue.serverTimestamp() });
    }
    return { accepted: true as const };
  });
}

/**
 * Voto secreto. No desafio e no bluff vota-se 'yes' ou 'no' (cumpriu ou não; verdade ou papo) e quem atua não vota;
 * no «Quem É Que…?» vota-se noutro jogador da sala. Um voto por jogador e por ronda, dentro do prazo.
 */
export async function submitVote(ctx: Ctx, input: { sessionId: unknown; n: unknown; vote: unknown }): Promise<{ accepted: true }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  const vote = input?.vote;
  if (typeof vote !== 'string' || !vote || vote.length > 128) throw new GameError('invalid-argument', 'invalid-answer');
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, r, t, loaded } = await openRound(tx, ctx, sessionId, uid, input?.n, 'vote');
    if (modeOf(r) === 'who') {
      if (vote === uid || !loaded.players.some((p) => p.id === vote)) throw new GameError('invalid-argument', 'invalid-answer');
    } else {
      if (vote !== 'yes' && vote !== 'no') throw new GameError('invalid-argument', 'invalid-answer');
      if (r.actor === uid) throw new GameError('failed-precondition', 'not-your-turn');
    }
    const mine = loaded.actions[uid];
    if (mine?.vote) throw new GameError('already-exists', 'already-answered');
    const action: PlayerAction = { ...mine, vote };
    const actions = { ...loaded.actions, [uid]: action };
    tx.set(actionRef(sessionRef, r.n, uid), { n: r.n, uid, ...action });
    tx.set(privateRef(sessionRef, uid), { n: r.n, bet: mine?.bet ?? null, answer: null, vote });
    if (voters(r, loaded.players).every((id) => actions[id]?.vote)) {
      reveal(tx, sessionRef, { ...r, answered: [...r.answered, uid] }, loaded, t, actions); // já votaram todos
    } else {
      tx.update(sessionRef, { 'round.answered': FieldValue.arrayUnion(uid), updatedAt: FieldValue.serverTimestamp() });
    }
    return { accepted: true as const };
  });
}

/** «Feito!»: quem atua (ou o anfitrião) acaba a atuação ou a apresentação antes do tempo e abre a votação. */
export async function finishTurn(ctx: Ctx, input: { sessionId: unknown; n: unknown }): Promise<{ accepted: true }> {
  const uid = uidOf(ctx);
  const sessionId = checkSessionId(input?.sessionId);
  return ctx.db.runTransaction(async (tx) => {
    const { sessionRef, s, r, t, loaded } = await openRound(tx, ctx, sessionId, uid, input?.n, 'show', 'tell');
    if (r.actor !== uid && s.get('hostUid') !== uid) throw new GameError('failed-precondition', 'not-your-turn');
    openVote(tx, sessionRef, r, loaded, t);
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
    if (!r || !['STARTING', 'PLAYING', 'VOTING', 'RESULTS'].includes(state)) throw new GameError('failed-precondition', 'bad-state');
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
      else tx.update(p.ref, { score: 0, streak: 0, bestStreak: 0, lastDelta: 0, ...ZERO_STATS });
    }
    tx.delete(secretGame(sessionRef));
    tx.update(sessionRef, {
      state: 'WAITING' satisfies GameState, round: FieldValue.delete(), awards: FieldValue.delete(), teams: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp(), version: FieldValue.increment(1),
      ...(gone.length ? { memberUids: FieldValue.arrayRemove(...gone.map((p) => p.id)), playerCount: players.size - gone.length } : {}),
    });
    return { state: 'WAITING' };
  });
}
