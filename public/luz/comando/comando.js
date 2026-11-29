// Luz Falsa — comando no telemóvel: andar pela ilha, fazer tarefas, (se fores pirata) sabotar e apanhar, votar.
// Três transportes: WebSocket (servidor de salas local), sala online (site publicado: código/QR da TV com ligação
// direta, funciona também em iPhone) ou canal Cast (Chromecast pelo Chrome do Android).
// O ecrã de um pirata parece igual ao de um faroleiro: as ações secretas estão na mochila e no toque num jogador.
import { LUZ, wsUrl, STATIC_MODE } from '../config.js';
import { TransporteOnline } from '../../shared/online.js';
import { SALAS, IDS, CAMINHOS, ALCAPOES, TAREFAS, vizinhos } from '../mapa.js';
import { LINGUAS, tr, traduzirPagina, detectarLingua, linguaValida, sala } from '../i18n.js';
import { abrir, segurar } from './minijogos.js';
import { montarSair } from '../../shared/sair.js';
import { BONE } from '../bone.js';
import { ANFITRIAO, api, servicoPlay, precoPlay, comprarPlay, comprasPlay, diagPlay } from '../anfitriao.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
const FROM_TV = params.has('tv');
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
let KEY = store.get('luz.key', '');
if (!KEY) { KEY = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('luz.key', KEY); }
let LANG = store.get('luz.lang', '');
if (!linguaValida(LANG)) LANG = detectarLingua();
const T = (k, v) => tr(LANG, k, v);
const R = (id, forma) => sala(LANG, id, forma);
const hora = (c) => { const m = Math.floor((c * 10) / 60) + 21 * 60; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const vib = (ms) => { try { navigator.vibrate?.(ms); } catch {} };

let transport = null, myId = null, myName = '', myColor = '#fff', st = null, lobby = null;
const keys = {};
let wasAlive = true, gullSeen = false, lastPhase = '', closeTask = null, taskOpen = null, resultSeen = '';

// ---------------- transportes ----------------
let sessaoMorta = null; // ligação Cast guardada pelo Chrome a que a TV já não responde
class WSTransport {
  constructor(code, name, onMsg) { this.code = code; this.name = name; this.onMsg = onMsg; this.tries = 0; this.dead = false; this.connect(); }
  connect() {
    const ws = this.ws = new WebSocket(wsUrl());
    ws.onopen = () => { this.tries = 0; ws.send(JSON.stringify({ t: 'join', code: this.code, name: this.name, key: KEY })); };
    ws.onmessage = (e) => { try { this.onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    ws.onclose = () => {
      if (this.dead || this.ws !== ws) return;
      overlay(T('c.lost'));
      setTimeout(() => this.reconnect(), Math.min(5000, 800 * ++this.tries));
    };
  }
  reconnect() { if (!this.dead && (!this.ws || this.ws.readyState > 1)) this.connect(); }
  // a TV saiu (p. ex. recarregou): volta a pedir a entrada na mesma sala até ela reaparecer
  retryHost() { if (this.dead || !this.waitHost) return; if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'join', code: this.code, name: this.name, key: KEY })); else this.reconnect(); }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  stop() { this.dead = true; try { this.ws.close(); } catch {} }
}
class CastTransport {
  constructor(session, name, onMsg) {
    this.session = session;
    session.addMessageListener(LUZ.CAST_NAMESPACE, (_ns, data) => { try { onMsg(typeof data === 'string' ? JSON.parse(data) : data); } catch {} });
    this.send({ t: 'join', name, key: KEY });
    let tries = 0;
    this.retry = setInterval(() => {
      if (this.welcomed) { clearInterval(this.retry); return; }
      if (++tries > 10) { // a TV não responde: a ligação que o Chrome guardou já não serve
        clearInterval(this.retry);
        sessaoMorta = this.session;
        if (transport === this) { transport = null; overlay(null); inGame(false); show('s-join'); $('#join-err').textContent = T('c.castEnded', { b: $('#btn-cast span').textContent }); }
        return;
      }
      this.send({ t: 'join', name, key: KEY });
    }, 2000);
  }
  send(m) { this.session.sendMessage(LUZ.CAST_NAMESPACE, m).catch(() => {}); }
  reconnect() { this.send({ t: 'join', name: myName, key: KEY }); }
  stop() { clearInterval(this.retry); }
}
// sala online (../../shared/online.js): mesmo comportamento do WebSocket
function onlineTransport(code, name) {
  const t = new TransporteOnline('luzfalsa-', code, name, KEY, {
    onMsg: onMessage,
    onLost: () => overlay(T('c.lost')),
    onNoRoom: () => {
      if (transport !== t) return;
      transport = null; overlay(null); inGame(false); show('s-join');
      $('#join-err').textContent = t.everOpen ? T('c.tvGone') : T('c.noRoom');
    },
  });
  return t;
}
const send = (m) => transport?.send(m);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && transport) { keepAwake(); transport.reconnect(); } });

// ---------------- saídas sem querer ----------------
// Dentro de uma sala: ecrã inteiro (esconde a barra do Android), o botão «voltar» pede confirmação
// e a página não se deixa arrastar para recarregar.
let dentro = false, armado = false, backAt = 0, toastT = 0;
function toast(text) { const o = $('#toast'); o.textContent = text; o.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => o.classList.add('hidden'), 2500); }
function ecraInteiro() {
  const el = document.documentElement;
  if (!dentro || document.fullscreenElement || !el.requestFullscreen) return;
  try { el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch {}
}
function inGame(on) {
  if (on === dentro) return;
  dentro = on; armado = false;
  document.documentElement.classList.toggle('dentro', on);
}
// o Chrome só respeita a entrada no histórico se for criada depois de um toque
function armar() { if (dentro && !armado) { armado = true; try { history.pushState({ luz: 1 }, ''); } catch {} } }
addEventListener('popstate', () => {
  if (!dentro) return;
  if (Date.now() - backAt < 2500) { sair.fechar(); inGame(false); history.back(); return; }
  backAt = Date.now(); armado = false; armar();
  // o botão «voltar» abre as opções de saída (o anfitrião pode terminar o jogo ou desligar a TV)
  if (transport && myId) sair.abrir(); else toast(T('c.backAgain'));
});
addEventListener('pointerup', () => { armar(); ecraInteiro(); }, true);
addEventListener('contextmenu', (e) => { if (dentro && !e.target.closest?.('input, textarea')) e.preventDefault(); });

// ---------------- sair (../../shared/sair.js) ----------------
const amLeader = () => !!lobby && !!myId && lobby.leader === myId;
// sair de propósito: sem voltar a entrar sozinho ao recarregar a página
function largar(msg) {
  const t = transport; transport = null; myId = null; st = null; lobby = null;
  try { t?.stop?.(); } catch {}
  if (t instanceof CastTransport) { try { cast.framework.CastContext.getInstance().endCurrentSession(false); } catch {} }
  store.set('luz.last', 'null'); store.set('luz.cast', '0');
  sair.ligado(false); overlay(null); inGame(false); show('s-join');
  $('#join-err').textContent = msg || '';
}
const sair = montarSair({
  T: (k, v) => T(k, v), amLeader,
  emJogo: () => !!st && st.phase !== 'lobby' && st.phase !== 'end',
  onEnd: () => send({ t: 'endgame' }),
  onClose: () => {
    send({ t: 'shutdown' });
    const era = transport;
    setTimeout(() => {
      if (era instanceof CastTransport) { try { era.session.endSession?.(true); } catch {} try { cast.framework.CastContext.getInstance().endCurrentSession(true); } catch {} }
      if (transport === era) largar(T('x.closed'));
    }, 800);
  },
  onLeave: () => largar(),
});

// ---------------- mensagens da TV ----------------
function onMessage(m) {
  switch (m.t) {
    case 'welcome':
      if (transport) { transport.welcomed = true; transport.waitHost = 0; }
      if (transport instanceof CastTransport) store.set('luz.cast', String(Date.now()));
      inGame(true);
      myId = m.id; myName = m.name; myColor = m.color;
      document.documentElement.style.setProperty('--me', m.color);
      for (const el of $$('.me')) el.textContent = m.name;
      overlay(null);
      sair.ligado(true);
      if (!st || st.phase === 'lobby') show('s-lobby');
      enviarPasse();
      break;
    case 'closed': largar(T('x.closed')); break; // o anfitrião desligou a TV
    case 'lobby': lobby = m; renderLobby(); break;
    case 'st': onState(m); break;
    case 'buzz': vib(m.ms || 40); break;
    case 'paywall': estadoAnf = { ...(estadoAnf || {}), pago: false, restantes: 0, salasGratis: m.n || ANFITRIAO.PARTIDAS_GRATIS }; renderAnf(); abrirPagamento(); break;
    case 'locked': toast(T('a.leaderNeeds')); break;
    case 'gratis': estadoAnf = { ...(estadoAnf || {}), pago: false, restantes: m.restantes, salasGratis: m.n }; renderAnf(); break;
    case 'error':
      if (transport?.waitHost && transport.waitHost++ < 60) { setTimeout(() => transport?.retryHost?.(), 3000); break; }
      $('#join-err').textContent = m.code === 'full' ? T('c.full') : m.code === 'started' ? T('c.started') : (m.reason || '');
      overlay(null); transport?.stop?.(); transport = null; sair.ligado(false); show('s-join'); break;
    case 'host-gone': overlay(T('c.tvGone')); if (transport instanceof WSTransport) { transport.waitHost = 1; setTimeout(() => transport?.retryHost?.(), 3000); } break;
  }
}
function show(id) {
  if (id === 's-play' && $('#s-play').classList.contains('hidden')) { keys.map = keys.here = keys.act = ''; if (st && st.phase === 'play') renderPlay(); } for (const s of $$('.screen')) s.classList.toggle('hidden', s.id !== id); }
function overlay(text) { const o = $('#overlay'); o.textContent = text || ''; o.classList.toggle('hidden', !text); }

// ---------------- sala de espera ----------------
const OPT = ['bots', 'wreckers', 'tasks', 'disc', 'vote', 'cooldown'];
const CHK = ['confirm', 'vigia', 'anon', 'music'];
function renderLobby() {
  if (!lobby) return;
  const leader = lobby.leader === myId;
  $('#lp').innerHTML = lobby.players.map((p) => `<li class="${p.online ? '' : 'off'}"><i class="dot" style="--c:${p.color}"></i>${esc(p.name)}${p.id === lobby.leader ? ` <em>${T('c.leader')}</em>` : ''}</li>`).join('');
  const s = lobby.settings;
  $('#o-lang').value = s.lang;
  for (const k of OPT) $('#o-' + k).value = String(s[k]);
  for (const k of CHK) $('#o-' + k).checked = !!s[k];
  $('#opts').classList.toggle('ro', !leader);
  for (const e of $$('#opts select, #opts input')) e.disabled = !leader;
  const lp = lobby.players.find((p) => p.id === lobby.leader);
  $('#opts-who').textContent = leader ? T('c.youLead') : T('c.leaderIs', { name: lp?.name || '' });
  const n = lobby.players.filter((p) => p.online).length;
  $('#btn-start').disabled = !lobby.canStart;
  $('#start-info').textContent = n < LUZ.MIN_PLAYERS ? T(leader ? 'c.needMoreBots' : 'c.needMore', { n: LUZ.MIN_PLAYERS - n }) : '';
  renderAnf();
}
const sendSettings = () => {
  const m = { t: 'settings', lang: $('#o-lang').value };
  for (const k of OPT) m[k] = Number($('#o-' + k).value);
  for (const k of CHK) m[k] = $('#o-' + k).checked;
  send(m);
};
for (const e of $$('#opts select, #opts input')) e.onchange = sendSettings;
$('#btn-start').onclick = () => send({ t: 'start' });

// ---------------- estado do jogo ----------------
function onState(m) {
  const prev = st; st = m;
  if (m.phase !== lastPhase) { onPhase(m, prev); lastPhase = m.phase; }
  switch (m.phase) {
    case 'lobby': show('s-lobby'); renderLobby(); break;
    case 'roles': renderRole(); if ($('#s-role').classList.contains('hidden')) show('s-role'); break;
    case 'play':
      if (wasAlive && m.alive === false && !gullSeen) { gullSeen = true; closeMini(); return gullScreen(); }
      wasAlive = m.alive;
      if (!$('#s-msg').classList.contains('hidden') && $('#msg-btn').dataset.k === 'gull') return;
      if (taskOpen) { const t = m.tasks.find((x) => x.id === taskOpen); if (m.walk || !t || t.done || t.room !== m.room) closeMini(); else return; }
      renderPlay(); show('s-play'); break;
    case 'meeting': case 'voting': closeMini(); renderMeet(); show('s-meet'); break;
    case 'result': renderResult(); break;
    case 'end': closeMini(); renderEnd(); break;
  }
}
function onPhase(m, prev) {
  if (m.phase === 'roles') { wasAlive = true; gullSeen = false; resultSeen = ''; vib([100, 80, 100]); }
  if (m.phase === 'voting') vib(60);
  if (m.phase === 'end') vib(m.end && myTeamWon(m) ? [80, 60, 80, 60, 200] : 300);
  closeSheet();
}
const myTeamWon = (m) => m.end.team === m.role;

// ---------------- papel secreto (mantém o dedo para ver) ----------------
function roleHtml() {
  if (!st) return '';
  if (st.role === 'p') {
    const pals = st.partners.length ? `<p>${T('c.partners')} ${st.partners.map((p) => `<b style="color:${p.color}">${esc(p.name)}</b>`).join(', ')}</p>` : '';
    return `<span class="r-emoji">🏴‍☠️</span><b class="r-name p">${T('role.p')}</b><p>${T('c.roleP')}</p>${pals}`;
  }
  return `<span class="r-emoji">${st.vigia ? '🔭' : '🧑‍✈️'}</span><b class="r-name f">${T(st.vigia ? 'role.vigia' : 'role.f')}</b><p>${T('c.roleF')}</p>${st.vigia ? `<p>${T('c.roleVigia')}</p>` : ''}`;
}
function renderRole() { $('#role-in').innerHTML = roleHtml(); }
{
  const card = $('#role-card');
  const on = (e) => { e.preventDefault(); card.classList.add('show'); vib(20); };
  const off = () => card.classList.remove('show');
  card.addEventListener('pointerdown', on);
  card.addEventListener('pointerup', off); card.addEventListener('pointerleave', off); card.addEventListener('pointercancel', off);
}

// ---------------- jogo ----------------
function renderPlay() {
  const m = st;
  const walking = m.walk;
  $('#p-room').textContent = walking ? T(walking.tunnel ? 'c.tunneling' : 'c.walking', { room: R(walking.to) }) : R(m.room);
  $('#p-sub').textContent = m.alive ? '' : T('c.youGull');
  $('#p-clock').textContent = hora(m.clock);
  $('#p-bar i').style.width = (m.bar.total ? (m.bar.done / m.bar.total) * 100 : 0) + '%';
  document.body.classList.toggle('gull', !m.alive);
  document.body.classList.toggle('walking', !!walking);
  if (walking) $('#p-bar').style.setProperty('--walk', walking.left + 'ms');
  // avisos de sabotagem
  const s = m.sabo, al = $('#p-alert');
  if (s?.kind === 'apagao') { al.className = 'alert red'; al.innerHTML = T('c.apagao', { s: s.left }) + ` <span>${s.parts.farol ? '✅' : '❗'} ${R('farol')}</span> <span>${s.parts.radio ? '✅' : '❗'} ${R('radio')}</span>`; }
  else if (s?.kind === 'nevoeiro') { al.className = 'alert'; al.textContent = T('c.nevoeiro', { s: s.left }); }
  else if (s?.kind === 'portas') { al.className = 'alert'; al.textContent = T('c.portas', { room: R(s.room), s: s.left }); }
  else al.className = 'alert hidden';
  // só se refaz o que mudou: refazer um botão enquanto o dedo o segura perdia o toque
  const pr = m.pair;
  const kMap = JSON.stringify([m.room, m.walk?.to, m.locked, m.sabo?.kind, m.sabo?.parts, m.tasks.map((t) => t.done)]);
  if (kMap !== keys.map) { keys.map = kMap; renderMap(); }
  const kHere = JSON.stringify([m.walk?.to, m.here, m.gulls, m.caps]);
  if (kHere !== keys.here) { keys.here = kHere; renderHere(); }
  const kAct = JSON.stringify([m.room, !!m.walk, m.canReport, m.alive, m.sabo?.kind, m.sabo?.parts, pr && [pr.task, pr.owner, pr.helper, pr.me, pr.solo], m.tasks.map((t) => t.done), m.bells, m.canBell]);
  if (kAct !== keys.act) { keys.act = kAct; renderActions(); }
  else if (pr) {
    const b = $('#p-actions .hold.pair');
    if (b) { b.style.setProperty('--p', pr.prog); const mine = pr.me === 'owner' ? pr.hA : pr.hB, theirs = pr.me === 'owner' ? pr.hB : pr.hA; b.classList.toggle('pressed', !!mine); b.classList.toggle('partner', !!theirs); }
  }
  renderTasks();
  renderDiary($('#p-diary'));
}
function renderMap() {
  const m = st, svg = $('#p-map');
  const near = m.walk ? [] : vizinhos(m.room);
  const todo = new Set(m.tasks.filter((t) => !t.done).map((t) => t.room));
  let h = '';
  for (const [a, b] of CAMINHOS) h += `<line x1="${SALAS[a].x}" y1="${SALAS[a].y}" x2="${SALAS[b].x}" y2="${SALAS[b].y}" class="path ${(a === m.room && near.includes(b)) || (b === m.room && near.includes(a)) ? 'near' : ''}"/>`;
  for (const id of IDS) {
    const r = SALAS[id], here = !m.walk && id === m.room, go = near.includes(id) && m.locked !== id && m.locked !== m.room;
    const fix = m.sabo?.kind === 'apagao' && (id === 'farol' || id === 'radio') && !m.sabo.parts[id];
    h += `<g class="room ${here ? 'here' : ''} ${go ? 'go' : ''} ${m.walk?.to === id ? 'dest' : ''}" data-room="${id}">
      <rect class="hit" x="${r.x - 120}" y="${r.y - 96}" width="240" height="250"/><circle cx="${r.x}" cy="${r.y}" r="84"/><text x="${r.x}" y="${r.y + 24}" class="ic">${r.icon}</text>
      <text x="${r.x}" y="${r.y + 138}" class="lb">${esc(R(id))}</text>
      ${todo.has(id) ? `<circle cx="${r.x + 52}" cy="${r.y - 52}" r="20" class="todo"/>` : ''}
      ${fix ? `<text x="${r.x - 60}" y="${r.y - 40}" class="ic sm">🚨</text>` : ''}
      ${m.locked === id ? `<text x="${r.x + 50}" y="${r.y + 60}" class="ic sm">🔒</text>` : ''}</g>`;
  }
  svg.innerHTML = h;
  for (const g of svg.querySelectorAll('g.go')) g.onclick = () => { send({ t: 'go', room: g.dataset.room }); vib(15); };
}
function chip(p, cls = '') { return `<button class="chip ${cls}" data-id="${p.id || ''}"><i class="dot" style="--c:${p.color}"></i>${esc(p.name)}</button>`; }
function renderHere() {
  const m = st, box = $('#p-here');
  if (m.walk) { box.innerHTML = `<p class="hint">${T('c.onTheWay')}</p>`; return; }
  const ppl = m.here || [];
  let h = '';
  if (!ppl.length) h += `<p class="hint">${T('c.nobody')}</p>`;
  else if (ppl[0].fog) h += `<p class="hint">🌫️ ${T('c.shapes', { n: ppl.length })}</p>`;
  else h += `<p class="hint">${T('c.hereAre')}</p><div class="chips">${ppl.map((p) => chip(p)).join('')}</div>`;
  if (m.gulls?.length) h += `<p class="hint">🕊️ ${T('c.gullsHere')} ${m.gulls.map((g) => esc(g.name)).join(', ')}</p>`;
  for (const c of m.caps || []) h += `<p class="cap">${BONE} ${T('c.capHere', { name: `<b style="color:${c.color}">${esc(c.name)}</b>` })}</p>`;
  box.innerHTML = h;
  for (const b of box.querySelectorAll('.chip')) b.onclick = () => personSheet(ppl.find((p) => p.id === b.dataset.id));
}
function renderActions() {
  const m = st, box = $('#p-actions');
  box.innerHTML = '';
  if (m.walk) return;
  const add = (html, fn, cls = '') => { const b = document.createElement('button'); b.className = 'act ' + cls; b.innerHTML = html; if (fn) b.onclick = fn; box.appendChild(b); return b; };
  if (m.canReport) add(`🚨 ${T('c.report')}`, () => { send({ t: 'report' }); vib(50); }, 'danger');
  // reparar o farol durante o apagão
  if (m.alive && m.sabo?.kind === 'apagao' && (m.room === 'farol' || m.room === 'radio') && !m.sabo.parts[m.room]) {
    const b = add(`<span>${T(m.room === 'farol' ? 'c.fixFarol' : 'c.fixRadio')}</span>`, null, 'hold danger');
    segurar(b, 2500, () => { send({ t: 'fix', part: m.room }); vib(60); });
  }
  // tarefa a dois
  const pr = m.pair;
  if (pr) {
    const tn = T('task.' + pr.task);
    if (pr.me) {
      const other = pr.me === 'owner' ? pr.helperName : pr.ownerName;
      const wait = !pr.solo && !pr.helper;
      const b = add(`<span>${wait ? T('c.pairWait', { task: tn }) : pr.solo ? T('c.pairSolo', { task: tn }) : T('c.pairHold', { task: tn, name: esc(other) })}</span>`, null, 'hold pair' + (wait ? ' off' : ''));
      b.style.setProperty('--p', pr.prog);
      const mine = pr.me === 'owner' ? pr.hA : pr.hB, theirs = pr.me === 'owner' ? pr.hB : pr.hA;
      b.classList.toggle('pressed', !!mine); b.classList.toggle('partner', !!theirs);
      if (!wait) {
        b.onpointerdown = (e) => { e.preventDefault(); send({ t: 'hold', on: true }); vib(15); };
        b.onpointerup = b.onpointerleave = b.onpointercancel = () => send({ t: 'hold', on: false });
      }
    } else if (!pr.helper && !pr.solo && m.alive) {
      add(`🤝 ${T('c.pairHelp', { name: esc(pr.ownerName), task: tn })}`, () => { send({ t: 'help', owner: pr.owner }); vib(15); }, 'pair');
    }
  }
  // tarefas desta sala
  for (const t of m.tasks) {
    if (t.done || t.room !== m.room) continue;
    if (t.pair) { if (!pr) add(`🤝 ${T('c.pairStart', { task: T('task.' + t.id) })}`, () => send({ t: 'pair', task: t.id }), 'pair'); continue; }
    add(`▶ ${T('task.' + t.id)}`, () => openMini(t));
  }
  if (m.room === 'largo' && m.alive) {
    const b = add(`🔔 ${T('c.bell', { n: m.bells })}`, () => { send({ t: 'bell' }); vib(50); }, 'bell');
    b.disabled = !m.canBell;
  }
}
function renderTasks() {
  $('#p-tasks').innerHTML = st.tasks.map((t) => `<li class="${t.done ? 'done' : ''} ${t.room === st.room && !st.walk ? 'here' : ''}">${t.done ? '✅' : t.pair ? '🤝' : '⬜'} ${T('task.' + t.id)} <small>· ${R(t.room)}</small></li>`).join('')
    + (st.role === 'p' ? `<li class="hint">${T('c.fakeTasks')}</li>` : '');
}
function diaryText(e) {
  const n = (e.names || []).map(esc).join(', ');
  switch (e.k) {
    case 'start': return T('d.start', { room: R(e.room, 'in') });
    case 'enter': return e.names === null ? T('d.enterFog', { room: R(e.room, 'to'), n: e.n }) : e.names.length ? T('d.enter', { room: R(e.room, 'to'), names: n }) : T('d.enterEmpty', { room: R(e.room, 'to') });
    case 'arrive': return e.names ? T('d.arrive', { name: n }) : T('d.arriveFog');
    case 'left': return e.names ? T('d.left', { name: n, room: R(e.to, 'to') }) : T('d.leftFog', { room: R(e.to, 'to') });
    case 'tunnel': return '⚠️ ' + (e.names ? T('d.tunnel', { name: n }) : T('d.tunnelFog'));
    case 'popup': return '⚠️ ' + (e.names ? T('d.popup', { name: n }) : T('d.popupFog'));
    case 'caught': return '😱 ' + (e.names?.[0] === myName ? T('d.caughtMe') : T('d.caught', { name: n, room: R(e.room) }));
    case 'beam': return '🔦 ' + (e.names.length ? T('d.beam', { room: R(e.room, 'in'), names: n }) : T('d.beamEmpty', { room: R(e.room, 'in') }));
    case 'pair': return '🤝 ' + T('d.pair', { name: n, room: R(e.room) });
    case 'wave': return '👋 ' + T('d.wave', { name: n });
  }
  return '';
}
function renderDiary(ul) {
  const d = (st?.diary || []).slice().reverse();
  ul.innerHTML = d.length ? d.map((e) => `<li><span class="h">${hora(e.c)}</span> ${diaryText(e)}</li>`).join('') : `<li class="hint">${T('c.diaryEmpty')}</li>`;
}

// ---------------- minijogos ----------------
function openMini(t) {
  taskOpen = t.id;
  $('#t-title').textContent = T('task.' + t.id);
  $('#t-hint').textContent = T('mg.' + t.type);
  show('s-task');
  closeTask = abrir(t.type, t.id, $('#t-area'), T, () => { send({ t: 'done', task: t.id }); closeMini(); if (st) { renderPlay(); show('s-play'); } });
}
function closeMini() { if (closeTask) closeTask(); closeTask = null; taskOpen = null; keys.act = ''; }
$('#t-close').onclick = () => { closeMini(); renderPlay(); show('s-play'); };

// ---------------- mochila e jogadores (ações secretas) ----------------
function openSheet(html) { $('#sheet-body').innerHTML = html; $('#sheet').classList.remove('hidden'); }
function closeSheet() { $('#sheet').classList.add('hidden'); }
$('#sheet-x').onclick = closeSheet;
$('#sheet').onclick = (e) => { if (e.target.id === 'sheet') closeSheet(); };
function personSheet(p) {
  if (!p || !st) return;
  const pirate = st.role === 'p' && st.alive;
  let h = `<h3><i class="dot" style="--c:${p.color}"></i> ${esc(p.name)}</h3><button class="act" id="sh-wave">👋 ${T('c.wave')}</button>`;
  if (pirate && !p.w) h += `<button class="act danger" id="sh-catch" ${st.kill > 0 ? 'disabled' : ''}>🪝 ${st.kill > 0 ? T('c.catchIn', { s: st.kill }) : T('c.catch')}</button>`;
  if (pirate && p.w) h += `<p class="hint">🏴‍☠️ ${T('c.isPartner')}</p>`;
  openSheet(h);
  $('#sh-wave').onclick = () => { send({ t: 'wave', target: p.id }); closeSheet(); };
  const c = $('#sh-catch'); if (c) c.onclick = () => { send({ t: 'catch', target: p.id }); vib(80); closeSheet(); };
}
$('#badge').onclick = () => {
  if (!st || !st.role) return;
  let h = `<div class="role-mini">${roleHtml()}</div>`;
  if (st.role === 'p' && st.phase === 'play') {
    const ready = st.saboReady, busy = !!st.sabo;
    h += `<h4>${T('c.sabotage')}</h4>`;
    if (busy) h += `<p class="hint">${T('c.saboBusy')}</p>`;
    else if (ready > 0) h += `<p class="hint">${T('c.saboIn', { s: ready })}</p>`;
    else h += `<button class="act danger" data-sabo="apagao">🚨 ${T('c.sApagao')}</button><button class="act" data-sabo="nevoeiro">🌫️ ${T('c.sNevoeiro')}</button>
      <label class="row"><select id="sh-room">${IDS.filter((r) => r !== 'largo').map((r) => `<option value="${r}">${esc(R(r))}</option>`).join('')}</select><button class="act" data-sabo="portas">🔒 ${T('c.sPortas')}</button></label>`;
    if (st.alive && !st.walk && ALCAPOES.includes(st.room)) {
      h += `<h4>${T('c.tunnels')}</h4>` + ALCAPOES.filter((r) => r !== st.room).map((r) => `<button class="act" data-tunnel="${r}">🕳️ ${esc(R(r))}</button>`).join('');
    } else if (st.alive) h += `<p class="hint">${T('c.tunnelsWhere', { rooms: ALCAPOES.map(R).join(', ') })}</p>`;
  }
  openSheet(h);
  for (const b of $$('#sheet [data-sabo]')) b.onclick = () => { send({ t: 'sabo', kind: b.dataset.sabo, room: $('#sh-room')?.value }); vib(40); closeSheet(); };
  for (const b of $$('#sheet [data-tunnel]')) b.onclick = () => { send({ t: 'tunnel', room: b.dataset.tunnel }); closeSheet(); };
};

// ---------------- gaivota ----------------
function msgScreen(emoji, title, text, list = '', btn = null, k = '') {
  $('#msg-emoji').textContent = emoji; $('#msg-title').innerHTML = title; $('#msg-text').innerHTML = text; $('#msg-list').innerHTML = list;
  const b = $('#msg-btn'); b.classList.toggle('hidden', !btn); b.textContent = btn || ''; b.dataset.k = k;
  show('s-msg');
}
function gullScreen() {
  vib([200, 100, 400]);
  msgScreen('🕊️', T('c.caughtT'), T(st.role === 'p' ? 'c.caughtP' : 'c.caughtF'), '', T('c.continue'), 'gull');
}
$('#msg-btn').onclick = () => {
  const k = $('#msg-btn').dataset.k;
  if (k === 'gull') { $('#msg-btn').dataset.k = ''; if (st?.phase === 'play') { renderPlay(); show('s-play'); } }
  if (k === 'again') send({ t: 'again' });
};

// ---------------- reunião e votação ----------------
function renderMeet() {
  const m = st, mt = m.meeting; if (!mt) return;
  const caller = `<b style="color:${mt.callerColor}">${esc(mt.callerName)}</b>`;
  $('#m-title').innerHTML = mt.reason === 'cap' ? `${BONE} ${T('c.mCap')}` : `🔔 ${T('c.mBell')}`;
  $('#m-sub').innerHTML = mt.reason === 'cap' ? T('c.mCapSub', { who: caller, v: `<b style="color:${mt.victim.color}">${esc(mt.victim.name)}</b>`, room: R(mt.room, 'in') }) : T('c.mBellSub', { who: caller });
  clockEnd = performance.now() + m.left * 1000;
  const box = $('#m-vote');
  if (m.phase === 'meeting') box.innerHTML = `<p class="big-hint">🗣️ ${T('c.discuss')}</p>`;
  else if (!m.alive) box.innerHTML = `<p class="big-hint">🕊️ ${T('c.gullNoVote')}</p>`;
  else if (m.voted) {
    const p = m.players.find((q) => q.id === m.voted);
    box.innerHTML = `<p class="big-hint">🗳️ ${m.voted === 'skip' ? T('c.votedSkip') : T('c.voted', { name: esc(p?.name) })}</p><p class="hint">${T('c.waitVotes', { a: m.votes, b: m.voters })}</p>`;
  } else {
    box.innerHTML = `<p class="hint">${T('c.voteNow')}</p><div class="votes">${m.players.filter((p) => p.alive && p.id !== myId).map((p) => `<button data-v="${p.id}"><i class="dot" style="--c:${p.color}"></i>${esc(p.name)}</button>`).join('')}<button data-v="skip" class="skip">⏭️ ${T('c.skip')}</button></div>`;
    for (const b of box.querySelectorAll('[data-v]')) b.onclick = () => { send({ t: 'vote', target: b.dataset.v }); vib(30); };
  }
  renderDiary($('#m-diary'));
}
let clockEnd = 0;
setInterval(() => {
  if (!st || !['meeting', 'voting'].includes(st.phase)) return;
  const s = Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000));
  $('#m-clock').textContent = s + 's';
}, 250);

function renderResult() {
  const r = st.result; if (!r) return;
  const key = JSON.stringify(r.ejected) + st.clock;
  if (resultSeen === key) return; resultSeen = key;
  const e = r.ejected;
  const title = e ? T('c.ejected', { name: `<b style="color:${e.color}">${esc(e.name)}</b>` }) : r.tie ? T('c.tie') : T('c.skipped');
  const sub = e && e.role ? T(e.role === 'p' ? 'c.wasP' : 'c.wasF') : '';
  const me = e && e.id === myId;
  msgScreen(me ? '🚣' : e ? (e.role === 'p' ? '🏴‍☠️' : e.role === 'f' ? '😢' : '🚣') : '🌊', title, (me ? T('c.youEjected') + ' ' : '') + sub);
  if (me) vib(400);
}
function renderEnd() {
  const e = st.end; if (!e) return;
  const won = e.team === st.role;
  const list = e.roles.map((p) => `<li class="${p.role}"><i class="dot" style="--c:${p.color}"></i> ${esc(p.name)} · ${T(p.role === 'p' ? 'role.p' : p.vigia ? 'role.vigia' : 'role.f')}${p.alive ? '' : ' 🕊️'}</li>`).join('');
  msgScreen(won ? '🏆' : e.team === 'f' ? '💡' : '🏴‍☠️', T(won ? 'c.won' : 'c.lost2'), `${T(e.team === 'f' ? 'tv.winF' : 'tv.winP')} ${T('why.' + e.reason)}`, list, T('c.again'), 'again');
}

// ---------------- língua ----------------
$('#ui-lang').innerHTML = LINGUAS.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('');
$('#o-lang').innerHTML = LINGUAS.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('');
$('#ui-lang').value = LANG;
function applyLang() {
  traduzirPagina(LANG);
  $('#name').placeholder = T('c.player');
  if (FROM_TV) $('#btn-cast span').textContent = T('c.enterRoom');
  // manuais em PDF na língua do telemóvel (public/luz/manual/<língua>/), para descarregar
  $('#man-full').href = `../manual/${LANG}/manual.pdf`; $('#man-full').download = `farol-manual-${LANG}.pdf`;
  $('#man-kids').href = `../manual/${LANG}/criancas.pdf`; $('#man-kids').download = `farol-manual-kids-${LANG}.pdf`;
  sair.textos();
  renderLobby();
  if (st && st.phase !== 'lobby') { lastPhase = ''; onState(st); }
}
$('#ui-lang').onchange = () => { LANG = $('#ui-lang').value; store.set('luz.lang', LANG); applyLang(); };

// ---------------- entrar ----------------
applyLang();
// No site publicado entra-se pelo código da TV (sala online, qualquer telemóvel) ou pelo botão do Chromecast.
$('#name').value = store.get('luz.name', store.get('risca.name', store.get('furia.name', '')));
$('#code').value = (params.get('room') || '').toUpperCase();
try { // sem código no endereço: propõe a última sala (para voltar a entrar depois de uma saída sem querer)
  const last = JSON.parse(store.get('luz.last', 'null'));
  if (!$('#code').value && last && Date.now() - last.t < 30 * 60 * 1000) $('#code').value = last.code;
} catch {}

let wakeLock = null;
async function keepAwake() { try { if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
function joinWS(code, name) {
  store.set('luz.name', name);
  store.set('luz.last', JSON.stringify({ code, t: Date.now() }));
  $('#join-err').textContent = '';
  overlay(T('c.connecting'));
  keepAwake();
  transport?.stop?.();
  transport = STATIC_MODE ? onlineTransport(code, name) : new WSTransport(code, name, onMessage);
}
$('#btn-join').onclick = () => {
  const code = $('#code').value.trim().toUpperCase();
  const name = $('#name').value.trim() || T('c.player');
  if (code.length !== 4) { $('#join-err').textContent = T('c.codeLen'); return; }
  joinWS(code, name);
};
try { // página recarregada a meio de um jogo: volta a entrar sozinho
  const last = JSON.parse(store.get('luz.last', 'null'));
  const code = $('#code').value.trim().toUpperCase();
  if (last && code && last.code === code && Date.now() - last.t < 30 * 60 * 1000 && store.get('luz.name', '')) joinWS(code, store.get('luz.name', ''));
} catch {}

// ---------------- Chromecast (Web Sender) ----------------
if (LUZ.CAST_APP_ID !== 'CHANGE_ME') {
  window.__onGCastApiAvailable = (ok) => {
    if (!ok) return;
    const ctx = cast.framework.CastContext.getInstance();
    ctx.setOptions({ receiverApplicationId: LUZ.CAST_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
    $('#btn-cast').classList.remove('hidden');
    const castInfo = () => {
      const s = ctx.getCastState();
      $('#cast-state').textContent = s === cast.framework.CastState.NO_DEVICES_AVAILABLE ? T('c.castNone') : s === cast.framework.CastState.CONNECTED ? T('c.castOn') : T('c.castFound');
    };
    ctx.addEventListener(cast.framework.CastContextEventType.CAST_STATE_CHANGED, castInfo);
    castInfo();
    const startCast = (session) => {
      const name = $('#name').value.trim() || store.get('luz.name', '') || T('c.player');
      store.set('luz.name', name);
      keepAwake();
      transport?.stop?.();
      transport = new CastTransport(session, name, onMessage);
      store.set('luz.cast', String(Date.now()));
      esperaAte = 0;
      overlay(T('c.connectingTV'));
    };
    // Quem esteve ligado à TV há pouco e reabre a página: o Chrome costuma devolver a ligação sozinho ao fim de
    // um instante. Espera-se por ela em vez de mostrar logo o botão, porque pedir uma ligação nova enquanto o
    // Chrome ainda tem a antiga fecha a app na TV e obriga toda a gente a entrar outra vez.
    let esperaAte = Date.now() - Number(store.get('luz.cast', '0')) < 15 * 60 * 1000 ? Date.now() + 7000 : 0;
    if (esperaAte) {
      overlay(T('c.connectingTV'));
      const t = setInterval(() => {
        if (transport || !esperaAte) { clearInterval(t); return; }
        const s = sessaoAberta();
        if (s) { clearInterval(t); startCast(s); return; }
        if (Date.now() > esperaAte) { clearInterval(t); esperaAte = 0; overlay(null); }
      }, 300);
    }
    ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, (e) => {
      if ((e.sessionState === cast.framework.SessionState.SESSION_RESUMED || e.sessionState === cast.framework.SessionState.SESSION_STARTED) && !transport) startCast(ctx.getCurrentSession());
      if (e.sessionState === cast.framework.SessionState.SESSION_ENDED && transport instanceof CastTransport) {
        transport.stop(); transport = null; overlay(null); inGame(false); sair.ligado(false); show('s-join');
        $('#join-err').textContent = T('c.castEnded', { b: $('#btn-cast span').textContent });
      }
    });
    // Já há ligação à TV (o jogador saiu e voltou)? Junta-se a ela: pedir uma sessão nova faria o Chrome
    // reabrir a app na TV a meio da partida.
    const sessaoAberta = () => {
      const s = ctx.getCurrentSession();
      return s && s !== sessaoMorta && s.getSessionState?.() !== cast.framework.SessionState.SESSION_ENDED ? s : null;
    };
    const aberta = sessaoAberta();
    if (aberta && !transport) startCast(aberta);
    $('#btn-cast').onclick = async () => {
      if (esperaAte) return;
      $('#join-err').textContent = '';
      const ja = sessaoAberta();
      if (ja) { if (!(transport instanceof CastTransport) || transport.session !== ja) startCast(ja); else transport.reconnect(); return; }
      try {
        const err = await ctx.requestSession(); if (err) throw err;
        const session = ctx.getCurrentSession(); if (!session) throw 'session';
        startCast(session);
      } catch (e) { $('#join-err').textContent = T('c.castFail') + ' (' + String(e?.code || e?.message || e) + ')'; }
    };
  };
  const s = document.createElement('script');
  s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
  document.head.appendChild(s);
}
// ---------------- partidas grátis e desbloquear o jogo (ver ../anfitriao.js) ----------------
// passe = prova de que este telemóvel comprou o jogo (dado pela função na nuvem depois de confirmar com a Google)
const passe = { get: () => store.get('luz.passe', ''), set: (p) => store.set('luz.passe', p) };
let estadoAnf = null; // { pago, restantes, salasGratis } ou null enquanto o servidor não responde
function enviarPasse() { if (passe.get()) send({ t: 'anfitriao', passe: passe.get() }); }
async function atualizarAnfitriao() {
  if (!ANFITRIAO.ATIVO) return;
  const r = await api('estado', { key: KEY, ...(passe.get() ? { passe: passe.get() } : {}) });
  if (r) estadoAnf = r;
  renderAnf();
}
function renderAnf() {
  const box = $('#anf');
  const mostrar = ANFITRIAO.ATIVO && !!lobby && amLeader() && (!!passe.get() || !!estadoAnf);
  box.classList.toggle('hidden', !mostrar);
  if (!mostrar) return;
  let line, unlock = false;
  if (passe.get() || estadoAnf?.pago) line = T('a.paid');
  else { line = estadoAnf.restantes > 0 ? T('a.trial', { r: estadoAnf.restantes, n: estadoAnf.salasGratis }) : T('a.trial0'); unlock = true; }
  $('#anf-line').textContent = line;
  $('#anf-unlock').classList.toggle('hidden', !unlock);
}
async function abrirPagamento() {
  const n = estadoAnf?.salasGratis || ANFITRIAO.PARTIDAS_GRATIS;
  $('#pay-why').textContent = estadoAnf && estadoAnf.restantes > 0 ? T('a.trial', { r: estadoAnf.restantes, n }) : T('a.trialOver', { n });
  payMsg('');
  const svc = await servicoPlay();
  $('#pay-buy').classList.toggle('hidden', !svc);
  $('#pay-restore').classList.toggle('hidden', !svc);
  $('#pay-store').classList.toggle('hidden', !!svc);
  $('#pay-app').classList.toggle('hidden', !!svc);
  $('#pay-store').href = ANFITRIAO.LOJA;
  $('#pay-buy').textContent = T('a.buyNoPrice');
  $('#pay').classList.remove('hidden');
  if (svc) { const p = await precoPlay(LANG); if (p) $('#pay-buy').textContent = T('a.buy', { p }); }
}
function fecharPagamento() { $('#pay').classList.add('hidden'); }
function payMsg(text, cls = '') { $('#pay-msg').textContent = text; $('#pay-msg').className = 'hint ' + cls; }
// confirma um token de compra na função na nuvem e guarda o passe
async function confirmarCompra(token) {
  const r = await api('comprar', { key: KEY, purchaseToken: token }, 15000);
  if (r?.ok && r.passe) {
    passe.set(r.passe); store.set('luz.compra', '');
    estadoAnf = { ...(estadoAnf || {}), pago: true };
    return 'ok';
  }
  if (!r) { store.set('luz.compra', token); return 'offline'; } // tenta outra vez mais tarde
  return r.estado === 'pendente' ? 'pendente' : 'falhou';
}
function desbloqueado() {
  fecharPagamento();
  toast(T('a.done'));
  enviarPasse();
  renderAnf();
  // a TV tinha recusado começar: agora já dá
  if (amLeader() && lobby?.phase === 'lobby' && lobby.canStart) setTimeout(() => send({ t: 'start' }), 400);
}
$('#pay-buy').onclick = async () => {
  let compra;
  try { compra = await comprarPlay(); } catch (e) { payMsg(T('a.fail') + `\n(${String(e?.name || '')}: ${String(e?.message || e).slice(0, 120)})`, 'no'); return; }
  if (!compra.token) { compra.fechar(false); payMsg(T('a.fail'), 'no'); return; }
  payMsg(T('a.checking'));
  const r = await confirmarCompra(compra.token);
  compra.fechar(r !== 'falhou');
  if (r === 'ok') desbloqueado();
  else if (r === 'offline') { payMsg(T('a.offline')); setTimeout(desbloqueado, 1500); }
  else payMsg(T(r === 'pendente' ? 'a.pending' : 'a.fail'), 'no');
};
$('#pay-restore').onclick = async () => {
  payMsg(T('a.checking'));
  const tokens = await comprasPlay();
  if (!tokens.length) { payMsg(T('a.none') + (diagPlay.txt ? `\n(${diagPlay.txt})` : ''), 'no'); return; }
  let r = 'falhou';
  for (const t of tokens) { r = await confirmarCompra(t); if (r === 'ok' || r === 'offline') break; }
  if (r === 'ok' || r === 'offline') desbloqueado();
  else payMsg(T(r === 'pendente' ? 'a.pending' : 'a.fail'), 'no');
};
$('#pay-back').onclick = fecharPagamento;
$('#anf-unlock').onclick = () => abrirPagamento();
// ao abrir: compra que ficou por confirmar, ou compra feita noutro telemóvel/antes de reinstalar (só na app)
(async () => {
  if (!ANFITRIAO.ATIVO) return;
  // a app Android pergunta à Google Play, ao arrancar, se esta conta já tem o jogo e passa o token em ?compra=
  const daApp = params.get('compra');
  if (daApp && /^[\w.\-:]{11,4095}$/.test(daApp)) {
    try { const u = new URL(location.href); u.searchParams.delete('compra'); history.replaceState(null, '', u); } catch {}
    if (!passe.get()) await confirmarCompra(daApp);
  }
  if (!passe.get() && store.get('luz.compra', '')) await confirmarCompra(store.get('luz.compra', ''));
  if (!passe.get() && await servicoPlay()) { for (const t of await comprasPlay()) if (await confirmarCompra(t) === 'ok') break; }
  await atualizarAnfitriao();
  enviarPasse();
})();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__luzc = { get st() { return st; }, send };
