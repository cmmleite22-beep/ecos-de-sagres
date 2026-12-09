import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import { GAME } from '../../src/config.js';
import type { PreparedRound } from '../../src/engine.js';
import { advance, finishTurn, pauseGame, playAgain, resumeGame, startGame, submitAnswer, submitBet, submitVote } from '../../src/game.js';
import { createRoom, joinRoom, leaveRoom } from '../../src/rooms.js';
import { clearDb, ctx, db, reasonOf, roomInput } from './helpers.js';

let t = 1_000_000;
const now = () => t;
const as = (uid: string) => ctx(uid, now, () => 0.42);
const session = async (sid: string) => (await db.collection('ovr_sessions').doc(sid).get()).data()!;
const player = async (sid: string, uid: string) => (await db.doc(`ovr_sessions/${sid}/players/${uid}`).get()).data()!;
const mine = async (sid: string, uid: string) => (await db.doc(`ovr_sessions/${sid}/private/${uid}`).get()).data();
const scores = async (sid: string) => {
  const snap = await db.collection('ovr_sessions').doc(sid).collection('players').get();
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.get('score') as number]));
};
const secret = async (sid: string) => (await db.doc(`ovr_sessions/${sid}/secret/game`).get()).get('rounds') as PreparedRound[];

async function started(count: number, modes: string[], over: Record<string, unknown> = {}) {
  const { sessionId, pin } = await createRoom(as('host'), roomInput({ modes, ...over }));
  const ids = ['host'];
  for (let i = 1; i < count; i++) { await joinRoom(as(`p${i}`), { pin, name: `J${i}`, avatar: 'dino' }); ids.push(`p${i}`); }
  await startGame(as('host'), { sessionId });
  return { sessionId, pin, ids, rounds: await secret(sessionId) };
}

async function timeUp(sessionId: string, who = 'host') {
  const r = (await session(sessionId)).round;
  t = r.deadline;
  // os telemóveis ligados dão sinal de 25 em 25 s (presença): sem isto, saltar o relógio deixava toda a gente ausente
  const ps = await db.collection(`ovr_sessions/${sessionId}/players`).get();
  await Promise.all(ps.docs.map((p) => p.ref.update({ lastSeen: Timestamp.fromMillis(t) })));
  return advance(as(who), { sessionId, n: r.n, phase: r.phase });
}

beforeEach(async () => { t = 1_000_000; await clearDb(); });

describe('poucos jogadores', () => {
  it('com 3 jogadores o bluff e a votação ficam de fora; com 4 voltam', async () => {
    const small = await started(3, ['quiz', 'challenges', 'bluff', 'who']);
    expect(new Set(small.rounds.map((r) => r.mode))).toEqual(new Set(['quiz', 'challenges']));
    await clearDb();
    const full = await started(4, ['quiz', 'challenges', 'bluff', 'who']);
    expect(new Set(full.rounds.map((r) => r.mode))).toEqual(new Set(['quiz', 'challenges', 'bluff', 'who']));
  });

  it('só bluff e votação com 3 jogadores: não começa', async () => {
    const { sessionId, pin } = await createRoom(as('host'), roomInput({ modes: ['bluff', 'who'] }));
    for (const n of [1, 2]) await joinRoom(as(`p${n}`), { pin, name: `J${n}`, avatar: 'dino' });
    expect(await reasonOf(startGame(as('host'), { sessionId }))).toBe('not-enough-players');
  });

  it('desafios a 2: um atua, o outro vota, e o jogo chega ao fim', async () => {
    const { sessionId, ids } = await started(2, ['challenges']);
    await timeUp(sessionId);
    let s = await session(sessionId);
    const actor = s.round.actor as string;
    const other = ids.find((i) => i !== actor)!;
    await finishTurn(as(actor), { sessionId, n: 1 });
    await submitVote(as(other), { sessionId, n: 1, vote: 'yes' }); // o único voto revela logo
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal).toMatchObject({ yes: 1, no: 0, approved: true });
    await timeUp(sessionId);
    expect((await session(sessionId)).round.actor).toBe(other); // a vez passa ao outro
    for (let i = 0; i < 200 && (await session(sessionId)).state !== 'FINISHED'; i++) await timeUp(sessionId);
    expect((await session(sessionId)).state).toBe('FINISHED');
  });
});

describe('Faz-te à Vida! (desafios)', () => {
  it('um jogador atua, os outros votam, e quem atua roda pelos lugares', async () => {
    const { sessionId, ids, rounds } = await started(4, ['challenges']);
    await timeUp(sessionId);
    let s = await session(sessionId);
    expect(s.state).toBe('PLAYING');
    expect(s.round).toMatchObject({ n: 1, mode: 'challenges', kind: 'normal', phase: 'show', q: rounds[0].q, cat: rounds[0].cat, deadline: t + GAME.showMs });
    const actor = s.round.actor as string;
    expect(ids).toContain(actor);
    const others = ids.filter((i) => i !== actor);

    expect(await reasonOf(submitVote(as(others[0]), { sessionId, n: 1, vote: 'yes' }))).toBe('bad-state'); // ainda não se vota
    expect(await reasonOf(finishTurn(as(others.find((o) => o !== 'host')!), { sessionId, n: 1 }))).toBe(actor === 'host' ? 'not-your-turn' : 'not-your-turn');
    await finishTurn(as(actor), { sessionId, n: 1 }); // «Feito!»
    s = await session(sessionId);
    expect(s.state).toBe('VOTING');
    expect(s.round).toMatchObject({ phase: 'vote', deadline: t + GAME.voteMs, answered: [] });

    expect(await reasonOf(submitVote(as(actor), { sessionId, n: 1, vote: 'yes' }))).toBe('not-your-turn'); // não vota em si
    expect(await reasonOf(submitVote(as(others[0]), { sessionId, n: 1, vote: 'talvez' }))).toBe('invalid-answer');
    expect(await reasonOf(submitVote(as('intruso'), { sessionId, n: 1, vote: 'yes' }))).toBe('not-member');
    await submitVote(as(others[0]), { sessionId, n: 1, vote: 'yes' });
    expect(await reasonOf(submitVote(as(others[0]), { sessionId, n: 1, vote: 'no' }))).toBe('already-answered');
    await submitVote(as(others[1]), { sessionId, n: 1, vote: 'no' });
    s = await session(sessionId);
    expect(s.round.answered.sort()).toEqual([others[0], others[1]].sort());
    expect(JSON.stringify(s.round)).not.toContain('"yes"'); // os votos são secretos até à revelação
    expect(await mine(sessionId, others[0])).toMatchObject({ n: 1, vote: 'yes' });
    await submitVote(as(others[2]), { sessionId, n: 1, vote: 'yes' }); // o último: revela logo
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal).toMatchObject({ yes: 2, no: 1, approved: true, skipped: false });
    expect(s.round.reveal.players[actor]).toMatchObject({ correct: true, delta: 100 });
    expect((await scores(sessionId))[actor]).toBe(100);
    expect((await player(sessionId, actor)).challengesDone).toBe(1);

    // ronda 2: atua o jogador do lugar seguinte
    await timeUp(sessionId);
    s = await session(sessionId);
    expect(s.round.n).toBe(2);
    expect(s.round.actor).toBe(ids[(ids.indexOf(actor) + 1) % 4]);
  });

  it('o tempo acaba: abre a votação sozinho, e quem não vota não trava a ronda', async () => {
    const { sessionId, ids } = await started(4, ['challenges']);
    await timeUp(sessionId);
    const actor = (await session(sessionId)).round.actor as string;
    const others = ids.filter((i) => i !== actor);
    await timeUp(sessionId, others[0]);
    expect((await session(sessionId)).round.phase).toBe('vote');
    await submitVote(as(others[0]), { sessionId, n: 1, vote: 'no' });
    t += GAME.voteMs + 1;
    expect(await reasonOf(submitVote(as(others[1]), { sessionId, n: 1, vote: 'yes' }))).toBe('too-late');
    await timeUp(sessionId, others[1]);
    const s = await session(sessionId);
    expect(s.round.reveal).toMatchObject({ yes: 0, no: 1, approved: false });
    expect((await scores(sessionId))[actor]).toBe(0);
    // avisos repetidos não pontuam outra vez
    expect(await advance(as(others[2]), { sessionId, n: 1, phase: 'vote' })).toEqual({ advanced: false });
  });

  it('o anfitrião pode acabar a atuação de outro jogador', async () => {
    const { sessionId, ids } = await started(4, ['challenges']);
    await timeUp(sessionId);
    let s = await session(sessionId);
    if (s.round.actor === 'host') { // passa à ronda seguinte, em que atua outro
      await finishTurn(as('host'), { sessionId, n: 1 });
      await timeUp(sessionId); await timeUp(sessionId);
      s = await session(sessionId);
    }
    expect(s.round.actor).not.toBe('host');
    await finishTurn(as('host'), { sessionId, n: s.round.n });
    expect((await session(sessionId)).round.phase).toBe('vote');
    expect(ids).toHaveLength(4);
  });

  it('VAI ou RACHA: quem atua só vê o tipo; RACHA passa a vez, VAI vale +200 ou −100', async () => {
    const { sessionId, ids, rounds } = await started(4, ['challenges']);
    await timeUp(sessionId);
    // rondas 1 e 2 sem votos (aprovadas por omissão)
    for (const n of [1, 2]) { expect((await session(sessionId)).round.n).toBe(n); await timeUp(sessionId); await timeUp(sessionId); await timeUp(sessionId); }
    let s = await session(sessionId);
    expect(s.round).toMatchObject({ n: 3, mode: 'challenges', kind: 'vai', phase: 'bet', cat: rounds[2].cat });
    expect(s.round.q).toBeUndefined(); // o desafio só aparece depois da escolha
    expect(JSON.stringify(s.round)).not.toContain(rounds[2].q);
    const actor = s.round.actor as string;
    const others = ids.filter((i) => i !== actor);
    expect(await reasonOf(submitBet(as(others[0]), { sessionId, n: 3, bet: 'vai' }))).toBe('not-your-turn');
    const before = (await scores(sessionId))[actor];
    await submitBet(as(actor), { sessionId, n: 3, bet: 'vai' });
    s = await session(sessionId);
    expect(s.round).toMatchObject({ phase: 'show', q: rounds[2].q });
    await finishTurn(as(actor), { sessionId, n: 3 });
    for (const o of others) await submitVote(as(o), { sessionId, n: 3, vote: 'no' });
    s = await session(sessionId);
    expect(s.round.reveal.players[actor]).toMatchObject({ bet: 'vai', correct: false, delta: -100 });
    expect((await scores(sessionId))[actor]).toBe(before - 100);

    // rondas 4 e 5, e na 6 joga-se pelo seguro
    await timeUp(sessionId);
    for (const n of [4, 5]) { expect((await session(sessionId)).round.n).toBe(n); await timeUp(sessionId); await timeUp(sessionId); await timeUp(sessionId); }
    s = await session(sessionId);
    expect(s.round).toMatchObject({ n: 6, kind: 'vai', phase: 'bet' });
    const second = s.round.actor as string;
    const had = (await scores(sessionId))[second];
    await submitBet(as(second), { sessionId, n: 6, bet: 'racha' });
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal).toMatchObject({ skipped: true, approved: false });
    expect(s.round.q).toBeUndefined();
    expect((await scores(sessionId))[second]).toBe(had);
  });

  it('VAI ou RACHA sem escolha a tempo conta como RACHA', async () => {
    const { sessionId } = await started(4, ['challenges']);
    await timeUp(sessionId);
    for (let i = 0; i < 2; i++) { await timeUp(sessionId); await timeUp(sessionId); await timeUp(sessionId); }
    expect((await session(sessionId)).round.phase).toBe('bet');
    await timeUp(sessionId);
    const s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal.skipped).toBe(true);
  });
});

describe('Papo ou Verdade? (bluff)', () => {
  it('só quem apresenta recebe a afirmação e a verdade; os outros votam; pontos para quem acerta e para quem engana', async () => {
    const { sessionId, ids, rounds } = await started(4, ['bluff']);
    await timeUp(sessionId);
    let s = await session(sessionId);
    expect(s.round).toMatchObject({ n: 1, mode: 'bluff', phase: 'tell', deadline: t + GAME.tellMs });
    const actor = s.round.actor as string;
    const others = ids.filter((i) => i !== actor);
    // a vista pública ainda não tem a afirmação nem a verdade
    expect(s.round.q).toBeUndefined();
    expect(JSON.stringify(s)).not.toContain('truth');
    expect(await mine(sessionId, actor)).toMatchObject({ n: 1, text: rounds[0].q, truth: rounds[0].truth });
    expect(await mine(sessionId, others[0])).toBeUndefined();

    await finishTurn(as(actor), { sessionId, n: 1 });
    s = await session(sessionId);
    expect(s.state).toBe('VOTING');
    expect(s.round).toMatchObject({ phase: 'vote', q: rounds[0].q });
    expect(JSON.stringify(s)).not.toContain('truth');
    const right = rounds[0].truth ? 'yes' : 'no';
    const wrong = rounds[0].truth ? 'no' : 'yes';
    expect(await reasonOf(submitVote(as(actor), { sessionId, n: 1, vote: right }))).toBe('not-your-turn');
    await submitVote(as(others[0]), { sessionId, n: 1, vote: right });
    await submitVote(as(others[1]), { sessionId, n: 1, vote: wrong });
    await submitVote(as(others[2]), { sessionId, n: 1, vote: wrong });
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal).toMatchObject({ truth: rounds[0].truth, why: rounds[0].why, fooled: 2 });
    expect(await scores(sessionId)).toEqual({ [actor]: 100, [others[0]]: 50, [others[1]]: 0, [others[2]]: 0 });
    expect((await db.doc(`ovr_sessions/${sessionId}/rounds/1`).get()).data()).toMatchObject({ mode: 'bluff', truth: rounds[0].truth, actor });
  });

  it('se ninguém é enganado, quem apresenta não ganha', async () => {
    const { sessionId, ids, rounds } = await started(4, ['bluff']);
    await timeUp(sessionId);
    const actor = (await session(sessionId)).round.actor as string;
    await timeUp(sessionId); // o tempo de apresentar acaba
    for (const o of ids.filter((i) => i !== actor)) await submitVote(as(o), { sessionId, n: 1, vote: rounds[0].truth ? 'yes' : 'no' });
    const sc = await scores(sessionId);
    expect(sc[actor]).toBe(0);
    expect(Object.values(sc).reduce((a, b) => a + b, 0)).toBe(150);
  });
});

describe('Quem É Que…? (votação)', () => {
  it('todos votam em segredo noutro jogador; ganha quem votou no mais votado', async () => {
    const { sessionId, rounds } = await started(4, ['who']);
    await timeUp(sessionId);
    let s = await session(sessionId);
    expect(s.state).toBe('VOTING');
    expect(s.round).toMatchObject({ n: 1, mode: 'who', phase: 'vote', q: rounds[0].q, deadline: t + GAME.whoMs });
    expect(await reasonOf(submitVote(as('host'), { sessionId, n: 1, vote: 'host' }))).toBe('invalid-answer'); // não vota em si
    expect(await reasonOf(submitVote(as('host'), { sessionId, n: 1, vote: 'ninguem' }))).toBe('invalid-answer');
    expect(await reasonOf(submitVote(as('host'), { sessionId, n: 1, vote: 'yes' }))).toBe('invalid-answer');
    await submitVote(as('host'), { sessionId, n: 1, vote: 'p1' });
    await submitVote(as('p1'), { sessionId, n: 1, vote: 'p2' });
    await submitVote(as('p2'), { sessionId, n: 1, vote: 'p1' });
    s = await session(sessionId);
    expect(s.round.answered.sort()).toEqual(['host', 'p1', 'p2']);
    expect(JSON.stringify(s.round)).not.toContain('"p1":'); // ainda não há contagem
    await submitVote(as('p3'), { sessionId, n: 1, vote: 'p1' });
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal).toMatchObject({ counts: { p1: 3, p2: 1 }, top: ['p1'] });
    // a revelação não diz quem votou em quem
    for (const r of Object.values(s.round.reveal.players as Record<string, { vote?: string }>)) expect(r.vote).toBeUndefined();
    expect(await scores(sessionId)).toEqual({ host: 50, p1: 0, p2: 50, p3: 50 });
  });

  it('sem votos ninguém pontua e o jogo continua', async () => {
    const { sessionId } = await started(4, ['who']);
    await timeUp(sessionId);
    await timeUp(sessionId);
    const s = await session(sessionId);
    expect(s.round.reveal).toMatchObject({ counts: {}, top: [] });
    await timeUp(sessionId);
    expect((await session(sessionId)).round).toMatchObject({ n: 2, phase: 'vote' });
  });
});

describe('jogar outra vez', () => {
  it('a sala não repete perguntas nem desafios nos jogos seguintes', async () => {
    const { sessionId, rounds } = await started(4, ['quiz', 'challenges', 'bluff', 'who']);
    const seen = new Set(rounds.map((r) => r.id));
    for (let game = 2; game <= 3; game++) {
      await timeUp(sessionId);
      for (let guard = 0; (await session(sessionId)).state !== 'FINISHED' && guard < 60; guard++) await timeUp(sessionId);
      await playAgain(as('host'), { sessionId });
      await startGame(as('host'), { sessionId });
      const next = await secret(sessionId);
      for (const r of next) { expect(seen.has(r.id), `jogo ${game}: ${r.id} repetido`).toBe(false); seen.add(r.id); }
    }
    expect(seen.size).toBe(30);
  });
});

describe('jogo com os quatro modos', () => {
  /** Joga a ronda em curso com toda a gente a participar; devolve a soma dos pontos dados. */
  async function playRound(sessionId: string, ids: string[], rounds: PreparedRound[]) {
    let s = await session(sessionId);
    const n = s.round.n as number;
    const prepared = rounds[n - 1];
    const live = ids.filter((i) => i !== 'gone');
    if (prepared.mode === 'quiz') {
      if (prepared.kind === 'vai') for (const id of live) { await submitBet(as(id), { sessionId, n, bet: 'vai' }); }
      for (const id of live) { t += 50; await submitAnswer(as(id), { sessionId, n, answer: prepared.correct! }); }
    } else if (prepared.mode === 'who') {
      for (const [i, id] of live.entries()) await submitVote(as(id), { sessionId, n, vote: live[i === 0 ? 1 : 0] });
    } else {
      const actor = s.round.actor as string;
      if (s.round.phase === 'bet') await submitBet(as(actor), { sessionId, n, bet: 'vai' });
      await finishTurn(as(actor), { sessionId, n });
      for (const id of live) if (id !== actor) await submitVote(as(id), { sessionId, n, vote: 'yes' });
    }
    s = await session(sessionId);
    expect(s.state, `ronda ${n} (${prepared.mode})`).toBe('RESULTS');
    return Object.values(s.round.reveal.players as Record<string, { delta: number }>).reduce((a, r) => a + r.delta, 0);
  }

  it('10 jogadores jogam as 10 rondas alternadas até ao fim e a soma dos pontos bate certo', async () => {
    const { sessionId, ids, rounds } = await started(10, ['quiz', 'challenges', 'bluff', 'who']);
    expect(rounds.map((r) => r.mode)).toEqual(['quiz', 'challenges', 'bluff', 'who', 'quiz', 'challenges', 'bluff', 'who', 'quiz', 'challenges']);
    expect((await session(sessionId)).round.total).toBe(10);
    await timeUp(sessionId);
    let total = 0;
    const actors: string[] = [];
    for (let n = 1; n <= 10; n++) {
      const s = await session(sessionId);
      expect(s.round.n).toBe(n);
      if (s.round.actor) actors.push(s.round.actor);
      total += await playRound(sessionId, ids, rounds);
      await timeUp(sessionId, ids[n % ids.length]);
    }
    const s = await session(sessionId);
    expect(s.state).toBe('FINISHED');
    expect(new Set(actors).size).toBe(actors.length); // 5 atuações, 5 jogadores diferentes
    const sc = await scores(sessionId);
    expect(Object.values(sc).reduce((a, b) => a + b, 0)).toBe(total);
    expect(total).toBeGreaterThan(0);
    expect((await db.collection(`ovr_sessions/${sessionId}/rounds`).get()).size).toBe(10);
    // todos votaram «cumpriu» em todos os desafios: quem atuou num desafio tem o prémio de artista
    const performer = (s.awards as { kind: string; uids: string[]; value: number }[]).find((a) => a.kind === 'performer');
    expect(performer?.value).toBe(1);
    expect(performer?.uids.length).toBeGreaterThan(0);
  });

  it('quem atua perde a ligação: a ronda segue pelo relógio e a vez seguinte salta quem saiu', async () => {
    const { sessionId, ids } = await started(5, ['challenges']);
    await timeUp(sessionId);
    let s = await session(sessionId);
    const actor = s.round.actor as string;
    await leaveRoom(as(actor), { sessionId });
    await timeUp(sessionId, ids.find((i) => i !== actor)!);
    s = await session(sessionId);
    expect(s.round.phase).toBe('vote');
    const rest = ids.filter((i) => i !== actor);
    for (const id of rest) await submitVote(as(id), { sessionId, n: 1, vote: 'no' }); // todos os ligados votaram: revela
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    await timeUp(sessionId, rest[0]);
    s = await session(sessionId);
    expect(s.round.n).toBe(2);
    expect(rest).toContain(s.round.actor);
  });

  it('pausa durante a votação: retoma no mesmo estado e com o mesmo tempo', async () => {
    const { sessionId } = await started(4, ['who']);
    await timeUp(sessionId);
    t += 5000;
    await pauseGame(as('host'), { sessionId });
    expect(await reasonOf(submitVote(as('p1'), { sessionId, n: 1, vote: 'p2' }))).toBe('bad-state');
    t += 60_000;
    await resumeGame(as('host'), { sessionId });
    const s = await session(sessionId);
    expect(s.state).toBe('VOTING');
    expect(s.round.deadline - t).toBe(GAME.whoMs - 5000);
    await submitVote(as('p1'), { sessionId, n: 1, vote: 'p2' });
  });
});
