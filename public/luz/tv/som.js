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
      case 'lock': this.tone(180, 0.09, 'square', 0.1); this.tone(120, 0.16, 'square', 0.12, 0.1); break;
      case 'gavel': this.tone(240, 0.12, 'triangle', 0.25); this.tone(240, 0.2, 'triangle', 0.25, 0.22); break;
      case 'tick': this.tone(1000, 0.04, 'square', 0.04); break;
      case 'alarm': this.tone(740, 0.18, 'square', 0.05); this.tone(590, 0.18, 'square', 0.05, 0.2); break;
      case 'found': [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.13, i * 0.1)); break;
      case 'oops': this.tone(330, 0.5, 'sine', 0.14); this.tone(247, 0.9, 'sine', 0.14, 0.35); break;
    }
  }

  // ---------------- som ambiente ----------------
  // Mar, vento e uma nota grave, tudo gerado na hora. Baixinho, para não tapar as vozes na sala:
  // quase mudo nas reuniões, mais tenso com o farol apagado. Estados: off, lobby, night, fog, danger, meeting.
  montar() {
    const c = this.ac(); if (!c || this.amb) return;
    const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 6; } // ruído castanho
    const fade = c.sampleRate / 4; for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[d.length - 1 - i] *= k; }
    const noise = () => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.start(); return n; };
    const master = c.createGain(); master.gain.value = 0; master.connect(c.destination);
    // mar: ruído grave que sobe e desce como as ondas
    const seaF = c.createBiquadFilter(); seaF.type = 'lowpass'; seaF.frequency.value = 520;
    const sea = c.createGain(); sea.gain.value = 0.5;
    const lfo = c.createOscillator(), lfoG = c.createGain(); lfo.frequency.value = 0.11; lfoG.gain.value = 0.35; lfo.connect(lfoG); lfoG.connect(sea.gain); lfo.start();
    noise().connect(seaF); seaF.connect(sea); sea.connect(master);
    // vento: ruído mais agudo, a assobiar devagar
    const windF = c.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 700; windF.Q.value = 2.5;
    const wind = c.createGain(); wind.gain.value = 0;
    const wl = c.createOscillator(), wlG = c.createGain(); wl.frequency.value = 0.07; wlG.gain.value = 260; wl.connect(wlG); wlG.connect(windF.frequency); wl.start();
    noise().connect(windF); windF.connect(wind); wind.connect(master);
    // nota grave
    const drone = c.createGain(); drone.gain.value = 0;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator(), tense = c.createGain();
    o1.frequency.value = 55; o2.frequency.value = 82.6; o3.type = 'triangle'; o3.frequency.value = 58.3; tense.gain.value = 0;
    o1.connect(drone); o2.connect(drone); o3.connect(tense); tense.connect(drone); drone.connect(master);
    o1.start(); o2.start(); o3.start();
    this.amb = { master, wind, drone, tense, lfo };
  }
  mood(m) {
    if (m === this.moodNow) return;
    if (m !== 'off' && !this.amb) this.montar();
    const a = this.amb, c = this.ctx; if (!a || !c) return;
    if (c.state !== 'running') return; // o navegador ainda não deixou tocar: tenta outra vez no próximo estado
    this.moodNow = m;
    //            volume  vento  grave  tensão  ondas/s
    const M = { off: [0, 0, 0, 0, 0.11], lobby: [0.10, 0.10, 0, 0, 0.11], night: [0.13, 0.22, 0.05, 0, 0.11], fog: [0.14, 0.5, 0.07, 0.3, 0.09], danger: [0.16, 0.35, 0.10, 1, 0.2], meeting: [0.04, 0.1, 0, 0, 0.11] }[m] || [0, 0, 0, 0, 0.11];
    const t = c.currentTime, to = (p, v) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.8); };
    to(a.master.gain, M[0]); to(a.wind.gain, M[1]); to(a.drone.gain, M[2]); to(a.tense.gain, M[3]); to(a.lfo.frequency, M[4]);
    clearTimeout(this.noteT);
    if (m === 'night' || m === 'fog' || m === 'lobby') this.nota();
  }
  // de vez em quando, duas notas calmas ao longe
  nota() {
    this.noteT = setTimeout(() => {
      const esc = [220, 261.6, 293.7, 329.6, 392, 440], f = esc[Math.floor(Math.random() * esc.length)];
      const v = this.moodNow === 'lobby' ? 0.035 : 0.025;
      this.tone(f, 3.5, 'sine', v); this.tone(f * 1.5, 3, 'sine', v * 0.6, 0.9);
      this.nota();
    }, 9000 + Math.random() * 9000);
  }
}
