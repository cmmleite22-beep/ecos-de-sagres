// Luz Falsa — jogadores automáticos (bots) para experimentar o jogo com poucas pessoas.
// Correm na TV, dentro das mesmas regras: só fazem o que um jogador podia fazer pelo telemóvel.
import { IDS, ALCAPOES, INICIO, caminho, vizinhos } from './mapa.js';

export const NOMES_BOT = ['Amélia', 'Bento', 'Celeste', 'Duarte', 'Flora', 'Gaspar', 'Hélia', 'Ivo', 'Joaquina'];
const pick = (L, a) => a[Math.floor(L.rand() * a.length)];
const later = (L, p, a, b) => { p.bot.next = L.now + a + L.rand() * (b - a); };

export function passoBots(L) {
  if (L.phase === 'voting') return votar(L);
  if (L.phase !== 'play') return;
  for (const p of L.list) {
    if (!p.isBot || !p.role || p.walk) continue;
    p.bot ||= { next: 0 };
    if (L.now < p.bot.next) continue;
    later(L, p, 700, 1600);
    if (L.isW(p)) pirata(L, p); else faroleiro(L, p);
  }
}

function andarPara(L, p, sala) {
  const r = caminho(p.room, sala);
  if (r.length) L.action(p.id, { t: 'go', room: r[0] });
}

// o que um faroleiro bot viu (só o que um jogador veria no telemóvel): quem estava presente quando alguém foi apanhado
function lembrar(L, p) {
  const sus = (p.bot.sus ||= {});
  const novo = p.diary.slice(p.bot.lido || 0); p.bot.lido = p.diary.length;
  for (const e of novo) {
    if (e.k === 'caught' && e.names?.[0] !== p.name) for (const q of L.occ(p.room)) if (q !== p) sus[q.name] = (sus[q.name] || 0) + 8;
    if (e.k === 'tunnel' || e.k === 'popup') for (const n of e.names || []) sus[n] = (sus[n] || 0) + 6;
  }
}

function faroleiro(L, p) {
  if (p.alive) lembrar(L, p);
  const s = L.sabo;
  // reparar o farol no apagão: vai à parte que falta mais perto
  if (p.alive && s?.kind === 'apagao') {
    const falta = ['farol', 'radio'].filter((x) => !s.parts[x]);
    if (falta.includes(p.room)) { L.action(p.id, { t: 'fix', part: p.room }); return; }
    if (falta.length) { andarPara(L, p, falta.sort((a, b) => caminho(p.room, a).length - caminho(p.room, b).length)[0]); return; }
  }
  // boné à vista: dá o alarme
  if (L.canReport(p)) { if (L.rand() < 0.6) L.action(p.id, { t: 'report' }); return; }
  if (ajudar(L, p)) return;
  // tarefa a dois que começou: segurar; desistir se ninguém ajudar
  const pr = L.pairs.get(p.room);
  if (pr && pr.owner === p.id) {
    L.action(p.id, { t: 'hold', on: true });
    p.bot.wait = (p.bot.wait || 0) + 1;
    if (!pr.solo && !pr.helper && p.bot.wait > 12) { L.pairs.delete(p.room); L.dirty = true; p.bot.skip = pr.task; p.bot.wait = 0; andarPara(L, p, pick(L, vizinhos(p.room))); }
    return;
  }
  tarefas(L, p, true);
}

// tarefas (a sério para faroleiros; a fingir para piratas)
function tarefas(L, p, conta) {
  const pend = p.tasks.filter((t) => !t.done && t.id !== p.bot.skip);
  if (!pend.length) { p.bot.skip = null; if (L.rand() < 0.4) andarPara(L, p, pick(L, IDS)); return; }
  const aqui = pend.find((t) => t.room === p.room);
  if (aqui) {
    if (!p.bot.task || p.bot.task !== aqui.id) { p.bot.task = aqui.id; later(L, p, 3000, 7000); return; } // «a fazer o minijogo»
    p.bot.task = null;
    if (aqui.pair) { L.action(p.id, { t: 'pair', task: aqui.id }); p.bot.wait = 0; return; }
    if (conta) L.action(p.id, { t: 'done', task: aqui.id });
    else { aqui.done = true; L.dirty = true; } // pirata: finge que acabou
    return;
  }
  const alvo = pend.sort((a, b) => caminho(p.room, a.room).length - caminho(p.room, b.room).length)[0];
  andarPara(L, p, alvo.room);
}

// ajudar quem está à espera numa tarefa a dois na mesma sala
function ajudar(L, p) {
  if (!p.alive) return false;
  const pr = L.pairs.get(p.room);
  if (!pr || pr.owner === p.id) return false;
  if (pr.helper === p.id) { L.action(p.id, { t: 'hold', on: true }); return true; }
  if (!pr.helper && !pr.solo) { L.action(p.id, { t: 'help', owner: pr.owner }); L.action(p.id, { t: 'hold', on: true }); return true; }
  return false;
}

function pirata(L, p) {
  if (ajudar(L, p)) return; // ajuda para ganhar um álibi
  // sabotar de vez em quando
  if (!L.sabo && L.saboReady() === 0 && L.rand() < 0.08) {
    const k = L.rand() < 0.35 ? 'apagao' : L.rand() < 0.6 ? 'nevoeiro' : 'portas';
    L.action(p.id, { t: 'sabo', kind: k, room: pick(L, IDS.filter((r) => r !== INICIO)) });
    return;
  }
  if (p.alive) {
    // apanhar só quando está sozinho com um faroleiro
    const outros = L.occ(p.room).filter((q) => q !== p);
    if (outros.length === 1 && !L.isW(outros[0]) && L.killReady(p) === 0) {
      if (p.bot.aim === outros[0].id) { L.action(p.id, { t: 'catch', target: outros[0].id }); p.bot.aim = null; p.bot.flee = true; return; }
      if (L.rand() < 0.5) { p.bot.aim = outros[0].id; later(L, p, 1500, 3500); return; }
    }
    p.bot.aim = null;
    // fugir do boné: alçapão se houver, senão sala vizinha
    if (p.bot.flee) {
      p.bot.flee = false;
      if (ALCAPOES.includes(p.room) && L.rand() < 0.6) { L.action(p.id, { t: 'tunnel', room: pick(L, ALCAPOES.filter((r) => r !== p.room)) }); return; }
      andarPara(L, p, pick(L, vizinhos(p.room))); return;
    }
    // procurar alguém sozinho
    if (L.killReady(p) === 0 && L.rand() < 0.25) {
      const sos = IDS.filter((r) => { const o = L.occ(r); return o.length === 1 && !L.isW(o[0]); });
      if (sos.length) { andarPara(L, p, sos.sort((a, b) => caminho(p.room, a).length - caminho(p.room, b).length)[0]); return; }
    }
  }
  tarefas(L, p, false);
}

// ---------------- votação ----------------
function votar(L) {
  for (const p of L.list) {
    if (!p.isBot || !p.alive || L.votes.has(p.id)) continue;
    p.bot ||= { next: 0 };
    if (!p.bot.voteAt) p.bot.voteAt = L.now + 3000 + L.rand() * 9000;
    if (L.now < p.bot.voteAt) continue;
    p.bot.voteAt = 0;
    L.action(p.id, { t: 'vote', target: escolha(L, p) });
  }
}
function escolha(L, p) {
  const vivos = L.alive().filter((q) => q !== p);
  const score = new Map(vivos.map((q) => [q.name, 0]));
  const add = (n, v) => { if (score.has(n)) score.set(n, score.get(n) + v); };
  if (L.isW(p)) {
    // pirata: junta-se aos votos que já existem contra um faroleiro, senão escolhe alguém ao calhas
    for (const t of L.votes.values()) { const q = L.players.get(t); if (q && !L.isW(q)) add(q.name, 2); }
    for (const q of vivos) if (L.isW(q)) score.delete(q.name);
  } else {
    // faroleiro: usa o seu diário desde a última reunião
    const m = L.meeting;
    for (const [n, v] of Object.entries(p.bot.sus || {})) add(n, v);
    for (const e of p.diary) {
      if (e.c < L.lastMeetingClock) continue;
      if (m?.room && e.room === m.room && (e.k === 'enter' || e.k === 'arrive')) for (const n of e.names || []) add(n, 1);
      if (e.k === 'pair') for (const n of e.names || []) add(n, -1);
    }
    for (const t of L.votes.values()) { const q = L.players.get(t); if (q && q !== p) add(q.name, 1); }
  }
  let best = null, max = 0;
  for (const [n, v] of score) if (v > max) { max = v; best = n; }
  if (!best) return L.rand() < 0.6 ? 'skip' : (vivos.length ? pick(L, vivos).id : 'skip');
  return L.list.find((q) => q.name === best)?.id || 'skip';
}
