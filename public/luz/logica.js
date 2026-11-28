// Luz Falsa — regras do jogo (sem DOM: corre na TV e nos testes em Node).
// A TV é a autoridade: sabe os papéis secretos e decide o que cada telemóvel pode ver.
import { passoBots, NOMES_BOT } from './bots.js';
import { SALAS, IDS, ALCAPOES, INICIO, TAREFAS, vizinhos, anguloSala, anguloFeixe, BEAM_HALF } from './mapa.js';

export const CORES = ['#e8483f', '#3d8bfd', '#3fbf6a', '#f4c430', '#b06ad9', '#ff8a3d', '#2ec4c4', '#f07ab8', '#8d6e4f', '#e8e8e8'];
export const WALK_MS = 2600;      // caminhar de uma sala para a vizinha
export const TUNNEL_MS = 1200;    // alçapão
export const PAIR_MS = 3000;      // segurar juntos numa tarefa a dois
export const ROLES_MS = 7000;     // ecrã dos papéis secretos
export const RESULT_MS = 8000;    // resultado da votação
export const APAGAO_S = 45;       // tempo para reacender o farol
export const NEVOEIRO_S = 30;
export const PORTAS_S = 15;
export const SABO_CD_S = 30;      // espera entre sabotagens
export const BELL_CD_S = 15;      // sino só depois de uns segundos de jogo
export const DIARY_MAX = 40;
export const TIME_SCALE = 10;     // 1 s real = 10 s da noite (o relógio começa às 21:00)

export const DEFAULTS = { lang: 'pt', bots: 0, wreckers: 0, tasks: 5, disc: 60, vote: 40, cooldown: 25, confirm: true, vigia: true, anon: false, music: true };
const OPTS = { bots: [0, 1, 2, 3, 4, 5, 6], wreckers: [0, 1, 2, 3], tasks: [3, 4, 5, 6, 8], disc: [30, 45, 60, 90, 120], vote: [20, 30, 40, 60], cooldown: [15, 20, 25, 35, 45] };

// hora da noite a partir dos segundos de jogo: 0 → '21:00'
export function hora(clock) {
  const min = Math.floor((clock * TIME_SCALE) / 60) + 21 * 60;
  const h = Math.floor(min / 60) % 24, m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export function naufragadoresPara(n, pedido = 0) {
  const auto = n <= 6 ? 1 : n <= 9 ? 2 : 3;
  const k = pedido || auto;
  return Math.max(1, Math.min(k, Math.floor((n - 1) / 2)));
}
const angDiff = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };

export class Logica {
  constructor({ rand = Math.random } = {}) {
    this.rand = rand;
    this.players = new Map(); // id -> jogador
    this.order = [];
    this.settings = { ...DEFAULTS };
    this.phase = 'lobby';
    this.now = 0;
    this.events = [];          // para a TV mostrar (avisos, sons)
    this.dirty = true;
    this.resetGame();
  }
  resetGame() {
    this.clock = 0; this.phaseEnd = 0;
    this.caps = []; this.sabo = null; this.saboReadyClock = 20;
    this.sightings = []; this.alibis = []; this.lit = {};
    this.pairs = new Map(); this.meeting = null; this.votes = new Map(); this.result = null; this.winner = null;
    this.lastMeetingClock = 0; this.playStartClock = 0; this.locks = null;
  }
  // ---------------- guardar e retomar ----------------
  // A TV guarda a partida em curso; se a página da TV for reaberta a meio, a partida volta e os
  // jogadores reentram com a mesma chave (ver tv/main.js).
  snapshot() {
    return JSON.stringify(this, (k, v) => (k === 'rand' || k === 'events' ? undefined : v instanceof Map ? { __m: [...v] } : v instanceof Set ? { __s: [...v] } : v));
  }
  restore(json) {
    const d = JSON.parse(json, (k, v) => (v && v.__m ? new Map(v.__m) : v && v.__s ? new Set(v.__s) : v));
    if (!d || !d.players || !d.phase || d.phase === 'lobby') return false;
    Object.assign(this, d);
    this.events = [];
    for (const p of this.list) if (!p.isBot) { p.online = false; p.leftAt = this.now; this.cancelPairsOf(p.id); }
    this.dirty = true;
    return true;
  }
  get humansOnline() { return this.list.some((p) => !p.isBot && p.online); }
  // volta à sala de espera (partida abandonada)
  toLobby() {
    this.phase = 'lobby';
    for (const q of this.list) { q.role = null; if (!q.isBot && !q.online) q.leftAt = this.now - 60000; }
    this.resetGame(); this.dirty = true;
  }

  // ---------------- utilidades ----------------
  get list() { return this.order.map((id) => this.players.get(id)).filter(Boolean); }
  get leader() { return this.list.find((p) => p.online && !p.isBot)?.id || null; }
  findKey(key) { return key ? this.list.find((p) => p.key === key) : null; }
  shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  ev(e) { this.events.push(e); this.dirty = true; }
  isW(p) { return p.role === 'p'; }
  alive() { return this.list.filter((p) => p.alive); }
  // vivos parados numa sala (o que os outros veem)
  occ(room) { return this.list.filter((p) => p.alive && !p.walk && p.room === room); }
  gullsIn(room) { return this.list.filter((p) => !p.alive && p.role && !p.walk && p.room === room); }
  diary(p, e) { p.diary.push({ c: Math.floor(this.clock), ...e }); if (p.diary.length > DIARY_MAX) p.diary.shift(); }
  // quem está na sala a ver (vivos e gaivotas) recebe uma entrada no diário
  witness(room, except, e) {
    for (const q of this.list) {
      if (q.walk || q.room !== room || except.includes(q.id) || !q.role) continue;
      this.diary(q, e);
    }
  }
  fog() { return this.sabo?.kind === 'nevoeiro'; }
  locked(room) { return this.sabo?.kind === 'portas' && this.sabo.room === room; }

  // ---------------- jogadores ----------------
  join(id, name, key) {
    key = key ? String(key).slice(0, 40) : '';
    let p = this.players.get(id) || null;
    if (!p && key && (p = this.findKey(key))) this.rebind(p, id);
    if (p) { p.online = true; p.leftAt = 0; this.dirty = true; return { p, back: true }; }
    if (this.phase !== 'lobby') return { error: 'started' };
    if (this.players.size >= 10) {
      const bot = [...this.list].reverse().find((q) => q.isBot);
      if (!bot) return { error: 'full' };
      this.settings.bots = Math.max(0, this.settings.bots - 1); this.syncBots();
    }
    name = String(name || '').trim().slice(0, 12) || '?';
    let n = name, k = 2;
    while (this.list.some((q) => q.name.toLowerCase() === n.toLowerCase())) n = `${name} ${k++}`;
    const used = new Set(this.list.map((q) => q.color));
    const color = CORES.find((c) => !used.has(c)) || CORES[this.players.size % CORES.length];
    p = { id, key, name: n, color, online: true, leftAt: 0, role: null, diary: [] };
    this.players.set(id, p); this.order.push(id);
    this.dirty = true;
    return { p, back: false };
  }
  rebind(p, id) {
    const old = p.id; if (old === id) return;
    this.players.delete(old); p.id = id; this.players.set(id, p);
    this.order = this.order.map((x) => (x === old ? id : x));
    if (this.votes.has(old)) { this.votes.set(id, this.votes.get(old)); this.votes.delete(old); }
    for (const [k, v] of this.votes) if (v === old) this.votes.set(k, id);
    for (const pr of this.pairs.values()) { if (pr.owner === old) pr.owner = id; if (pr.helper === old) pr.helper = id; }
    if (this.meeting?.caller === old) this.meeting.caller = id;
  }
  leave(id) {
    const p = this.players.get(id); if (!p) return;
    p.online = false; p.leftAt = this.now; this.dirty = true;
    this.cancelPairsOf(id);
  }
  setSettings(id, m) {
    if (this.phase !== 'lobby' || id !== this.leader) return;
    const s = this.settings;
    for (const k of Object.keys(OPTS)) if (m[k] !== undefined && OPTS[k].includes(Number(m[k]))) s[k] = Number(m[k]);
    for (const k of ['confirm', 'vigia', 'anon', 'music']) if (m[k] !== undefined) s[k] = !!m[k];
    if (typeof m.lang === 'string' && /^[a-zA-Z-]{2,5}$/.test(m.lang)) s.lang = m.lang;
    this.syncBots();
    this.dirty = true;
  }
  // jogadores automáticos: aparecem na sala de espera como os outros (no fim da lista)
  syncBots() {
    const humans = this.list.filter((p) => !p.isBot).length;
    const want = Math.max(0, Math.min(this.settings.bots, 10 - humans));
    let bots = this.list.filter((p) => p.isBot);
    while (bots.length > want) { const b = bots.pop(); this.players.delete(b.id); this.order = this.order.filter((x) => x !== b.id); }
    for (let i = 0; bots.length < want && i < 50; i++) {
      const id = 'bot' + i;
      if (this.players.has(id)) continue;
      const used = new Set(this.list.map((q) => q.name));
      const name = '🤖 ' + (NOMES_BOT.find((n) => !used.has('🤖 ' + n)) || i);
      const usedC = new Set(this.list.map((q) => q.color));
      const color = CORES.find((c) => !usedC.has(c)) || CORES[i % CORES.length];
      const b = { id, key: '', name, color, online: true, leftAt: 0, role: null, diary: [], isBot: true };
      this.players.set(id, b); this.order.push(id); bots.push(b);
    }
    this.dirty = true;
  }

  // ---------------- começar ----------------
  canStart() { return this.list.filter((p) => p.online).length >= 4; }
  start(min = 4) {
    if (this.phase !== 'lobby' && this.phase !== 'end') return false;
    // quem saiu da sala de espera não entra no jogo
    for (const p of this.list) if (!p.online) { this.players.delete(p.id); }
    this.order = this.order.filter((id) => this.players.has(id));
    const ps = this.list;
    if (ps.length < min) return false;
    this.resetGame();
    const nW = naufragadoresPara(ps.length, this.settings.wreckers);
    const mix = this.shuffle(ps);
    mix.forEach((p, i) => {
      p.role = i < nW ? 'p' : 'f';
      p.alive = true; p.room = INICIO; p.walk = null; p.diary = [];
      p.bell = 1; p.vigia = false; p.killClock = 10; p.done = 0;
      p.tasks = this.dealTasks(); if (p.isBot) p.bot = { next: 0 };
    });
    if (this.settings.vigia && ps.length >= 5) {
      const fs = this.shuffle(ps.filter((p) => p.role === 'f'));
      if (fs[0]) fs[0].vigia = true;
    }
    for (const p of ps) this.diary(p, { k: 'start', room: INICIO });
    this.phase = 'roles'; this.phaseEnd = this.now + ROLES_MS;
    this.ev({ k: 'roles', n: nW });
    return true;
  }
  dealTasks() {
    const n = this.settings.tasks;
    const pairs = this.shuffle(Object.keys(TAREFAS).filter((t) => TAREFAS[t].pair));
    const solos = this.shuffle(Object.keys(TAREFAS).filter((t) => !TAREFAS[t].pair));
    const ids = (n >= 4 ? [pairs[0]] : []).concat(solos).slice(0, n);
    return ids.map((t) => ({ id: t, room: TAREFAS[t].sala, type: TAREFAS[t].tipo, pair: !!TAREFAS[t].pair, done: false }));
  }

  // ---------------- ciclo ----------------
  update(now) {
    const dt = this.now ? Math.max(0, Math.min(1000, now - this.now)) : 0;
    this.now = now;
    // sala de espera: quem saiu há mais de 10 s perde o lugar
    if (this.phase === 'lobby') {
      for (const p of this.list) if (!p.online && now - p.leftAt > 10000) { this.players.delete(p.id); this.order = this.order.filter((x) => x !== p.id); this.dirty = true; }
      return;
    }
    if (this.phase === 'roles' && now >= this.phaseEnd) { this.phase = 'play'; this.playStartClock = this.clock; this.dirty = true; }
    if (this.phase === 'meeting' && now >= this.phaseEnd) this.startVoting();
    if (this.phase === 'voting' && now >= this.phaseEnd) this.tally();
    if (this.phase === 'result' && now >= this.phaseEnd) this.afterResult();
    passoBots(this);
    if (this.phase !== 'play') return;

    const prevClock = this.clock;
    this.clock += dt / 1000;
    if (Math.floor(prevClock) !== Math.floor(this.clock)) this.dirty = true; // contadores no telemóvel

    // chegadas
    for (const p of this.list) if (p.walk && now >= p.walk.end) this.arrive(p);

    // tarefas a dois
    for (const [room, pr] of this.pairs) {
      const solo = pr.solo;
      if (pr.hA && (solo || (pr.helper && pr.hB))) pr.prog += dt; else pr.prog = Math.max(0, pr.prog - dt / 2);
      if (pr.prog >= PAIR_MS) { this.pairs.delete(room); this.finishPair(room, pr); }
    }

    // sabotagens
    if (this.sabo) {
      const s = this.sabo;
      if (s.kind === 'apagao' && s.parts.farol && s.parts.radio) {
        this.sabo = null; this.saboReadyClock = this.clock + SABO_CD_S; this.ev({ k: 'fixed' });
      } else if (this.clock >= s.end) {
        if (s.kind === 'apagao') { this.finish('p', 'ship'); return; }
        this.sabo = null; this.saboReadyClock = this.clock + SABO_CD_S; this.ev({ k: 'saboEnd', kind: s.kind });
      }
    }

    // feixe do farol
    if (this.sabo?.kind !== 'apagao') {
      const a = anguloFeixe(this.clock);
      for (const room of IDS) {
        if (!SALAS[room].lit) continue;
        const on = angDiff(a, anguloSala(room)) < BEAM_HALF;
        if (on && !this.lit[room]) {
          const n = this.fog() ? null : this.occ(room).length;
          const s = { c: Math.floor(this.clock), room, n };
          this.sightings.push(s); if (this.sightings.length > 60) this.sightings.shift();
          this.ev({ k: 'beam', room, n });
          if (!this.fog()) for (const v of this.list) if (v.vigia && v.alive) this.diary(v, { k: 'beam', room, names: this.occ(room).map((q) => q.name) });
        }
        this.lit[room] = on;
      }
    } else this.lit = {};
  }

  arrive(p) {
    const room = p.walk.to, secret = p.walk.tunnel;
    p.walk = null; p.room = room;
    const fog = this.fog();
    if (p.alive) {
      const others = this.occ(room).filter((q) => q !== p);
      this.diary(p, { k: 'enter', room, names: fog && !this.isW(p) ? null : others.map((q) => q.name), n: others.length });
      for (const q of this.list) {
        if (q === p || q.walk || q.room !== room || !q.role) continue;
        this.diary(q, { k: secret ? 'popup' : 'arrive', room, names: fog && !this.isW(q) ? null : [p.name] });
      }
    } else {
      this.diary(p, { k: 'enter', room, names: this.occ(room).map((q) => q.name), n: this.occ(room).length });
    }
    // boné à vista
    const cap = this.caps.find((c) => c.room === room);
    if (cap && p.alive && !p.sawCap?.includes(cap.victim)) { (p.sawCap ||= []).push(cap.victim); }
    this.dirty = true;
  }

  // ---------------- ações dos telemóveis ----------------
  action(id, m) {
    const p = this.players.get(id);
    if (!p) return;
    switch (m.t) {
      case 'settings': this.setSettings(id, m); break;
      case 'start': if (this.phase === 'lobby') this.start(); break;
      case 'again': if (this.phase === 'end') { this.phase = 'lobby'; for (const q of this.list) q.role = null; this.resetGame(); this.dirty = true; } break;
      case 'go': this.go(p, m.room); break;
      case 'tunnel': this.tunnel(p, m.room); break;
      case 'done': this.done(p, m.task); break;
      case 'pair': this.pairStart(p, m.task); break;
      case 'help': this.pairHelp(p, m.owner); break;
      case 'hold': this.pairHold(p, !!m.on); break;
      case 'catch': this.catch(p, m.target); break;
      case 'sabo': this.sabotage(p, m.kind, m.room); break;
      case 'fix': this.fix(p, m.part); break;
      case 'report': this.report(p); break;
      case 'bell': this.bell(p); break;
      case 'vote': this.vote(p, m.target); break;
      case 'wave': this.wave(p, m.target); break;
    }
  }
  playing(p) { return this.phase === 'play' && p.role; }
  go(p, room) {
    if (!this.playing(p) || p.walk || !vizinhos(p.room).includes(room)) return;
    if (this.locked(p.room) || this.locked(room)) return;
    this.cancelPairsOf(p.id);
    this.leaveRoom(p, room, false);
    p.walk = { from: p.room, to: room, end: this.now + WALK_MS };
    this.dirty = true;
  }
  tunnel(p, room) {
    if (!this.playing(p) || !p.alive || !this.isW(p) || p.walk) return;
    if (!ALCAPOES.includes(p.room) || !ALCAPOES.includes(room) || room === p.room) return;
    this.cancelPairsOf(p.id);
    this.leaveRoom(p, room, true);
    p.walk = { from: p.room, to: room, end: this.now + TUNNEL_MS, tunnel: true };
    this.dirty = true;
  }
  leaveRoom(p, to, secret) {
    if (!p.alive) return;
    const fog = this.fog();
    for (const q of this.list) {
      if (q === p || q.walk || q.room !== p.room || !q.role) continue;
      this.diary(q, secret ? { k: 'tunnel', room: p.room, names: fog && !this.isW(q) ? null : [p.name] }
        : { k: 'left', room: p.room, to, names: fog && !this.isW(q) ? null : [p.name] });
    }
  }
  done(p, task) {
    if (!this.playing(p) || p.walk) return;
    const t = p.tasks.find((x) => x.id === task && !x.done && !x.pair);
    if (!t || t.room !== p.room) return;
    t.done = true;
    if (!this.isW(p)) { this.ev({ k: 'task' }); this.checkTasks(); }
    this.dirty = true;
  }
  pairStart(p, task) {
    if (!this.playing(p) || p.walk) return;
    const t = p.tasks.find((x) => x.id === task && !x.done && x.pair);
    if (!t || t.room !== p.room || this.pairs.has(p.room)) return;
    this.pairs.set(p.room, { owner: p.id, task, helper: null, hA: false, hB: false, prog: 0, solo: !p.alive });
    this.dirty = true;
  }
  pairHelp(p, owner) {
    if (!this.playing(p) || !p.alive || p.walk) return;
    const pr = this.pairs.get(p.room);
    if (!pr || pr.solo || pr.helper || pr.owner !== owner || owner === p.id) return;
    pr.helper = p.id; this.dirty = true;
  }
  pairHold(p, on) {
    const pr = this.pairs.get(p.room);
    if (!pr) return;
    if (pr.owner === p.id) pr.hA = on; else if (pr.helper === p.id) pr.hB = on; else return;
    this.dirty = true;
  }
  cancelPairsOf(id) {
    for (const [room, pr] of this.pairs) {
      if (pr.owner === id) { this.pairs.delete(room); this.dirty = true; }
      else if (pr.helper === id) { pr.helper = null; pr.hB = false; pr.prog = 0; this.dirty = true; }
    }
  }
  finishPair(room, pr) {
    const o = this.players.get(pr.owner), h = pr.helper && this.players.get(pr.helper);
    if (!o) return;
    const t = o.tasks.find((x) => x.id === pr.task); if (t) t.done = true;
    if (h) {
      const names = [o.name, h.name];
      this.alibis.push({ c: Math.floor(this.clock), room, task: pr.task, names });
      this.ev({ k: 'alibi', room, task: pr.task, names, colors: [o.color, h.color] });
      this.diary(o, { k: 'pair', room, names: [h.name] }); this.diary(h, { k: 'pair', room, names: [o.name] });
    }
    if (!this.isW(o)) { this.ev({ k: 'task' }); this.checkTasks(); }
    this.dirty = true;
  }
  // acenar a alguém na mesma sala: inofensivo, e faz com que o ecrã de um pirata pareça igual ao dos outros
  wave(p, target) {
    const q = this.players.get(target);
    if (!this.playing(p) || !p.alive || p.walk || !q || !q.alive || q.walk || q.room !== p.room || q === p) return;
    if (this.now - (p.waveAt || 0) < 1500) return;
    p.waveAt = this.now;
    this.diary(q, { k: 'wave', room: p.room, names: [p.name] });
    this.ev({ k: 'wave', to: q.id });
  }
  killReady(p) { return Math.max(0, Math.ceil(p.killClock - this.clock)); }
  catch(p, target) {
    if (!this.playing(p) || !p.alive || !this.isW(p) || p.walk || this.killReady(p) > 0) return;
    const v = this.players.get(target);
    if (!v || !v.alive || this.isW(v) || v.walk || v.room !== p.room) return;
    v.alive = false;
    this.cancelPairsOf(v.id);
    this.caps.push({ victim: v.id, room: p.room, c: Math.floor(this.clock) });
    p.killClock = this.clock + this.settings.cooldown;
    this.diary(v, { k: 'caught', room: p.room, names: [v.name] });
    this.witness(p.room, [p.id, v.id], { k: 'caught', room: p.room, names: [v.name] });
    this.ev({ k: 'caught', to: v.id, witnesses: this.list.filter((q) => q.alive && q.room === p.room && !q.walk && q !== p).map((q) => q.id) });
    this.checkWin();
    this.dirty = true;
  }
  saboReady() { return Math.max(0, Math.ceil(this.saboReadyClock - this.clock)); }
  sabotage(p, kind, room) {
    if (!this.playing(p) || !this.isW(p) || this.sabo || this.saboReady() > 0) return;
    if (kind === 'apagao') this.sabo = { kind, end: this.clock + APAGAO_S, parts: { farol: false, radio: false } };
    else if (kind === 'nevoeiro') this.sabo = { kind, end: this.clock + NEVOEIRO_S };
    else if (kind === 'portas') {
      if (!IDS.includes(room) || room === INICIO) return;
      this.sabo = { kind, end: this.clock + PORTAS_S, room };
    } else return;
    this.ev({ k: 'sabo', kind, room });
    this.dirty = true;
  }
  fix(p, part) {
    if (!this.playing(p) || !p.alive || p.walk || this.sabo?.kind !== 'apagao') return;
    if ((part === 'farol' || part === 'radio') && p.room === part && !this.sabo.parts[part]) {
      this.sabo.parts[part] = true; this.ev({ k: 'fixpart', part }); this.dirty = true;
    }
  }
  canReport(p) { return this.playing(p) && p.alive && !p.walk && this.sabo?.kind !== 'apagao' && this.caps.some((c) => c.room === p.room); }
  canBell(p) { return this.playing(p) && p.alive && !p.walk && p.room === INICIO && p.bell > 0 && this.sabo?.kind !== 'apagao' && this.clock - this.playStartClock >= BELL_CD_S; }
  report(p) {
    if (!this.canReport(p)) return;
    const cap = this.caps.find((c) => c.room === p.room);
    this.startMeeting(p, 'cap', cap);
  }
  bell(p) {
    if (!this.canBell(p)) return;
    p.bell--;
    this.startMeeting(p, 'bell', null);
  }

  // ---------------- reuniões ----------------
  startMeeting(p, reason, cap) {
    const since = this.lastMeetingClock;
    let win = null;
    if (cap) {
      // a maré dá uma ideia de quando o boné caiu: janela de ~10 minutos da noite
      const lo = Math.max(cap.c - 30, since), hi = Math.min(this.clock, cap.c + 30);
      win = [Math.floor(lo), Math.floor(hi)];
    }
    const v = cap && this.players.get(cap.victim);
    this.meeting = {
      reason, caller: p.id, callerName: p.name, callerColor: p.color,
      victim: v ? { name: v.name, color: v.color } : null, room: cap?.room || p.room, at: Math.floor(this.clock), win,
      sightings: this.sightings.filter((s) => s.c >= since).slice(-10),
      alibis: this.alibis.filter((a) => a.c >= since).slice(-6),
      caught: this.list.filter((q) => q.role && !q.alive && q.caughtShown !== true).map((q) => q.id),
    };
    for (const q of this.list) if (q.role && !q.alive) q.caughtShown = true;
    this.pairs.clear(); this.sabo = null;
    for (const q of this.list) q.walk = null;
    this.phase = 'meeting'; this.phaseEnd = this.now + this.settings.disc * 1000;
    this.votes = new Map();
    this.ev({ k: 'meeting', reason });
    this.dirty = true;
  }
  startVoting() { this.phase = 'voting'; this.phaseEnd = this.now + this.settings.vote * 1000; this.dirty = true; }
  vote(p, target) {
    if (this.phase !== 'voting' || !p.alive || this.votes.has(p.id)) return;
    if (target !== 'skip') { const t = this.players.get(target); if (!t || !t.alive) return; }
    this.votes.set(p.id, target);
    this.ev({ k: 'vote' });
    if (this.alive().every((q) => this.votes.has(q.id) || !q.online)) this.tally();
    this.dirty = true;
  }
  tally() {
    const count = new Map();
    for (const t of this.votes.values()) count.set(t, (count.get(t) || 0) + 1);
    let best = null, max = 0, tie = false;
    for (const [t, n] of count) { if (n > max) { best = t; max = n; tie = false; } else if (n === max) tie = true; }
    const ejected = !tie && best && best !== 'skip' ? this.players.get(best) : null;
    if (ejected) { ejected.alive = false; ejected.caughtShown = true; }
    const by = {};
    for (const [v, t] of this.votes) (by[t] ||= []).push(v);
    this.result = {
      ejected: ejected ? { id: ejected.id, name: ejected.name, color: ejected.color, role: this.settings.confirm ? ejected.role : null } : null,
      tie, skip: !ejected && !tie, by, left: this.settings.confirm ? this.alive().filter((q) => this.isW(q)).length : null,
    };
    this.phase = 'result'; this.phaseEnd = this.now + RESULT_MS;
    this.ev({ k: 'result', ejected: !!ejected });
    this.dirty = true;
  }
  afterResult() {
    if (this.checkWin()) return;
    this.lastMeetingClock = Math.floor(this.clock);
    this.caps = [];
    for (const p of this.list) {
      if (!p.role) continue;
      p.room = INICIO; p.walk = null;
      if (p.alive && this.isW(p)) p.killClock = this.clock + this.settings.cooldown;
      this.diary(p, { k: 'start', room: INICIO });
    }
    this.saboReadyClock = Math.max(this.saboReadyClock, this.clock + 15);
    this.phase = 'play'; this.playStartClock = this.clock; this.meeting = null; this.result = null;
    this.dirty = true;
  }

  // ---------------- fim ----------------
  taskBar() {
    let total = 0, done = 0;
    for (const p of this.list) {
      if (p.role !== 'f') continue;
      if (!p.online && this.now - p.leftAt > 30000) continue; // quem saiu de vez não impede a vitória
      for (const t of p.tasks) { total++; if (t.done) done++; }
    }
    return { done, total };
  }
  checkTasks() { const b = this.taskBar(); if (b.total && b.done >= b.total) this.finish('f', 'tasks'); }
  checkWin() {
    if (this.phase === 'end') return true;
    const al = this.alive();
    const w = al.filter((p) => this.isW(p)).length, f = al.length - w;
    if (w === 0) { this.finish('f', 'expelled'); return true; }
    if (w >= f) { this.finish('p', 'parity'); return true; }
    return false;
  }
  finish(winner, reason) {
    this.phase = 'end'; this.winner = { team: winner, reason }; this.sabo = null; this.pairs.clear();
    this.ev({ k: 'end', team: winner, reason });
    this.dirty = true;
  }

  // ---------------- o que cada um vê ----------------
  publicPlayers() {
    return this.list.map((p) => ({ id: p.id, name: p.name, color: p.color, online: p.online, alive: p.role ? p.alive : true, bot: !!p.isBot }));
  }
  lobbyState() {
    return { t: 'lobby', players: this.publicPlayers(), leader: this.leader, settings: this.settings, phase: this.phase, canStart: this.canStart() };
  }
  stateFor(id) {
    const p = this.players.get(id);
    if (!p) return null;
    const base = { t: 'st', phase: this.phase, clock: Math.floor(this.clock), lang: this.settings.lang };
    if (this.phase === 'lobby') return base;
    const W = this.isW(p);
    const s = {
      ...base, role: p.role, vigia: p.vigia, alive: p.alive, room: p.room, bar: this.taskBar(),
      partners: W ? this.list.filter((q) => q !== p && this.isW(q)).map((q) => ({ name: q.name, color: q.color, alive: q.alive })) : [],
      tasks: p.tasks.map((t) => ({ id: t.id, room: t.room, type: t.type, pair: t.pair, done: t.done })),
      diary: p.diary, players: this.publicPlayers(), sabo: this.saboInfo(),
    };
    if (this.phase === 'play') {
      const fog = this.fog() && !W && p.alive;
      s.walk = p.walk ? { to: p.walk.to, left: Math.max(0, p.walk.end - this.now), tunnel: !!p.walk.tunnel } : null;
      const here = p.walk ? [] : this.occ(p.room).filter((q) => q !== p);
      s.here = fog ? here.map(() => ({ fog: true })) : here.map((q) => ({ id: q.id, name: q.name, color: q.color, w: W && this.isW(q) }));
      if (!p.alive && !p.walk) s.gulls = this.gullsIn(p.room).filter((q) => q !== p).map((q) => ({ name: q.name, color: q.color }));
      s.caps = p.walk ? [] : this.caps.filter((c) => c.room === p.room).map((c) => { const v = this.players.get(c.victim); return { name: v?.name, color: v?.color }; });
      s.locked = this.sabo?.kind === 'portas' ? this.sabo.room : null;
      s.canReport = this.canReport(p); s.canBell = this.canBell(p); s.bells = p.bell;
      if (W) { s.kill = p.alive ? this.killReady(p) : null; s.saboReady = this.saboReady(); }
      const pr = p.walk ? null : this.pairs.get(p.room);
      if (pr) {
        const o = this.players.get(pr.owner), h = pr.helper && this.players.get(pr.helper);
        const visible = pr.owner === p.id || pr.helper === p.id || (o && (o.alive || !p.alive));
        if (visible) s.pair = { task: pr.task, owner: pr.owner, ownerName: o?.name, helper: pr.helper, helperName: h?.name, me: pr.owner === p.id ? 'owner' : pr.helper === p.id ? 'helper' : null, prog: Math.min(1, pr.prog / PAIR_MS), solo: pr.solo, hA: pr.hA, hB: pr.hB };
      }
    }
    if (this.phase === 'meeting' || this.phase === 'voting' || this.phase === 'result') {
      s.meeting = this.meeting; s.left = Math.max(0, Math.ceil((this.phaseEnd - this.now) / 1000));
      s.voted = this.votes.has(p.id) ? this.votes.get(p.id) : null;
      s.votes = this.votes.size; s.voters = this.alive().length;
      if (this.phase === 'result') s.result = this.publicResult();
    }
    if (this.phase === 'end') s.end = this.endInfo();
    return s;
  }
  saboInfo() {
    const s = this.sabo; if (!s) return null;
    return { kind: s.kind, left: Math.max(0, Math.ceil(s.end - this.clock)), parts: s.parts || null, room: s.room || null };
  }
  publicResult() {
    const r = this.result; if (!r) return null;
    if (this.settings.anon) {
      const count = {}; for (const [t, ids] of Object.entries(r.by)) count[t] = ids.length;
      return { ...r, by: null, count };
    }
    const by = {};
    for (const [t, ids] of Object.entries(r.by)) by[t] = ids.map((i) => { const q = this.players.get(i); return { name: q?.name, color: q?.color }; });
    return { ...r, by };
  }
  endInfo() {
    return { ...this.winner, roles: this.list.filter((p) => p.role).map((p) => ({ name: p.name, color: p.color, role: p.role, alive: p.alive, vigia: p.vigia })) };
  }
  tvState() {
    return {
      phase: this.phase, clock: Math.floor(this.clock), players: this.publicPlayers(), bar: this.taskBar(), sabo: this.saboInfo(),
      left: Math.max(0, Math.ceil((this.phaseEnd - this.now) / 1000)),
      meeting: this.meeting, votes: this.votes.size, voters: this.alive().length, voted: [...this.votes.keys()],
      result: this.phase === 'result' ? this.publicResult() : null, end: this.phase === 'end' ? this.endInfo() : null,
      nW: this.list.filter((p) => p.role === 'p').length, settings: this.settings, leader: this.leader, canStart: this.canStart(),
    };
  }
}
