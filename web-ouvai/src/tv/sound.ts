// Sons da TV, feitos na hora com a Web Audio (sem ficheiros de som: nada para descarregar nem licenciar).
// Se a TV ou o browser não deixarem tocar, o jogo segue igual, em silêncio.
// A música de fundo (music.ts) passa pelo mesmo volume geral e baixa sozinha quando toca um destes sons.
import { applause, crash } from './instruments';
import { Music } from './music';

export type Cue = 'join' | 'start' | 'tick' | 'question' | 'bet' | 'answered' | 'reveal' | 'final' | 'pause' | 'applause' | 'fail';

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
  // palmas da plateia (o ruído é feito à parte, em EXTRA); fica só um brilho a abrir
  applause: [n(1568, 0, 0.18, 'sine', 0.2), n(2093, 0.08, 0.3, 'sine', 0.18)],
  // «ohhh» da plateia quando ninguém acerta: quatro notas a descer, a última a tremer
  fail: [n(392, 0, 0.3, 'sawtooth', 0.22, 370), n(370, 0.32, 0.3, 'sawtooth', 0.22, 349), n(349, 0.64, 0.3, 'sawtooth', 0.22, 330), n(330, 0.96, 0.8, 'sawtooth', 0.22, 300)],
};

/** Sons que não são só notas: palmas e pratos, feitos de ruído. */
const EXTRA: Partial<Record<Cue, (ctx: BaseAudioContext, out: AudioNode, t0: number) => number>> = {
  applause: (ctx, out, t0) => { crash(ctx, out, t0, 0.25); return applause(ctx, out, t0 + 0.05, 2.4, 0.55) + 0.05; },
  final: (ctx, out, t0) => applause(ctx, out, t0 + 1.6, 2.8, 0.3) + 1.6,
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
  const extra = EXTRA[cue];
  if (extra) end = Math.max(end, extra(ctx, out, t0));
  return end;
}

type Ctor = new () => AudioContext;

export class Sounds {
  /** Últimos sons pedidos (para os testes e para diagnosticar uma TV sem som). */
  readonly log: Cue[] = [];
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private broken = false;
  readonly music = new Music(() => (this.context() && this.master ? { ctx: this.ctx!, out: this.master } : null));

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
      const len = schedule(ctx, this.master, cue, ctx.currentTime + 0.02);
      // os sons do jogo ouvem-se por cima da música
      if (cue !== 'tick' && cue !== 'answered') this.music.duck(0.45, len);
    } catch { /* sem som, o jogo continua */ }
  }
}
