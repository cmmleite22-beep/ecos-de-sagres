// Teste de ponta a ponta de um jogo inteiro: TV e comandos web em browsers reais (Playwright) contra os emuladores
// do Firebase e as funções verdadeiras do servidor. O anfitrião e os jogadores extra são clientes Firebase a fazer
// o que a app Android faz. O relógio do servidor anda 2 vezes mais depressa (OVR_TEST_SPEED, só aceite no emulador).
import assert from 'node:assert/strict';
import { BASE, TV, client, done, finish, page, phone, secretDoc, shot, step } from './harness.mjs';

const AVATARS = ['raio', 'cometa', 'polvo', 'cacto', 'robo', 'gata', 'coroa', 'fantasma', 'dino', 'astro'];

async function joinWeb(locale, pin, name, avatar) {
  const p = await page(phone(locale), name);
  await p.goto(`${BASE}/entrar/?emu=1&pin=${pin}`);
  await p.fill('#name', name);
  await p.click(`[data-avatar="${avatar}"]`);
  await p.click('#join');
  await p.waitForSelector('#players li.me');
  return p;
}
async function openTv(host, sessionId, label) {
  const { invite } = await host.call('ovrCreateTvInvite', { sessionId });
  const tv = await page(TV, label);
  await tv.goto(`${BASE}/tv/?emu=1&sala=${sessionId}&convite=${invite}`);
  await tv.waitForSelector('#pin');
  return tv;
}
const fits = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth
  && [...document.querySelectorAll('#board .row, .options .opt, .chip')].every((e) => e.getBoundingClientRect().bottom <= innerHeight && e.getBoundingClientRect().right <= innerWidth));
/** Espera que a TV esteja na ronda n, no ecrã pedido. */
const tvAt = (tv, n, screen) => tv.waitForFunction(([n, screen]) => !!document.querySelector(`#${screen}`) && new RegExp(`\\b${n} de `).test(document.querySelector('#round')?.textContent || ''), [n, screen], { timeout: 20000 });
const wrongOf = (r) => (r.correct + 1) % 4;
const scoreOf = async (tv, name) => Number((await tv.locator('#board .row', { hasText: name }).locator('.score').textContent()).replace(/\D/g, '')) * ((await tv.locator('#board .row', { hasText: name }).locator('.score').textContent()).includes('-') ? -1 : 1);

try {
  // ================= jogo com 4 jogadores =================
  const host = await client('g-host');
  let room, tv, ana, bob, carmen, rounds;

  await step('4 jogadores: sala em português, três telemóveis pelo comando web (pt, en, es)', async () => {
    room = await host.call('ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz'], maxPlayers: 6, adultContent: false, name: 'Evelina', avatar: 'coroa' });
    tv = await openTv(host, room.sessionId, 'tv');
    ana = await joinWeb('pt-PT', room.pin, 'Ana', 'polvo');
    bob = await joinWeb('en-GB', room.pin, 'Bob', 'robo');
    carmen = await joinWeb('es-ES', room.pin, 'Carmen', 'gata');
    assert.equal(await ana.locator('#start').count(), 0); // só o anfitrião começa
  });

  await step('o anfitrião começa: contagem na TV e nos telemóveis, cada um na sua língua', async () => {
    await host.call('ovrStartGame', { sessionId: room.sessionId });
    await tv.waitForSelector('#screen-countdown');
    await ana.waitForSelector('#screen-countdown');
    assert.equal(await ana.textContent('h1'), 'Prepara-te!');
    assert.equal(await bob.textContent('h1'), 'Get ready!');
    assert.equal(await carmen.textContent('h1'), '¡Prepárate!');
    rounds = (await secretDoc(`ovr_sessions/${room.sessionId}/secret/game`)).rounds;
    assert.equal(rounds.length, 8);
  });

  await step('ronda 1: a pergunta aparece sozinha quando a contagem acaba; a TV não sabe a resposta certa', async () => {
    await tvAt(tv, 1, 'screen-answer');
    const r = rounds[0];
    assert.equal(await tv.textContent('#question'), r.q);
    assert.deepEqual(await tv.locator('#options .opt span').allTextContents(), r.options);
    assert.equal(await tv.locator('#options .opt.right').count(), 0);
    assert.equal(await tv.textContent('#progress'), '0 de 4 já responderam');
    await ana.waitForSelector('#screen-answer');
    assert.equal(await ana.textContent('#question'), r.q);
    assert.ok(await fits(tv));
    await shot(tv, 'tv-3-pergunta');
    await shot(ana, 'comando-4-pergunta');
  });

  await step('ronda 1: Ana acerta primeiro, Bob erra, Carmen não responde; respostas repetidas são recusadas', async () => {
    const r = rounds[0];
    await ana.click(`[data-i="${r.correct}"]`);
    await ana.waitForSelector('#sent');
    assert.equal(await ana.locator('.opt.picked').count(), 1);
    assert.equal(await ana.locator('.opt:disabled').count(), 4);
    await bob.click(`[data-i="${wrongOf(r)}"]`);
    await bob.waitForSelector('#sent');
    await host.call('ovrSubmitAnswer', { sessionId: room.sessionId, n: 1, answer: r.correct });
    assert.equal(await host.reason('ovrSubmitAnswer', { sessionId: room.sessionId, n: 1, answer: wrongOf(r) }), 'already-answered');
    assert.equal(await host.reason('ovrSubmitAnswer', { sessionId: room.sessionId, n: 2, answer: 0 }), 'bad-state');
    assert.equal(await host.reason('ovrAdvance', { sessionId: room.sessionId, n: 1, phase: 'answer' }), 'too-early');
    await tv.waitForFunction(() => document.querySelectorAll('#chips .chip.done').length === 3);
    assert.equal(await tv.textContent('#progress'), '3 de 4 já responderam');
    assert.equal(await tv.locator('#options .opt.right').count(), 0); // ainda sem resposta certa no ecrã
  });

  await step('ronda 1: o tempo acaba, o servidor pontua e revela (+100, +25 ao mais rápido, 0 para quem falha)', async () => {
    await tvAt(tv, 1, 'screen-reveal');
    const r = rounds[0];
    assert.equal(await tv.textContent('#options .opt.right span'), r.options[r.correct]);
    assert.equal(await tv.textContent('#note'), 'Mais rápido: Ana (+25)');
    // cada opção mostra quem a escolheu e quanto ganhou; a certa leva um visto, a errada escolhida uma cruz
    assert.equal(await tv.locator('#options .opt.right .pick').count(), 2);
    assert.equal(await tv.textContent('#options .opt.right .hex'), '✓');
    assert.equal(await tv.locator('#options .opt.wrong .pick').count(), 1);
    assert.deepEqual((await tv.locator('#options .opt.right .pick i').allTextContents()).sort(), ['+100', '+125']);
    assert.ok((await tv.textContent('#host')).length > 0); // o apresentador comenta a ronda
    assert.equal(await scoreOf(tv, 'Ana'), 125);
    assert.equal(await scoreOf(tv, 'Evelina'), 100);
    assert.equal(await scoreOf(tv, 'Bob'), 0);
    assert.match(await tv.locator('#board .row').first().textContent(), /Ana/);
    await ana.waitForSelector('#result.ok');
    assert.equal(await ana.textContent('#result strong'), 'Certo!');
    assert.equal(await ana.textContent('#delta'), '+125');
    assert.equal(await ana.textContent('#bonus'), 'Foste o mais rápido: +25');
    assert.match(await ana.textContent('#score'), /125 pontos · Lugar 1 de 4/);
    assert.equal(await bob.textContent('#result strong'), 'Wrong!');
    assert.equal(await bob.textContent('#delta'), '0');
    assert.equal(await carmen.textContent('#result strong'), 'No has respondido a tiempo.');
    assert.ok(await fits(tv));
    await shot(tv, 'tv-4-revelacao');
    await shot(ana, 'comando-5-certo');
  });

  await step('ronda 2: recarregar a página a meio não perde a resposta; quando todos respondem não se espera pelo relógio', async () => {
    await tvAt(tv, 2, 'screen-answer');
    const r = rounds[1];
    await ana.waitForSelector('#screen-answer');
    await ana.click(`[data-i="${wrongOf(r)}"]`);
    await ana.waitForSelector('#sent');
    await ana.goto(`${BASE}/entrar/?emu=1`);
    await ana.waitForSelector('#sent');
    assert.equal(await ana.locator(`.opt.picked[data-i="${wrongOf(r)}"]`).count(), 1);
    await bob.click(`[data-i="${r.correct}"]`);
    await carmen.click(`[data-i="${r.correct}"]`);
    const before = Date.now();
    await host.call('ovrSubmitAnswer', { sessionId: room.sessionId, n: 2, answer: r.correct });
    await tvAt(tv, 2, 'screen-reveal');
    assert.ok(Date.now() - before < 2500, 'revelou logo');
    assert.equal(await scoreOf(tv, 'Ana'), 125);
    assert.equal(await scoreOf(tv, 'Bob'), 125); // 100 + 25 do mais rápido
    assert.equal(await ana.textContent('#result strong'), 'Errado!');
  });

  await step('ronda 3, VAI ou RACHA: primeiro só o tema; as escolhas ficam secretas', async () => {
    await tvAt(tv, 3, 'screen-bet');
    assert.equal(await tv.locator('#question').count(), 0);
    assert.match(await tv.textContent('#bet-theme'), /A próxima pergunta é de /);
    await ana.waitForSelector('#bet-vai');
    await host.call('ovrSubmitBet', { sessionId: room.sessionId, n: 3, bet: 'racha' });
    await shot(tv, 'tv-5-vai-ou-racha');
    await shot(ana, 'comando-6-vai-ou-racha');
    await ana.click('#bet-vai');
    await ana.waitForSelector('#screen-bet-done');
    assert.equal(await ana.textContent('#chosen'), 'VAI');
    await bob.click('#bet-racha');
    await bob.waitForSelector('#screen-bet-done');
    assert.equal(await bob.textContent('#chosen'), 'PASS');
    await tv.waitForFunction(() => document.querySelectorAll('#chips .chip.done').length === 3);
    assert.doesNotMatch(await tv.textContent('#screen-bet footer'), /VAI|RACHA/); // a TV só mostra quem já escolheu
    assert.equal(await host.reason('ovrSubmitBet', { sessionId: room.sessionId, n: 3, bet: 'talvez' }), 'invalid-answer');
    await carmen.click('#bet-vai');
  });

  await step('ronda 3: só quem disse VAI responde; VAI certo +200 (+25), VAI errado −100, RACHA 0', async () => {
    await tvAt(tv, 3, 'screen-answer');
    const r = rounds[2];
    await bob.waitForSelector('#screen-out');
    assert.equal(await bob.locator('.opt').count(), 0);
    assert.equal(await host.reason('ovrSubmitAnswer', { sessionId: room.sessionId, n: 3, answer: r.correct }), 'not-your-turn');
    await ana.waitForSelector('#screen-answer');
    await ana.click(`[data-i="${r.correct}"]`);
    await carmen.waitForSelector('#screen-answer');
    await carmen.click(`[data-i="${wrongOf(r)}"]`);
    await tvAt(tv, 3, 'screen-reveal');
    assert.equal(await scoreOf(tv, 'Ana'), 350);
    assert.match(await tv.locator('#board .row', { hasText: 'Carmen' }).textContent(), /VAI.*−100/);
    assert.match(await tv.locator('#board .row', { hasText: 'Bob' }).textContent(), /RACHA/);
    assert.equal(await ana.textContent('#delta'), '+225');
    assert.equal(await carmen.textContent('#delta'), '−100');
    assert.equal(await carmen.textContent('#result strong'), '¡Incorrecto!');
    assert.match(await bob.textContent('#result strong'), /sat this one out/);
    assert.equal(await bob.textContent('#delta'), '0');
    await shot(tv, 'tv-6-revelacao-vai');
  });

  await step('ronda 4: o anfitrião pausa e retoma; em pausa ninguém responde e o relógio para', async () => {
    await tvAt(tv, 4, 'screen-answer');
    const r = rounds[3];
    await ana.waitForSelector('#screen-answer');
    await host.call('ovrPauseGame', { sessionId: room.sessionId });
    await tv.waitForSelector('#paused');
    await ana.waitForSelector('#paused');
    assert.equal(await ana.textContent('#paused strong'), 'Jogo em pausa');
    assert.equal(await ana.locator('.opt:disabled').count(), 4);
    assert.equal(await host.reason('ovrSubmitAnswer', { sessionId: room.sessionId, n: 4, answer: 0 }), 'bad-state');
    const secs = await tv.textContent('.top .secs');
    await tv.waitForTimeout(11000); // mais do que o tempo todo da pergunta: sem a pausa já tinha passado à revelação
    assert.equal(await tv.textContent('.top .secs'), secs);
    assert.equal(await tv.locator('#screen-answer').count(), 1);
    await shot(tv, 'tv-7-pausa');
    assert.equal(await ana.locator('#pause, #resume').count(), 0); // quem não é anfitrião não tem os botões
    await host.call('ovrResumeGame', { sessionId: room.sessionId });
    await tv.waitForFunction(() => !document.querySelector('#paused'));
    // depois de retomar sobra pouco tempo (o que faltava na pausa): as respostas vão uma de cada vez, cada uma
    // confirmada antes da seguinte. Quatro transações ao mesmo tempo na mesma sala chegavam a demorar 10 s no
    // emulador e a última já chegava depois do prazo (bad-state).
    await host.call('ovrSubmitAnswer', { sessionId: room.sessionId, n: 4, answer: r.correct });
    for (const phone of [ana, bob, carmen]) {
      await phone.click(`[data-i="${r.correct}"]`);
      await phone.waitForSelector('#sent, #screen-reveal'); // a última resposta passa logo à revelação
    }
    await tvAt(tv, 4, 'screen-reveal');
  });

  await step('ronda 5: o anfitrião sai a meio; o jogo continua e a Ana passa a anfitriã', async () => {
    await tvAt(tv, 5, 'screen-answer');
    await host.call('ovrLeaveRoom', { sessionId: room.sessionId });
    await ana.waitForSelector('#pause');
    assert.equal(await bob.locator('#pause').count(), 0);
    const r = rounds[4];
    await ana.click(`[data-i="${r.correct}"]`);
    await bob.click(`[data-i="${wrongOf(r)}"]`);
    await carmen.click(`[data-i="${wrongOf(r)}"]`);
    await tvAt(tv, 5, 'screen-reveal'); // os três que ficaram responderam: não se espera por quem saiu
    assert.equal(await tv.locator('#board .row').count(), 4); // quem saiu continua na classificação, marcado como desligado
    assert.match(await tv.locator('#board .row.off').textContent(), /Evelina/);
  });

  await step('rondas 6 a 8 até ao fim: classificação final igual na TV e nos telemóveis', async () => {
    for (let n = 6; n <= 8; n++) {
      const r = rounds[n - 1];
      if (r.kind === 'vai') {
        await tvAt(tv, n, 'screen-bet');
        for (const p of [ana, bob, carmen]) { await p.waitForSelector('#bet-racha'); await p.click('#bet-racha'); }
        await tvAt(tv, n, 'screen-answer'); // ninguém arriscou: a pergunta passa depressa
        await tvAt(tv, n, 'screen-reveal');
        assert.equal(await tv.textContent('#note'), 'Ninguém arriscou desta vez!');
      } else {
        await tvAt(tv, n, 'screen-answer');
        for (const p of [ana, bob, carmen]) { await p.waitForSelector(`#screen-answer [data-i="${r.correct}"]:not(:disabled)`); await p.click(`[data-i="${r.correct}"]`); }
        await tvAt(tv, n, 'screen-reveal');
      }
    }
    await tv.waitForSelector('#screen-final', { timeout: 20000 });
    assert.equal(await tv.textContent('#winner'), 'Vitória de Ana!');
    const tvRows = await tv.locator('#board .row').evaluateAll((rows) => rows.map((r) => `${r.querySelector('.name').textContent}=${r.querySelector('.score').textContent.replace(/\D/g, '')}`));
    await bob.waitForSelector('#screen-final');
    const phoneRows = await bob.locator('#final li').evaluateAll((rows) => rows.map((r) => `${r.querySelector('.name').textContent}=${r.querySelector('.pts').textContent.replace(/\D/g, '')}`));
    assert.deepEqual(phoneRows, tvRows);
    assert.equal(await bob.textContent('h1'), 'Game over!');
    assert.ok(await fits(tv));
    await shot(tv, 'tv-8-fim');
    await shot(bob, 'comando-7-fim');
  });

  await step('jogar outra vez: a nova anfitriã leva todos à sala de espera, com os pontos a zero', async () => {
    assert.equal(await bob.locator('#play-again').count(), 0);
    await ana.click('#play-again');
    await tv.waitForSelector('#pin');
    await bob.waitForSelector('#room-title');
    await ana.waitForSelector('#start:not(:disabled)'); // quiz: 3 chegam para começar
    assert.equal(await ana.locator('#missing').count(), 0);
    const extra = await client('g-extra');
    await extra.call('ovrJoinRoom', { pin: room.pin, name: 'Duarte', avatar: 'dino' });
    await ana.waitForFunction(() => document.querySelectorAll('#players li').length === 4);
    await ana.click('#start');
    await tv.waitForSelector('#screen-countdown');
    await tvAt(tv, 1, 'screen-answer');
    assert.equal(await tv.textContent('#progress'), '0 de 4 já responderam');
    await ana.click('#leave'); await ana.click('#leave-yes'); await ana.waitForSelector('#join');
    for (const p of [tv, ana, bob, carmen]) await p.context().close();
  });

  // ================= jogo com 10 jogadores =================
  await step('10 jogadores: jogo inteiro em espanhol, com tudo a caber no ecrã da TV', async () => {
    const h = await client('x-host');
    const big = await h.call('ovrCreateRoom', { lang: 'es', modes: ['quiz'], maxPlayers: 10, adultContent: false, name: 'Maximiliano Sá', avatar: AVATARS[0] });
    const tvX = await openTv(h, big.sessionId, 'tvX');
    const others = [];
    for (let i = 1; i <= 8; i++) {
      const c = await client(`x${i}`);
      await c.call('ovrJoinRoom', { pin: big.pin, name: ['Rui', 'Marta', 'Zé Manel', 'Inês', 'Tiago', 'Sofia', 'Luís', 'Bernardete M.'][i - 1], avatar: AVATARS[i] });
      others.push(c);
    }
    const web = await joinWeb('es-ES', big.pin, 'Carmen', AVATARS[9]);
    const all = [h, ...others];
    await h.call('ovrStartGame', { sessionId: big.sessionId });
    await tvX.waitForSelector('#screen-countdown');
    const rs = (await secretDoc(`ovr_sessions/${big.sessionId}/secret/game`)).rounds;
    let expected = 0; // pontos do telemóvel web, que acerta sempre e nunca é o mais rápido
    for (let n = 1; n <= 8; n++) {
      const r = rs[n - 1];
      const re = new RegExp(`\\b${n} de `);
      const at = (screen) => tvX.waitForFunction(([s, src]) => !!document.querySelector(`#${s}`) && new RegExp(src).test(document.querySelector('#round')?.textContent || ''), [screen, re.source], { timeout: 20000 });
      if (r.kind === 'vai') {
        await at('screen-bet');
        // metade arrisca, metade joga pelo seguro
        for (const [i, c] of all.entries()) await c.call('ovrSubmitBet', { sessionId: big.sessionId, n, bet: i % 2 ? 'racha' : 'vai' });
        await web.waitForSelector('#bet-vai'); await web.click('#bet-vai');
        await at('screen-answer');
        for (const [i, c] of all.entries()) if (i % 2 === 0) await c.call('ovrSubmitAnswer', { sessionId: big.sessionId, n, answer: i % 4 ? r.correct : wrongOf(r) });
        expected += 200;
      } else {
        await at('screen-answer');
        if (n === 1) { assert.ok(await fits(tvX)); await shot(tvX, 'tv-9-pergunta-10'); }
        for (const [i, c] of all.entries()) await c.call('ovrSubmitAnswer', { sessionId: big.sessionId, n, answer: i % 3 ? r.correct : wrongOf(r) });
        expected += 100;
      }
      await web.waitForSelector(`#screen-answer [data-i="${r.correct}"]:not(:disabled)`);
      await web.click(`[data-i="${r.correct}"]`);
      await at('screen-reveal');
      assert.equal(await tvX.locator('#board .row').count(), 10);
      assert.ok(await fits(tvX), `ronda ${n}: revelação cabe no ecrã`);
      if (n === 3) await shot(tvX, 'tv-10-revelacao-10');
    }
    await tvX.waitForSelector('#screen-final', { timeout: 20000 });
    assert.ok(await fits(tvX));
    assert.equal(await scoreOf(tvX, 'Carmen'), expected);
    await web.waitForSelector('#screen-final');
    assert.match(await web.textContent('#score'), new RegExp(`${expected} puntos`));
    await shot(tvX, 'tv-11-fim-10');
    await h.call('ovrPlayAgain', { sessionId: big.sessionId });
    await tvX.waitForSelector('#pin');
    assert.equal(await tvX.textContent('#count'), '10 de 10 jugadores');
  });

  done();
} finally {
  await finish();
}
