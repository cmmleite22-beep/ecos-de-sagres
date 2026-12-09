// Fase 6: presença em tempo real e anfitrião que retira jogadores, com browsers reais contra os emuladores do Firebase.
// Um telemóvel «desligado» é um cliente que deixa de dar sinal (lastSeen antigo): o servidor decide com a sua hora.
import assert from 'node:assert/strict';
import { BASE, TV, client, done, finish, page, phone, secretDoc, setLastSeen, step } from './harness.mjs';

async function joinWeb(locale, pin, name, avatar) {
  const p = await page(phone(locale), name);
  await p.goto(`${BASE}/entrar/?emu=1&pin=${pin}`);
  await p.fill('#name', name);
  await p.click(`[data-avatar="${avatar}"]`);
  await p.click('#join');
  await p.waitForSelector('#players li.me');
  return p;
}
/** Último sinal de um jogador (ms), lido com a credencial de dono do emulador. */
async function lastSeenOf(sessionId, uid) {
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-ouvai/databases/(default)/documents/ovr_sessions/${sessionId}/players/${uid}`, { headers: { Authorization: 'Bearer owner' } });
  const d = await res.json();
  return Date.parse(d.fields.lastSeen.timestampValue);
}
const player = (sid, uid) => secretDoc(`ovr_sessions/${sid}/players/${uid}`);
const until = async (fn, what, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) { if (await fn()) return; if (Date.now() > end) throw new Error(`à espera de: ${what}`); await new Promise((r) => setTimeout(r, 250)); }
};
const uidOf = async (sid, name) => {
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-ouvai/databases/(default)/documents/ovr_sessions/${sid}/players?pageSize=50`, { headers: { Authorization: 'Bearer owner' } });
  return (await res.json()).documents.find((d) => d.fields.name.stringValue === name).name.split('/').pop();
};

try {
  const host = await client('pr-host');
  const carmen = await client('pr-carmen');
  let room, tv, ana, bob, dani, uid;

  await step('cada comando web dá sinal de vida ao entrar e enquanto está na sala', async () => {
    room = await host.call('ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz'], maxPlayers: 8, adultContent: false, name: 'Rita', avatar: 'coroa' });
    const { invite } = await host.call('ovrCreateTvInvite', { sessionId: room.sessionId });
    tv = await page(TV, 'tv');
    await tv.goto(`${BASE}/tv/?emu=1&sala=${room.sessionId}&convite=${invite}`);
    await tv.waitForSelector('#pin');
    ana = await joinWeb('pt-PT', room.pin, 'Ana', 'polvo');
    bob = await joinWeb('en-GB', room.pin, 'Bob', 'robo');
    dani = await joinWeb('pt-PT', room.pin, 'Dani', 'dino');
    await carmen.call('ovrJoinRoom', { pin: room.pin, name: 'Carmen', avatar: 'gata' });
    uid = { Ana: await uidOf(room.sessionId, 'Ana'), Bob: await uidOf(room.sessionId, 'Bob'), Dani: await uidOf(room.sessionId, 'Dani') };
    // apaga o sinal da Ana e espera que o comando dela o volte a dar (ao voltar a página para a frente)
    await setLastSeen(room.sessionId, uid.Ana, Date.now() - 20_000);
    await ana.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await until(async () => Date.now() - (await lastSeenOf(room.sessionId, uid.Ana)) < 5_000, 'sinal da Ana');
  });

  await step('o anfitrião retira um jogador: ele vê que saiu e não consegue voltar a entrar', async () => {
    assert.equal(await host.call('ovrKickPlayer', { sessionId: room.sessionId, uid: uid.Dani }).then((r) => r.playerCount), 4);
    await dani.waitForSelector('#back');
    assert.match(await dani.textContent('main'), /retirou-te da sala/);
    await tv.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 4);
    await dani.click('#back');
    await dani.fill('#pin', room.pin);
    await dani.fill('#name', 'Dani');
    await dani.click('[data-avatar="dino"]');
    await dani.click('#join');
    await dani.waitForSelector('.error');
    assert.equal(await dani.textContent('.error'), 'O anfitrião retirou-te desta sala.');
  });

  await step('um telemóvel sem rede fica ausente e, quando a rede volta, fica outra vez presente sozinho', async () => {
    // o Bob deixa de dar sinal há muito tempo; a Carmen pede a limpeza
    await setLastSeen(room.sessionId, uid.Bob, Date.now() - 200_000);
    await carmen.call('ovrSweep', { sessionId: room.sessionId });
    // o comando do Bob vê-se ausente e pede para voltar: fica presente outra vez sem fazer nada
    await until(async () => { const p = await player(room.sessionId, uid.Bob); return p.connected === true && p.away === false; }, 'Bob presente');
    assert.match(await bob.textContent('#players li.me'), /Bob/);
  });

  await step('o anfitrião desliga o telemóvel na sala de espera: o papel passa sozinho a quem entrou a seguir', async () => {
    host.stopBeat();
    await setLastSeen(room.sessionId, host.uid, Date.now() - 200_000);
    // ninguém faz nada: os comandos reparam que o anfitrião deixou de dar sinal e pedem ao servidor
    await until(async () => (await secretDoc(`ovr_sessions/${room.sessionId}`)).hostUid === uid.Ana, 'Ana anfitriã', 40000);
    const old = await player(room.sessionId, host.uid);
    assert.equal(old.connected, false);
    assert.equal(old.away, true);
    // a TV mostra a anfitriã nova
    await tv.waitForFunction((name) => [...document.querySelectorAll('#players .player')].some((e) => e.textContent.includes(name) && e.querySelector('.tag:not(.grey)')), 'Ana', { timeout: 10000 });
    // o anfitrião antigo aparece na TV como desligado
    assert.equal(await tv.locator(`#players .player.off[data-uid="${host.uid}"]`).count(), 1);
  });

  done();
} finally {
  await finish();
}
