// Gera as imagens da ficha da Play Store do Ou Vai, Ou Racha:
//   • icone-512.png (ícone da loja, 512×512, o mesmo desenho do ícone da app);
//   • <língua>/feature-graphic-1024x500.png (gráfico de destaque);
//   • <língua>/tv-N-*.png (1920×1080, capturas da TV, servem também para tablets de 7 e 10 polegadas);
//   • telemovel/phone-N-*.png (1080×1920, 9:16, capturas da app Android desenhadas pelo Robolectric no CI).
// Uso: node android-ouvai/loja/graficos-loja.mjs <capturas-da-app> <capturas-da-tv>
//   <capturas-da-app>: pasta do capturas.zip do workflow «App Android Ou Vai, Ou Racha» (ScreenshotsTest)
//   <capturas-da-tv>:  pasta com uma subpasta por língua (pt-PT, en, es), feita por web-ouvai/test/loja.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const AQUI = path.dirname(new URL(import.meta.url).pathname);
const RAIZ = path.join(AQUI, '..', '..');
const [APP, TV] = process.argv.slice(2);
if (!APP || !TV) { console.error('uso: node graficos-loja.mjs <capturas-da-app> <capturas-da-tv>'); process.exit(1); }
const F = JSON.parse(fs.readFileSync(path.join(AQUI, 'fichas.json'), 'utf8'));
const PASTA = { 'pt-PT': 'pt-PT', 'en-US': 'en', 'es-ES': 'es' };
const TEL = ['1-inicio', '19-criar-com-quatro-modos', '10-sala-na-tv', '13-pergunta', '15-vai-ou-racha', '20-desafio-a-minha-vez', '22-bluff-votar', '18-fim-podio'];
const fonte = (f) => `file://${path.join(RAIZ, 'public/ouvai/fonts', f)}`;
const logo = fs.readFileSync(path.join(RAIZ, 'public/ouvai/img/logo.svg'), 'utf8');
const BG = '#1B1930';

const b = await chromium.launch();
const p = await b.newPage();

// Ícone: fundo e desenho do ícone adaptativo da app (ovr_icon_foreground), a ocupar a imagem toda; a loja arredonda os cantos.
const { iconForegroundSvg } = await import(path.join(RAIZ, 'ouvai-assets/tools/logo.mjs'));
await p.setViewportSize({ width: 512, height: 512 });
await p.setContent(`<body style="margin:0;background:${BG}">${iconForegroundSvg().replace('width="108" height="108"', 'width="512" height="512"')}</body>`);
await p.screenshot({ path: path.join(AQUI, 'icone-512.png') });

// Gráfico de destaque: logótipo e frase à esquerda, a TV a meio de um jogo à direita.
await p.setViewportSize({ width: 1024, height: 500 });
for (const [L, d] of Object.entries(PASTA)) {
  const out = path.join(AQUI, L); fs.mkdirSync(out, { recursive: true });
  const tv = path.join(TV, d);
  const html = `<!doctype html><html><head><style>
    @font-face { font-family: Nunito; src: url(${fonte('Nunito-Variable.ttf')}); font-weight: 200 1000; }
    body { margin: 0; width: 1024px; height: 500px; overflow: hidden; font-family: Nunito;
      background: radial-gradient(circle at 15% 20%, #4a2a8a 0, transparent 55%), radial-gradient(circle at 90% 110%, #b2452a 0, transparent 50%), ${BG}; }
    .left { position: absolute; left: 44px; top: 70px; width: 420px; }
    .left svg { width: 400px; height: auto; display: block; }
    .left p { color: #fff; font-size: 30px; font-weight: 800; line-height: 1.2; margin: 18px 8px 0; }
    .tv { position: absolute; right: -40px; top: 64px; width: 600px; border-radius: 18px; border: 8px solid #0c0b17;
      box-shadow: 0 30px 60px rgba(0,0,0,.55); transform: perspective(1400px) rotateY(-14deg) rotateZ(2deg); }
  </style></head><body><div class="left">${logo}<p>${F[L].grafico}</p></div><img class="tv" src="file://${tv}/tv-2-pergunta.png"></body></html>`;
  // a partir de um ficheiro, para o browser poder ler a fonte e a captura do disco
  const tmp = path.join(AQUI, 'grafico-tmp.html'); fs.writeFileSync(tmp, html);
  await p.goto('file://' + tmp); fs.rmSync(tmp);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(out, 'feature-graphic-1024x500.png') });
  // TV: as capturas já são 1920×1080
  for (const f of fs.readdirSync(tv).filter((f) => /^tv-\d-.*\.png$/.test(f)).sort()) fs.copyFileSync(path.join(tv, f), path.join(out, f));
  console.log(L, 'ok');
}
await b.close();

// Telemóvel: a Play Store aceita 9:16; reduz-se a captura para 1920 de altura e completa-se dos lados com a cor de fundo da app.
const tel = path.join(AQUI, 'telemovel'); fs.mkdirSync(tel, { recursive: true });
const achar = (n) => { const r = execFileSync('find', [APP, '-name', `${n}.png`]).toString().trim().split('\n')[0]; if (!r) throw new Error(`falta ${n}.png`); return r; };
TEL.forEach((n, i) => execFileSync('python3', ['-c', `
from PIL import Image
im=Image.open(${JSON.stringify(achar(n))}).convert('RGB'); w,h=im.size
im=im.resize((round(w*1920/h),1920),Image.LANCZOS); bg=Image.new('RGB',(1080,1920),im.getpixel((2,1910)))
bg.paste(im,((1080-im.width)//2,0)); bg.save(${JSON.stringify(path.join(tel, `phone-${i + 1}-${n.replace(/^\d+-/, '')}.png`))})`]));
console.log('telemóvel ok');
