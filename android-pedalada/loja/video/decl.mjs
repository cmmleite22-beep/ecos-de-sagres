// Vídeo para a declaração de serviço em primeiro plano (connectedDevice): a app num ecrã de telemóvel simulado.
import { clipe, base, browser } from './lib.mjs';
const c = await clipe('f-decl', { width: 360, height: 640 }, 2);
await c.pg.goto(base + '?qualidade=media&lingua=en');
await c.seg(0.6);
await c.legenda('Pedalada connects to an exercise bike or treadmill over Bluetooth (FTMS). This demo uses the built-in demo bike.');
await c.seg(4);
await c.toque('#bt-demo');
await c.seg(2);
await c.legenda('The user picks a route. This starts the workout.');
await c.rolarPara('.circuito[data-id="sete-cidades"]', 1.2);
await c.seg(1.5);
await c.toque('.circuito[data-id="sete-cidades"]');
await c.seg(1);
await c.legenda('Workout running: the app starts a foreground service (connectedDevice) and shows the notification “Workout in progress”.');
await c.seg(8);
await c.legenda('The service keeps the Bluetooth link to the bike: the app reads speed, cadence and power and sends the road gradient as resistance.');
await c.seg(8);
await c.legenda('It also keeps streaming the ride to the TV (Chromecast) when the phone screen is locked or the app is in the background.');
await c.seg(8);
await c.legenda('The user taps End: the workout is saved, the service stops and the notification is removed.');
await c.seg(2.5);
await c.pg.mouse.click(180, 300); // faz voltar os botões do lado, se estiverem escondidos
await c.seg(0.6);
await c.toque('#bt-terminar');
await c.seg(5);
console.log('feito', c.n());
await browser.close(); process.exit(0);
