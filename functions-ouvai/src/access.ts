// Jogos grátis e compra única «Anfitrião».
//
// • Cada anfitrião (o telemóvel Android que criou a sala, pela sua identidade anónima) tem FREE_GAMES jogos grátis,
//   com os quatro modos completos. Cada jogo começado conta um («Jogar outra vez» também, porque volta a começar).
// • Depois disso, a compra única do produto «anfitriao» na Google Play desbloqueia jogos ilimitados para sempre.
// • Os convidados nunca pagam nem contam: só o dono da sala é verificado quando o jogo começa.
//
// A compra é confirmada aqui com a Google Play (API Android Publisher), nunca só no telemóvel. O token de compra
// não fica guardado: guarda-se o resumo SHA-256, que é sempre o mesmo para a mesma compra.
import { createHash } from 'node:crypto';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { COL } from './config.js';
import type { Ctx } from './rooms.js';
import { GameError } from './validation.js';

export const FREE_GAMES = 8;
export const PACKAGE = 'pt.ouvaiouracha.app';
export const PRODUCT = 'anfitriao';
/** Uma compra pode desbloquear alguns telemóveis da mesma conta Google (troca de telemóvel, reinstalação). */
export const MAX_DEVICES_PER_PURCHASE = 5;

export type PlayState = 'paid' | 'pending' | 'cancelled' | 'invalid';
export interface PlayVerifier {
  verify(token: string): Promise<{ state: PlayState; orderId?: string; acknowledged?: boolean }>;
  acknowledge(token: string): Promise<void>;
}

export interface HostAccess { paid: boolean; freeUsed: number; freeGames: number; freeLeft: number }

const purchaseIdOf = (token: string) => createHash('sha256').update(token).digest('hex');
const validToken = (t: unknown): t is string => typeof t === 'string' && t.length > 10 && t.length < 4096 && /^[\w.\-:]+$/.test(t);

function uidOf(ctx: Ctx): string {
  if (!ctx.uid) throw new GameError('unauthenticated', 'unauthenticated');
  return ctx.uid;
}

const accessOf = (data: FirebaseFirestore.DocumentData | undefined): HostAccess => {
  const freeUsed = Math.max(0, Number(data?.freeUsed) || 0);
  return { paid: data?.paid === true, freeUsed, freeGames: FREE_GAMES, freeLeft: Math.max(0, FREE_GAMES - freeUsed) };
};

/** Quantos jogos grátis restam a este telemóvel e se já comprou. */
export async function hostStatus(ctx: Ctx): Promise<HostAccess> {
  const uid = uidOf(ctx);
  return accessOf((await ctx.db.collection(COL.hosts).doc(uid).get()).data());
}

/**
 * Dentro da transação de «Começar»: confirma que o dono da sala pode começar mais um jogo e conta-o.
 * Tem de ser chamada depois de todas as leituras da transação e antes das escritas (regra do Firestore).
 */
export async function readAccess(tx: Transaction, ctx: Ctx, ownerUid: string) {
  const ref = ctx.db.collection(COL.hosts).doc(ownerUid);
  const access = accessOf((await tx.get(ref)).data());
  return {
    access,
    /** Lança needs-unlock se não houver jogos; senão conta o jogo (só quando não comprou). */
    consume() {
      if (access.paid) return;
      if (access.freeLeft <= 0) throw new GameError('failed-precondition', 'needs-unlock');
      tx.set(ref, { freeUsed: access.freeUsed + 1, lastGameAt: FieldValue.serverTimestamp() }, { merge: true });
    },
  };
}

/**
 * O telemóvel acabou de comprar (ou está a restaurar uma compra antiga noutro telemóvel): confirmar com a
 * Google Play, reconhecer a compra (sem isso a Google devolve o dinheiro ao fim de 3 dias) e desbloquear.
 */
export async function registerPurchase(ctx: Ctx, input: { purchaseToken: unknown }, play: PlayVerifier): Promise<HostAccess & { state: PlayState }> {
  const uid = uidOf(ctx);
  const token = input?.purchaseToken;
  if (!validToken(token)) throw new GameError('invalid-argument', 'invalid-purchase');
  const purchaseRef = ctx.db.collection(COL.purchases).doc(purchaseIdOf(token));
  const hostRef = ctx.db.collection(COL.hosts).doc(uid);

  const known = (await purchaseRef.get()).data();
  let state: PlayState = known?.state === 'paid' ? 'paid' : 'invalid';
  let orderId = (known?.orderId as string | undefined) ?? '';
  if (state !== 'paid') {
    const v = await play.verify(token);
    state = v.state;
    orderId = v.orderId ?? '';
    if (state === 'paid' && !v.acknowledged) {
      try { await play.acknowledge(token); } catch (e) { console.warn('acknowledge falhou; volta a tentar na próxima vez', e); }
    }
  }
  if (state !== 'paid') {
    await purchaseRef.set({ state, orderId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { ...accessOf((await hostRef.get()).data()), state };
  }

  return ctx.db.runTransaction(async (tx) => {
    const [p, h] = await Promise.all([tx.get(purchaseRef), tx.get(hostRef)]);
    const uids = (p.get('uids') as string[] | undefined) ?? [];
    if (!uids.includes(uid) && uids.length >= MAX_DEVICES_PER_PURCHASE) throw new GameError('failed-precondition', 'purchase-limit');
    tx.set(purchaseRef, {
      state: 'paid', orderId, product: PRODUCT, uids: FieldValue.arrayUnion(uid), updatedAt: FieldValue.serverTimestamp(),
      ...(p.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
    tx.set(hostRef, { paid: true, purchase: purchaseRef.id, paidAt: FieldValue.serverTimestamp() }, { merge: true });
    return { ...accessOf({ ...h.data(), paid: true }), state };
  });
}

/** Verificação verdadeira na Google Play, com a conta de serviço que tem acesso à app na Play Console. */
export function googlePlayVerifier(getClient: () => Promise<{ request: (o: { url: string; method?: string; data?: unknown }) => Promise<{ data: Record<string, unknown> }> }>): PlayVerifier {
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/products/${PRODUCT}/tokens/`;
  return {
    async verify(token) {
      const client = await getClient();
      try {
        const { data } = await client.request({ url: base + encodeURIComponent(token) });
        // purchaseState: 0 comprada, 1 cancelada, 2 pendente (por exemplo, pagamento em dinheiro numa loja)
        const s = data.purchaseState;
        return { state: s === 0 ? 'paid' : s === 2 ? 'pending' : 'cancelled', orderId: String(data.orderId ?? ''), acknowledged: data.acknowledgementState === 1 };
      } catch (e) {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status === 400 || status === 404 || status === 410) return { state: 'invalid' };
        throw e;
      }
    },
    async acknowledge(token) {
      const client = await getClient();
      await client.request({ url: base + encodeURIComponent(token) + ':acknowledge', method: 'POST', data: {} });
    },
  };
}

/** Só no emulador (testes automáticos): tokens «test-paid-…», «test-pending-…» e «test-cancelled-…». */
export const emulatorVerifier: PlayVerifier = {
  async verify(token) {
    const m = /^test-(paid|pending|cancelled)-/.exec(token);
    return m ? { state: m[1] as PlayState, orderId: `GPA.TEST-${token.slice(-6)}`, acknowledged: false } : { state: 'invalid' };
  },
  async acknowledge() {},
};
