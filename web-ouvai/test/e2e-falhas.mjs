// Fase 6: cenários de falha a meio de um jogo, com browsers reais contra os emuladores do Firebase.
// Wi-Fi que cai no telemóvel, TV desligada e ligada outra vez, comando fechado e reaberto, anfitrião que desaparece em pausa.
import assert from 'node:assert/strict';
import { BASE, TV, client, done, finish, page, phone, secretDoc, setLastSeen, shot, step } from './harness.mjs';

async function joinWeb(locale, pin, name, avatar) {
  const p = await page(phone(locale), name);
  await p.goto(`${BASE}/entrar/?emu=1&pin=${pin}`);
  await p.fill('#name', name);
  await p.click(`[data-avatar="${avatar}"]`);
  await p.click('#join');
  await p.waitForSelector('#players li.me');
  return p;
}
const tvAt = (tv, n, screen) => tv.waitForFunction(([n, screen]) => !!document.querySelector(`#${screen}`) && new RegExp(`\\b${n} de `).test(document.querySelector('#round')?.textContent || ''), [n, screen], { timeout: 30000 });
const until = async (fn, what, ms = 30000) => {
  const end = Date.now() + ms;
  for (;;) { if (await fn()) return; if (Date.now() > end) throw new Error(`à espera de: ${what}`); await new Promise((r) => setTimeout(r, 250)); }
};
const uidOf = async (sid, name) => {
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-ouvai/databases/(default)/documents/ovr_sessions/${sid}/players?pageSize=50`, { headers: { Authorization: 'Bearer owner' } });
  return (await res.json()).documents.find((d) => d.fields.name.stringValue === name).name.split('/').pop();
};

try {
  const host = await client('fa-host');
  const carmen = await client('fa-carmen');
  let room, tv, ana, bob, rounds;

  await step('jogo de 4 a começar, com a TV ligada', async () => {
    room = await host.call('ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz'], maxPlayers: 6, adultContent: false, name: 'Rita', avatar: 'coroa' });
    const { invite } = await host.call('ovrCreateTvInvite', { sessionId: room.sessionId });
    tv = await page(TV, 'tv');
    await tv.goto(`${BASE}/tv/?emu=1&sala=${room.sessionId}&convite=${invite}`);
    await tv.waitForSelector('#pin');
    ana = await joinWeb('pt-PT', room.pin, 'Ana', 'polvo');
    bob = await joinWeb('pt-PT', room.pin, 'Bob', 'robo');
    await carmen.call('ovrJoinRoom', { pin: room.pin, name: 'Carmen', avatar: 'gata' });
    await host.call('ovrStartGame', { sessionId: room.sessionId });
    rounds = (await secretDoc(`ovr_sessions/${room.sessionId}/secret/game`)).rounds;
    await tvAt(tv, 1, 'screen-answer');
  });

  await step('o Wi-Fi do Bob cai a meio da pergunta: vê o aviso, e quando a rede volta responde sem perder nada', async () => {
    await bob.waitForSelector('#screen-answer');
    await bob.context().setOffline(true);
    await bob.waitForSelector('#offline');
    await shot(bob, 'comando-falha-sem-rede');
    await bob.context().setOffline(false);
    await bob.waitForFunction(() => !document.querySelector('#offline'));
    await bob.click(`[data-i="${rounds[0].correct}"]`);
    await bob.waitForSelector('#sent');
  });

  await step('a TV desliga-se e volta a ligar a meio do jogo: retoma a sala sozinha, sem novo convite', async () => {
    const ctx = tv.context();
    await tv.close();
    // a mesma TV (mesmo armazenamento e a mesma identidade anónima) volta a abrir o recetor, sem sala nem convite no endereço
    tv = await ctx.newPage();
    tv.on('pageerror', (e) => { throw e; });
    await tv.goto(`${BASE}/tv/?emu=1`);
    await tv.waitForSelector('#screen-answer, #screen-reveal', { timeout: 20000 });
    assert.match(await tv.textContent('#round'), /\b1 de /);
    await shot(tv, 'tv-falha-religada');
  });

  await step('o comando da Ana fecha e volta a abrir: continua no mesmo jogo, na mesma ronda', async () => {
    const ctx = ana.context();
    await ana.close();
    ana = await ctx.newPage();
    await ana.goto(`${BASE}/entrar/?emu=1`);
    await ana.waitForSelector('#screen-answer, #screen-reveal, #screen-sent, #sent', { timeout: 20000 });
  });

  await step('o anfitrião pausa e desaparece: outro telemóvel passa a anfitrião sozinho e pode retomar', async () => {
    await host.call('ovrPauseGame', { sessionId: room.sessionId });
    await ana.waitForSelector('#paused');
    host.stopBeat();
    await setLastSeen(room.sessionId, host.uid, Date.now() - 200_000);
    const anaUid = await uidOf(room.sessionId, 'Ana');
    await until(async () => (await secretDoc(`ovr_sessions/${room.sessionId}`)).hostUid === anaUid, 'Ana anfitriã', 40000);
    await ana.waitForSelector('#resume');
    await ana.click('#resume');
    await ana.waitForFunction(() => !document.querySelector('#paused'));
    assert.notEqual((await secretDoc(`ovr_sessions/${room.sessionId}`)).state, 'PAUSED');
  });

  done();
} finally {
  await finish();
}
