// Som da TV. O ambiente (mar, vento, gaivotas, sinos, buzinas) usa GRAVAÇÕES reais livres que estão em ./sons/
// (autores e licenças em sons/CREDITOS.md). Os avisos curtos do jogo (votar, tarefa feita…) continuam a ser
// tons gerados na hora, porque têm de ser instantâneos e reconhecíveis.
// Nota: quando alguém é apanhado a TV NÃO faz som nenhum — isso seria uma pista para todos.
const SONS = new URL('./sons/', import.meta.url);
const FICHEIROS = {
  mar: 'mar.ogg', vento: 'vento.ogg',
  gaivota1: 'gaivota-1.ogg', gaivota2: 'gaivota-2.ogg', gaivota3: 'gaivota-3.ogg',
  sinoBordo: 'sino-bordo.ogg', sinoReuniao: 'sino-reuniao.ogg', boia: 'boia.ogg',
  buzinaFarol: 'buzina-farol.ogg', buzinaNavio: 'buzina-navio.ogg',
};

export class Som {
  constructor() { this.ctx = null; this.buf = {}; }
  ac() { try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch {} return this.ctx; }

  // descarrega e descodifica as gravações uma vez; o mar e o vento primeiro, para o ambiente começar depressa
  carregar() {
    const c = this.ac(); if (!c || this.aCarregar) return this.aCarregar;
    const um = async (k) => {
      try {
        const r = await fetch(new URL(FICHEIROS[k], SONS)); if (!r.ok) throw new Error(r.status);
        const b = await c.decodeAudioData(await r.arrayBuffer());
        this.buf[k] = k === 'mar' || k === 'vento' ? this.semCostura(b) : b;
      } catch (e) { console.warn('[som] falhou', k, e); }
    };
    this.aCarregar = (async () => {
      await Promise.all([um('mar'), um('vento')]);
      this.ligarAmbiente();
      await Promise.all(Object.keys(FICHEIROS).filter((k) => k !== 'mar' && k !== 'vento').map(um));
    })();
    return this.aCarregar;
  }
  // Para a gravação se repetir sem se notar a emenda: os últimos 3 s misturam-se com os primeiros (curva de
  // potência constante, o volume não cai a meio) e o ciclo passa a ter menos 3 s. Funciona com qualquer formato.
  semCostura(b) {
    const c = this.ctx, F = Math.min(Math.floor(c.sampleRate * 3), Math.floor(b.length / 4)), N = b.length - F;
    const out = c.createBuffer(b.numberOfChannels, N, b.sampleRate);
    for (let ch = 0; ch < b.numberOfChannels; ch++) {
      const s = b.getChannelData(ch), d = out.getChannelData(ch);
      d.set(s.subarray(0, N));
      for (let i = 0; i < F; i++) { const k = i / F; d[i] = s[i] * Math.sin(k * Math.PI / 2) + s[N + i] * Math.cos(k * Math.PI / 2); }
    }
    return out;
  }

  // ---------------- avisos curtos do jogo ----------------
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
      // reunião: o sino a sério, bem alto; se ainda não carregou, o tom antigo
      case 'bell': if (!this.toca('sinoReuniao', 0, 1)) for (let i = 0; i < 3; i++) { this.tone(392, 1.4, 'sine', 0.25, i * 0.55); this.tone(784, 0.9, 'sine', 0.08, i * 0.55); } break;
      // apagão: a buzina de nevoeiro do farol
      case 'horn': if (!this.toca('buzinaFarol', 0, 1)) { this.tone(110, 1.6, 'sawtooth', 0.12); this.tone(116, 1.6, 'sawtooth', 0.1); } break;
      case 'fog': if (!this.toca('buzinaNavio', -0.3, 0.7)) this.tone(200, 2, 'sine', 0.08); break;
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

  // toca uma gravação uma vez, de um lado (pan -1 esquerda … 1 direita); devolve false se ainda não há gravação
  toca(k, pan = 0, vol = 1) {
    const c = this.ac(), b = this.buf[k]; if (!c || !b) { if (c) this.carregar(); return false; }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g);
    let end = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; }
    end.connect(this.saida()); s.start();
    return true;
  }
  // tudo passa por um compressor, para soar cheio numa TV sem nunca distorcer
  saida() {
    const c = this.ctx;
    if (!this.comp) {
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.knee.value = 8; this.comp.ratio.value = 4;
      this.comp.attack.value = 0.01; this.comp.release.value = 0.3;
      this.comp.connect(c.destination);
    }
    return this.comp;
  }

  // ---------------- som ambiente ----------------
  // O mar e o vento tocam sempre, em ciclo e sem cortes; o estado do jogo só muda o volume de cada um.
  // Estados: off, lobby, night, fog, danger, meeting (nas reuniões fica quase mudo, para não tapar a conversa).
  ligarAmbiente() {
    const c = this.ctx; if (this.amb || !this.buf.mar) return;
    const master = c.createGain(); master.gain.value = 0; master.connect(this.saida());
    const faixa = (k, at) => {
      const g = c.createGain(); g.gain.value = 0; g.connect(master);
      if (!this.buf[k]) return g;
      const s = c.createBufferSource(); s.buffer = this.buf[k]; s.loop = true; s.connect(g); s.start(0, at % this.buf[k].duration);
      return g;
    };
    this.amb = { master, mar: faixa('mar', 0), vento: faixa('vento', 7) };
    const m = this.moodPedido; this.moodNow = null; if (m) this.mood(m);
  }
  mood(m) {
    this.moodPedido = m;
    if (m === this.moodNow) return;
    const c = m !== 'off' ? this.ac() : this.ctx; if (!c) return;
    if (!this.amb) { if (m !== 'off') this.carregar(); return; } // quando o mar carregar, este estado entra
    if (c.state !== 'running') return; // o navegador ainda não deixou tocar: tenta outra vez no próximo estado
    this.moodNow = m;
    //            volume   mar   vento
    const M = { off: [0, 0, 0], lobby: [0.85, 1, 0.45], night: [1, 1, 0.75], fog: [1, 0.8, 1.1], danger: [1.1, 1, 1.25], meeting: [0.16, 1, 0.5] }[m] || [0, 0, 0];
    const t = c.currentTime, to = (p, v) => { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.setTargetAtTime(v, t, 0.8); };
    to(this.amb.master.gain, M[0]); to(this.amb.mar.gain, M[1]); to(this.amb.vento.gain, M[2]);
    clearTimeout(this.portoT);
    if (m === 'night' || m === 'fog' || m === 'lobby') this.porto();
  }

  // ---------------- sons de porto ----------------
  // Gaivotas, o sino de um barco, a boia e uma buzina de navio ao longe. Aparecem ao acaso,
  // espaçados, cada um do seu lado. Não tocam nas reuniões nem com o farol apagado.
  porto() {
    this.portoT = setTimeout(() => {
      const c = this.ctx, m = this.moodNow;
      if (c && c.state === 'running' && this.amb) {
        const pan = Math.random() * 1.4 - 0.7, longe = 0.6 + Math.random() * 0.4, r = Math.random();
        const gaivota = () => this.toca('gaivota' + (1 + Math.floor(Math.random() * 3)), pan, 0.8 * longe);
        // com nevoeiro há menos gaivotas e ouve-se mais a boia e a buzina
        if (m === 'fog') { if (r < 0.35) this.toca('buzinaNavio', pan, 0.6 * longe); else if (r < 0.8) this.toca('boia', pan, 0.8 * longe); else gaivota(); }
        else if (r < 0.55) gaivota();
        else if (r < 0.8) this.toca('boia', pan, 0.7 * longe);
        else if (r < 0.93) this.toca('sinoBordo', pan, 0.7 * longe);
        else this.toca('buzinaNavio', pan, 0.5 * longe);
      }
      this.porto();
    }, 6000 + Math.random() * 9000);
  }
}
