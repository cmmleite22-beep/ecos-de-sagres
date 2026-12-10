// Modelos e regras partilhados (os mesmos valores que o servidor valida em functions-ouvai/src/config.ts).
export const LANGS = ['pt-PT', 'en', 'es'] as const;
export type Lang = (typeof LANGS)[number];

export const AVATARS: readonly string[] = [
  'raio', 'cometa', 'polvo', 'cacto', 'robo', 'gata', 'coroa', 'fantasma', 'dino', 'astro', 'pizza', 'disco',
];

export const NAME_MAX = 16;
/** Com 2 ou 3 jogadores só se jogam o quiz e os desafios; o bluff e a votação precisam de 4 (como no servidor). */
export const MIN_PLAYERS = 2;
export const GROUP_MODES: readonly string[] = ['bluff', 'who'];
export const GROUP_MIN_PLAYERS = 4;
export function minPlayersFor(modes: readonly string[]): number {
  return modes.some((m) => !GROUP_MODES.includes(m)) ? MIN_PLAYERS : GROUP_MIN_PLAYERS;
}
/** Verdadeiro quando o anfitrião escolheu bluff ou votação mas a sala ainda não tem 4 (esses modos ficam de fora). */
export function groupModesLeftOut(modes: readonly string[], count: number): boolean {
  return count < GROUP_MIN_PLAYERS && count >= minPlayersFor(modes) && modes.some((m) => GROUP_MODES.includes(m));
}

export type Phase = 'countdown' | 'bet' | 'answer' | 'show' | 'tell' | 'vote' | 'reveal' | 'over';
export type Mode = 'quiz' | 'challenges' | 'bluff' | 'who';
export const MODES: readonly Mode[] = ['quiz', 'challenges', 'bluff', 'who'];
export type Bet = 'vai' | 'racha';
/** Resultado de um jogador numa ronda, tal como o servidor o revela. */
export interface PlayerResult { bet: Bet | null; answer: number | null; correct: boolean; delta: number; bonus: number; vote: 'yes' | 'no' | null }
/** Ronda em curso (vista pública). A pergunta só existe quando chega a vez; `reveal` só depois de o servidor pontuar. */
export interface Round {
  n: number; total: number; phase: Phase; deadline: number; startedAt: number; answered: string[];
  kind: 'normal' | 'vai'; cat: string; q: string; options: string[];
  /** Modo da ronda e, nos desafios e no bluff, quem atua. */
  mode: Mode; actor: string;
  /** Nome do tema na língua da sala (vem do servidor) e se é um desafio em grupo. */
  catName: string; group: boolean;
  reveal: Reveal | null;
}
/** O que o servidor revela no fim da ronda. Cada modo usa os seus campos; os restantes ficam com valores neutros. */
export interface Reveal {
  players: Record<string, PlayerResult>;
  /** Quiz: opção certa e quem foi mais rápido. */
  correct: number; fastest: string | null;
  /** Desafio e bluff: contagem dos votos. Desafio: se foi cumprido, ou se quem atuava passou a vez. */
  yes: number; no: number; approved: boolean; skipped: boolean;
  /** Bluff: a verdade, a explicação e quantos foram enganados. */
  truth: boolean | null; why: string; fooled: number;
  /** «Quem É Que…?»: votos por jogador e os mais votados. */
  counts: Record<string, number>; top: string[];
}
export interface Session {
  id: string; pin: string; state: string; hostUid: string; lang: Lang; maxPlayers: number; playerCount: number; modes: string[];
  round: Round | null;
  /** Em pausa: quanto tempo faltava (ms) e em que estado estava o jogo. */
  paused: { state: string; remaining: number } | null;
  /** Prémios do fim do jogo, calculados pelo servidor (só no estado FINISHED). */
  awards: Award[];
  /** Pontos do jogo em curso (configuráveis no servidor). */
  points: Points;
}
export interface Points { quiz: number; vaiWin: number; vaiLose: number; challenge: number; vote: number; speed: number }
export const DEFAULT_POINTS: Points = { quiz: 100, vaiWin: 200, vaiLose: -100, challenge: 100, vote: 50, speed: 25 };
/** Um prémio: o tipo, quem o ganhou (vários, num empate) e o valor que o deu. */
export interface Award { kind: string; uids: string[]; value: number }
export const AWARD_KINDS: readonly string[] = ['streak', 'daredevil', 'performer', 'bluffer', 'detective'];
export interface Player {
  uid: string; name: string; avatar: string; seat: number; isHost: boolean; connected: boolean; score: number; lastDelta: number;
  /** Último sinal do telemóvel (ms, hora do servidor) e se ficou ausente por deixar de dar sinal. */
  lastSeen: number; away: boolean;
}
/** O que só o próprio jogador vê: a sua escolha e a sua resposta na ronda `n`. */
export interface Mine {
  n: number; bet: Bet | null; answer: number | null;
  /** O meu voto ('yes', 'no' ou o jogador em quem votei). Bluff: a afirmação que só eu recebo e se é verdade. */
  vote?: string | null; text?: string; truth?: boolean | null;
}

/** Temas do quiz, tipos de desafio e os dois modos sem tema. */
export const CATEGORIES: readonly string[] = [
  'geo', 'science', 'history', 'culture', 'sport', 'food', 'tech', 'nature', 'music', 'film', 'curio', 'humor',
  'sing', 'mime', 'dance', 'act', 'accent', 'story', 'improv', 'bluff', 'who', 'tv', 'confess',
];
export const ACTIVE_STATES: readonly string[] = ['STARTING', 'PLAYING', 'VOTING', 'RESULTS'];

export interface Ranked { player: Player; place: number }
/** Classificação: mais pontos primeiro; quem tem os mesmos pontos fica no mesmo lugar. */
export function ranking(players: readonly Player[]): Ranked[] {
  const sorted = players.slice().sort((a, b) => b.score - a.score || a.seat - b.seat);
  const out: Ranked[] = [];
  sorted.forEach((player, i) => {
    const prev = out[i - 1];
    out.push({ player, place: prev && prev.player.score === player.score ? prev.place : i + 1 });
  });
  return out;
}

/** Segundos que faltam, arredondados para cima (nunca negativos). */
export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069]', 'g');

/** Nome limpo, ou null se for inválido (1 a 16 caracteres visíveis). O servidor volta a validar. */
export function cleanName(raw: string): string | null {
  const name = raw.replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  const len = Array.from(name).length;
  return len >= 1 && len <= NAME_MAX ? name : null;
}

/** Aceita «123 456» ou «123456»; devolve os 6 algarismos, ou null. */
export function parsePin(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 6 ? digits : null;
}

/** «123 456»: mais fácil de ler na TV e de ditar. */
export function formatPin(pin: string): string {
  return pin.length === 6 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin;
}

/** Língua da interface a partir das línguas do aparelho: português, espanhol, ou inglês para as restantes. */
export function pickLang(preferred: readonly string[]): Lang {
  for (const p of preferred) {
    const l = p.toLowerCase();
    if (l.startsWith('pt')) return 'pt-PT';
    if (l.startsWith('es')) return 'es';
    if (l.startsWith('en')) return 'en';
  }
  return 'en';
}

/** Mensagem que a app do anfitrião envia à TV pelo canal Cast. Tudo o que não tiver este formato é ignorado. */
export interface AttachMessage { type: 'attach'; sessionId: string; invite: string }

export function parseCastMessage(raw: unknown): AttachMessage | null {
  let m: unknown = raw;
  if (typeof raw === 'string') {
    try { m = JSON.parse(raw); } catch { return null; }
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  if (o.type !== 'attach' || typeof o.sessionId !== 'string' || typeof o.invite !== 'string') return null;
  if (!/^[A-Za-z0-9]{10,40}$/.test(o.sessionId) || !/^[a-f0-9]{32}$/.test(o.invite)) return null;
  return { type: 'attach', sessionId: o.sessionId, invite: o.invite };
}

export function joinLink(base: string, pin: string): string {
  return `${base}?pin=${pin}`;
}

export interface Move { before: number; after: number; prevScore: number }
/** Quem subiu e quem desceu na classificação com os pontos desta ronda (`deltas`: pontos ganhos ou perdidos por jogador). */
export function movement(players: readonly Player[], deltas: Record<string, number>): Record<string, Move> {
  const before: Record<string, number> = {};
  ranking(players.map((p) => ({ ...p, score: p.score - (deltas[p.uid] || 0) }))).forEach((x) => { before[x.player.uid] = x.place; });
  // se estavam todos empatados (por exemplo, a zero na 1.ª ronda) a classificação só agora se forma: ninguém subiu nem desceu
  const fresh = new Set(players.map((p) => p.score - (deltas[p.uid] || 0))).size <= 1;
  const out: Record<string, Move> = {};
  ranking(players).forEach((x) => {
    const uid = x.player.uid;
    out[uid] = { before: fresh ? x.place : before[uid], after: x.place, prevScore: x.player.score - (deltas[uid] || 0) };
  });
  return out;
}
