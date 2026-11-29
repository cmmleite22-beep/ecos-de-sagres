// Gera a ficha da loja: gráfico de destaque 1024x500 e capturas por língua.
// Uso: node android-luz/loja/graficos-loja.mjs <pasta-das-capturas>   (capturas de tests/luz-*-e2e.mjs, uma subpasta por língua)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const AQUI = path.dirname(new URL(import.meta.url).pathname);
const CAP = process.argv[2];
const F = JSON.parse(fs.readFileSync(path.join(AQUI, 'fichas.json'), 'utf8'));
const PASTA = { 'en-US': 'en', 'pt-PT': 'pt', 'pt-BR': 'pt-BR', 'es-ES': 'es', 'fr-FR': 'fr', 'de-DE': 'de', 'zh-CN': 'zh' };
const TEL = ['papel-pirata', 'sala', 'tarefa-taps', 'mochila-pirata', 'votar', 'apagao'];
const TV = ['ilha', 'reuniao', 'apagao', 'fim'];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
const base = fs.readFileSync(path.join(AQUI, 'grafico.html'), 'utf8');
for (const [L, d] of Object.entries(PASTA)) {
  const out = path.join(AQUI, L); fs.mkdirSync(out, { recursive: true });
  const src = path.join(CAP, d);
  const html = base.replace('ILHA', `file://${src}/tv-ilha.png`).replace('TITULO', F[L].nome).replace('SUB', F[L].grafico);
  const tmp = path.join(AQUI, 'g-tmp.html'); fs.writeFileSync(tmp, html);
  await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/feature-graphic-1024x500.png` });
  fs.rmSync(tmp);
  // Telemóvel: a Play Store só aceita 9:16; reduz-se para 1920 de altura e completa-se dos lados com a cor da noite.
  const tarefa = fs.readdirSync(src).find((f) => /^telemovel-tarefa-/.test(f) && f !== 'telemovel-tarefa-a-dois.png');
  TEL.forEach((n, i) => execFileSync('python3', ['-c', `
from PIL import Image
im=Image.open(${JSON.stringify(n === 'tarefa-taps' ? `${src}/${tarefa}` : `${src}/telemovel-${n}.png`)}).convert('RGB'); w,h=im.size
im=im.resize((round(w*1920/h),1920),Image.LANCZOS); bg=Image.new('RGB',(1080,1920),im.getpixel((2,1910)))
bg.paste(im,((1080-im.width)//2,0)); bg.save(${JSON.stringify(`${out}/phone-${i + 1}-${n === 'tarefa-taps' ? 'tarefa' : n}.png`)})`]));
  // TV: 1920x1080, que serve também para as capturas de tablet de 7 e 10 polegadas (lado mínimo 1080).
  TV.forEach((n, i) => execFileSync('python3', ['-c', `
from PIL import Image
Image.open(${JSON.stringify(`${src}/tv-${n}.png`)}).convert('RGB').resize((1920,1080),Image.LANCZOS).save(${JSON.stringify(`${out}/tv-${i + 1}-${n}.png`)})`]));
  console.log(L, 'ok');
}
await b.close();
