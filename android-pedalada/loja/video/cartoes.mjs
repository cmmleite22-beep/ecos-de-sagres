import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../tests/x.js', import.meta.url))('playwright');
const icone = 'data:image/svg+xml;base64,' + fs.readFileSync(new URL('../../../public/pedalada/icone.svg', import.meta.url)).toString('base64');
const b = await chromium.launch();
const css = `body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:radial-gradient(120% 90% at 50% 0%,#3a2440 0%,#14111f 60%);color:#f1ecf7;font-family:system-ui,sans-serif;padding:0 8vw;box-sizing:border-box}img{width:20vmin;border-radius:22%;box-shadow:0 10px 40px rgba(0,0,0,.5)}h1{font-size:9vmin;margin:3vmin 0 1vmin;color:#ffc46b}p{font-size:4.4vmin;line-height:1.3;margin:1.2vmin 0}small{font-size:3.2vmin;color:#b9b0c9;display:block;margin-top:3vmin;line-height:1.35}`;
async function cartao(ficheiro, w, h, html) {
  const pg = await b.newPage({ viewport: { width: w / 2, height: h / 2 }, deviceScaleFactor: 2 });
  await pg.setContent(`<style>${css}</style><img src="${icone}">${html}`);
  await pg.screenshot({ path: ficheiro }); await pg.close();
}
await cartao('c-decl-1.png', 720, 1280, '<h1>Pedalada</h1><p>Foreground service<br><b>connectedDevice</b></p><small>pt.pedalada.app<br><br>Simulated screen recording of the app’s own interface, running with the built-in demo bike instead of a real Bluetooth bike.</small>');
await cartao('c-decl-2.png', 720, 1280, '<h1>Why it is needed</h1><p>A workout lasts 20 to 90 minutes and the phone screen is usually locked or showing another app.</p><small>Without the foreground service, Android suspends the app: the Bluetooth link to the bike drops, the resistance stops following the road, and the TV (Chromecast) stops receiving the ride.<br><br>The service starts only when a workout starts and stops when the user taps End.</small>');
await cartao('c-promo-1.png', 1920, 1080, '<h1>Pedalada</h1><p>Turn your exercise bike or treadmill<br>into a ride through Portugal</p>');
await cartao('c-promo-2.png', 1920, 1080, '<h1>Pedalada</h1><p>On your phone, or on your TV with Chromecast</p><small>Your first 3 workouts are free. One payment unlocks everything, no subscription.</small>');
await cartao('c-promo-btt.png', 1920, 1080, '<h1>New</h1><p>5 mountain-bike trails<br>Lousã · Gerês · Arrábida · Montado · Madeira</p>');
await b.close();
