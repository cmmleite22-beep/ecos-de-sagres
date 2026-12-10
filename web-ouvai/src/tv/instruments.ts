// Instrumentos de estúdio feitos na hora com a Web Audio: bombo, tarola, palmas, pratos, baixo, acordes e sinos.
// Nada é gravado nem copiado: cada som é uma receita de osciladores e ruído, por isso a música é toda original.

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Um segundo de ruído branco por contexto de áudio (é a matéria-prima das baterias e das palmas). */
function noise(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    // gerador fixo: o mesmo ruído em todas as TVs (e nos testes)
    let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x3fffffff) - 1; }
    noiseCache.set(ctx, b);
  }
  return b;
}

export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function env(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function burst(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, filter: BiquadFilterType, freq: number, q = 0.8, offset = 0): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f);
  f.connect(out);
  src.start(t, offset % 0.9);
  src.stop(t + dur + 0.02);
}

function tone(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, dur: number, type: OscillatorType, to?: number, detune = 0): void {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.detune.value = detune;
  o.connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function kick(ctx: BaseAudioContext, out: AudioNode, t: number, g = 0.9): void {
  tone(ctx, env(ctx, out, t, g, 0.004, 0.28), t, 150, 0.3, 'sine', 42);
}

export function snare(ctx: BaseAudioContext, out: AudioNode, t: number, g = 0.5, decay = 0.14): void {
  burst(ctx, env(ctx, out, t, g, 0.002, decay), t, decay + 0.02, decay < 0.1 ? 'bandpass' : 'highpass', decay < 0.1 ? 2600 : 1400, 0.7, t * 7);
  tone(ctx, env(ctx, out, t, g * 0.5, 0.002, Math.min(decay, 0.08)), t, 200, 0.1, 'triangle', 140);
}

export function clap(ctx: BaseAudioContext, out: AudioNode, t: number, g = 0.45): void {
  for (const dt of [0, 0.011, 0.023]) burst(ctx, env(ctx, out, t + dt, g * 0.7, 0.001, 0.02), t + dt, 0.03, 'bandpass', 1500, 1.2, t * 3 + dt);
  burst(ctx, env(ctx, out, t + 0.03, g, 0.001, 0.13), t + 0.03, 0.15, 'bandpass', 1300, 1, t * 5);
}

export function hat(ctx: BaseAudioContext, out: AudioNode, t: number, g = 0.18, open = false): void {
  burst(ctx, env(ctx, out, t, g, 0.001, open ? 0.2 : 0.035), t, open ? 0.22 : 0.05, 'highpass', 7500, 0.7, t * 11);
}

export function crash(ctx: BaseAudioContext, out: AudioNode, t: number, g = 0.35): void {
  burst(ctx, env(ctx, out, t, g, 0.003, 1.4), t, 1.45, 'highpass', 4500, 0.5, t * 13);
}

export function tom(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, g = 0.6): void {
  tone(ctx, env(ctx, out, t, g, 0.003, 0.3), t, f, 0.32, 'sine', f * 0.6);
}

/** «Tic-tac» de relógio de madeira. */
export function block(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, g = 0.25): void {
  tone(ctx, env(ctx, out, t, g, 0.001, 0.035), t, f, 0.04, 'sine');
}

export function bass(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, dur: number, g = 0.35): void {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 5;
  lp.frequency.setValueAtTime(1400, t);
  lp.frequency.exponentialRampToValueAtTime(220, t + dur);
  lp.connect(env(ctx, out, t, g, 0.005, dur));
  tone(ctx, lp, t, f, dur, 'sawtooth');
  tone(ctx, lp, t, f / 2, dur, 'square');
}

/** Acorde curto e brilhante, como os metais de uma banda de estúdio. */
export function stab(ctx: BaseAudioContext, out: AudioNode, t: number, freqs: number[], dur: number, g = 0.12, type: OscillatorType = 'sawtooth'): void {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, t);
  lp.frequency.exponentialRampToValueAtTime(900, t + dur);
  lp.connect(env(ctx, out, t, g, 0.008, dur));
  for (const f of freqs) { tone(ctx, lp, t, f, dur, type, undefined, -6); tone(ctx, lp, t, f, dur, type, undefined, 6); }
}

/** Acorde suave e longo, por baixo de tudo. */
export function pad(ctx: BaseAudioContext, out: AudioNode, t: number, freqs: number[], dur: number, g = 0.06): void {
  const v = ctx.createGain();
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(g, t + dur * 0.3);
  v.gain.setValueAtTime(g, t + dur * 0.7);
  v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  v.connect(out);
  for (const f of freqs) { tone(ctx, v, t, f, dur, 'triangle', undefined, -8); tone(ctx, v, t, f, dur, 'triangle', undefined, 8); }
}

export function bell(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, dur: number, g = 0.14): void {
  tone(ctx, env(ctx, out, t, g, 0.003, dur), t, f, dur, 'sine');
  tone(ctx, env(ctx, out, t, g * 0.35, 0.002, dur * 0.4), t, f * 3, dur * 0.4, 'sine');
}

/** Plateia a bater palmas: centenas de palmas pequenas, cada uma no seu momento, a subir e a desvanecer. */
export function applause(ctx: BaseAudioContext, out: AudioNode, t: number, dur = 2.6, g = 0.5): number {
  let s = 777;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const count = Math.round(dur * 34);
  for (let i = 0; i < count; i++) {
    const at = rnd() * dur;
    // sobe depressa, aguenta e desvanece no último terço
    const k = at < 0.25 ? at / 0.25 : at > dur * 0.6 ? Math.max(0.05, (dur - at) / (dur * 0.4)) : 1;
    const f = 900 + rnd() * 1600;
    burst(ctx, env(ctx, out, t + at, g * (0.35 + rnd() * 0.65) * k, 0.001, 0.03 + rnd() * 0.03), t + at, 0.07, 'bandpass', f, 1.5, i * 0.031);
  }
  // o «mar» de palmas por trás
  const bed = ctx.createGain();
  bed.gain.setValueAtTime(0.0001, t);
  bed.gain.exponentialRampToValueAtTime(g * 0.25, t + 0.3);
  bed.gain.setValueAtTime(g * 0.25, t + dur * 0.6);
  bed.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  bed.connect(out);
  burst(ctx, bed, t, dur, 'bandpass', 1800, 0.6, 0.2);
  return dur;
}
