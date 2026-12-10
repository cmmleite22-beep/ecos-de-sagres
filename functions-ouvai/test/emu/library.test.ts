import { beforeEach, describe, expect, it } from 'vitest';
import { QUIZ } from '../../src/content/quiz.js';
import { CHALLENGES } from '../../src/content/challenges.js';
import { prepareGame } from '../../src/engine.js';
import { BUILT_IN, CATEGORY_NAMES, CONTENT_COL, SEED_VERSION, loadLibrary, loadLibraryWithin, resetLibraryCache } from '../../src/library.js';
import { clearDb, db } from './helpers.js';

const T0 = 1_000_000;
const MIN = 60_000;
const quizDoc = (pt: string, extra: Record<string, unknown> = {}) => ({
  cat: 'geo', active: true, ...extra,
  t: {
    'pt-PT': { q: pt, o: ['Certa', 'Errada 1', 'Errada 2', 'Errada 3'] },
    en: { q: 'EN ' + pt, o: ['Right', 'Wrong 1', 'Wrong 2', 'Wrong 3'] },
    es: { q: 'ES ' + pt, o: ['Correcta', 'Mal 1', 'Mal 2', 'Mal 3'] },
  },
});

beforeEach(async () => { await clearDb(); resetLibraryCache(); });

describe('conteúdos no Firestore', () => {
  it('na primeira vez cria no Firestore todos os conteúdos do código e os nomes dos temas', async () => {
    const lib = await loadLibrary(db, T0);
    expect(lib.quiz).toHaveLength(QUIZ.length);
    expect((await db.collection(CONTENT_COL.quiz).count().get()).data().count).toBe(QUIZ.length);
    expect((await db.collection(CONTENT_COL.challenges).count().get()).data().count).toBe(CHALLENGES.length);
    expect((await db.collection(CONTENT_COL.bluffs).count().get()).data().count).toBe(BUILT_IN.bluffs.length);
    expect((await db.collection(CONTENT_COL.who).count().get()).data().count).toBe(BUILT_IN.who.length);
    expect((await db.collection(CONTENT_COL.categories).count().get()).data().count).toBe(Object.keys(CATEGORY_NAMES).length);
    const geo01 = (await db.collection(CONTENT_COL.quiz).doc('geo01').get()).data()!;
    expect(geo01.t['pt-PT'].o[0]).toBe('Pacífico'); // a primeira opção é a certa, como no código
    expect((await db.doc('ovr_content_meta/seed').get()).get('version')).toBe(SEED_VERSION);
  }, 60_000);

  it('se o Firestore demorar (instância a frio, semente nova), o jogo começa com os conteúdos do código e a leitura fica em cache', async () => {
    const lib = await loadLibraryWithin(db, 1, T0); // 1 ms: a semente de milhares de documentos nunca acaba a tempo
    expect(lib).toBe(BUILT_IN);
    // a leitura continuou por trás: espera-se pela semente e o pedido seguinte já vem da cache, sem esperar
    for (let i = 0; i < 120 && !(await db.doc('ovr_content_meta/seed').get()).exists; i++) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 1000));
    const next = await loadLibraryWithin(db, 1, T0 + MIN);
    expect(next).not.toBe(BUILT_IN);
    expect(next.quiz).toHaveLength(QUIZ.length);
  }, 90_000);

  it('uma pergunta nova na consola entra no jogo sem publicar código; corrigir ou desligar também', async () => {
    await loadLibrary(db, T0); // semente
    await db.collection(CONTENT_COL.quiz).doc('consola01').set(quizDoc('Pergunta nova da consola'));
    await db.collection(CONTENT_COL.quiz).doc('geo01').update({ 't.pt-PT.q': 'Qual é o maior oceano da Terra?' });
    await db.collection(CONTENT_COL.quiz).doc('geo02').update({ active: false });
    // dentro dos 5 minutos de cache ainda é a biblioteca anterior; depois lê a nova
    expect((await loadLibrary(db, T0 + MIN)).quiz.some((q) => q.id === 'consola01')).toBe(false);
    const lib = await loadLibrary(db, T0 + 6 * MIN);
    expect(lib.quiz.find((q) => q.id === 'consola01')?.t.en.q).toBe('EN Pergunta nova da consola');
    expect(lib.quiz.find((q) => q.id === 'geo01')?.t['pt-PT'].q).toBe('Qual é o maior oceano da Terra?');
    expect(lib.quiz.some((q) => q.id === 'geo02')).toBe(false);
    expect(lib.quiz).toHaveLength(QUIZ.length); // +1 nova, −1 desligada
    // e o jogo usa-a: só com a pergunta nova por ver, é ela que sai
    const used = new Set(lib.quiz.filter((q) => q.id !== 'consola01').map((q) => q.id));
    const [r] = prepareGame('pt-PT', false, ['quiz'], () => 0.42, used, 3, lib);
    expect(r.id).toBe('consola01');
    expect(r.options![r.correct!]).toBe('Certa');
  }, 60_000);

  it('a semente nunca apaga nem altera o que já está no Firestore', async () => {
    await db.collection(CONTENT_COL.quiz).doc('geo01').set(quizDoc('Versão da consola'));
    await loadLibrary(db, T0);
    expect((await db.collection(CONTENT_COL.quiz).doc('geo01').get()).get('t.pt-PT.q')).toBe('Versão da consola');
  }, 60_000);

  it('conteúdos incompletos ficam de fora (falta uma língua, 3 opções, tema que não existe)', async () => {
    await loadLibrary(db, T0);
    const bad = quizDoc('Sem espanhol') as Record<string, any>;
    delete bad.t.es;
    await db.collection(CONTENT_COL.quiz).doc('mau01').set(bad);
    const three = quizDoc('Três opções') as Record<string, any>;
    three.t.en.o = ['a', 'b', 'c'];
    await db.collection(CONTENT_COL.quiz).doc('mau02').set(three);
    await db.collection(CONTENT_COL.quiz).doc('mau03').set(quizDoc('Tema inventado', { cat: 'astrologia' }));
    await db.collection(CONTENT_COL.challenges).doc('mau04').set({ type: 'saltar', t: { 'pt-PT': 'a', en: 'b', es: 'c' } });
    // um tema novo passa a valer quando existe em ovr_content_categories
    await db.collection(CONTENT_COL.categories).doc('jardim').set({ t: { 'pt-PT': 'Jardinagem', en: 'Gardening', es: 'Jardinería' }, active: true });
    await db.collection(CONTENT_COL.quiz).doc('jard01').set(quizDoc('Tema novo', { cat: 'jardim' }));
    const lib = await loadLibrary(db, T0 + 6 * MIN);
    for (const id of ['mau01', 'mau02', 'mau03']) expect(lib.quiz.some((q) => q.id === id)).toBe(false);
    expect(lib.challenges.some((c) => c.id === 'mau04')).toBe(false);
    expect(lib.quiz.some((q) => q.id === 'jard01')).toBe(true);
    // e o nome do tema novo vai na ronda, na língua da sala (a app e a TV mostram-no sem atualização)
    const used = new Set(lib.quiz.filter((q) => q.id !== 'jard01').map((q) => q.id));
    const [r] = prepareGame('es', false, ['quiz'], () => 0.42, used, 3, lib);
    expect(r).toMatchObject({ id: 'jard01', cat: 'jardim', catName: 'Jardinería' });
  }, 60_000);

  it('conteúdos novos no código (versão nova da semente) entram no Firestore sem tocar nos antigos', async () => {
    await loadLibrary(db, T0);
    // como se o Firestore tivesse sido semeado por uma versão anterior, sem os conteúdos de televisão e confissões
    await db.collection(CONTENT_COL.quiz).doc('tv01').delete();
    await db.collection(CONTENT_COL.who).doc('cf01').delete();
    await db.collection(CONTENT_COL.categories).doc('confess').delete();
    await db.collection(CONTENT_COL.quiz).doc('geo01').update({ 't.pt-PT.q': 'Corrigida na consola' });
    await db.doc('ovr_content_meta/seed').set({ version: SEED_VERSION - 1 });
    await loadLibrary(db, T0 + 6 * MIN);
    expect((await db.collection(CONTENT_COL.quiz).doc('tv01').get()).get('cat')).toBe('tv');
    expect((await db.collection(CONTENT_COL.who).doc('cf01').get()).get('cat')).toBe('confess');
    expect((await db.collection(CONTENT_COL.categories).doc('confess').get()).get('kind')).toBe('who');
    expect((await db.collection(CONTENT_COL.quiz).doc('geo01').get()).get('t.pt-PT.q')).toBe('Corrigida na consola');
  }, 60_000);
});

describe('categorias Televisão e Confissões, adultos e desafios em grupo', () => {
  it('estão no código, chegam do Firestore e vão para as rondas com o nome do tema', async () => {
    expect(QUIZ.filter((q) => q.cat === 'tv').length).toBeGreaterThanOrEqual(25);
    expect(BUILT_IN.who.filter((w) => w.cat === 'confess').length).toBeGreaterThanOrEqual(20);
    expect(CHALLENGES.filter((c) => c.group).length).toBeGreaterThanOrEqual(12);
    expect(QUIZ.filter((q) => q.adult).length).toBeGreaterThanOrEqual(10);
    await loadLibrary(db, T0);
    const lib = await loadLibrary(db, T0 + 6 * MIN); // agora tudo lido do Firestore
    expect(lib.challenges.find((c) => c.id === 'grp01')?.group).toBe(true);
    expect(lib.who.find((w) => w.id === 'cf01')?.cat).toBe('confess');
    // só com confissões e desafios em grupo por ver, são eles que saem
    const used = new Set([...lib.who.filter((w) => w.cat !== 'confess'), ...lib.challenges.filter((c) => !c.group)].map((i) => i.id));
    const rounds = prepareGame('pt-PT', false, ['challenges', 'who'], () => 0.42, used, 4, lib);
    const who = rounds.find((r) => r.mode === 'who')!;
    const ch = rounds.find((r) => r.mode === 'challenges')!;
    expect(who).toMatchObject({ cat: 'confess', catName: 'Confissões' });
    expect(ch.group).toBe(true);
    expect(ch.catName).toBe(CATEGORY_NAMES[ch.cat]['pt-PT']);
  }, 60_000);

  it('o filtro de adultos deixa de fora as perguntas, confissões e desafios para adultos', async () => {
    const adultIds = new Set([...QUIZ, ...CHALLENGES, ...BUILT_IN.who].filter((i) => i.adult).map((i) => i.id));
    for (let k = 0; k < 20; k++) {
      let seed = k + 1;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const rounds = prepareGame('en', false, ['quiz', 'challenges', 'who'], rand, new Set(), 20, BUILT_IN);
      for (const r of rounds) expect(adultIds.has(r.id)).toBe(false);
    }
  });
});
