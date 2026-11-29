// Ligação à bicicleta: três «transportes» (app Android nativa, Web Bluetooth do Chrome e bicicleta
// simulada) e, por cima deles, o controlo FTMS que lê os dados e muda a resistência.
(function (raiz) {
  'use strict';
  var FTMS = raiz.FTMS;
  var U = FTMS.UUID;

  function hex4(curto) { return curto.toString(16).padStart(4, '0'); }

  // ---------- Transporte 1: app Android (ponte window.BikeNative escrita em Java) ----------
  function TransporteNativo() {
    this.tipo = 'nativo';
    this.aoDados = function () {};
    this.aoDesligar = function () {};
    this.aoEncontrar = function () {};
    this.aoEstado = function () {};
    this._leituras = {};
    this._espera = null;
    var self = this;
    raiz.nativo = function (ev) {
      if (typeof ev === 'string') { try { ev = JSON.parse(ev); } catch (e) { return; } }
      if (ev.t === 'tv') { if (raiz.aoTv) raiz.aoTv(ev); return; }
      if (ev.t === 'tvs') { if (raiz.aoTvs) raiz.aoTvs(ev); return; }
      self._evento(ev);
    };
  }
  TransporteNativo.disponivel = function () { return typeof window !== 'undefined' && !!window.BikeNative; };
  TransporteNativo.prototype._evento = function (ev) {
    switch (ev.t) {
      case 'encontrado': this.aoEncontrar(ev); break;
      case 'estado':
        this.aoEstado(ev);
        if (ev.s === 'desligado') {
          if (this._espera) { var w = this._espera; this._espera = null; w.falha(new Error(ev.msg || 'A ligação falhou.')); }
          this.aoDesligar(ev.msg);
        }
        break;
      case 'leitura': this._leituras[ev.c] = FTMS.hexParaBytes(ev.hex); break;
      case 'pronto':
        if (this._espera) { var e = this._espera; this._espera = null; e.ok(ev); }
        break;
      case 'erro':
        this.aoEstado({ s: 'erro', msg: ev.msg });
        if (this._espera) { var x = this._espera; this._espera = null; x.falha(new Error(ev.msg)); }
        break;
      case 'dados': this.aoDados(parseInt(ev.c, 16), FTMS.hexParaBytes(ev.hex)); break;
    }
  };
  TransporteNativo.prototype.procurar = function () { window.BikeNative.procurar(); };
  TransporteNativo.prototype.pararProcura = function () { window.BikeNative.pararProcura(); };
  TransporteNativo.prototype.ligar = function (endereco) {
    var self = this;
    this._leituras = {};
    return new Promise(function (ok, falha) {
      self._espera = { ok: ok, falha: falha };
      window.BikeNative.ligar(endereco);
      setTimeout(function () {
        if (self._espera) { self._espera = null; falha(new Error('A bicicleta não respondeu a tempo.')); }
      }, 20000);
    }).then(function (ev) {
      return {
        nome: ev.nome,
        ftms: !!ev.ftms,
        servicos: ev.servicos || [],
        funcionalidades: self._leituras[hex4(U.funcionalidades)],
        gama: self._leituras[hex4(U.gamaResistencia)],
      };
    });
  };
  TransporteNativo.prototype.escrever = function (curto, bytes) {
    window.BikeNative.escrever(hex4(curto), FTMS.bytesParaHex(bytes));
    return Promise.resolve();
  };
  TransporteNativo.prototype.desligar = function () { window.BikeNative.desligar(); };

  // ---------- Transporte 2: Web Bluetooth (Chrome no Android, Windows, Mac) ----------
  function TransporteWeb() {
    this.tipo = 'web';
    this.aoDados = function () {};
    this.aoDesligar = function () {};
    this._car = {};
  }
  TransporteWeb.disponivel = function () {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth;
  };
  TransporteWeb.prototype.ligar = function (todos) {
    var self = this;
    var pedido = todos
      ? { acceptAllDevices: true, optionalServices: [U.servico, 0x180d, 0x1818, 0x180a] }
      : { filters: [{ services: [U.servico] }], optionalServices: [0x180d, 0x1818, 0x180a] };
    var info = { ftms: false, servicos: [] };
    return navigator.bluetooth.requestDevice(pedido).then(function (disp) {
      self._disp = disp;
      info.nome = disp.name || 'Bicicleta';
      disp.addEventListener('gattserverdisconnected', function () { self.aoDesligar('A ligação caiu.'); });
      return disp.gatt.connect();
    }).then(function (srv) {
      self._srv = srv;
      return srv.getPrimaryServices().catch(function () { return []; });
    }).then(function (lista) {
      info.servicos = lista.map(function (s) { return s.uuid; });
      return self._srv.getPrimaryService(U.servico).catch(function () { return null; });
    }).then(function (svc) {
      if (!svc) return info;
      info.ftms = true;
      function car(c) { return svc.getCharacteristic(c).then(function (x) { self._car[c] = x; return x; }).catch(function () { return null; }); }
      function ler(c) {
        return car(c).then(function (x) { return x ? x.readValue() : null; })
          .then(function (dv) { return dv ? new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength)) : null; })
          .catch(function () { return null; });
      }
      function subscrever(c) {
        return car(c).then(function (x) {
          if (!x) return;
          x.addEventListener('characteristicvaluechanged', function (e) {
            var dv = e.target.value;
            self.aoDados(c, new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength)));
          });
          return x.startNotifications();
        }).catch(function () {});
      }
      return ler(U.funcionalidades).then(function (b) { info.funcionalidades = b; return ler(U.gamaResistencia); })
        .then(function (b) { info.gama = b; return subscrever(U.pontoControlo); })
        .then(function () { return subscrever(U.dadosBicicleta); })
        .then(function () { return subscrever(U.estado); })
        .then(function () { return info; });
    });
  };
  TransporteWeb.prototype.escrever = function (curto, bytes) {
    var c = this._car[curto];
    if (!c) return Promise.reject(new Error('sem característica ' + hex4(curto)));
    return (c.writeValueWithResponse ? c.writeValueWithResponse(bytes) : c.writeValue(bytes));
  };
  TransporteWeb.prototype.desligar = function () {
    if (this._disp && this._disp.gatt.connected) this._disp.gatt.disconnect();
  };

  // ---------- Transporte 3: bicicleta simulada (para experimentar sem bicicleta e para os testes) ----------
  // Fala FTMS ao nível dos bytes, por isso exercita exatamente o mesmo código que a bicicleta real.
  function TransporteSimulado(opcoes) {
    this.tipo = 'simulado';
    this.opcoes = opcoes || {};
    this.aoDados = function () {};
    this.aoDesligar = function () {};
    this.inclinacao = 0;
    this.nivel = 50; // décimas (gama 10..320 = níveis 1..32)
    this.registo = [];
    this.cadenciaBase = this.opcoes.cadencia || 85;
    this.ritmo = this.opcoes.ritmo == null ? 1 : this.opcoes.ritmo; // 0 = parado
  }
  TransporteSimulado.prototype.ligar = function () {
    var self = this;
    var simulacao = this.opcoes.semSimulacao ? 0 : (1 << 13);
    var feat = new Uint8Array(8);
    var dv = new DataView(feat.buffer);
    dv.setUint32(0, (1 << 1) | (1 << 7) | (1 << 14), true);
    dv.setUint32(4, (1 << 2) | simulacao, true);
    var gama = new Uint8Array(6);
    var g = new DataView(gama.buffer);
    g.setInt16(0, 10, true); g.setInt16(2, 320, true); g.setUint16(4, 10, true);
    this._t = 0;
    this._dist = 0;
    this._relogio = setInterval(function () { self._passo(); }, 250);
    return Promise.resolve({ nome: 'Bicicleta de demonstração', ftms: true, servicos: [FTMS.uuid128(U.servico)], funcionalidades: feat, gama: gama });
  };
  TransporteSimulado.prototype._passo = function () {
    this._t += 0.25;
    var esforcoSubida = this.opcoes.semSimulacao ? (this.nivel - 50) / 40 : this.inclinacao;
    // pedala um pouco mais devagar nas subidas, como uma pessoa
    var cad = this.ritmo ? Math.max(40, this.cadenciaBase + 6 * Math.sin(this._t / 3) - Math.max(0, esforcoSubida) * 2.2) : 0;
    var pot = this.ritmo ? Math.max(0, 140 + Math.max(0, esforcoSubida) * 16 + 10 * Math.sin(this._t / 5)) * this.ritmo : 0;
    var vel = cad ? cad * 0.36 : 0;
    this._dist += (vel / 3.6) * 0.25;
    this.ultimo = { velocidade: vel, cadencia: cad, potencia: Math.round(pot), resistencia: Math.round(this.nivel / 10), distancia: this._dist };
    this.aoDados(U.dadosBicicleta, FTMS.montarDadosBicicleta(this.ultimo));
  };
  TransporteSimulado.prototype.escrever = function (curto, bytes) {
    var self = this;
    this.registo.push(FTMS.bytesParaHex(bytes));
    var op = bytes[0];
    var res = 1;
    if (op === 0x11) {
      if (this.opcoes.semSimulacao) res = 2;
      else this.inclinacao = new DataView(bytes.buffer, bytes.byteOffset).getInt16(3, true) / 100;
    } else if (op === 0x04) {
      this.nivel = bytes.length > 2 ? new DataView(bytes.buffer, bytes.byteOffset).getInt16(1, true) : bytes[1];
    }
    setTimeout(function () { self.aoDados(U.pontoControlo, new Uint8Array([0x80, op, res])); }, 30);
    return Promise.resolve();
  };
  TransporteSimulado.prototype.desligar = function () { clearInterval(this._relogio); };

  // ---------- Controlo FTMS da bicicleta ----------
  function Bicicleta(transporte) {
    this.t = transporte;
    this.dados = {};
    this.modo = 'manual'; // 'simulacao' | 'resistencia' | 'manual'
    this.gama = null;
    this.ultimaInclinacao = null;
    this.ultimoEnvio = 0;
    this.ocupada = false;
    this.pendente = null;
    this.aoDados = function () {};
    this.aoMudarModo = function () {};
    this.aoDesligar = function () {};
    this.registoErros = [];
    var self = this;
    transporte.aoDados = function (c, b) { self._dados(c, b); };
    transporte.aoDesligar = function (m) { self.aoDesligar(m); };
  }
  Bicicleta.prototype._dados = function (c, bytes) {
    if (c === U.dadosBicicleta) {
      var d = FTMS.lerDadosBicicleta(bytes);
      for (var k in d) this.dados[k] = d[k];
      this.dados.recebido = Date.now();
      this.aoDados(this.dados);
    } else if (c === U.pontoControlo) {
      var r = FTMS.lerResposta(bytes);
      if (r && this._resposta && this._resposta.op === r.pedido) {
        var e = this._resposta; this._resposta = null; clearTimeout(e.tempo); e.ok(r);
      }
    }
  };
  // Envia um comando e espera pela resposta (ou desiste ao fim de 2 s: algumas bicicletas não respondem).
  Bicicleta.prototype._comando = function (bytes) {
    var self = this;
    return new Promise(function (ok) {
      var op = bytes[0];
      self._resposta = { op: op, ok: ok, tempo: setTimeout(function () { self._resposta = null; ok({ pedido: op, ok: false, codigo: 0, texto: 'sem resposta' }); }, 2000) };
      self.t.escrever(U.pontoControlo, bytes).catch(function (e) {
        clearTimeout(self._resposta && self._resposta.tempo); self._resposta = null;
        ok({ pedido: op, ok: false, codigo: -1, texto: String(e && e.message || e) });
      });
    });
  };
  // Depois de ligar: pede controlo, arranca e escolhe a melhor maneira de mudar a resistência.
  Bicicleta.prototype.preparar = function (info) {
    var self = this;
    this.info = info;
    this.nome = info.nome;
    var feat = FTMS.lerFuncionalidades(info.funcionalidades);
    this.funcionalidades = feat;
    this.gama = FTMS.lerGamaResistencia(info.gama);
    if (!info.ftms) { this.modo = 'manual'; this.aoMudarModo(this.modo); return Promise.resolve(this.modo); }
    return this._comando(FTMS.cmd.pedirControlo()).then(function (r) {
      self.controlo = r;
      return self._comando(FTMS.cmd.iniciar());
    }).then(function () {
      if (feat && !feat.simulacao && feat.alvoResistencia) return { ok: false, codigo: 2 };
      return self._comando(FTMS.cmd.simulacao(0));
    }).then(function (r) {
      if (r.ok || (r.codigo === 0 && feat && feat.simulacao)) self.modo = 'simulacao';
      else if (feat ? feat.alvoResistencia : true) {
        if (!self.gama) self.gama = { min: 10, max: 200, passo: 10 };
        self.modo = 'resistencia';
      } else self.modo = 'manual';
      self.aoMudarModo(self.modo);
      return self.modo;
    });
  };
  // Pede à bicicleta a resistência para esta inclinação. Só envia quando muda o suficiente,
  // e nunca mais do que um comando de cada vez.
  Bicicleta.prototype.definirInclinacao = function (inclinacao, fracao, forcar) {
    if (this.modo === 'manual') return;
    var agora = Date.now();
    var valor = this.modo === 'simulacao' ? Math.round(inclinacao * 10) / 10 : FTMS.resistenciaDaFracao(this.gama, fracao);
    var mudou = this.ultimaInclinacao === null || Math.abs(valor - this.ultimaInclinacao) >= (this.modo === 'simulacao' ? 0.3 : 1);
    if (!forcar && !mudou && agora - this.ultimoEnvio < 10000) return;
    if (this.ocupada) { this.pendente = [inclinacao, fracao]; return; }
    this.ocupada = true;
    this.ultimaInclinacao = valor;
    this.ultimoEnvio = agora;
    this.valorEnviado = valor;
    var self = this;
    var bytes = this.modo === 'simulacao' ? FTMS.cmd.simulacao(valor) : FTMS.cmd.resistencia(valor);
    this._comando(bytes).then(function (r) {
      self.ocupada = false;
      if (!r.ok && r.codigo === 5) {
        // perdeu o controlo (por exemplo, outra app ligou-se): pede outra vez
        self._comando(FTMS.cmd.pedirControlo());
      } else if (!r.ok && r.codigo === 2 && self.modo === 'simulacao') {
        self.modo = 'resistencia';
        if (!self.gama) self.gama = { min: 10, max: 200, passo: 10 };
        self.aoMudarModo(self.modo);
      }
      if (!r.ok) self.registoErros.push(r.texto);
      if (self.pendente) { var p = self.pendente; self.pendente = null; self.definirInclinacao(p[0], p[1]); }
    });
  };
  Bicicleta.prototype.desligar = function () {
    var self = this;
    var fim = this.modo === 'manual' ? Promise.resolve() : this._comando(FTMS.cmd.simulacao(0)).then(function () { return self._comando(FTMS.cmd.parar()); });
    return fim.then(function () { self.t.desligar(); }, function () { self.t.desligar(); });
  };

  raiz.Ligacao = {
    TransporteNativo: TransporteNativo,
    TransporteWeb: TransporteWeb,
    TransporteSimulado: TransporteSimulado,
    Bicicleta: Bicicleta,
  };
})(typeof window !== 'undefined' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));
