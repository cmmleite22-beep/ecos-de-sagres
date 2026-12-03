// Vídeo de promoção para a ficha da loja: cenas da app em paisagem, com legendas.
import { clipe, base, browser, FPS } from './lib.mjs';
const V = { width: 1280, height: 720 }; // em software, 1080p demorava ~30 s por imagem
const legenda = (pg, txt) => pg.evaluate((txt) => {
  let d = document.getElementById('__leg');
  if (!d) { d = document.createElement('div'); d.id = '__leg'; d.style.cssText = 'position:fixed;left:50%;top:28px;transform:translateX(-50%);max-width:80%;padding:13px 30px;border-radius:20px;background:rgba(10,12,22,.78);color:#fff;font:800 32px/1.25 system-ui,sans-serif;z-index:99998;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.45);border:1px solid rgba(255,196,107,.6)'; document.body.appendChild(d); }
  d.textContent = txt;
}, txt);
const M = { tipo: 'mulher', camisola: '#e63946', pele: '#e8b896', cabelo: '#3a2a1c' }, H = { tipo: 'homem', camisola: '#1e88e5', pele: '#c98e62', cabelo: '#1a1410' };
const CENAS = [
  ['1', 'sintra', 2600, 0, 'bici', M, 'Connect your bike over Bluetooth and ride real routes in 3D', 4],
  ['2', 'torre', 9000, 1, 'bici', H, 'The road sets the resistance: harder uphill, easier downhill', 4],
  // trilhos de BTT (dezembro de 2026)
  ['3', 'geres', 700, 0, 'bici', { tipo: 'homem', camisola: '#2e7d32', pele: '#e8b896', cabelo: '#5a3a20' }, 'New: mountain-bike trails. Roman road in Gerês', 4],
  ['4', 'levadas', 300, 0, 'bici', { tipo: 'mulher', camisola: '#fdd835', pele: '#c98e62', cabelo: '#1a1410' }, 'Ride along the levadas of Madeira', 4],
  ['5', 'monsanto', 3925, 0, 'bici', H, 'Wooden bridges, rocks and roots in Lousã', 4],
  ['6', 'arrabida', 1720, 1, 'bici', M, 'Limestone cliffs and rocky descents in Arrábida', 4],
  ['7', 'montado', 2015, 0, 'bici', { tipo: 'mulher', camisola: '#8e24aa', pele: '#a5714a', cabelo: '#1a1410' }, 'Splash through fords among the cork oaks', 4],
  ['8', 'marginal', 700, 0, 'corrida', { tipo: 'homem', camisola: '#ff8f00', pele: '#a5714a', cabelo: '#1a1410' }, 'Got a treadmill? Run or walk along the coast', 4],
];
const so = process.argv[2];
for (const [nome, circ, m, cam, atividade, cic, txt, dur] of CENAS) {
  if (so && so !== nome) continue;
  const c = await clipe('f-promo-' + nome, V, 1, `localStorage.setItem('pedalada.ciclista', ${JSON.stringify(JSON.stringify(cic))});`);
  const pg = c.pg;
  await pg.goto(base + `?qualidade=${process.env.QUALIDADE || 'alta'}&atividade=${atividade}&lingua=en&esconder=1`);
  // um desenho por imagem do vídeo: com o relógio falso, o requestAnimationFrame desenhava 60 vezes por segundo de vídeo
  await pg.evaluate((fps) => { window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 1000 / fps); }, FPS);
  for (let i = 0; i < 5; i++) await pg.clock.fastForward(100);
  await pg.click('#bt-demo');
  for (let i = 0; i < 5; i++) await pg.clock.fastForward(100);
  await pg.evaluate((id) => window.Pedalada.comecar(id), circ);
  for (let i = 0; i < 30; i++) { await pg.clock.fastForward(100); await pg.waitForTimeout(150) }
  // a imagem só aparece quando os gráficos novos estão carregados: o relógio avança aos poucos enquanto se espera
  for (let i = 0; i < 300; i++) { if (await pg.evaluate(() => document.getElementById('cena').style.opacity === '1')) break; await pg.clock.fastForward(50); await pg.waitForTimeout(250) }
  await pg.evaluate(([m, cam]) => { const e = window.Pedalada.estado; e.volta.distancia = m; e.camara = cam; }, [m, cam]);
  for (let i = 0; i < 50; i++) await pg.clock.fastForward(100); // ganha velocidade e esconde os botões do lado
  await legenda(pg, txt);
  console.log(nome, 'carregado');
  const t = Date.now();
  await c.seg(dur);
  console.log(nome, 'ms/frame', Math.round((Date.now() - t) / (dur * FPS)));
  await pg.close();
}
await browser.close(); process.exit(0);
