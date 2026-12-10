// Ligação ao Firebase partilhada pela TV e pelo comando web: sessão anónima, funções chamáveis
// e leitura em tempo real da vista pública da sala.
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, orderBy, query, serverTimestamp, updateDoc, type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { emulatorHost, type OuvaiConfig } from './config';
import { AVATARS, AWARD_KINDS, CATEGORIES, DEFAULT_POINTS, LANGS, MODES, type Points, type Bet, type Mode, type Lang, type Mine, type Phase, type Player, type PlayerResult, type Round, type Session } from './model';

export class GameError extends Error {
  constructor(readonly reason: string) { super(reason); }
}

export interface RoomView { session: Session | null; players: Player[] }

export class Backend {
  private auth: Auth;
  private db: Firestore;
  private fns: Functions;
  /** Diferença entre o relógio do servidor e o deste aparelho (ms), acertada a cada resposta do servidor. */
  serverOffset = 0;

  constructor(config: OuvaiConfig) {
    const emu = emulatorHost();
    // nos testes usa-se um projeto de demonstração: os emuladores nunca tocam no projeto verdadeiro
    const app = initializeApp(emu ? { ...config.firebase, projectId: 'demo-ouvai' } : config.firebase);
    this.auth = getAuth(app);
    this.db = getFirestore(app);
    this.fns = getFunctions(app, config.functionsRegion);
    // App Check (reCAPTCHA Enterprise): prova ao servidor que o pedido vem destas páginas. Nunca nos testes.
    if (!emu && config.appCheckSiteKey) {
      try {
        initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(config.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
      } catch { /* sem atestado o jogo continua: o servidor só o exige quando se ligar a obrigatoriedade */ }
    }
    if (emu) {
      connectAuthEmulator(this.auth, `http://${emu}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(this.db, emu, 8080);
      connectFunctionsEmulator(this.fns, emu, 5001);
    }
  }

  /** Hora do servidor (ms), para os temporizadores. */
  now(): number { return Date.now() + this.serverOffset; }

  /** Acerta o relógio pelo servidor quando ainda não houve nenhuma chamada (TV ou comando que retoma a sala). */
  async syncClock(): Promise<void> {
    try { await this.call('ovrPing', {}); } catch { /* fica com o relógio do aparelho */ }
  }

  /** A escolha e a resposta deste jogador na ronda em curso (mais ninguém as pode ler). */
  watchMine(sessionId: string, uid: string, onChange: (mine: Mine | null) => void): () => void {
    return onSnapshot(doc(this.db, 'ovr_sessions', sessionId, 'private', uid), (snap) => {
      const d = snap.data();
      onChange(d ? {
        n: num(d.n), bet: toBet(d.bet), answer: typeof d.answer === 'number' ? d.answer : null,
        vote: typeof d.vote === 'string' ? d.vote : null, text: str(d.text), truth: typeof d.truth === 'boolean' ? d.truth : null,
      } : null);
    }, () => onChange(null));
  }

  /** Garante uma sessão anónima (fica guardada no aparelho) e devolve o identificador. */
  signIn(): Promise<string> {
    return new Promise((resolve, reject) => {
      const stop = onAuthStateChanged(this.auth, (user) => {
        stop();
        if (user) resolve(user.uid);
        else signInAnonymously(this.auth).then((c) => resolve(c.user.uid), (e) => reject(toGameError(e)));
      }, (e) => reject(toGameError(e)));
    });
  }

  async call<T extends object>(name: string, data: object): Promise<T> {
    try {
      const sent = Date.now();
      const res = (await httpsCallable(this.fns, name)(data)).data as T & { serverNow?: number };
      if (typeof res.serverNow === 'number') this.serverOffset = res.serverNow - (sent + Date.now()) / 2;
      return res;
    } catch (e) {
      throw toGameError(e);
    }
  }

  /**
   * Segue a sala em tempo real. `onChange` recebe session = null quando a sala deixa de existir
   * ou este aparelho deixa de ter acesso (saiu, sala fechada).
   */
  /** «Continuo aqui»: as regras só deixam o próprio jogador escrever lastSeen, e só com a hora do servidor. */
  async beat(sessionId: string, uid: string): Promise<void> {
    await updateDoc(doc(this.db, 'ovr_sessions', sessionId, 'players', uid), { lastSeen: serverTimestamp() });
  }

  watchRoom(sessionId: string, onChange: (view: RoomView) => void): () => void {
    const view: RoomView = { session: null, players: [] };
    let gotSession = false;
    const emit = () => { if (gotSession) onChange({ session: view.session, players: view.players }); };
    const ref = doc(this.db, 'ovr_sessions', sessionId);
    const stopSession = onSnapshot(ref, (snap) => {
      gotSession = true;
      view.session = snap.exists() ? toSession(snap.id, snap.data()) : null;
      emit();
    }, () => { gotSession = true; view.session = null; emit(); });
    const stopPlayers = onSnapshot(query(collection(ref, 'players'), orderBy('seat')), (snap) => {
      view.players = snap.docs.map((d) => toPlayer(d.id, d.data()));
      emit();
    }, () => { view.players = []; emit(); });
    return () => { stopSession(); stopPlayers(); };
  }
}

function toGameError(e: unknown): GameError {
  if (e instanceof GameError) return e;
  const err = e as { code?: string; details?: { reason?: string } };
  if (err && err.details && typeof err.details.reason === 'string') return new GameError(err.details.reason);
  const code = (err && err.code) || '';
  if (/unavailable|deadline-exceeded|network-request-failed|internal/.test(code) && !navigator.onLine) return new GameError('network');
  if (/unavailable|deadline-exceeded|network-request-failed/.test(code)) return new GameError('network');
  if (/operation-not-allowed|admin-restricted/.test(code)) return new GameError('not-configured');
  return new GameError('internal');
}

type Data = Record<string, unknown>;
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);

export function toSession(id: string, d: Data): Session {
  const lang = str(d.lang) as Lang;
  return {
    id,
    pin: str(d.pin),
    state: str(d.state, 'CANCELLED'),
    hostUid: str(d.hostUid),
    lang: LANGS.indexOf(lang) >= 0 ? lang : 'pt-PT',
    maxPlayers: num(d.maxPlayers, 10),
    playerCount: num(d.playerCount),
    modes: Array.isArray(d.modes) ? d.modes.filter((m): m is string => typeof m === 'string') : [],
    round: toRound(d.round),
    paused: isObj(d.paused) ? { state: str(d.paused.state), remaining: num(d.paused.remaining) } : null,
    awards: Array.isArray(d.awards) ? d.awards.filter(isObj).map((a) => ({
      kind: str(a.kind), value: num(a.value), uids: Array.isArray(a.uids) ? a.uids.filter((u): u is string => typeof u === 'string') : [],
    })).filter((a) => AWARD_KINDS.indexOf(a.kind) >= 0) : [],
    points: toPoints(d.points),
  };
}

const isObj = (v: unknown): v is Data => !!v && typeof v === 'object';
function toPoints(v: unknown): Points {
  const p = { ...DEFAULT_POINTS };
  if (isObj(v)) for (const k of Object.keys(p) as (keyof Points)[]) if (typeof v[k] === 'number') p[k] = v[k] as number;
  return p;
}
/** Hora do Firestore (Timestamp) em milissegundos. */
const millis = (v: unknown): number => (isObj(v) && typeof v.toMillis === 'function' ? (v.toMillis as () => number)() : num(v));
const toBet = (v: unknown): Bet | null => (v === 'vai' || v === 'racha' ? v : null);
const PHASES: readonly string[] = ['countdown', 'bet', 'answer', 'show', 'tell', 'vote', 'reveal', 'over'];
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function toRound(v: unknown): Round | null {
  if (!isObj(v) || PHASES.indexOf(str(v.phase)) < 0) return null;
  let reveal: Round['reveal'] = null;
  if (isObj(v.reveal)) {
    const players: Record<string, PlayerResult> = {};
    const raw = isObj(v.reveal.players) ? v.reveal.players : {};
    for (const uid of Object.keys(raw)) {
      const r = raw[uid];
      if (!isObj(r)) continue;
      players[uid] = { bet: toBet(r.bet), answer: typeof r.answer === 'number' ? r.answer : null, correct: r.correct === true, delta: num(r.delta), bonus: num(r.bonus), vote: r.vote === 'yes' || r.vote === 'no' ? r.vote : null };
    }
    const rv = v.reveal;
    const counts: Record<string, number> = {};
    if (isObj(rv.counts)) for (const uid of Object.keys(rv.counts)) counts[uid] = num(rv.counts[uid]);
    reveal = {
      players, correct: num(rv.correct, -1), fastest: typeof rv.fastest === 'string' ? rv.fastest : null,
      yes: num(rv.yes), no: num(rv.no), approved: rv.approved === true, skipped: rv.skipped === true,
      truth: typeof rv.truth === 'boolean' ? rv.truth : null, why: str(rv.why), fooled: num(rv.fooled),
      counts, top: strings(rv.top),
    };
  }
  const cat = str(v.cat);
  return {
    n: num(v.n), total: num(v.total), phase: str(v.phase) as Phase, deadline: num(v.deadline), startedAt: num(v.startedAt),
    answered: strings(v.answered), kind: v.kind === 'vai' ? 'vai' : 'normal', cat: CATEGORIES.indexOf(cat) >= 0 || /^[a-z0-9_-]{1,30}$/i.test(cat) ? cat : '',
    catName: str(v.catName).slice(0, 40), group: v.group === true,
    q: str(v.q), options: strings(v.options), reveal,
    mode: MODES.indexOf(str(v.mode) as Mode) >= 0 ? (str(v.mode) as Mode) : 'quiz', actor: str(v.actor),
  };
}

export function toPlayer(uid: string, d: Data): Player {
  const avatar = str(d.avatar);
  return {
    uid,
    name: str(d.name),
    avatar: AVATARS.indexOf(avatar) >= 0 ? avatar : AVATARS[0],
    seat: num(d.seat),
    isHost: d.isHost === true,
    connected: d.connected !== false,
    score: num(d.score),
    lastDelta: num(d.lastDelta),
    lastSeen: millis(d.lastSeen),
    away: d.away === true,
  };
}
