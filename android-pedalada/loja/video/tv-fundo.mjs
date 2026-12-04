// Fundo da cena da TV no vídeo de promoção: televisor (com o ecrã por preencher) e telemóvel ao lado.
// Uso: node tv-fundo.mjs <captura do telemóvel> → tv-fundo.png (1920×1080). Depois:
// ffmpeg -loop 1 -i tv-fundo.png -framerate 24 -i f-tv/%05d.jpg -filter_complex "[1]scale=1180:664[t];[0][t]overlay=110:236:shortest=1" ...
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../tests/x.js', import.meta.url))('playwright');
const tel = 'data:image/png;base64,' + fs.readFileSync(process.argv[2]).toString('base64');
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await pg.setContent(`<body style="margin:0;width:1920px;height:1080px;overflow:hidden;font-family:system-ui,sans-serif;background:radial-gradient(120% 90% at 30% 0%,#3a2440 0%,#14111f 62%);color:#fff">
  <div style="position:absolute;left:0;right:0;top:46px;text-align:center">
    <div style="display:inline-block;padding:16px 40px;border-radius:24px;background:rgba(10,12,22,.78);border:1px solid rgba(255,196,107,.6);font:800 48px/1.2 system-ui">Cast the ride to your TV with Chromecast</div>
    <div style="margin-top:14px;font:600 30px/1.3 system-ui;color:#ffc46b">Big 3D on the TV, controls on your phone</div>
  </div>
  <div style="position:absolute;left:94px;top:220px;width:1180px;height:664px;padding:16px;background:#050608;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 0 0 2px #23262d"></div>
  <div style="position:absolute;left:574px;top:916px;width:240px;height:14px;background:#0b0c10;border-radius:4px"></div>
  <div style="position:absolute;left:474px;top:928px;width:440px;height:16px;background:#14161b;border-radius:10px"></div>
  <div style="position:absolute;left:1390px;top:236px;width:436px;height:776px;padding:14px;background:#050608;border-radius:56px;box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 0 0 2px #2a2d35">
    <img src="${tel}" style="width:436px;height:776px;border-radius:44px;object-fit:cover;display:block"></div>
  <svg style="position:absolute;left:1296px;top:520px" width="80" height="80" viewBox="0 0 24 24" fill="#ffc46b"><path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>
</body>`);
await pg.screenshot({ path: 'tv-fundo.png' });
await b.close();
