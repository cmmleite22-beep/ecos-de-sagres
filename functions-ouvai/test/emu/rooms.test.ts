import { beforeEach, describe, expect, it } from 'vitest';
import { startGame } from '../../src/game.js';
import { cleanupOldRooms, createRoom, joinRoom, leaveRoom } from '../../src/rooms.js';
import { ROOM_TTL_MS } from '../../src/config.js';
import { clearDb, ctx, db, reasonOf, roomInput } from './helpers.js';

const players = (sid: string) => db.collection('ovr_sessions').doc(sid).collection('players').get();
const session = async (sid: string) => (await db.collection('ovr_sessions').doc(sid).get()).data()!;

beforeEach(clearDb);

describe('criar sala', () => {
  it('cria a sala em WAITING, com o anfitrião e um PIN de 6 algarismos', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    expect(pin).toMatch(/^[1-9]\d{5}$/);
    const s = await session(sessionId);
    expect(s).toMatchObject({ state: 'WAITING', hostUid: 'host', lang: 'pt-PT', modes: ['quiz', 'who'], maxPlayers: 10, playerCount: 1, memberUids: ['host'], adultContent: false });
    const p = (await players(sessionId)).docs.map((d) => d.data());
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ name: 'Anfitriã', avatar: 'raio', isHost: true, score: 0, seat: 0 });
    expect((await db.collection('ovr_pins').doc(pin).get()).get('sessionId')).toBe(sessionId);
  });
  it('recusa sem sessão iniciada e com opções inválidas', async () => {
    expect(await reasonOf(createRoom(ctx(undefined), roomInput()))).toBe('unauthenticated');
    expect(await reasonOf(createRoom(ctx('h'), roomInput({ maxPlayers: 12 })))).toBe('invalid-max');
    expect(await reasonOf(createRoom(ctx('h'), roomInput({ lang: 'de' })))).toBe('invalid-lang');
  });
});

describe('entrar numa sala', () => {
  it('entra com o PIN e aparece na lista de jogadores', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    const r = await joinRoom(ctx('p1'), { pin, name: 'Rui', avatar: 'polvo' });
    expect(r).toEqual({ sessionId, rejoined: false });
    const s = await session(sessionId);
    expect(s.playerCount).toBe(2);
    expect(s.memberUids).toEqual(['host', 'p1']);
  });
  it('PIN inválido ou inexistente', async () => {
    expect(await reasonOf(joinRoom(ctx('p1'), { pin: '12', name: 'Rui', avatar: 'polvo' }))).toBe('invalid-pin');
    expect(await reasonOf(joinRoom(ctx('p1'), { pin: '999999', name: 'Rui', avatar: 'polvo' }))).toBe('pin-not-found');
  });
  it('nome repetido na mesma sala é recusado, sem distinguir acentos', async () => {
    const { pin } = await createRoom(ctx('host'), roomInput({ name: 'João' }));
    expect(await reasonOf(joinRoom(ctx('p1'), { pin, name: 'joao', avatar: 'polvo' }))).toBe('name-taken');
  });
  it('quem volta à sala mantém o lugar e não conta como novo jogador', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    await joinRoom(ctx('p1'), { pin, name: 'Rui', avatar: 'polvo' });
    const again = await joinRoom(ctx('p1'), { pin });
    expect(again.rejoined).toBe(true);
    expect((await session(sessionId)).playerCount).toBe(2);
  });
  it('sala com máximo 4: o quinto jogador é recusado', async () => {
    const { pin } = await createRoom(ctx('host'), roomInput({ maxPlayers: 4 }));
    for (const n of [1, 2, 3]) await joinRoom(ctx(`p${n}`), { pin, name: `J${n}`, avatar: 'dino' });
    expect(await reasonOf(joinRoom(ctx('p4'), { pin, name: 'J4', avatar: 'dino' }))).toBe('room-full');
  });
  it('limite de 10: com 14 telemóveis a entrar ao mesmo tempo, só entram 9 além do anfitrião', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput({ maxPlayers: 10 }));
    const results = await Promise.all(Array.from({ length: 14 }, (_, i) => reasonOf(joinRoom(ctx(`p${i}`), { pin, name: `Jogador ${i}`, avatar: 'astro' }))));
    expect(results.filter((r) => r === 'ok')).toHaveLength(9);
    expect(results.filter((r) => r === 'room-full')).toHaveLength(5);
    const s = await session(sessionId);
    expect(s.playerCount).toBe(10);
    expect(s.memberUids).toHaveLength(10);
    expect((await players(sessionId)).size).toBe(10);
    // cada jogador ficou com um lugar diferente
    const seats = new Set((await players(sessionId)).docs.map((d) => d.get('seat')));
    expect(seats.size).toBe(10);
  });
  it('não entra depois de o jogo começar', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    for (const n of [1, 2, 3]) await joinRoom(ctx(`p${n}`), { pin, name: `J${n}`, avatar: 'dino' });
    await startGame(ctx('host'), { sessionId });
    expect(await reasonOf(joinRoom(ctx('late'), { pin, name: 'Tarde', avatar: 'dino' }))).toBe('game-started');
  });
  it('trava quem tenta adivinhar PINs (mais de 10 tentativas por minuto)', async () => {
    let t = 1_000_000;
    const c = ctx('bot', () => t);
    for (let i = 0; i < 10; i++) await reasonOf(joinRoom(c, { pin: '111111', name: 'x', avatar: 'dino' }));
    expect(await reasonOf(joinRoom(c, { pin: '111111', name: 'x', avatar: 'dino' }))).toBe('too-many-attempts');
    t += 61_000;
    expect(await reasonOf(joinRoom(c, { pin: '111111', name: 'x', avatar: 'dino' }))).toBe('pin-not-found');
  });
});

describe('iniciar o jogo', () => {
  it('bluff e votação sozinhos: só com 4 ou mais jogadores e só pelo anfitrião', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput({ modes: ['bluff', 'who'] }));
    for (const n of [1, 2]) await joinRoom(ctx(`p${n}`), { pin, name: `J${n}`, avatar: 'dino' });
    expect(await reasonOf(startGame(ctx('host'), { sessionId }))).toBe('not-enough-players');
    await joinRoom(ctx('p3'), { pin, name: 'J3', avatar: 'dino' });
    expect(await reasonOf(startGame(ctx('p1'), { sessionId }))).toBe('not-host');
    expect(await reasonOf(startGame(ctx('estranho'), { sessionId }))).toBe('not-member');
    expect(await startGame(ctx('host'), { sessionId })).toEqual({ state: 'STARTING' });
    expect(await reasonOf(startGame(ctx('host'), { sessionId }))).toBe('bad-state');
  });
});

describe('sair da sala', () => {
  it('na sala de espera o jogador sai mesmo', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    await joinRoom(ctx('p1'), { pin, name: 'Rui', avatar: 'polvo' });
    await leaveRoom(ctx('p1'), { sessionId });
    const s = await session(sessionId);
    expect(s.playerCount).toBe(1);
    expect(s.memberUids).toEqual(['host']);
  });
  it('se o anfitrião sai, o papel passa a quem entrou a seguir', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    await joinRoom(ctx('p1'), { pin, name: 'Rui', avatar: 'polvo' });
    await joinRoom(ctx('p2'), { pin, name: 'Eva', avatar: 'gata' });
    await leaveRoom(ctx('host'), { sessionId });
    const s = await session(sessionId);
    expect(s.hostUid).toBe('p1');
    expect((await db.collection('ovr_sessions').doc(sessionId).collection('players').doc('p1').get()).get('isHost')).toBe(true);
  });
  it('se o último sai, a sala é cancelada e o PIN libertado', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    expect(await leaveRoom(ctx('host'), { sessionId })).toEqual({ state: 'CANCELLED' });
    expect((await session(sessionId)).state).toBe('CANCELLED');
    expect((await db.collection('ovr_pins').doc(pin).get()).exists).toBe(false);
    expect(await reasonOf(joinRoom(ctx('p1'), { pin, name: 'Rui', avatar: 'polvo' }))).toBe('pin-not-found');
  });
  it('com o jogo a decorrer ninguém é eliminado: fica desligado e mantém os pontos', async () => {
    const { sessionId, pin } = await createRoom(ctx('host'), roomInput());
    for (const n of [1, 2, 3]) await joinRoom(ctx(`p${n}`), { pin, name: `J${n}`, avatar: 'dino' });
    await startGame(ctx('host'), { sessionId });
    await db.collection('ovr_sessions').doc(sessionId).collection('players').doc('p2').update({ score: 300 });
    await leaveRoom(ctx('p2'), { sessionId });
    const p2 = (await db.collection('ovr_sessions').doc(sessionId).collection('players').doc('p2').get()).data()!;
    expect(p2).toMatchObject({ connected: false, score: 300 });
    expect((await session(sessionId)).playerCount).toBe(4);
    const back = await joinRoom(ctx('p2'), { pin });
    expect(back.rejoined).toBe(true);
    expect((await db.collection('ovr_sessions').doc(sessionId).collection('players').doc('p2').get()).data()).toMatchObject({ connected: true, score: 300 });
  });
});

describe('limpeza de salas antigas', () => {
  it('apaga salas expiradas e os seus PINs, sem tocar nas atuais', async () => {
    const t0 = Date.now();
    const old = await createRoom(ctx('a', () => t0 - ROOM_TTL_MS - 1000), roomInput());
    expect(await cleanupOldRooms(ctx('c'))).toBe(1);
    expect(await cleanupOldRooms(ctx('c'))).toBe(0);
    const fresh = await createRoom(ctx('b'), roomInput());
    expect((await db.collection('ovr_sessions').doc(old.sessionId).get()).exists).toBe(false);
    expect((await db.collection('ovr_sessions').doc(old.sessionId).collection('players').get()).size).toBe(0);
    expect((await db.collection('ovr_pins').doc(old.pin).get()).exists).toBe(false);
    expect((await db.collection('ovr_sessions').doc(fresh.sessionId).get()).exists).toBe(true);
  });
});

describe('limpeza automática', () => {
  it('criar uma sala nova limpa as antigas', async () => {
    const old = await createRoom(ctx('a', () => Date.now() - ROOM_TTL_MS - 1000), roomInput());
    await createRoom(ctx('b'), roomInput());
    expect((await db.collection('ovr_sessions').doc(old.sessionId).get()).exists).toBe(false);
  });
});
