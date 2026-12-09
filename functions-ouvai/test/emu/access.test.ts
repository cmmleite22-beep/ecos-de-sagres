import { beforeEach, describe, expect, it } from 'vitest';
import { FREE_GAMES, MAX_DEVICES_PER_PURCHASE, emulatorVerifier, hostStatus, registerPurchase, type PlayVerifier } from '../../src/access.js';
import { playAgain, startGame } from '../../src/game.js';
import { leaveRoom, createRoom, joinRoom } from '../../src/rooms.js';
import { clearDb, ctx, db, reasonOf, roomInput } from './helpers.js';

let t = 1_000_000;
const as = (uid: string) => ctx(uid, () => t, () => 0.42);

/** Sala com 4 jogadores, pronta a começar. */
async function room(owner = 'host') {
  const { sessionId, pin } = await createRoom(as(owner), roomInput({ modes: ['quiz'] }));
  for (const n of [1, 2, 3]) await joinRoom(as(`${owner}-p${n}`), { pin, name: `J${n}`, avatar: 'dino' });
  return sessionId;
}

/** Leva o jogo até ao fim à força (o fim do jogo já é testado noutros ficheiros). */
async function finish(sessionId: string) {
  await db.collection('ovr_sessions').doc(sessionId).update({ state: 'FINISHED' });
}

/** Verificador que regista as chamadas, para confirmar que a Google Play é consultada e a compra reconhecida. */
function spyVerifier(): PlayVerifier & { verified: string[]; acked: string[] } {
  const verified: string[] = [];
  const acked: string[] = [];
  return {
    verified, acked,
    async verify(token) { verified.push(token); return emulatorVerifier.verify(token); },
    async acknowledge(token) { acked.push(token); },
  };
}

beforeEach(async () => { t = 1_000_000; await clearDb(); });

describe('jogos grátis', () => {
  it(`o anfitrião tem ${FREE_GAMES} jogos grátis; o seguinte pede o desbloqueio`, async () => {
    expect(await hostStatus(as('host'))).toEqual({ paid: false, freeUsed: 0, freeGames: FREE_GAMES, freeLeft: FREE_GAMES });
    const sid = await room();
    for (let i = 1; i <= FREE_GAMES; i++) {
      await startGame(as('host'), { sessionId: sid });
      await finish(sid);
      await playAgain(as('host'), { sessionId: sid });
      expect((await hostStatus(as('host'))).freeLeft).toBe(FREE_GAMES - i);
    }
    expect(await reasonOf(startGame(as('host'), { sessionId: sid }))).toBe('needs-unlock');
    // o jogo recusado não conta nem muda a sala
    expect((await hostStatus(as('host'))).freeUsed).toBe(FREE_GAMES);
    expect((await db.collection('ovr_sessions').doc(sid).get()).get('state')).toBe('WAITING');
  });

  it('os convidados não gastam jogos, e uma sala nova não dá jogos novos', async () => {
    const sid = await room();
    await startGame(as('host'), { sessionId: sid });
    expect((await hostStatus(as('host-p1'))).freeUsed).toBe(0);
    await db.collection('ovr_hosts').doc('host').set({ freeUsed: FREE_GAMES }, { merge: true });
    const outra = await room();
    expect(await reasonOf(startGame(as('host'), { sessionId: outra }))).toBe('needs-unlock');
  });

  it('se o anfitrião sair e o papel passar a outro, conta para quem criou a sala', async () => {
    const sid = await room();
    await leaveRoom(as('host'), { sessionId: sid });
    const s = (await db.collection('ovr_sessions').doc(sid).get()).data()!;
    expect(s.hostUid).not.toBe('host');
    await joinRoom(as('extra'), { pin: s.pin, name: 'Extra', avatar: 'gata' });
    await startGame(as(s.hostUid), { sessionId: sid });
    expect((await hostStatus(as('host'))).freeUsed).toBe(1);
    expect((await hostStatus(as(s.hostUid))).freeUsed).toBe(0);
  });

  it('salas antigas sem dono registado contam para o anfitrião atual', async () => {
    const sid = await room();
    await db.collection('ovr_sessions').doc(sid).update({ ownerUid: null });
    await startGame(as('host'), { sessionId: sid });
    expect((await hostStatus(as('host'))).freeUsed).toBe(1);
  });
});

describe('compra «Anfitrião»', () => {
  it('compra paga: confirma na Google Play, reconhece e desbloqueia jogos ilimitados', async () => {
    const play = spyVerifier();
    await db.collection('ovr_hosts').doc('host').set({ freeUsed: FREE_GAMES });
    const r = await registerPurchase(as('host'), { purchaseToken: 'test-paid-abc123456789' }, play);
    expect(r).toMatchObject({ state: 'paid', paid: true });
    expect(play.verified).toEqual(['test-paid-abc123456789']);
    expect(play.acked).toEqual(['test-paid-abc123456789']);
    const sid = await room();
    for (let i = 0; i < 3; i++) {
      await startGame(as('host'), { sessionId: sid });
      await finish(sid);
      await playAgain(as('host'), { sessionId: sid });
    }
    expect(await hostStatus(as('host'))).toMatchObject({ paid: true, freeUsed: FREE_GAMES });
    // o token não fica guardado, só o resumo
    const docs = (await db.collection('ovr_purchases').get()).docs;
    expect(docs).toHaveLength(1);
    expect(docs[0].id).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(docs[0].data())).not.toContain('abc123456789');
  });

  it('pendente ou cancelada não desbloqueia; um token inventado é recusado', async () => {
    const play = spyVerifier();
    expect(await registerPurchase(as('host'), { purchaseToken: 'test-pending-abc123456789' }, play)).toMatchObject({ state: 'pending', paid: false });
    expect(await registerPurchase(as('host'), { purchaseToken: 'test-cancelled-abc123456789' }, play)).toMatchObject({ state: 'cancelled', paid: false });
    expect(await registerPurchase(as('host'), { purchaseToken: 'qualquer-coisa-123' }, play)).toMatchObject({ state: 'invalid', paid: false });
    expect(await reasonOf(registerPurchase(as('host'), { purchaseToken: 'x' }, play))).toBe('invalid-purchase');
    expect(await reasonOf(registerPurchase(as('host'), { purchaseToken: 'tem espaços e <html>' }, play))).toBe('invalid-purchase');
    expect(await reasonOf(registerPurchase(ctx(undefined), { purchaseToken: 'test-paid-abc123456789' }, play))).toBe('unauthenticated');
    expect((await hostStatus(as('host'))).paid).toBe(false);
  });

  it(`restaurar noutro telemóvel funciona até ${MAX_DEVICES_PER_PURCHASE} telemóveis, sem voltar a perguntar à Google Play`, async () => {
    const play = spyVerifier();
    const token = 'test-paid-restaurar12345';
    for (let i = 0; i < MAX_DEVICES_PER_PURCHASE; i++) expect((await registerPurchase(as(`tel${i}`), { purchaseToken: token }, play)).paid).toBe(true);
    expect(play.verified).toHaveLength(1);
    expect((await registerPurchase(as('tel0'), { purchaseToken: token }, play)).paid).toBe(true); // o mesmo outra vez
    expect(await reasonOf(registerPurchase(as('mais-um'), { purchaseToken: token }, play))).toBe('purchase-limit');
  });
});
