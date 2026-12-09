import { describe, expect, it } from 'vitest';
import { GAME, LANGS, MODES, type Mode } from '../../src/config.js';
import { BLUFFS } from '../../src/content/bluff.js';
import { CHALLENGES, CHALLENGE_TYPES } from '../../src/content/challenges.js';
import { QUIZ } from '../../src/content/quiz.js';
import { WHO } from '../../src/content/who.js';
import { planGame, prepareGame, scoreBluff, scoreChallenge, scoreWho } from '../../src/engine.js';

function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

describe('conteúdos', () => {
  it('quantidades pedidas: 100 perguntas de quiz e 50 desafios', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(100);
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(50);
    expect(BLUFFS.length).toBeGreaterThanOrEqual(30);
    expect(WHO.length).toBeGreaterThanOrEqual(30);
  });

  it('desafios, afirmações e perguntas sociais: identificadores únicos e texto nas três línguas', () => {
    for (const bank of [CHALLENGES, BLUFFS, WHO] as { id: string }[][]) expect(new Set(bank.map((i) => i.id)).size).toBe(bank.length);
    for (const c of CHALLENGES) {
      expect(CHALLENGE_TYPES).toContain(c.type);
      for (const lang of LANGS) expect(c.t[lang].trim().length, `${c.id} ${lang}`).toBeGreaterThan(10);
    }
    for (const b of BLUFFS) for (const lang of LANGS) {
      expect(b.t[lang].s.trim().length, `${b.id} ${lang}`).toBeGreaterThan(10);
      expect(b.t[lang].why.trim().length, `${b.id} ${lang}`).toBeGreaterThan(10);
    }
    for (const w of WHO) for (const lang of LANGS) expect(w.t[lang].trim().length, `${w.id} ${lang}`).toBeGreaterThan(10);
    for (const type of CHALLENGE_TYPES) expect(CHALLENGES.filter((c) => c.type === type).length, type).toBeGreaterThanOrEqual(5);
  });

  it('o bluff tem tantas verdades como mentiras', () => {
    expect(BLUFFS.filter((b) => b.truth).length).toBe(BLUFFS.filter((b) => !b.truth).length);
  });
});

describe('plano do jogo', () => {
  it('um modo: 8 rondas; vários modos: 10 rondas alternadas', () => {
    expect(planGame(['quiz']).map((p) => p.kind)).toEqual(['normal', 'normal', 'vai', 'normal', 'normal', 'vai', 'normal', 'normal']);
    expect(planGame(['who'])).toHaveLength(GAME.rounds);
    expect(planGame(['who']).every((p) => p.kind === 'normal')).toBe(true); // na votação não há VAI ou RACHA
    const all = planGame([...MODES]);
    expect(all.map((p) => p.mode)).toEqual(['quiz', 'challenges', 'bluff', 'who', 'quiz', 'challenges', 'bluff', 'who', 'quiz', 'challenges']);
    expect(all.map((p) => (p.kind === 'vai' ? p.mode : '-'))).toEqual(['-', '-', '-', '-', 'quiz', 'challenges', '-', '-', 'quiz', '-']);
  });

  it('com o número de rondas escolhido pelo anfitrião', () => {
    expect(planGame(['quiz'], 3).map((p) => p.kind)).toEqual(['normal', 'normal', 'vai']);
    expect(planGame([...MODES], 20)).toHaveLength(20);
    expect(planGame(['quiz', 'challenges'], 5).map((p) => p.mode)).toEqual(['quiz', 'challenges', 'quiz', 'challenges', 'quiz']);
    for (const adult of [false, true]) for (const m of MODES) {
      const g = prepareGame('pt-PT', adult, [m], seeded(3), undefined, 20);
      expect(new Set(g.map((r) => r.id)).size).toBe(20); // há conteúdo para 20 rondas de qualquer modo, sem repetir
    }
  });

  it('o VAI ou RACHA só calha em quiz ou desafio, em qualquer combinação de modos', () => {
    for (let mask = 1; mask < 16; mask++) {
      const modes = MODES.filter((_, i) => mask & (1 << i)) as Mode[];
      const plan = planGame(modes);
      for (const p of plan) if (p.kind === 'vai') expect(['quiz', 'challenges']).toContain(p.mode);
      if (modes.includes('quiz') || modes.includes('challenges')) expect(plan.filter((p) => p.kind === 'vai').length).toBeGreaterThanOrEqual(2);
      for (const m of modes) expect(plan.some((p) => p.mode === m)).toBe(true);
    }
  });

  it('prepara conteúdos sem repetições, na língua pedida e sem conteúdos de adultos quando o filtro está ligado', () => {
    const adultIds = new Set([...CHALLENGES, ...WHO, ...BLUFFS, ...QUIZ].filter((i) => i.adult).map((i) => i.id));
    expect(adultIds.size).toBeGreaterThan(0);
    for (let seed = 1; seed <= 40; seed++) {
      for (const lang of LANGS) {
        const rounds = prepareGame(lang, false, [...MODES], seeded(seed));
        expect(rounds).toHaveLength(GAME.roundsMixed);
        expect(new Set(rounds.map((r) => r.id)).size).toBe(rounds.length);
        for (const r of rounds) expect(adultIds.has(r.id), r.id).toBe(false);
        const ch = rounds.find((r) => r.mode === 'challenges')!;
        expect(ch.q).toBe(CHALLENGES.find((c) => c.id === ch.id)!.t[lang]);
        const bl = rounds.find((r) => r.mode === 'bluff')!;
        expect(bl.truth).toBe(BLUFFS.find((b) => b.id === bl.id)!.truth);
      }
    }
    const turns = prepareGame('en', true, ['challenges'], seeded(5)).map((r) => r.turn!);
    expect(turns.map((x) => x - turns[0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); // a vez roda por todos
  });
});

const ids = ['a', 'b', 'c', 'd'];

describe('sem repetições entre jogos da mesma sala', () => {
  it('o que a sala já viu só volta a sair quando os conteúdos novos se esgotam', () => {
    const used = new Set<string>();
    for (let game = 1; game <= 6; game++) {
      const rounds = prepareGame('pt-PT', false, [...MODES], seeded(game), used);
      for (const r of rounds) expect(used.has(r.id), `jogo ${game}: ${r.id} repetido`).toBe(false);
      for (const r of rounds) used.add(r.id);
    }
    // jogos só de quiz gastam o banco inteiro sem repetir nenhuma pergunta
    const seen = new Set<string>();
    for (let game = 1; game <= Math.floor(QUIZ.length / GAME.rounds); game++) for (const r of prepareGame('en', true, ['quiz'], seeded(game), seen)) seen.add(r.id);
    expect(seen.size).toBe(Math.floor(QUIZ.length / GAME.rounds) * GAME.rounds);
    // esgotadas as novas, o jogo continua com as já vistas
    expect(prepareGame('en', true, ['quiz'], seeded(99), new Set(QUIZ.map((q) => q.id)))).toHaveLength(GAME.rounds);
  });
});

describe('pontuação dos desafios', () => {
  it('cumprido +100, não cumprido 0; empate e falta de votos favorecem quem atuou', () => {
    expect(scoreChallenge('normal', 'a', ids, { b: { vote: 'yes' }, c: { vote: 'yes' }, d: { vote: 'no' } }).results.a).toMatchObject({ correct: true, delta: 100 });
    const failed = scoreChallenge('normal', 'a', ids, { b: { vote: 'no' }, c: { vote: 'no' }, d: { vote: 'yes' } });
    expect(failed).toMatchObject({ yes: 1, no: 2, approved: false, skipped: false });
    expect(failed.results.a.delta).toBe(0);
    expect(failed.results.b).toMatchObject({ vote: 'no', delta: 0 }); // votar não dá pontos
    expect(scoreChallenge('normal', 'a', ids, { b: { vote: 'yes' }, c: { vote: 'no' } }).approved).toBe(true);
    expect(scoreChallenge('normal', 'a', ids, {}).approved).toBe(true);
  });

  it('o voto de quem atua não conta', () => {
    expect(scoreChallenge('normal', 'a', ids, { a: { vote: 'yes' }, b: { vote: 'no' } }).approved).toBe(false);
  });

  it('VAI ou RACHA: VAI cumprido +200, VAI falhado −100, RACHA ou sem escolha passa com 0', () => {
    expect(scoreChallenge('vai', 'a', ids, { a: { bet: 'vai' }, b: { vote: 'yes' } }).results.a).toMatchObject({ bet: 'vai', delta: 200 });
    expect(scoreChallenge('vai', 'a', ids, { a: { bet: 'vai' }, b: { vote: 'no' } }).results.a).toMatchObject({ bet: 'vai', delta: -100 });
    expect(scoreChallenge('vai', 'a', ids, { a: { bet: 'racha' } })).toMatchObject({ skipped: true, approved: false });
    expect(scoreChallenge('vai', 'a', ids, {}).results.a).toMatchObject({ bet: 'racha', delta: 0 });
  });
});

describe('pontuação do bluff', () => {
  it('quem acerta +50; quem apresenta +100 se enganar pelo menos metade', () => {
    const r = scoreBluff(true, 'a', ids, { b: { vote: 'no' }, c: { vote: 'no' }, d: { vote: 'yes' } });
    expect(r).toMatchObject({ yes: 1, no: 2, fooled: 2 });
    expect(r.results.a).toMatchObject({ correct: true, delta: 100 });
    expect(r.results.d).toMatchObject({ correct: true, delta: 50, vote: 'yes' });
    expect(r.results.b).toMatchObject({ correct: false, delta: 0 });
    const lie = scoreBluff(false, 'a', ids, { b: { vote: 'no' }, c: { vote: 'no' }, d: { vote: 'yes' } });
    expect(lie.results.a.delta).toBe(0); // só enganou um em três
    expect(lie.results.b.delta).toBe(50);
    expect(scoreBluff(false, 'a', ids, {}).results.a.delta).toBe(0); // sem votos ninguém foi enganado
    expect(scoreBluff(true, 'a', ids, { a: { vote: 'yes' } }).results.a.delta).toBe(0); // não vota na própria afirmação
  });
});

describe('pontuação do «Quem É Que…?»', () => {
  it('quem votou no mais votado +50; empates contam para todos os primeiros', () => {
    const r = scoreWho(ids, { a: { vote: 'b' }, b: { vote: 'c' }, c: { vote: 'b' }, d: { vote: 'b' } });
    expect(r.counts).toEqual({ b: 3, c: 1 });
    expect(r.top).toEqual(['b']);
    expect(Object.fromEntries(ids.map((i) => [i, r.results[i].delta]))).toEqual({ a: 50, b: 0, c: 50, d: 50 });
    const tie = scoreWho(ids, { a: { vote: 'b' }, b: { vote: 'a' } });
    expect(tie.top).toEqual(['a', 'b']);
    expect(tie.results.a.delta + tie.results.b.delta).toBe(100);
  });

  it('votos em si próprio ou em quem não joga não contam', () => {
    const r = scoreWho(ids, { a: { vote: 'a' }, b: { vote: 'zz' } });
    expect(r.top).toEqual([]);
    expect(Object.values(r.results).every((x) => x.delta === 0)).toBe(true);
  });
});

describe('prémios do fim do jogo', () => {
  it('cada prémio vai para quem tem mais, só acima do mínimo, e num empate é de todos', async () => {
    const { awardsFor } = await import('../../src/engine.js');
    const a = awardsFor([
      { id: 'ana', stats: { bestStreak: 4, vaiWins: 1, challengesDone: 0, fooled: 3, caught: 1 } },
      { id: 'bob', stats: { bestStreak: 4, vaiWins: 0, challengesDone: 1, fooled: 0, caught: 2 } },
      { id: 'cat', stats: { bestStreak: 1 } },
    ]);
    expect(a).toEqual([
      { kind: 'streak', value: 4, uids: ['ana', 'bob'] },
      { kind: 'daredevil', value: 1, uids: ['ana'] },
      { kind: 'performer', value: 1, uids: ['bob'] },
      { kind: 'bluffer', value: 3, uids: ['ana'] },
      { kind: 'detective', value: 2, uids: ['bob'] },
    ]);
  });
  it('sem mérito não há prémio: sequência de 1 ou ninguém a apanhar dois bluffs', async () => {
    const { awardsFor } = await import('../../src/engine.js');
    expect(awardsFor([{ id: 'a', stats: { bestStreak: 1, caught: 1 } }, { id: 'b', stats: {} }])).toEqual([]);
  });
});
