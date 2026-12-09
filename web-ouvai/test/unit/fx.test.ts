import { describe, expect, it } from 'vitest';
import { movement, type Player } from '../../src/shared/model';
import { buzzFor } from '../../src/shared/feel';
import type { RoomView } from '../../src/shared/backend';

const p = (uid: string, seat: number, score: number): Player =>
  ({ uid, seat, score, name: uid, avatar: 'raio', connected: true, isHost: seat === 0 } as unknown as Player);

describe('classificação entre rondas', () => {
  it('diz quem subiu e quem desceu com os pontos da ronda', () => {
    // antes: Ana 300, Bob 200, Carmen 100; nesta ronda Carmen +250 e Ana −100
    const players = [p('ana', 0, 200), p('bob', 1, 200), p('carmen', 2, 350)];
    const m = movement(players, { ana: -100, carmen: 250 });
    expect(m.carmen).toEqual({ before: 3, after: 1, prevScore: 100 });
    expect(m.ana).toEqual({ before: 1, after: 2, prevScore: 300 });
    expect(m.bob).toEqual({ before: 2, after: 2, prevScore: 200 });
  });
  it('sem pontos na ronda ninguém muda de lugar', () => {
    const players = [p('a', 0, 100), p('b', 1, 100), p('c', 2, 0)];
    const m = movement(players, {});
    expect(Object.values(m).every((x) => x.before === x.after)).toBe(true);
    expect(m.a.after).toBe(1);
    expect(m.b.after).toBe(1); // empate: mesmo lugar
  });
  it('na 1.ª ronda, com todos a zero, não há setas: a classificação só agora se forma', () => {
    const m = movement([p('a', 0, 125), p('b', 1, 100), p('c', 2, 0)], { a: 125, b: 100 });
    expect(Object.values(m).every((x) => x.before === x.after)).toBe(true);
    expect(m.a.prevScore).toBe(0);
  });
});

const view = (state: string, round: Record<string, unknown> | null): RoomView =>
  ({ session: { state, round }, players: [] } as unknown as RoomView);

describe('vibração no comando', () => {
  it('toque curto quando é preciso escolher ou responder', () => {
    expect(buzzFor(view('PLAYING', { phase: 'answer', mode: 'quiz' }), 'me')).toBe(60);
    expect(buzzFor(view('PLAYING', { phase: 'bet', mode: 'quiz' }), 'me')).toBe(60);
  });
  it('no desafio só vibra para quem atua, e a votação não vibra para quem é julgado', () => {
    expect(buzzFor(view('PLAYING', { phase: 'bet', mode: 'challenges', actor: 'other' }), 'me')).toBeNull();
    expect(buzzFor(view('PLAYING', { phase: 'show', mode: 'challenges', actor: 'me' }), 'me')).toEqual([60, 40, 60]);
    expect(buzzFor(view('VOTING', { phase: 'vote', mode: 'challenges', actor: 'me' }), 'me')).toBeNull();
    expect(buzzFor(view('VOTING', { phase: 'vote', mode: 'who', actor: '' }), 'me')).toBe(60);
  });
  it('na revelação: dois toques se ganhou, um longo se perdeu, nada se ficou igual', () => {
    const rev = (delta: number) => view('PLAYING', { phase: 'reveal', mode: 'quiz', reveal: { players: { me: { delta } } } });
    expect(buzzFor(rev(125), 'me')).toEqual([40, 60, 40]);
    expect(buzzFor(rev(-100), 'me')).toBe(250);
    expect(buzzFor(rev(0), 'me')).toBeNull();
  });
  it('em pausa não vibra; no fim do jogo vibra a festejar', () => {
    expect(buzzFor(view('PAUSED', { phase: 'answer', mode: 'quiz' }), 'me')).toBeNull();
    expect(buzzFor(view('FINISHED', null), 'me')).toEqual([80, 60, 80, 60, 200]);
  });
});
