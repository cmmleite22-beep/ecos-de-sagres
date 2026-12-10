import { describe, expect, it } from 'vitest';
import { QUIZ, CATEGORIES } from '../../src/content/quiz.js';
import { LANGS } from '../../src/config.js';
import { prepareRounds, roundKind, scoreRound, shuffle, teamStandings } from '../../src/engine.js';
import { DEFAULT_SCORING } from '../../src/config.js';

/** Gerador determinístico para os testes. */
function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

describe('banco de perguntas', () => {
  it('tem identificadores únicos e textos completos nas três línguas', () => {
    expect(new Set(QUIZ.map((q) => q.id)).size).toBe(QUIZ.length);
    for (const item of QUIZ) {
      expect(CATEGORIES).toContain(item.cat);
      for (const lang of LANGS) {
        const t = item.t[lang];
        expect(t.q.trim().length, `${item.id} ${lang}`).toBeGreaterThan(5);
        expect(t.o).toHaveLength(4);
        expect(new Set(t.o).size, `${item.id} ${lang}: opções repetidas`).toBe(4);
        for (const o of t.o) expect(o.trim()).not.toBe('');
      }
    }
  });
});

describe('preparar um jogo', () => {
  it('não repete perguntas e a opção certa aponta sempre para a resposta verdadeira', () => {
    for (const lang of LANGS) {
      const rounds = prepareRounds(lang, false, 8, seeded(7));
      expect(rounds).toHaveLength(8);
      expect(new Set(rounds.map((r) => r.id)).size).toBe(8);
      for (const r of rounds) {
        const source = QUIZ.find((q) => q.id === r.id)!;
        expect(r.options[r.correct]).toBe(source.t[lang].o[0]);
        expect([...r.options].sort()).toEqual([...source.t[lang].o].sort());
      }
    }
  });
  it('baralha a posição da resposta certa', () => {
    const positions = new Set(prepareRounds('pt-PT', false, 30, seeded(3)).map((r) => r.correct));
    expect(positions.size).toBeGreaterThan(2);
  });
  it('as rondas 3 e 6 são VAI ou RACHA', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(roundKind)).toEqual(['normal', 'normal', 'vai', 'normal', 'normal', 'vai', 'normal', 'normal']);
    expect(prepareRounds('en', false, 8, seeded(1)).map((r) => r.kind)[2]).toBe('vai');
  });
  it('o filtro de adultos tira as perguntas marcadas', () => {
    const bank = [...QUIZ.slice(0, 3), { ...QUIZ[3], id: 'x', adult: true }];
    expect(prepareRounds('pt-PT', false, 10, seeded(1), bank).map((r) => r.id)).not.toContain('x');
    expect(prepareRounds('pt-PT', true, 10, seeded(1), bank).map((r) => r.id)).toContain('x');
  });
  it('baralhar mantém todos os elementos', () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded(9)).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('pontuação', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it('ronda normal: certa +100, errada 0, sem resposta 0, mais rápida +25', () => {
    const { results, fastest } = scoreRound('normal', 2, ids, {
      a: { answer: 2, answerMs: 5000 }, b: { answer: 2, answerMs: 3000 }, c: { answer: 1, answerMs: 1000 },
    });
    expect(results.a).toMatchObject({ correct: true, delta: 100, bonus: 0, bet: null });
    expect(results.b).toMatchObject({ correct: true, delta: 125, bonus: 25 });
    expect(results.c).toMatchObject({ correct: false, delta: 0, answer: 1 });
    expect(results.d).toMatchObject({ correct: false, delta: 0, answer: null });
    expect(fastest).toBe('b'); // a errada mais rápida não conta
  });
  it('VAI ou RACHA: VAI certo +200, VAI errado −100, RACHA 0, sem escolha fica em RACHA', () => {
    const { results } = scoreRound('vai', 0, ids, {
      a: { bet: 'vai', answer: 0, answerMs: 4000 }, b: { bet: 'vai', answer: 3, answerMs: 2000 }, c: { bet: 'racha', answer: 0, answerMs: 100 },
    });
    expect(results.a).toMatchObject({ bet: 'vai', correct: true, delta: 225, bonus: 25 });
    expect(results.b).toMatchObject({ bet: 'vai', correct: false, delta: -100 });
    expect(results.c).toMatchObject({ bet: 'racha', delta: 0, correct: false, answer: null }); // RACHA não ganha nem com a certa
    expect(results.d).toMatchObject({ bet: 'racha', delta: 0 });
  });
  it('VAI sem responder perde pontos; ninguém acerta, ninguém leva bónus', () => {
    const { results, fastest } = scoreRound('vai', 1, ['a', 'b'], { a: { bet: 'vai' }, b: { bet: 'vai', answer: 0, answerMs: 10 } });
    expect(results.a.delta).toBe(-100);
    expect(results.b.delta).toBe(-100);
    expect(fastest).toBeNull();
  });
});

describe('ranking por equipas (preparado para uma versão futura)', () => {
  it('sem equipas, ou só com uma, não há ranking', () => {
    expect(teamStandings([{ id: 'a', score: 10 }, { id: 'b', score: 5 }])).toBeNull();
    expect(teamStandings([{ id: 'a', team: 'azul', score: 10 }, { id: 'b', team: 'azul', score: 5 }])).toBeNull();
  });
  it('ordena pela média (equipas de tamanhos diferentes), desempata pelo total e partilha lugares', () => {
    const s = teamStandings([
      { id: 'a', team: 'azul', score: 300 }, { id: 'b', team: 'azul', score: 100 }, // média 200, total 400
      { id: 'c', team: 'verde', score: 250 }, // média 250
      { id: 'd', team: 'rosa', score: 200 }, { id: 'e', team: 'rosa', score: 200 }, // média 200, total 400: empata com azul
      { id: 'f', team: 'x y', score: 999 }, { id: 'g', score: 999 }, // código inválido e sem equipa ficam de fora
    ])!;
    expect(s.map((t) => [t.team, t.place, t.average, t.total])).toEqual([
      ['verde', 1, 250, 250], ['azul', 2, 200, 400], ['rosa', 2, 200, 400],
    ]);
    expect(s[1].members).toEqual(['a', 'b']);
  });
});

describe('pontuação configurável', () => {
  it('os pontos vêm do objeto de pontuação recebido', () => {
    const custom = { ...DEFAULT_SCORING, correct: 70, speedBonus: 5 };
    const { results } = scoreRound('normal', 0, ['a', 'b'], { a: { answer: 0, answerMs: 1 }, b: { answer: 0, answerMs: 2 } }, custom);
    expect(results.a.delta).toBe(75);
    expect(results.b.delta).toBe(70);
  });
});
