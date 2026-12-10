// Música de fundo da TV, ao estilo de um concurso: uma faixa para cada momento do jogo, composta aqui mesmo
// (padrões de bateria, baixo e acordes originais) e tocada pela Web Audio. Não há ficheiros de música.
// A faixa muda com o ecrã; nos últimos segundos de um prazo fica mais apressada; antes da revelação há rufar de tambores.
import { bass, bell, block, clap, crash, hat, hz, kick, pad, snare, stab, tom } from './instruments';

export type Track = 'none' | 'lobby' | 'think' | 'bet' | 'roll' | 'results' | 'victory';
export const TRACKS: Track[] = ['lobby', 'think', 'bet', 'roll', 'results', 'victory'];

/** O que cada passo (uma semicolcheia) de uma faixa precisa de saber. */
export interface Beat {
  ctx: BaseAudioContext; out: AudioNode; t: number;
  /** passo dentro do compasso (0–15), compasso desde o início da faixa, duração de um passo em segundos */
  s: number; bar: number; dt: number;
  late: boolean;
}

interface Song { bpm: number; lateBpm?: number; root: number; chords: number[][]; play(b: Beat, chord: number[], root: number): void }

const at = (list: number[], s: number) => list.indexOf(s) >= 0;
const freqs = (root: number, chord: number[], octave: number) => chord.map((c) => hz(root + c + 12 * octave));

/** Ritmo animado de estúdio: bombo a direito, palmas no 2 e no 4, baixo saltitão e acordes a contratempo. */
function groove(b: Beat, chord: number[], root: number, sparkle: boolean): void {
  const { ctx, out, t, s, bar, dt } = b;
  if (s % 4 === 0) kick(ctx, out, t, 0.75);
  if (s === 4 || s === 12) clap(ctx, out, t, 0.35);
  if (s % 4 === 2) hat(ctx, out, t, 0.12, true);
  else if (s % 2 === 1) hat(ctx, out, t, 0.06);
  const r = root + chord[0];
  if (at([0, 3, 6, 10], s)) bass(ctx, out, t, hz(r - 12), dt * 1.6, 0.28);
  if (at([8, 14], s)) bass(ctx, out, t, hz(r), dt * 1.2, 0.24);
  if (at([3, 6, 11, 14], s)) stab(ctx, out, t, freqs(root, chord, 1), dt * 1.4, 0.07);
  if (sparkle && bar % 2 === 1 && s % 2 === 0) bell(ctx, out, t, hz(root + 24 + chord[(s / 2) % 3] + (s >= 8 ? 12 : 0)), dt * 2, 0.06);
}

const SONGS: Record<Exclude<Track, 'none'>, Song> = {
  // sala de espera: Dó maior, Dó–Lám–Fá–Sol
  lobby: { bpm: 116, root: 48, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], play: (b, c, r) => groove(b, c, r, true) },

  // a pensar: Lá menor, pulsação baixa e relógio; nos últimos segundos acelera e ganha pratos
  think: {
    bpm: 100, lateBpm: 126, root: 45, chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-5, -1, 2]],
    play: ({ ctx, out, t, s, dt, late }, chord, root) => {
      if (s === 0) pad(ctx, out, t, freqs(root, chord, 1), dt * 16, 0.045);
      if (s % 2 === 0) bass(ctx, out, t, hz(root + chord[0] - 12), dt * 0.9, 0.2);
      if (s % 4 === 0) block(ctx, out, t, s % 8 === 0 ? 1900 : 1500, 0.2);
      if (s === 0 || s === 8 || (late && s % 4 === 0)) kick(ctx, out, t, 0.55);
      if (late) {
        hat(ctx, out, t, s % 2 ? 0.05 : 0.09);
        if (s % 2 === 0) block(ctx, out, t + dt, 2300, 0.08);
        if (s % 4 === 2) bell(ctx, out, t, hz(root + 24 + chord[0]), dt, 0.05);
      }
    },
  },

  // VAI ou RACHA: Ré menor, tambores graves e metais a marcar
  bet: {
    bpm: 132, root: 50, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]],
    play: ({ ctx, out, t, s, bar, dt }, chord, root) => {
      if (s % 4 === 0 || s === 14) kick(ctx, out, t, 0.8);
      if (s === 4 || s === 12) snare(ctx, out, t, 0.32);
      if (s % 2 === 0) hat(ctx, out, t, 0.07);
      bass(ctx, out, t, hz(root + chord[0] - (s % 4 === 2 ? 0 : 12)), dt * 0.8, 0.22);
      if (s === 0 || s === 6) stab(ctx, out, t, freqs(root, chord, 0), dt * 2.5, 0.09);
      if (bar % 4 === 3 && s >= 8 && s % 2 === 0) tom(ctx, out, t, 220 - (s - 8) * 15, 0.45);
    },
  },

  // rufar de tambores antes de se saber quem acertou: cada vez mais forte
  roll: {
    bpm: 150, root: 45, chords: [[0, 3, 7]],
    play: ({ ctx, out, t, s, bar, dt }, _c, root) => {
      const k = Math.min(1, (bar * 16 + s) / 48);
      snare(ctx, out, t, 0.06 + 0.16 * k, 0.05);
      snare(ctx, out, t + dt / 2, 0.04 + 0.13 * k, 0.045);
      if (s % 4 === 0) tom(ctx, out, t, 90, 0.25 + 0.25 * k);
      if (s === 0 && bar % 2 === 0) pad(ctx, out, t, [hz(root - 12), hz(root - 5)], dt * 32, 0.05);
    },
  },

  // revelação: Fá maior, mais brilhante do que a sala de espera
  results: { bpm: 122, root: 53, chords: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], play: (b, c, r) => groove(b, c, r, false) },

  // fim do jogo: fanfarra de vitória por cima do ritmo
  victory: {
    bpm: 126, root: 48, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
    play: (b, chord, root) => {
      groove(b, chord, root, false);
      const { ctx, out, t, s, bar, dt } = b;
      if (bar === 0 && s === 0) crash(ctx, out, t, 0.3);
      // melodia original em colcheias (graus acima de Dó): uma frase por compasso, repetida a cada 4
      const tune = [[7, 12, 16, 19, 19, -1, -1, -1], [21, 19, 17, 21, 19, -1, 16, -1], [19, 16, 14, 11, 12, 14, 16, -1], [12, -1, -1, -1, 24, -1, -1, -1]];
      if (s % 2 === 0) {
        const step = tune[bar % 4][s / 2];
        if (step >= 0) { bell(ctx, out, t, hz(root + 12 + step), dt * 3, 0.1); stab(ctx, out, t, [hz(root + 12 + step)], dt * 1.8, 0.04, 'square'); }
      }
    },
  },
};

export function songOf(track: Exclude<Track, 'none'>) { return SONGS[track]; }

/** Toca um passo de uma faixa (serve à música a sério e aos testes, num contexto sem colunas). */
export function playStep(track: Exclude<Track, 'none'>, b: Beat): void {
  const song = SONGS[track];
  const chord = song.chords[b.bar % song.chords.length];
  song.play(b, chord, song.root);
}

/** Duração de um passo (semicolcheia) em segundos. */
export function stepLen(track: Exclude<Track, 'none'>, late: boolean): number {
  const song = SONGS[track];
  return 60 / (late && song.lateBpm ? song.lateBpm : song.bpm) / 4;
}

const LOOKAHEAD = 0.18;
const LEVEL = 0.6;

/** Toca as faixas sem parar, marcando as notas um pouco à frente do relógio do áudio (assim nunca se atrasam). */
export class Music {
  track: Track = 'none';
  private late = false;
  private bus: GainNode | null = null;
  private step = 0;
  private next = 0;
  private timer: number | null = null;
  private level = 1;
  private out: GainNode | null = null;

  constructor(private readonly audio: () => { ctx: AudioContext; out: AudioNode } | null) {}

  set(track: Track): void {
    if (track === this.track) return;
    this.track = track;
    const a = this.audio();
    if (!a) return;
    const { ctx } = a;
    if (!this.out) { this.out = ctx.createGain(); this.out.gain.value = LEVEL; this.out.connect(a.out); }
    const old = this.bus;
    if (old) {
      const now = ctx.currentTime;
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(old.gain.value, now);
      old.gain.linearRampToValueAtTime(0, now + 0.35);
      window.setTimeout(() => { try { old.disconnect(); } catch { /* já desligado */ } }, 900);
    }
    this.bus = null;
    if (track === 'none') { this.stop(); return; }
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(this.out);
    this.step = 0;
    this.next = ctx.currentTime + 0.06;
    if (this.timer === null) this.timer = window.setInterval(() => this.pump(), 40);
    this.pump();
  }

  /** Últimos segundos do prazo: a faixa «a pensar» acelera. */
  setLate(late: boolean): void { this.late = late; }

  /** Baixa a música (pausa, ou um som importante por cima) sem a parar. */
  duck(level: number, seconds = 0): void {
    const a = this.audio();
    if (!a || !this.out) { this.level = level; return; }
    const now = a.ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(LEVEL * level, now + 0.08);
    if (seconds > 0) { g.setValueAtTime(LEVEL * level, now + seconds); g.linearRampToValueAtTime(LEVEL * this.level, now + seconds + 0.5); }
    else this.level = level;
  }

  private stop(): void {
    if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; }
  }

  private pump(): void {
    const a = this.audio();
    if (!a || !this.bus || this.track === 'none') return;
    const { ctx } = a;
    // o browser ainda não deixa tocar: não acumula notas para depois
    if (ctx.state !== 'running') { this.next = ctx.currentTime + 0.06; return; }
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.02;
    const track = this.track;
    while (this.next < ctx.currentTime + LOOKAHEAD) {
      const dt = stepLen(track, this.late);
      try { playStep(track, { ctx, out: this.bus, t: this.next, s: this.step % 16, bar: Math.floor(this.step / 16), dt, late: this.late }); } catch { /* segue sem esta nota */ }
      this.step++;
      this.next += dt;
    }
  }
}

/** Toca dois compassos de uma faixa num contexto sem colunas e mede o sinal (para os testes). */
export async function measureTrack(track: Exclude<Track, 'none'>, late = false): Promise<{ peak: number; rms: number; seconds: number }> {
  const dt = stepLen(track, late);
  const seconds = dt * 32;
  const off = new OfflineAudioContext(1, Math.ceil(44100 * (seconds + 0.5)), 44100);
  const out = off.createGain();
  out.gain.value = LEVEL;
  out.connect(off.destination);
  for (let i = 0; i < 32; i++) playStep(track, { ctx: off, out, t: 0.02 + i * dt, s: i % 16, bar: Math.floor(i / 16), dt, late });
  const data = (await off.startRendering()).getChannelData(0);
  let peak = 0, sum = 0;
  for (let i = 0; i < data.length; i++) { const v = Math.abs(data[i]); peak = Math.max(peak, v); sum += v * v; }
  return { peak, rms: Math.sqrt(sum / data.length), seconds };
}
