// Validação pura (sem Firebase) de tudo o que chega dos telemóveis. Nada do que o telemóvel envia é aceite sem passar aqui.
import { AVATARS, LANGS, MAX_PLAYERS, MAX_ROUNDS, MIN_ROUNDS, MODES, ROOM_MIN_PLAYERS, NAME_MAX, type Lang, type Mode } from './config.js';

/** Códigos de erro que a app e o comando web traduzem para a língua de cada jogador. */
export type Reason =
  | 'unauthenticated'
  | 'invalid-name'
  | 'invalid-avatar'
  | 'invalid-lang'
  | 'invalid-modes'
  | 'invalid-max'
  | 'invalid-rounds'
  | 'invalid-pin'
  | 'pin-not-found'
  | 'room-full'
  | 'kicked'
  | 'invalid-player'
  | 'game-started'
  | 'name-taken'
  | 'too-many-attempts'
  | 'not-member'
  | 'not-host'
  | 'not-enough-players'
  | 'bad-state'
  | 'pin-exhausted'
  | 'invite-invalid'
  | 'modes-not-ready'
  | 'too-early'
  | 'too-late'
  | 'already-answered'
  | 'invalid-answer'
  | 'not-your-turn'
  | 'needs-unlock'
  | 'invalid-purchase'
  | 'purchase-limit';

/** Erro de jogo: `code` é o código HTTPS do Firebase, `reason` é o que a interface mostra. */
export class GameError extends Error {
  constructor(
    readonly code: 'invalid-argument' | 'not-found' | 'failed-precondition' | 'resource-exhausted' | 'already-exists' | 'permission-denied' | 'unauthenticated' | 'internal',
    readonly reason: Reason,
  ) {
    super(reason);
  }
}

const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069]', 'g');

/** Limpa e valida o nome: 1 a 16 caracteres visíveis, sem caracteres de controlo nem espaços repetidos. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') throw new GameError('invalid-argument', 'invalid-name');
  const name = raw.replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  const len = [...name].length;
  if (len < 1 || len > NAME_MAX) throw new GameError('invalid-argument', 'invalid-name');
  return name;
}

/** Chave para comparar nomes sem distinguir maiúsculas nem acentos ("João" = "joao"). */
export function nameKey(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-PT');
}

export function checkAvatar(raw: unknown): string {
  if (typeof raw !== 'string' || !(AVATARS as readonly string[]).includes(raw)) throw new GameError('invalid-argument', 'invalid-avatar');
  return raw;
}

export function checkLang(raw: unknown): Lang {
  if (typeof raw !== 'string' || !(LANGS as readonly string[]).includes(raw)) throw new GameError('invalid-argument', 'invalid-lang');
  return raw as Lang;
}

export function checkModes(raw: unknown): Mode[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MODES.length) throw new GameError('invalid-argument', 'invalid-modes');
  const set = new Set<Mode>();
  for (const m of raw) {
    if (typeof m !== 'string' || !(MODES as readonly string[]).includes(m)) throw new GameError('invalid-argument', 'invalid-modes');
    set.add(m as Mode);
  }
  // ordem fixa, para que a mesma escolha dê sempre o mesmo resultado
  return MODES.filter((m) => set.has(m));
}

export function checkMaxPlayers(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < ROOM_MIN_PLAYERS || raw > MAX_PLAYERS) throw new GameError('invalid-argument', 'invalid-max');
  return raw;
}

/** Rondas escolhidas pelo anfitrião; sem valor (apps antigas) fica o número habitual. */
export function checkRounds(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < MIN_ROUNDS || raw > MAX_ROUNDS) throw new GameError('invalid-argument', 'invalid-rounds');
  return raw;
}

export function checkPin(raw: unknown): string {
  const pin = typeof raw === 'string' ? raw.replace(/\D/g, '') : typeof raw === 'number' ? String(raw) : '';
  if (!/^\d{6}$/.test(pin)) throw new GameError('invalid-argument', 'invalid-pin');
  return pin;
}

export function checkSessionId(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(raw)) throw new GameError('invalid-argument', 'not-member');
  return raw;
}

/** PIN aleatório de 6 algarismos que não começa por 0 (evita confusões ao ditar). */
export function randomPin(rand: () => number = Math.random): string {
  return String(100000 + Math.floor(rand() * 900000));
}

/** Convite de uso único que a app do anfitrião passa à TV pelo canal Cast. */
export function checkInvite(raw: unknown): string {
  if (typeof raw !== 'string' || !/^[a-f0-9]{32}$/.test(raw)) throw new GameError('permission-denied', 'invite-invalid');
  return raw;
}
