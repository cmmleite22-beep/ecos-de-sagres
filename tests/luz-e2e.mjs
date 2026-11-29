// Luz Falsa — teste ponta-a-ponta: TV + 5 telemóveis (Playwright), uma partida inteira.
// Uso: npm start  &&  node tests/luz-e2e.mjs      (BASE=http://localhost:8080 por omissão; OUT = pasta das capturas)
// LINGUA=en (ou pt-BR, es, fr, de, zh) tira as capturas nessa língua, para os manuais e a loja.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const OUT = process.env.OUT || 'shots/luz';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const errs = [];
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LINGUA = process.env.LINGUA || 'pt';
const LOCALE = { pt: 'pt-PT', 'pt-BR': 'pt-BR', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', zh: 'zh-CN' }[LINGUA] || 'pt-PT';
const NOMES = {
  pt: ['Joana', 'Miguel', 'Rita', 'Tiago', 'Inês'], 'pt-BR': ['Joana', 'Miguel', 'Rita', 'Tiago', 'Inês'],
  en: ['Emma', 'Oliver', 'Grace', 'Jack', 'Lily'], es: ['Lucía', 'Pablo', 'Carmen', 'Diego', 'Marta'],
  fr: ['Chloé', 'Lucas', 'Camille', 'Hugo', 'Léa'], de: ['Anna', 'Felix', 'Lena', 'Jonas', 'Mia'],
  zh: ['小雨', '阿明', '丽丽', '大伟', '欣欣'],
}[LINGUA] || ['Joana', 'Miguel', 'Rita', 'Tiago', 'Inês'];

const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, locale: LOCALE });
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/luz/tv/`);
await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);
console.log('sala', code);
const L = (fn, arg) => tv.evaluate(fn, arg);

const names = NOMES;
const [JOANA, MIGUEL, RITA] = names;
const ph = {};
for (const name of names) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: LOCALE });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(name + ' ' + e.message));
  await p.goto(`${BASE}/luz/comando/?room=${code}`);
  await p.fill('#name', name);
  if (name === JOANA) await p.screenshot({ path: `${OUT}/telemovel-entrar.png` });
  await p.click('#btn-join');
  await p.waitForSelector('#s-lobby:not(.hidden)', { timeout: 10000 });
  ph[name] = p;
}
await wait(500);
ok(await L(() => __luz.L.players.size === 5), 'cinco telemóveis entram na sala');
ok(await ph[MIGUEL].$eval('#opts', (e) => e.classList.contains('ro')), 'só o chefe muda as regras');
if (LINGUA !== 'pt') await ph[JOANA].selectOption('#o-lang', LINGUA);
await ph[JOANA].selectOption('#o-tasks', '4');
await ph[JOANA].selectOption('#o-disc', '30');
await wait(400);
ok(await L(() => __luz.L.settings.tasks === 4 && __luz.L.settings.disc === 30), 'as regras do chefe chegam à TV');
await tv.screenshot({ path: `${OUT}/tv-sala.png` });
await ph[JOANA].screenshot({ path: `${OUT}/telemovel-sala.png` });

await ph[RITA].click('#btn-start');
await wait(600);
ok(await L(() => __luz.L.phase === 'roles'), 'começa: papéis secretos');
await tv.screenshot({ path: `${OUT}/tv-papeis.png` });
const roles = await L(() => Object.fromEntries(__luz.L.list.map((p) => [p.name, p.role + (p.vigia ? 'v' : '')])));
console.log('papéis', JSON.stringify(roles));
const pirate = names.find((n) => roles[n] === 'p');
const keepers = names.filter((n) => n !== pirate);
// manter o dedo no cartão mostra o papel
for (const n of [pirate, keepers[0]]) {
  const card = await ph[n].$('#role-card'); const bb = await card.boundingBox();
  await ph[n].mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await ph[n].mouse.down(); await wait(200);
  const txt = await ph[n].$eval('#role-in', (e) => e.textContent);
  ok(LINGUA !== 'pt' ? txt.trim().length > 0 : n === pirate ? /Pirata/.test(txt) : /Faroleiro|Vigia/.test(txt), `${n} vê o seu papel ao segurar o cartão`);
  await ph[n].screenshot({ path: `${OUT}/telemovel-papel-${n === pirate ? 'pirata' : 'faroleiro'}.png` });
  await ph[n].mouse.up();
}
await wait(7000);
ok(await L(() => __luz.L.phase === 'play'), 'a noite começa');
await ph[keepers[0]].waitForSelector('#s-play:not(.hidden)');

// andar pelo mapa: tocar numa sala vizinha
const A = keepers[0], B = keepers[1], C = keepers[2], D = keepers[3];
await ph[A].click('#p-map g.go[data-room="moinho"]');
await wait(3000);
ok(await L((n) => __luz.L.list.find((p) => p.name === n).room === 'moinho', A), `${A} caminha do largo para o moinho`);
await tv.screenshot({ path: `${OUT}/tv-ilha.png` });

// teletransporte só para o teste (põe jogadores numa sala)
const put = (who, room) => L(([w, r]) => { for (const n of w) { const p = __luz.L.list.find((q) => q.name === n); p.room = r; p.walk = null; } __luz.L.dirty = true; }, [who, room]);
// tarefa a solo: abrir o minijogo e acabá-lo
const solo = await L((n) => __luz.L.list.find((p) => p.name === n).tasks.find((t) => !t.pair), A);
await put([A], solo.room); await wait(500);
await ph[A].click(`#p-actions .act:not(.pair):not(.bell):not(.danger)`);
await ph[A].waitForSelector('#s-task:not(.hidden)');
await ph[A].screenshot({ path: `${OUT}/telemovel-tarefa-${solo.type}.png` });
await ph[A].evaluate(() => document.getElementById('t-area').__finish());
await wait(900);
ok(await L(([n, id]) => __luz.L.list.find((p) => p.name === n).tasks.find((t) => t.id === id).done, [A, solo.id]), `minijogo «${solo.id}» feito conta para a barra do farol`);

// tarefa a dois: A começa, B ajuda, os dois seguram
const pair = await L((n) => __luz.L.list.find((p) => p.name === n).tasks.find((t) => t.pair), A);
await put([A, B], pair.room); await wait(500);
await ph[A].click('#p-actions .act.pair');
await wait(500);
await ph[B].click('#p-actions .act.pair');
await wait(500);
const hold = async (p) => { const bb = await (await p.$('#p-actions .hold.pair')).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); };
await hold(ph[A]); await hold(ph[B]);
await wait(1500);
await ph[A].screenshot({ path: `${OUT}/telemovel-tarefa-a-dois.png` });
await wait(2200);
await ph[A].mouse.up(); await ph[B].mouse.up();
ok(await L(() => __luz.L.alibis.length === 1), 'tarefa a dois feita: a TV anuncia o álibi');
await tv.screenshot({ path: `${OUT}/tv-alibi.png` });

// sabotagem pela mochila do pirata
await L(() => { __luz.L.saboReadyClock = 0; __luz.L.dirty = true; }); await wait(400);
await ph[pirate].click('#badge');
await ph[pirate].screenshot({ path: `${OUT}/telemovel-mochila-pirata.png` });
await ph[pirate].click('#sheet [data-sabo="apagao"]');
await wait(500);
ok(await L(() => __luz.L.sabo?.kind === 'apagao'), 'o pirata apaga o farol');
await wait(800);
await tv.screenshot({ path: `${OUT}/tv-apagao.png` });
await put([A], 'farol'); await put([B], 'radio'); await wait(500);
await ph[A].screenshot({ path: `${OUT}/telemovel-apagao.png` });
for (const n of [A, B]) await ph[n].evaluate(() => document.querySelector('#p-actions .hold.danger').__finish());
await wait(500);
ok(await L(() => !__luz.L.sabo), 'farol reaceso e navio avisado: apagão acabou');

// apanhar: o pirata toca no jogador e escolhe Apanhar
await L((n) => { __luz.L.list.find((p) => p.name === n).killClock = 0; }, pirate);
await put([pirate, C], 'gruta'); await wait(600);
await ph[pirate].click('#p-here .chip');
await ph[pirate].click('#sh-catch');
await wait(600);
ok(await L((n) => !__luz.L.list.find((p) => p.name === n).alive, C), `${C} foi apanhado e virou gaivota`);
await ph[C].waitForSelector('#s-msg:not(.hidden)');
await ph[C].screenshot({ path: `${OUT}/telemovel-gaivota.png` });
// o pirata foge e D encontra o boné
await put([pirate], 'largo'); await put([D], 'gruta'); await wait(600);
await ph[D].screenshot({ path: `${OUT}/telemovel-bone.png` });
await ph[D].click('#p-actions .act.danger');
await wait(700);
ok(await L(() => __luz.L.phase === 'meeting'), 'alarme: reunião');
await tv.screenshot({ path: `${OUT}/tv-reuniao.png` });
await ph[D].screenshot({ path: `${OUT}/telemovel-reuniao.png` });
await L(() => { __luz.L.phaseEnd = __luz.L.now; }); await wait(600);
ok(await L(() => __luz.L.phase === 'voting'), 'discussão → votação');
for (const n of names) {
  if (n === C) continue;
  const target = n === pirate ? B : pirate;
  const tid = await L((t) => __luz.L.list.find((p) => p.name === t).id, target);
  if (n === A) await ph[n].screenshot({ path: `${OUT}/telemovel-votar.png` });
  await ph[n].click(`#m-vote [data-v="${tid}"]`);
  await wait(200);
}
await wait(600);
ok(await L(() => __luz.L.phase === 'result'), 'todos votaram: resultado');
await wait(1500);
await tv.screenshot({ path: `${OUT}/tv-resultado.png` });
await wait(7000);
ok(await L(() => __luz.L.phase === 'end' && __luz.L.winner.team === 'f'), 'pirata expulso: os faroleiros ganham');
await wait(500);
await tv.screenshot({ path: `${OUT}/tv-fim.png` });
await ph[A].screenshot({ path: `${OUT}/telemovel-fim.png` });
await ph[A].click('#msg-btn');
await wait(600);
ok(await L(() => __luz.L.phase === 'lobby'), 'jogar de novo volta à sala de espera');
ok(!errs.length, 'sem erros de JavaScript ' + errs.join(' | '));
await b.close();
