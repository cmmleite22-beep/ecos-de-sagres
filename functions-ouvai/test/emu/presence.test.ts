import { Timestamp } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it } from 'vitest';
import { PRESENCE } from '../../src/config.js';
import { advance, pauseGame, startGame } from '../../src/game.js';
import { kickPlayer, sweepRoom } from '../../src/presence.js';
import { createRoom, joinRoom } from '../../src/rooms.js';
import { clearDb, ctx, db, reasonOf, roomInput } from './helpers.js';

let t = 1_800_000_000_000;
const as = (uid: string) => ctx(uid, () => t, () => 0.42);
const session = async (sid: string) => (await db.collection('ovr_sessions').doc(sid).get()).data()!;
const player = async (sid: string, uid: string) => (await db.doc(`ovr_sessions/${sid}/players/${uid}`).get()).data();
/** O telemóvel escreve «continuo aqui», como as regras deixam (só lastSeen, com a hora do servidor). */
const beat = (sid: string, uid: string) => db.doc(`ovr_sessions/${sid}/players/${uid}`).update({ lastSeen: Timestamp.fromMillis(t) });

async function room(n: number) {
  const { sessionId, pin } = await createRoom(as('host'), roomInput({ modes: ['quiz'] }));
  const ids = ['host'];
  for (let i = 1; i < n; i++) { await joinRoom(as(`p${i}`), { pin, name: `Jogador ${i}`, avatar: 'polvo' }); ids.push(`p${i}`); }
  return { sessionId, pin, ids };
}

beforeEach(async () => { await clearDb(); t += 10_000_000; });

describe('presença', () => {
  it('quem deixa de dar sinal fica ausente; se for o anfitrião, o papel passa a quem entrou a seguir', async () => {
    const { sessionId } = await room(4);
    t += PRESENCE.staleMs / 2;
    for (const u of ['p1', 'p2', 'p3']) await beat(sessionId, u); // o anfitrião não dá sinal
    t += PRESENCE.staleMs / 2 + 1_000;
    expect((await sweepRoom(as('p2'), { sessionId })).changed).toBe(true);
    const s = await session(sessionId);
    expect(s.hostUid).toBe('p1');
    expect(await player(sessionId, 'host')).toMatchObject({ connected: false, away: true, isHost: false });
    expect(await player(sessionId, 'p1')).toMatchObject({ isHost: true, connected: true });
    // os que deram sinal continuam presentes
    expect((await player(sessionId, 'p3'))!.connected).toBe(true);
  });

  it('com toda a gente a dar sinal nada muda, e pedir de novo não estraga nada', async () => {
    const { sessionId } = await room(4);
    t += 5_000;
    expect((await sweepRoom(as('p1'), { sessionId })).changed).toBe(false);
    expect((await sweepRoom(as('p1'), { sessionId })).changed).toBe(false);
    expect((await session(sessionId)).hostUid).toBe('host');
  });

  it('quem volta depois de perder a rede fica outra vez presente, sem perder os pontos', async () => {
    const { sessionId } = await room(4);
    t += PRESENCE.staleMs + 1_000;
    for (const u of ['host', 'p1', 'p2']) await beat(sessionId, u);
    await sweepRoom(as('p1'), { sessionId });
    expect((await player(sessionId, 'p3'))!.away).toBe(true);
    await db.doc(`ovr_sessions/${sessionId}/players/p3`).update({ score: 300 });
    expect((await sweepRoom(as('p3'), { sessionId })).changed).toBe(true);
    expect(await player(sessionId, 'p3')).toMatchObject({ connected: true, away: false, score: 300 });
  });

  it('a meio do jogo, avançar de fase também marca os ausentes (um anfitrião com o telemóvel desligado não trava a pausa)', async () => {
    const { sessionId } = await room(4);
    await startGame(as('host'), { sessionId });
    t += PRESENCE.staleMs + 1_000;
    for (const u of ['p1', 'p2', 'p3']) await beat(sessionId, u);
    const r = (await session(sessionId)).round;
    await advance(as('p2'), { sessionId, n: r.n, phase: r.phase });
    const s = await session(sessionId);
    expect(s.hostUid).toBe('p1');
    expect(s.round.phase).not.toBe('countdown');
    // agora é o novo anfitrião que pode pausar; o antigo não
    expect(await reasonOf(pauseGame(as('host'), { sessionId }))).toBe('not-host');
    await pauseGame(as('p1'), { sessionId });
    expect((await session(sessionId)).state).toBe('PAUSED');
  });

  it('em pausa, com o anfitrião desaparecido, outro telemóvel pede a limpeza e passa a poder retomar', async () => {
    const { sessionId } = await room(4);
    await startGame(as('host'), { sessionId });
    await pauseGame(as('host'), { sessionId });
    t += PRESENCE.staleMs + 1_000;
    for (const u of ['p1', 'p2', 'p3']) await beat(sessionId, u);
    await sweepRoom(as('p3'), { sessionId });
    expect((await session(sessionId)).hostUid).toBe('p1');
  });

  it('só quem está na sala pode pedir a limpeza', async () => {
    const { sessionId } = await room(4);
    expect(await reasonOf(sweepRoom(as('intruso'), { sessionId }))).toBe('not-member');
    expect(await reasonOf(sweepRoom(as(undefined as unknown as string), { sessionId }))).toBe('unauthenticated');
  });
});

describe('anfitrião retira um jogador', () => {
  it('na sala de espera: o jogador sai, deixa de poder ler a sala e não volta a entrar com o mesmo telemóvel', async () => {
    const { sessionId, pin } = await room(5);
    expect(await kickPlayer(as('host'), { sessionId, uid: 'p2' })).toEqual({ playerCount: 4 });
    const s = await session(sessionId);
    expect(s.memberUids).not.toContain('p2');
    expect(s.playerCount).toBe(4);
    expect(await player(sessionId, 'p2')).toBeUndefined();
    expect(await reasonOf(joinRoom(as('p2'), { pin, name: 'Outro nome', avatar: 'gata' }))).toBe('kicked');
    // o lugar fica livre para outra pessoa
    await joinRoom(as('p9'), { pin, name: 'Nova', avatar: 'gata' });
    expect((await session(sessionId)).playerCount).toBe(5);
  });

  it('só o anfitrião retira, e não se pode retirar a si próprio nem a quem não está na sala', async () => {
    const { sessionId } = await room(4);
    expect(await reasonOf(kickPlayer(as('p1'), { sessionId, uid: 'p2' }))).toBe('not-host');
    expect(await reasonOf(kickPlayer(as('host'), { sessionId, uid: 'host' }))).toBe('invalid-player');
    expect(await reasonOf(kickPlayer(as('host'), { sessionId, uid: 'ninguem' }))).toBe('invalid-player');
    expect(await reasonOf(kickPlayer(as('host'), { sessionId, uid: 42 }))).toBe('invalid-player');
  });

  it('a meio do jogo: o jogador sai e o jogo continua sem esperar por ele', async () => {
    const { sessionId } = await room(5);
    await startGame(as('host'), { sessionId });
    await kickPlayer(as('host'), { sessionId, uid: 'p4' });
    const s = await session(sessionId);
    expect(s.playerCount).toBe(4);
    expect(s.state).toBe('STARTING');
    expect(await reasonOf(sweepRoom(as('p4'), { sessionId }))).toBe('not-member');
  });
});
