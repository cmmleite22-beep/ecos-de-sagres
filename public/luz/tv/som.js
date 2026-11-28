// Sons simples gerados no momento (WebAudio): sem ficheiros para descarregar.
// Nota: quando alguém é apanhado a TV NÃO faz som nenhum — isso seria uma pista para todos.
export class Som {
  constructor() { this.ctx = null; }
  ac() { try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch {} return this.ctx; }
  tone(f, d, type = 'sine', v = 0.15, when = 0) {
    const c = this.ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05);
  }
  play(k) {
    switch (k) {
      case 'join': this.tone(660, 0.15, 'triangle'); this.tone(990, 0.2, 'triangle', 0.12, 0.08); break;
      case 'task': this.tone(880, 0.12, 'sine', 0.08); break;
      case 'alibi': [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, i * 0.09)); break;
      case 'bell': for (let i = 0; i < 3; i++) { this.tone(392, 1.4, 'sine', 0.25, i * 0.55); this.tone(784, 0.9, 'sine', 0.08, i * 0.55); } break;
      case 'horn': this.tone(110, 1.6, 'sawtooth', 0.12); this.tone(116, 1.6, 'sawtooth', 0.1); break;
      case 'fog': this.tone(200, 2, 'sine', 0.08); break;
      case 'fixed': [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.12, i * 0.08)); break;
      case 'vote': this.tone(520, 0.08, 'square', 0.05); break;
      case 'drum': for (let i = 0; i < 6; i++) this.tone(90, 0.18, 'sine', 0.3, i * 0.14); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.14, i * 0.15)); break;
      case 'lose': [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.08, i * 0.2)); break;
      case 'beam': this.tone(1400, 0.05, 'sine', 0.02); break;
    }
  }
}
