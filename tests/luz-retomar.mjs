// Luz Falsa — sair e voltar a meio: a partida guarda-se, a TV pode recarregar e os telemóveis reentram sozinhos.
// Uso: node tests/luz-retomar.mjs            (só as regras)
//      npm start && node tests/luz-retomar.mjs e2e   (TV + telemóvel no browser; BASE=http://localhost:8080)
import { Logica } from '../public/luz/logica.js';
const ok = (c, m) => { console.log((c ? 'OK      ' : 'FALHOU  ') + m); if (!c) process.exitCode = 1; };

// ---------- regras: guardar a meio e continuar noutra instância ----------
{
  let seed = 4242; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let L = new Logica({ rand }); let now = 1000; L.update(now);
  L.join('h1', 'Ana', 'k1'); L.join('h2', 'Rui', 'k2');
  L.action('h1', { t: 'settings', bots: 3, disc: 30, vote: 20 });
  L.action('h1', { t: 'start' });
  const run = (ms) => { for (let i = 0; i < ms / 100; i++) { now += 100; L.update(now); for (const id of ['h1', 'h2', 'n1', 'n2']) { const p = L.players.get(id); if (L.phase === 'voting' && p?.alive && p.online && !L.votes.has(id)) L.action(id, { t: 'vote', target: 'skip' }); } L.events.length = 0; if (L.phase === 'end') break; } };
  run(40000);
  ok(L.phase !== 'lobby', 'partida a decorrer (' + L.phase + ')');
  const antes = { role: L.players.get('h1').role, done: L.players.get('h1').tasks.length, clock: L.clock, bots: L.list.filter((p) => p.isBot).map((p) => p.room + ':' + p.tasks.filter((t) => t.done).length).join() };
  const snap = L.snapshot();
  const L2 = new Logica({ rand });
  ok(L2.restore(snap), 'a partida guardada volta a carregar');
  L = L2;
  ok(L.players instanceof Map && L.votes instanceof Map && L.pairs instanceof Map, 'os mapas voltam a ser mapas');
  ok(!L.humansOnline && L.list.filter((p) => p.isBot).every((p) => p.online), 'as pessoas ficam à espera de voltar; os automáticos continuam');
  ok(L.clock === antes.clock && L.list.filter((p) => p.isBot).map((p) => p.room + ':' + p.tasks.filter((t) => t.done).length).join() === antes.bots, 'relógio, sítios e tarefas iguais');
  ok(L.join('zz', 'Estranho', 'outra').error === 'started', 'quem não estava na partida não entra a meio');
  const r = L.join('n1', 'Ana', 'k1');
  ok(r.back && r.p.role === antes.role && r.p.tasks.length === antes.done && L.players.get('n1') === r.p, 'a Ana reentra com a mesma chave, papel e tarefas');
  L.join('n2', 'Rui', 'k2');
  run(30 * 60 * 1000);
  ok(L.phase === 'end', 'a partida retomada chega ao fim (' + L.winner?.team + ':' + L.winner?.reason + ')');
  L.toLobby?.(); ok(L.phase === 'lobby', 'toLobby devolve à sala de espera');
}

// ---------- browser ----------
if (process.argv[2] === 'e2e') {
  const { createRequire } = await import('node:module');
  const { chromium, devices } = createRequire(import.meta.url)('playwright');
  const BASE = process.env.BASE || 'http://localhost:8080';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const b = await chromium.launch(); const errs = [];
  const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
  tv.on('pageerror', (e) => errs.push('TV ' + e.message));
  await tv.goto(`${BASE}/luz/tv/`);
  await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
  const code = await tv.$eval('#room-code', (e) => e.textContent);
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-PT' });
  let p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('tel ' + e.message));
  await p.goto(`${BASE}/luz/comando/?room=${code}`);
  await p.fill('#name', 'Ana'); await p.click('#btn-join');
  await p.waitForSelector('#s-lobby:not(.hidden)');
  ok(await p.evaluate(() => getComputedStyle(document.body).userSelect === 'none' && getComputedStyle(document.documentElement).overscrollBehaviorY === 'none'), 'no telemóvel não se seleciona texto nem se arrasta para recarregar');
  await p.selectOption('#o-bots', '3'); await wait(500);
  await p.click('#btn-start');
  await tv.waitForFunction(() => __luz.L.phase === 'play', null, { timeout: 15000 });
  await p.waitForSelector('#s-play:not(.hidden)');
  ok(await p.$eval('#p-map text', (e) => getComputedStyle(e).pointerEvents === 'none'), 'os nomes no mapa não reagem ao toque (não abrem a pesquisa)');
  await p.click('#p-map g.go[data-room="moinho"]'); await wait(300);
  ok(await tv.evaluate(() => !!__luz.L.list[0].walk), 'tocar numa sala continua a fazer andar');
  const role = await tv.evaluate(() => __luz.L.list[0].role);

  // botão voltar: à primeira abre as opções de saída em vez de sair
  await p.goBack().catch(() => {}); await wait(300);
  ok(/\/luz\/comando\//.test(p.url()) && await p.$eval('#x-sheet', (e) => !e.classList.contains('hidden')), 'o botão voltar abre as opções de saída em vez de sair');
  await p.click('#x-sheet [data-a="cancel"]');

  // 1) o telemóvel fecha a página: a TV fica à espera
  await p.close(); await wait(1500);
  ok(await tv.evaluate(() => document.getElementById('pausa').classList.contains('on')), 'sem telemóveis ligados, a TV espera');
  const c1 = await tv.evaluate(() => __luz.L.clock); await wait(1500);
  ok(await tv.evaluate((c) => __luz.L.clock === c, c1), 'e o jogo fica parado (os automáticos não jogam sozinhos)');
  //    volta a abrir SEM o código no endereço: reentra sozinho
  p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('tel ' + e.message));
  await p.goto(`${BASE}/luz/comando/?room=${code}`);
  await p.waitForSelector('#s-play:not(.hidden)', { timeout: 10000 });
  ok(await tv.evaluate((r) => __luz.L.list[0].online && __luz.L.list[0].role === r && !document.getElementById('pausa').classList.contains('on'), role), 'o telemóvel reabre a página e volta sozinho à mesma partida');

  // 2) a TV recarrega a meio: mesma sala, mesma partida, e o telemóvel reentra sem tocar em nada
  await wait(1200);
  await tv.reload();
  await tv.waitForFunction(() => window.__luz && /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
  ok(await tv.evaluate(() => __luz.L.phase) === 'play' && await tv.$eval('#room-code', (e) => e.textContent) === code, 'a TV recarregada retoma a partida com o mesmo código');
  await tv.waitForFunction(() => __luz.L.humansOnline, null, { timeout: 20000 });
  await p.waitForSelector('#overlay.hidden', { state: 'attached', timeout: 10000 });
  ok(await tv.evaluate((r) => __luz.L.list[0].role === r && __luz.L.players.size === 4, role), 'o telemóvel reentra sozinho, com o mesmo papel');
  const c2 = await tv.evaluate(() => __luz.L.clock); await wait(1500);
  ok(await tv.evaluate((c) => __luz.L.clock > c, c2), 'e o jogo continua');
  ok(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
  await b.close();
}
