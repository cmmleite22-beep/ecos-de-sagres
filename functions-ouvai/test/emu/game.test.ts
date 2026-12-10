import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import { GAME } from '../../src/config.js';
import type { PreparedRound } from '../../src/engine.js';
import { advance, pauseGame, playAgain, resumeGame, startGame, submitAnswer, submitBet } from '../../src/game.js';
import { createRoom, joinRoom, leaveRoom } from '../../src/rooms.js';
import { clearDb, ctx, db, reasonOf, roomInput } from './helpers.js';

let t = 1_000_000;
const now = () => t;
const as = (uid: string) => ctx(uid, now, () => 0.42);
const session = async (sid: string) => (await db.collection('ovr_sessions').doc(sid).get()).data()!;
const scores = async (sid: string) => {
  const snap = await db.collection('ovr_sessions').doc(sid).collection('players').get();
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.get('score') as number]));
};
const secret = async (sid: string) => (await db.doc(`ovr_sessions/${sid}/secret/game`).get()).get('rounds') as PreparedRound[];

/** Cria uma sala com `count` jogadores (host, p1, p2, …) e começa o jogo. */
async function started(count: number, over: Record<string, unknown> = {}) {
  const { sessionId, pin } = await createRoom(as('host'), roomInput({ modes: ['quiz'], ...over }));
  const ids = ['host'];
  for (let i = 1; i < count; i++) { await joinRoom(as(`p${i}`), { pin, name: `J${i}`, avatar: 'dino' }); ids.push(`p${i}`); }
  await startGame(as('host'), { sessionId });
  return { sessionId, pin, ids, rounds: await secret(sessionId) };
}

/** O tempo acaba e um telemóvel pede para avançar. */
async function timeUp(sessionId: string, who = 'host') {
  const r = (await session(sessionId)).round;
  t = r.deadline;
  // os telemóveis ligados dão sinal de 25 em 25 s (presença): sem isto, saltar o relógio deixava toda a gente ausente
  const ps = await db.collection(`ovr_sessions/${sessionId}/players`).get();
  await Promise.all(ps.docs.map((p) => p.ref.update({ lastSeen: Timestamp.fromMillis(t) })));
  return advance(as(who), { sessionId, n: r.n, phase: r.phase });
}

/** Joga uma ronda normal em que todos respondem `pick(uid)` (ou não respondem, com null). */
async function answerAll(sessionId: string, ids: string[], pick: (uid: string) => number | null) {
  const n = (await session(sessionId)).round.n;
  for (const uid of ids) { const a = pick(uid); if (a !== null) { t += 100; await submitAnswer(as(uid), { sessionId, n, answer: a }); } }
}

beforeEach(async () => { t = 1_000_000; await clearDb(); });

describe('começar', () => {
  it('só o anfitrião, com 2 jogadores no quiz, e só uma vez', async () => {
    const { sessionId, pin } = await createRoom(as('host'), roomInput({ modes: ['quiz'] }));
    expect(await reasonOf(startGame(as('host'), { sessionId }))).toBe('not-enough-players'); // sozinho não
    await joinRoom(as('p1'), { pin, name: 'J1', avatar: 'dino' });
    expect(await reasonOf(startGame(as('p1'), { sessionId }))).toBe('not-host');
    await startGame(as('host'), { sessionId });
    expect(await reasonOf(startGame(as('host'), { sessionId }))).toBe('bad-state');

  });

  it('o anfitrião escolhe o número de rondas; sem escolha ficam as habituais; fora de 3 a 20 recusa', async () => {
    const five = await started(2, { rounds: 5 });
    expect(five.rounds).toHaveLength(5);
    expect((await session(five.sessionId)).round.total).toBe(5);
    await clearDb();
    const mixed = await started(4, { modes: ['quiz', 'challenges'], rounds: 20 });
    expect(mixed.rounds).toHaveLength(20);
    expect(new Set(mixed.rounds.map((r) => r.id)).size).toBe(20);
    await clearDb();
    expect((await started(2)).rounds).toHaveLength(GAME.rounds);
    expect(await reasonOf(createRoom(as('host'), roomInput({ rounds: 2 })))).toBe('invalid-rounds');
    expect(await reasonOf(createRoom(as('host'), roomInput({ rounds: 21 })))).toBe('invalid-rounds');
    expect(await reasonOf(createRoom(as('host'), roomInput({ rounds: '8' })))).toBe('invalid-rounds');
  });

  it('contagem inicial; a vista pública nunca tem a resposta certa', async () => {
    const { sessionId, rounds } = await started(4);
    let s = await session(sessionId);
    expect(s.state).toBe('STARTING');
    expect(s.round).toMatchObject({ n: 0, total: GAME.rounds, phase: 'countdown', deadline: t + GAME.countdownMs });
    expect(rounds).toHaveLength(GAME.rounds);
    expect(await reasonOf(advance(as('p1'), { sessionId, n: 0, phase: 'countdown' }))).toBe('too-early');
    expect(await timeUp(sessionId, 'p2')).toEqual({ advanced: true }); // qualquer jogador pode avisar que o tempo acabou
    s = await session(sessionId);
    expect(s.state).toBe('PLAYING');
    expect(s.round).toMatchObject({ n: 1, phase: 'answer', kind: 'normal', q: rounds[0].q, options: rounds[0].options, deadline: t + GAME.answerMs });
    expect(JSON.stringify(s)).not.toContain('"correct"');
    expect(s.round.reveal).toBeUndefined();
  });
});

describe('ronda normal', () => {
  it('4 jogadores: pontua uma vez, revela quando todos respondem, bónus para o mais rápido', async () => {
    const { sessionId, ids, rounds } = await started(4);
    await timeUp(sessionId);
    const right = rounds[0].correct;
    const wrong = (right + 1) % 4;
    await submitAnswer(as('p1'), { sessionId, n: 1, answer: right }); // o mais rápido
    t += 2000;
    await submitAnswer(as('host'), { sessionId, n: 1, answer: right });
    await submitAnswer(as('p2'), { sessionId, n: 1, answer: wrong });
    let s = await session(sessionId);
    expect(s.state).toBe('PLAYING');
    expect(s.round.answered.sort()).toEqual(['host', 'p1', 'p2']); // sabe-se quem respondeu, não o quê
    expect(s.round.reveal).toBeUndefined();
    await submitAnswer(as('p3'), { sessionId, n: 1, answer: wrong }); // o último: revela sem esperar pelo relógio
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.phase).toBe('reveal');
    expect(s.round.reveal.correct).toBe(right);
    expect(s.round.reveal.fastest).toBe('p1');
    expect(s.round.reveal.players.p1).toMatchObject({ correct: true, delta: 125, bonus: 25, answer: right });
    expect(s.round.reveal.players.p2).toMatchObject({ correct: false, delta: 0, answer: wrong });
    expect(await scores(sessionId)).toEqual({ host: 100, p1: 125, p2: 0, p3: 0 });
    expect(ids).toHaveLength(4);
    // resultado guardado no histórico da ronda
    expect((await db.doc(`ovr_sessions/${sessionId}/rounds/1`).get()).get('correct')).toBe(right);
  });

  it('recusa respostas repetidas, inválidas, de outra ronda, fora de tempo e de quem não é da sala', async () => {
    const { sessionId, rounds } = await started(4);
    await timeUp(sessionId);
    const right = rounds[0].correct;
    await submitAnswer(as('p1'), { sessionId, n: 1, answer: (right + 1) % 4 });
    expect(await reasonOf(submitAnswer(as('p1'), { sessionId, n: 1, answer: right }))).toBe('already-answered'); // não pode emendar
    expect(await reasonOf(submitAnswer(as('p2'), { sessionId, n: 1, answer: 7 }))).toBe('invalid-answer');
    expect(await reasonOf(submitAnswer(as('p2'), { sessionId, n: 1, answer: '2' }))).toBe('invalid-answer');
    expect(await reasonOf(submitAnswer(as('p2'), { sessionId, n: 2, answer: right }))).toBe('bad-state');
    expect(await reasonOf(submitAnswer(as('intruso'), { sessionId, n: 1, answer: right }))).toBe('not-member');
    expect(await reasonOf(submitBet(as('p2'), { sessionId, n: 1, bet: 'vai' }))).toBe('bad-state'); // não é ronda de VAI ou RACHA
    t += GAME.answerMs + 1;
    expect(await reasonOf(submitAnswer(as('p2'), { sessionId, n: 1, answer: right }))).toBe('too-late');
    await advance(as('p3'), { sessionId, n: 1, phase: 'answer' });
    expect(await scores(sessionId)).toEqual({ host: 0, p1: 0, p2: 0, p3: 0 });
    expect(await reasonOf(submitAnswer(as('p2'), { sessionId, n: 1, answer: right }))).toBe('bad-state'); // já revelado
  });

  it('pedidos de avanço repetidos ou atrasados não fazem nada (pontuação idempotente)', async () => {
    const { sessionId, rounds } = await started(4);
    await timeUp(sessionId);
    await submitAnswer(as('p1'), { sessionId, n: 1, answer: rounds[0].correct });
    const r = (await session(sessionId)).round;
    t = r.deadline;
    // quatro telemóveis veem o tempo acabar ao mesmo tempo
    const results = await Promise.all(['host', 'p1', 'p2', 'p3'].map((u) => advance(as(u), { sessionId, n: 1, phase: 'answer' })));
    expect(results.filter((x) => x.advanced)).toHaveLength(1);
    expect(await scores(sessionId)).toEqual({ host: 0, p1: 125, p2: 0, p3: 0 });
    expect(await advance(as('p2'), { sessionId, n: 1, phase: 'answer' })).toEqual({ advanced: false });
    expect(await scores(sessionId)).toEqual({ host: 0, p1: 125, p2: 0, p3: 0 });
  });
});

describe('VAI ou RACHA', () => {
  async function toRound3(count = 4) {
    const g = await started(count);
    await timeUp(g.sessionId);
    for (const n of [1, 2]) {
      await answerAll(g.sessionId, g.ids, () => g.rounds[n - 1].correct);
      await timeUp(g.sessionId); // fim da revelação
    }
    return g;
  }

  it('primeiro só o tema; escolhas secretas; quem joga pelo seguro não responde; revelação conjunta', async () => {
    const { sessionId, rounds } = await toRound3();
    let s = await session(sessionId);
    expect(s.round).toMatchObject({ n: 3, phase: 'bet', kind: 'vai', cat: rounds[2].cat });
    expect(s.round.q).toBeUndefined(); // a pergunta ainda não se vê
    const before = await scores(sessionId);

    await submitBet(as('host'), { sessionId, n: 3, bet: 'vai' });
    await submitBet(as('p1'), { sessionId, n: 3, bet: 'vai' });
    await submitBet(as('p2'), { sessionId, n: 3, bet: 'racha' });
    expect(await reasonOf(submitBet(as('p2'), { sessionId, n: 3, bet: 'vai' }))).toBe('already-answered');
    expect(await reasonOf(submitBet(as('p3'), { sessionId, n: 3, bet: 'talvez' }))).toBe('invalid-answer');
    s = await session(sessionId);
    expect(s.round.phase).toBe('bet');
    expect(JSON.stringify({ ...s, round: { ...s.round, kind: undefined } })).not.toMatch(/racha|"vai"/); // as escolhas não estão na vista pública
    // cada jogador só vê a sua própria escolha
    expect((await db.doc(`ovr_sessions/${sessionId}/private/p2`).get()).data()).toMatchObject({ n: 3, bet: 'racha' });

    await timeUp(sessionId); // p3 não escolheu: fica em RACHA
    s = await session(sessionId);
    expect(s.round).toMatchObject({ n: 3, phase: 'answer', q: rounds[2].q });
    const right = rounds[2].correct;
    expect(await reasonOf(submitAnswer(as('p2'), { sessionId, n: 3, answer: right }))).toBe('not-your-turn');
    expect(await reasonOf(submitAnswer(as('p3'), { sessionId, n: 3, answer: right }))).toBe('not-your-turn');
    await submitAnswer(as('host'), { sessionId, n: 3, answer: right });
    t += 500;
    await submitAnswer(as('p1'), { sessionId, n: 3, answer: (right + 2) % 4 }); // os dois que arriscaram responderam: revela
    s = await session(sessionId);
    expect(s.state).toBe('RESULTS');
    expect(s.round.reveal.players).toMatchObject({
      host: { bet: 'vai', correct: true, delta: 225 },
      p1: { bet: 'vai', correct: false, delta: -100 },
      p2: { bet: 'racha', delta: 0 },
      p3: { bet: 'racha', delta: 0 },
    });
    const after = await scores(sessionId);
    expect(after.host - before.host).toBe(225);
    expect(after.p1 - before.p1).toBe(-100);
    expect(after.p2).toBe(before.p2);
  });

  it('quando todos escolhem, a pergunta abre logo; se todos jogam pelo seguro passa depressa', async () => {
    const { sessionId, ids } = await toRound3();
    for (const uid of ids) await submitBet(as(uid), { sessionId, n: 3, bet: 'racha' });
    const s = await session(sessionId);
    expect(s.round.phase).toBe('answer');
    expect(s.round.deadline - t).toBeLessThan(GAME.answerMs);
    const before = await scores(sessionId);
    await timeUp(sessionId);
    expect(await scores(sessionId)).toEqual(before);
  });
});

describe('jogo completo', () => {
  it('10 jogadores jogam as 8 rondas até ao fim e a soma dos pontos bate certo', async () => {
    const { sessionId, ids, rounds } = await started(10, { maxPlayers: 10 });
    expect(ids).toHaveLength(10);
    await timeUp(sessionId);
    const expected: Record<string, number> = Object.fromEntries(ids.map((u) => [u, 0]));
    for (let n = 1; n <= GAME.rounds; n++) {
      const r = rounds[n - 1];
      let s = await session(sessionId);
      expect(s.round.n).toBe(n);
      const knows = (uid: string) => ids.indexOf(uid) % 2 === 0; // metade acerta sempre, metade falha sempre
      if (r.kind === 'vai') {
        expect(s.round.phase).toBe('bet');
        for (const uid of ids) await submitBet(as(uid), { sessionId, n, bet: ids.indexOf(uid) < 6 ? 'vai' : 'racha' });
        const bold = ids.slice(0, 6);
        for (const uid of bold) { t += 100; await submitAnswer(as(uid), { sessionId, n, answer: knows(uid) ? r.correct : (r.correct + 1) % 4 }); }
        for (const uid of bold) expected[uid] += knows(uid) ? 200 : -100;
      } else {
        await answerAll(sessionId, ids, (uid) => (knows(uid) ? r.correct : (r.correct + 1) % 4));
        for (const uid of ids) expected[uid] += knows(uid) ? 100 : 0;
      }
      expected.host += 25; // o anfitrião responde sempre primeiro e acerta
      s = await session(sessionId);
      expect(s.state).toBe('RESULTS');
      expect(Object.keys(s.round.reveal.players)).toHaveLength(10);
      await timeUp(sessionId, ids[n % 10]);
    }
    const s = await session(sessionId);
    expect(s.state).toBe('FINISHED');
    expect(s.round.phase).toBe('over');
    expect(await scores(sessionId)).toEqual(expected);
    expect((await db.collection(`ovr_sessions/${sessionId}/rounds`).get()).size).toBe(GAME.rounds);
    // prémios: quem acertou sempre tem a maior sequência; quem disse VAI e acertou tem o prémio dos corajosos
    const knowers = ids.filter((_, i) => i % 2 === 0);
    const awards = s.awards as { kind: string; uids: string[]; value: number }[];
    const vaiRounds = rounds.filter((r) => r.kind === 'vai').length;
    expect(vaiRounds).toBeGreaterThan(0);
    // quem jogou pelo seguro no VAI ou RACHA não perde a sequência, mas também não a aumenta (p6 e p8 ficam com menos)
    expect(awards.find((a) => a.kind === 'streak')).toEqual({ kind: 'streak', value: GAME.rounds, uids: knowers.filter((u) => ids.indexOf(u) < 6) });
    expect(awards.find((a) => a.kind === 'daredevil')).toEqual({ kind: 'daredevil', value: vaiRounds, uids: knowers.filter((u) => ids.indexOf(u) < 6) });
    expect(awards.map((a) => a.kind)).not.toContain('bluffer'); // só houve quiz

    // jogar outra vez: volta à sala de espera com os pontos a zero
    expect(await reasonOf(playAgain(as('p1'), { sessionId }))).toBe('not-host');
    await playAgain(as('host'), { sessionId });
    const again = await session(sessionId);
    expect(again.state).toBe('WAITING');
    expect(again.round).toBeUndefined();
    expect(again.awards).toBeUndefined();
    expect(Object.values(await scores(sessionId)).every((v) => v === 0)).toBe(true);
    await startGame(as('host'), { sessionId });
  });

  it('equipas (preparado para o futuro): com o campo «team» nos jogadores o fim do jogo traz o ranking por equipas', async () => {
    const { sessionId, rounds } = await started(4, { rounds: 3 });
    const team: Record<string, string> = { host: 'azul', p1: 'azul', p2: 'verde', p3: 'verde' };
    for (const [uid, tm] of Object.entries(team)) await db.doc(`ovr_sessions/${sessionId}/players/${uid}`).update({ team: tm });
    await timeUp(sessionId);
    for (let n = 1; n <= 3; n++) {
      if (rounds[n - 1].kind === 'vai') { for (const uid of ['host', 'p1']) await submitBet(as(uid), { sessionId, n, bet: 'vai' }); await timeUp(sessionId); }
      // só a equipa azul acerta
      for (const uid of ['host', 'p1']) { t += 100; await submitAnswer(as(uid), { sessionId, n, answer: rounds[n - 1].correct! }); }
      if ((await session(sessionId)).state !== 'RESULTS') await timeUp(sessionId);
      await timeUp(sessionId);
    }
    const s = await session(sessionId);
    expect(s.state).toBe('FINISHED');
    expect(s.teams.map((x: { team: string; place: number }) => [x.team, x.place])).toEqual([['azul', 1], ['verde', 2]]);
    await playAgain(as('host'), { sessionId });
    expect((await session(sessionId)).teams).toBeUndefined();
  });

  it('quem perde a ligação não trava a ronda nem é eliminado; pode voltar', async () => {
    const { sessionId, pin, rounds } = await started(4);
    await timeUp(sessionId);
    await leaveRoom(as('p3'), { sessionId }); // fechou a app a meio
    const right = rounds[0].correct;
    for (const uid of ['host', 'p1', 'p2']) await submitAnswer(as(uid), { sessionId, n: 1, answer: right });
    let s = await session(sessionId);
    expect(s.state).toBe('RESULTS'); // não se esperou por quem saiu
    expect(s.round.reveal.players.p3).toMatchObject({ delta: 0, answer: null });
    expect(s.playerCount).toBe(4);
    expect((await joinRoom(as('p3'), { pin })).rejoined).toBe(true);
    await timeUp(sessionId);
    await submitAnswer(as('p3'), { sessionId, n: 2, answer: rounds[1].correct });
    s = await session(sessionId);
    expect(s.round.answered).toContain('p3');
  });

  it('anfitrião perdido a meio do jogo: o papel passa ao jogador ligado seguinte', async () => {
    const { sessionId } = await started(4);
    await timeUp(sessionId);
    await leaveRoom(as('host'), { sessionId });
    const s = await session(sessionId);
    expect(s.hostUid).toBe('p1');
    expect((await db.doc(`ovr_sessions/${sessionId}/players/p1`).get()).get('isHost')).toBe(true);
    expect((await db.doc(`ovr_sessions/${sessionId}/players/host`).get()).get('isHost')).toBe(false);
    await pauseGame(as('p1'), { sessionId }); // o novo anfitrião já manda
  });

  it('jogar outra vez: quem saiu a meio liberta o lugar e o jogo seguinte conta só quem ficou', async () => {
    const { sessionId, pin } = await started(4);
    await leaveRoom(as('host'), { sessionId }); // p1 herda a sala
    for (let i = 0; i < 200 && (await session(sessionId)).state !== 'FINISHED'; i++) await timeUp(sessionId, 'p1');
    expect((await session(sessionId)).state).toBe('FINISHED');
    await playAgain(as('p1'), { sessionId });
    const s = await session(sessionId);
    expect(s).toMatchObject({ state: 'WAITING', hostUid: 'p1', playerCount: 3 });
    expect(s.memberUids.sort()).toEqual(['p1', 'p2', 'p3']);
    expect(Object.keys(await scores(sessionId)).sort()).toEqual(['p1', 'p2', 'p3']);
    await joinRoom(as('host'), { pin, name: 'Volta', avatar: 'dino' }); // pode voltar a entrar pelo PIN
    expect((await session(sessionId)).playerCount).toBe(4);
    await startGame(as('p1'), { sessionId });
    // o jogo novo usa os mesmos números de ronda: as respostas do jogo anterior não podem contar
    expect((await db.collection(`ovr_sessions/${sessionId}/actions`).get()).size).toBe(0);
    expect((await db.collection(`ovr_sessions/${sessionId}/private`).get()).size).toBe(0);
    await timeUp(sessionId, 'p1');
    const n = (await session(sessionId)).round.n;
    if ((await session(sessionId)).round.phase === 'answer') await submitAnswer(as('p2'), { sessionId, n, answer: 0 });
    else await submitBet(as('p2'), { sessionId, n, bet: 'racha' });
  });

  it('pausa: o relógio para, não se responde, e ao retomar falta o mesmo tempo', async () => {
    const { sessionId, rounds } = await started(4);
    await timeUp(sessionId);
    t += 5000;
    expect(await reasonOf(pauseGame(as('p1'), { sessionId }))).toBe('not-host');
    await pauseGame(as('host'), { sessionId });
    let s = await session(sessionId);
    expect(s.state).toBe('PAUSED');
    expect(s.paused).toMatchObject({ state: 'PLAYING', remaining: GAME.answerMs - 5000 });
    expect(await reasonOf(submitAnswer(as('p1'), { sessionId, n: 1, answer: 0 }))).toBe('bad-state');
    t += 60_000; // um minuto parado
    expect(await advance(as('p1'), { sessionId, n: 1, phase: 'answer' })).toEqual({ advanced: false });
    await resumeGame(as('host'), { sessionId });
    s = await session(sessionId);
    expect(s.state).toBe('PLAYING');
    expect(s.round.deadline).toBe(t + GAME.answerMs - 5000);
    await submitAnswer(as('p1'), { sessionId, n: 1, answer: rounds[0].correct });
    expect(await reasonOf(resumeGame(as('host'), { sessionId }))).toBe('bad-state');
  });
});
