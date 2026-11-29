// Grava uma partida completa do «Quem Apagou o Farol?» para o vídeo de promoção da loja.
// TV (1920x1080) e os telemóveis são gravados com o screencast do Chrome (imagens com hora),
// e o guião marca o início de cada cena (legenda + telemóvel em destaque) em cenas.json.
// Uso: npm start  &&  node android-luz/loja/video/gravar.mjs   (OUT = pasta de saída, por omissão video-farol/)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { join } from 'node:path';
const require = createRequire(join(process.cwd(), 'tests', 'x.js'));
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const OUT = process.env.OUT || 'video-farol';
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];

// screencast: guarda cada imagem com a hora a que foi desenhada
async function gravar(page, nome, max) {
  const dir = join(OUT, nome); fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const lista = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const n = String(lista.length).padStart(6, '0') + '.jpg';
    fs.writeFileSync(join(dir, n), Buffer.from(f.data, 'base64'));
    lista.push([Date.now(), n]);
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: max[0], maxHeight: max[1], everyNthFrame: 1 });
  return { fim: async () => { await cdp.send('Page.stopScreencast').catch(() => {}); fs.writeFileSync(join(dir, 'lista.json'), JSON.stringify(lista)); } };
}
// marca de toque, para se ver onde o dedo carrega
const DEDO = () => window.addEventListener('DOMContentLoaded', () => {
  const d = document.createElement('div'); d.id = '__dedo';
  d.style.cssText = 'position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.5);border:3px solid #fff;z-index:99999;pointer-events:none;display:none;box-shadow:0 0 12px rgba(0,0,0,.5)';
  document.body.appendChild(d);
});
const dedo = (p, x, y) => p.evaluate(([x, y]) => { const d = document.getElementById('__dedo'); if (!d) return; if (x == null) { d.style.display = 'none'; return; } d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.display = 'block'; }, [x, y]);
async function toque(p, sel) {
  await p.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {});
  const bb = await p.locator(sel).first().boundingBox();
  const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
  await dedo(p, x, y); await wait(450);
  await p.mouse.click(x, y); await wait(200); await dedo(p, null);
}
async function segurar(p, sel) {
  const bb = await p.locator(sel).first().boundingBox();
  const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
  await dedo(p, x, y); await wait(300); await p.mouse.move(x, y); await p.mouse.down();
  return async () => { await p.mouse.up(); await dedo(p, null); };
}
async function escrever(p, sel, txt) { await toque(p, sel); for (const c of txt) { await p.keyboard.type(c); await wait(110); } }

const cenas = [];
const cena = (legenda, tel, extra = {}) => { cenas.push({ t: Date.now(), legenda, tel, ...extra }); console.log('cena', legenda, tel); };

const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'en-GB' });
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/luz/tv/`);
await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);
const L = (fn, arg) => tv.evaluate(fn, arg);
const names = ['Emma', 'Oliver', 'Grace', 'Jack', 'Lily', 'Noah'];
const ph = {}; const rec = { tv: await gravar(tv, 'tv', [1280, 720]) };
for (const name of names) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'en-GB' });
  const p = await ctx.newPage(); await p.addInitScript(DEDO);
  // sem ecrã inteiro: no Chrome sem janela mudava o tamanho da imagem gravada
  await p.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
  await p.goto(`${BASE}/luz/comando/?room=${code}`);
  ph[name] = p; rec[name] = await gravar(p, name, [720, 1560]);
}
const [EMMA] = names;
await wait(1500);
// a Emma é a chefe: entra primeiro e põe o jogo em inglês antes de a cena começar
await ph[EMMA].fill('#name', 'Emma'); await ph[EMMA].click('#btn-join');
await ph[EMMA].waitForSelector('#s-lobby:not(.hidden)');
await ph[EMMA].selectOption('#o-lang', 'en');
await wait(1500);
const OLIVER = names[1];
cena('Scan the QR code and join from any phone', OLIVER);
await escrever(ph[OLIVER], '#name', OLIVER);
await toque(ph[OLIVER], '#btn-join');
await ph[OLIVER].waitForSelector('#s-lobby:not(.hidden)');
for (const n of names.slice(2)) { await ph[n].fill('#name', n); await ph[n].click('#btn-join'); await ph[n].waitForSelector('#s-lobby:not(.hidden)'); await wait(700); }
await wait(800);
cena('The host picks the rules', EMMA);
await ph[EMMA].selectOption('#o-tasks', '4');
await ph[EMMA].selectOption('#o-wreckers', '1').catch(() => {});
await wait(1500);
await toque(ph[EMMA], '#btn-start');
await tv.waitForFunction(() => __luz.L.phase === 'roles', null, { timeout: 10000 });
const roles = await L(() => Object.fromEntries(__luz.L.list.map((p) => [p.name, p.role])));
const pirate = names.find((n) => roles[n] === 'p');
const keepers = names.filter((n) => roles[n] !== 'p');
if (names.filter((n) => roles[n] === 'p').length !== 1) { console.log('mais de um pirata, repetir'); process.exit(2); }
const [A, B, C, D] = keepers;
cena('Everyone gets a secret role: Lighthouse Keeper…', A);
let largar = await segurar(ph[A], '#role-card'); await wait(2200); await largar();
cena('…or Pirate. Only your phone knows.', pirate);
largar = await segurar(ph[pirate], '#role-card'); await wait(2200); await largar();
await tv.waitForFunction(() => __luz.L.phase === 'play', null, { timeout: 15000 });
await ph[A].waitForSelector('#s-play:not(.hidden)');
cena('Move room to room by tapping the map', A);
await wait(800);
await toque(ph[A], '#p-map g.go[data-room="moinho"]');
await toque(ph[B], '#p-map g.go[data-room="cais"]').catch(() => {});
await wait(3500);
cena("The lighthouse beam on the TV counts who's in each room", null, { tvFoco: true });
await wait(5000);
const put = (who, room) => L(([w, r]) => { for (const n of w) { const p = __luz.L.list.find((q) => q.name === n); p.room = r; p.walk = null; } __luz.L.dirty = true; }, [who, room]);
const solo = await L((n) => __luz.L.list.find((p) => p.name === n).tasks.find((t) => !t.pair), A);
await put([A], solo.room); await wait(700);
cena('Keepers fix the lighthouse with quick mini-games', A);
await toque(ph[A], '#p-actions .act:not(.pair):not(.bell):not(.danger)');
await ph[A].waitForSelector('#s-task:not(.hidden)');
await wait(2500);
await ph[A].evaluate(() => document.getElementById('t-area').__finish());
await wait(1500);
const pair = await L((n) => __luz.L.list.find((p) => p.name === n).tasks.find((t) => t.pair), A);
await put([A, B], pair.room); await wait(700);
cena('Two-person tasks give you a public alibi', A);
await toque(ph[A], '#p-actions .act.pair'); await wait(500);
await ph[B].click('#p-actions .act.pair'); await wait(500);
const la = await segurar(ph[A], '#p-actions .hold.pair');
const bbB = await (await ph[B].$('#p-actions .hold.pair')).boundingBox(); await ph[B].mouse.move(bbB.x + bbB.width / 2, bbB.y + bbB.height / 2); await ph[B].mouse.down();
await wait(3800); await la(); await ph[B].mouse.up();
await wait(2500);
await L(() => { __luz.L.saboReadyClock = 0; __luz.L.dirty = true; }); await wait(500);
cena('Pirates sabotage: put out the light!', pirate);
await toque(ph[pirate], '#badge'); await wait(1200);
await toque(ph[pirate], '#sheet [data-sabo="apagao"]');
await wait(1500);
cena('Race to relight it before the ship crashes', null, { tvFoco: true });
await wait(3500);
await put([A], 'farol'); await put([B], 'radio'); await wait(1500);
for (const n of [A, B]) await ph[n].evaluate(() => document.querySelector('#p-actions .hold.danger').__finish());
await wait(2000);
await L((n) => { __luz.L.list.find((p) => p.name === n).killClock = 0; }, pirate);
await put([pirate, C], 'gruta'); await wait(900);
cena('Caught players become seagulls — and keep helping', C);
await toque(ph[pirate], '#p-here .chip'); await wait(500);
await toque(ph[pirate], '#sh-catch');
await wait(4500);
await put([pirate], 'largo'); await put([D], 'gruta'); await wait(900);
cena('Found a fallen cap? Sound the alarm!', D);
await wait(1200);
await toque(ph[D], '#p-actions .act.danger');
await wait(1000);
cena('Meetings show the clue board and everyone\'s logbook', null, { tvFoco: true });
await wait(6000);
await L(() => { __luz.L.phaseEnd = __luz.L.now; }); await wait(800);
cena('Discuss, then vote on your phone', A);
for (const n of [A, B, D, keepers[4], pirate].filter(Boolean)) {
  const target = n === pirate ? B : pirate;
  const tid = await L((t) => __luz.L.list.find((p) => p.name === t).id, target);
  if (n === A) await toque(ph[n], `#m-vote [data-v="${tid}"]`); else await ph[n].click(`#m-vote [data-v="${tid}"]`);
  await wait(700);
}
await tv.waitForFunction(() => __luz.L.phase === 'result', null, { timeout: 10000 });
cena('Was it the Pirate?', null, { tvFoco: true });
await tv.waitForFunction(() => __luz.L.phase === 'end', null, { timeout: 20000 });
cena('Keepers win!', A);
await wait(5000);
cena('FIM', null);
for (const r of Object.values(rec)) await r.fim();
fs.writeFileSync(join(OUT, 'cenas.json'), JSON.stringify({ pirate, cenas }, null, 1));
console.log(errs.length ? 'ERROS ' + errs.join(' | ') : 'sem erros');
await b.close();
