// Teste de ponta a ponta da TV e do comando web (sala de espera), com browsers reais (Playwright) contra os
// emuladores do Firebase (Auth, Firestore e as funções verdadeiras do servidor). O anfitrião é um cliente Firebase a
// fazer o que a app Android faz: cria a sala e pede o convite da TV. Só o transporte Cast fica de fora:
// o convite chega à TV pelo endereço, porque um Chromecast não corre aqui.
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { BASE, TV, client, done, finish, page, phone, shot, step } from './harness.mjs';

try {
  const host = await client('host');
  let room, tv, ana;

  await step('TV sem sala: ecrã de espera com instruções, sem inventar nada', async () => {
    tv = await page(TV, 'tv');
    await tv.goto(`${BASE}/tv/?emu=1`);
    await tv.waitForSelector('.big');
    assert.match(await tv.textContent('.big'), /Open the app/);
    await shot(tv, 'tv-0-espera');
  });

  await step('anfitrião cria a sala (espanhol) e a TV liga-se com o convite de uso único', async () => {
    room = await host.call('ovrCreateRoom', { lang: 'es', modes: ['quiz', 'who'], maxPlayers: 10, adultContent: false, name: 'Evelina', avatar: 'coroa' });
    const { invite } = await host.call('ovrCreateTvInvite', { sessionId: room.sessionId });
    await tv.goto(`${BASE}/tv/?emu=1&sala=${room.sessionId}&convite=${invite}`);
    await tv.waitForSelector('#pin');
    assert.equal((await tv.textContent('#pin')).replace(/\s/g, ''), room.pin);
    assert.equal(await tv.textContent('#count'), '1 de 10 jugadores'); // a TV fala a língua da sessão
    assert.equal(await tv.textContent('#status'), 'Falta 1 jugador para empezar'); // com quiz bastam 2
    assert.equal(await tv.locator('#players .player:not(.empty)').count(), 1);
    assert.equal(await tv.locator('#players .player.empty').count(), 9);

    // o mesmo convite não serve a uma segunda TV
    const intruder = await page(TV, 'tv2');
    await intruder.goto(`${BASE}/tv/?emu=1&sala=${room.sessionId}&convite=${invite}`);
    await intruder.waitForFunction(() => /Could not connect/.test(document.body.textContent));
    assert.equal(await intruder.locator('#pin').count(), 0);
    await intruder.context().close();
  });

  await step('o código QR da TV leva ao comando web com o PIN da sala', async () => {
    const png = PNG.sync.read(await tv.locator('#qr').screenshot());
    const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    assert.ok(qr, 'QR legível');
    assert.equal(qr.data, `https://risca-e-arrisca.web.app/ouvai/entrar/?pin=${room.pin}`);
  });

  await step('iPhone em português entra pelo endereço do QR: PIN já preenchido', async () => {
    ana = await page(phone('pt-PT'), 'ana');
    await ana.goto(`${BASE}/entrar/?emu=1&pin=${room.pin}`);
    await ana.waitForSelector('#join');
    assert.equal((await ana.inputValue('#pin')).replace(/\s/g, ''), room.pin);
    assert.equal(await ana.textContent('h1'), 'Entrar no jogo');
    await shot(ana, 'comando-1-entrar');

    await ana.click('#join'); // sem nome
    assert.equal(await ana.textContent('#error'), 'Escreve um nome com 1 a 16 letras.');
    await ana.fill('#name', 'evelina'); // nome repetido (sem distinguir maiúsculas)
    await ana.click('#join');
    await ana.waitForSelector('#error');
    assert.match(await ana.textContent('#error'), /Já há alguém com esse nome/);

    await ana.fill('#name', 'Ana');
    await ana.click('[data-avatar="polvo"]');
    await ana.click('#join');
    await ana.waitForSelector('#players li');
    assert.equal(await ana.textContent('#room-title'), 'Estás dentro!');
    assert.equal(await ana.locator('#players li').count(), 2);
    assert.match(await ana.textContent('#players li.me'), /Ana/);
    assert.equal(await ana.locator('#missing').count(), 0); // com quiz bastam 2
    assert.equal(await ana.textContent('#few-modes'), 'Com menos de 4 jogadores, Papo ou Verdade e Quem É Que… ficam de fora.');
  });

  await step('a TV mostra a nova jogadora em tempo real', async () => {
    await tv.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 2);
    assert.equal(await tv.textContent('#count'), '2 de 10 jugadores');
    assert.match(await tv.textContent('#players'), /Ana/);
    assert.match(await tv.locator('#players .player:nth-child(2) img').getAttribute('src'), /avatar-polvo/);
    assert.equal(await tv.textContent('#status'), 'Con menos de 4 jugadores solo hay preguntas y retos.');
  });

  await step('PIN errado e língua do telemóvel diferente da sessão (inglês)', async () => {
    const bob = await page(phone('en-GB'), 'bob');
    await bob.goto(`${BASE}/entrar/?emu=1`);
    await bob.waitForSelector('#join');
    assert.equal(await bob.textContent('h1'), 'Join the game');
    await bob.fill('#pin', '999999');
    await bob.fill('#name', '<b>Bob</b>');
    await bob.click('#join');
    await bob.waitForSelector('#error');
    assert.match(await bob.textContent('#error'), /no room with that PIN/);
    await bob.fill('#pin', room.pin);
    await bob.click('#join');
    await bob.waitForSelector('#players li');
    assert.equal(await bob.textContent('#room-title'), 'You’re in!');
    // um nome com HTML aparece como texto, na TV e no comando
    await tv.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 3);
    assert.match(await tv.textContent('#players'), /<b>Bob<\/b>/);
    assert.equal(await tv.locator('#players b').count(), 0);
    await shot(bob, 'comando-2-sala-en');
    await bob.context().close();
  });

  await step('fechar e reabrir a página devolve a jogadora à sala, sem duplicar', async () => {
    await ana.goto(`${BASE}/entrar/?emu=1`);
    await ana.waitForSelector('#players li.me');
    assert.equal(await ana.locator('#players li').count(), 3);
    assert.equal(await tv.locator('#players .player:not(.empty)').count(), 3);
  });

  await step('a TV recarrega a meio e retoma a sala sozinha', async () => {
    await tv.goto(`${BASE}/tv/?emu=1`);
    await tv.waitForSelector('#pin');
    assert.equal(await tv.locator('#players .player:not(.empty)').count(), 3);
  });

  await step('sala cheia: 10 jogadores na TV e o 11.º é recusado', async () => {
    const names = ['Rui', 'Marta', 'Zé Manel', 'Inês', 'Tiago', 'Sofia', 'Luís'];
    const avatars = ['raio', 'cometa', 'cacto', 'robo', 'gata', 'fantasma', 'dino'];
    for (let i = 0; i < names.length; i++) {
      const c = await client(`p${i}`);
      await c.call('ovrJoinRoom', { pin: room.pin, name: names[i], avatar: avatars[i] });
    }
    await tv.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 10);
    assert.equal(await tv.textContent('#count'), '10 de 10 jugadores');
    assert.equal(await tv.textContent('#status'), '¡Ya sois suficientes para jugar!');
    assert.equal(await tv.locator('#players .player.empty').count(), 0);
    // nada sai do ecrã
    const overflow = await tv.evaluate(() => document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false);
    await shot(tv, 'tv-2-sala-10');
    await shot(ana, 'comando-3-sala-10');

    const late = await page(phone('es-ES'), 'tarde');
    await late.goto(`${BASE}/entrar/?emu=1&pin=${room.pin}`);
    await late.fill('#name', 'Tarde');
    await late.click('#join');
    await late.waitForSelector('#error');
    assert.equal(await late.textContent('#error'), 'La sala está llena.');
    await late.context().close();
  });

  await step('sair da sala pede confirmação e a TV atualiza', async () => {
    await ana.click('#leave');
    await ana.click('#leave-no');
    assert.equal(await ana.locator('#leave').count(), 1);
    await ana.click('#leave');
    await ana.click('#leave-yes');
    await ana.waitForSelector('#join');
    await tv.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 9);
    assert.doesNotMatch(await tv.textContent('#players'), /Ana/);
  });

  await step('sala de 4 a 6: grelha maior na TV; quem não é da sala não a consegue ler', async () => {
    const h2 = await client('host2');
    const small = await h2.call('ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz'], maxPlayers: 6, adultContent: false, name: 'Carla', avatar: 'astro' });
    const tvB = await page(TV, 'tvB');
    // sem convite: tenta ler uma sala guardada a que nunca teve acesso
    await tvB.goto(`${BASE}/tv/?emu=1`);
    await tvB.evaluate((id) => localStorage.setItem('ovr.tv.session', id), small.sessionId);
    await tvB.goto(`${BASE}/tv/?emu=1`);
    await tvB.waitForFunction(() => /room was closed|Open the app/.test(document.body.textContent));
    assert.equal(await tvB.locator('#pin').count(), 0);

    const { invite } = await h2.call('ovrCreateTvInvite', { sessionId: small.sessionId });
    await tvB.goto(`${BASE}/tv/?emu=1&sala=${small.sessionId}&convite=${invite}`);
    await tvB.waitForSelector('#pin');
    for (const [i, n] of ['Duarte', 'Beatriz', 'Nuno'].entries()) {
      const c = await client(`s${i}`);
      await c.call('ovrJoinRoom', { pin: small.pin, name: n, avatar: ['pizza', 'disco', 'dino'][i] });
    }
    await tvB.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 4);
    assert.equal(await tvB.textContent('#status'), 'Já são suficientes para jogar!');
    assert.equal(await tvB.locator('#players .player').count(), 6);
    await shot(tvB, 'tv-1-sala-4-de-6');

    // o anfitrião começa: a TV e o estado seguem o servidor
    await h2.call('ovrStartGame', { sessionId: small.sessionId });
    await tvB.waitForSelector('#screen-countdown');
    assert.match(await tvB.textContent('.slogan'), /Preparem-se/);
    await tvB.context().close();
  });

  await step('quando todos saem, a sala fecha na TV', async () => {
    const h3 = await client('host3');
    const r = await h3.call('ovrCreateRoom', { lang: 'en', modes: ['quiz'], maxPlayers: 4, adultContent: false, name: 'Solo', avatar: 'raio' });
    const { invite } = await h3.call('ovrCreateTvInvite', { sessionId: r.sessionId });
    const tvC = await page(TV, 'tvC');
    await tvC.goto(`${BASE}/tv/?emu=1&sala=${r.sessionId}&convite=${invite}`);
    await tvC.waitForSelector('#pin');
    await h3.call('ovrLeaveRoom', { sessionId: r.sessionId });
    await tvC.waitForFunction(() => /room was closed/.test(document.body.textContent));
    await tvC.context().close();
  });

  await step('sem Internet: aviso no comando e na TV', async () => {
    await tv.context().setOffline(true);
    await tv.waitForSelector('#offline');
    await tv.context().setOffline(false);
    await tv.waitForFunction(() => !document.querySelector('#offline'));
  });

  done();
} finally {
  await finish();
}
