// Risca e Arrisca — entrar pelo código QR no site publicado (sem servidor de salas): TV + telemóveis via WebRTC,
// incluindo um iPhone. Verifica também o anfitrião (sala grátis do chefe), o perfil criança e a reentrada:
// telemóvel recarregado e TV reaberta a meio da partida.
// A função do anfitrião é simulada (functions/logica.js) e usa-se um servidor PeerJS local:
//   npm start   &   npx peer --port 9000 --host 127.0.0.1   &   node tests/risca-online.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { tratar, dbMemoria } from '../functions/logica.js';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const PEER = process.env.PEER || '127.0.0.1:9000';
const OUT = process.env.OUT || 'shots/risca-online';
const API = 'https://europe-west1-risca-e-arrisca.cloudfunctions.net/anfitriao';
fs.mkdirSync(OUT, { recursive: true });
const Q = `static&peer=${PEER}`; // ?static = como no site publicado
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const db = dbMemoria();
const play = { async verificar() { return { estado: 'invalido' }; }, async reconhecer() {} };
async function rota(route) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const body = JSON.parse(route.request().postData() || '{}');
  route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(await tratar(body, { db, play })) });
}

const b = await chromium.launch();
const errs = [];
const tvCtx = await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
await tvCtx.route(API, rota);
const tv = await tvCtx.newPage();
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/risca/tv/?${Q}`);
await tv.waitForFunction(() => document.body.classList.contains('online') && /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 20000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);
ok(true, `a TV abre a sala online com o código ${code}`);
ok(await tv.$eval('#room-code', (e) => getComputedStyle(e).display !== 'none'), 'o código aparece por baixo do QR');
ok(await tv.$eval('.online-only', (e) => getComputedStyle(e).display !== 'none' && /iPhone/.test(e.textContent)), 'a TV diz que dá para Android e iPhone');
ok(await tv.$eval('.cast-only', (e) => getComputedStyle(e).display === 'none'), 'o aviso antigo desaparece');
ok(await tv.evaluate((c) => __risca.hud.controllerUrl(c).endsWith('/risca/comando/?room=' + c), code), 'o QR abre o comando já com o código');
await tv.screenshot({ path: `${OUT}/tv-sala-qr.png` });

async function phone(name, dev = 'Pixel 7', room = code, kid = false) {
  const ctx = await b.newContext({ ...devices[dev], locale: 'pt-PT' });
  await ctx.route(API, rota);
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push(name + ' ' + e.message));
  await ph.goto(`${BASE}/risca/comando/?${Q}&room=${room}`);
  await ph.fill('#name', name);
  await ph.click('#btn-join');
  return ph;
}

// código errado
const bad = await phone('Zé', 'Pixel 7', code === 'ZZZZ' ? 'YYYY' : 'ZZZZ');
await bad.waitForFunction(() => document.getElementById('join-err').textContent.length > 0, null, { timeout: 15000 });
ok(/código/.test(await bad.$eval('#join-err', (e) => e.textContent)), 'código errado: o telemóvel avisa que não há TV com esse código');
await bad.context().close();

const ana = await phone('Ana');
await ana.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
const ines = await phone('Inês', 'iPhone 13');
await ines.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
const tiago = await phone('Tiago', 'iPhone 13');
await tiago.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
await tiago.check('#me-kid');
await ines.screenshot({ path: `${OUT}/iphone-sala.png` });
await wait(500);
ok(await tv.evaluate(() => __risca.players.size === 3 && __risca.online.length === 3), 'um Android e dois iPhones entram pelo código');
ok(await tv.evaluate(() => __risca.list.find((p) => p.name === 'Tiago').kid), 'o perfil criança do iPhone chega à TV');
ok(await tv.evaluate(() => __risca.players.get(__risca.leader).name === 'Ana'), 'quem entrou primeiro é o chefe da sala');

await ana.selectOption('#o-rounds', '1'); await wait(300);
ok(await tv.evaluate(() => __risca.settings.rounds === 1), 'as regras do chefe chegam à TV');
await ana.click('#btn-start');
await tv.waitForFunction(() => __risca.phase === 'choose', null, { timeout: 10000 });
ok(await tv.evaluate(() => __risca.salaAberta === 'experiencia'), 'a sala abre com uma sala grátis do chefe (anfitrião continua a funcionar)');
await ana.waitForFunction(() => /grátis/i.test(document.getElementById('toast-c').textContent), null, { timeout: 5000 }).catch(() => {});
ok(/grátis/i.test(await ana.$eval('#toast-c', (e) => e.textContent)), 'o aviso das salas grátis chega ao telemóvel do chefe pela ligação direta');

// quem desenha escolhe a palavra e desenha; um iPhone acerta
const phones = { Ana: ana, 'Inês': ines, Tiago: tiago };
const drawerName = await tv.evaluate(() => __risca.players.get(__risca.turn.drawer).name);
const D = phones[drawerName];
await D.waitForSelector('#s-choose:not(.hidden)', { timeout: 5000 });
await D.click('#choices button >> nth=0');
await D.waitForSelector('#s-draw:not(.hidden)');
const word = await tv.evaluate(() => __risca.turn.word);
const box = await (await D.$('#pad')).boundingBox();
await D.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3); await D.mouse.down();
await D.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.7, { steps: 15 }); await D.mouse.up();
await wait(600);
ok(await tv.evaluate(() => (__risca.turn?.ops?.length || 0) > 0 || (__risca.quadro?.ops?.length || 0) > 0), `o desenho de ${drawerName} chega à TV`);

// um iPhone que não desenha recarrega a página a meio: volta ao mesmo lugar e vê o desenho
const G = drawerName === 'Inês' ? ana : ines;
const gName = drawerName === 'Inês' ? 'Ana' : 'Inês';
await G.reload();
await G.waitForSelector('#s-guess:not(.hidden)', { timeout: 20000 });
await wait(500);
ok(await tv.evaluate((n) => __risca.players.size === 3 && __risca.list.find((p) => p.name === n).online, gName), `${gName} recarrega e volta ao mesmo lugar`);
await G.fill('#g-input', word);
await G.press('#g-input', 'Enter');
await wait(800);
ok(await tv.evaluate((n) => __risca.list.find((p) => p.name === n).guessed, gName), `o palpite certo («${word}») conta na TV`);
await tv.screenshot({ path: `${OUT}/tv-jogo.png` });

// a TV reabre a meio (como a app do Chromecast a reiniciar): mesmo código e os telemóveis voltam sozinhos
await tv.evaluate(() => { const j = __risca; j.list.find((p) => p.name === 'Ana').score = 230; j.setPhase('choose', 15); });
await wait(1500);
await tv.reload();
await tv.waitForFunction(() => window.__risca && document.body.classList.contains('online'), null, { timeout: 60000 });
ok(await tv.$eval('#room-code', (e) => e.textContent) === code, 'a TV reaberta mantém o mesmo código');
await tv.waitForFunction(() => __risca.phase !== 'lobby' && __risca.online.length === 3, null, { timeout: 90000 }).catch(() => {});
const fim = await tv.evaluate(() => ({ phase: __risca.phase, n: __risca.list.length, on: __risca.online.length, ana: __risca.list.find((p) => p.name === 'Ana')?.score }));
ok(fim.phase !== 'lobby' && fim.n === 3 && fim.on === 3 && fim.ana === 230, `os três voltam sozinhos e a partida continua com os pontos (${JSON.stringify(fim)})`);

ok(!errs.length, 'sem erros nas páginas' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
