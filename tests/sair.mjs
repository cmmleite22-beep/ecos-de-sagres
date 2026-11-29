// Botão «Sair» do comando (Luz Falsa e Risca e Arrisca), no modo do site publicado (sala online por código QR):
// um convidado sai sozinho e volta ao mesmo lugar; o anfitrião termina o jogo (todos voltam à sala de espera)
// e desliga a TV (o jogo fecha para todos e não fica guardado para retomar).
//   npm start   &   npx peer --port 9000 --host 127.0.0.1   &   node tests/sair.mjs
import { createRequire } from 'node:module';
import { tratar, dbMemoria } from '../functions/logica.js';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const PEER = process.env.PEER || '127.0.0.1:9000';
const API = 'https://europe-west1-risca-e-arrisca.cloudfunctions.net/anfitriao';
const Q = `static&peer=${PEER}`;
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const db = dbMemoria();
const play = { async verificar() { return { estado: 'invalido' }; }, async reconhecer() {} };
async function rota(route) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(await tratar(JSON.parse(route.request().postData() || '{}'), { db, play })) });
}
const b = await chromium.launch();
const errs = [];

const JOGOS = {
  luz: {
    G: '__luz', phase: () => __luz.L.phase, players: () => __luz.L.list.filter((p) => !p.isBot).map((p) => [p.name, p.online]),
    save: 'luz.partida', start: async (lead) => { await lead.selectOption('#o-bots', '1'); await wait(500); await lead.click('#btn-start'); },
    inGame: (ph) => ph.waitForSelector('#s-role:not(.hidden), #s-play:not(.hidden)', { timeout: 15000 }),
  },
  risca: {
    G: '__risca', phase: () => __risca.phase, players: () => __risca.list.map((p) => [p.name, p.online]),
    save: 'risca.partida', start: async (lead) => { await lead.click('#btn-start'); },
    inGame: (ph) => ph.waitForSelector('#s-choose:not(.hidden), #s-wait:not(.hidden), #s-guess:not(.hidden), #s-draw:not(.hidden)', { timeout: 15000 }).catch(() => {}),
  },
};

for (const [jogo, J] of Object.entries(JOGOS)) {
  console.log(`--- ${jogo}`);
  const tvCtx = await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
  await tvCtx.route(API, rota);
  const tv = await tvCtx.newPage();
  tv.on('pageerror', (e) => errs.push(jogo + ' TV ' + e.message));
  await tv.goto(`${BASE}/${jogo}/tv/?${Q}`);
  await tv.waitForFunction(() => document.body.classList.contains('online'), null, { timeout: 20000 });
  const code = await tv.$eval('#room-code', (e) => e.textContent);
  const ph = {};
  for (const name of ['Ana', 'Rui', 'Eva']) {
    const ctx = await b.newContext({ ...devices[name === 'Rui' ? 'iPhone 13' : 'Pixel 7'], locale: 'pt-PT' });
    await ctx.route(API, rota);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(`${jogo} ${name} ` + e.message));
    await p.goto(`${BASE}/${jogo}/comando/?${Q}&room=${code}`);
    await p.fill('#name', name); await p.click('#btn-join');
    await p.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
    ph[name] = p;
  }
  const phase = () => tv.evaluate(J.phase);
  ok(await ph.Ana.$eval('#x-btn', (e) => getComputedStyle(e).display !== 'none'), 'o botão Sair aparece depois de entrar');

  // convidado: só pode sair ele
  await ph.Rui.click('#x-btn');
  const vis = (p, a) => p.$eval(`#x-sheet [data-a="${a}"]`, (e) => !e.classList.contains('hidden'));
  ok(!(await vis(ph.Rui, 'close')) && !(await vis(ph.Rui, 'end')) && await vis(ph.Rui, 'leave'), 'um convidado só vê «Sair do jogo»');
  await ph.Rui.screenshot({ path: `shots/sair-${jogo}-convidado.png` }).catch(() => {});
  await ph.Rui.click('#x-sheet [data-a="cancel"]');

  await J.start(ph.Ana);
  await tv.waitForFunction(new Function(`return ${J.G} && (${J.phase.toString()})() !== 'lobby'`), null, { timeout: 15000 });
  await J.inGame(ph.Eva);
  ok(true, 'o jogo começa');

  // a Eva sai sozinha e volta a entrar
  await ph.Eva.click('#x-btn'); await ph.Eva.click('#x-sheet [data-a="leave"]');
  await ph.Eva.waitForSelector('#s-join:not(.hidden)');
  await wait(1500);
  let pl = await tv.evaluate(J.players);
  ok(pl.find((p) => p[0] === 'Eva')?.[1] === false && await phase() !== 'lobby', 'um convidado sai sozinho: o lugar fica guardado e o jogo continua');
  await ph.Eva.reload(); await wait(2500);
  ok(await ph.Eva.$eval('#s-join', (e) => !e.classList.contains('hidden')), 'quem saiu de propósito não volta a entrar sozinho ao recarregar');
  await ph.Eva.fill('#name', 'Eva'); await ph.Eva.click('#btn-join');
  await J.inGame(ph.Eva); await wait(800);
  pl = await tv.evaluate(J.players);
  ok(pl.filter((p) => p[0].startsWith('Eva')).length === 1 && pl.find((p) => p[0] === 'Eva')[1], 'e pode voltar ao mesmo lugar');

  // anfitrião: terminar o jogo
  await ph.Ana.click('#x-btn');
  ok(await vis(ph.Ana, 'end') && await vis(ph.Ana, 'close') && await vis(ph.Ana, 'leave'), 'o anfitrião vê terminar o jogo, desligar a TV e sair só ele');
  await ph.Ana.screenshot({ path: `shots/sair-${jogo}-anfitriao.png` }).catch(() => {});
  await ph.Ana.click('#x-sheet [data-a="end"]');
  await wait(1200);
  ok(await phase() === 'lobby', 'terminar o jogo: a TV volta à sala de espera');
  ok(await tv.evaluate((k) => !sessionStorage.getItem(k), J.save), 'e a partida deixa de estar guardada');
  await ph.Rui.waitForSelector('#s-lobby:not(.hidden)', { timeout: 5000 }).catch(() => {});
  ok(await ph.Rui.$eval('#s-lobby', (e) => !e.classList.contains('hidden')), 'os telemóveis voltam à sala de espera');

  // anfitrião: desligar a TV
  await J.start(ph.Ana);
  await tv.waitForFunction(new Function(`return (${J.phase.toString()})() !== 'lobby'`), null, { timeout: 15000 });
  await wait(1500);
  await ph.Ana.click('#x-btn'); await ph.Ana.click('#x-sheet [data-a="close"]');
  await wait(2500);
  for (const n of ['Ana', 'Rui', 'Eva']) {
    const r = await ph[n].evaluate(() => ({ join: !document.getElementById('s-join').classList.contains('hidden'), err: document.getElementById('join-err').textContent, btn: getComputedStyle(document.getElementById('x-btn')).display }));
    ok(r.join && /desligou a TV/.test(r.err) && r.btn === 'none', `${n}: volta ao ecrã de entrar com «${r.err}»`);
  }
  ok(/terminado/i.test(await tv.evaluate(() => document.body.innerText)), 'a TV mostra que o jogo terminou');
  ok(await tv.evaluate((k) => !sessionStorage.getItem(k), J.save), 'nada fica guardado para retomar');
  await wait(4000);
  pl = await tv.evaluate(J.players);
  ok(pl.every((p) => !p[1]), 'ninguém volta a ligar-se sozinho');
  await tv.reload();
  await tv.waitForFunction(() => document.body.classList.contains('online'), null, { timeout: 30000 });
  ok(await phase() === 'lobby' && await tv.$eval('#room-code', (e) => e.textContent) !== code, 'ao abrir de novo, a TV começa uma sala nova');
  await tvCtx.close();
  for (const p of Object.values(ph)) await p.context().close();
}
ok(!errs.length, 'sem erros nas páginas' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
