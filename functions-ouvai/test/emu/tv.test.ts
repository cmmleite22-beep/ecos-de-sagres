import { beforeEach, describe, expect, it } from 'vitest';
import { createRoom, joinRoom, leaveRoom } from '../../src/rooms.js';
import { attachTv, createTvInvite } from '../../src/tv.js';
import { TV_INVITE_TTL_MS } from '../../src/config.js';
import { clearDb, ctx, db, reasonOf, roomInput } from './helpers.js';

const session = async (sid: string) => (await db.collection('ovr_sessions').doc(sid).get()).data()!;

beforeEach(clearDb);

describe('ligar a TV à sala', () => {
  it('o anfitrião pede um convite e a TV troca-o por acesso de leitura', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const { invite } = await createTvInvite(ctx('host'), { sessionId });
    expect(invite).toMatch(/^[a-f0-9]{32}$/);
    expect(await attachTv(ctx('tv1'), { sessionId, invite })).toEqual({ attached: true });
    const s = await session(sessionId);
    expect(s.tvUids).toEqual(['tv1']);
    expect(s.memberUids).toEqual(['host']); // a TV não é um jogador
    expect(s.playerCount).toBe(1);
  });
  it('o convite não fica guardado em claro', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const { invite } = await createTvInvite(ctx('host'), { sessionId });
    const secret = (await db.doc(`ovr_sessions/${sessionId}/secret/tv`).get()).data()!;
    expect(JSON.stringify(secret)).not.toContain(invite);
  });
  it('só o anfitrião pode pedir o convite', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    await joinRoom(ctx('p1'), { pin, name: 'Rui', avatar: 'polvo' });
    expect(await reasonOf(createTvInvite(ctx('p1'), { sessionId }))).toBe('not-host');
    expect(await reasonOf(createTvInvite(ctx('fora'), { sessionId }))).toBe('not-member');
    expect(await reasonOf(createTvInvite(ctx(undefined), { sessionId }))).toBe('unauthenticated');
  });
  it('um convite só serve uma vez', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const { invite } = await createTvInvite(ctx('host'), { sessionId });
    await attachTv(ctx('tv1'), { sessionId, invite });
    expect(await reasonOf(attachTv(ctx('intruso'), { sessionId, invite }))).toBe('invite-invalid');
    expect((await session(sessionId)).tvUids).toEqual(['tv1']);
  });
  it('a mesma TV pode repetir o pedido sem erro (mensagem duplicada)', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const { invite } = await createTvInvite(ctx('host'), { sessionId });
    await attachTv(ctx('tv1'), { sessionId, invite });
    expect(await attachTv(ctx('tv1'), { sessionId, invite })).toEqual({ attached: true });
    expect((await session(sessionId)).tvUids).toEqual(['tv1']);
  });
  it('convite errado, mal formado, fora de prazo ou de outra sala é recusado', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const other = await createRoom(ctx('host2'), roomInput());
    let t = 1_000_000;
    const { invite } = await createTvInvite(ctx('host', () => t), { sessionId });
    expect(await reasonOf(attachTv(ctx('tv'), { sessionId, invite: 'f'.repeat(32) }))).toBe('invite-invalid');
    expect(await reasonOf(attachTv(ctx('tv'), { sessionId, invite: 'abc' }))).toBe('invite-invalid');
    expect(await reasonOf(attachTv(ctx('tv'), { sessionId: other.sessionId, invite }))).toBe('invite-invalid');
    t += TV_INVITE_TTL_MS + 1;
    expect(await reasonOf(attachTv(ctx('tv', () => t), { sessionId, invite }))).toBe('invite-invalid');
    expect((await session(sessionId)).tvUids).toEqual([]);
  });
  it('um convite novo anula o anterior', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const first = await createTvInvite(ctx('host'), { sessionId });
    const second = await createTvInvite(ctx('host'), { sessionId });
    expect(await reasonOf(attachTv(ctx('tv'), { sessionId, invite: first.invite }))).toBe('invite-invalid');
    await attachTv(ctx('tv'), { sessionId, invite: second.invite });
  });
  it('TV que reinicia: ficam só as 3 últimas identidades', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    for (const tv of ['tv1', 'tv2', 'tv3', 'tv4']) {
      const { invite } = await createTvInvite(ctx('host'), { sessionId });
      await attachTv(ctx(tv), { sessionId, invite });
    }
    expect((await session(sessionId)).tvUids).toEqual(['tv2', 'tv3', 'tv4']);
  });
  it('sala cancelada não aceita TV', async () => {
    const { sessionId } = await createRoom(ctx('host'), roomInput());
    const { invite } = await createTvInvite(ctx('host'), { sessionId });
    await leaveRoom(ctx('host'), { sessionId });
    expect(await reasonOf(attachTv(ctx('tv'), { sessionId, invite }))).toBe('invite-invalid');
  });
});
