// Protocolo Bluetooth FTMS (Fitness Machine Service, 0x1826): o mesmo que o Zwift e o Kinomap usam
// para ler a bicicleta e mudar-lhe a resistência. Só funções puras: ler bytes e montar comandos.
(function (raiz) {
  'use strict';

  var UUID = {
    servico: 0x1826,
    funcionalidades: 0x2acc, // Fitness Machine Feature (leitura)
    dadosBicicleta: 0x2ad2, // Indoor Bike Data (notificações)
    gamaResistencia: 0x2ad6, // Supported Resistance Level Range (leitura)
    pontoControlo: 0x2ad9, // Fitness Machine Control Point (escrita + indicações)
    estado: 0x2ada, // Fitness Machine Status (notificações)
    dadosPassadeira: 0x2acd, // Treadmill Data (notificações)
    gamaInclinacao: 0x2ad5, // Supported Inclination Range (leitura)
  };

  function uuid128(curto) {
    return '0000' + curto.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb';
  }

  function hexParaBytes(hex) {
    var limpo = String(hex || '').replace(/[^0-9a-f]/gi, '');
    var out = new Uint8Array(limpo.length >> 1);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(limpo.substr(i * 2, 2), 16);
    return out;
  }
  function bytesParaHex(b) {
    var s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }

  // Indoor Bike Data: um campo de flags (16 bits) diz que campos vêm a seguir, por esta ordem.
  function lerDadosBicicleta(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var n = bytes.byteLength;
    var flags = dv.getUint16(0, true);
    var p = 2;
    var r = {};
    function tem(bit) { return (flags & (1 << bit)) !== 0; }
    function ok(t) { return p + t <= n; }
    // bit 0 «More Data» invertido: a 0 quer dizer que a velocidade instantânea vem no pacote
    if (!tem(0) && ok(2)) { r.velocidade = dv.getUint16(p, true) / 100; p += 2; }
    if (tem(1) && ok(2)) { p += 2; }
    if (tem(2) && ok(2)) { r.cadencia = dv.getUint16(p, true) / 2; p += 2; }
    if (tem(3) && ok(2)) { p += 2; }
    if (tem(4) && ok(3)) { r.distancia = bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16); p += 3; }
    if (tem(5) && ok(2)) { r.resistencia = dv.getInt16(p, true); p += 2; }
    if (tem(6) && ok(2)) { r.potencia = dv.getInt16(p, true); p += 2; }
    if (tem(7) && ok(2)) { p += 2; }
    if (tem(8) && ok(5)) { r.calorias = dv.getUint16(p, true); p += 5; }
    if (tem(9) && ok(1)) { r.pulsacao = bytes[p]; p += 1; }
    if (tem(10) && ok(1)) { p += 1; }
    if (tem(11) && ok(2)) { r.tempo = dv.getUint16(p, true); p += 2; }
    if (tem(12) && ok(2)) { p += 2; }
    return r;
  }

  // Treadmill Data: como o da bicicleta, um campo de flags diz que campos vêm a seguir.
  function lerDadosPassadeira(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var n = bytes.byteLength;
    if (n < 2) return {};
    var flags = dv.getUint16(0, true);
    var p = 2;
    var r = {};
    function tem(bit) { return (flags & (1 << bit)) !== 0; }
    function ok(t) { return p + t <= n; }
    if (!tem(0) && ok(2)) { r.velocidade = dv.getUint16(p, true) / 100; p += 2; } // km/h
    if (tem(1) && ok(2)) { p += 2; }
    if (tem(2) && ok(3)) { r.distancia = bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16); p += 3; }
    if (tem(3) && ok(4)) { r.inclinacaoMaquina = dv.getInt16(p, true) / 10; p += 4; } // % (e ângulo da rampa)
    if (tem(4) && ok(4)) { p += 4; }
    if (tem(5) && ok(1)) { p += 1; }
    if (tem(6) && ok(1)) { p += 1; }
    if (tem(7) && ok(5)) { r.calorias = dv.getUint16(p, true); p += 5; }
    if (tem(8) && ok(1)) { r.pulsacao = bytes[p]; p += 1; }
    if (tem(9) && ok(1)) { p += 1; }
    if (tem(10) && ok(2)) { r.tempo = dv.getUint16(p, true); p += 2; }
    return r;
  }
  // Supported Inclination Range: mínimo, máximo e passo, em décimas de %.
  function lerGamaInclinacao(bytes) {
    if (!bytes || bytes.length < 6) return null;
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var g = { min: dv.getInt16(0, true) / 10, max: dv.getInt16(2, true) / 10, passo: (dv.getUint16(4, true) || 5) / 10 };
    if (g.max <= g.min) return null;
    return g;
  }
  function montarDadosPassadeira(d) {
    var flags = 0, corpo = [];
    function u16(v) { v = Math.round(v) & 0xffff; corpo.push(v & 0xff, v >> 8); }
    if (d.velocidade != null) u16(d.velocidade * 100); else flags |= 1;
    if (d.distancia != null) { flags |= 1 << 2; var m = Math.round(d.distancia); corpo.push(m & 0xff, (m >> 8) & 0xff, (m >> 16) & 0xff); }
    if (d.inclinacaoMaquina != null) { flags |= 1 << 3; corpo.push.apply(corpo, int16(d.inclinacaoMaquina * 10)); corpo.push(0, 0); }
    if (d.pulsacao != null) { flags |= 1 << 8; corpo.push(d.pulsacao & 0xff); }
    return new Uint8Array([flags & 0xff, flags >> 8].concat(corpo));
  }

  // Fitness Machine Feature: 4 bytes de funcionalidades + 4 bytes de alvos que se podem definir.
  function lerFuncionalidades(bytes) {
    if (!bytes || bytes.length < 8) return null;
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var f = dv.getUint32(0, true);
    var a = dv.getUint32(4, true);
    return {
      cadencia: !!(f & (1 << 1)),
      resistenciaLida: !!(f & (1 << 7)),
      pulsacao: !!(f & (1 << 10)),
      potenciaLida: !!(f & (1 << 14)),
      alvoVelocidade: !!(a & (1 << 0)),
      alvoInclinacao: !!(a & (1 << 1)),
      alvoResistencia: !!(a & (1 << 2)),
      alvoPotencia: !!(a & (1 << 3)),
      simulacao: !!(a & (1 << 13)),
    };
  }

  // Supported Resistance Level Range: mínimo, máximo e passo, em décimas.
  function lerGamaResistencia(bytes) {
    if (!bytes || bytes.length < 6) return null;
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var g = { min: dv.getInt16(0, true), max: dv.getInt16(2, true), passo: dv.getUint16(4, true) || 1 };
    if (g.max <= g.min) return null;
    return g;
  }

  // Resposta do ponto de controlo: 0x80, código do pedido, resultado (1 = sucesso).
  var RESULTADOS = { 1: 'ok', 2: 'não suportado', 3: 'valor inválido', 4: 'falhou', 5: 'sem controlo' };
  function lerResposta(bytes) {
    if (!bytes || bytes.length < 3 || bytes[0] !== 0x80) return null;
    return { pedido: bytes[1], codigo: bytes[2], ok: bytes[2] === 1, texto: RESULTADOS[bytes[2]] || '?' };
  }

  function int16(v) {
    v = Math.max(-32768, Math.min(32767, Math.round(v)));
    return [v & 0xff, (v >> 8) & 0xff];
  }

  var cmd = {
    pedirControlo: function () { return new Uint8Array([0x00]); },
    iniciar: function () { return new Uint8Array([0x07]); },
    parar: function () { return new Uint8Array([0x08, 0x01]); },
    pausar: function () { return new Uint8Array([0x08, 0x02]); },
    // inclinação em %, vento em m/s; crr e cw com os valores típicos de estrada
    simulacao: function (inclinacao, vento, crr, cw) {
      var w = int16((vento || 0) * 1000);
      var g = int16(inclinacao * 100);
      var c = Math.max(0, Math.min(255, Math.round((crr == null ? 0.004 : crr) * 10000)));
      var k = Math.max(0, Math.min(255, Math.round((cw == null ? 0.51 : cw) * 100)));
      return new Uint8Array([0x11, w[0], w[1], g[0], g[1], c, k]);
    },
    // nível de resistência nas unidades da bicicleta (décimas, como na gama suportada)
    resistencia: function (bruto) {
      bruto = Math.round(bruto);
      if (bruto >= 0 && bruto <= 255) return new Uint8Array([0x04, bruto]);
      var b = int16(bruto);
      return new Uint8Array([0x04, b[0], b[1]]);
    },
    // inclinação da passadeira, em %
    inclinacaoAlvo: function (pct) { var b = int16(pct * 10); return new Uint8Array([0x03, b[0], b[1]]); },
    potencia: function (watts) { var b = int16(watts); return new Uint8Array([0x05, b[0], b[1]]); },
  };

  // Converte uma fração 0..1 num valor da gama da bicicleta, respeitando o passo.
  function resistenciaDaFracao(gama, fracao) {
    fracao = Math.max(0, Math.min(1, fracao));
    var v = gama.min + fracao * (gama.max - gama.min);
    var passos = Math.round((v - gama.min) / gama.passo);
    return Math.min(gama.max, gama.min + passos * gama.passo);
  }

  // Montar pacotes de dados (usado pela bicicleta simulada e pelos testes).
  function montarDadosBicicleta(d) {
    var flags = 0;
    var corpo = [];
    function u16(v) { v = Math.round(v) & 0xffff; corpo.push(v & 0xff, v >> 8); }
    if (d.velocidade != null) u16(d.velocidade * 100); else flags |= 1;
    if (d.cadencia != null) { flags |= 1 << 2; u16(d.cadencia * 2); }
    if (d.distancia != null) { flags |= 1 << 4; var m = Math.round(d.distancia); corpo.push(m & 0xff, (m >> 8) & 0xff, (m >> 16) & 0xff); }
    if (d.resistencia != null) { flags |= 1 << 5; corpo.push.apply(corpo, int16(d.resistencia)); }
    if (d.potencia != null) { flags |= 1 << 6; corpo.push.apply(corpo, int16(d.potencia)); }
    if (d.pulsacao != null) { flags |= 1 << 9; corpo.push(d.pulsacao & 0xff); }
    return new Uint8Array([flags & 0xff, flags >> 8].concat(corpo));
  }

  raiz.FTMS = {
    UUID: UUID,
    uuid128: uuid128,
    hexParaBytes: hexParaBytes,
    bytesParaHex: bytesParaHex,
    lerDadosBicicleta: lerDadosBicicleta,
    lerDadosPassadeira: lerDadosPassadeira,
    lerGamaInclinacao: lerGamaInclinacao,
    montarDadosPassadeira: montarDadosPassadeira,
    lerFuncionalidades: lerFuncionalidades,
    lerGamaResistencia: lerGamaResistencia,
    lerResposta: lerResposta,
    cmd: cmd,
    resistenciaDaFracao: resistenciaDaFracao,
    montarDadosBicicleta: montarDadosBicicleta,
  };
})(typeof window !== 'undefined' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));
