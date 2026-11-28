// Luz Falsa — entrar pelo código QR no site publicado (sem servidor de salas): TV + telemóveis via WebRTC,
// incluindo um iPhone. Também verifica a reentrada: telemóvel recarregado e TV reaberta a meio da partida.
// Usa um servidor PeerJS local em vez do público:
//   npm start   &   npx peer --port 9000 --host 127.0.0.1   &   node tests/luz-online.mjs
// (BASE=http://localhost:8080 e PEER=127.0.0.1:9000 por omissão)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const PEER = process.env.PEER || '127.0.0.1:9000';
const OUT = process.env.OUT || 'shots/luz-online';
fs.mkdirSync(OUT, { recursive: true });
const Q = `static&peer=${PEER}`; // ?static = como no site publicado
const b = await chromium.launch();
const errs = [];
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/luz/tv/?${Q}`);
await tv.waitForFunction(() => document.body.classList.contains('online') && /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 20000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);
ok(true, `a TV abre a sala online com o código ${code}`);
ok(await tv.$eval('#room-code', (e) => getComputedStyle(e).display !== 'none'), 'o código aparece por baixo do QR');
ok(await tv.$eval('.online-only', (e) => getComputedStyle(e).display !== 'none' && /iPhone/.test(e.textContent)), 'a TV diz que dá para Android e iPhone');
ok(await tv.$eval('.cast-only', (e) => getComputedStyle(e).display === 'none'), 'o aviso «só Chromecast» desaparece');
ok(await tv.evaluate((c) => __luz.controllerUrl(c).endsWith('/luz/comando/?room=' + c), code), 'o QR abre o comando já com o código');
await tv.screenshot({ path: `${OUT}/tv-sala-qr.png` });

async function phone(name, dev = 'Pixel 7', room = code) {
  const ctx = await b.newContext({ ...devices[dev], locale: 'pt-PT' });
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push(name + ' ' + e.message));
  await ph.goto(`${BASE}/luz/comando/?${Q}&room=${room}`);
  await ph.fill('#name', name);
  await ph.click('#btn-join');
  return ph;
}

// código errado
const bad = await phone('Zé', 'Pixel 7', code === 'ZZZZ' ? 'YYYY' : 'ZZZZ');
await bad.waitForFunction(() => document.getElementById('join-err').textContent.length > 0, null, { timeout: 15000 });
ok(/código/.test(await bad.$eval('#join-err', (e) => e.textContent)), 'código errado: o telemóvel avisa que não há TV com esse código');
await bad.context().close();

const ana = await phone('Ana', 'Pixel 7');
await ana.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
const ines = await phone('Inês', 'iPhone 13');
await ines.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
await ines.screenshot({ path: `${OUT}/iphone-sala.png` });
await wait(300);
ok(await tv.evaluate(() => __luz.L.players.size === 2), 'um Android e um iPhone entram pelo código');

await ana.selectOption('#o-bots', '3'); await wait(500);
ok(await tv.evaluate(() => __luz.L.players.size === 5), 'as regras do chefe chegam à TV (3 automáticos)');
await ines.click('#btn-start');
await tv.waitForFunction(() => __luz.L.phase === 'roles', null, { timeout: 5000 });
ok(true, 'o iPhone começa o jogo');
await tv.waitForFunction(() => __luz.L.phase === 'play', null, { timeout: 15000 });
await ines.waitForSelector('#s-play:not(.hidden)', { timeout: 5000 });
await ines.click('#p-map g.go[data-room="moinho"]');
await wait(400);
ok(await tv.evaluate(() => !!__luz.L.list.find((p) => p.name === 'Inês').walk), 'tocar no mapa do iPhone faz andar na TV');

// o iPhone recarrega a página a meio (ecrã bloqueado, separador fechado…): volta ao mesmo lugar
const roleAntes = await tv.evaluate(() => __luz.L.list.find((p) => p.name === 'Inês').role);
await ines.reload();
await ines.waitForSelector('#s-play:not(.hidden), #s-role:not(.hidden)', { timeout: 20000 });
await wait(500);
ok(await tv.evaluate((r) => { const p = __luz.L.list.find((q) => q.name === 'Inês'); return __luz.L.players.size === 5 && p.online && p.role === r; }, roleAntes), 'o iPhone recarregado volta ao mesmo lugar e papel');

// a TV reabre a meio (como a app do Chromecast a reiniciar): mesmo código, partida retomada, telemóveis voltam sozinhos
const clock = await tv.evaluate(() => __luz.L.clock);
await tv.reload();
await tv.waitForFunction(() => window.__luz && document.body.classList.contains('online'), null, { timeout: 60000 });
ok(await tv.$eval('#room-code', (e) => e.textContent) === code, 'a TV reaberta mantém o mesmo código');
await tv.waitForFunction(() => __luz.L.list.filter((p) => !p.isBot && p.online).length === 2, null, { timeout: 90000 }).catch(() => {});
ok(await tv.evaluate((c) => __luz.L.phase !== 'lobby' && __luz.L.clock >= c - 5 && __luz.L.list.filter((p) => !p.isBot && p.online).length === 2, clock),
  `os dois telemóveis voltam sozinhos e a partida continua (${await tv.evaluate(() => __luz.L.phase + ' ' + __luz.L.list.filter((p) => !p.isBot && p.online).length)})`);
await ana.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') ?? true, null, { timeout: 10000 }).catch(() => {});
await tv.screenshot({ path: `${OUT}/tv-retomada.png` });
await ines.screenshot({ path: `${OUT}/iphone-jogo.png` });

ok(!errs.length, 'sem erros nas páginas' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
