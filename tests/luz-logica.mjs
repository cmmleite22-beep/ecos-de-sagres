// Luz Falsa — teste das regras sem browser: uma partida completa com 6 jogadores simulados.
// Uso: node tests/luz-logica.mjs
import { Logica, hora } from '../public/luz/logica.js';
import { vizinhos } from '../public/luz/mapa.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK      ' : 'FALHOU  ') + m); if (!c) fails++; };
let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let now = 1000;
const L = new Logica({ rand });
const step = (ms) => { const end = now + ms; while (now < end) { now += 50; L.update(now); } };
for (const n of ['Ana', 'Rui', 'Eva', 'Tó', 'Lia', 'Zé']) L.join('id' + n, n, 'k' + n);
L.update(now);
ok(!L.start(10), 'não começa sem jogadores suficientes para o mínimo pedido');
L.action('idRui', { t: 'settings', tasks: 4 });
ok(L.settings.tasks === 5, 'só o chefe muda as regras');
L.action('idAna', { t: 'settings', tasks: 4, disc: 30, vote: 20, cooldown: 15 });
ok(L.settings.tasks === 4 && L.settings.disc === 30, 'o chefe muda as regras');
L.action('idAna', { t: 'start' });
ok(L.phase === 'roles', 'começa com os papéis secretos');
const P = L.list.filter((p) => p.role === 'p'), F = L.list.filter((p) => p.role === 'f');
ok(P.length === 1 && F.length === 5, `1 pirata para 6 jogadores (${P.map((p) => p.name)})`);
ok(F.every((p) => p.tasks.length === 4 && p.tasks.filter((t) => t.pair).length === 1), 'cada faroleiro tem 4 tarefas, uma delas a dois');
ok(L.list.filter((p) => p.vigia).length === 1 && !P[0].vigia, 'há um vigia entre os faroleiros');
const sF = L.stateFor(F[0].id), sP = L.stateFor(P[0].id);
ok(sF.partners.length === 0 && sP.role === 'p' && sF.role === 'f', 'cada telemóvel só sabe o seu papel');
step(7100);
ok(L.phase === 'play', 'depois dos papéis começa a noite');

// caminhar
const pir = P[0], [a, b, c] = F;
const walkTo = (p, room) => { L.action(p.id, { t: 'go', room }); };
const path = (from, to) => { // BFS
  const prev = { [from]: null }, q = [from];
  while (q.length) { const x = q.shift(); for (const y of vizinhos(x)) if (!(y in prev)) { prev[y] = x; q.push(y); } }
  const r = []; for (let x = to; x !== from; x = prev[x]) r.unshift(x); return r;
};
const travel = (p, to) => { for (const r of path(p.room, to)) { walkTo(p, r); step(2700); } };
walkTo(a, 'farol'); step(500);
ok(a.room === 'largo' && !a.walk, 'não se salta salas (o farol não é vizinho do largo)');
travel(a, 'cais'); travel(pir, 'cais');
ok(a.room === 'cais' && pir.room === 'cais', 'pirata e faroleiro chegam ao cais');
ok(a.diary.some((e) => e.k === 'arrive' && e.names?.[0] === pir.name), 'o diário regista quem chegou');
// tarefa a dois com o pirata a ajudar (álibi falso!)
const pt = a.tasks.find((t) => t.pair);
if (pt.room !== 'cais') { pt.room = 'cais'; pt.id = 'bote'; }
L.action(a.id, { t: 'pair', task: pt.id });
L.action(pir.id, { t: 'help', owner: a.id });
L.action(a.id, { t: 'hold', on: true }); step(1500);
ok(!pt.done, 'sozinho a segurar não chega');
L.action(pir.id, { t: 'hold', on: true }); step(3200);
ok(pt.done && L.alibis.length === 1, `tarefa a dois feita e álibi anunciado (${JSON.stringify(L.alibis[0])})`);
// apanhar
L.action(pir.id, { t: 'catch', target: a.id });
ok(!a.alive && L.caps.length === 1, 'o pirata apanha o faroleiro: vira gaivota e deixa o boné');
L.action(pir.id, { t: 'catch', target: a.id });
// sabotagem: nevoeiro
step(15000);
L.action(pir.id, { t: 'sabo', kind: 'nevoeiro' });
ok(L.sabo?.kind === 'nevoeiro', 'pirata lança nevoeiro');
travel(b, 'cais');
const sb = L.stateFor(b.id);
ok(sb.caps.length === 1 && sb.canReport && sb.here.every((h) => h.fog), 'no nevoeiro só se veem vultos, mas o boné está à vista');
ok(L.sightings.length > 0, `o feixe do farol registou ${L.sightings.length} passagens`);
L.action(b.id, { t: 'report' });
ok(L.phase === 'meeting' && L.meeting.victim.name === a.name && L.meeting.win, `reunião com o boné de ${a.name} entre ${hora(L.meeting.win[0])} e ${hora(L.meeting.win[1])}`);
ok(L.meeting.alibis.length === 1, 'o quadro de pistas mostra o álibi');
step(30100);
ok(L.phase === 'voting', 'discussão → votação');
L.action(a.id, { t: 'vote', target: pir.id });
ok(!L.votes.has(a.id), 'gaivotas não votam');
for (const p of L.alive()) L.action(p.id, { t: 'vote', target: p === b ? pir.id : p === pir ? b.id : 'skip' });
ok(L.phase === 'result' && L.result.skip, 'com mais votos em saltar ninguém sai');
step(8100);
ok(L.phase === 'play' && L.list.every((p) => p.room === 'largo') && L.caps.length === 0, 'todos voltam ao largo e o boné desaparece');
// sino e expulsão do pirata
step(16000);
L.action(c.id, { t: 'bell' });
ok(L.phase === 'meeting' && L.meeting.reason === 'bell', 'tocar o sino convoca reunião');
L.action(c.id, { t: 'bell' });
step(30100);
for (const p of L.alive()) L.action(p.id, { t: 'vote', target: p === pir ? c.id : pir.id });
ok(L.result.ejected?.id === pir.id && L.result.ejected.role === 'p', 'o pirata é expulso e o papel é revelado');
step(8100);
ok(L.phase === 'end' && L.winner.team === 'f' && L.winner.reason === 'expelled', 'faroleiros ganham');
ok(L.stateFor(b.id).end.roles.length === 6, 'no fim todos veem os papéis');

// segunda partida: apagão falha → piratas ganham
L.action(b.id, { t: 'again' });
ok(L.phase === 'lobby', 'jogar de novo volta à sala de espera');
L.start(); step(7100);
const p2 = L.list.find((p) => p.role === 'p');
step(20000);
L.action(p2.id, { t: 'sabo', kind: 'apagao' });
ok(L.sabo?.kind === 'apagao', 'apagão começa');
step(46000);
ok(L.phase === 'end' && L.winner.team === 'p' && L.winner.reason === 'ship', 'sem reacender o farol, o navio encalha e os piratas ganham');

// terceira: tarefas todas feitas → faroleiros ganham
L.action(b.id, { t: 'again' }); L.start(); step(7100);
for (const p of L.list) if (p.role === 'f') for (const t of p.tasks) t.done = true;
const f1 = L.list.find((p) => p.role === 'f'); f1.tasks[0].done = false; f1.room = f1.tasks[0].room;
if (f1.tasks[0].pair) { L.action(f1.id, { t: 'pair', task: f1.tasks[0].id }); const h = L.list.find((p) => p !== f1 && p.alive); h.room = f1.room; L.action(h.id, { t: 'help', owner: f1.id }); L.action(f1.id, { t: 'hold', on: true }); L.action(h.id, { t: 'hold', on: true }); step(3200); }
else L.action(f1.id, { t: 'done', task: f1.tasks[0].id });
ok(L.phase === 'end' && L.winner.reason === 'tasks', 'barra de tarefas cheia → faroleiros ganham');

// apagão reparado
L.action(b.id, { t: 'again' }); L.start(); step(7100); step(20000);
const p3 = L.list.find((p) => p.role === 'p'), [x, y] = L.list.filter((p) => p.role === 'f');
L.action(p3.id, { t: 'sabo', kind: 'apagao' });
x.room = 'farol'; y.room = 'radio';
L.action(x.id, { t: 'fix', part: 'farol' }); L.action(y.id, { t: 'fix', part: 'radio' }); step(200);
ok(!L.sabo && L.phase === 'play', 'farol e rádio reparados acabam o apagão');
// alçapão
p3.room = 'gruta'; L.action(p3.id, { t: 'tunnel', room: 'casa' }); step(1300);
ok(p3.room === 'casa', 'pirata usa o alçapão da gruta para a casa');
x.room = 'cais'; L.action(x.id, { t: 'tunnel', room: 'gruta' }); step(1300);
ok(x.room === 'cais', 'faroleiros não usam alçapões');
// paridade
L.settings.cooldown = 15;
const fs = L.list.filter((q) => q.role === 'f');
for (const q of fs.slice(0, 4)) { q.room = p3.room; q.walk = null; p3.killClock = 0; L.action(p3.id, { t: 'catch', target: q.id }); }
ok(L.phase === 'end' && L.winner.reason === 'parity', 'piratas ganham quando ficam tantos como os faroleiros');
// todas as línguas têm todos os textos
globalThis.navigator ||= { languages: [] };
const { chaves } = await import('../public/luz/i18n.js');
const base = chaves('pt').filter((k) => !/^(in|to)\./.test(k));
for (const l of ['en', 'es', 'fr', 'de', 'zh']) { const miss = base.filter((k) => !chaves(l).includes(k)); ok(!miss.length, `textos completos em ${l} ${miss.join(' ')}`); }
console.log(fails ? `\n${fails} FALHAS` : '\nTudo certo');
process.exit(fails ? 1 : 0);
