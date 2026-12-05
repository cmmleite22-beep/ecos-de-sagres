// Serviços padrão do Bluetooth que muitas bicicletas (e sensores que se põem em qualquer bicicleta) usam
// quando não falam FTMS: Cycling Power (0x1818), Cycling Speed and Cadence (0x1816) e Heart Rate (0x180D).
// Com eles a app lê a potência, a cadência e a pulsação, mas não consegue mudar a resistência.
(function (raiz) {
  'use strict';

  var UUID = {
    potencia: 0x1818, medidaPotencia: 0x2a63,
    csc: 0x1816, medidaCsc: 0x2a5b,
    pulso: 0x180d, medidaPulso: 0x2a37,
  };

  function dv(bytes) { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }

  // Potência: flags (16 bits), potência instantânea em W (com sinal) e, se houver, voltas do pedaleiro.
  function lerPotencia(bytes) {
    if (!bytes || bytes.length < 4) return null;
    var d = dv(bytes), f = d.getUint16(0, true), p = 4;
    var r = { potencia: Math.max(0, d.getInt16(2, true)) };
    if (f & 1) p += 1;          // equilíbrio entre pedais
    if (f & 4) p += 2;          // binário acumulado
    if (f & 16) p += 6;         // voltas da roda (32 bits) + tempo
    if (f & 32 && bytes.length >= p + 4) { r.voltasPedal = d.getUint16(p, true); r.tempoPedal = d.getUint16(p + 2, true); }
    return r;
  }

  // Velocidade e cadência: flags (8 bits), voltas da roda (opcional) e voltas do pedaleiro (opcional).
  function lerCsc(bytes) {
    if (!bytes || bytes.length < 1) return null;
    var d = dv(bytes), f = bytes[0], p = 1, r = {};
    if (f & 1) { if (bytes.length < p + 6) return r; r.voltasRoda = d.getUint32(p, true); r.tempoRoda = d.getUint16(p + 4, true); p += 6; }
    if (f & 2 && bytes.length >= p + 4) { r.voltasPedal = d.getUint16(p, true); r.tempoPedal = d.getUint16(p + 2, true); }
    return r;
  }

  // Pulsação: flags (8 bits); o bit 0 diz se o valor tem 8 ou 16 bits.
  function lerPulso(bytes) {
    if (!bytes || bytes.length < 2) return null;
    var v = bytes[0] & 1 ? (bytes.length >= 3 ? dv(bytes).getUint16(1, true) : 0) : bytes[1];
    return v > 0 ? { pulsacao: v } : null;
  }

  // Cadência a partir das voltas do pedaleiro (contador de 16 bits; tempo em 1/1024 s, também de 16 bits).
  // Se o contador não mexer durante 3 s, a cadência passa a 0.
  function Cadencia() { this.voltas = null; this.tempo = null; this.valor = 0; this.ultimaMudanca = 0; }
  Cadencia.prototype.atualizar = function (voltas, tempo, agora) {
    agora = agora || Date.now();
    if (this.voltas !== null) {
      var dv_ = (voltas - this.voltas + 65536) % 65536;
      var dt = ((tempo - this.tempo + 65536) % 65536) / 1024;
      if (dv_ > 0 && dt > 0) {
        var c = dv_ / dt * 60;
        if (c < 250) { this.valor = c; this.ultimaMudanca = agora; }
      }
    }
    this.voltas = voltas; this.tempo = tempo;
    if (agora - this.ultimaMudanca > 3000) this.valor = 0;
    return Math.round(this.valor);
  };

  // Para a bicicleta simulada e para os testes.
  function montarPotencia(potencia, voltasPedal, tempoPedal) {
    var b = new Uint8Array(8), d = dv(b);
    d.setUint16(0, 32, true); d.setInt16(2, Math.round(potencia), true);
    d.setUint16(4, voltasPedal & 0xffff, true); d.setUint16(6, tempoPedal & 0xffff, true);
    return b;
  }
  function montarCsc(voltasPedal, tempoPedal) {
    var b = new Uint8Array(5), d = dv(b);
    b[0] = 2; d.setUint16(1, voltasPedal & 0xffff, true); d.setUint16(3, tempoPedal & 0xffff, true);
    return b;
  }

  raiz.Sensores = {
    UUID: UUID,
    lerPotencia: lerPotencia,
    lerCsc: lerCsc,
    lerPulso: lerPulso,
    Cadencia: Cadencia,
    montarPotencia: montarPotencia,
    montarCsc: montarCsc,
  };
})(typeof window !== 'undefined' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));
