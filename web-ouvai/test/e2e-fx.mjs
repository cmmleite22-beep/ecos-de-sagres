// Fase 5: animações, sons, classificação entre rondas, pódio e vibração. Browsers reais (Playwright) contra os
// emuladores do Firebase e as funções verdadeiras do servidor, como os outros testes, mas com as animações ligadas
// (os outros pedem «menos movimento» para não dependerem do momento de cada animação).
import assert from 'node:assert/strict';
import { BASE, TV, TV_LIVE, client, done, finish, page, phoneLive, playersOf, secretDoc, shot, step } from './harness.mjs';

/** Regista as vibrações pedidas pela página (o Chromium de teste não vibra, mas a chamada é a mesma). */
const recordBuzz = () => {
  window.__buzz = [];
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__buzz.push(p); return true; } });
};

async function joinWeb(locale, pin, name, avatar) {
  const p = await page(phoneLive(locale), name);
  await p.addInitScript(recordBuzz);
  await p.goto(`${BASE}/entrar/?emu=1&pin=${pin}`);
  await p.fill('#name', name);
  await p.click(`[data-avatar="${avatar}"]`);
  await p.click('#join');
  await p.waitForSelector('#players li.me');
  return p;
}
async function openTv(host, sessionId, label, options = TV_LIVE) {
  const { invite } = await host.call('ovrCreateTvInvite', { sessionId });
  const tv = await page(options, label);
  await tv.goto(`${BASE}/tv/?emu=1&sala=${sessionId}&convite=${invite}`);
  return tv;
}
const tvAt = (tv, n, screen) => tv.waitForFunction(([n, screen]) => !!document.querySelector(`#${screen}`) && new RegExp(`\\b${n} de `).test(document.querySelector('#round')?.textContent || ''), [n, screen], { timeout: 20000 });
const sounds = (tv) => tv.evaluate(() => window.__ovrSound.log.slice());
const clearSounds = (tv) => tv.evaluate(() => { window.__ovrSound.log.length = 0; });
const buzzes = (p) => p.evaluate(() => window.__buzz.map((x) => JSON.stringify(x)));
const digits = (s) => Number(String(s).replace(/[^\d]/g, '')) * (/[−-]/.test(s) ? -1 : 1);
const wrongOf = (r) => (r.correct + 1) % 4;

try {
  const host = await client('f-host');
  let room, tv, calm, ana, bob, carmen, rounds, uid;

  await step('sons da TV: os onze sons e as seis faixas de música têm sinal a sério (medidos num contexto de áudio sem colunas)', async () => {
    room = await host.call('ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz'], maxPlayers: 6, adultContent: false, name: 'Evelina', avatar: 'coroa' });
    tv = await openTv(host, room.sessionId, 'tv');
    await tv.waitForSelector('#pin');
    // uma segunda TV, de quem pediu «menos movimento» ao sistema, acompanha o mesmo jogo (os convites só se pedem na sala de espera)
    calm = await openTv(host, room.sessionId, 'tv-calma', TV);
    await calm.waitForSelector('#pin');
    const cues = await tv.evaluate(() => window.__ovrSound.cues);
    assert.deepEqual(cues, ['join', 'start', 'tick', 'question', 'bet', 'answered', 'reveal', 'final', 'pause', 'applause', 'fail']);
    for (const cue of cues) {
      const { peak, len } = await tv.evaluate((c) => window.__ovrSound.peak(c), cue);
      assert.ok(peak > 0.05 && peak <= 1, `${cue}: pico ${peak}`);
      assert.ok(len > 0 && len < 4.5, `${cue}: duração ${len}`);
    }
    const tracks = await tv.evaluate(() => window.__ovrSound.tracks);
    assert.deepEqual(tracks, ['lobby', 'think', 'bet', 'roll', 'results', 'victory']);
    for (const track of tracks) {
      for (const late of [false, true]) {
        const { peak, rms } = await tv.evaluate(([t, l]) => window.__ovrSound.measure(t, l), [track, late]);
        // música de fundo: ouve-se bem, mas fica abaixo dos sons do jogo e nunca satura
        assert.ok(rms > 0.01 && peak < 0.9, `${track}${late ? ' (a acabar)' : ''}: pico ${peak}, rms ${rms}`);
      }
    }
    assert.equal(await tv.evaluate(() => window.__ovrSound.track()), 'lobby', 'a sala de espera tem música');
  });

  await step('sala de espera: cada telemóvel que entra toca um som na TV', async () => {
    ana = await joinWeb('pt-PT', room.pin, 'Ana', 'polvo');
    bob = await joinWeb('en-GB', room.pin, 'Bob', 'robo');
    carmen = await joinWeb('es-ES', room.pin, 'Carmen', 'gata');
    await tv.waitForFunction(() => document.querySelectorAll('#players .player:not(.empty)').length === 4);
    assert.equal((await sounds(tv)).filter((c) => c === 'join').length, 3);
    assert.equal(await tv.evaluate(() => window.__ovrSound.state()), 'running');
    uid = Object.fromEntries((await playersOf(room.sessionId)).map((p) => [p.name, p.uid]));
  });

  await step('o jogo começa: contagem animada com som e «tique» a cada segundo; a pergunta entra com som', async () => {
    await clearSounds(tv);
    await host.call('ovrStartGame', { sessionId: room.sessionId });
    await tv.waitForSelector('main.enter#screen-countdown');
    rounds = (await secretDoc(`ovr_sessions/${room.sessionId}/secret/game`)).rounds;
    await tvAt(tv, 1, 'screen-answer');
    assert.ok(await tv.locator('main#screen-answer.enter').count() === 1, 'a pergunta nova entra animada');
    const log = await sounds(tv);
    assert.equal(log[0], 'start');
    assert.ok(log.filter((c) => c === 'tick').length >= 1, `tiques: ${log}`);
    assert.equal(log[log.length - 1], 'question');
    assert.equal(await tv.evaluate(() => window.__ovrSound.track()), 'think', 'música de pensar durante a pergunta');
    // no comando também: o ecrã novo entra animado e o telemóvel vibra a pedir resposta
    await ana.waitForSelector('main.enter #screen-answer');
    assert.ok((await buzzes(ana)).includes('60'));
  });

  await step('ronda 1: cada resposta acende o jogador na TV com som, sem repetir a animação do ecrã', async () => {
    const r = rounds[0];
    // passa a janela de entrada (ENTER_MS) do ecrã: só depois dela um redesenho conta como «o mesmo ecrã»
    await tv.waitForTimeout(400);
    await clearSounds(tv);
    await bob.click(`[data-i="${r.correct}"]`);
    await bob.waitForSelector('#sent');
    await tv.waitForSelector(`.chip.done.fresh[data-uid="${uid.Bob}"]`);
    assert.equal(await tv.locator('main#screen-answer.enter').count(), 0, 'redesenhar o mesmo ecrã não volta a animá-lo');
    assert.ok((await sounds(tv)).includes('answered'));
    assert.equal(await bob.locator('main.enter').count(), 0);
    await ana.click(`[data-i="${r.correct}"]`);
    await ana.waitForSelector('#sent');
    await carmen.click(`[data-i="${wrongOf(r)}"]`);
    await host.call('ovrSubmitAnswer', { sessionId: room.sessionId, n: 1, answer: wrongOf(r) });
    await tvAt(tv, 1, 'screen-reveal');
    assert.ok((await sounds(tv)).includes('reveal'));
    // a Ana e o Bob acertaram: a plateia aplaude e a música passa à da revelação
    assert.ok((await sounds(tv)).includes('applause'));
    assert.ok(!(await sounds(tv)).includes('fail'));
    assert.equal(await tv.evaluate(() => window.__ovrSound.track()), 'results');
    // telemóveis: dois toques a quem ganhou pontos, um longo a quem perdeu ou falhou não vibra (0 pontos)
    await ana.waitForSelector('#screen-reveal');
    assert.ok((await buzzes(ana)).includes('[40,60,40]'));
    assert.ok(!(await buzzes(carmen)).includes('[40,60,40]'));
  });

  await step('ronda 2: a classificação mostra-se como estava, os pontos sobem e a Ana passa o Bob', async () => {
    const r = rounds[1];
    await tvAt(tv, 2, 'screen-answer');
    await ana.waitForSelector(`#screen-answer [data-i="${r.correct}"]:not(:disabled)`);
    await ana.click(`[data-i="${r.correct}"]`);
    await ana.waitForSelector('#sent');
    await bob.click(`[data-i="${wrongOf(r)}"]`);
    await carmen.click(`[data-i="${wrongOf(r)}"]`);
    await host.call('ovrSubmitAnswer', { sessionId: room.sessionId, n: 2, answer: wrongOf(r) });
    // o primeiro desenho da revelação: lido logo que aparece (a cada imagem do browser)
    const early = await (await tv.waitForFunction(() => {
      if (!document.querySelector('#screen-reveal') || !/\b2 de /.test(document.querySelector('#round')?.textContent || '')) return null;
      const rows = [...document.querySelectorAll('#board .row')];
      return rows.map((row) => ({ name: row.querySelector('.name').textContent, score: row.querySelector('.score').textContent, pre: row.classList.contains('pre'), y: row.getBoundingClientRect().top }));
    }, null, { polling: 'raf', timeout: 20000 })).jsonValue();
    const a0 = early.find((x) => x.name === 'Ana');
    const b0 = early.find((x) => x.name === 'Bob');
    assert.ok(a0.pre && b0.pre, 'antes de subir, a classificação está no estado antigo');
    assert.equal(digits(a0.score), 100);
    assert.equal(digits(b0.score), 125);
    assert.ok(b0.y < a0.y, 'o Bob ainda aparece acima da Ana');
    await tv.waitForTimeout(2300);
    const late = await tv.locator('#board .row').evaluateAll((rows) => rows.map((row) => ({
      name: row.querySelector('.name').textContent, score: row.querySelector('.score').textContent, pre: row.classList.contains('pre'),
      move: row.getAttribute('data-move'), arrow: row.querySelector('.move')?.textContent || '', y: row.getBoundingClientRect().top,
    })));
    const a1 = late.find((x) => x.name === 'Ana');
    const b1 = late.find((x) => x.name === 'Bob');
    assert.equal(late[0].name, 'Ana');
    assert.equal(digits(a1.score), 225);
    assert.equal(digits(b1.score), 125);
    assert.ok(!a1.pre && !b1.pre);
    assert.ok(a1.y < b1.y, 'no fim a Ana fica acima do Bob');
    assert.equal(a1.move, 'up'); assert.equal(a1.arrow, '▲');
    assert.equal(b1.move, 'down'); assert.equal(b1.arrow, '▼');
    await shot(tv, 'tv-f1-classificacao');
    // quem errou e ficou sem pontos não vibra; quem ganhou vibra outra vez
    assert.equal((await buzzes(ana)).filter((x) => x === '[40,60,40]').length, 2);
  });

  await step('rondas 3 a 8: o VAI ou RACHA entra com som próprio e a pausa avisa com som', async () => {
    for (let n = 3; n <= 8; n++) {
      const r = rounds[n - 1];
      if (r.kind === 'vai') {
        await tvAt(tv, n, 'screen-bet');
        assert.equal((await sounds(tv)).filter((c) => c === 'bet').length >= 1, true);
        // todos escolhem ao mesmo tempo: o prazo da aposta é curto com OVR_TEST_SPEED
        await Promise.all([
          host.call('ovrSubmitBet', { sessionId: room.sessionId, n, bet: 'racha' }),
          ...[ana, bob, carmen].map(async (p) => { await p.waitForSelector('#bet-racha'); await p.click('#bet-racha'); }),
        ]);
        await tvAt(tv, n, 'screen-reveal');
        continue;
      }
      await tvAt(tv, n, 'screen-answer');
      if (n === 4) {
        await clearSounds(tv);
        await host.call('ovrPauseGame', { sessionId: room.sessionId });
        await tv.waitForSelector('#paused');
        assert.deepEqual(await sounds(tv), ['pause']);
        await host.call('ovrResumeGame', { sessionId: room.sessionId });
        await tv.waitForFunction(() => !document.querySelector('#paused'));
      }
      // a Ana responde sempre primeiro: fica com o bónus e com o 1.º lugar
      for (const p of [ana, bob, carmen]) {
        await p.waitForSelector(`#screen-answer [data-i="${r.correct}"]:not(:disabled)`);
        await p.click(`[data-i="${r.correct}"]`);
        await p.waitForSelector('#sent');
      }
      await host.call('ovrSubmitAnswer', { sessionId: room.sessionId, n, answer: wrongOf(r) });
      await tvAt(tv, n, 'screen-reveal');
    }
  });

  await step('fim do jogo: pódio com o 3.º, o 2.º e o vencedor ao centro, papelinhos e som de festa', async () => {
    await tv.waitForSelector('main.enter#screen-final', { timeout: 20000 });
    assert.equal(await tv.textContent('#winner'), 'Vitória de Ana!');
    const steps = await tv.locator('#podium .step').evaluateAll((els) => els.map((e) => ({ cls: e.className, place: e.getAttribute('data-place'), name: e.querySelector('.name').textContent })));
    assert.deepEqual(steps.map((s) => s.cls), ['step s2', 'step s1', 'step s3']);
    assert.equal(steps[1].name, 'Ana');
    assert.equal(steps[1].place, '1');
    assert.equal(await tv.locator('.confetti i').count(), 40); // tiras, bolinhas, estrelas e corações
    assert.match(await tv.textContent('#host'), /Parabéns|Empate/); // o apresentador fala no fim
    const log = await sounds(tv);
    assert.equal(log[log.length - 1], 'final');
    assert.equal(await tv.evaluate(() => window.__ovrSound.track()), 'victory', 'fanfarra de vitória no fim');
    // o vencedor só aparece depois do 3.º e do 2.º lugar
    const delays = await tv.evaluate(() => ['.s3 .block', '.s2 .block', '.s1 .block'].map((q) => parseFloat(getComputedStyle(document.querySelector(`.podium ${q}`)).animationDelay)));
    assert.ok(delays[0] < delays[1] && delays[1] < delays[2], `atrasos ${delays}`);
    // prémios calculados pelo servidor: a Ana acertou todas as que jogou, por isso tem a maior sequência
    const streak = tv.locator('#awards .award[data-kind="streak"]');
    assert.equal(await streak.count(), 1);
    assert.match(await streak.locator('.who').textContent(), /Ana/);
    assert.match(await streak.locator('small').textContent(), /^\d+ certas seguidas$/);
    assert.equal(await tv.locator('#awards .award[data-kind="bluffer"]').count(), 0, 'sem bluff não há prémio de bluff');
    await tv.waitForTimeout(3600);
    await shot(tv, 'tv-f2-podio');
  });

  await step('telemóveis no fim: o próprio lugar em destaque e vibração de festa', async () => {
    await ana.waitForSelector('#place');
    assert.equal(await ana.getAttribute('#place', 'data-place'), '1');
    assert.equal(await ana.textContent('#place strong'), 'Ganhaste!');
    await bob.waitForSelector('#place');
    const bobPlace = await bob.getAttribute('#place', 'data-place');
    assert.notEqual(bobPlace, '1');
    assert.equal(await bob.textContent('#place strong'), `You finished in place ${bobPlace}`);
    await carmen.waitForSelector('#place');
    assert.match(await carmen.textContent('#place strong'), /^Has quedado en el puesto \d$/);
    assert.ok((await buzzes(ana)).includes('[80,60,80,60,200]'));
    // no comando, os meus prémios ficam em destaque e cada um vê os nomes na sua língua
    assert.equal(await ana.locator('#awards .award.mine[data-kind="streak"]').count(), 1);
    assert.equal(await bob.locator('#awards h2').textContent(), 'Awards');
    await shot(ana, 'comando-f1-ganhou');
    await shot(bob, 'comando-f2-lugar');
  });

  await step('com «menos movimento» pedido no sistema, o pódio aparece logo, sem animações', async () => {
    await calm.waitForSelector('#screen-final');
    assert.equal(await calm.locator('main.enter').count(), 0);
    assert.equal(await calm.evaluate(() => getComputedStyle(document.querySelector('.podium .s1 .block')).animationName), 'none');
    assert.equal(await calm.evaluate(() => getComputedStyle(document.querySelector('.confetti')).display), 'none');
  });

  done();
} finally {
  await finish();
}
