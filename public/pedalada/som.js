// Sons da Pedalada: a bicicleta (pneus, corrente, roda livre, mudanças, vento a passar) e a natureza
// de cada cenário (pássaros, mar, gaivotas, ribeiro, cigarras). As gravações estão em sons/ (ver CREDITOS.md);
// o que não tiver gravação é feito na hora com ruído filtrado. Usado no telemóvel e na TV.
(function (P) {
  'use strict';
  var base = (document.currentScript && document.currentScript.src.replace(/som\.js.*$/, '')) || '';
  var FICHEIROS = ['vento', 'mar', 'passaros', 'gaivota-1', 'gaivota-2', 'gaivota-3']; // só os que existem em sons/ (a ribeira é feita na hora)
  // quanto de cada som de fundo em cada cenário
  var AMBIENTES = {
    alentejo: { passaros: 0.5, cigarras: 0.55 }, marginal: { mar: 0.7, gaivotas: 1 }, vicentina: { mar: 0.9, gaivotas: 1, brisa: 0.25 },
    setecidades: { passaros: 0.6, floresta: 0.4 }, faial: { mar: 0.6, passaros: 0.35, gaivotas: 0.7 }, campo: { passaros: 0.7, floresta: 0.35 },
    douro: { passaros: 0.45, cigarras: 0.2 }, sintra: { floresta: 0.7, passaros: 0.5 }, estrela: { brisa: 0.5, passaros: 0.25 }, madeira: { passaros: 0.4, floresta: 0.35, brisa: 0.3 },
    porto: { gaivotas: 0.8, brisa: 0.2 }, viana: { gaivotas: 0.7, brisa: 0.2 }, lisboa: { gaivotas: 0.5, passaros: 0.25, brisa: 0.2 }, monsanto: { passaros: 0.6, floresta: 0.45 },
    geres: { passaros: 0.65, floresta: 0.5 }, arrabida: { cigarras: 0.45, passaros: 0.3, brisa: 0.3, gaivotas: 0.3 }, montado: { cigarras: 0.6, passaros: 0.45 }, levadas: { floresta: 0.6, passaros: 0.5, brisa: 0.15 },
  };
  // circuitos reais: o som de fundo muda com a zona do percurso (cidade, aldeia, campo, floresta, costa)
  var AMB_ZONA = {
    c: { gaivotas: 0.6, brisa: 0.15 }, s: { passaros: 0.5 }, a: { passaros: 0.6, floresta: 0.2 },
    f: { floresta: 0.7, passaros: 0.55 }, p: { mar: 0.8, gaivotas: 1, brisa: 0.3 },
  };
  var proxSino = 0, bufSino = null;
  var ctx = null, mestre = null, buffers = {}, pedidos = {}, camadas = {}, ligado = true, ativo = false, amb = {}, ambBase = {}, ultimaMud = null, proxGaivota = 0;

  function ruido(seg, cor) {
    var n = Math.floor(ctx.sampleRate * seg), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), ult = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; ult = cor ? (ult + 0.04 * w) / 1.04 : w; d[i] = cor ? ult * 5 : w; }
    // junta o fim ao princípio para repetir sem estalo
    for (i = 0; i < 2000; i++) { var f = i / 2000; d[i] = d[i] * f + d[n - 2000 + i] * (1 - f); }
    return b;
  }
  // roda livre de reserva (se faltar a gravação): estalidos metálicos dos linguetes
  function estalidos() {
    var sr = ctx.sampleRate, n = sr, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (var k = 0; k < 30; k++) {
      var i0 = Math.floor((k / 30) * n + (Math.random() - 0.5) * 60), amp = 0.6 + Math.random() * 0.4;
      for (var i = 0; i < 260 && i0 + i < n; i++) d[i0 + i] += amp * Math.exp(-i / 34) * (Math.sin(i * 0.92) * 0.6 + Math.sin(i * 1.71) * 0.4 + (Math.random() - 0.5) * 0.5);
    }
    return b;
  }
  // ---------- sons feitos na hora (pisos do BTT e água a correr) ----------
  function buffer(seg) { return ctx.createBuffer(1, Math.floor(ctx.sampleRate * seg), ctx.sampleRate); }
  // filtro biquad (RBJ) aplicado a um vetor, para preparar os sons antes de tocar
  function filtrar(d, tipo, f0, Q) {
    var w = 2 * Math.PI * f0 / ctx.sampleRate, al = Math.sin(w) / (2 * (Q || 0.707)), c = Math.cos(w), b0, b1, b2;
    if (tipo === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (tipo === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
    var a0 = 1 + al, a1 = -2 * c, a2 = 1 - al, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < d.length; i++) { var x = d[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
    return d;
  }
  function castanho(n, k) { var d = new Float32Array(n), u = 0; for (var i = 0; i < n; i++) { u = (u + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = u * (k || 5); } return d; }
  function branco(n) { var d = new Float32Array(n); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return d; }
  // soma em d um «toque»: seno amortecido (freq. Hz, decaimento s) com um estalido de ruído no início
  function toque(d, t0, amp, freq, dec, estalo, sobe) {
    var sr = ctx.sampleRate, i0 = Math.floor(t0 * sr), n = Math.min(d.length - i0, Math.floor(dec * 5 * sr)), fase = 0;
    for (var i = 0; i < n; i++) {
      var t = i / sr, f = freq * (1 + (sobe || 0) * t / dec);
      fase += 2 * Math.PI * f / sr;
      d[i0 + i] += amp * Math.exp(-t / dec) * Math.sin(fase) + (estalo && t < 0.004 ? estalo * (Math.random() * 2 - 1) * (1 - t / 0.004) : 0);
    }
  }
  // grão: rajada curta de ruído (gravilha a estalar, terra a esfarelar)
  function grao(d, t0, amp, dur) {
    var sr = ctx.sampleRate, i0 = Math.floor(t0 * sr), n = Math.min(d.length - i0, Math.max(8, Math.floor(dur * sr))), ant = 0;
    for (var i = 0; i < n; i++) { var w = Math.random() * 2 - 1; d[i0 + i] += amp * (w - ant) * Math.pow(1 - i / n, 2); ant = w; }
  }
  function fechar(d, alvoRms) { // nivela e junta o fim ao princípio, para repetir sem estalo
    var n = d.length, m = Math.min(4000, n >> 3), s2 = 0, i;
    for (i = 0; i < m; i++) { var f = i / m; d[i] = d[i] * f + d[n - m + i] * (1 - f); }
    var e = new Float32Array(n - m); e.set(d.subarray(0, n - m));
    for (i = 0; i < e.length; i++) s2 += e[i] * e[i];
    var k = (alvoRms || 0.2) / Math.sqrt(s2 / e.length || 1);
    for (i = 0; i < e.length; i++) e[i] = Math.max(-1, Math.min(1, e[i] * k));
    var b = ctx.createBuffer(1, e.length, ctx.sampleRate); b.getChannelData(0).set(e);
    return b;
  }
  // Cada piso foi feito para quem rola a 5 m/s; a velocidade de reprodução acompanha a velocidade real.
  function somPiso(tipo) {
    var sr = ctx.sampleRate, seg = 3, n = Math.floor(sr * seg), d, t, R = Math.random;
    if (tipo === 'single' || tipo === 'raizes') {
      // terra do bosque: rumor macio, terra a esfarelar e baques moles
      d = filtrar(castanho(n, 4), 'lp', 380);
      for (t = 0; t < seg; t += 0.004 + R() * 0.02) grao(d, t, 0.05 * R(), 0.002);
      for (t = 0; t < seg; t += 0.25 + R() * 0.5) toque(d, t, 0.25 + R() * 0.2, 70 + R() * 40, 0.05);
      if (tipo === 'raizes') {
        // raízes: a roda da frente e, 0,22 s depois, a de trás batem na raiz (toc de madeira e o amortecedor)
        for (t = 0.1; t < seg - 0.4; t += 0.45 + R() * 0.6) {
          var a = 0.6 + R() * 0.5, f = 170 + R() * 110;
          toque(d, t, a, f, 0.022, 0.5); toque(d, t, a * 0.8, 62, 0.07);
          toque(d, t + 0.22, a * 0.75, f * 0.95, 0.022, 0.35); toque(d, t + 0.22, a * 0.6, 58, 0.07);
          if (R() < 0.4) toque(d, t + 0.03, 0.12, 2200 + R() * 900, 0.02); // a corrente a bater no quadro
        }
      }
      return fechar(d, tipo === 'raizes' ? 0.22 : 0.16);
    }
    if (tipo === 'estradao') {
      // terra batida com pedrinhas: rumor e um estalar fino e espaçado
      d = filtrar(castanho(n, 4), 'lp', 520);
      var cr = new Float32Array(n);
      for (t = 0; t < seg; t += 0.002 + R() * 0.012) grao(cr, t, 0.25 * Math.pow(R(), 2), 0.0015 + R() * 0.002);
      filtrar(cr, 'bp', 2600, 0.7);
      for (var i = 0; i < n; i++) d[i] += cr[i];
      for (t = 0; t < seg; t += 0.4 + R() * 0.8) toque(d, t, 0.15, 80 + R() * 30, 0.05);
      return fechar(d, 0.15);
    }
    if (tipo === 'gravilha') {
      // gravilha solta: crepitar denso das pedrinhas a rolar e a saltar, e uma ou outra a bater no quadro
      d = filtrar(castanho(n, 3), 'lp', 300);
      var gv = new Float32Array(n);
      for (t = 0; t < seg; t += 0.0004 + R() * 0.0018) grao(gv, t, 0.4 * Math.pow(R(), 1.5), 0.0006 + R() * 0.0025);
      filtrar(gv, 'bp', 3200, 0.55);
      for (i = 0; i < n; i++) d[i] += gv[i] * 1.6;
      for (t = 0; t < seg; t += 0.15 + R() * 0.5) toque(d, t, 0.05 + R() * 0.06, 2500 + R() * 2200, 0.012);
      return fechar(d, 0.2);
    }
    if (tipo === 'pedra' || tipo === 'falesia') {
      // laje e pedra solta: pancadas secas da roda nas pedras, o corpo da bicicleta a vibrar e a corrente a chocalhar
      d = filtrar(castanho(n, 4), 'lp', 260);
      for (t = 0; t < seg; t += 0.04 + R() * 0.14) {
        var g = Math.pow(R(), 1.6);
        toque(d, t, 0.25 + g * 0.8, 90 + R() * 70, 0.035, 0.6 + g); // pancada
        toque(d, t + 0.002, 0.05 + g * 0.15, 420 + R() * 300, 0.015);
        if (R() < 0.5) { toque(d, t + 0.01, 0.06 + g * 0.1, 1750 + R() * 300, 0.03); toque(d, t + 0.012, 0.04 + g * 0.08, 2950 + R() * 400, 0.025); }
      }
      for (t = 0; t < seg; t += 0.003 + R() * 0.01) grao(d, t, 0.08 * R(), 0.002);
      return fechar(d, 0.24);
    }
    if (tipo === 'calcada') {
      // calçada romana: lajes de granito gastas, cada junta (uns 70 cm) dá um baque nas duas rodas, com pedrinhas a estalar
      d = filtrar(castanho(n, 4), 'lp', 300);
      for (var rd = 0; rd < 2; rd++) for (t = rd * 0.21; t < seg - 0.1; t += (0.7 / 5) * (0.7 + R() * 0.6)) {
        var ga = (0.3 + R() * 0.5) * (rd ? 0.75 : 1), alta = R() < 0.25;
        toque(d, t, ga * (alta ? 1.6 : 1), 75 + R() * 40, 0.03, 0.4 + (alta ? 0.6 : 0));
        toque(d, t + 0.003, ga * 0.25, 600 + R() * 400, 0.012);
      }
      for (t = 0; t < seg; t += 0.004 + R() * 0.012) grao(d, t, 0.06 * R(), 0.002);
      return fechar(d, 0.22);
    }
    if (tipo === 'vau') {
      // vau: a roda a cortar a água, salpicos a cair e um chapinhar irregular
      d = filtrar(filtrar(branco(n), 'bp', 1400, 0.45), 'lp', 5000);
      var mod = 0;
      for (i = 0; i < n; i++) { if ((i & 255) === 0) mod = Math.max(0.3, Math.min(1.2, mod + (R() - 0.5) * 0.25)); d[i] *= 0.55 * mod; }
      for (t = 0; t < seg - 0.05;) {
        t += -Math.log(1 - R()) / 420;
        var fb = Math.exp(Math.log(500) + R() * (Math.log(4000) - Math.log(500)));
        toque(d, t, (0.05 + 0.25 * Math.pow(R(), 3)) * Math.sqrt(1200 / fb), fb, 0.002 + 0.008 * R(), 0, 0.4 + R() * 0.6);
      }
      for (t = 0; t < seg - 0.2; t += 0.12 + R() * 0.35) { toque(d, t, 0.2 + R() * 0.25, 110 + R() * 90, 0.04, 0.3, 0.8); grao(d, t + 0.02, 0.25, 0.05 + R() * 0.06); }
      return fechar(d, 0.24);
    }
    if (tipo === 'ponte') {
      // tábuas: cada tábua (18 cm) dá um toque oco nas duas rodas; por baixo, o tabuleiro a ressoar
      d = filtrar(branco(n), 'bp', 180, 3);
      for (i = 0; i < n; i++) d[i] *= 0.12;
      var passo = 0.183 / 5;
      for (var roda = 0; roda < 2; roda++) for (t = roda * 0.017; t < seg - 0.1; t += passo * (0.92 + R() * 0.16)) {
        var a2 = (0.25 + R() * 0.35) * (roda ? 0.8 : 1);
        toque(d, t, a2, 135 + R() * 35, 0.045, 0.25); toque(d, t, a2 * 0.5, 300 + R() * 60, 0.025);
        if (R() < 0.08) toque(d, t, a2 * 1.4, 95, 0.09); // uma tábua mais solta
      }
      return fechar(d, 0.2);
    }
    return null;
  }
  // água a correr num leito de pedras: um rumor largo e, por cima, muitas bolhas pequenas a rebentar
  // (cada bolha é um assobio curto que sobe de tom), com a densidade a variar devagar, como numa ribeira de verdade
  function somRibeira() {
    var sr = ctx.sampleRate, seg = 6, n = Math.floor(sr * seg), R = Math.random, i, t;
    var d = filtrar(filtrar(branco(n), 'bp', 900, 0.5), 'lp', 3500);
    for (i = 0; i < n; i++) d[i] *= 0.35;
    var lento = 0;
    for (t = 0; t < seg - 0.1;) {
      lento = Math.max(-1, Math.min(1, lento + (R() - 0.5) * 0.08));
      var dens = 260 * (1 + 0.45 * lento);
      t += -Math.log(1 - R()) / dens;
      var f0 = Math.exp(Math.log(300) + R() * (Math.log(2400) - Math.log(300)));
      var amp = (0.04 + 0.2 * Math.pow(R(), 3)) * Math.sqrt(900 / f0);
      var dec = 0.003 + 0.012 * Math.min(1.5, 600 / f0) * (0.6 + R() * 0.8);
      toque(d, t, amp, f0, dec, 0, 0.25 + R() * 0.5);
    }
    // e algum gorgolejar mais grave, onde a água cai entre as pedras
    for (t = 0; t < seg - 0.2; t += 0.08 + R() * 0.3) toque(d, t, 0.06 + R() * 0.1, 140 + R() * 160, 0.02 + R() * 0.03, 0, 0.6);
    return fechar(d, 0.18);
  }
  var PISOS_SOM = { single: 0.55, raizes: 0.7, estradao: 0.5, gravilha: 0.65, pedra: 0.75, falesia: 0.75, ponte: 0.7, calcada: 0.72, vau: 0.85 };

  function carregar(nome) {
    if (buffers[nome] || pedidos[nome]) return pedidos[nome] || Promise.resolve(buffers[nome]);
    pedidos[nome] = fetch(base + 'sons/' + nome + '.ogg').then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (a) { return ctx.decodeAudioData(a); }).then(function (b) { buffers[nome] = b; return b; }, function () { return null; });
    return pedidos[nome];
  }
  // camada em repetição: fonte -> (filtro) -> ganho -> mestre
  function camada(nome, buffer, filtro) {
    if (camadas[nome] || !buffer) return camadas[nome];
    var f = ctx.createBufferSource(); f.buffer = buffer; f.loop = true;
    var g = ctx.createGain(); g.gain.value = 0;
    var no = f, fl = null;
    if (filtro) { fl = ctx.createBiquadFilter(); fl.type = filtro; f.connect(fl); no = fl; }
    no.connect(g); g.connect(mestre);
    f.start(0, Math.random() * buffer.duration);
    camadas[nome] = { fonte: f, ganho: g, filtro: fl };
    return camadas[nome];
  }
  function alvo(c, ganho, taxa, freq) {
    if (!c) return;
    var t = ctx.currentTime;
    c.ganho.gain.setTargetAtTime(Math.max(0, ganho), t, 0.25);
    if (taxa) c.fonte.playbackRate.setTargetAtTime(Math.max(0.25, Math.min(3, taxa)), t, 0.2);
    if (freq && c.filtro) c.filtro.frequency.setTargetAtTime(freq, t, 0.2);
  }
  function tocar(nome, volume, taxa) {
    if (!ctx || !ligado) return;
    if (nome === 'campainha' && !buffers.campainha) return sino();
    var b = buffers[nome]; if (!b) return;
    var f = ctx.createBufferSource(); f.buffer = b; f.playbackRate.value = taxa || 1;
    var g = ctx.createGain(); g.gain.value = volume == null ? 0.6 : volume;
    f.connect(g); g.connect(mestre); f.start();
  }
  function sino() { // campainha de bicicleta de reserva: dois parciais metálicos, dois toques
    [0, 0.19].forEach(function (at) {
      [[2350, 0.22], [3540, 0.12], [5200, 0.05]].forEach(function (p) {
        var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
        o.frequency.value = p[0]; g.gain.setValueAtTime(p[1], t); g.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
        o.connect(g); g.connect(mestre); o.start(t); o.stop(t + 1.2);
      });
    });
  }
  // badalada de sino de igreja: a gravação (sons/sino.ogg) se existir; senão, os parciais de um sino de bronze
  // (zumbido, fundamental, terceira menor, quinta e nominal), cada um com o seu tempo a apagar-se
  function badalada(perto) {
    if (!ctx || !ligado) return;
    var vol = 0.5 * Math.min(1, perto);
    if (buffers.sino) return tocar('sino', vol, 1);
    if (!bufSino) {
      var sr = ctx.sampleRate, n = Math.floor(sr * 5), d = new Float32Array(n), f0 = 196;
      [[0.5, 0.5, 4.2], [1, 0.75, 2.6], [1.19, 0.55, 1.9], [1.5, 0.3, 1.3], [2, 0.6, 1.1], [2.52, 0.2, 0.7], [3.01, 0.22, 0.5], [4.1, 0.1, 0.3]].forEach(function (p) {
        var w = 2 * Math.PI * f0 * p[0] / sr, w2 = w * 1.003;
        for (var i = 0; i < n; i++) { var tt = i / sr; d[i] += p[1] * Math.exp(-tt / p[2]) * (Math.sin(w * i) + 0.6 * Math.sin(w2 * i)) * 0.3; }
      });
      for (var i = 0; i < 400; i++) d[i] += (Math.random() * 2 - 1) * 0.35 * Math.pow(1 - i / 400, 2); // a pancada do badalo
      for (i = 0; i < 2000; i++) d[n - 1 - i] *= i / 2000;
      bufSino = ctx.createBuffer(1, n, sr); bufSino.getChannelData(0).set(d);
    }
    var f = ctx.createBufferSource(); f.buffer = bufSino;
    var fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900 + 3200 * Math.min(1, perto); // ao longe ouve-se abafado
    var g = ctx.createGain(); g.gain.value = vol;
    f.connect(fl); fl.connect(g); g.connect(mestre); f.start();
  }
  function mudanca() { // desviador: dois estalos secos e a corrente a assentar
    var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.22), ctx.sampleRate), d = b.getChannelData(0);
    [0, 0.07].forEach(function (t0, k) {
      var i0 = Math.floor(t0 * ctx.sampleRate);
      for (var i = 0; i < 1500; i++) d[i0 + i] += (k ? 0.5 : 0.8) * Math.exp(-i / 130) * (Math.sin(i * 0.55) * 0.5 + Math.sin(i * 1.33) * 0.3 + (Math.random() - 0.5) * 0.7);
    });
    var f = ctx.createBufferSource(); f.buffer = b;
    var fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 2600; fl.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.value = 0.5;
    f.connect(fl); fl.connect(g); g.connect(mestre); f.start();
  }

  // passo de corrida no alcatrão: um baque curto e abafado
  var proxPasso = 0;
  function passo(v) {
    if (!ctx || !mestre) return;
    var t = ctx.currentTime, n = Math.floor(ctx.sampleRate * 0.07);
    var buf = ctx.createBuffer(1, n, ctx.sampleRate), dados = buf.getChannelData(0);
    for (var i = 0; i < n; i++) dados[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 420 + Math.random() * 160;
    g.gain.value = Math.min(0.5, 0.16 + v * 0.06);
    src.connect(f); f.connect(g); g.connect(mestre); src.start(t);
  }

  function iniciar(cenario) {
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        mestre = ctx.createGain(); mestre.gain.value = 0;
        var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
        mestre.connect(comp); comp.connect(ctx.destination);
        // sons da bicicleta feitos com ruído: pneus no alcatrão, ar a passar e corrente
        camada('pneus', ruido(3, true), 'lowpass');
        camada('ar', ruido(3, false), 'bandpass');
        camada('corrente', ruido(2, false), 'bandpass');
        camadas.corrente.filtro.frequency.value = 3400; camadas.corrente.filtro.Q.value = 1.6;
        // a corrente «canta» ao ritmo da pedalada
        var lfo = ctx.createOscillator(), lg = ctx.createGain(), mod = ctx.createGain();
        lfo.frequency.value = 3; lg.gain.value = 0.5; mod.gain.value = 0.5;
        camadas.corrente.ganho.disconnect(); camadas.corrente.ganho.connect(mod); mod.connect(mestre);
        lfo.connect(lg); lg.connect(mod.gain); lfo.start();
        camadas.corrente.lfo = lfo;
        if (FICHEIROS.indexOf('rodalivre') < 0) camada('rodalivre', estalidos(), 'highpass');
        // a água demora um pouco a preparar: faz-se logo a seguir, sem atrasar o arranque
        setTimeout(function () { try { camada('ribeiro', somRibeira(), null); } catch (e) { /* sem água */ } }, 60);
        FICHEIROS.forEach(function (n) {
          carregar(n).then(function (b) {
            if (!b) return;
            if (n === 'rodalivre') camada('rodalivre', b, 'highpass');
            else if (n.indexOf('gaivota') && n !== 'campainha' && n !== 'sino') camada(n, b, n === 'vento' ? 'lowpass' : null);
          });
        });
      }
      if (ctx.state === 'suspended') ctx.resume();
      amb = ambBase = AMBIENTES[cenario] || AMBIENTES.campo; proxSino = 0;
      ativo = true; ultimaMud = null; proxGaivota = ctx.currentTime + 6;
      mestre.gain.setTargetAtTime(ligado ? 0.9 : 0, ctx.currentTime, 0.6);
    } catch (e) { ctx = null; }
  }
  // chamado a cada imagem: e = { v (m/s), cad (rpm), pausa, mudanca, altitude, mudo }
  function atualizar(e) {
    if (!ctx || !ativo) return;
    var t = ctx.currentTime;
    mestre.gain.setTargetAtTime(ligado && !e.mudo ? 0.9 : 0, t, 0.3);
    var v = e.pausa ? 0 : e.v || 0, cad = e.pausa ? 0 : e.cad || 0, k = Math.min(1, v / 16);
    amb = e.zona && AMB_ZONA[e.zona] ? AMB_ZONA[e.zona] : ambBase;
    // sino da igreja: ouve-se ao chegar perto (e.sino de 0 a 1), uma badalada de vez em quando
    if (e.sino > 0.02 && t > proxSino) { proxSino = t + 3.4; badalada(e.sino); }
    if (e.corrida) { // a correr não há pneus nem corrente: só o ar e a natureza, e os passos
      cad = 0;
      alvo(camadas.pneus, 0);
      if (v > 0.6 && t > proxPasso) { proxPasso = t + 1 / Math.max(1.4, Math.min(3.2, 1.5 + v * 0.42)); passo(v); }
    } else alvo(camadas.pneus, (e.piso ? (e.piso === 'pedra' || e.piso === 'falesia' ? 0.5 : 0.15) : 1) * (0.05 + k * 0.5 * (v > 0.3 ? 1 : 0)), 0.7 + k * 0.9, 260 + v * 85);
    // BTT: cada piso tem o seu som de rolamento; ao mudar de piso um som entra enquanto o outro sai
    // (na pedra e na falésia não há som próprio: o que havia soava a metal)
    var tipoPiso = e.corrida || e.piso === 'pedra' || e.piso === 'falesia' ? null : e.piso === 'levada' ? 'single' : e.piso;
    if (tipoPiso && !camadas['piso_' + tipoPiso]) { var bp = somPiso(tipoPiso); if (bp) camada('piso_' + tipoPiso, bp, null); }
    for (var nomeC in camadas) if (nomeC.indexOf('piso_') === 0) {
      var tp = nomeC.slice(5), liga = tp === tipoPiso && v > 0.3;
      alvo(camadas[nomeC], liga ? PISOS_SOM[tp] * Math.min(1, 0.25 + v / 6) : 0, Math.max(0.45, Math.min(2.2, v / 5)));
    }
    alvo(camadas.ar, Math.pow(k, 1.6) * 0.34, 1, 500 + v * 120);
    alvo(camadas.vento, Math.pow(k, 1.4) * 0.5 + (amb.brisa || 0) * 0.35 + (e.altitude > 1300 ? 0.2 : 0), 0.8 + k * 0.5, 600 + v * 150);
    alvo(camadas.corrente, cad > 20 && v > 0.5 ? 0.05 + Math.min(1, cad / 110) * 0.1 : 0);
    if (camadas.corrente && camadas.corrente.lfo) camadas.corrente.lfo.frequency.setTargetAtTime(Math.max(0.5, cad / 30), t, 0.2);
    // roda livre: só quando se deixa de pedalar e a bicicleta ainda anda
    var livre = !e.corrida && cad < 8 && v > 1.2;
    if (camadas.rodalivre) { alvo(camadas.rodalivre, livre ? 0.3 : 0, 0.45 + v / 9); camadas.rodalivre.filtro.frequency.value = 900; }
    if (e.mudanca && ultimaMud && (e.mudanca.prato !== ultimaMud.prato || e.mudanca.carreto !== ultimaMud.carreto) && v > 1) mudanca();
    ultimaMud = e.mudanca ? { prato: e.mudanca.prato, carreto: e.mudanca.carreto } : ultimaMud;
    // natureza: baixa um pouco com a velocidade (o vento tapa-a) e com a altitude
    var nat = (1 - k * 0.45) * (e.altitude > 1500 ? 0.4 : 1);
    alvo(camadas.passaros, (amb.passaros || 0) * 0.5 * nat);
    alvo(camadas.floresta, (amb.floresta || 0) * 0.5 * nat);
    alvo(camadas.cigarras, (amb.cigarras || 0) * 0.3 * nat);
    // água: só se ouve ao pé dela (ribeira por baixo da ponte, cascata ao lado da estrada)
    var ag = e.agua || {};
    // na vereda da levada a água corre sempre ao lado, baixinho
    if (e.piso === 'levada' && !e.corrida) ag = { ribeiro: Math.max(ag.ribeiro || 0, 0.5), cascata: ag.cascata, grande: (ag.ribeiro || 0) > 0.5 ? ag.grande : 0 };
    // (riacho mais agudo e mais leve; ribeira mais grave e mais cheia)
    alvo(camadas.ribeiro, Math.min(1, (ag.ribeiro || 0) * (ag.grande === 0 ? 0.55 : 0.8) + (ag.cascata || 0) * 0.35), (ag.grande === 0 ? 1.15 : 0.9) - (ag.cascata || 0) * 0.12);
    if (!camadas.cascata && (ag.cascata || 0) > 0.01) { camada('cascata', ruido(3, false), 'lowpass'); if (camadas.cascata) camadas.cascata.filtro.frequency.value = 1500; }
    alvo(camadas.cascata, (ag.cascata || 0) * 0.22, 1, 900 + (ag.cascata || 0) * 1500);
    alvo(camadas.mar, (amb.mar || 0) * 0.55 * (1 - k * 0.25));
    if (amb.gaivotas && t > proxGaivota) {
      proxGaivota = t + 9 + Math.random() * 16;
      tocar('gaivota-' + (1 + Math.floor(Math.random() * 3)), 0.12 + Math.random() * 0.2 * amb.gaivotas, 0.9 + Math.random() * 0.25);
    }
  }
  function parar() {
    if (!ctx) return;
    ativo = false;
    mestre.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
  }
  function ligar(sim) {
    ligado = !!sim;
    if (ctx) mestre.gain.setTargetAtTime(ligado && ativo ? 0.9 : 0, ctx.currentTime, 0.2);
  }
  P.Som = { iniciar: iniciar, atualizar: atualizar, parar: parar, ligar: ligar, tocar: tocar, estado: function () { return { ctx: ctx && ctx.state, camadas: Object.keys(camadas), ficheiros: Object.keys(buffers) }; } };
})(window.Pedalada = window.Pedalada || {});
