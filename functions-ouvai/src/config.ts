// Ou Vai, Ou Racha — valores fixos do jogo. Tudo o que o servidor valida vem daqui.

export const LANGS = ['pt-PT', 'en', 'es'] as const;
export type Lang = (typeof LANGS)[number];

/** Modos de jogo. Cada modo novo acrescenta-se aqui e num módulo próprio do motor (fase 3). */
export const MODES = ['quiz', 'challenges', 'bluff', 'who'] as const;
export type Mode = (typeof MODES)[number];

/** Avatares originais desenhados na app e na TV (os mesmos IDs nos três lados). */
export const AVATARS = [
  'raio', 'cometa', 'polvo', 'cacto', 'robo', 'gata',
  'coroa', 'fantasma', 'dino', 'astro', 'pizza', 'disco',
] as const;

/** Lotação mínima que o anfitrião pode escolher ao criar a sala. */
export const ROOM_MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
/** Número de rondas que o anfitrião pode escolher ao criar a sala (sem escolha: GAME.rounds ou GAME.roundsMixed). */
export const MIN_ROUNDS = 3;
export const MAX_ROUNDS = 20;
/** Com 2 ou 3 jogadores só se jogam o quiz e os desafios. */
export const MIN_PLAYERS = 2;
/** Bluff e «Quem É Que…?» vivem da votação da sala: só entram com pelo menos 4 jogadores. */
export const GROUP_MODES: readonly Mode[] = ['bluff', 'who'];
export const GROUP_MIN_PLAYERS = 4;

/** Quantos jogadores são precisos para começar com estes modos (2 se houver quiz ou desafios, senão 4). */
export function minPlayersFor(modes: readonly Mode[]): number {
  return modes.some((m) => !GROUP_MODES.includes(m)) ? MIN_PLAYERS : GROUP_MIN_PLAYERS;
}

/** Os modos que de facto se jogam com `count` jogadores (abaixo de 4 ficam de fora o bluff e a votação). */
export function modesFor(modes: readonly Mode[], count: number): Mode[] {
  return count >= GROUP_MIN_PLAYERS ? [...modes] : modes.filter((m) => !GROUP_MODES.includes(m));
}
export const NAME_MAX = 16;

/** Uma sala esquecida apaga-se ao fim deste tempo (limpeza feita sempre que se cria uma sala nova). */
export const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
/** Quantas salas antigas se apagam de cada vez que alguém cria uma sala. */
export const CLEANUP_BATCH = 10;

/** Proteção contra quem tenta adivinhar PINs. */
export const JOIN_WINDOW_MS = 60 * 1000;
export const JOIN_MAX_ATTEMPTS = 10;

/** Pontuação inicial (fase 3 lê isto da coleção de configuração, com estes valores por omissão). */
export const DEFAULT_SCORING = {
  correct: 100,
  wrong: 0,
  vaiCorrect: 200,
  vaiWrong: -100,
  challengeDone: 100,
  voteWon: 50,
  speedBonus: 25,
} as const;

export const COL = {
  sessions: 'ovr_sessions',
  pins: 'ovr_pins',
  users: 'ovr_users',
  /** Jogos grátis usados e compra de cada anfitrião (só o servidor lê e escreve). */
  hosts: 'ovr_hosts',
  /** Compras «anfitriao» confirmadas na Google Play (identificadas pelo resumo do token). */
  purchases: 'ovr_purchases',
} as const;

export const STATES = ['WAITING', 'STARTING', 'PLAYING', 'VOTING', 'RESULTS', 'PAUSED', 'FINISHED', 'CANCELLED'] as const;
export type GameState = (typeof STATES)[number];

/** Validade do convite que liga a TV à sala (passa pelo canal Cast e só serve uma vez). */
export const TV_INVITE_TTL_MS = 2 * 60 * 1000;
/** Quantos ecrãs de TV podem ficar com acesso de leitura a uma sala (quando a TV reinicia recebe outra identidade). */
export const MAX_TVS = 3;

// Só nos testes automáticos com o emulador das funções se pode acelerar o relógio (um jogo inteiro em segundos).
// Em produção FUNCTIONS_EMULATOR não existe e o ritmo é sempre o normal.
const SPEED = process.env.FUNCTIONS_EMULATOR === 'true' ? Math.max(1, Number(process.env.OVR_TEST_SPEED) || 1) : 1;

/**
 * Presença: cada telemóvel escreve «continuo aqui» (lastSeen, com a hora do servidor) a cada beatMs.
 * Quem não dá sinal há mais de staleMs fica «ausente»: o jogo deixa de esperar por ele e, se for o anfitrião, o papel passa a outro.
 */
export const PRESENCE = { beatMs: 25_000 / SPEED, staleMs: 70_000 / SPEED } as const;

/** Ritmo do jogo. Os temporizadores contam sempre pela hora do servidor. */
export const GAME = {
  rounds: 8,
  /** Com mais de um modo o jogo tem mais rondas, para cada modo aparecer várias vezes. */
  roundsMixed: 10,
  countdownMs: 5_000 / SPEED,
  betMs: 12_000 / SPEED,
  answerMs: 20_000 / SPEED,
  revealMs: 10_000 / SPEED,
  /** Desafio: tempo para atuar. Bluff: tempo para apresentar a afirmação. Quem atua pode acabar antes. */
  showMs: 45_000 / SPEED,
  tellMs: 30_000 / SPEED,
  /** Votação sim ou não (desafio e bluff) e votação num jogador («Quem É Que…?»). */
  voteMs: 15_000 / SPEED,
  whoMs: 20_000 / SPEED,
  /** Quantos conteúdos já vistos a sala recorda, para não os repetir nos jogos seguintes. */
  rememberUsed: 600,
  /** De quantas em quantas rondas há VAI ou RACHA (3 = rondas 3, 6, …). */
  vaiEvery: 3,
} as const;

/** Modos que o motor sabe jogar (desde a fase 4, todos). */
export const PLAYABLE_MODES: readonly Mode[] = MODES;
