// Vídeo de promoção para a ficha da loja: cenas da app em paisagem, com legendas.
import { clipe, base, browser, FPS } from './lib.mjs';
const V = { width: 960, height: 540 };
const legenda = (pg, txt) => pg.evaluate((txt) => {
  let d = document.getElementById('__leg');
  if (!d) { d = document.createElement('div'); d.id = '__leg'; d.style.cssText = 'position:fixed;left:50%;top:22px;transform:translateX(-50%);max-width:80%;padding:10px 22px;border-radius:16px;background:rgba(10,12,22,.78);color:#fff;font:800 24px/1.25 system-ui,sans-serif;z-index:99998;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.45);border:1px solid rgba(255,196,107,.6)'; document.body.appendChild(d); }
  d.textContent = txt;
}, txt);
const CENAS = [
  ['1', 'sete-cidades', 2600, 0, 'bici', { tipo: 'mulher', camisola: '#e63946', pele: '#e8b896', cabelo: '#3a2a1c' }, 'Connect your bike over Bluetooth and ride real routes in 3D', 6],
  ['2', 'torre', 9000, 1, 'bici', { tipo: 'homem', camisola: '#1e88e5', pele: '#c98e62', cabelo: '#1a1410' }, 'The road sets the resistance: harder uphill, easier downhill', 6],
  ['3', 'douro', 900, 2, 'bici', { tipo: 'homem', camisola: '#1e88e5', pele: '#c98e62', cabelo: '#1a1410' }, 'Vineyards, mountains, islands: pick a route and a camera', 5],
  ['4', 'marginal', 700, 0, 'corrida', { tipo: 'homem', camisola: '#ff8f00', pele: '#a5714a', cabelo: '#1a1410' }, 'Got a treadmill? Run or walk along the coast', 6],
];
const so = process.argv[2];
for (const [nome, circ, m, cam, atividade, cic, txt, dur] of CENAS) {
  if (so && so !== nome) continue;
  const c = await clipe('f-promo-' + nome, V, 2, `localStorage.setItem('pedalada.ciclista', ${JSON.stringify(JSON.stringify(cic))});`);
  const pg = c.pg;
  await pg.goto(base + `?qualidade=media&atividade=${atividade}&lingua=en&esconder=1`);
  for (let i = 0; i < 5; i++) await pg.clock.fastForward(100);
  await pg.click('#bt-demo');
  for (let i = 0; i < 5; i++) await pg.clock.fastForward(100);
  await pg.evaluate((id) => window.Pedalada.comecar(id), circ);
  for (let i = 0; i < 30; i++) { await pg.clock.fastForward(100); await pg.waitForTimeout(150); }
  await pg.evaluate(([m, cam]) => { const e = window.Pedalada.estado; e.volta.distancia = m; e.camara = cam; }, [m, cam]);
  for (let i = 0; i < 120; i++) await pg.clock.fastForward(100); // ganha velocidade e esconde os botões do lado
  await legenda(pg, txt);
  const t = Date.now();
  await c.seg(dur);
  console.log(nome, 'ms/frame', Math.round((Date.now() - t) / (dur * FPS)));
  await pg.close();
}
await browser.close(); process.exit(0);
