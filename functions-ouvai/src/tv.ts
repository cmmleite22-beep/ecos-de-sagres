// Ligação da TV (recetor Google Cast) à sala.
// A TV não é um jogador: entra com sessão anónima própria e só pode LER a vista pública da sala.
// Para isso o anfitrião pede um convite de uso único, a app envia-o à TV pelo canal Cast, e a TV troca-o
// aqui por acesso de leitura. Um convite roubado depois de usado, ou passados 2 minutos, não serve para nada.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { COL, MAX_TVS, TV_INVITE_TTL_MS, type GameState } from './config.js';
import type { Ctx } from './rooms.js';
import { GameError, checkInvite, checkSessionId } from './validation.js';

const hash = (code: string) => createHash('sha256').update(code).digest('hex');
const nowOf = (ctx: Ctx) => (ctx.now ? ctx.now() : Date.now());
const closed = (state: GameState) => state === 'CANCELLED' || state === 'FINISHED';

export async function createTvInvite(ctx: Ctx, input: { sessionId: unknown }): Promise<{ invite: string; expiresInMs: number }> {
  if (!ctx.uid) throw new GameError('unauthenticated', 'unauthenticated');
  const uid = ctx.uid;
  const sessionId = checkSessionId(input?.sessionId);
  const sessionRef = ctx.db.collection(COL.sessions).doc(sessionId);
  const invite = randomBytes(16).toString('hex');
  await ctx.db.runTransaction(async (tx) => {
    const s = await tx.get(sessionRef);
    if (!s.exists || !(s.get('memberUids') as string[]).includes(uid)) throw new GameError('permission-denied', 'not-member');
    if (s.get('hostUid') !== uid) throw new GameError('permission-denied', 'not-host');
    if (closed(s.get('state') as GameState)) throw new GameError('failed-precondition', 'bad-state');
    // só fica guardado o resumo do convite; o último pedido substitui o anterior
    tx.set(sessionRef.collection('secret').doc('tv'), {
      codeHash: hash(invite), expiresAt: Timestamp.fromMillis(nowOf(ctx) + TV_INVITE_TTL_MS), used: false,
    });
  });
  return { invite, expiresInMs: TV_INVITE_TTL_MS };
}

export async function attachTv(ctx: Ctx, input: { sessionId: unknown; invite: unknown }): Promise<{ attached: true }> {
  if (!ctx.uid) throw new GameError('unauthenticated', 'unauthenticated');
  const uid = ctx.uid;
  const sessionId = checkSessionId(input?.sessionId);
  const invite = checkInvite(input?.invite);
  const sessionRef = ctx.db.collection(COL.sessions).doc(sessionId);
  const secretRef = sessionRef.collection('secret').doc('tv');
  await ctx.db.runTransaction(async (tx) => {
    const [s, secret] = [await tx.get(sessionRef), await tx.get(secretRef)];
    // a mesma resposta para sala inexistente, convite errado, usado ou fora de prazo: não se dá pistas
    if (!s.exists || closed(s.get('state') as GameState) || !secret.exists) throw new GameError('permission-denied', 'invite-invalid');
    const tvs = (s.get('tvUids') as string[] | undefined) ?? [];
    const t = nowOf(ctx);
    const a = Buffer.from(hash(invite), 'hex');
    const b = Buffer.from(secret.get('codeHash') as string, 'hex');
    const matches = a.length === b.length && timingSafeEqual(a, b);
    if (!matches) throw new GameError('permission-denied', 'invite-invalid');
    if (tvs.includes(uid)) return; // a mesma TV a repetir o pedido (mensagem Cast duplicada)
    if (secret.get('used') === true || (secret.get('expiresAt') as Timestamp).toMillis() <= t) {
      throw new GameError('permission-denied', 'invite-invalid');
    }
    const ts = Timestamp.fromMillis(t);
    tx.update(secretRef, { used: true, usedAt: ts });
    // guardam-se só as últimas TVs: uma TV que reinicia recebe outra identidade e a antiga deixa de contar
    const next = [...tvs, uid].slice(-MAX_TVS);
    tx.update(sessionRef, { tvUids: next, tvAttachedAt: ts, updatedAt: ts, version: FieldValue.increment(1) });
  });
  return { attached: true };
}
