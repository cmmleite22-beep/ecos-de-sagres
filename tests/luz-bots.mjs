// Luz Falsa — jogadores automáticos: muitas partidas só com bots (e uma pessoa parada) têm de chegar ao fim.
// Uso: node tests/luz-bots.mjs
import { Logica } from '../public/luz/logica.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK      ' : 'FALHOU  ') + m); if (!c) fails++; };
const fins = {}; let tarefasFeitas = 0, total = 0, reunioes = 0, longest = 0;
for (let g = 0; g < 40; g++) {
  let seed = 1000 + g; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const L = new Logica({ rand });
  let now = 1000; L.update(now);
  L.join('h1', 'Ana', 'k1');
  L.action('h1', { t: 'settings', bots: g % 2 ? 5 : 3, disc: 30, vote: 20 });
  const n = L.players.size;
  if (g === 0) ok(n === 4 && L.list.filter((p) => p.isBot).length === 3 && L.leader === 'h1', 'o chefe junta 3 bots e continua a ser o chefe');
  L.action('h1', { t: 'start' });
  let meetings = 0, t0 = now;
  while (L.phase !== 'end' && now - t0 < 30 * 60 * 1000) {
    now += 100; L.update(now);
    if (L.phase === 'meeting' && L.phaseEnd - now > 25000) meetings += 0;
    if (L.phase === 'voting' && L.players.get('h1').alive && !L.votes.has('h1')) L.action('h1', { t: 'vote', target: 'skip' });
    if (L.events.some((e) => e.k === 'meeting')) meetings++;
    L.events.length = 0;
  }
  longest = Math.max(longest, (now - t0) / 60000);
  const k = L.phase === 'end' ? L.winner.team + ':' + L.winner.reason : 'sem-fim';
  fins[k] = (fins[k] || 0) + 1; reunioes += meetings;
  for (const p of L.list) if (p.isBot && p.role === 'f') for (const t of p.tasks) { total++; if (t.done) tarefasFeitas++; }
}
console.log('resultados', JSON.stringify(fins), `· reuniões ${reunioes} · tarefas dos bots ${tarefasFeitas}/${total} · partida mais longa ${longest.toFixed(1)} min`);
ok(!fins['sem-fim'], 'todas as partidas chegam ao fim');
// com um humano parado não há vitória por tarefas; basta haver vitórias dos dois lados
ok(Object.keys(fins).some((k) => k.startsWith('f')) && Object.keys(fins).some((k) => k.startsWith('p')), 'há vitórias dos dois lados');
ok(reunioes > 20, 'os bots dão alarmes / há reuniões');
ok(tarefasFeitas / total > 0.4, 'os bots faroleiros fazem tarefas');
// um bot ajuda a pessoa numa tarefa a dois
{
  const L = new Logica({ rand: Math.random }); let now = 1000; L.update(now);
  L.join('h1', 'Ana', 'k1'); L.action('h1', { t: 'settings', bots: 3 });
  L.start(); now += 7100; L.update(now);
  const me = L.players.get('h1'); me.role = 'f';
  const t = me.tasks.find((x) => x.pair) || (me.tasks[0] = { id: 'bote', room: 'cais', type: 'pair', pair: true, done: false });
  const b = L.list.find((p) => p.isBot && p.role === 'f') || L.list.find((p) => p.isBot);
  me.room = b.room = t.room; b.walk = me.walk = null; b.role = 'f';
  L.action('h1', { t: 'pair', task: t.id }); L.action('h1', { t: 'hold', on: true });
  for (let i = 0; i < 100 && !t.done; i++) { now += 100; L.update(now); }
  ok(t.done, 'um bot que está na mesma sala ajuda na tarefa a dois');
}
console.log(fails ? `\n${fails} FALHAS` : '\nTudo certo');
process.exit(fails ? 1 : 0);
