// Presença no comando web: dar sinal de vida e pedir ao servidor que marque quem desapareceu.
import type { Backend, RoomView } from './backend';

/** Iguais aos do servidor (functions-ouvai/src/config.ts). O servidor é que decide: aqui só se pede. */
export const BEAT_MS = 25_000;
export const STALE_MS = 70_000;
/** Nunca pedir a limpeza mais do que uma vez neste intervalo. */
const SWEEP_EVERY_MS = 20_000;
/** Durante o jogo quem avança de fase já faz a limpeza; nestes estados ninguém avança, por isso pede-se. */
const IDLE = ['WAITING', 'PAUSED', 'FINISHED'];

export class Presence {
  private timer: ReturnType<typeof setInterval> | null = null;
  private sessionId: string | null = null;
  private lastSweep = 0;
  private view: RoomView | null = null;
  private readonly onVisible = () => { if (document.visibilityState === 'visible') this.beat(); };

  constructor(private readonly backend: Backend, private readonly uid: () => string) {}

  start(sessionId: string): void {
    if (this.sessionId === sessionId && this.timer) return;
    this.stop();
    this.sessionId = sessionId;
    this.beat();
    // a cada sinal volta a ver a sala: um anfitrião que desaparece em silêncio não muda nada no Firestore
    this.timer = setInterval(() => { this.beat(); if (this.view) this.update(this.view); }, BEAT_MS);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.sessionId = null;
    this.view = null;
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  /** A cada mudança na sala: se eu fiquei ausente (perdi a rede) ou alguém deixou de dar sinal, pede ao servidor. */
  update(view: RoomView): void {
    const s = view.session;
    if (!s || !this.sessionId) return;
    this.view = view;
    const me = view.players.filter((p) => p.uid === this.uid())[0];
    const now = this.backend.now();
    const iWasAway = !!me && me.away && !me.connected;
    const someoneGone = IDLE.indexOf(s.state) >= 0
      && view.players.some((p) => p.connected && p.uid !== this.uid() && p.lastSeen > 0 && p.lastSeen < now - STALE_MS);
    if ((iWasAway || someoneGone) && now - this.lastSweep > SWEEP_EVERY_MS) this.sweep();
  }

  private beat(): void {
    const id = this.sessionId;
    if (!id) return;
    void this.backend.beat(id, this.uid()).catch(() => undefined); // sem rede: tenta outra vez no próximo sinal
  }

  private sweep(): void {
    const id = this.sessionId;
    if (!id) return;
    this.lastSweep = this.backend.now();
    void this.backend.call('ovrSweep', { sessionId: id }).catch(() => undefined);
  }
}
