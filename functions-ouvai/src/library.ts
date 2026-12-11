// Biblioteca de conteúdos: perguntas, desafios, afirmações de bluff e perguntas «Quem É Que…?».
//
// A fonte oficial é o Firestore (coleções ovr_content_*), para se poder acrescentar, corrigir ou desligar conteúdos
// na consola do Firebase sem publicar código nem atualizar a app. Os conteúdos escritos no código (src/content) são:
//  • a semente: na primeira vez (e quando o código traz conteúdos novos) o servidor cria no Firestore os que lá faltam,
//    sem nunca tocar nos que já existem (as correções feitas na consola ganham sempre);
//  • a rede de segurança: se o Firestore não responder, o jogo usa-os tal como estão.
// Os telemóveis e a TV nunca leem estas coleções (as regras recusam tudo): a resposta certa só sai do servidor.
// Guia: docs/OUVAI-CONTEUDOS.md
import type { DocumentData, Firestore } from 'firebase-admin/firestore';
import { LANGS, type Lang } from './config.js';
import { BLUFFS, type BluffItem } from './content/bluff.js';
import { CHALLENGES, CHALLENGE_TYPES, type ChallengeItem } from './content/challenges.js';
import { CATEGORIES, QUIZ, type QuizItem } from './content/quiz.js';
import { WHO, type WhoItem } from './content/who.js';

export interface Library {
  quiz: QuizItem[];
  challenges: ChallengeItem[];
  bluffs: BluffItem[];
  who: WhoItem[];
  /** Nome de cada tema ou tipo de desafio nas três línguas (vai para a ronda: a app e a TV mostram temas novos). */
  catNames: Record<string, Record<Lang, string>>;
}


/** Coleções do Firestore (o id de cada documento é o id do conteúdo). */
export const CONTENT_COL = {
  quiz: 'ovr_content_quiz',
  challenges: 'ovr_content_challenges',
  bluffs: 'ovr_content_bluff',
  who: 'ovr_content_who',
  /** Nomes dos temas do quiz e dos tipos de desafio nas várias línguas. */
  categories: 'ovr_content_categories',
} as const;
type Kind = Exclude<keyof Library, 'catNames'>;
const KINDS: Kind[] = ['quiz', 'challenges', 'bluffs', 'who'];

/**
 * Nomes dos temas e dos tipos de desafio (os mesmos que a app e a TV mostram). Ficam no Firestore como referência
 * e para validar: um tema novo tem de existir em ovr_content_categories antes de ser usado numa pergunta.
 */
export const CATEGORY_NAMES: Record<string, Record<Lang, string>> = {
  geo: { 'pt-PT': 'Geografia', en: 'Geography', es: 'Geografía' },
  science: { 'pt-PT': 'Ciência', en: 'Science', es: 'Ciencia' },
  history: { 'pt-PT': 'História', en: 'History', es: 'Historia' },
  culture: { 'pt-PT': 'Cultura geral', en: 'General knowledge', es: 'Cultura general' },
  sport: { 'pt-PT': 'Desporto', en: 'Sport', es: 'Deporte' },
  food: { 'pt-PT': 'Comida', en: 'Food', es: 'Comida' },
  tech: { 'pt-PT': 'Tecnologia', en: 'Technology', es: 'Tecnología' },
  nature: { 'pt-PT': 'Natureza', en: 'Nature', es: 'Naturaleza' },
  music: { 'pt-PT': 'Música', en: 'Music', es: 'Música' },
  film: { 'pt-PT': 'Cinema e séries', en: 'Film and TV', es: 'Cine y series' },
  curio: { 'pt-PT': 'Curiosidades', en: 'Trivia', es: 'Curiosidades' },
  humor: { 'pt-PT': 'Humor', en: 'Humour', es: 'Humor' },
  sing: { 'pt-PT': 'Cantar', en: 'Sing', es: 'Cantar' },
  mime: { 'pt-PT': 'Mímica', en: 'Mime', es: 'Mímica' },
  dance: { 'pt-PT': 'Dançar', en: 'Dance', es: 'Bailar' },
  act: { 'pt-PT': 'Representar', en: 'Act', es: 'Actuar' },
  accent: { 'pt-PT': 'Sotaques', en: 'Accents', es: 'Acentos' },
  story: { 'pt-PT': 'Contar histórias', en: 'Storytelling', es: 'Contar historias' },
  improv: { 'pt-PT': 'Improviso', en: 'Improv', es: 'Improvisación' },
  tv: { 'pt-PT': 'Televisão', en: 'Television', es: 'Televisión' },
  confess: { 'pt-PT': 'Confissões', en: 'Confessions', es: 'Confesiones' },
};
/** Categorias do «Quem É Que…?» (as restantes são temas do quiz ou tipos de desafio). */
const WHO_CATS = ['confess'];

export const BUILT_IN: Library = { quiz: QUIZ, challenges: CHALLENGES, bluffs: BLUFFS, who: WHO, catNames: CATEGORY_NAMES };

/** Aumentar quando o código trouxer conteúdos novos: o servidor volta a criar no Firestore os que faltam. */
export const SEED_VERSION = 4;
const META = 'ovr_content_meta/seed';
const CACHE_MS = 5 * 60 * 1000;

// ---------- validação (nada do que está no Firestore é aceite sem verificação) ----------

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const allLangs = <T>(t: unknown, ok: (v: unknown) => v is T): t is Record<Lang, T> =>
  typeof t === 'object' && t !== null && LANGS.every((l) => ok((t as Record<string, unknown>)[l]));
const adultOf = (d: DocumentData) => (d.adult === true ? { adult: true as const } : {});

function quizText(v: unknown): v is QuizItem['t'][Lang] {
  const o = (v as { o?: unknown })?.o;
  return str((v as { q?: unknown })?.q, 300) && Array.isArray(o) && o.length === 4 && o.every((x) => str(x, 120)) && new Set(o).size === 4;
}
function bluffText(v: unknown): v is BluffItem['t'][Lang] {
  return str((v as { s?: unknown })?.s, 300) && str((v as { why?: unknown })?.why, 400);
}
const plain = (v: unknown): v is string => str(v, 300);

/** Converte um documento do Firestore num conteúdo válido, ou null (fica de fora e o motivo vai para os registos). */
export function parseItem(kind: Kind, id: string, d: DocumentData, categories: ReadonlySet<string>): QuizItem | ChallengeItem | BluffItem | WhoItem | null {
  if (!/^[a-z0-9_-]{2,40}$/i.test(id)) return null;
  switch (kind) {
    case 'quiz':
      if (!str(d.cat, 30) || !categories.has(d.cat) || WHO_CATS.includes(d.cat) || (CHALLENGE_TYPES as readonly string[]).includes(d.cat) || !allLangs(d.t, quizText)) return null;
      return { id, cat: d.cat as QuizItem['cat'], ...adultOf(d), t: d.t };
    case 'challenges':
      if (!(CHALLENGE_TYPES as readonly string[]).includes(d.type) || !allLangs(d.t, plain)) return null;
      return { id, type: d.type, ...adultOf(d), ...(d.group === true ? { group: true } : {}), t: d.t } as ChallengeItem;
    case 'bluffs':
      if (typeof d.truth !== 'boolean' || !allLangs(d.t, bluffText)) return null;
      return { id, truth: d.truth, ...adultOf(d), t: d.t };
    case 'who':
      if (!allLangs(d.t, plain) || (d.cat !== undefined && !WHO_CATS.includes(d.cat))) return null;
      return { id, ...adultOf(d), ...(d.cat ? { cat: d.cat } : {}), t: d.t };
  }
}

/** O que vai para o Firestore na semente: o próprio conteúdo, ligado («active: true»). */
function seedDoc(item: object): DocumentData {
  const { id: _id, ...rest } = item as { id: string };
  return { ...rest, active: true, source: 'semente' };
}

// ---------- leitura com cache ----------

let cache: { at: number; lib: Library } | null = null;

/** Só para os testes: esquece a biblioteca guardada em memória. */
export function resetLibraryCache() { cache = null; }

/**
 * Biblioteca atual: o que está no Firestore (ligado e válido); um conteúdo do código só entra se o Firestore não
 * tiver um documento com esse id (assim desligar ou corrigir na consola vale também para os conteúdos da semente).
 * Guarda-se em memória 5 minutos. Sem resposta do Firestore, usa os conteúdos do código.
 */
export async function loadLibrary(db: Firestore, now: number = Date.now()): Promise<Library> {
  if (cache && now - cache.at < CACHE_MS) return cache.lib;
  try {
    const [catSnap, ...snaps] = await Promise.all([
      db.collection(CONTENT_COL.categories).get(),
      ...KINDS.map((k) => db.collection(CONTENT_COL[k]).get()),
    ]);
    const catNames: Library['catNames'] = { ...CATEGORY_NAMES };
    for (const d of catSnap.docs) if (d.get('active') !== false && /^[a-z0-9_-]{2,30}$/i.test(d.id) && allLangs(d.get('t'), (v): v is string => str(v, 40))) catNames[d.id] = d.get('t');
    const categories = new Set<string>([...CATEGORIES, ...Object.keys(catNames)]);
    const lib = { catNames } as Library;
    let invalid = 0;
    KINDS.forEach((k, i) => {
      const seen = new Set<string>();
      const fromDb: object[] = [];
      for (const doc of snaps[i].docs) {
        seen.add(doc.id);
        if (doc.get('active') === false) continue;
        const item = parseItem(k, doc.id, doc.data(), categories);
        if (item) fromDb.push(item); else invalid++;
      }
      const builtIn = (BUILT_IN[k] as { id: string }[]).filter((it) => !seen.has(it.id));
      (lib as unknown as Record<Kind, object[]>)[k] = [...fromDb, ...builtIn];
    });
    if (invalid) console.warn(`conteúdos inválidos no Firestore ficaram de fora: ${invalid}`);
    await seedIfNeeded(db, snaps.map((s) => new Set(s.docs.map((d) => d.id))), catSnap.docs.map((d) => d.id));
    cache = { at: now, lib };
    return lib;
  } catch (e) {
    console.error('não foi possível ler os conteúdos do Firestore; uso os do código', e);
    return BUILT_IN;
  }
}

/**
 * Como loadLibrary, mas nunca faz esperar mais do que `budgetMs`: numa instância acabada de arrancar, ler milhares de
 * conteúdos (ou criar a semente depois de uma atualização) pode passar o prazo do pedido, e o anfitrião via
 * «Sem ligação» ao começar o jogo. Nesse caso este jogo usa os conteúdos do código e a leitura continua por trás,
 * ficando em cache para os pedidos seguintes.
 */
export async function loadLibraryWithin(db: Firestore, budgetMs: number, now: number = Date.now()): Promise<Library> {
  if (cache && now - cache.at < CACHE_MS) return cache.lib;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<Library>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`conteúdos do Firestore demoraram mais de ${budgetMs} ms; este jogo usa os do código`);
      resolve(BUILT_IN);
    }, budgetMs);
  });
  try {
    return await Promise.race([loadLibrary(db, now), slow]);
  } finally {
    clearTimeout(timer);
  }
}

/** Cria no Firestore os conteúdos do código que lá faltam (nunca altera nem apaga documentos existentes). */
async function seedIfNeeded(db: Firestore, existing: Set<string>[], existingCats: string[]) {
  const meta = await db.doc(META).get();
  if ((meta.get('version') as number | undefined ?? 0) >= SEED_VERSION) return;
  const writes: [string, string, DocumentData][] = [];
  KINDS.forEach((k, i) => {
    for (const item of BUILT_IN[k] as { id: string }[]) if (!existing[i].has(item.id)) writes.push([CONTENT_COL[k], item.id, seedDoc(item)]);
  });
  for (const [id, t] of Object.entries(CATEGORY_NAMES)) {
    if (!existingCats.includes(id)) writes.push([CONTENT_COL.categories, id, { t, kind: (CHALLENGE_TYPES as readonly string[]).includes(id) ? 'challenge' : WHO_CATS.includes(id) ? 'who' : 'quiz', active: true }]);
  }
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [col, id, data] of writes.slice(i, i + 400)) batch.set(db.collection(col).doc(id), data);
    await batch.commit();
  }
  await db.doc(META).set({ version: SEED_VERSION, seeded: writes.length, at: new Date() });
}
