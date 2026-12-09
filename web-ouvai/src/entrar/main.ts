// Comando web: quem lê o QR da TV sem ter a app (iPhone, ou Android sem a app instalada) entra por aqui.
// Usa exatamente as mesmas funções do servidor que a app Android.
import { Backend, GameError, type RoomView } from '../shared/backend';
import { readConfig } from '../shared/config';
import { avatarUrl, h, mount } from '../shared/dom';
import { errorText, t } from '../shared/i18n';
import { AVATARS, LANGS, MIN_PLAYERS, NAME_MAX, cleanName, formatPin, parsePin, pickLang, type Lang } from '../shared/model';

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

function roomView(view: RoomView): HTMLElement {
  const s = view.session!;
  const waiting = s.state === 'WAITING';
  const missing = Math.max(0, MIN_PLAYERS - view.players.length);
  const list = h('ul', { class: 'players', id: 'players' }, ...view.players.map((p) =>
    h('li', { class: `${p.uid === uid ? 'me' : ''}${p.connected ? '' : ' off'}` },
      h('img', { src: avatarUrl(p.avatar), alt: '' }),
      h('span', { class: 'name' }, p.name),
      p.uid === uid ? h('span', { class: 'tag you' }, t(lang, 'you')) : null,
      p.isHost ? h('span', { class: 'tag' }, t(lang, 'host')) : null)));
  const leave = h('button', { type: 'button', class: 'ghost', id: 'leave' }, t(lang, 'leave'));
  leave.addEventListener('click', () => { confirmLeave = true; render(); });
  const yes = h('button', { type: 'button', class: 'danger', id: 'leave-yes', disabled: busy }, t(lang, 'yes'));
  yes.addEventListener('click', () => { void leaveRoom(); });
  const no = h('button', { type: 'button', class: 'ghost', id: 'leave-no' }, t(lang, 'no'));
  no.addEventListener('click', () => { confirmLeave = false; render(); });
  return h('main', {}, h('section', { class: 'card' },
    h('h1', { id: 'room-title' }, t(lang, waiting ? 'lobbyTitle' : 'startingTitle')),
    h('p', { class: 'lead' }, t(lang, waiting ? 'lobbyWait' : 'startingText')),
    h('p', { class: 'pinline' }, `${t(lang, 'roomPin')} `, h('strong', {}, formatPin(s.pin))),
    list,
    waiting && missing > 0 ? h('p', { class: 'hint', id: 'missing' }, missing === 1 ? t(lang, 'lobbyMissingOne') : t(lang, 'lobbyMissingMany', { n: missing })) : null,
    error ? h('p', { class: 'error', role: 'alert' }, error) : null,
    confirmLeave ? h('div', { class: 'confirm' }, h('p', {}, t(lang, 'leaveConfirm')), h('div', { class: 'row' }, no, yes)) : leave));
}

function closedView(): HTMLElement {
  const back = h('button', { type: 'button', class: 'primary', id: 'back' }, t(lang, 'backToJoin'));
  back.addEventListener('click', () => { error = ''; form.pin = ''; show({ kind: 'form' }); });
  return h('main', {}, h('section', { class: 'card' }, h('h1', {}, t(lang, 'closedTitle')), h('p', { class: 'lead' }, t(lang, 'closedText')), back));
}

function watch(id: string) {
  if (!backend) return;
  if (stopWatch) stopWatch();
  sessionId = id;
  store.set(K.session, id);
  stopWatch = backend.watchRoom(id, (view) => {
    if (sessionId !== id) return;
    const s = view.session;
    if (!s || s.state === 'CANCELLED' || s.state === 'FINISHED') { forget(); show({ kind: 'closed' }); return; }
    // enquanto a lista de jogadores ainda não chegou não se mostra uma sala vazia
    if (view.players.length === 0) return;
    if (!view.players.some((p) => p.uid === uid)) { forget(); show({ kind: 'closed' }); return; }
    show({ kind: 'room', view });
  });
}

function forget() {
  if (stopWatch) stopWatch();
  stopWatch = null;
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
  // voltar à sala em que se estava (página fechada sem querer, telemóvel bloqueado), a não ser que o QR seja de outra sala
  const saved = store.get(K.session);
  if (saved && /^[A-Za-z0-9]{10,40}$/.test(saved) && !form.pin) {
    show({ kind: 'loading' });
    backend.signIn().then((u) => { uid = u; watch(saved); }, () => show({ kind: 'form' }));
    return;
  }
  render();
}

start();
