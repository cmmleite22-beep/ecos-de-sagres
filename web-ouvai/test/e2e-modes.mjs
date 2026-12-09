// Teste de ponta a ponta dos modos da fase 4 («Faz-te à Vida!», «Papo ou Verdade?» e «Quem É Que…?») misturados com o quiz:
// TV e comandos web em browsers reais (Playwright) contra os emuladores do Firebase e as funções verdadeiras do servidor.
// O anfitrião e os jogadores extra são clientes Firebase a fazer o que a app Android faz.
import assert from 'node:assert/strict';
import { BASE, TV, client, done, finish, page, phone, playersOf, secretDoc, shot, step } from './harness.mjs';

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
  && [...document.querySelectorAll('#board .row, .chip, .bars li, .stage > *')].every((e) => e.getBoundingClientRect().bottom <= innerHeight && e.getBoundingClientRect().right <= innerWidth));
const tvAt = (tv, n, screen) => tv.waitForFunction(([n, screen]) => !!document.querySelector(`#${screen}`) && new RegExp(`\\b${n} de `).test(document.querySelector('#round')?.textContent || ''), [n, screen], { timeout: 30000 });
const deltaOf = (tv, name) => tv.locator('#board .row', { hasText: name }).locator('.delta').textContent();
const scoreOf = async (tv, name) => { const s = await tv.locator('#board .row', { hasText: name }).locator('.score').textContent(); return Number(s.replace(/[^\d]/g, '')) * (/[-−]/.test(s) ? -1 : 1); };

try {
  const host = await client('m-host');
  let room, tv, rounds, people;
  const pages = {}; // nome → página do comando web
  const sid = () => room.sessionId;
  const live = () => secretDoc(`ovr_sessions/${sid()}`);
  const named = (name) => people.find((p) => p.name === name);
  const nameOf = (uid) => people.find((p) => p.uid === uid).name;
  /** Quem atua nesta ronda: { name, page } (page é undefined quando é o anfitrião, que joga pela «app»). */
  const actorOf = async () => { const name = nameOf((await live()).round.actor); return { name, page: pages[name] }; };
  /** O jogador `name` acaba a sua atuação, vota ou escolhe, no telemóvel (comando web) ou pela app (anfitrião). */
  const finishTurn = (name, n) => (pages[name] ? pages[name].click('#done') : host.call('ovrFinishTurn', { sessionId: sid(), n }));
  const voteYesNo = (name, n, vote) => (pages[name] ? pages[name].click(`#vote-${vote}`) : host.call('ovrSubmitVote', { sessionId: sid(), n, vote }));
  const voteFor = (name, n, target) => (pages[name] ? pages[name].click(`[data-vote="${named(target).uid}"]`) : host.call('ovrSubmitVote', { sessionId: sid(), n, vote: named(target).uid }));
  const bet = (name, n, which) => (pages[name] ? pages[name].click(`#bet-${which}`) : host.call('ovrSubmitBet', { sessionId: sid(), n, bet: which }));
  const NAMES = ['Evelina', 'Ana', 'Bob', 'Carmen'];

  await step('sala com os quatro modos: 10 rondas alternadas', async () => {
    room = await host.call('ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz', 'challenges', 'bluff', 'who'], maxPlayers: 6, adultContent: false, name: 'Evelina', avatar: 'coroa' });
    tv = await openTv(host, sid(), 'tv');
    pages.Ana = await joinWeb('pt-PT', room.pin, 'Ana', 'polvo');
    pages.Bob = await joinWeb('en-GB', room.pin, 'Bob', 'robo');
    pages.Carmen = await joinWeb('es-ES', room.pin, 'Carmen', 'gata');
    people = await playersOf(sid());
    await host.call('ovrStartGame', { sessionId: sid() });
    await tv.waitForSelector('#screen-countdown');
    rounds = (await secretDoc(`ovr_sessions/${sid()}/secret/game`)).rounds;
    assert.deepEqual(rounds.map((r) => r.mode), ['quiz', 'challenges', 'bluff', 'who', 'quiz', 'challenges', 'bluff', 'who', 'quiz', 'challenges']);
    assert.deepEqual(rounds.map((r) => r.kind === 'vai'), [false, false, false, false, true, true, false, false, true, false]);
  });

  await step('ronda 1, quiz: todos respondem', async () => {
    await tvAt(tv, 1, 'screen-answer');
    for (const name of ['Ana', 'Bob', 'Carmen']) await pages[name].click(`[data-i="${rounds[0].correct}"]`);
    await host.call('ovrSubmitAnswer', { sessionId: sid(), n: 1, answer: rounds[0].correct });
    await tvAt(tv, 1, 'screen-reveal');
  });

  await step('ronda 2, desafio: a TV mostra quem atua e o desafio; só quem atua tem o botão «Feito!»', async () => {
    await tvAt(tv, 2, 'screen-show');
    // roleta do modo: roda pelos modos do jogo e para no desafio, sem tapar o ecrã
    assert.equal(await tv.getAttribute('#roulette', 'data-mode'), 'challenges');
    await tv.waitForTimeout(1500);
    const landed = await tv.evaluate(() => {
      const box = document.querySelector('#roulette').getBoundingClientRect();
      const spans = [...document.querySelectorAll('#roulette .reel span')];
      const seen = spans.filter((s) => { const r = s.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1; });
      return seen.map((s) => s.textContent);
    });
    assert.deepEqual(landed, ['Faz-te à Vida!']);
    const actor = await actorOf();
    assert.equal(await tv.textContent('#question'), rounds[1].q);
    assert.equal(await tv.textContent('#actor b'), actor.name);
    assert.ok((await tv.textContent('#cat')).length > 2); // tipo de desafio
    assert.ok(await fits(tv));
    await shot(tv, 'tv-m1-desafio');
    for (const name of ['Ana', 'Bob', 'Carmen']) {
      const p = pages[name];
      if (name === actor.name) {
        await p.waitForSelector('#screen-show');
        assert.equal(await p.textContent('#challenge'), rounds[1].q);
        await shot(p, 'comando-m1-desafio');
      } else {
        await p.waitForSelector('#screen-watch');
        assert.equal(await p.locator('#done').count(), 0); // só quem atua (ou o anfitrião) acaba a atuação
      }
    }
    await finishTurn(actor.name, 2);
    await tvAt(tv, 2, 'screen-vote');
  });

  await step('ronda 2: os outros votam em segredo; cumprido dá +100 a quem atuou', async () => {
    const actor = await actorOf();
    const voters = NAMES.filter((n) => n !== actor.name);
    if (actor.page) { await actor.page.waitForSelector('#screen-judged'); assert.equal(await actor.page.locator('#vote-yes').count(), 0); }
    const firstWeb = voters.find((n) => pages[n]);
    await pages[firstWeb].waitForSelector('#screen-vote');
    assert.ok((await pages[firstWeb].textContent('#question')).includes(actor.name));
    await shot(pages[firstWeb], 'comando-m2-votar-desafio');
    await voteYesNo(voters[0], 2, 'yes');
    await voteYesNo(voters[1], 2, 'no');
    await tv.waitForFunction(() => document.querySelectorAll('#chips .chip.done').length === 2);
    assert.equal(await tv.locator('#chips .chip').count(), 3); // quem atua não vota
    assert.ok(!/Sim: |Não: /.test(await tv.textContent('body'))); // sem contagem antes da revelação
    if (pages[voters[0]]) await pages[voters[0]].waitForSelector('#voted');
    await shot(tv, 'tv-m2-votar-desafio');
    await voteYesNo(voters[2], 2, 'yes');
    await tvAt(tv, 2, 'screen-reveal');
    assert.equal(await tv.textContent('#verdict'), 'Desafio cumprido!');
    assert.equal(await tv.textContent('#note'), 'Sim: 2 · Não: 1');
    assert.equal(await deltaOf(tv, actor.name), '+100');
    assert.equal(await deltaOf(tv, voters[0]), '0');
    assert.ok(await fits(tv));
    await shot(tv, 'tv-m3-desafio-cumprido');
    if (actor.page) { await actor.page.waitForSelector('#result.ok'); assert.equal(await actor.page.textContent('#delta'), '+100'); }
  });

  await step('ronda 3, bluff: a afirmação e a verdade só estão no telemóvel de quem apresenta', async () => {
    await tvAt(tv, 3, 'screen-tell');
    const actor = await actorOf();
    const r = rounds[2];
    assert.ok(!(await tv.textContent('body')).includes(r.q));
    assert.ok((await tv.textContent('#tell-title')).includes(actor.name));
    await shot(tv, 'tv-m4-bluff-apresentar');
    const pub = JSON.stringify(await live());
    assert.ok(!pub.includes(r.q) && !pub.includes('truth') && !pub.includes(r.why)); // a vista pública não tem nada
    for (const name of ['Ana', 'Bob', 'Carmen']) {
      const p = pages[name];
      if (name === actor.name) {
        await p.waitForSelector('#truth');
        assert.equal(await p.textContent('#statement'), r.q);
        assert.ok((await p.getAttribute('#truth', 'class')).includes(r.truth ? 'yes' : 'no'));
        await shot(p, 'comando-m3-bluff-apresentar');
      } else {
        await p.waitForSelector('#screen-listen');
        assert.ok(!(await p.textContent('body')).includes(r.q));
      }
    }
    await finishTurn(actor.name, 3);
    await tvAt(tv, 3, 'screen-vote');
    assert.equal(await tv.textContent('#question'), r.q); // agora sim, na TV para todos votarem
  });

  await step('ronda 3: quem acerta ganha +50 e quem engana pelo menos metade ganha +100', async () => {
    const actor = await actorOf();
    const r = rounds[2];
    const voters = NAMES.filter((n) => n !== actor.name);
    const right = r.truth ? 'yes' : 'no';
    const wrong = r.truth ? 'no' : 'yes';
    const firstWeb = voters.find((n) => pages[n]);
    await pages[firstWeb].waitForSelector('#screen-vote');
    assert.equal(await pages[firstWeb].textContent('#question'), r.q);
    await shot(pages[firstWeb], 'comando-m4-bluff-votar');
    await voteYesNo(voters[0], 3, right);
    await voteYesNo(voters[1], 3, wrong);
    await voteYesNo(voters[2], 3, wrong);
    await tvAt(tv, 3, 'screen-reveal');
    assert.equal(await tv.textContent('#verdict'), r.truth ? 'É VERDADE!' : 'É PAPO!');
    assert.equal(await tv.textContent('#why'), r.why);
    assert.equal(await tv.textContent('#note'), `${actor.name} enganou 2 de 3.`);
    assert.equal(await deltaOf(tv, actor.name), '+100');
    assert.equal(await deltaOf(tv, voters[0]), '+50');
    assert.equal(await deltaOf(tv, voters[1]), '0');
    assert.ok(await fits(tv));
    await shot(tv, 'tv-m5-bluff-revelacao');
    if (pages[voters[0]]) await pages[voters[0]].waitForSelector('#result.ok');
    if (pages[voters[1]]) await pages[voters[1]].waitForSelector('#result.bad');
  });

  await step('ronda 4, «Quem É Que…?»: cada um vota noutro jogador, nunca em si próprio', async () => {
    await tvAt(tv, 4, 'screen-vote');
    assert.equal(await tv.textContent('#question'), rounds[3].q);
    for (const name of ['Ana', 'Bob', 'Carmen']) {
      await pages[name].waitForSelector('#picks');
      assert.equal(await pages[name].locator('#picks .pick').count(), 3);
      assert.equal(await pages[name].locator(`#picks [data-vote="${named(name).uid}"]`).count(), 0);
    }
    assert.equal(await pages.Bob.textContent('.hint'), 'Vote in secret:');
    assert.equal(await pages.Carmen.textContent('.hint'), 'Vota en secreto:');
    await shot(pages.Ana, 'comando-m5-quem-votar');
    await voteFor('Evelina', 4, 'Ana');
    await voteFor('Ana', 4, 'Bob');
    await voteFor('Bob', 4, 'Ana');
    await pages.Bob.waitForSelector('#voted');
    await tv.waitForFunction(() => document.querySelectorAll('#chips .chip.done').length === 3);
    assert.equal(await tv.locator('#bars').count(), 0); // sem contagem antes da revelação
    assert.equal(JSON.stringify((await live()).round).includes('counts'), false);
    await shot(tv, 'tv-m6-quem-votar');
    await voteFor('Carmen', 4, 'Ana');
    await tvAt(tv, 4, 'screen-reveal');
    assert.equal(await tv.textContent('#verdict'), 'Mais votado: Ana');
    assert.equal(await tv.locator('#bars li').count(), 2);
    assert.equal(await tv.textContent('#bars li.top b'), '3');
    assert.equal(await deltaOf(tv, 'Bob'), '+50');
    assert.equal(await deltaOf(tv, 'Ana'), '0');
    assert.ok(await fits(tv));
    await shot(tv, 'tv-m7-quem-revelacao');
    await pages.Bob.waitForSelector('#result.ok');
    assert.equal(await pages.Bob.textContent('#result strong'), 'You voted for the most voted!');
  });

  await step('ronda 5, quiz VAI ou RACHA: todos pelo seguro', async () => {
    await tvAt(tv, 5, 'screen-bet');
    for (const name of NAMES) await bet(name, 5, 'racha');
    await tvAt(tv, 5, 'screen-reveal');
  });

  await step('ronda 6, desafio VAI ou RACHA: quem atua só vê o tipo, arrisca, e perde 100 se não convencer', async () => {
    await tvAt(tv, 6, 'screen-bet');
    const actor = await actorOf();
    const r = rounds[5];
    assert.ok((await tv.textContent('.bettitle')).includes(actor.name));
    assert.ok(!(await tv.textContent('body')).includes(r.q)); // o desafio ainda é segredo
    assert.ok(await fits(tv));
    await shot(tv, 'tv-m8-desafio-vai-ou-racha');
    for (const name of ['Ana', 'Bob', 'Carmen']) {
      if (name === actor.name) { await pages[name].waitForSelector('#bet-vai'); await shot(pages[name], 'comando-m6-desafio-vai-ou-racha'); }
      else { await pages[name].waitForSelector('#screen-wait-bet'); assert.equal(await pages[name].locator('#bet-vai').count(), 0); }
    }
    await bet(actor.name, 6, 'vai');
    await tvAt(tv, 6, 'screen-show');
    assert.equal(await tv.textContent('#question'), r.q);
    await finishTurn(actor.name, 6);
    await tvAt(tv, 6, 'screen-vote');
    for (const name of NAMES.filter((n) => n !== actor.name)) await voteYesNo(name, 6, 'no');
    await tvAt(tv, 6, 'screen-reveal');
    assert.equal(await tv.textContent('#verdict'), 'Desta vez não convenceu…');
    assert.equal(await deltaOf(tv, actor.name), '−100');
    if (actor.page) { await actor.page.waitForSelector('#result.bad'); assert.equal(await actor.page.textContent('#delta'), '−100'); }
  });

  await step('rondas 7 a 10: o jogo segue até ao fim, com o anfitrião a poder acabar uma apresentação', async () => {
    await tvAt(tv, 7, 'screen-tell');
    let actor = await actorOf();
    await host.call('ovrFinishTurn', { sessionId: sid(), n: 7 }); // o anfitrião pode abrir a votação por outro jogador
    await tvAt(tv, 7, 'screen-vote');
    for (const name of NAMES.filter((n) => n !== actor.name)) await voteYesNo(name, 7, rounds[6].truth ? 'yes' : 'no');
    await tvAt(tv, 7, 'screen-reveal');
    assert.equal(await deltaOf(tv, actor.name), '0'); // ninguém foi enganado

    await tvAt(tv, 8, 'screen-vote');
    await voteFor('Evelina', 8, 'Bob'); await voteFor('Ana', 8, 'Carmen'); await voteFor('Bob', 8, 'Carmen'); await voteFor('Carmen', 8, 'Bob');
    await tvAt(tv, 8, 'screen-reveal');
    assert.equal(await tv.textContent('#verdict'), 'Empate nos mais votados!');

    await tvAt(tv, 9, 'screen-bet');
    for (const name of NAMES) await bet(name, 9, 'racha');
    await tvAt(tv, 9, 'screen-reveal');

    await tvAt(tv, 10, 'screen-show');
    actor = await actorOf();
    await finishTurn(actor.name, 10);
    await tvAt(tv, 10, 'screen-vote');
    for (const name of NAMES.filter((n) => n !== actor.name)) await voteYesNo(name, 10, 'yes');
    await tvAt(tv, 10, 'screen-reveal');
    await tv.waitForSelector('#screen-final', { timeout: 30000 });
    const final = await playersOf(sid());
    for (const p of final) assert.equal(await scoreOf(tv, p.name), p.score, `pontos de ${p.name} na TV`);
    assert.ok(final.reduce((a, p) => a + p.score, 0) > 0);
    await pages.Ana.waitForSelector('#screen-final');
    // quem cumpriu um desafio tem o prémio de estrela dos desafios
    assert.equal(await tv.locator('#awards .award[data-kind="performer"]').count(), 1);
    assert.match(await tv.textContent('#awards .award[data-kind="performer"] .who'), new RegExp(actor.name));
    assert.ok(await fits(tv), 'com prémios, o fim do jogo cabe no ecrã da TV');
    await tv.waitForTimeout(3800);
    await shot(tv, 'tv-m9-premios');
  });

  // ================= 10 jogadores =================
  await step('10 jogadores no «Quem É Que…?»: 9 escolhas no telemóvel e tudo cabe na TV', async () => {
    const h2 = await client('m-h2');
    const r2 = await h2.call('ovrCreateRoom', { lang: 'es', modes: ['who'], maxPlayers: 10, adultContent: false, name: 'Maximiliano Sá', avatar: 'astro' });
    const tv2 = await openTv(h2, r2.sessionId, 'tv2');
    const web = await joinWeb('pt-PT', r2.pin, 'Bernardete', 'dino');
    const bots = [h2];
    const avatars = ['raio', 'cometa', 'polvo', 'cacto', 'robo', 'gata', 'coroa', 'fantasma'];
    for (let i = 0; i < 8; i++) { const c = await client(`m-b${i}`); await c.call('ovrJoinRoom', { pin: r2.pin, name: `Jogadora ${i + 1}`, avatar: avatars[i] }); bots.push(c); }
    const everyone = await playersOf(r2.sessionId);
    assert.equal(everyone.length, 10);
    await h2.call('ovrStartGame', { sessionId: r2.sessionId });
    await tv2.waitForSelector('#screen-vote', { timeout: 30000 });
    // Os nove votos dos outros seguem já (um de cada vez, como no teste do servidor) enquanto se verificam os ecrãs:
    // feitos só no fim, numa máquina lenta, podiam chegar depois do prazo da votação.
    const target = everyone.find((p) => p.name === 'Bernardete').uid;
    const others = (async () => { for (const c of bots) await c.call('ovrSubmitVote', { sessionId: r2.sessionId, n: 1, vote: target }); })();
    others.catch(() => {});
    assert.equal(await tv2.locator('#chips .chip').count(), 10);
    assert.ok(await fits(tv2));
    await web.waitForSelector('#picks');
    assert.equal(await web.locator('#picks .pick').count(), 9);
    await shot(web, 'comando-m7-quem-10');
    const other = everyone.find((p) => p.name === 'Jogadora 1').uid;
    await web.click(`[data-vote="${other}"]`);
    await others;
    await tv2.waitForSelector('#screen-reveal');
    assert.equal(await tv2.textContent('#verdict'), 'Más votado: Bernardete');
    assert.equal(await tv2.textContent('#bars li.top b'), '9');
    assert.equal(await tv2.locator('#board .row').count(), 10);
    assert.ok(await fits(tv2));
    await shot(tv2, 'tv-m9-quem-10');
  });

  done();
} finally {
  await finish();
}
