// Sons da Pedalada: a bicicleta (pneus, corrente, roda livre, mudanças, vento a passar) e a natureza
// de cada cenário (pássaros, mar, gaivotas, ribeiro, cigarras). As gravações estão em sons/ (ver CREDITOS.md);
// o que não tiver gravação é feito na hora com ruído filtrado. Usado no telemóvel e na TV.
(function (P) {
  'use strict';
  var base = (document.currentScript && document.currentScript.src.replace(/som\.js.*$/, '')) || '';
  var FICHEIROS = ['vento', 'mar', 'passaros', 'ribeiro', 'gaivota-1', 'gaivota-2', 'gaivota-3']; // só os que existem em sons/
  // quanto de cada som de fundo em cada cenário
  var AMBIENTES = {
    alentejo: { passaros: 0.5, cigarras: 0.55 }, marginal: { mar: 0.7, gaivotas: 1 }, vicentina: { mar: 0.9, gaivotas: 1, brisa: 0.25 },
    setecidades: { passaros: 0.6, floresta: 0.4 }, faial: { mar: 0.6, passaros: 0.35, gaivotas: 0.7 }, campo: { passaros: 0.7, floresta: 0.35 },
    douro: { passaros: 0.45, cigarras: 0.2 }, sintra: { floresta: 0.7, passaros: 0.5 }, estrela: { brisa: 0.5, passaros: 0.25 }, madeira: { passaros: 0.4, floresta: 0.35, brisa: 0.3 },
    porto: { gaivotas: 0.8, brisa: 0.2 }, lisboa: { gaivotas: 0.5, passaros: 0.25, brisa: 0.2 },
  };
  var ctx = null, mestre = null, buffers = {}, pedidos = {}, camadas = {}, ligado = true, ativo = false, amb = {}, ultimaMud = null, proxGaivota = 0;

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
        FICHEIROS.forEach(function (n) {
          carregar(n).then(function (b) {
            if (!b) return;
            if (n === 'rodalivre') camada('rodalivre', b, 'highpass');
            else if (n.indexOf('gaivota') && n !== 'campainha') camada(n, b, n === 'vento' ? 'lowpass' : null);
          });
        });
      }
      if (ctx.state === 'suspended') ctx.resume();
      amb = AMBIENTES[cenario] || AMBIENTES.campo;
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
    if (e.corrida) { // a correr não há pneus nem corrente: só o ar e a natureza, e os passos
      cad = 0;
      alvo(camadas.pneus, 0);
      if (v > 0.6 && t > proxPasso) { proxPasso = t + 1 / Math.max(1.4, Math.min(3.2, 1.5 + v * 0.42)); passo(v); }
    } else alvo(camadas.pneus, 0.05 + k * 0.5 * (v > 0.3 ? 1 : 0), 0.7 + k * 0.9, 260 + v * 85);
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
    alvo(camadas.ribeiro, Math.min(1, (ag.ribeiro || 0) * 0.75 + (ag.cascata || 0) * 0.35), 1 - (ag.cascata || 0) * 0.12);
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
