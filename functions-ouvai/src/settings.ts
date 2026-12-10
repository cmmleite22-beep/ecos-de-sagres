// Pontuação configurável sem publicar código: documento ovr_config/scoring no Firestore.
// Cada campo é um número inteiro entre −1000 e 1000; um campo que falte ou seja inválido fica com o valor por omissão
// (DEFAULT_SCORING). O servidor cria o documento com os valores por omissão na primeira vez e nunca o altera.
// O valor lido no início de cada jogo fica guardado nesse jogo: mudar a configuração não mexe nos jogos a decorrer.
// Os telemóveis e a TV não leem a coleção; recebem os pontos do jogo na sessão (campo «points») para os mostrar.
import type { Firestore } from 'firebase-admin/firestore';
import { DEFAULT_SCORING } from './config.js';

export type Scoring = { -readonly [K in keyof typeof DEFAULT_SCORING]: number };
export const SCORING_DOC = 'ovr_config/scoring';
const CACHE_MS = 5 * 60 * 1000;
const KEYS = Object.keys(DEFAULT_SCORING) as (keyof Scoring)[];

/** Junta o que vem do Firestore aos valores por omissão, campo a campo, só com valores válidos. */
export function parseScoring(data: Record<string, unknown> | undefined): Scoring {
  const out = { ...DEFAULT_SCORING } as Scoring;
  for (const k of KEYS) {
    const v = data?.[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= -1000 && v <= 1000) out[k] = v;
  }
  return out;
}

let cache: { at: number; scoring: Scoring } | null = null;
/** Só para os testes. */
export function resetScoringCache() { cache = null; }

export async function loadScoring(db: Firestore, now: number = Date.now()): Promise<Scoring> {
  if (cache && now - cache.at < CACHE_MS) return cache.scoring;
  try {
    const ref = db.doc(SCORING_DOC);
    const snap = await ref.get();
    if (!snap.exists) await ref.create({ ...DEFAULT_SCORING, note: 'Pontos do Ou Vai, Ou Racha. Inteiros entre -1000 e 1000; vale para os jogos que começarem a seguir (até 5 minutos).' }).catch(() => undefined);
    const scoring = parseScoring(snap.data());
    cache = { at: now, scoring };
    return scoring;
  } catch (e) {
    console.error('não foi possível ler a pontuação do Firestore; uso a predefinida', e);
    return { ...DEFAULT_SCORING };
  }
}

/** Pontos que a app e a TV mostram (nomes próprios para a sessão pública nunca ter um campo «correct»). */
export function publicPoints(s: Scoring) {
  return { quiz: s.correct, vaiWin: s.vaiCorrect, vaiLose: s.vaiWrong, challenge: s.challengeDone, vote: s.voteWon, speed: s.speedBonus };
}
