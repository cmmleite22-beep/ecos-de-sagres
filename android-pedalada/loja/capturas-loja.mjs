// Gera as imagens da ficha da Play Store: ícone 512, gráfico de destaque 1024×500 e capturas 1080×1920.
// Uso (na raiz do repositório, depois de npm ci e com o Playwright instalado): node android-pedalada/loja/capturas-loja.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import fs from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const aqui = dirname(fileURLToPath(import.meta.url));
const repo = join(aqui, '..', '..');
const { chromium } = createRequire(join(repo, 'tests', 'x.js'))('playwright');
const raiz = join(repo, 'public');
const F = JSON.parse(fs.readFileSync(join(aqui, 'fichas.json'), 'utf8'));
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const srv = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = p.startsWith('/vendor/addons/') ? join(repo, 'node_modules/three/examples/jsm', p.slice(15)) : p.startsWith('/vendor/') ? join(repo, 'node_modules/three/build', p.slice(8)) : join(raiz, p.endsWith('/') ? p + 'index.html' : p);
    const dados = await readFile(f); res.writeHead(200, { 'content-type': tipos[extname(f)] || 'application/octet-stream' }); res.end(dados);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}/pedalada/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// capturas do telemóvel: [nome, circuito, metros, câmara, atividade, ciclista]
let lingua = 'pt';
const CENAS = [
  ['1-estrada', 'sintra', 2600, 0, 'bici', { tipo: 'mulher', camisola: '#e63946', pele: '#e8b896', cabelo: '#3a2a1c' }],
  ['2-guiador', 'douro', 900, 3, 'bici', { tipo: 'homem', camisola: '#1e88e5', pele: '#c98e62', cabelo: '#1a1410' }],
  ['3-corrida', 'marginal', 700, 0, 'corrida', { tipo: 'homem', camisola: '#ff8f00', pele: '#a5714a', cabelo: '#1a1410' }],
  ['4-serra', 'torre', 9000, 1, 'bici', { tipo: 'menina', camisola: '#ec407a', pele: '#f6d3b3', cabelo: '#7a4a22' }],
  ['5-btt-geres', 'geres', 780, 0, 'bici', { tipo: 'homem', camisola: '#2e7d32', pele: '#e8b896', cabelo: '#5a3a20' }],
  ['6-btt-levadas', 'levadas', 300, 0, 'bici', { tipo: 'mulher', camisola: '#fdd835', pele: '#c98e62', cabelo: '#1a1410' }],
];
async function cena(pg, [nome, circ, m, cam, atividade, cic], ficheiro) {
  await pg.goto(base + `?qualidade=alta&atividade=${atividade}&lingua=${lingua}`);
  await pg.evaluate((c) => { localStorage.setItem('pedalada.ciclista', JSON.stringify(c)); }, cic);
  await pg.reload();
  await pg.click('#bt-demo');
  await pg.waitForFunction(() => window.Pedalada.estado.bicicleta);
  await pg.evaluate((id) => window.Pedalada.comecar(id), circ);
  await pg.waitForFunction(() => window.Pedalada.estado.volta);
  await pg.evaluate(([m, cam]) => { const e = window.Pedalada.estado; Object.defineProperty(e.volta, 'distancia', { configurable: true, get: () => m, set() {} }); e.camara = cam; }, [m, cam]);
  // a imagem só aparece depois de os gráficos novos carregarem
  await pg.waitForFunction(() => getComputedStyle(document.getElementById('cena')).opacity === '1', null, { timeout: 120000 });
  await pg.waitForTimeout(9000);
  // com o 3D em software os relógios atrasam-se e o painel mostrava 0 W / 0 rpm: dá à bicicleta de demonstração uns segundos de pedalada antes da captura
  await pg.evaluate(() => { const d = window.Pedalada.estado.demo; if (d) for (let i = 0; i < 12; i++) (d._passoPassadeira && d.opcoes.passadeira ? d._passoPassadeira() : d._passo());
    const v = window.Pedalada.estado.volta; if (!v.caminhada && !v.corrida && v.velocidade < 3) v.velocidade = 3.1; });
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: ficheiro, timeout: 180000 });
  console.log(ficheiro);
}
// uma pasta por língua da ficha, com as capturas na língua da app
const APP = { 'pt-PT': 'pt', 'pt-BR': 'pt-BR', 'en-US': 'en', 'fr-FR': 'fr', 'es-ES': 'es', 'de-DE': 'de' };
const SO = process.env.LOJAS ? process.env.LOJAS.split(',') : null;
for (const loja of Object.keys(F).filter((l) => !SO || SO.includes(l))) {
  lingua = APP[loja];
  fs.mkdirSync(join(aqui, loja), { recursive: true });
  const tel = await browser.newPage({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5 });
  await tel.goto(base + '?lingua=' + lingua); await tel.waitForTimeout(5000);
  await tel.screenshot({ path: join(aqui, loja, 'captura-0-circuitos.png'), timeout: 180000 });
  // a lista com o separador de BTT escolhido
  await tel.evaluate(() => { const t = document.querySelector('#tipo-circuitos'); t.querySelector('[data-tipo="btt"]').click(); t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); }); await tel.waitForTimeout(2500);
  await tel.screenshot({ path: join(aqui, loja, 'captura-7-circuitos-btt.png'), timeout: 180000 });
  await tel.evaluate(() => { document.querySelector('#tipo-circuitos [data-tipo="estrada"]').click(); window.scrollTo(0, 0); });
  if (process.env.SO_LISTAS) { await tel.close(); continue; }
  for (const c of CENAS) await cena(tel, c, join(aqui, loja, `captura-${c[0]}.png`));
  await tel.close();
}
if (process.env.SEM_GRAFICO) { await browser.close(); srv.close(); process.exit(0); }
lingua = 'pt';
// fundo do gráfico de destaque: uma vista larga, sem painel
const largo = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await cena(largo, ['fundo', 'sintra', 2600, 1, 'bici', CENAS[0][5]], join(aqui, 'fundo-tmp.png'));
await largo.addStyleTag({ content: '#ecra-pedalar > :not(canvas) { display: none !important; }' });
await largo.waitForTimeout(2500);
await largo.screenshot({ path: join(aqui, 'fundo-tmp.png') });
const fundo = fs.readFileSync(join(aqui, 'fundo-tmp.png')).toString('base64');
fs.unlinkSync(join(aqui, 'fundo-tmp.png'));
const icone = fs.readFileSync(join(raiz, 'pedalada', 'icone.svg'), 'utf8');
for (const [lingua, f] of Object.entries(F)) {
  await largo.setContent(`<body style="margin:0;width:1024px;height:500px;overflow:hidden;font-family:system-ui,sans-serif;background:url(data:image/png;base64,${fundo}) center/cover">
    <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(14,10,26,.9) 0%,rgba(14,10,26,.62) 45%,rgba(14,10,26,0) 78%)"></div>
    <div style="position:absolute;left:56px;top:96px;width:560px;color:#fff">
      <div style="display:flex;align-items:center;gap:22px"><div style="width:112px;height:112px;border-radius:26px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.5)">${icone}</div>
      <div style="font-size:84px;font-weight:800;letter-spacing:-2px">Pedalada</div></div>
      <div style="margin-top:34px;font-size:35px;line-height:1.22;font-weight:600;color:#ffd08a">${f.grafico}</div>
    </div></body>`);
  await largo.waitForTimeout(400);
  await largo.screenshot({ path: join(aqui, lingua, 'grafico-destaque-1024x500.png') });
}
// ícone 512 (quadrado inteiro: a Play Store arredonda os cantos)
await largo.setViewportSize({ width: 512, height: 512 });
await largo.setContent(`<body style="margin:0">${icone.replace('rx="112"', 'rx="0"')}</body>`);
await largo.screenshot({ path: join(aqui, 'icone-512.png') });
await browser.close(); srv.close();
