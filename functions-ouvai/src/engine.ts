// Regras puras do jogo (sem Firebase): escolher perguntas, baralhar opções e calcular a pontuação de uma ronda.
// Tudo o que dá ou tira pontos passa por aqui, e só o servidor chama estas funções.
import { DEFAULT_SCORING, GAME, type Lang } from './config.js';
import { QUIZ, type Category, type QuizItem } from './content/quiz.js';

export type Rand = () => number;
export type Bet = 'vai' | 'racha';
export type RoundKind = 'normal' | 'vai';

/** Uma ronda preparada: guardada em segredo até chegar a sua vez (a resposta certa nunca sai antes da revelação). */
export interface PreparedRound {
  id: string;
  cat: Category;
  kind: RoundKind;
  q: string;
  options: string[];
  correct: number;
}

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const roundKind = (n: number): RoundKind => (n % GAME.vaiEvery === 0 ? 'vai' : 'normal');

/** Escolhe as perguntas de um jogo: sem repetições, na língua da sessão, sem conteúdos de adultos se o filtro estiver ligado. */
export function prepareRounds(lang: Lang, adultContent: boolean, count: number, rand: Rand, bank: readonly QuizItem[] = QUIZ): PreparedRound[] {
  const pool = bank.filter((item) => adultContent || !item.adult);
  return shuffle(pool, rand).slice(0, count).map((item, i) => {
    const text = item.t[lang];
    const order = shuffle([0, 1, 2, 3], rand);
    return { id: item.id, cat: item.cat, kind: roundKind(i + 1), q: text.q, options: order.map((k) => text.o[k]), correct: order.indexOf(0) };
  });
}

export interface PlayerAction { bet?: Bet; answer?: number; answerMs?: number }
export interface PlayerResult { bet: Bet | null; answer: number | null; correct: boolean; delta: number; bonus: number }

/**
 * Pontuação de uma ronda de quiz.
 *  • ronda normal: certa +100, errada ou sem resposta 0;
 *  • ronda VAI ou RACHA: VAI e acerta +200, VAI e falha (ou não responde) −100, RACHA 0 (quem não escolhe fica em RACHA);
 *  • bónus de velocidade +25 para a resposta certa mais rápida que valeu pontos.
 */
export function scoreRound(
  kind: RoundKind, correct: number, playerIds: readonly string[], actions: Readonly<Record<string, PlayerAction | undefined>>,
  scoring: typeof DEFAULT_SCORING = DEFAULT_SCORING,
): { results: Record<string, PlayerResult>; fastest: string | null } {
  const results: Record<string, PlayerResult> = {};
  let fastest: string | null = null;
  let best = Infinity;
  for (const uid of playerIds) {
    const a = actions[uid] ?? {};
    const answer = typeof a.answer === 'number' ? a.answer : null;
    const right = answer === correct;
    let bet: Bet | null = null;
    let delta: number;
    if (kind === 'vai') {
      bet = a.bet === 'vai' ? 'vai' : 'racha';
      delta = bet === 'racha' ? 0 : right ? scoring.vaiCorrect : scoring.vaiWrong;
    } else {
      delta = right ? scoring.correct : scoring.wrong;
    }
    const counts = right && delta > 0;
    results[uid] = { bet, answer: kind === 'vai' && bet === 'racha' ? null : answer, correct: counts, delta, bonus: 0 };
    const ms = typeof a.answerMs === 'number' ? a.answerMs : Infinity;
    if (counts && ms < best) { best = ms; fastest = uid; }
  }
  if (fastest) {
    results[fastest].bonus = scoring.speedBonus;
    results[fastest].delta += scoring.speedBonus;
  }
  return { results, fastest };
}
