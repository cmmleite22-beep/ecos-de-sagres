// Luz Falsa — ecrã da TV (browser normal ou Cast Web Receiver).
// A TV corre as regras (../logica.js), desenha a ilha e manda a cada telemóvel só o que esse jogador pode saber.
import { Logica, hora, naufragadoresPara } from '../logica.js';
import { Net } from './net.js';
import { Som } from './som.js';
import { Ilha } from './ilha.js';
import { LUZ, STATIC_MODE } from '../config.js';
import { tr, traduzirPagina, sala } from '../i18n.js';
import { BONE } from '../bone.js';
import { ANFITRIAO, api } from '../anfitriao.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dot = (p) => `<i class="dot" style="--c:${p.color}"></i>`;
// Partida guardada: no Chromecast a app reaberta é uma página nova (localStorage); num navegador basta o separador.
const SAVE_KEY = 'luz.partida', RESUME_S = 300;
const cofre = () => { try { return window.__castCtx ? localStorage : sessionStorage; } catch { return null; } };
const who = (p) => `<b style="color:${p.color}">${esc(p.name)}</b>`;

class TV {
  constructor() {
    this.L = new Logica();
    this.net = new Net();
    this.som = new Som();
    this.lang = this.L.settings.lang;
    this.T = (k, v) => tr(this.lang, k, v);
    this.ilha = new Ilha($('#map'), (id) => this.T('room.' + id));
    this.lastSend = 0;
    this.lt = 1000; this.lastReal = 0; this.paused = 0; this.lastSave = 0; // tempo do jogo (para quando não há ninguém ligado)
    this.restaurar();
    this.net.on('join', (id, name, key) => this.join(id, name, key));
    this.net.on('leave', (id) => { this.L.leave(id); });
    this.net.on('msg', (id, m) => this.msg(id, m));
    this.net.on('room', (code) => this.setRoom(code));
    setInterval(() => this.tick(), 100);
    const loop = () => { this.ilha.draw(this.L.tvState ? { phase: this.L.phase, sabo: this.L.saboInfo() } : null, this.L.clock); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  // ---------------- partida guardada ----------------
  guardar() {
    const L = this.L;
    try {
      if (L.phase === 'lobby' || L.phase === 'end') { cofre()?.removeItem(SAVE_KEY); return; }
      cofre()?.setItem(SAVE_KEY, JSON.stringify({ at: Date.now(), code: this.net.code, snap: L.snapshot() }));
    } catch {}
  }
  restaurar() {
    let d; try { d = JSON.parse(cofre()?.getItem(SAVE_KEY) || 'null'); } catch {}
    if (!d || !(Date.now() - d.at < RESUME_S * 1000) || !d.snap) return;
    try {
      const L = new Logica();
      if (!L.restore(d.snap)) return;
      this.L = L; this.lt = L.now || 1000; this.restored = true;
      this.lang = L.settings.lang;
      if (d.code) this.net.code = d.code; // o servidor de salas devolve o mesmo código, se ainda estiver livre
    } catch { try { cofre()?.removeItem(SAVE_KEY); } catch {} }
  }
  // só o anfitrião (o chefe da sala) termina o jogo ou desliga a TV
  msg(id, m) {
    const L = this.L;
    if (m.t === 'endgame') {
      if (id !== L.leader || L.phase === 'lobby') return;
      L.toLobby(); this.restored = false; this.paused = 0; this.guardar();
      this.toast(`🏁 ${esc(this.T('tv.ended'))}`);
      return;
    }
    if (m.t === 'shutdown') {
      if (id !== L.leader || this.fechado) return;
      this.fechado = true;
      try { cofre()?.removeItem(SAVE_KEY); } catch {}
      this.som.mood?.('off');
      this.net.close(this.T('tv.closed'));
      return;
    }
    if (m.t === 'anfitriao') { // passe de quem comprou o jogo na app (ver ../anfitriao.js)
      const p = L.players.get(id);
      if (p && typeof m.passe === 'string' && /^[0-9a-f]{64}$/.test(m.passe)) p.passe = m.passe;
      return;
    }
    if (m.t === 'start' && ANFITRIAO.ATIVO) { this.pedirInicio(id, m); return; }
    L.action(id, m);
  }
  // ---------------- partidas grátis e compra (../anfitriao.js) ----------------
  // Cada partida começada gasta uma partida grátis do chefe da sala, a não ser que alguém na sala tenha o jogo comprado.
  // Os convidados nunca pagam. Sem resposta do servidor, joga-se na mesma.
  async pedirInicio(id, m) {
    const L = this.L;
    if (L.phase !== 'lobby' || this.aVerificar || !L.canStart()) return;
    const chefe = L.players.get(L.leader);
    this.aVerificar = true;
    this.toast(esc(this.T('tv.checking')));
    const passes = [...new Set(L.list.filter((p) => p.online && p.passe).map((p) => p.passe))];
    const r = await api('sala', { key: chefe?.key || '', passes });
    this.aVerificar = false;
    if (this.L !== L || L.phase !== 'lobby') return;
    if (r && r.ok === false) {
      this.toast(esc(this.T('tv.locked')));
      for (const p of L.list) if (p.online && !p.isBot) this.net.send(p.id, p.id === L.leader ? { t: 'paywall', n: r.salasGratis } : { t: 'locked' });
      return;
    }
    if (r?.ok && r.tipo === 'experiencia') {
      this.toast(esc(this.T('tv.trial', { r: r.restantes, n: r.salasGratis })));
      if (chefe) this.net.send(chefe.id, { t: 'gratis', restantes: r.restantes, n: r.salasGratis });
    }
    L.action(id, m);
  }
  join(id, name, key) {
    let r = this.L.join(id, name, key);
    // partida retomada que ninguém veio continuar: quem chega de novo começa uma sala nova
    if (r.error === 'started' && this.restored && !this.L.humansOnline) {
      const s = this.L.settings; this.L = new Logica(); Object.assign(this.L.settings, s); this.L.syncBots();
      this.lt = 1000; this.restored = false; this.guardar();
      r = this.L.join(id, name, key);
    }
    if (r.back) this.restored = false;
    if (r.error) { this.net.send(id, { t: 'error', code: r.error }); return; }
    if (!r.back) this.som.play('join');
    this.net.send(id, { t: 'welcome', id, name: r.p.name, color: r.p.color });
    this.L.dirty = true; this.lastSend = 0;
  }
  tick() {
    const L = this.L, now = performance.now();
    // sem nenhum telemóvel ligado a meio de uma partida, o jogo espera (os automáticos não jogam sozinhos)
    const d = Math.min(1000, now - (this.lastReal || now)); this.lastReal = now;
    const waiting = L.phase !== 'lobby' && L.phase !== 'end' && !L.humansOnline;
    if (waiting) {
      this.paused += d;
      if (this.paused > RESUME_S * 1000) { L.toLobby(); this.paused = 0; this.restored = false; }
    } else { this.paused = 0; this.lt += d; }
    $('#pausa').classList.toggle('on', waiting && L.phase !== 'lobby');
    L.update(this.lt);
    this.sons(waiting);
    if (now - this.lastSave > 1000 && !this.fechado) { this.lastSave = now; this.guardar(); }
    for (const e of L.events.splice(0)) this.onEvent(e);
    if (L.settings.lang !== this.lang) { this.lang = L.settings.lang; traduzirPagina(this.lang); this.ilha.relabel(); }
    if (L.dirty && now - this.lastSend > 150) {
      L.dirty = false; this.lastSend = now;
      this.broadcast();
      this.render();
    }
    $('#clock').textContent = hora(L.clock);
    this.renderSabo();
    this.renderTimer();
  }
  // som ambiente conforme o momento, e avisos sonoros dos contadores
  sons(waiting) {
    const L = this.L, sabo = L.phase === 'play' ? L.sabo?.kind : null;
    const m = !L.settings.music || waiting ? 'off'
      : L.phase === 'lobby' || L.phase === 'end' ? 'lobby'
      : L.phase === 'play' || L.phase === 'roles' ? (sabo === 'apagao' ? 'danger' : sabo === 'nevoeiro' ? 'fog' : 'night')
      : 'meeting';
    this.som.mood(m);
    if (L.phase !== this.somPhase) { if (L.phase === 'voting') this.som.play('gavel'); this.somPhase = L.phase; }
    // últimos segundos: votação e navio em perigo
    let left = 0;
    if (L.phase === 'voting') left = Math.ceil((L.phaseEnd - L.now) / 1000);
    else if (sabo === 'apagao') left = Math.ceil(L.sabo.end - L.clock);
    if (left !== this.somLeft) {
      this.somLeft = left;
      if (L.phase === 'voting' && left > 0 && left <= 5) this.som.play('tick');
      if (sabo === 'apagao' && !waiting && left > 0 && left <= 10) this.som.play('alarm');
    }
  }
  broadcast() {
    const L = this.L;
    const lobby = L.lobbyState();
    for (const p of L.list) {
      if (!p.online) continue;
      this.net.send(p.id, lobby);
      const s = L.stateFor(p.id);
      if (s) this.net.send(p.id, s);
    }
  }
  onEvent(e) {
    const T = this.T, L = this.L;
    switch (e.k) {
      case 'roles': this.som.play('drum'); break;
      case 'beam': this.ilha.flash(e.room, e.n); this.som.play('beam'); break;
      case 'task': this.som.play('task'); break;
      case 'alibi':
        this.som.play('alibi');
        this.toast(`🤝 ${T('tv.alibi', { a: `<b style="color:${e.colors[0]}">${esc(e.names[0])}</b>`, b: `<b style="color:${e.colors[1]}">${esc(e.names[1])}</b>`, task: T('task.' + e.task), room: T('room.' + e.room) })}`);
        break;
      case 'sabo':
        if (e.kind === 'apagao') { this.som.play('horn'); this.toast(`🚨 ${T('tv.apagao')}`, 'red'); }
        if (e.kind === 'portas') this.som.play('lock');
        if (e.kind === 'nevoeiro') { this.som.play('fog'); this.toast(`🌫️ ${T('tv.nevoeiro')}`); }
        if (e.kind === 'portas') { this.toast(`🔒 ${T('tv.portas', { room: T('room.' + e.room) })}`); }
        break;
      case 'fixpart': this.som.play('task'); break;
      case 'fixed': this.som.play('fixed'); this.toast(`💡 ${T('tv.fixed')}`, 'green'); break;
      case 'meeting': this.som.play('bell'); break;
      case 'vote': this.som.play('vote'); break;
      case 'result': {
        this.som.play('drum');
        const role = L.result?.ejected?.role; // só se sabe o papel com «revelar o papel de quem sai»
        if (role) setTimeout(() => this.som.play(role === 'p' ? 'found' : 'oops'), 2200);
        break;
      }
      case 'end': this.som.play(e.team === 'f' ? 'win' : 'lose'); break;
      case 'caught': // em segredo: só vibram os telemóveis de quem viu
        this.net.send(e.to, { t: 'buzz', ms: [200, 100, 400] });
        for (const w of e.witnesses) this.net.send(w, { t: 'buzz', ms: [80, 60, 80] });
        break;
      case 'wave': this.net.send(e.to, { t: 'buzz', ms: [30, 40, 30] }); break;
    }
    if (e.k === 'meeting') for (const p of L.list) if (p.online) this.net.send(p.id, { t: 'buzz', ms: [300, 100, 300] });
  }
  toast(html, cls = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + cls; d.innerHTML = html;
    $('#toasts').appendChild(d);
    setTimeout(() => d.classList.add('out'), 5200);
    setTimeout(() => d.remove(), 6000);
  }

  // ---------------- sala / código QR ----------------
  async lanOrigin() {
    if (!/^(localhost|127\.)/.test(location.hostname)) return location.origin;
    try { const info = await (await fetch('/api/info')).json(); if (info.ips?.length) return `${location.protocol}//${info.ips[0]}:${location.port || info.port}`; } catch {}
    return location.origin;
  }
  controllerUrl(code) {
    const base = (this.origin || location.origin) + location.pathname.replace(/\/tv\/?(index\.html)?$/, '/comando/');
    return code ? `${base}?room=${code}` : base;
  }
  qr(url) {
    const box = $('#qr'); box.innerHTML = '';
    if (!window.qrcode) return;
    const q = window.qrcode(0, 'M'); q.addData(url); q.make();
    box.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  }
  async setRoom(code) {
    if (STATIC_MODE) {
      // sala online (site publicado): o QR leva o código e qualquer telemóvel entra, incluindo iPhone.
      // Sem sala online (rede sem acesso ao PeerJS), fica o QR antigo, só para o Chromecast do Chrome.
      document.body.classList.toggle('online', !!code);
      $('#room-code').textContent = code || '····';
      this.qr(code ? this.controllerUrl(code) : this.controllerUrl(null) + '?tv=1');
      return;
    }
    if (!this.origin) this.origin = await this.lanOrigin();
    $('#room-code').textContent = code || '····';
    if (code) this.qr(this.controllerUrl(code)); else $('#qr').innerHTML = '';
    $('#ws-status').textContent = code ? '' : this.T('tv.connecting');
  }
  setCastMode() {
    if (!STATIC_MODE) { $('#ws-status').textContent = this.T('tv.connecting'); return; }
    document.body.classList.add('static');
    this.qr(this.controllerUrl(null) + '?tv=1');
  }

  // ---------------- desenho do ecrã ----------------
  render() {
    const L = this.L, T = this.T, st = L.tvState();
    document.body.dataset.phase = st.phase;
    if (st.phase === 'lobby') return this.renderLobby(st);
    // barra do farol (tarefas)
    const pc = st.bar.total ? st.bar.done / st.bar.total : 0;
    $('#bar i').style.width = (pc * 100).toFixed(1) + '%';
    $('#bar b').textContent = Math.round(pc * 100) + '%';
    $('#side').innerHTML = st.players.map((p) => `<li class="${p.alive ? '' : 'gull'} ${p.online ? '' : 'off'}">${p.alive ? dot(p) : '🕊️'}<span>${esc(p.name)}</span></li>`).join('');
    if (st.phase === 'roles') $('#roles-t').textContent = T(st.nW === 1 ? 'tv.roles1' : 'tv.rolesN', { n: st.nW });
    if (['meeting', 'voting', 'result'].includes(st.phase)) this.renderMeeting(st);
    if (st.phase === 'result') this.renderResult(st);
    if (st.phase === 'end') this.renderEnd(st);
  }
  renderLobby(st) {
    const T = this.T, s = st.settings, n = st.players.length;
    $('#lplayers').innerHTML = st.players.map((p) => `<li class="${p.online ? '' : 'off'}" style="--c:${p.color}"><i>${p.bot ? '🤖' : '🧑‍✈️'}</i><b>${esc(p.bot ? p.name.replace('🤖 ', '') : p.name)}</b>${p.id === st.leader ? `<em>${T('tv.leader')}</em>` : ''}</li>`).join('')
      + Array.from({ length: Math.max(0, LUZ.MIN_PLAYERS - n) }, () => '<li class="empty"><i>?</i><b>…</b></li>').join('');
    const nw = naufragadoresPara(Math.max(n, 4), s.wreckers);
    $('#lsettings').textContent = [T(nw === 1 ? 'tv.set1' : 'tv.setN', { n: nw }), T('tv.setTasks', { n: s.tasks }), T('tv.setDisc', { n: s.disc }), s.vigia ? T('tv.setVigia') : '', s.bots ? T('tv.setBots', { n: s.bots }) : ''].filter(Boolean).join(' · ');
    $('#start-hint').innerHTML = n < LUZ.MIN_PLAYERS ? T('tv.needMore', { n: LUZ.MIN_PLAYERS - n }) : T('tv.canStart');
  }
  renderMeeting(st) {
    const T = this.T, m = st.meeting; if (!m) return;
    const caller = who({ name: m.callerName, color: m.callerColor });
    $('#m-title').innerHTML = m.reason === 'cap' ? `${BONE} ${T('tv.capFound')}` : `🔔 ${T('tv.bellRung')}`;
    $('#m-sub').innerHTML = m.reason === 'cap'
      ? T('tv.capSub', { who: caller, v: who(m.victim), room: sala(this.lang, m.room, 'in') })
      : T('tv.bellSub', { who: caller });
    $('#m-cap').innerHTML = m.reason === 'cap'
      ? `<p class="clue">${BONE} ${T('tv.capWhen', { room: `<b>${sala(this.lang, m.room, 'in')}</b>`, a: hora(m.win[0]), b: hora(m.win[1]) })}</p>` : `<p class="clue muted">${T('tv.noCap')}</p>`;
    $('#m-beam').innerHTML = m.sightings.length ? m.sightings.slice().reverse().map((s) => `<li><span class="h">${hora(s.c)}</span> ${T('room.' + s.room)} <b>${s.n === null ? '🌫️ ?' : '👤'.repeat(Math.min(s.n, 5)) || '—'}</b></li>`).join('') : `<li class="muted">${T('tv.nothing')}</li>`;
    $('#m-alibi').innerHTML = m.alibis.length ? m.alibis.map((a) => `<li><span class="h">${hora(a.c)}</span> ${esc(a.names[0])} + ${esc(a.names[1])} · ${T('room.' + a.room)}</li>`).join('') : `<li class="muted">${T('tv.nothing')}</li>`;
    const voted = new Set(st.voted);
    $('#m-players').innerHTML = st.players.map((p) => `<li class="${p.alive ? '' : 'gull'}">${p.alive ? dot(p) : '🕊️'}<span>${esc(p.name)}</span>${st.phase === 'voting' && voted.has(p.id) ? '<em>✔</em>' : ''}${m.caught.includes(p.id) ? `<small>${T('tv.newGull')}</small>` : ''}</li>`).join('');
    $('#m-votes').textContent = st.phase === 'voting' ? T('tv.votes', { a: st.votes, b: st.voters }) : st.phase === 'meeting' ? T('tv.discuss') : '';
    document.body.classList.toggle('voting', st.phase === 'voting');
  }
  renderResult(st) {
    const T = this.T, r = st.result; if (!r) return;
    const e = r.ejected;
    $('#r-figure').innerHTML = e ? `<div class="boat">🚣</div><div class="fig" style="--c:${e.color}">🧑‍✈️</div>` : '<div class="boat">🌊</div>';
    $('#r-title').innerHTML = e ? T('tv.ejected', { name: who(e) }) : r.tie ? T('tv.tie') : T('tv.skipped');
    $('#r-sub').innerHTML = e && e.role ? (e.role === 'p' ? T('tv.wasP', { name: esc(e.name) }) : T('tv.wasF', { name: esc(e.name) })) + (r.left !== null && e.role === 'p' ? ' ' + T(r.left === 0 ? 'tv.left0' : r.left === 1 ? 'tv.left1' : 'tv.leftN', { n: r.left }) : '') : e ? T('tv.noReveal') : '';
    const rows = [];
    const players = st.players;
    const label = (t) => (t === 'skip' ? `⏭️ ${T('tv.skip')}` : (() => { const p = players.find((q) => q.id === t); return p ? who(p) : '?'; })());
    if (r.by) for (const [t, vs] of Object.entries(r.by)) rows.push(`<li>${label(t)} <span>${vs.map((v) => dot(v)).join('')}</span></li>`);
    else if (r.count) for (const [t, n] of Object.entries(r.count)) rows.push(`<li>${label(t)} <span>${'🗳️'.repeat(n)}</span></li>`);
    $('#r-votes').innerHTML = rows.join('');
  }
  renderEnd(st) {
    const T = this.T, e = st.end; if (!e) return;
    $('#e-emoji').textContent = e.team === 'f' ? '💡' : '🏴‍☠️';
    $('#e-title').textContent = T(e.team === 'f' ? 'tv.winF' : 'tv.winP');
    $('#e-sub').textContent = T('why.' + e.reason);
    $('#e-roles').innerHTML = e.roles.map((p) => `<li class="${p.role}" style="--c:${p.color}"><i>${p.role === 'p' ? '🏴‍☠️' : p.vigia ? '🔭' : '🧑‍✈️'}</i><b>${esc(p.name)}</b><span>${T(p.role === 'p' ? 'role.p' : p.vigia ? 'role.vigia' : 'role.f')}${p.alive ? '' : ' · 🕊️'}</span></li>`).join('');
  }
  renderSabo() {
    const L = this.L, T = this.T, s = L.phase === 'play' ? L.saboInfo() : null;
    const box = $('#sabo');
    if (!s || s.kind === 'portas') { box.className = ''; box.innerHTML = ''; return; }
    if (s.kind === 'apagao') {
      box.className = 'on red';
      box.innerHTML = `🚨 ${T('tv.apagaoBar', { s: s.left })} <span>${s.parts.farol ? '✅' : '❗'} ${T('room.farol')}</span> <span>${s.parts.radio ? '✅' : '❗'} ${T('room.radio')}</span>`;
    } else { box.className = 'on'; box.innerHTML = `🌫️ ${T('tv.nevoeiroBar', { s: s.left })}`; }
  }
  renderTimer() {
    const L = this.L;
    if (!['meeting', 'voting'].includes(L.phase)) return;
    const left = Math.max(0, Math.ceil((L.phaseEnd - L.now) / 1000));
    const el = $('#m-timer'); el.textContent = left + 's'; el.classList.toggle('low', left <= 10);
  }
}

const start = () => {
  const tv = new TV();
  traduzirPagina(tv.lang);
  tv.setCastMode();
  tv.render();
  tv.net.start();
  window.__luz = tv; // depuração e testes
};
Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(start);
