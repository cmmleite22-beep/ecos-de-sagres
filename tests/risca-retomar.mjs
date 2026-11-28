// Risca e Arrisca — um jogador que sai a meio e volta a ligar-se à TV não deita a partida abaixo.
//  A) o comando junta-se à sessão Cast que já existe, em vez de pedir uma nova (que faria o Chrome relançar a app na TV);
//  B) se a app da TV for mesmo reaberta a meio, a partida guardada volta com os mesmos jogadores, pontos e ronda.
// Uso: npm start  &&  node tests/risca-retomar.mjs      (BASE=http://localhost:8080 por omissão)
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const b = await chromium.launch();
const errs = [];
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- A) comando com uma sessão Cast já aberta ----------
// SDK Cast falso: há uma sessão ligada à TV (a que ficou do jogo anterior).
const FAKE_CAST = `
window.__cast = { requests: 0, sent: [] };
const SessionState = { SESSION_STARTED: 'SESSION_STARTED', SESSION_RESUMED: 'SESSION_RESUMED', SESSION_ENDED: 'SESSION_ENDED' };
const sessao = {
  getSessionState: () => 'SESSION_STARTED',
  addMessageListener(ns, fn) { window.__cast.listener = fn; },
  sendMessage(ns, m) { window.__cast.sent.push(m); return Promise.resolve(); },
};
const ctx = {
  setOptions() {}, addEventListener() {},
  getCastState: () => 'CONNECTED',
  getCurrentSession: () => sessao,
  requestSession() { window.__cast.requests++; return Promise.resolve(); },
};
window.chrome = window.chrome || {}; window.chrome.cast = { AutoJoinPolicy: { ORIGIN_SCOPED: 'origin_scoped' } };
window.cast = { framework: { CastContext: { getInstance: () => ctx }, CastState: { NO_DEVICES_AVAILABLE: 'NO_DEVICES_AVAILABLE', CONNECTED: 'CONNECTED' },
  CastContextEventType: { CAST_STATE_CHANGED: 'a', SESSION_STATE_CHANGED: 'b' }, SessionState } };
window.__onGCastApiAvailable && window.__onGCastApiAvailable(true);
`;
{
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-PT' });
  await ctx.route(/cast_sender\.js/, (r) => r.fulfill({ contentType: 'application/javascript', body: FAKE_CAST }));
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push('PH ' + e.message));
  await ph.goto(`${BASE}/risca/comando/?tv=1`);
  await ph.waitForFunction(() => window.__cast && window.__cast.sent.some((m) => m.t === 'join'), null, { timeout: 10000 });
  ok(true, 'ao reabrir o comando com a sessão Cast ainda aberta, volta a entrar sozinho');
  await ph.evaluate(() => window.__cast.listener('ns', JSON.stringify({ t: 'welcome', id: 'c_1', name: 'Ana', color: '#e23b3b' })));
  const antes = await ph.evaluate(() => window.__cast.sent.length);
  await ph.evaluate(() => document.querySelector('#btn-cast').click()); // como se voltasse ao ecrã de entrar e tocasse na TV
  await wait(300);
  const r = await ph.evaluate(() => ({ req: window.__cast.requests, n: window.__cast.sent.length, last: window.__cast.sent.at(-1) }));
  ok(r.req === 0, 'tocar em «Ligar à TV» não pede uma sessão nova (a app na TV não é relançada)');
  ok(r.n > antes && r.last.t === 'join' && r.last.key, 'em vez disso volta a pedir para entrar com a mesma chave');
  await ctx.close();
}

// ---------- B) a TV reinicia a meio da partida ----------
const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/risca/tv/`);
await tv.evaluate(() => sessionStorage.removeItem('risca.partida'));
await tv.reload();
await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);

const phones = {};
for (const name of ['Ana', 'Bruno', 'Carla']) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-PT' });
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push('PH ' + e.message));
  await ph.goto(`${BASE}/risca/comando/?room=${code}`);
  await ph.fill('#name', name);
  await ph.click('#btn-join');
  await ph.waitForSelector('#s-lobby:not(.hidden)', { timeout: 10000 });
  phones[name] = ph;
}
await phones.Ana.click('#btn-start');
await tv.waitForFunction(() => __risca.phase === 'choose', null, { timeout: 15000 });
// a meio: a Ana já tem pontos, estamos na ronda 2 e o Bruno está a escolher a palavra
const antes = await tv.evaluate(() => {
  const j = __risca, by = (n) => j.list.find((p) => p.name === n);
  by('Ana').score = 230; by('Carla').score = 95; j.round = 2;
  j.turn.drawer = by('Bruno').id; j.queue = [by('Carla').id];
  j.setPhase('choose', 15);
  return { keys: j.list.map((p) => [p.name, p.key]) };
});
ok(await tv.evaluate(() => !!sessionStorage.getItem('risca.partida')), 'a TV guarda a partida em curso');

await tv.reload(); // a app da TV é reaberta
await tv.waitForFunction(() => window.__risca, null, { timeout: 30000 });
const rest = await tv.evaluate(() => ({ phase: __risca.phase, retomar: !!__risca.retomar, players: __risca.list.map((p) => [p.name, p.score, p.online]) }));
ok(rest.retomar && rest.players.length === 3 && rest.players.every((p) => !p[2]), 'depois de reabrir, a TV lembra-se dos 3 jogadores e espera por eles');
ok(rest.players.find((p) => p[0] === 'Ana')[1] === 230, 'os pontos foram guardados');

// os telemóveis voltam a entrar (no Chromecast é o mesmo canal; aqui simula-se a entrada com a chave de cada um)
for (const [i, [name, key]] of antes.keys.entries()) {
  await tv.evaluate(([id, name, key]) => __risca.join(id, name, key), ['x' + i, name, key]);
  if (i === 0) {
    await wait(400);
    ok(await tv.evaluate(() => __risca.phase === 'lobby' && !!__risca.retomar), 'com um só jogador de volta ainda espera');
  }
}
await tv.waitForFunction(() => __risca.phase === 'choose', null, { timeout: 5000 });
const fim = await tv.evaluate(() => {
  const j = __risca;
  return { round: j.round, drawer: j.players.get(j.turn.drawer)?.name, players: j.list.map((p) => [p.name, p.score, p.online]), names: j.list.length };
});
ok(fim.names === 3 && fim.players.every((p) => p[2]), 'todos voltam com o mesmo lugar (sem jogadores repetidos)');
ok(fim.players.find((p) => p[0] === 'Ana')[1] === 230 && fim.players.find((p) => p[0] === 'Carla')[1] === 95, 'cada um mantém os pontos');
ok(fim.round === 2 && fim.drawer === 'Bruno', 'a partida continua na ronda 2, na vez do Bruno');

// acabar a partida apaga o que foi guardado
await tv.evaluate(() => __risca.toLobby());
ok(await tv.evaluate(() => !sessionStorage.getItem('risca.partida')), 'voltar à sala de espera apaga a partida guardada');

ok(!errs.length, 'sem erros de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
