// Luz Falsa — o som da TV: as gravações de public/luz/tv/sons/ carregam todas, o mar e o vento tocam em ciclo
// e com volume, e nas reuniões o ambiente quase se cala.
// Uso: npm start  &&  node tests/luz-som.mjs      (BASE=http://localhost:8080 por omissão)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const tv = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; tv.on('pageerror', (e) => errs.push(e.message)); tv.on('console', (m) => { if (/\[som\]/.test(m.text())) errs.push(m.text()); });
await tv.goto(`${BASE}/luz/tv/`);
await tv.waitForFunction(() => window.__luz?.som, null, { timeout: 30000 });
// o lobby liga o som ambiente; esperar que todas as gravações estejam descodificadas
// o ciclo do jogo escolhe o ambiente a cada momento; aqui é o teste que manda
await tv.evaluate(() => { __luz.sons = () => {}; __luz.som.mood('lobby'); return __luz.som.aCarregar; });
const nomes = await tv.evaluate(() => Object.keys(__luz.som.buf));
ok(nomes.length >= 10, `gravações carregadas: ${nomes.join(', ')}`);
ok(await tv.evaluate(() => !!__luz.som.amb), 'mar e vento ligados');
// medir o volume à saída
const nivel = () => tv.evaluate(() => new Promise((res) => {
  const s = __luz.som, c = s.ctx, a = c.createAnalyser(); a.fftSize = 2048; s.saida().connect(a);
  const d = new Float32Array(a.fftSize); let sum = 0, n = 0;
  const t = setInterval(() => { a.getFloatTimeDomainData(d); for (const v of d) sum += v * v; n += d.length; }, 50);
  setTimeout(() => { clearInterval(t); s.saida().disconnect(a); res(20 * Math.log10(Math.sqrt(sum / n) || 1e-9)); }, 1500);
}));
await tv.evaluate(() => { __luz.som.moodNow = null; __luz.som.mood('night'); });
await tv.waitForTimeout(4000);
const noite = await nivel();
ok(noite > -26, `ambiente da noite com volume (${noite.toFixed(1)} dB RMS)`);
await tv.evaluate(() => __luz.som.mood('meeting'));
await tv.waitForTimeout(4000);
const reuniao = await nivel();
ok(reuniao < noite - 12, `nas reuniões fica quase mudo (${reuniao.toFixed(1)} dB)`);
for (const k of ['bell', 'horn', 'fog']) await tv.evaluate((k) => __luz.som.play(k), k);
ok(await tv.evaluate(() => ['gaivota1', 'gaivota2', 'gaivota3', 'sinoBordo', 'buzinaNavio'].every((k) => __luz.som.toca(k, 0.3, 0.5))), 'sons de porto tocam');
ok(errs.length === 0, 'sem erros' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
