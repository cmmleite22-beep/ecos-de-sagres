// Regras puras do jogo (sem Firebase): escolher perguntas, baralhar opções e calcular a pontuação de uma ronda.
// Tudo o que dá ou tira pontos passa por aqui, e só o servidor chama estas funções.
import type { Scoring } from './settings.js';
import { DEFAULT_SCORING, GAME, MODES, type Lang, type Mode } from './config.js';
import { QUIZ, type QuizItem } from './content/quiz.js';
import { BUILT_IN, type Library } from './library.js';

export type Rand = () => number;
export type Bet = 'vai' | 'racha';
export type RoundKind = 'normal' | 'vai';

/** Uma ronda preparada: guardada em segredo até chegar a sua vez (a resposta certa nunca sai antes da revelação). */
export interface PreparedRound {
  /** Modo da ronda (as rondas antigas, só de quiz, não tinham este campo). */
  mode?: Mode;
  id: string;
  /** Tema do quiz, tipo de desafio, ou o nome do modo. */
  cat: string;
  kind: RoundKind;
  /** Pergunta, desafio ou afirmação. */
  q: string;
  options?: string[];
  correct?: number;
  /** Bluff: se a afirmação é verdadeira e a explicação que aparece na revelação. */
  truth?: boolean;
  why?: string;
  /** Desafio e bluff: a vez (0, 1, 2, …) que decide quem atua, rodando pelos lugares. */
  turn?: number;
  /** Desafio em grupo (quem está na vez lidera e todos entram). */
  group?: boolean;
  /** Nome do tema na língua da sala (para a app e a TV mostrarem temas acrescentados na consola). */
  catName?: string;
}

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const NONE: ReadonlySet<string> = new Set();
/** Põe à frente os conteúdos que esta sala ainda não viu (a ordem ao acaso mantém-se dentro de cada grupo). */
function freshFirst<T extends { id: string }>(items: T[], used: ReadonlySet<string>): T[] {
  return used.size ? [...items.filter((i) => !used.has(i.id)), ...items.filter((i) => used.has(i.id))] : items;
}

export const roundKind = (n: number): RoundKind => (n % GAME.vaiEvery === 0 ? 'vai' : 'normal');

/** Escolhe as perguntas de um jogo: sem repetições, na língua da sessão, sem conteúdos de adultos se o filtro estiver ligado. */
export function prepareRounds(
  lang: Lang, adultContent: boolean, count: number, rand: Rand, bank: readonly QuizItem[] = QUIZ, used: ReadonlySet<string> = NONE,
): PreparedRound[] {
  const pool = bank.filter((item) => adultContent || !item.adult);
  return freshFirst(shuffle(pool, rand), used).slice(0, count).map((item, i) => {
    const text = item.t[lang];
    const order = shuffle([0, 1, 2, 3], rand);
    return { mode: 'quiz' as Mode, id: item.id, cat: item.cat, kind: roundKind(i + 1), q: text.q, options: order.map((k) => text.o[k]), correct: order.indexOf(0) };
  });
}

export interface PlayerAction { bet?: Bet; answer?: number; answerMs?: number; vote?: string }
export interface PlayerResult { bet: Bet | null; answer: number | null; correct: boolean; delta: number; bonus: number; vote?: string }

/**
 * Pontuação de uma ronda de quiz.
 *  • ronda normal: certa +100, errada ou sem resposta 0;
 *  • ronda VAI ou RACHA: VAI e acerta +200, VAI e falha (ou não responde) −100, RACHA 0 (quem não escolhe fica em RACHA);
 *  • bónus de velocidade +25 para a resposta certa mais rápida que valeu pontos.
 */
export function scoreRound(
  kind: RoundKind, correct: number, playerIds: readonly string[], actions: Readonly<Record<string, PlayerAction | undefined>>,
  scoring: Scoring = DEFAULT_SCORING,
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

// ---------- jogo com vários modos ----------

/** Só o quiz e os desafios têm VAI ou RACHA (no bluff e na votação não há nada para arriscar). */
const CAN_VAI: readonly Mode[] = ['quiz', 'challenges'];

/**
 * Ordem dos modos e das rondas VAI ou RACHA: os modos escolhidos alternam pela ordem fixa do jogo;
 * de 3 em 3 rondas há um VAI ou RACHA, que passa para a ronda seguinte de quiz ou desafio se calhar noutro modo.
 */
export function planGame(modes: readonly Mode[], rounds: number | null = null): { mode: Mode; kind: RoundKind }[] {
  const chosen = MODES.filter((m) => modes.includes(m));
  const total = rounds ?? (chosen.length > 1 ? GAME.roundsMixed : GAME.rounds);
  const plan: { mode: Mode; kind: RoundKind }[] = [];
  let owed = 0;
  for (let n = 1; n <= total; n++) {
    const mode = chosen[(n - 1) % chosen.length];
    if (n % GAME.vaiEvery === 0) owed++;
    const vai = owed > 0 && CAN_VAI.includes(mode);
    if (vai) owed--;
    plan.push({ mode, kind: vai ? 'vai' : 'normal' });
  }
  return plan;
}

/**
 * Prepara um jogo inteiro: conteúdos sem repetições, na língua da sessão e com o filtro de adultos do anfitrião.
 * `used` são os conteúdos que a sala já viu em jogos anteriores: só voltam a sair quando os novos se esgotam.
 */
export function prepareGame(
  lang: Lang, adultContent: boolean, modes: readonly Mode[], rand: Rand, used: ReadonlySet<string> = NONE, rounds: number | null = null,
  lib: Library = BUILT_IN,
): PreparedRound[] {
  const plan = planGame(modes, rounds);
  const allowed = <T extends { id: string; adult?: boolean }>(items: readonly T[]) => freshFirst(shuffle(items.filter((i) => adultContent || !i.adult), rand), used);
  const quiz = prepareRounds(lang, adultContent, plan.filter((p) => p.mode === 'quiz').length, rand, lib.quiz, used);
  const challenges = allowed(lib.challenges);
  // bluff: verdades e mentiras alternadas ao acaso, para não se adivinhar pelo padrão
  const bluffs = allowed(lib.bluffs);
  const who = allowed(lib.who);
  let turn = Math.floor(rand() * 1000);
  const named = (r: PreparedRound): PreparedRound => {
    const name = lib.catNames[r.cat]?.[lang];
    return name ? { ...r, catName: name } : r;
  };
  return plan.map(({ mode, kind }): PreparedRound => {
    switch (mode) {
      case 'quiz': return named({ ...quiz.shift()!, kind });
      case 'challenges': { const c = challenges.shift()!; return named({ mode, id: c.id, cat: c.type, kind, q: c.t[lang], turn: turn++, ...(c.group ? { group: true } : {}) }); }
      case 'bluff': { const b = bluffs.shift()!; return { mode, id: b.id, cat: 'bluff', kind, q: b.t[lang].s, truth: b.truth, why: b.t[lang].why, turn: turn++ }; }
      case 'who': { const w = who.shift()!; return named({ mode, id: w.id, cat: w.cat ?? 'who', kind, q: w.t[lang] }); }
    }
  });
}

export type Vote = 'yes' | 'no';
const blank = (ids: readonly string[]): Record<string, PlayerResult> =>
  Object.fromEntries(ids.map((id) => [id, { bet: null, answer: null, correct: false, delta: 0, bonus: 0 }]));
const tally = (voters: readonly string[], actions: Readonly<Record<string, PlayerAction | undefined>>) => {
  let yes = 0, no = 0;
  for (const id of voters) { const v = actions[id]?.vote; if (v === 'yes') yes++; else if (v === 'no') no++; }
  return { yes, no };
};

/**
 * «Faz-te à Vida!»: os outros votam se o desafio foi cumprido (o empate e a falta de votos favorecem quem atuou).
 *  • ronda normal: cumprido +100, não cumprido 0;
 *  • VAI ou RACHA: VAI e cumpre +200, VAI e não cumpre −100, RACHA (ou sem escolha) passa a vez com 0.
 */
export function scoreChallenge(
  kind: RoundKind, actor: string | null, playerIds: readonly string[], actions: Readonly<Record<string, PlayerAction | undefined>>,
  scoring: Scoring = DEFAULT_SCORING,
): { results: Record<string, PlayerResult>; yes: number; no: number; approved: boolean; skipped: boolean } {
  const results = blank(playerIds);
  const { yes, no } = tally(playerIds.filter((id) => id !== actor), actions);
  for (const id of playerIds) if (id !== actor && actions[id]?.vote) results[id].vote = actions[id]!.vote;
  const bet: Bet | null = kind === 'vai' ? (actor && actions[actor]?.bet === 'vai' ? 'vai' : 'racha') : null;
  const skipped = bet === 'racha' || !actor || !(actor in results);
  const approved = !skipped && yes >= no;
  if (actor && actor in results) {
    const delta = skipped ? 0 : kind === 'vai' ? (approved ? scoring.vaiCorrect : scoring.vaiWrong) : approved ? scoring.challengeDone : 0;
    results[actor] = { ...results[actor], bet, correct: approved, delta };
  }
  return { results, yes, no, approved, skipped };
}

/**
 * «Papo ou Verdade?»: quem acerta se a afirmação é verdade ganha +50;
 * quem a apresentou ganha +100 se enganou pelo menos metade de quem votou.
 */
export function scoreBluff(
  truth: boolean, actor: string | null, playerIds: readonly string[], actions: Readonly<Record<string, PlayerAction | undefined>>,
  scoring: Scoring = DEFAULT_SCORING,
): { results: Record<string, PlayerResult>; yes: number; no: number; fooled: number } {
  const results = blank(playerIds);
  const voters = playerIds.filter((id) => id !== actor);
  const { yes, no } = tally(voters, actions);
  const right: Vote = truth ? 'yes' : 'no';
  for (const id of voters) {
    const v = actions[id]?.vote;
    if (v !== 'yes' && v !== 'no') continue;
    results[id] = { ...results[id], vote: v, correct: v === right, delta: v === right ? scoring.voteWon : 0 };
  }
  const fooled = truth ? no : yes;
  if (actor && actor in results) {
    const won = yes + no > 0 && fooled * 2 >= yes + no;
    results[actor] = { ...results[actor], correct: won, delta: won ? scoring.challengeDone : 0 };
  }
  return { results, yes, no, fooled };
}

/** «Quem É Que…?»: cada um vota em segredo noutro jogador; quem votou no mais votado ganha +50 (num empate ganham todos os que votaram nos primeiros). */
export function scoreWho(
  playerIds: readonly string[], actions: Readonly<Record<string, PlayerAction | undefined>>,
  scoring: Scoring = DEFAULT_SCORING,
): { results: Record<string, PlayerResult>; counts: Record<string, number>; top: string[] } {
  const results = blank(playerIds);
  const counts: Record<string, number> = {};
  for (const id of playerIds) {
    const v = actions[id]?.vote;
    if (typeof v === 'string' && v !== id && playerIds.includes(v)) counts[v] = (counts[v] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(counts));
  const top = max > 0 ? playerIds.filter((id) => counts[id] === max) : [];
  for (const id of playerIds) {
    const v = actions[id]?.vote;
    if (typeof v === 'string' && top.includes(v)) results[id] = { ...results[id], correct: true, delta: scoring.voteWon };
  }
  return { results, counts, top };
}

// ---------- prémios do fim do jogo ----------

/** Contadores que o servidor guarda em cada jogador ao longo do jogo. */
export interface PlayerStats { bestStreak: number; vaiWins: number; challengesDone: number; fooled: number; caught: number }
export type AwardKind = 'streak' | 'daredevil' | 'performer' | 'bluffer' | 'detective';
export interface Award { kind: AwardKind; uids: string[]; value: number }

/** Mínimo para cada prémio: abaixo disto ninguém o merece (uma sequência de 1 não é sequência). */
const AWARD_MIN: Record<AwardKind, number> = { streak: 2, daredevil: 1, performer: 1, bluffer: 1, detective: 2 };
const AWARD_STAT: Record<AwardKind, keyof PlayerStats> = {
  streak: 'bestStreak', daredevil: 'vaiWins', performer: 'challengesDone', bluffer: 'fooled', detective: 'caught',
};

/**
 * Prémios do fim do jogo, só elogios: maior sequência de acertos, mais VAI ganhos, mais desafios cumpridos,
 * quem enganou mais gente no bluff e quem apanhou mais bluffs. Num empate o prémio é de todos os empatados.
 */
export function awardsFor(players: readonly { id: string; stats: Partial<PlayerStats> }[]): Award[] {
  const out: Award[] = [];
  for (const kind of Object.keys(AWARD_STAT) as AwardKind[]) {
    const stat = AWARD_STAT[kind];
    const value = Math.max(0, ...players.map((p) => p.stats[stat] ?? 0));
    if (value < AWARD_MIN[kind]) continue;
    out.push({ kind, value, uids: players.filter((p) => (p.stats[stat] ?? 0) === value).map((p) => p.id) });
  }
  return out;
}

/**
 * Ranking por equipas (preparado para uma versão futura: hoje nenhum ecrã escolhe equipas).
 * Cada jogador pode ter no seu documento um campo `team` (código curto, só escrito pelo servidor). Quando, no fim do
 * jogo, há pelo menos duas equipas, a sessão recebe `teams` com a classificação. As equipas podem ter tamanhos
 * diferentes, por isso ordena-se pela média de pontos por jogador (desempate pelo total); empates partilham o lugar.
 */
export interface TeamStanding { team: string; members: string[]; total: number; average: number; place: number }
export const TEAM_CODE = /^[a-z0-9_-]{1,20}$/i;

export function teamStandings(players: readonly { id: string; team?: unknown; score?: unknown }[]): TeamStanding[] | null {
  const byTeam = new Map<string, { members: string[]; total: number }>();
  for (const p of players) {
    if (typeof p.team !== 'string' || !TEAM_CODE.test(p.team)) continue;
    const g = byTeam.get(p.team) ?? { members: [], total: 0 };
    g.members.push(p.id);
    g.total += typeof p.score === 'number' ? p.score : 0;
    byTeam.set(p.team, g);
  }
  if (byTeam.size < 2) return null;
  const list = [...byTeam].map(([team, g]) => ({ team, members: g.members, total: g.total, average: Math.round(g.total / g.members.length), place: 0 }))
    .sort((a, b) => b.average - a.average || b.total - a.total || a.team.localeCompare(b.team));
  list.forEach((s, i) => { s.place = i > 0 && s.average === list[i - 1].average && s.total === list[i - 1].total ? list[i - 1].place : i + 1; });
  return list;
}
