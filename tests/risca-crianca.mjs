// Risca e Arrisca — perfil criança: numa sala de adultos, só a criança escolhe a palavra entre 4.
// Uso: npm start  &&  node tests/risca-crianca.mjs      (BASE=http://localhost:8080 por omissão)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const OUT = process.env.OUT || 'shots/risca';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const errs = [];
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/risca/tv/`);
await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);

const phones = {};
for (const name of ['Mãe', 'Pai', 'Rita']) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-PT' });
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push('PH ' + e.message));
  await ph.goto(`${BASE}/risca/comando/?room=${code}`);
  await ph.fill('#name', name);
  await ph.click('#btn-join');
  await ph.waitForSelector('#s-lobby:not(.hidden)', { timeout: 10000 });
  phones[name] = ph;
}
await phones.Rita.check('#me-kid');
await wait(400);
ok(await tv.evaluate(() => __risca.list.filter((p) => p.kid).map((p) => p.name).join() === 'Rita'), 'a Rita marca «Sou criança» e a TV sabe');
ok((await tv.$eval('#lplayers', (e) => e.textContent)).includes('Rita 🧒'), 'a TV mostra 🧒 ao lado do nome');
await phones.Rita.screenshot({ path: `${OUT}/crianca-sala.png` });

// força a Mãe a desenhar primeiro, para a Rita e o Pai adivinharem
await phones.Mãe.click('#btn-start');
await wait(500);
await tv.evaluate(() => { const j = __risca, m = j.list.find((p) => p.name === 'Mãe'); j.turn.drawer = m.id; j.sendAll(); });
await phones.Mãe.waitForSelector('#s-choose:not(.hidden)');
await phones.Mãe.click('#choices button >> nth=0');
await wait(500);
const t = await tv.evaluate(() => ({ word: __risca.turn.word, options: __risca.turn.options }));
ok(t.options?.length === 4 && t.options.includes(t.word), `há 4 palavras para escolher, com a certa (${t.options})`);
ok(await phones.Rita.$eval('#g-options', (e) => !e.classList.contains('hidden') && e.querySelectorAll('button').length === 4), 'a criança vê 4 botões em vez de escrever');
ok(await phones.Pai.$eval('#g-options', (e) => e.classList.contains('hidden')) && await phones.Pai.$eval('#g-form', (e) => !e.classList.contains('hidden')), 'o adulto continua a escrever');
ok(await tv.$eval('#opts', (e) => e.textContent === ''), 'as 4 palavras não aparecem na TV (os adultos não as veem)');
await phones.Rita.screenshot({ path: `${OUT}/crianca-escolher.png` });

const wrong = t.options.find((w) => w !== t.word);
await phones.Rita.click(`#g-options button:text-is("${wrong}")`);
await wait(400);
ok(await phones.Rita.$eval(`#g-options button:text-is("${wrong}")`, (e) => e.disabled), 'a palavra errada fica riscada');
ok(!(await tv.$eval('#feed', (e) => e.textContent)).includes(wrong) && (await tv.$eval('#feed', (e) => e.textContent)).includes('Rita errou'), 'na TV aparece «Rita errou», sem mostrar a palavra');
await wait(3100);
await phones.Rita.click(`#g-options button:text-is("${t.word}")`);
await wait(400);
const r = await tv.evaluate(() => { const j = __risca, p = j.list.find((q) => q.name === 'Rita'); return { g: p.guessed, gain: p.gain, left: (j.phaseEnd - performance.now()) / 1000, dur: j.turn.dur, mult: 1 }; });
ok(r.g && r.gain > 0, `a criança acerta com um toque (+${r.gain})`);
await phones.Pai.fill('#g-input', t.word); await phones.Pai.press('#g-input', 'Enter');
await wait(400);
const pai = await tv.evaluate(() => __risca.list.find((q) => q.name === 'Pai').gain);
ok(r.gain < pai + 40 && r.gain <= Math.round(pai * 0.8 / 5) * 5 + 30, `a criança ganha menos do que um adulto que escreve (criança ${r.gain}, adulto ${pai})`);

ok(!errs.length, 'sem erros de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
