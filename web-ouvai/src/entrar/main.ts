// Comando web: quem lê o QR da TV sem ter a app (iPhone, ou Android sem a app instalada) entra por aqui.
// Usa exatamente as mesmas funções do servidor que a app Android.
import { Backend, GameError, type RoomView } from '../shared/backend';
import { readConfig } from '../shared/config';
import { avatarUrl, h, mount } from '../shared/dom';
import { errorText, t, type TextKey } from '../shared/i18n';
import { Advancer } from '../shared/advance';
import { countdownEl, tickTimers, timerEl } from '../shared/timer';
import { AVATARS, LANGS, MIN_PLAYERS, NAME_MAX, cleanName, formatPin, parsePin, pickLang, ranking, type Bet, type Lang, type Mine } from '../shared/model';

type Screen =
  | { kind: 'form' }
  | { kind: 'loading' }
  | { kind: 'room'; view: RoomView }
  | { kind: 'closed' };

const K = { lang: 'ovr.lang', name: 'ovr.name', avatar: 'ovr.avatar', session: 'ovr.session' };
const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string | null) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* modo privado */ } },
};

const root = document.getElementById('app')!;
const config = readConfig();
const params = new URLSearchParams(location.search);
const savedLang = store.get(K.lang) as Lang | null;
let lang: Lang = savedLang && LANGS.indexOf(savedLang) >= 0 ? savedLang : pickLang(navigator.languages || [navigator.language]);
let screen: Screen = { kind: 'form' };
let form = {
  name: store.get(K.name) || '',
  avatar: AVATARS.indexOf(store.get(K.avatar) || '') >= 0 ? store.get(K.avatar)! : AVATARS[Math.floor(Math.random() * AVATARS.length)],
  pin: parsePin(params.get('pin') || '') || '',
};
let error = '';
let busy = false;
let confirmLeave = false;
let online = navigator.onLine;
let uid = '';
let sessionId: string | null = null;
let stopWatch: (() => void) | null = null;
const backend = config ? new Backend(config) : null;
const advancer = backend ? new Advancer(backend) : null;
let mine: Mine | null = null;
let sent: Mine | null = null;
let stopMine: (() => void) | null = null;
let lastPhase = '';

function show(next: Screen) { screen = next; render(); }

function header() {
  const picker = h('select', { id: 'lang', 'aria-label': t(lang, 'language') },
    ...LANGS.map((l) => h('option', { value: l, selected: l === lang }, l === 'pt-PT' ? 'Português' : l === 'en' ? 'English' : 'Español')));
  picker.addEventListener('change', () => { lang = picker.value as Lang; store.set(K.lang, lang); render(); });
  return h('header', {}, h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }), picker);
}

function render() {
  document.documentElement.lang = lang;
  document.title = `Ou Vai, Ou Racha · ${t(lang, 'joinTitle')}`;
  const banner = online ? null : h('div', { class: 'banner', role: 'status' }, t(lang, 'reconnecting'));
  const body =
    screen.kind === 'form' ? formView()
    : screen.kind === 'loading' ? h('main', { class: 'center' }, h('div', { class: 'spinner', role: 'progressbar' }))
    : screen.kind === 'closed' ? closedView()
    : roomView(screen.view);
  mount(root, header(), banner, body);
  if (backend) tickTimers(backend.now());
}

function formView(): HTMLElement {
  const name = h('input', { id: 'name', type: 'text', maxlength: String(NAME_MAX), autocomplete: 'nickname', placeholder: t(lang, 'namePlaceholder'), value: form.name });
  name.addEventListener('input', () => { form.name = name.value; });
  const pin = h('input', { id: 'pin', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '7', placeholder: '000 000', value: form.pin ? formatPin(form.pin) : '' });
  pin.addEventListener('input', () => {
    const digits = pin.value.replace(/\D/g, '').slice(0, 6);
    form.pin = digits;
    pin.value = digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;
  });
  const avatars = h('div', { class: 'avatars', role: 'radiogroup', 'aria-label': t(lang, 'yourAvatar') },
    ...AVATARS.map((id) => {
      const b = h('button', { type: 'button', class: `avatar${id === form.avatar ? ' on' : ''}`, role: 'radio', 'aria-checked': String(id === form.avatar), 'aria-label': id, 'data-avatar': id },
        h('img', { src: avatarUrl(id), alt: '' }));
      b.addEventListener('click', () => { form.avatar = id; render(); });
      return b;
    }));
  const submit = h('button', { type: 'submit', class: 'primary', id: 'join', disabled: busy }, busy ? t(lang, 'joining') : t(lang, 'join'));
  const el = h('form', { class: 'card', novalidate: true },
    h('h1', {}, t(lang, 'joinTitle')),
    h('label', { for: 'pin' }, t(lang, 'pin')), pin, h('p', { class: 'hint' }, t(lang, 'pinHint')),
    h('label', { for: 'name' }, t(lang, 'yourName')), name,
    h('p', { class: 'label' }, t(lang, 'yourAvatar')), avatars,
    error ? h('p', { class: 'error', id: 'error', role: 'alert' }, error) : null,
    submit);
  el.addEventListener('submit', (e) => { e.preventDefault(); void join(); });
  return h('main', {}, el);
}

function leaveControls(): HTMLElement {
  if (!confirmLeave) {
    const leave = h('button', { type: 'button', class: 'ghost', id: 'leave' }, t(lang, 'leave'));
    leave.addEventListener('click', () => { confirmLeave = true; render(); });
    return leave;
  }
  const yes = h('button', { type: 'button', class: 'danger', id: 'leave-yes', disabled: busy }, t(lang, 'yes'));
  yes.addEventListener('click', () => { void leaveRoom(); });
  const no = h('button', { type: 'button', class: 'ghost', id: 'leave-no' }, t(lang, 'no'));
  no.addEventListener('click', () => { confirmLeave = false; render(); });
  return h('div', { class: 'confirm' }, h('p', {}, t(lang, 'leaveConfirm')), h('div', { class: 'row' }, no, yes));
}

const errorLine = () => (error ? h('p', { class: 'error', id: 'error', role: 'alert' }, error) : null);

/** Botão que pede uma ação ao servidor (o ecrã só muda quando o servidor a aceita). */
function actionButton(id: string, cls: string, label: string, fn: string, extra: object = {}, disabled = false): HTMLButtonElement {
  const b = h('button', { type: 'button', class: cls, id, disabled: busy || disabled }, label);
  b.addEventListener('click', () => { void act(fn, extra); });
  return b;
}

function roomView(view: RoomView): HTMLElement {
  const s = view.session!;
  if (s.state !== 'WAITING') return gameView(view);
  const missing = Math.max(0, MIN_PLAYERS - view.players.length);
  const iAmHost = s.hostUid === uid;
  const list = h('ul', { class: 'players', id: 'players' }, ...view.players.map((p) =>
    h('li', { class: `${p.uid === uid ? 'me' : ''}${p.connected ? '' : ' off'}` },
      h('img', { src: avatarUrl(p.avatar), alt: '' }),
      h('span', { class: 'name' }, p.name),
      p.uid === uid ? h('span', { class: 'tag you' }, t(lang, 'you')) : null,
      p.isHost ? h('span', { class: 'tag' }, t(lang, 'host')) : null)));
  return h('main', {}, h('section', { class: 'card' },
    h('h1', { id: 'room-title' }, t(lang, 'lobbyTitle')),
    h('p', { class: 'lead' }, t(lang, iAmHost ? 'hostNow' : 'lobbyWait')),
    h('p', { class: 'pinline' }, `${t(lang, 'roomPin')} `, h('strong', {}, formatPin(s.pin))),
    list,
    missing > 0 ? h('p', { class: 'hint', id: 'missing' }, missing === 1 ? t(lang, 'lobbyMissingOne') : t(lang, 'lobbyMissingMany', { n: missing })) : null,
    errorLine(),
    // o anfitrião joga na app Android; só fica com este botão quem herda a sala porque o anfitrião saiu a meio
    iAmHost ? actionButton('start', 'primary', t(lang, 'hostStart'), 'ovrStartGame', {}, missing > 0) : null,
    leaveControls()));
}

const LETTERS = ['A', 'B', 'C', 'D'];
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** A minha escolha e resposta nesta ronda: o que o servidor guardou, ou o que acabei de enviar. */
function myRound(n: number): Mine {
  const saved = mine && mine.n === n ? mine : null;
  const local = sent && sent.n === n ? sent : null;
  return { n, bet: (saved && saved.bet) || (local && local.bet) || null, answer: saved && saved.answer !== null ? saved.answer : local ? local.answer : null };
}

function scoreLine(view: RoomView): HTMLElement | null {
  const me = ranking(view.players).filter((x) => x.player.uid === uid)[0];
  if (!me) return null;
  return h('p', { class: 'scoreline', id: 'score' },
    h('strong', {}, t(lang, 'yourScore', { n: me.player.score })), ' · ', t(lang, 'yourPlace', { n: me.place, total: view.players.length }));
}

function gameView(view: RoomView): HTMLElement {
  const s = view.session!;
  const r = s.round;
  const iAmHost = s.hostUid === uid;
  const pausedNow = s.state === 'PAUSED';
  const state = pausedNow && s.paused ? s.paused.state : s.state;
  const frozen = pausedNow && s.paused ? s.paused.remaining : null;
  const hostBar = !iAmHost || s.state === 'FINISHED' ? null
    : pausedNow ? actionButton('resume', 'primary', t(lang, 'hostResume'), 'ovrResumeGame')
    : actionButton('pause', 'ghost', t(lang, 'hostPause'), 'ovrPauseGame');
  const tail = [errorLine(), hostBar, leaveControls()];
  const card = (id: string, ...children: (Node | string | null | undefined | false)[]) =>
    h('main', {}, h('section', { class: 'card game', id }, ...children, ...tail));
  const head = r && r.n > 0 ? h('p', { class: 'roundline', id: 'round' }, t(lang, 'roundOf', { n: r.n, total: r.total }),
    r.cat ? h('span', { class: 'cat' }, t(lang, `cat_${r.cat}` as TextKey)) : null) : null;
  const pauseNote = pausedNow ? h('div', { class: 'pausebox', id: 'paused' }, h('strong', {}, t(lang, 'pausedTitle')), iAmHost ? null : h('span', {}, t(lang, 'pausedText'))) : null;

  if (s.state === 'FINISHED') {
    const rows = ranking(view.players).map(({ player: p, place }) =>
      h('li', { class: p.uid === uid ? 'me' : '' }, h('span', { class: 'place' }, String(place)), h('img', { src: avatarUrl(p.avatar), alt: '' }),
        h('span', { class: 'name' }, p.name), h('span', { class: 'pts' }, t(lang, 'points', { n: p.score }))));
    return card('screen-final', h('h1', {}, t(lang, 'finalTitle')), scoreLine(view), h('ol', { class: 'players final', id: 'final' }, ...rows),
      iAmHost ? actionButton('play-again', 'primary', t(lang, 'hostPlayAgain'), 'ovrPlayAgain') : h('p', { class: 'hint' }, t(lang, 'finalWait')));
  }
  if (!r) return card('screen-wait', h('h1', {}, t(lang, 'startingTitle')), h('p', { class: 'lead' }, t(lang, 'startingText')));
  if (state === 'STARTING' || r.phase === 'countdown') {
    return card('screen-countdown', pauseNote, h('h1', {}, t(lang, 'getReady')), countdownEl(r.deadline, frozen), h('p', { class: 'lead' }, t(lang, 'startingText')));
  }
  const my = myRound(r.n);
  if (r.phase === 'bet') {
    if (my.bet) {
      return card('screen-bet-done', pauseNote, head, h('h1', { id: 'chosen', class: my.bet }, t(lang, my.bet)),
        h('p', { class: 'lead' }, t(lang, my.bet === 'vai' ? 'betChosenVai' : 'betChosenRacha')), h('p', { class: 'hint' }, t(lang, 'waitingOthers')), timerEl(r.deadline, r.startedAt, frozen));
    }
    const bet = (which: Bet, hint: TextKey) => {
      const b = h('button', { type: 'button', class: `betbtn ${which}`, id: `bet-${which}`, disabled: busy || pausedNow }, h('b', {}, t(lang, which)), h('span', {}, t(lang, hint)));
      b.addEventListener('click', () => { void act('ovrSubmitBet', { n: r.n, bet: which }, { n: r.n, bet: which, answer: null }); });
      return b;
    };
    return card('screen-bet', pauseNote, head, h('h1', {}, t(lang, 'betQuestion')), h('p', { class: 'lead' }, t(lang, 'betTheme', { cat: t(lang, `cat_${r.cat}` as TextKey) })),
      timerEl(r.deadline, r.startedAt, frozen), bet('vai', 'betVaiHint'), bet('racha', 'betRachaHint'));
  }
  if (r.phase === 'answer') {
    if (r.kind === 'vai' && my.bet !== 'vai') {
      return card('screen-out', pauseNote, head, h('h1', { class: 'racha' }, t(lang, 'racha')), h('p', { class: 'lead' }, t(lang, 'sittingOut')), timerEl(r.deadline, r.startedAt, frozen));
    }
    const answered = my.answer !== null;
    const opts = r.options.map((o, i) => {
      const b = h('button', { type: 'button', class: `opt o${i}${my.answer === i ? ' picked' : ''}`, 'data-i': String(i), disabled: busy || answered || pausedNow }, h('b', {}, LETTERS[i]), h('span', {}, o));
      b.addEventListener('click', () => { void act('ovrSubmitAnswer', { n: r.n, answer: i }, { n: r.n, bet: my.bet, answer: i }); });
      return b;
    });
    return card('screen-answer', pauseNote, head, h('h2', { id: 'question' }, r.q), timerEl(r.deadline, r.startedAt, frozen), h('div', { class: 'opts', id: 'options' }, ...opts),
      answered ? h('p', { class: 'hint', id: 'sent' }, `${t(lang, 'answerSent')} ${t(lang, 'waitingOthers')}`) : null);
  }
  // revelação
  const res = r.reveal ? r.reveal.players[uid] : undefined;
  const correctText = r.reveal && r.options[r.reveal.correct] ? `${LETTERS[r.reveal.correct]} · ${r.options[r.reveal.correct]}` : '';
  const kind = !res ? 'neutral' : res.correct ? 'ok' : res.bet === 'racha' ? 'neutral' : res.answer === null ? 'bad' : 'bad';
  const title: TextKey = !res || res.bet === 'racha' ? 'resultSafe' : res.correct ? 'resultCorrect' : res.answer === null ? 'resultNoAnswer' : 'resultWrong';
  return card('screen-reveal', pauseNote, head,
    h('div', { class: `result ${kind}`, id: 'result' }, h('strong', {}, t(lang, title)), res ? h('b', { id: 'delta' }, signed(res.delta)) : null),
    res && res.bonus > 0 ? h('p', { class: 'hint', id: 'bonus' }, t(lang, 'fastestBonus')) : null,
    h('p', { class: 'lead', id: 'correct' }, correctText),
    scoreLine(view));
}

/** Pede uma ação de jogo ao servidor. `optimistic` guarda a escolha enquanto a confirmação não chega. */
async function act(fn: string, extra: object, optimistic?: Mine) {
  if (!backend || !sessionId || busy) return;
  busy = true; error = ''; render();
  try {
    await backend.call(fn, { sessionId, ...extra });
    if (optimistic) sent = optimistic;
  } catch (e) {
    error = errorText(lang, e instanceof GameError ? e.reason : 'internal');
  }
  busy = false;
  render();
}

function closedView(): HTMLElement {
  const back = h('button', { type: 'button', class: 'primary', id: 'back' }, t(lang, 'backToJoin'));
  back.addEventListener('click', () => { error = ''; form.pin = ''; show({ kind: 'form' }); });
  return h('main', {}, h('section', { class: 'card' }, h('h1', {}, t(lang, 'closedTitle')), h('p', { class: 'lead' }, t(lang, 'closedText')), back));
}

function watch(id: string) {
  if (!backend) return;
  if (stopWatch) stopWatch();
  if (stopMine) stopMine();
  sessionId = id;
  store.set(K.session, id);
  stopWatch = backend.watchRoom(id, (view) => {
    if (sessionId !== id) return;
    const s = view.session;
    if (!s || s.state === 'CANCELLED') { forget(); show({ kind: 'closed' }); return; }
    // enquanto a lista de jogadores ainda não chegou não se mostra uma sala vazia
    if (view.players.length === 0) return;
    const me = view.players.filter((p) => p.uid === uid)[0];
    if (!me) { forget(); show({ kind: 'closed' }); return; }
    if (advancer) advancer.update(s, me.seat);
    // um erro (por exemplo «o tempo acabou») só fica no ecrã até o jogo mudar de fase
    const phase = `${s.state}:${s.round ? `${s.round.n}:${s.round.phase}` : ''}`;
    if (phase !== lastPhase) { lastPhase = phase; error = ''; }
    show({ kind: 'room', view });
  });
  stopMine = backend.watchMine(id, uid, (m) => { if (sessionId === id) { mine = m; render(); } });
}

function forget() {
  if (stopWatch) stopWatch();
  if (stopMine) stopMine();
  if (advancer) advancer.stop();
  stopWatch = null; stopMine = null; mine = null; sent = null;
  sessionId = null;
  confirmLeave = false;
  store.set(K.session, null);
}

async function join() {
  if (busy) return;
  const name = cleanName(form.name);
  const pin = parsePin(form.pin);
  if (!pin) { error = errorText(lang, 'invalid-pin'); render(); return; }
  if (!name) { error = errorText(lang, 'invalid-name'); render(); return; }
  if (!backend) { error = errorText(lang, 'not-configured'); render(); return; }
  busy = true; error = ''; render();
  try {
    uid = await backend.signIn();
    const r = await backend.call<{ sessionId: string }>('ovrJoinRoom', { pin, name, avatar: form.avatar });
    store.set(K.name, name); store.set(K.avatar, form.avatar);
    busy = false;
    show({ kind: 'loading' });
    watch(r.sessionId);
  } catch (e) {
    busy = false;
    error = errorText(lang, e instanceof GameError ? e.reason : 'internal');
    show({ kind: 'form' });
  }
}

async function leaveRoom() {
  if (!backend || !sessionId || busy) return;
  const id = sessionId;
  busy = true; render();
  try {
    await backend.call('ovrLeaveRoom', { sessionId: id });
    busy = false; error = '';
    forget();
    show({ kind: 'form' });
  } catch (e) {
    busy = false; confirmLeave = false;
    error = errorText(lang, e instanceof GameError ? e.reason : 'internal');
    render();
  }
}

function start() {
  window.addEventListener('online', () => { online = true; render(); });
  window.addEventListener('offline', () => { online = false; render(); });
  if (!backend) { error = errorText(lang, 'not-configured'); render(); return; }
  setInterval(() => tickTimers(backend.now()), 200);
  // voltar à sala em que se estava (página fechada sem querer, telemóvel bloqueado), a não ser que o QR seja de outra sala
  const saved = store.get(K.session);
  if (saved && /^[A-Za-z0-9]{10,40}$/.test(saved) && !form.pin) {
    show({ kind: 'loading' });
    backend.signIn().then((u) => { uid = u; void backend.syncClock(); watch(saved); }, () => show({ kind: 'form' }));
    return;
  }
  render();
}

start();
