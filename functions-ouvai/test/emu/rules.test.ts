import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, getDocs, Timestamp } from 'firebase/firestore';
import { createRoom, joinRoom } from '../../src/rooms.js';
import { PROJECT, clearDb, ctx, db, roomInput } from './helpers.js';

let env: RulesTestEnvironment;
let sid = '';

beforeAll(async () => {
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
  env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host, port: Number(port), rules: readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8') } });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await clearDb();
  const r = await createRoom(ctx('host'), roomInput());
  sid = r.sessionId;
  await joinRoom(ctx('p1'), { pin: r.pin, name: 'Rui', avatar: 'polvo' });
  const s = db.collection('ovr_sessions').doc(sid);
  await s.update({ tvUids: ['tv'] });
  await s.collection('private').doc('p1').set({ statement: 'segredo' });
  await s.collection('secret').doc('r1').set({ correct: 2 });
  await s.collection('actions').doc('r1_p1_answer').set({ answer: 1 });
  await s.collection('rounds').doc('r1').set({ revealed: true });
});

const as = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

describe('regras do Firestore', () => {
  it('membros e a TV leem a sala, os jogadores e as rondas reveladas', async () => {
    for (const u of ['host', 'p1', 'tv']) {
      await assertSucceeds(getDoc(doc(as(u), 'ovr_sessions', sid)));
      await assertSucceeds(getDocs(collection(as(u), 'ovr_sessions', sid, 'players')));
      await assertSucceeds(getDoc(doc(as(u), 'ovr_sessions', sid, 'rounds', 'r1')));
    }
  });
  it('quem não é da sala, ou não tem sessão, não lê nada', async () => {
    await assertFails(getDoc(doc(as('estranho'), 'ovr_sessions', sid)));
    await assertFails(getDocs(collection(as('estranho'), 'ovr_sessions', sid, 'players')));
    await assertFails(getDoc(doc(as(null), 'ovr_sessions', sid)));
  });
  it('respostas certas e respostas dos jogadores ninguém lê, nem a TV', async () => {
    for (const u of ['host', 'p1', 'tv']) {
      await assertFails(getDoc(doc(as(u), 'ovr_sessions', sid, 'secret', 'r1')));
      await assertFails(getDoc(doc(as(u), 'ovr_sessions', sid, 'actions', 'r1_p1_answer')));
    }
  });
  it('a parte privada só o próprio jogador lê', async () => {
    await assertSucceeds(getDoc(doc(as('p1'), 'ovr_sessions', sid, 'private', 'p1')));
    await assertFails(getDoc(doc(as('host'), 'ovr_sessions', sid, 'private', 'p1')));
    await assertFails(getDoc(doc(as('tv'), 'ovr_sessions', sid, 'private', 'p1')));
  });
  it('os telemóveis não escrevem o estado do jogo nem pontos', async () => {
    await assertFails(updateDoc(doc(as('host'), 'ovr_sessions', sid), { state: 'FINISHED' }));
    await assertFails(updateDoc(doc(as('p1'), 'ovr_sessions', sid, 'players', 'p1'), { score: 9999 }));
    await assertFails(updateDoc(doc(as('p1'), 'ovr_sessions', sid, 'players', 'p1'), { score: 9999, lastSeen: serverTimestamp() }));
    await assertFails(setDoc(doc(as('p1'), 'ovr_sessions', sid, 'actions', 'r1_p1_answer'), { answer: 2 }));
    await assertFails(setDoc(doc(as('p1'), 'ovr_sessions', 'nova'), { state: 'WAITING', memberUids: ['p1'] }));
  });
  it('cada jogador só marca que continua ligado, com a hora do servidor', async () => {
    await assertSucceeds(updateDoc(doc(as('p1'), 'ovr_sessions', sid, 'players', 'p1'), { lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(as('p1'), 'ovr_sessions', sid, 'players', 'p1'), { lastSeen: Timestamp.fromMillis(0) }));
    await assertFails(updateDoc(doc(as('p1'), 'ovr_sessions', sid, 'players', 'host'), { lastSeen: serverTimestamp() }));
  });
  it('as coleções dos outros jogos continuam fechadas', async () => {
    await assertFails(getDoc(doc(as('p1'), 'farol-compras', 'x')));
    await assertFails(getDoc(doc(as('p1'), 'ovr_pins', '123456')));
  });
  it('jogos grátis e compras só o servidor lê e escreve (nem o próprio telemóvel)', async () => {
    await assertFails(getDoc(doc(as('p1'), 'ovr_hosts', 'p1')));
    await assertFails(setDoc(doc(as('p1'), 'ovr_hosts', 'p1'), { paid: true }));
    await assertFails(getDoc(doc(as('p1'), 'ovr_purchases', 'x')));
    await assertFails(setDoc(doc(as('p1'), 'ovr_purchases', 'x'), { state: 'paid', uids: ['p1'] }));
  });
  it('ninguém lê os conteúdos (a primeira opção do quiz é a certa): só o servidor', async () => {
    await db.collection('ovr_content_quiz').doc('geo01').set({ cat: 'geo' });
    await db.collection('ovr_content_categories').doc('geo').set({ t: {} });
    for (const u of ['host', 'p1', 'tv', null]) {
      await assertFails(getDoc(doc(as(u), 'ovr_content_quiz', 'geo01')));
      await assertFails(getDocs(collection(as(u), 'ovr_content_quiz')));
      await assertFails(getDocs(collection(as(u), 'ovr_content_categories')));
      await assertFails(setDoc(doc(as(u), 'ovr_content_quiz', 'novo'), { cat: 'geo' }));
    }
  });
  it('a configuração da pontuação também só é do servidor', async () => {
    await db.doc('ovr_config/scoring').set({ correct: 100 });
    for (const u of ['host', 'p1', 'tv', null]) {
      await assertFails(getDoc(doc(as(u), 'ovr_config', 'scoring')));
      await assertFails(setDoc(doc(as(u), 'ovr_config', 'scoring'), { correct: 9999 }));
    }
  });
});
