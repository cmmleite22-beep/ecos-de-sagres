// O servidor não tem temporizadores: quando o prazo de uma fase passa, os telemóveis da sala pedem para avançar.
// O servidor confirma a hora e a fase, por isso pedidos a mais não fazem nada. Cada telemóvel espera um pouco
// mais consoante o seu lugar, para não pedirem todos ao mesmo tempo.
import { GameError, type Backend } from './backend';
import { ACTIVE_STATES, type Session } from './model';

export class Advancer {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private key = '';

  constructor(private backend: Backend) {}

  update(session: Session | null, seat: number): void {
    const r = session && ACTIVE_STATES.indexOf(session.state) >= 0 ? session.round : null;
    const key = session && r && r.phase !== 'over' ? `${session.id}:${r.n}:${r.phase}:${r.deadline}` : '';
    if (key === this.key) return;
    this.stop();
    this.key = key;
    if (!session || !r || !key) return;
    const wait = r.deadline - this.backend.now() + 250 + seat * 200;
    this.schedule(key, session.id, r.n, r.phase, Math.max(0, wait), 0);
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.key = '';
  }

  private schedule(key: string, sessionId: string, n: number, phase: string, wait: number, tries: number): void {
    this.timer = setTimeout(() => {
      if (this.key !== key) return;
      this.backend.call('ovrAdvance', { sessionId, n, phase }).catch((e) => {
        if (this.key !== key || tries >= 8) return;
        const reason = e instanceof GameError ? e.reason : '';
        // relógios desacertados ou rede a falhar: tenta de novo daqui a pouco
        if (reason === 'too-early') this.schedule(key, sessionId, n, phase, 700, tries + 1);
        else if (reason === 'network' || reason === 'internal') this.schedule(key, sessionId, n, phase, 2000, tries + 1);
      });
    }, wait);
  }
}
