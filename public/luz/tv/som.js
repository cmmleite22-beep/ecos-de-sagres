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
    // 8 s de ruído castanho que se repete sem costura (o fim mistura-se com o início) e com volume normalizado
    const N = c.sampleRate * 8, F = c.sampleRate, x = new Float32Array(N + F);
    let last = 0, sum = 0; for (let i = 0; i < x.length; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; x[i] = last; sum += last * last; }
    const norm = 0.25 / (Math.sqrt(sum / x.length) || 1);
    const buf = c.createBuffer(1, N, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < N; i++) { const k = i < F ? i / F : 1; d[i] = (x[i] * k + (i < F ? x[N + i] * (1 - k) : 0)) * norm; }
    const noise = (at) => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.start(0, at); return n; };
    const master = c.createGain(); master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); master.connect(comp); comp.connect(c.destination); // nunca distorce
    // mar: ruído grave que sobe e desce como as ondas
    const seaF = c.createBiquadFilter(); seaF.type = 'lowpass'; seaF.frequency.value = 1100;
    const sea = c.createGain(); sea.gain.value = 0.85;
    const lfo = c.createOscillator(), lfoG = c.createGain(); lfo.frequency.value = 0.11; lfoG.gain.value = 0.3; // as ondas sobem e descem, mas nunca chegam ao silêncio lfo.connect(lfoG); lfoG.connect(sea.gain); lfo.start();
    noise(0).connect(seaF); seaF.connect(sea); sea.connect(master);
    // vento: ruído mais agudo, a assobiar devagar
    const windF = c.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 900; windF.Q.value = 1.2;
    const wind = c.createGain(); wind.gain.value = 0;
    const wl = c.createOscillator(), wlG = c.createGain(); wl.frequency.value = 0.07; wlG.gain.value = 260; wl.connect(wlG); wlG.connect(windF.frequency); wl.start();
    noise(3.3).connect(windF); windF.connect(wind); wind.connect(master);
    // nota grave
    const drone = c.createGain(); drone.gain.value = 0;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator(), tense = c.createGain();
    o1.frequency.value = 55; o2.frequency.value = 82.6; o3.type = 'triangle'; o3.frequency.value = 58.3; tense.gain.value = 0;
    o1.connect(drone); o2.connect(drone); o3.connect(tense); tense.connect(drone); drone.connect(master);
    o1.start(); o2.start(); o3.start();
    this.amb = { master, wind, drone, tense, lfo, comp };
  }
  mood(m) {
    if (m === this.moodNow) return;
    if (m !== 'off' && !this.amb) this.montar();
    const a = this.amb, c = this.ctx; if (!a || !c) return;
    if (c.state !== 'running') return; // o navegador ainda não deixou tocar: tenta outra vez no próximo estado
    this.moodNow = m;
    //            volume  vento  grave  tensão  ondas/s
    const M = { off: [0, 0, 0, 0, 0.11], lobby: [0.38, 0.5, 0, 0, 0.11], night: [0.5, 0.9, 0.1, 0, 0.11], fog: [0.5, 1.6, 0.12, 0.3, 0.09], danger: [0.6, 1.2, 0.16, 1, 0.2], meeting: [0.18, 0.5, 0, 0, 0.11] }[m] || [0, 0, 0, 0, 0.11];
    const t = c.currentTime, to = (p, v) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.8); };
    to(a.master.gain, M[0]); to(a.wind.gain, M[1]); to(a.drone.gain, M[2]); to(a.tense.gain, M[3]); to(a.lfo.frequency, M[4]);
    clearTimeout(this.noteT); clearTimeout(this.portoT);
    if (m === 'night' || m === 'fog' || m === 'lobby') { this.nota(); this.porto(); }
  }

  // ---------------- sons de porto ----------------
  // Gaivotas, o sino de um barco, a boia, os cabos a bater nos mastros e uma buzina ao longe. Aparecem ao acaso,
  // espaçados e baixinho, cada um do seu lado. Não tocam nas reuniões nem com o farol apagado.
  saida(pan = 0, vol = 1) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol;
    let end = g;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; }
    end.connect(this.amb?.comp || c.destination);
    return g;
  }
  gaivota(pan, vol) {
    const c = this.ctx, out = this.saida(pan, vol), n = 2 + Math.floor(Math.random() * 4), base = 1150 + Math.random() * 350;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2100; f.Q.value = 1.1; f.connect(out);
    let t = c.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const d = i === 0 ? 0.55 : 0.2 + Math.random() * 0.16, o = c.createOscillator(), g = c.createGain();
      o.type = 'sawtooth';
      // cada grito sobe depressa e cai devagar; os últimos são mais curtos e mais graves
      const top = base * (1.45 - i * 0.04);
      o.frequency.setValueAtTime(base * 0.8, t); o.frequency.linearRampToValueAtTime(top, t + d * 0.25); o.frequency.exponentialRampToValueAtTime(base * 0.7, t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + d * 0.2); g.gain.linearRampToValueAtTime(0.35, t + d * 0.6); g.gain.linearRampToValueAtTime(0, t + d);
      o.connect(g); g.connect(f); o.start(t); o.stop(t + d + 0.02);
      t += d + 0.05 + Math.random() * 0.1;
    }
  }
  // sino: parciais desafinadas como num sino a sério, cada uma a morrer ao seu ritmo
  sino(f, when, dur, out) {
    const c = this.ctx, t = c.currentTime + when;
    [[1, 1, 1], [2.0, 0.6, 0.7], [2.76, 0.45, 0.5], [5.4, 0.25, 0.25], [8.93, 0.12, 0.15]].forEach(([m, v, k]) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.25, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, t + dur * k);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur * k + 0.05);
    });
  }
  sinoDeBordo(pan, vol) { // badaladas aos pares, como a marcar o quarto
    const out = this.saida(pan, vol), pares = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pares; i++) { this.sino(1320, i * 1.5, 2.2, out); this.sino(1320, i * 1.5 + 0.38, 2.4, out); }
  }
  boia(pan, vol) { // a boia balança com a ondulação: toques soltos e irregulares
    const out = this.saida(pan, vol); let t = 0;
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) { this.sino(620, t, 3.2, out); t += 0.9 + Math.random() * 1.6; }
  }
  mastros(pan, vol) { // cabos a bater nos mastros dos barcos atracados
    const out = this.saida(pan, vol), f = 2300 + Math.random() * 900, passo = 0.16 + Math.random() * 0.1; let t = 0;
    for (let i = 0, n = 5 + Math.floor(Math.random() * 7); i < n; i++) { this.sino(f * (0.98 + Math.random() * 0.04), t, 0.12, out); t += passo * (0.8 + Math.random() * 0.5); }
  }
  buzina(pan, vol) { // navio ao longe
    const c = this.ctx, out = this.saida(pan, vol), t = c.currentTime + 0.05, d = 2.6;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.connect(out);
    for (const hz of [98, 147.5]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.35); g.gain.setValueAtTime(0.4, t + d - 0.6); g.gain.linearRampToValueAtTime(0, t + d);
      o.connect(g); g.connect(f); o.start(t); o.stop(t + d + 0.05);
    }
  }
  porto() {
    this.portoT = setTimeout(() => {
      const c = this.ctx, m = this.moodNow;
      if (c && c.state === 'running' && this.amb) {
        const pan = Math.random() * 1.6 - 0.8, longe = 0.55 + Math.random() * 0.45, r = Math.random();
        // com nevoeiro há menos gaivotas e ouve-se mais a boia e a buzina
        if (m === 'fog') { if (r < 0.4) this.buzina(pan, 0.45 * longe); else if (r < 0.8) this.boia(pan, 0.55 * longe); else this.gaivota(pan, 0.3 * longe); }
        else if (r < 0.42) this.gaivota(pan, 0.55 * longe);
        else if (r < 0.62) this.mastros(pan, 0.45 * longe);
        else if (r < 0.8) this.boia(pan, 0.5 * longe);
        else if (r < 0.93) this.sinoDeBordo(pan, 0.55 * longe);
        else this.buzina(pan, 0.4 * longe);
      }
      this.porto();
    }, 5000 + Math.random() * 8000);
  }
  // de vez em quando, duas notas calmas ao longe
  nota() {
    this.noteT = setTimeout(() => {
      const esc = [220, 261.6, 293.7, 329.6, 392, 440], f = esc[Math.floor(Math.random() * esc.length)];
      const v = this.moodNow === 'lobby' ? 0.06 : 0.05;
      this.tone(f, 3.5, 'sine', v); this.tone(f * 1.5, 3, 'sine', v * 0.6, 0.9);
      this.nota();
    }, 9000 + Math.random() * 9000);
  }
}
