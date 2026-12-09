// Sons da TV, feitos na hora com a Web Audio (sem ficheiros de som: nada para descarregar nem licenciar).
// Se a TV ou o browser não deixarem tocar, o jogo segue igual, em silêncio.
export type Cue = 'join' | 'start' | 'tick' | 'question' | 'bet' | 'answered' | 'reveal' | 'final' | 'pause';

interface Note { f: number; at: number; dur: number; type?: OscillatorType; gain?: number; to?: number }

const n = (f: number, at: number, dur: number, type: OscillatorType = 'triangle', gain = 0.5, to?: number): Note => ({ f, at, dur, type, gain, to });

/** Cada som é uma pequena pauta: frequência (Hz), início e duração (s). */
export const SCORES: Record<Cue, Note[]> = {
  join: [n(660, 0, 0.09), n(990, 0.09, 0.14)],
  start: [n(392, 0, 0.12), n(523, 0.12, 0.12), n(659, 0.24, 0.12), n(784, 0.36, 0.32)],
  tick: [n(1000, 0, 0.05, 'sine', 0.35)],
  question: [n(300, 0, 0.22, 'sine', 0.35, 900), n(1175, 0.22, 0.16)],
  bet: [n(110, 0, 0.5, 'sawtooth', 0.3, 220), n(233, 0.5, 0.16, 'square', 0.25), n(311, 0.68, 0.5, 'square', 0.25)],
  answered: [n(1320, 0, 0.07, 'sine', 0.25)],
  reveal: [n(523, 0, 0.1), n(659, 0.1, 0.1), n(784, 0.2, 0.1), n(523, 0.32, 0.5, 'triangle', 0.3), n(659, 0.32, 0.5, 'triangle', 0.3), n(784, 0.32, 0.5, 'triangle', 0.3), n(1047, 0.32, 0.5, 'triangle', 0.3)],
  final: [n(523, 0, 0.14), n(523, 0.16, 0.14), n(523, 0.32, 0.14), n(659, 0.48, 0.4), n(587, 0.9, 0.14), n(659, 1.06, 0.14),
    n(523, 1.22, 0.9, 'triangle', 0.3), n(659, 1.22, 0.9, 'triangle', 0.3), n(784, 1.22, 0.9, 'triangle', 0.3), n(1047, 1.22, 0.9, 'triangle', 0.35)],
  pause: [n(440, 0, 0.14), n(330, 0.14, 0.22)],
};

/** Marca as notas de um som num contexto de áudio (o verdadeiro ou um de teste). Devolve a duração em segundos. */
export function schedule(ctx: BaseAudioContext, out: AudioNode, cue: Cue, t0: number): number {
  let end = 0;
  for (const note of SCORES[cue]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = t0 + note.at;
    osc.type = note.type || 'triangle';
    osc.frequency.setValueAtTime(note.f, at);
    if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, at + note.dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(note.gain || 0.5, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + note.dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + note.dur + 0.02);
    end = Math.max(end, note.at + note.dur);
  }
  return end;
}

type Ctor = new () => AudioContext;

export class Sounds {
  /** Últimos sons pedidos (para os testes e para diagnosticar uma TV sem som). */
  readonly log: Cue[] = [];
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private broken = false;

  private context(): AudioContext | null {
    if (this.broken) return null;
    if (!this.ctx) {
      const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
      const C = w.AudioContext || w.webkitAudioContext;
      if (!C) { this.broken = true; return null; }
      try {
        this.ctx = new C();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      } catch { this.broken = true; return null; }
    }
    return this.ctx;
  }

  /** «running» quando o som pode sair; «suspended» quando o browser ainda o está a impedir. */
  state(): string { return this.broken ? 'unavailable' : this.ctx ? this.ctx.state : 'idle'; }

  /** Num browser normal o som só é autorizado depois de um toque ou de uma tecla; numa TV com Cast não é preciso. */
  unlock(): void {
    const ctx = this.context();
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  play(cue: Cue): void {
    this.log.push(cue);
    if (this.log.length > 60) this.log.shift();
    const ctx = this.context();
    if (!ctx || !this.master) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      schedule(ctx, this.master, cue, ctx.currentTime + 0.02);
    } catch { /* sem som, o jogo continua */ }
  }
}
