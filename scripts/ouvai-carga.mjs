// Ou Vai, Ou Racha: medição no servidor verdadeiro (funções em europe-west1 e Firestore do projeto risca-e-arrisca).
// 10 jogadores anónimos entram numa sala, começam um jogo de quiz e respondem todos AO MESMO TEMPO à 1.ª pergunta.
// Mede o tempo de cada resposta e confirma que o servidor aceitou as 10 e revelou a ronda uma vez só.
// No fim todos saem; a sala de teste apaga-se sozinha com a limpeza das 12 horas. Só usa a configuração pública.
// Uso: node scripts/ouvai-carga.mjs   (corre no GitHub Actions: o contentor do Claude não chega a cloudfunctions.net)
import { readFileSync } from 'node:fs';

const cfgText = readFileSync(new URL('../public/ouvai/config.js', import.meta.url), 'utf8');
const apiKey = /apiKey:\s*'([^']+)'/.exec(cfgText)[1];
const projectId = /projectId:\s*'([^']+)'/.exec(cfgText)[1];
const REFERER = 'https://risca-e-arrisca.web.app/ouvai/entrar/'; // a chave pública pode estar limitada às páginas do jogo
const FN = (name) => `https://europe-west1-${projectId}.cloudfunctions.net/${name}`;
const N = 10;

async function signUp() {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Referer: REFERER }, body: JSON.stringify({ returnSecureToken: true }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`signUp: ${r.status} ${JSON.stringify(j)}`);
  return { token: j.idToken, uid: j.localId };
}

async function call(user, name, data) {
  const t0 = performance.now();
  const r = await fetch(FN(name), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}`, Referer: REFERER }, body: JSON.stringify({ data }),
  });
  const j = await r.json().catch(() => ({}));
  const ms = performance.now() - t0;
  if (!r.ok || j.error) return { ok: false, ms, reason: j.error?.details?.reason ?? j.error?.message ?? r.status };
  return { ok: true, ms, result: j.result };
}

async function readSession(user, sessionId) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/ovr_sessions/${sessionId}`, {
    headers: { Authorization: `Bearer ${user.token}`, Referer: REFERER },
  });
  return r.json();
}
const field = (doc, path) => path.split('.').reduce((v, k) => (v?.mapValue?.fields ?? v?.fields ?? {})[k], doc);
const val = (v) => v?.stringValue ?? (v?.integerValue !== undefined ? Number(v.integerValue) : v?.doubleValue);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stats = (xs) => { const s = xs.slice().sort((a, b) => a - b); return { min: s[0], med: s[Math.floor(s.length / 2)], p90: s[Math.floor(s.length * 0.9) - 1] ?? s[s.length - 1], max: s[s.length - 1] }; };
const fmt = (o) => Object.entries(o).map(([k, v]) => `${k} ${Math.round(v)} ms`).join(', ');

const users = await Promise.all(Array.from({ length: N }, signUp));
const [host, ...guests] = users;
console.log(`${N} jogadores anónimos criados`);

// aquecer: a primeira chamada a uma função parada demora mais (arranque a frio); fica medida à parte
const ping = await call(host, 'ovrPing', {});
console.log(`ovrPing (pode ser arranque a frio): ${Math.round(ping.ms)} ms`);

const created = await call(host, 'ovrCreateRoom', { lang: 'pt-PT', modes: ['quiz'], maxPlayers: 10, adultContent: false, name: 'Teste carga', avatar: 'robo' });
if (!created.ok) throw new Error(`ovrCreateRoom: ${created.reason}`);
const { sessionId, pin } = created.result;
console.log(`sala ${sessionId} criada em ${Math.round(created.ms)} ms`);

const joins = await Promise.all(guests.map((u, i) => call(u, 'ovrJoinRoom', { pin, name: `Teste ${i + 1}`, avatar: 'polvo' })));
const badJoin = joins.filter((j) => !j.ok);
console.log(`9 entradas em simultâneo: ${joins.length - badJoin.length} aceites; ${fmt(stats(joins.map((j) => j.ms)))}`);
if (badJoin.length) console.log('recusadas:', badJoin.map((j) => j.reason));

const start = await call(host, 'ovrStartGame', { sessionId });
if (!start.ok) throw new Error(`ovrStartGame: ${start.reason}`);
// contagem de 5 s; depois qualquer telemóvel pede para avançar
let s = await readSession(host, sessionId);
const deadline = val(field(s, 'round.deadline'));
await sleep(Math.max(0, deadline - Date.now()) + 1500);
const adv = await call(guests[0], 'ovrAdvance', { sessionId, n: 0, phase: 'countdown' });
if (!adv.ok) throw new Error(`ovrAdvance: ${adv.reason}`);
s = await readSession(host, sessionId);
const phase = val(field(s, 'round.phase'));
if (phase !== 'answer') throw new Error(`fase inesperada: ${phase}`);

// o momento que interessa: 10 respostas no mesmo instante. Ronda 1 com as funções ainda frias, ronda 2 já quentes.
async function burst(n) {
  const t0 = performance.now();
  const answers = await Promise.all(users.map((u, i) => call(u, 'ovrSubmitAnswer', { sessionId, n, answer: i % 4 })));
  const wall = performance.now() - t0;
  const bad = answers.filter((a) => !a.ok);
  console.log(`ronda ${n}: 10 respostas em simultâneo, ${answers.length - bad.length} aceites em ${Math.round(wall)} ms no total; cada uma: ${fmt(stats(answers.map((a) => a.ms)))}`);
  if (bad.length) console.log('recusadas:', bad.map((a) => a.reason));
  const after = await readSession(host, sessionId);
  const phase = val(field(after, 'round.phase'));
  console.log(`  depois: estado ${val(field(after, 'state'))}, fase ${phase} (esperado RESULTS / reveal, sem esperar pelo relógio)`);
  return { bad, phase, deadline: val(field(after, 'round.deadline')) };
}
const r1 = await burst(1);
await sleep(Math.max(0, r1.deadline - Date.now()) + 1500);
const adv2 = await call(guests[1], 'ovrAdvance', { sessionId, n: 1, phase: 'reveal' });
if (!adv2.ok) throw new Error(`ovrAdvance ronda 2: ${adv2.reason}`);
const r2 = await burst(2);
const bad = [...r1.bad, ...r2.bad];
const after = { phase: r1.phase === 'reveal' && r2.phase === 'reveal' ? 'reveal' : `${r1.phase}/${r2.phase}` };

await Promise.all(users.map((u) => call(u, 'ovrLeaveRoom', { sessionId })));
console.log('todos saíram da sala de teste');

const okAll = badJoin.length === 0 && bad.length === 0 && after.phase === 'reveal';
console.log(okAll ? 'RESULTADO: OK' : 'RESULTADO: FALHOU');
process.exit(okAll ? 0 : 1);
