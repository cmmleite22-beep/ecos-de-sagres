// Cena da TV para o vídeo de promoção: grava a página da TV (receiver Chromecast) a receber mensagens
// como as do telemóvel, com a equipa chamada. As imagens ficam em f-tv/ e são depois postas dentro de
// um televisor, ao lado do telemóvel, por tv-compor.py.
import { clipe, base, browser, FPS } from './lib.mjs';
const SEG = Number(process.env.SEG || 6);
const c = await clipe('f-tv', { width: 1280, height: 720 }, 1);
const pg = c.pg;
await pg.goto(base + 'tv/?qualidade=media&lingua=en');
await pg.evaluate((fps) => { window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 1000 / fps); }, FPS);
for (let i = 0; i < 20; i++) { await pg.clock.fastForward(100); await pg.waitForTimeout(100); }
await pg.evaluate(() => {
  const C = window.Pedalada.Circuitos, info = C.lista.find((x) => x.id === 'sintra');
  window.__tvSink({ t: 'circuito', lingua: 'en', info, ciclista: { tipo: 'mulher', camisola: '#e63946', pele: '#e8b896', cabelo: '#3a2a1c' } });
  window.__d = 2600;
  window.__est = () => window.__tvSink({ t: 'estado', d: window.__d, v: 8.2, cad: 86, pot: 196, inc: 3.4, tempo: 640, subida: 92, fc: 0, pausa: false, pe: false, enc: false, lat: 0, kcal: 131, cam: 0, pn: 0, res: '7', resU: 'level', eq: [2, 8.2] });
  window.__est();
  setInterval(() => { window.__d += 8.2 * 0.25; window.__est(); }, 250);
});
for (let i = 0; i < 400; i++) { if (await pg.evaluate(() => document.getElementById('cena').style.opacity === '1' && !document.body.classList.contains('preparar'))) break; await pg.clock.fastForward(50); await pg.waitForTimeout(250); }
for (let i = 0; i < 40; i++) await pg.clock.fastForward(100);
console.log('tv carregada');
await c.seg(SEG);
await browser.close(); process.exit(0);
