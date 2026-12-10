import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SCORING } from '../../src/config.js';
import type { PreparedRound } from '../../src/engine.js';
import { advance, startGame, submitAnswer } from '../../src/game.js';
import { createRoom, joinRoom } from '../../src/rooms.js';
import { SCORING_DOC, loadScoring, parseScoring, resetScoringCache } from '../../src/settings.js';
import { clearDb, ctx, db, roomInput } from './helpers.js';

let t = 1_000_000;
const as = (uid: string) => ctx(uid, () => t, () => 0.42);
const session = async (sid: string) => (await db.collection('ovr_sessions').doc(sid).get()).data()!;

async function firstRound() {
  const { sessionId, pin } = await createRoom(as('host'), roomInput({ modes: ['quiz'] }));
  await joinRoom(as('p1'), { pin, name: 'J1', avatar: 'dino' });
  await startGame(as('host'), { sessionId });
  const rounds = (await db.doc(`ovr_sessions/${sessionId}/secret/game`).get()).get('rounds') as PreparedRound[];
  t = (await session(sessionId)).round.deadline;
  const ps = await db.collection(`ovr_sessions/${sessionId}/players`).get();
  await Promise.all(ps.docs.map((p) => p.ref.update({ lastSeen: Timestamp.fromMillis(t) })));
  await advance(as('host'), { sessionId, n: 0, phase: 'countdown' });
  return { sessionId, rounds };
}

beforeEach(async () => { t = 1_000_000; await clearDb(); resetScoringCache(); });

describe('pontuação configurável (ovr_config/scoring)', () => {
  it('cria o documento com os valores por omissão e não o volta a mudar', async () => {
    expect(await loadScoring(db, t)).toEqual(DEFAULT_SCORING);
    expect((await db.doc(SCORING_DOC).get()).data()).toMatchObject(DEFAULT_SCORING);
    await db.doc(SCORING_DOC).update({ correct: 150 });
    resetScoringCache();
    expect((await loadScoring(db, t)).correct).toBe(150);
    expect((await db.doc(SCORING_DOC).get()).get('correct')).toBe(150);
  });

  it('campos inválidos ficam com o valor por omissão', () => {
    expect(parseScoring({ correct: 'muito', wrong: 2.5, vaiCorrect: 5000, vaiWrong: -50, speedBonus: 0 }))
      .toEqual({ ...DEFAULT_SCORING, vaiWrong: -50, speedBonus: 0 });
    expect(parseScoring(undefined)).toEqual(DEFAULT_SCORING);
  });

  it('um jogo novo usa os pontos da consola e mostra-os na sessão; o jogo a decorrer não muda', async () => {
    await db.doc(SCORING_DOC).set({ correct: 70, speedBonus: 5, vaiCorrect: 300, vaiWrong: -150 });
    const { sessionId, rounds } = await firstRound();
    expect((await session(sessionId)).points).toEqual({ quiz: 70, speed: 5, vaiWin: 300, vaiLose: -150, vote: DEFAULT_SCORING.voteWon, challenge: DEFAULT_SCORING.challengeDone });
    // a meio do jogo alguém muda a configuração: este jogo continua com os pontos com que começou
    await db.doc(SCORING_DOC).set({ correct: 1 });
    resetScoringCache();
    const right = rounds[0].correct!;
    await submitAnswer(as('p1'), { sessionId, n: 1, answer: right });
    t += 1000;
    await submitAnswer(as('host'), { sessionId, n: 1, answer: right });
    const s = await session(sessionId);
    expect(s.round.reveal.players.p1).toMatchObject({ delta: 75, bonus: 5 });
    expect(s.round.reveal.players.host).toMatchObject({ delta: 70 });
  });
});
