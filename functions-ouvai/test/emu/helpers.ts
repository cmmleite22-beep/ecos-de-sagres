import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Ctx } from '../../src/rooms.js';

export const PROJECT = 'demo-ouvai';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Estes testes correm no emulador: npm run test:emu');
if (!getApps().length) initializeApp({ projectId: PROJECT });
export const db = getFirestore();

export const ctx = (uid: string | undefined, now?: () => number, rand?: () => number): Ctx => ({ db, uid, now, rand });

export async function clearDb() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
}

export async function reasonOf(p: Promise<unknown>): Promise<string> {
  try { await p; return 'ok'; } catch (e) { return (e as { reason?: string }).reason ?? String(e); }
}

export const roomInput = (over: Record<string, unknown> = {}) => ({
  lang: 'pt-PT', modes: ['quiz', 'who'], maxPlayers: 10, adultContent: false, name: 'Anfitriã', avatar: 'raio', ...over,
});
