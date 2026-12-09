// Ferramentas comuns aos testes de ponta a ponta da TV e do comando web, com browsers reais (Playwright) contra os emuladores do
// Firebase (Auth, Firestore e as funções verdadeiras do servidor). O anfitrião é um cliente Firebase a
// fazer o que a app Android faz: cria a sala e pede o convite da TV. Só o transporte Cast fica de fora:
// o convite chega à TV pelo endereço, porque um Chromecast não corre aqui.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const PUBLIC = new URL('../../public/', import.meta.url).pathname;
export const SHOTS = process.env.OUVAI_SHOTS || new URL('../shots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const PORT = 5055;
export const BASE = `http://localhost:${PORT}/ouvai`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.json': 'application/json' };

const server = createServer((req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, BASE).pathname));
  let file = join(PUBLIC, path);
  if (!file.startsWith(PUBLIC)) { res.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(PORT, r));

// ---------- clientes Firebase (anfitrião e jogadores extra), como a app Android ----------
const apps = [];
export async function client(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-ouvai', appId: 'demo' }, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const fns = getFunctions(app, 'europe-west1');
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  await signInAnonymously(auth);
  const uid = auth.currentUser.uid;
  // como um telemóvel ligado, dá sinal de vida (lastSeen) enquanto estiver numa sala; stopBeat() simula o telemóvel desligado
  let beatTimer = null;
  const beatIn = (sessionId) => {
    if (beatTimer) clearInterval(beatTimer);
    const beat = () => setLastSeen(sessionId, uid, Date.now()).catch(() => undefined);
    void beat();
    beatTimer = setInterval(beat, 8000);
    beatTimer.unref();
  };
  return {
    uid,
    stopBeat: () => { if (beatTimer) clearInterval(beatTimer); beatTimer = null; },
    call: async (fn, data) => {
      const res = (await httpsCallable(fns, fn)(data)).data;
      if ((fn === 'ovrCreateRoom' || fn === 'ovrJoinRoom') && res && res.sessionId) beatIn(res.sessionId);
      return res;
    },
    reason: async (fn, data) => { try { await httpsCallable(fns, fn)(data); return 'ok'; } catch (e) { return e.details?.reason ?? e.code; } },
  };
}

let passed = 0;
export async function step(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); } catch (e) { console.error(`  ✗ ${name}`); throw e; }
}

// o som da TV é medido nos testes: o browser de teste não exige um toque antes de deixar tocar
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
export const errors = [];
export async function page(options, label) {
  const ctx = await browser.newContext(options);
  // nos testes não há Internet: o SDK da Google para a TV não é pedido (fora de um Chromecast também não arranca)
  await ctx.route(/gstatic\.com/, (r) => r.abort());
  const p = await ctx.newPage();
  if (process.env.DEBUG_E2E) { p.on('console', (m) => console.log(label, m.type(), m.text())); p.on('requestfailed', (r) => console.log(label, 'FAILED', r.url(), r.failure()?.errorText)); }
  p.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  // pedidos recusados pelo servidor (PIN errado, sala cheia) aparecem na consola do browser e são esperados
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|gstatic|net::/.test(m.text())) errors.push(`${label}: ${m.text()}`); });
  return p;
}
// Por omissão os testes pedem «menos movimento», como um utilizador pode pedir ao sistema: os ecrãs ficam logo no
// estado final e as verificações não dependem do momento da animação. As animações têm o seu próprio teste (e2e-fx).
export const TV = { viewport: { width: 1920, height: 1080 }, locale: 'en-US', reducedMotion: 'reduce' };
export const phone = (locale) => ({ ...devices['iPhone 13'], locale, reducedMotion: 'reduce' });
export const TV_LIVE = { ...TV, reducedMotion: 'no-preference' };
export const phoneLive = (locale) => ({ ...phone(locale), reducedMotion: 'no-preference' });
export const shot = async (p, name) => { await p.waitForTimeout(700); return p.screenshot({ path: join(SHOTS, `${name}.png`) }); };


/** Muda o último sinal de um jogador (com a credencial de dono do emulador): o mesmo que um telemóvel que dá sinal, ou que deixou de dar. */
export async function setLastSeen(sessionId, uid, ms) {
  const url = `http://127.0.0.1:8080/v1/projects/demo-ouvai/databases/(default)/documents/ovr_sessions/${sessionId}/players/${uid}?updateMask.fieldPaths=lastSeen&currentDocument.exists=true`;
  const res = await fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { lastSeen: { timestampValue: new Date(ms).toISOString() } } }) });
  if (!res.ok && res.status !== 404) throw new Error(`setLastSeen: ${res.status}`);
}

/** Lê um documento que as regras escondem de toda a gente (só possível no emulador, com a credencial de dono). */
export async function secretDoc(path) {
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-ouvai/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } });
  if (!res.ok) throw new Error(`secretDoc ${path}: ${res.status}`);
  const plain = (v) => 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : 'stringValue' in v ? v.stringValue
    : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain)
    : 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)])) : null;
  return plain({ mapValue: await res.json() });
}

export async function finish() {
  await browser.close();
  await Promise.all(apps.map((a) => deleteApp(a)));
  server.close();
}

export function done() {
  assert.deepEqual(errors, [], 'sem erros de JavaScript nas páginas');
  console.log(`\n${passed} passos passaram. Capturas em ${SHOTS}`);
}

/** Jogadores de uma sala (uid, nome, pontos), lidos com a credencial de dono do emulador. */
export async function playersOf(sessionId) {
  const res = await fetch(`http://127.0.0.1:8080/v1/projects/demo-ouvai/databases/(default)/documents/ovr_sessions/${sessionId}/players?pageSize=50`, { headers: { Authorization: 'Bearer owner' } });
  if (!res.ok) throw new Error(`playersOf: ${res.status}`);
  return ((await res.json()).documents || []).map((d) => ({
    uid: d.name.split('/').pop(), name: d.fields.name.stringValue, score: Number(d.fields.score?.integerValue ?? 0),
  }));
}
