import { describe, expect, it } from 'vitest';
import { everyoneIn, trackFor } from '../../src/tv/fx';
import { TRACKS, songOf, stepLen } from '../../src/tv/music';
import type { RoomView } from '../../src/shared/backend';

const player = (uid: string, connected = true) => ({ uid, connected });
const view = (state: string, round: Record<string, unknown> | null, players = [player('a'), player('b'), player('c')]): RoomView =>
  ({ session: { state, round }, players } as unknown as RoomView);
const round = (phase: string, answered: string[] = [], actor = '') => ({ phase, answered, actor, n: 1, mode: 'quiz' });

describe('música de fundo da TV', () => {
  it('cada momento do jogo tem a sua faixa', () => {
    expect(trackFor(view('WAITING', null))).toBe('lobby');
    expect(trackFor(view('PLAYING', round('countdown')))).toBe('none');
    expect(trackFor(view('PLAYING', round('answer')))).toBe('think');
    expect(trackFor(view('PLAYING', round('bet')))).toBe('bet');
    expect(trackFor(view('VOTING', round('vote')))).toBe('think');
    expect(trackFor(view('PLAYING', round('reveal')))).toBe('results');
    expect(trackFor(view('FINISHED', null))).toBe('victory');
  });
  it('o rufar só começa quando já responderam todos os que tinham de responder', () => {
    expect(everyoneIn(view('PLAYING', round('answer', ['a', 'b'])))).toBe(false);
    expect(everyoneIn(view('PLAYING', round('answer', ['a', 'b', 'c'])))).toBe(true);
    // quem caiu da sala não conta; no desafio quem atua não vota
    expect(everyoneIn(view('PLAYING', round('answer', ['a', 'b']), [player('a'), player('b'), player('c', false)]))).toBe(true);
    expect(everyoneIn(view('VOTING', round('vote', ['a', 'b'], 'c')))).toBe(true);
    // a aposta do VAI/RACHA é seguida de uma pergunta, não de uma revelação
    expect(everyoneIn(view('PLAYING', round('bet', ['a', 'b', 'c'])))).toBe(false);
  });
  it('as faixas têm andamentos de concurso e a de pensar acelera no fim do prazo', () => {
    for (const t of TRACKS) expect(songOf(t as Exclude<typeof t, 'none'>).bpm).toBeGreaterThanOrEqual(90);
    expect(stepLen('think', true)).toBeLessThan(stepLen('think', false));
    expect(stepLen('lobby', true)).toBe(stepLen('lobby', false));
  });
});
