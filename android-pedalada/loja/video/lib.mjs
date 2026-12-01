import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import fs from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
import { dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
export const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { chromium } = createRequire(join(repo, 'tests', 'x.js'))('playwright');
const raiz = join(repo, 'public');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.png': 'image/png' };
const srv = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = p.startsWith('/vendor/addons/') ? join(repo, 'node_modules/three/examples/jsm', p.slice(15)) : p.startsWith('/vendor/') ? join(repo, 'node_modules/three/build', p.slice(8)) : join(raiz, p.endsWith('/') ? p + 'index.html' : p);
    const dados = await readFile(f); res.writeHead(200, { 'content-type': tipos[extname(f)] || 'application/octet-stream' }); res.end(dados);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
export const base = `http://127.0.0.1:${srv.address().port}/pedalada/`;
export const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
export const FPS = Number(process.env.FPS) || 24;
// grava um clipe: devolve {pg, frames(n), toque(seletor)}
export async function clipe(pasta, viewport, dsf, init) {
  fs.rmSync(pasta, { recursive: true, force: true }); fs.mkdirSync(pasta, { recursive: true });
  const pg = await browser.newPage({ viewport, deviceScaleFactor: dsf, locale: 'en-GB' });
  pg.on('pageerror', (e) => console.log('ERRO', e.message));
  if (init) await pg.addInitScript(init);
  // marca de toque, para se ver onde o dedo carrega
  await pg.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div'); d.id = '__dedo';
      d.style.cssText = 'position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid #fff;z-index:99999;pointer-events:none;display:none';
      document.body.appendChild(d);
    });
  });
  await pg.clock.install({ time: new Date('2026-11-29T10:00:00') });
  await pg.clock.pauseAt(new Date('2026-11-29T10:00:01'));
  let n = 0;
  const frames = async (q) => { for (let i = 0; i < q; i++) { await pg.clock.fastForward(1000 / FPS); await pg.screenshot({ path: join(pasta, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 }); } };
  const seg = (s) => frames(Math.round(s * FPS));
  const toque = async (sel) => {
    const b = await pg.locator(sel).first().boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await pg.evaluate(([x, y]) => { const d = document.getElementById('__dedo'); d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.display = 'block'; }, [x, y]);
    await frames(8);
    await pg.mouse.click(x, y);
    await frames(3);
    await pg.evaluate(() => { document.getElementById('__dedo').style.display = 'none'; });
  };
  const rolarPara = async (sel, dur = 1) => {
    const q = Math.round(dur * FPS);
    const delta = await pg.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.top + r.height / 2 - innerHeight / 2; }, sel);
    for (let i = 1; i <= q; i++) {
      await pg.evaluate((d) => { const e = document.getElementById('ecra-inicio'); const c = e && e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflowY !== 'visible' ? e : document.scrollingElement; c.scrollTop += d; }, delta / q);
      await frames(1);
    }
  };
  const legenda = async (txt) => pg.evaluate((txt) => {
    let d = document.getElementById('__legenda');
    if (!d) { d = document.createElement('div'); d.id = '__legenda'; d.style.cssText = 'position:fixed;left:0;right:0;top:0;padding:10px 14px;background:#ffd24a;color:#1a1200;font:700 15px/1.3 system-ui,sans-serif;z-index:99998;text-align:center;box-shadow:0 3px 12px rgba(0,0,0,.5)'; document.body.appendChild(d); }
    d.style.display = txt ? 'block' : 'none'; d.textContent = txt || '';
  }, txt);
  return { pg, frames, seg, toque, rolarPara, legenda, n: () => n };
}
