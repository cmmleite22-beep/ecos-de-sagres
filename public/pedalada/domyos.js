// Protocolo próprio das bicicletas Domyos (Decathlon) que não falam FTMS.
// Usam uma «porta série» Bluetooth (serviço 49535343-fe7d-…, da Microchip/ISSC): a app escreve comandos
// numa característica e a bicicleta responde por notificações noutra. Cada comando começa por 0xF0 e
// acaba num byte de soma (a soma de todos os bytes anteriores, só os 8 bits de baixo). Os comandos e
// pacotes com mais de 20 bytes vão partidos em pedaços de 20 (o tamanho de um envio Bluetooth simples).
// Disposição dos bytes documentada pelo projeto aberto QDomyos-Zwift (github.com/cagnulein/qdomyos-zwift).
(function (raiz) {
  'use strict';

  var UUID = {
    servico: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    escrita: '49535343-8841-43f4-a8d4-ecbe34729bb3',
    avisos: '49535343-1e4d-4bd9-ba61-23c647249616',
  };
  var NIVEL_MAX = 15; // estas bicicletas têm os níveis 1 a 15

  function soma(bytes) {
    var s = 0;
    for (var i = 0; i < bytes.length; i++) s += bytes[i];
    return s & 0xff;
  }
  function comSoma(lista) { return new Uint8Array(lista.concat([soma(lista)])); }
  function repetir(v, n) { var a = []; for (var i = 0; i < n; i++) a.push(v); return a; }
  function pedacos(bytes) {
    var out = [];
    for (var i = 0; i < bytes.length; i += 20) out.push(bytes.slice(i, i + 20));
    return out;
  }

  var cmd = {
    // «estou aqui»: a bicicleta responde com o pacote de estado (velocidade, cadência, nível…)
    manterVivo: function () { return comSoma([0xf0, 0xac]); },
    // muda o nível de resistência (1 a 15)
    resistencia: function (nivel) {
      var n = Math.max(1, Math.min(NIVEL_MAX, Math.round(nivel)));
      return comSoma([0xf0, 0xad].concat(repetir(0xff, 8), [n], repetir(0xff, 6), [0x00, 0x01, 0xff, 0xff, 0xff]));
    },
    // sequência de arranque: põe a consola em modo «app ligada» (acende o ícone Bluetooth)
    arranque: function () {
      return [
        [0xf0, 0xc8, 0x01],
        [0xf0, 0xc9],
        [0xf0, 0xa3],
        [0xf0, 0xa4],
        [0xf0, 0xa5],
        [0xf0, 0xab],
        [0xf0, 0xc4, 0x03],
        [0xf0, 0xad].concat(repetir(0xff, 16), [0x01, 0xff, 0xff, 0xff]),
        [0xf0, 0xcb, 0x02, 0x00, 0x08].concat(repetir(0xff, 13), [0x01, 0x00, 0x00, 0x01, 0xff, 0xff, 0xff, 0xff]),
        [0xf0, 0xad, 0xff, 0xff, 0x00, 0x05].concat(repetir(0xff, 7), [0x00, 0x00, 0xff, 0xff, 0xff, 0x01, 0xff, 0xff, 0xff]),
      ].map(comSoma);
    },
  };

  // Potência estimada a partir do nível e da cadência (estas bicicletas não a medem).
  // Binário nos pedais de ~3 N·m no nível 1 a ~37 N·m no 15: a 80 rpm dá ~25 W, ~140 W no 8 e ~300 W no 15.
  function potenciaEstimada(nivel, cadencia) {
    if (!(cadencia > 0)) return 0;
    var r = Math.max(1, Math.min(NIVEL_MAX, nivel || 1)) - 1;
    var binario = 3 + 1.55 * r + 0.06 * r * r;
    return Math.round(binario * cadencia * 2 * Math.PI / 60);
  }

  // Lê o pacote de estado de 26 bytes (F0 BC …), que pode chegar partido em 20 + 6.
  function lerEstado(p) {
    if (!p || p.length !== 26 || p[0] !== 0xf0) return null;
    var cad = p[9];
    var nivel = p[14] >= 1 && p[14] <= 32 ? p[14] : null;
    var d = {
      velocidade: ((p[6] << 8) | p[7]) / 10,
      cadencia: cad,
      resistencia: nivel,
      distancia: ((p[12] << 8) | p[13]) * 100, // em décimas de km → metros
    };
    if (p[10] !== 0xff) d.calorias = (p[10] << 8) | p[11];
    if (p[18] > 0 && p[18] < 0xff) d.pulsacao = p[18];
    d.potencia = potenciaEstimada(nivel || 1, cad);
    d.potenciaEstimada = true;
    return d;
  }

  // Junta os pedaços que chegam por notificação. Devolve { estado } quando há um pacote de estado
  // completo e { resposta: true } para as respostas curtas aos comandos.
  function Leitor() { this.anterior = null; }
  Leitor.prototype.receber = function (b) {
    var ant = this.anterior;
    if (ant && ant.length === 20 && ant[0] === 0xf0 && (ant[1] === 0xbc || ant[1] === 0xdb || ant[1] === 0xdd) && (b.length === 6 || b.length === 7)) {
      var junto = new Uint8Array(ant.length + b.length);
      junto.set(ant, 0); junto.set(b, ant.length);
      b = junto;
    }
    this.anterior = b;
    if (b.length === 20) return null; // primeira metade: espera pela segunda
    var r = { resposta: true };
    if (b.length === 26) r.estado = lerEstado(b);
    return r;
  };

  // Conversa com a bicicleta: arranque, «estou aqui» de meio em meio segundo e mudanças de nível.
  // escrever(bytes) envia um pedaço (até 20 bytes) e devolve uma Promise.
  function Controlo(escrever, opcoes) {
    this.escrever = escrever;
    this.opcoes = opcoes || {};
    this.leitor = new Leitor();
    this.fila = Promise.resolve();
    this.esperas = [];
    this.nivelPedido = null;
    this.parado = false;
    // diagnóstico: quantas notificações chegaram e as últimas (para perceber uma consola que não responde)
    this.avisos = 0; this.estados = 0; this.ultimos = [];
  }
  Controlo.prototype._enviar = function (bytes) {
    var self = this;
    var p = this.fila.then(function () {
      if (self.parado) return;
      return pedacos(bytes).reduce(function (cadeia, pedaco) {
        return cadeia.then(function () { return self.escrever(pedaco); });
      }, Promise.resolve());
    });
    this.fila = p.catch(function () {});
    return p;
  };
  // Envia e espera por uma resposta curta (ou desiste ao fim de tempoMs).
  Controlo.prototype._pedir = function (bytes, tempoMs) {
    var self = this;
    return new Promise(function (ok) {
      var espera = { ok: ok };
      espera.tempo = setTimeout(function () {
        var i = self.esperas.indexOf(espera);
        if (i >= 0) self.esperas.splice(i, 1);
        ok(false);
      }, tempoMs);
      self.esperas.push(espera);
      self._enviar(bytes).catch(function () {});
    });
  };
  // Devolve true se a bicicleta respondeu ao arranque.
  Controlo.prototype.iniciar = function () {
    var self = this;
    var lista = cmd.arranque();
    var respondeu = false;
    var tempo = this.opcoes.tempoResposta || 1000;
    function passo(i, tentativa) {
      if (self.parado || i >= lista.length) return Promise.resolve();
      return self._pedir(lista[i], tempo).then(function (ok) {
        if (ok) { respondeu = true; return passo(i + 1, 0); }
        // as primeiras mensagens podem perder-se (consola a acordar): insiste 3 vezes em cada uma
        // enquanto a bicicleta for respondendo. Se nunca respondeu, manda o resto da sequência uma
        // vez na mesma: há consolas que só respondem ao «estou aqui» e acordam com o arranque.
        if (tentativa < 2 && (respondeu || i === 0)) return passo(i, tentativa + 1);
        return passo(i + 1, respondeu ? 0 : 2);
      });
    }
    return passo(0, 0).then(function () {
      if (!self.parado) self._relogio = setInterval(function () { self._tique(); }, self.opcoes.intervalo || 500);
      return respondeu;
    });
  };
  Controlo.prototype._tique = function () {
    if (this._ocupado) return; // a fila ainda não esvaziou: não acumula pedidos
    var self = this;
    this._ocupado = true;
    var envio;
    if (this.nivelPedido != null) { var n = this.nivelPedido; this.nivelPedido = null; envio = this._enviar(cmd.resistencia(n)); }
    else envio = this._enviar(cmd.manterVivo());
    envio.then(function () { self._ocupado = false; }, function () { self._ocupado = false; });
  };
  Controlo.prototype.definirNivel = function (nivel) {
    this.nivelPedido = Math.max(1, Math.min(NIVEL_MAX, Math.round(nivel)));
  };
  // Recebe uma notificação; devolve os dados do pacote de estado, se for um.
  Controlo.prototype.receber = function (bytes) {
    this.avisos++;
    var hx = ''; for (var i = 0; i < bytes.length; i++) hx += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    this.ultimos.push(hx); if (this.ultimos.length > 3) this.ultimos.shift();
    var r = this.leitor.receber(bytes);
    if (!r) return null;
    if (this.esperas.length) { var e = this.esperas.shift(); clearTimeout(e.tempo); e.ok(true); }
    if (r.estado) this.estados++;
    return r.estado || null;
  };
  Controlo.prototype.diagnostico = function () {
    return this.avisos + ' / ' + this.estados + (this.ultimos.length ? ' · ' + this.ultimos.join(' ') : '');
  };
  Controlo.prototype.parar = function () {
    this.parado = true;
    clearInterval(this._relogio);
    this.esperas.forEach(function (e) { clearTimeout(e.tempo); e.ok(false); });
    this.esperas = [];
  };

  // Para a bicicleta simulada e para os testes: monta o pacote de estado de 26 bytes.
  function montarEstado(d) {
    var p = repetir(0, 25);
    p[0] = 0xf0; p[1] = 0xbc;
    var vel = Math.round((d.velocidade || 0) * 10), dist = Math.round((d.distancia || 0) / 100), kcal = Math.round(d.calorias || 0);
    p[6] = (vel >> 8) & 0xff; p[7] = vel & 0xff;
    p[9] = Math.round(d.cadencia || 0) & 0xff;
    p[10] = (kcal >> 8) & 0xff; p[11] = kcal & 0xff;
    p[12] = (dist >> 8) & 0xff; p[13] = dist & 0xff;
    p[14] = d.resistencia || 1;
    p[18] = d.pulsacao || 0;
    return comSoma(p);
  }

  raiz.Domyos = {
    UUID: UUID,
    NIVEL_MAX: NIVEL_MAX,
    soma: soma,
    cmd: cmd,
    pedacos: pedacos,
    potenciaEstimada: potenciaEstimada,
    lerEstado: lerEstado,
    Leitor: Leitor,
    Controlo: Controlo,
    montarEstado: montarEstado,
  };
})(typeof window !== 'undefined' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));
