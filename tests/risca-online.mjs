// Risca e Arrisca — sala online (site publicado, browser de qualquer TV): TV + telemóveis por código, via WebRTC.
// Usa um servidor PeerJS local em vez do público:
//   npm start   &   npx --yes peer@1.0.2 --port 9000   &   node tests/risca-online.mjs
// (BASE=http://localhost:8080 e PEER=localhost:9000 por omissão)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const PEER = process.env.PEER || 'localhost:9000';
const OUT = process.env.OUT || 'shots/risca-online';
fs.mkdirSync(OUT, { recursive: true });
const Q = `static&peer=${PEER}`; // ?static = como no site publicado (sem servidor de salas)
const b = await chromium.launch();
const errs = [];
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/risca/tv/?${Q}`);
await tv.waitForFunction(() => document.body.classList.contains('online') && /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 20000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);
ok(true, `a TV abre a sala online com o código ${code}`);
ok(await tv.$eval('#room-code', (e) => getComputedStyle(e).display !== 'none'), 'o código aparece na TV');
ok(await tv.$eval('.cast-only', (e) => getComputedStyle(e).display === 'none'), 'o aviso «só Chromecast» desaparece');
await tv.screenshot({ path: `${OUT}/tv-codigo.png` });

async function phone(name, room = code) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-PT' });
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push('PH ' + e.message));
  await ph.goto(`${BASE}/risca/comando/?${Q}&room=${room}`);
  await ph.fill('#name', name);
  await ph.click('#btn-join');
  return ph;
}

// código errado
const bad = await phone('Zé', code === 'ZZZZ' ? 'YYYY' : 'ZZZZ');
await bad.waitForFunction(() => document.getElementById('join-err').textContent.length > 0, null, { timeout: 15000 });
ok(/código/.test(await bad.$eval('#join-err', (e) => e.textContent)), 'código errado: o telemóvel avisa que não há TV com esse código');
await bad.context().close();

const phones = [];
for (const n of ['Joana', 'Miguel', 'Rita']) {
  const ph = await phone(n);
  await ph.waitForSelector('#s-lobby:not(.hidden)', { timeout: 15000 });
  phones.push(ph);
}
await wait(300);
ok(await tv.evaluate(() => __risca.players.size === 3), 'três telemóveis entram pelo código');
await phones[0].screenshot({ path: `${OUT}/telemovel-sala.png` });

await phones[0].selectOption('#o-rounds', '1');
await wait(300);
ok(await tv.evaluate(() => __risca.settings.rounds === 1), 'as regras do chefe chegam à TV');
await phones[1].click('#btn-start');
await tv.waitForFunction(() => __risca.phase === 'choose', null, { timeout: 5000 });
const di = await tv.evaluate(() => __risca.order.indexOf(__risca.turn.drawer));
const D = phones[di], G = phones.filter((_, i) => i !== di);
await D.waitForSelector('#s-choose:not(.hidden)');
await D.click('#choices button >> nth=0');
await D.waitForSelector('#s-draw:not(.hidden)');
const word = await tv.evaluate(() => __risca.turn.word);

const box = await (await D.$('#pad')).boundingBox();
await D.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3); await D.mouse.down();
await D.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.7, { steps: 15 }); await D.mouse.up();
await wait(500);
ok(await tv.evaluate(() => __risca.quadro.ops.length > 0 || (__risca.turn?.ops?.length || 0) > 0), 'o desenho do telemóvel chega à TV');

// o telemóvel recarrega a meio (ecrã bloqueado, página fechada…): volta ao mesmo lugar
const gi = phones.indexOf(G[1]);
await G[1].reload();
await G[1].waitForFunction(() => !document.getElementById('s-join').classList.contains('hidden') === false || document.getElementById('s-guess') && !document.getElementById('s-guess').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
await wait(1500);
ok(await tv.evaluate(() => __risca.players.size === 3 && __risca.online.length === 3), `quem recarrega volta ao mesmo lugar (${await tv.evaluate(() => __risca.players.size + '/' + __risca.online.length)})`);

await G[0].waitForSelector('#s-guess:not(.hidden)', { timeout: 5000 });
await G[0].fill('#guess', word);
await G[0].press('#guess', 'Enter');
await wait(600);
ok(await tv.evaluate(() => __risca.list.some((p) => p.guessed)), `o palpite certo («${word}») conta na TV`);
await tv.screenshot({ path: `${OUT}/tv-jogo.png` });

ok(!errs.length, 'sem erros nas páginas' + (errs.length ? ': ' + errs.join(' | ') : ''));
void gi;
await b.close();
