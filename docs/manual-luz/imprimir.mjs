// Imprime cada HTML do manual em PDF A4 (Chromium do Playwright) e avisa se alguma página transborda.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const lista = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const b = await chromium.launch();
let mal = 0;
for (const { html, pdf } of lista) {
  const p = await b.newPage();
  await p.goto('file://' + html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  // páginas que não cabem (textos mais compridos noutras línguas): encolhe o conteúdo dessa página aos poucos
  const encolhidas = await p.$$eval('.page', (els) => els.map((pg, i) => {
    if (pg.scrollHeight <= pg.clientHeight + 2) return 0;
    const inner = document.createElement('div');
    while (pg.firstChild) inner.appendChild(pg.firstChild);
    pg.appendChild(inner);
    for (let f = 0.97; f >= 0.8; f -= 0.01) {
      inner.style.zoom = f; inner.style.width = (100 / f) + '%';
      if (pg.scrollHeight <= pg.clientHeight + 2) return i + 1 + ':' + f.toFixed(2);
    }
    return i + 1 + ':x';
  }).filter(Boolean));
  if (encolhidas.length) console.log('  encolhidas', encolhidas.join(' '));
  const over = await p.$$eval('.page', (els) => els.map((e, i) => (e.scrollHeight > e.clientHeight + 2 ? i + 1 : 0)).filter(Boolean));
  await p.pdf({ path: pdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
  const kb = Math.round(fs.statSync(pdf).size / 1024);
  console.log(`${over.length ? 'TRANSBORDA p. ' + over.join(',') : 'ok'}\t${kb} KB\t${pdf.split('/public/')[1]}`);
  if (over.length) mal++;
  await p.close();
}
await b.close();
if (mal) process.exitCode = 1;
