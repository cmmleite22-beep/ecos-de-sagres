// Ligação ao Firebase partilhada pela TV e pelo comando web: sessão anónima, funções chamáveis
// e leitura em tempo real da vista pública da sala.
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, orderBy, query, type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { emulatorHost, type OuvaiConfig } from './config';
import { AVATARS, LANGS, type Lang, type Player, type Session } from './model';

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
    if (emu) {
      connectAuthEmulator(this.auth, `http://${emu}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(this.db, emu, 8080);
      connectFunctionsEmulator(this.fns, emu, 5001);
    }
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
  };
}
