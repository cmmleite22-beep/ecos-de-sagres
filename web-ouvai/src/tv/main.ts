// Recetor da TV. A TV nunca decide nada do jogo: mostra em tempo real a vista pública da sala que o
// servidor escreve no Firestore. O canal Cast só serve para o telemóvel do anfitrião lhe dizer qual é a sala
// e lhe passar um convite de uso único.
import { Backend, GameError, type RoomView } from '../shared/backend';
import { emulatorHost, readConfig } from '../shared/config';
import { avatarUrl, h, mount } from '../shared/dom';
import { t } from '../shared/i18n';
import { formatPin, groupModesLeftOut, minPlayersFor, joinLink, parseCastMessage, pickLang, type AttachMessage, type Lang } from '../shared/model';
import { qrSvg } from '../shared/qr';
import { tickTimers } from '../shared/timer';
import { startCast, type CastLink } from './cast';
import { Director } from './fx';
import { gameView } from './game';
import { SCORES, Sounds, schedule, type Cue } from './sound';
import { TRACKS, measureTrack } from './music';

type Screen =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'room'; view: RoomView }
  | { kind: 'closed' }
  | { kind: 'error' }
  | { kind: 'unconfigured' };

const STORE_KEY = 'ovr.tv.session';
const root = document.getElementById('app')!;
const config = readConfig();
let lang: Lang = pickLang(navigator.languages || [navigator.language]);
let screen: Screen = { kind: 'idle' };
let online = navigator.onLine;
let stopWatch: (() => void) | null = null;
let currentSession: string | null = null;
let qrFor = '';
let qrNode: SVGSVGElement | null = null;
const seen = new Set<string>();
let clock: () => number = () => Date.now();
// quem pediu ao sistema menos movimento (acessibilidade) vê os mesmos ecrãs sem animações
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const sounds = new Sounds();
const director = new Director(sounds, calm);

function show(next: Screen) { if (next.kind !== 'room') director.reset(); screen = next; render(); }

function logo() { return h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }); }

function message(text: string, extraClass = '') {
  return h('main', { class: `center ${extraClass}` }, logo(), h('p', { class: 'slogan' }, t(lang, 'slogan')), h('p', { class: 'big' }, text));
}

function render() {
  document.documentElement.lang = lang;
  if (screen.kind !== 'room') document.body.setAttribute('data-mode', 'lobby');
  const banner = online ? null : h('div', { class: 'banner', id: 'offline' }, t(lang, 'tvOffline'));
  switch (screen.kind) {
    case 'unconfigured': mount(root, message(t(lang, 'tvNotConfigured'))); return;
    case 'idle': mount(root, message(t(lang, 'tvIdle')), banner); return;
    case 'connecting': mount(root, message(t(lang, 'tvWaitingHost'), 'pulse'), banner); return;
    case 'error': mount(root, message(t(lang, 'tvError')), banner); return;
    case 'closed': mount(root, message(t(lang, 'tvClosed')), banner); return;
    case 'room': {
      const view = screen.view;
      // o palco muda de cor com o modo da ronda (e fica dourado no fim do jogo)
      const ss = view.session!;
      document.body.setAttribute('data-mode', ss.state === 'FINISHED' ? 'final' : ss.round && ss.state !== 'WAITING' ? ss.round.mode : 'lobby');
      const step = director.update(view);
      const el = room(view);
      if (step.fresh) el.classList.add('enter');
      mount(root, el, banner);
      director.after(root, (n) => t(lang, 'points', { n }));
      break;
    }
  }
  tickTimers(clock());
}

function room(view: RoomView): HTMLElement {
  const s = view.session!;
  if (s.state !== 'WAITING') return gameView(lang, view);
  const link = joinLink(config!.joinUrl, s.pin);
  if (qrFor !== link) { qrFor = link; qrNode = qrSvg(link); }
  const missing = Math.max(0, minPlayersFor(s.modes) - view.players.length);
  const status = missing === 0 ? t(lang, groupModesLeftOut(s.modes, view.players.length) ? 'tvFewModes' : 'tvReady') : missing === 1 ? t(lang, 'tvMissingOne') : t(lang, 'tvMissingMany', { n: missing });

  const cards = view.players.map((p) => {
    const fresh = !seen.has(p.uid);
    seen.add(p.uid);
    return h('li', { class: `player${fresh ? ' pop' : ''}${p.connected ? '' : ' off'}`, 'data-uid': p.uid },
      h('img', { src: avatarUrl(p.avatar), alt: '' }),
      h('span', { class: 'name' }, p.name),
      p.isHost ? h('span', { class: 'tag' }, t(lang, 'host')) : !p.connected ? h('span', { class: 'tag grey' }, t(lang, 'offline')) : null);
  });
  // lugares vazios até ao máximo da sala, para se ver quantos ainda cabem
  for (let i = view.players.length; i < s.maxPlayers; i++) cards.push(h('li', { class: 'player empty' }));

  return h('main', { class: 'lobby' },
    h('section', { class: 'join' },
      logo(),
      h('h1', {}, t(lang, 'tvJoinTitle')),
      h('div', { class: 'qr', id: 'qr' }, qrNode as unknown as Node),
      h('p', { class: 'hint' }, t(lang, 'tvScan')),
      h('p', { class: 'hint small' }, t(lang, 'tvOrPin')),
      h('div', { class: 'pin', id: 'pin' }, formatPin(s.pin))),
    h('section', { class: 'people' },
      h('p', { class: 'count', id: 'count' }, t(lang, 'tvPlayers', { n: view.players.length, max: s.maxPlayers })),
      h('ul', { class: `grid n${s.maxPlayers > 6 ? 10 : 6}`, id: 'players' }, ...cards),
      h('p', { class: `status${missing === 0 ? ' ready' : ''}`, id: 'status' }, status)));
}

function watch(backend: Backend, sessionId: string) {
  if (stopWatch) stopWatch();
  currentSession = sessionId;
  seen.clear();
  stopWatch = backend.watchRoom(sessionId, (view) => {
    if (currentSession !== sessionId) return;
    const s = view.session;
    if (!s || s.state === 'CANCELLED') {
      try { localStorage.removeItem(STORE_KEY); } catch { /* sem armazenamento */ }
      show({ kind: 'closed' });
      return;
    }
    lang = s.lang; // a TV fala a língua da sessão
    show({ kind: 'room', view });
  });
}

// Quando a TV demora a abrir (Chromecast «a frio») o anfitrião pode tentar outra vez antes de ela responder: chegam
// então dois convites para a mesma sala e o primeiro já foi substituído pelo segundo. A recusa desse convite antigo
// não pode chegar ao telemóvel antes (ou em vez) da confirmação do novo, por isso espera um pouco e é esquecida
// se, entretanto, a TV já entrou nessa sala.
const STALE_GRACE_MS = 3000;
const attachedAt = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function attach(backend: Backend, m: AttachMessage, link: CastLink | null, senderId?: string) {
  if (screen.kind !== 'room' || currentSession !== m.sessionId) show({ kind: 'connecting' });
  const startedAt = Date.now();
  try {
    await backend.signIn();
    await backend.call('ovrAttachTv', { sessionId: m.sessionId, invite: m.invite });
    attachedAt.set(m.sessionId, Date.now());
    try { localStorage.setItem(STORE_KEY, m.sessionId); } catch { /* sem armazenamento */ }
    watch(backend, m.sessionId);
    if (link) link.reply(senderId, { type: 'attached', sessionId: m.sessionId });
  } catch (e) {
    const reason = e instanceof GameError ? e.reason : 'internal';
    if (reason === 'invite-invalid') {
      await sleep(STALE_GRACE_MS);
      if ((attachedAt.get(m.sessionId) ?? 0) >= startedAt) return; // era um convite antigo: a TV já está nesta sala
    }
    if (link) link.reply(senderId, { type: 'error', sessionId: m.sessionId, reason });
    // se já estávamos a mostrar esta sala, um convite repetido que falha não a tira do ecrã
    if (!(screen.kind === 'room' && currentSession === m.sessionId)) show({ kind: 'error' });
  }
}

function start() {
  window.addEventListener('online', () => { online = true; render(); });
  window.addEventListener('offline', () => { online = false; render(); });
  if (!config) { show({ kind: 'unconfigured' }); return; }
  const backend = new Backend(config);
  clock = () => backend.now();
  setInterval(() => { tickTimers(clock()); director.tick(); }, 200);
  // numa TV com Cast o som toca sozinho; num browser normal só depois de um toque ou de uma tecla
  window.addEventListener('pointerdown', () => sounds.unlock());
  window.addEventListener('keydown', () => sounds.unlock());
  render();

  const link = startCast(config.castNamespace, (m, senderId) => { void attach(backend, m, link, senderId); });

  // a TV recarregou a meio (falha de rede, atualização): retoma a sala em que estava, se ainda tiver acesso
  let saved: string | null = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch { /* sem armazenamento */ }
  if (saved && /^[A-Za-z0-9]{10,40}$/.test(saved)) {
    const id = saved;
    show({ kind: 'connecting' });
    backend.signIn().then(() => { void backend.syncClock(); watch(backend, id); }, () => show({ kind: 'idle' }));
  }

  // só nos testes automáticos (localhost + emuladores): a mensagem que viria pelo canal Cast chega pelo endereço
  if (emulatorHost()) {
    // os testes medem se cada som tem mesmo sinal, num contexto de áudio que não precisa de colunas
    (window as unknown as Record<string, unknown>).__ovrSound = {
      log: sounds.log, state: () => sounds.state(), cues: Object.keys(SCORES),
      track: () => sounds.music.track, tracks: TRACKS, measure: measureTrack,
      peak: async (cue: Cue) => {
        const off = new OfflineAudioContext(1, 44100 * 5, 44100);
        const len = schedule(off, off.destination, cue, 0);
        const data = (await off.startRendering()).getChannelData(0);
        let peak = 0;
        for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
        return { peak, len };
      },
    };
    const p = new URLSearchParams(location.search);
    const m = parseCastMessage({ type: 'attach', sessionId: p.get('sala'), invite: p.get('convite') });
    if (m) void attach(backend, m, null);
  }
}

start();
