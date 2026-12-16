// Ligação à bicicleta: três «transportes» (app Android nativa, Web Bluetooth do Chrome e bicicleta
// simulada) e, por cima deles, o controlo FTMS que lê os dados e muda a resistência.
(function (raiz) {
  'use strict';
  var FTMS = raiz.FTMS;
  var U = FTMS.UUID;
  var D = raiz.Domyos;
  var S = raiz.Sensores;

  // característica: número curto (FTMS, ex. 0x2ad2) ou UUID completo em texto (Domyos)
  function hex4(curto) { return typeof curto === 'string' ? curto : curto.toString(16).padStart(4, '0'); }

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
      if (ev.t === 'loja') { if (raiz.aoLoja) raiz.aoLoja(ev); return; }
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
      case 'dados': this.aoDados(ev.c.length > 4 ? ev.c.toLowerCase() : parseInt(ev.c, 16), FTMS.hexParaBytes(ev.hex)); break;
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
        domyos: !!ev.domyos,
        potencia: !!ev.potencia,
        cadencia: !!ev.cadencia,
        pulso: !!ev.pulso,
        servicos: ev.servicos || [],
        funcionalidades: self._leituras[hex4(U.funcionalidades)],
        gama: self._leituras[hex4(U.gamaResistencia)],
        gamaInclinacao: self._leituras[hex4(U.gamaInclinacao)],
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
      ? { acceptAllDevices: true, optionalServices: [U.servico, 0x180d, 0x1818, 0x1816, 0x180a, 0x1814, D.UUID.servico] }
      : { filters: [{ services: [U.servico] }, { services: [0x1818] }, { services: [0x1816] }, { namePrefix: 'Domyos' }], optionalServices: [U.servico, 0x180d, 0x1818, 0x1816, 0x180a, D.UUID.servico] };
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
      if (!svc) return self._ligarDomyos(info).then(function (i) { return i.domyos ? self._ligarPadrao(i, true) : self._ligarPadrao(i, false); });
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
        .then(function (b) { info.gama = b; return ler(U.gamaInclinacao); })
        .then(function (b) { info.gamaInclinacao = b; return subscrever(U.pontoControlo); })
        .then(function () { return subscrever(U.dadosBicicleta); })
        .then(function () { return subscrever(U.dadosPassadeira); })
        .then(function () { return subscrever(U.estado); })
        .then(function () { return self._ligarPadrao(info, true); });
    });
  };
  // bicicleta Domyos sem FTMS: subscreve as notificações da porta série e guarda a característica de escrita
  TransporteWeb.prototype._ligarDomyos = function (info) {
    var self = this;
    return this._srv.getPrimaryService(D.UUID.servico).then(function (svc) {
      return svc.getCharacteristic(D.UUID.escrita).then(function (esc) {
        self._car[D.UUID.escrita] = esc;
        return svc.getCharacteristic(D.UUID.avisos);
      }).then(function (av) {
        av.addEventListener('characteristicvaluechanged', function (e) {
          var dv = e.target.value;
          self.aoDados(D.UUID.avisos, new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength)));
        });
        return av.startNotifications();
      }).then(function () { info.domyos = true; return info; });
    }).catch(function () { return info; });
  };
  // serviços padrão: pulsação sempre; potência e cadência só se a bicicleta não falar FTMS nem Domyos
  TransporteWeb.prototype._ligarPadrao = function (info, soPulso) {
    var self = this;
    function ouvir(servico, car, campo) {
      return self._srv.getPrimaryService(servico).then(function (svc) { return svc.getCharacteristic(car); }).then(function (c) {
        c.addEventListener('characteristicvaluechanged', function (e) {
          var v = e.target.value;
          self.aoDados(car, new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
        });
        return c.startNotifications().then(function () { info[campo] = true; });
      }).catch(function () {});
    }
    var p = soPulso ? Promise.resolve() : ouvir(S.UUID.potencia, S.UUID.medidaPotencia, 'potencia').then(function () { return ouvir(S.UUID.csc, S.UUID.medidaCsc, 'cadencia'); });
    return p.then(function () { return ouvir(S.UUID.pulso, S.UUID.medidaPulso, 'pulso'); }).then(function () { return info; });
  };
  TransporteWeb.prototype.escrever = function (curto, bytes) {
    var c = this._car[curto];
    if (c && !c.properties.write && c.properties.writeWithoutResponse && c.writeValueWithoutResponse) return c.writeValueWithoutResponse(bytes);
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
    if (this.opcoes.sensores) {
      // bicicleta de demonstração só com os sensores padrão de potência e pulsação (não muda a resistência)
      this._t = 0; this._voltas = 0; this._tempo = 0;
      this._relogio = setInterval(function () { self._passoSensores(); }, 250);
      return Promise.resolve({ nome: 'Bicicleta com sensores (demonstração)', ftms: false, potencia: true, pulso: true, servicos: ['1818', '180d'] });
    }
    if (this.opcoes.domyos) {
      // bicicleta Domyos de demonstração: sem FTMS, fala o protocolo próprio byte a byte
      this.nivel = 3; this._t = 0; this._dist = 0; this._pedaco = null; this.arranques = 0;
      return Promise.resolve({ nome: 'Domyos-Bike-demo', ftms: false, domyos: true, servicos: ['1800', '180a', D.UUID.servico] });
    }
    var simulacao = this.opcoes.semSimulacao ? 0 : (1 << 13);
    var feat = new Uint8Array(8);
    var dv = new DataView(feat.buffer);
    if (this.opcoes.passadeira) {
      // passadeira de demonstração: anda a ~9 km/h e aceita inclinação de 0 a 12 %
      dv.setUint32(4, this.opcoes.semInclinacao ? 0 : (1 << 1), true);
      var gi = new Uint8Array(6), gv = new DataView(gi.buffer);
      gv.setInt16(0, 0, true); gv.setInt16(2, 120, true); gv.setUint16(4, 5, true);
      this._t = 0; this._dist = 0; this.inclinacao = 0;
      this._relogio = setInterval(function () { self._passoPassadeira(); }, 250);
      return Promise.resolve({ nome: 'Passadeira de demonstração', ftms: true, servicos: [FTMS.uuid128(U.servico)], funcionalidades: feat, gamaInclinacao: gi });
    }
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
  TransporteSimulado.prototype._passoSensores = function () {
    this._t += 0.25;
    var cad = this.ritmo ? this.cadenciaBase + 5 * Math.sin(this._t / 3) : 0;
    this._voltas += cad / 60 * 0.25;
    this._tempo += 256; // 0,25 s em 1/1024 s
    // como os sensores reais: só manda o tempo da última volta inteira do pedaleiro
    var inteiras = Math.floor(this._voltas);
    if (inteiras !== this._ultimaVolta && cad > 0) { this._ultimaVolta = inteiras; this._tempoVolta = Math.round(this._tempo - (this._voltas - inteiras) / (cad / 60) * 1024); }
    var pot = this.ritmo ? 150 + 10 * Math.sin(this._t / 5) : 0;
    this.ultimo = { cadencia: cad, potencia: Math.round(pot) };
    this.aoDados(S.UUID.medidaPotencia, S.montarPotencia(pot, inteiras, this._tempoVolta || 0));
    if (Math.round(this._t * 4) % 4 === 0) this.aoDados(S.UUID.medidaPulso, new Uint8Array([0, 128]));
  };
  TransporteSimulado.prototype._passoPassadeira = function () {
    this._t += 0.25;
    var base = this.opcoes.velocidade == null ? 9 : this.opcoes.velocidade;
    var vel = this.ritmo ? Math.max(0, base + 0.6 * Math.sin(this._t / 7)) * Math.min(1, this._t / 3) : 0;
    this._dist += (vel / 3.6) * 0.25;
    this.ultimo = { velocidade: vel, distancia: this._dist, inclinacaoMaquina: this.inclinacao };
    this.aoDados(U.dadosPassadeira, FTMS.montarDadosPassadeira(this.ultimo));
  };
  // Domyos simulada: junta os pedaços de 20 bytes, responde ao arranque e manda o estado (partido em 20 + 6)
  TransporteSimulado.prototype._escreverDomyos = function (bytes) {
    var self = this;
    var p = bytes[0] === 0xf0 || !this._pedaco ? bytes : (function () { var j = new Uint8Array(self._pedaco.length + bytes.length); j.set(self._pedaco); j.set(bytes, self._pedaco.length); return j; })();
    if (bytes.length === 20) { this._pedaco = p; return Promise.resolve(); }
    this._pedaco = null;
    if (D.soma(p.subarray(0, p.length - 1)) !== p[p.length - 1]) return Promise.resolve(); // soma errada: a bicicleta ignora
    this.registo.push(FTMS.bytesParaHex(p));
    var op = p[1];
    if (op === 0xad && p.length === 23 && p[10] !== 0xff) this.nivel = p[10];
    var resposta;
    if (op === 0xac) {
      this._t += 0.5;
      var cad = this.ritmo ? Math.max(40, this.cadenciaBase + 6 * Math.sin(this._t / 3) - (this.nivel - 3) * 1.5) : 0;
      var vel = cad * 0.3;
      this._dist += (vel / 3.6) * 0.5;
      this.ultimo = { velocidade: vel, cadencia: cad, resistencia: this.nivel, distancia: this._dist, pulsacao: 120 };
      var est = D.montarEstado(this.ultimo);
      setTimeout(function () { self.aoDados(D.UUID.avisos, est.slice(0, 20)); self.aoDados(D.UUID.avisos, est.slice(20)); }, 20);
      return Promise.resolve();
    }
    if (op === 0xc8) this.arranques++;
    if (this.opcoes.semArranque) return Promise.resolve(); // consola que não responde ao arranque, só ao «estou aqui»
    resposta = new Uint8Array([0xf0, op, 0x00, (0xf0 + op) & 0xff]);
    setTimeout(function () { self.aoDados(D.UUID.avisos, resposta); }, 20);
    return Promise.resolve();
  };
  TransporteSimulado.prototype.escrever = function (curto, bytes) {
    var self = this;
    if (this.opcoes.domyos) return this._escreverDomyos(bytes);
    this.registo.push(FTMS.bytesParaHex(bytes));
    var op = bytes[0];
    var res = 1;
    if (op === 0x03) {
      if (!this.opcoes.passadeira || this.opcoes.semInclinacao) res = 2;
      else this.inclinacao = new DataView(bytes.buffer, bytes.byteOffset).getInt16(1, true) / 10;
    } else if (op === 0x11) {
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
  // passadeira = true: é uma passadeira de corrida. A app só lhe lê a velocidade e, se ela deixar,
  // muda a inclinação. Nunca manda arrancar, parar nem mudar a velocidade do tapete.
  function Bicicleta(transporte, passadeira) {
    this.t = transporte;
    this.passadeira = !!passadeira;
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
    if (this.domyos && c === D.UUID.avisos) {
      var dd = this.domyos.receber(bytes);
      if (dd && this.modo === 'manual' && !this.passadeira) {
        // a consola não respondeu ao arranque mas está a mandar o estado: afinal dá para a comandar
        this.gama = { min: 10, max: D.NIVEL_MAX * 10, passo: 10 };
        this.modo = 'resistencia';
        this.aoMudarModo(this.modo);
      }
      if (dd) {
        for (var kd in dd) this.dados[kd] = dd[kd];
        this.dados.recebido = Date.now();
        this.aoDados(this.dados);
      }
    } else if (c === S.UUID.medidaPotencia || c === S.UUID.medidaCsc) {
      var r = c === S.UUID.medidaPotencia ? S.lerPotencia(bytes) : S.lerCsc(bytes);
      if (!r) return;
      if (!this._cadencia) this._cadencia = new S.Cadencia();
      if (r.voltasPedal != null) this.dados.cadencia = this._cadencia.atualizar(r.voltasPedal, r.tempoPedal);
      if (r.potencia != null) this.dados.potencia = r.potencia;
      this.dados.recebido = Date.now();
      this.aoDados(this.dados);
    } else if (c === S.UUID.medidaPulso) {
      var hr = S.lerPulso(bytes);
      if (hr) this.dados.pulsacao = hr.pulsacao;
    } else if (c === U.dadosBicicleta) {
      var d = FTMS.lerDadosBicicleta(bytes);
      for (var k in d) this.dados[k] = d[k];
      this.dados.recebido = Date.now();
      this.aoDados(this.dados);
    } else if (c === U.dadosPassadeira) {
      var dp = FTMS.lerDadosPassadeira(bytes);
      for (var kp in dp) this.dados[kp] = dp[kp];
      this.dados.passadeira = true;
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
    // SEGURANÇA: o protocolo da bicicleta Domyos só se envia a bicicletas Domyos («Domyos-Bike…»).
    // As passadeiras e elípticas Domyos usam a mesma porta série, e os comandos de arranque da
    // bicicleta põem a velocidade a zero e podem parar o tapete. A essas máquinas não se escreve nada.
    if (info.domyos && (this.passadeira || !/^domyos-bike/i.test(info.nome || ''))) info.domyos = false;
    if (!info.ftms && info.domyos && !this.passadeira) {
      // Domyos: protocolo próprio. Níveis 1 a 15, guardados em décimas como no FTMS (10 a 150)
      this.domyos = new D.Controlo(function (b) { return self.t.escrever(D.UUID.escrita, b); });
      return this.domyos.iniciar().then(function (respondeu) {
        self.gama = respondeu ? { min: 10, max: D.NIVEL_MAX * 10, passo: 10 } : null;
        self.modo = respondeu ? 'resistencia' : 'manual';
        self.aoMudarModo(self.modo);
        return self.modo;
      });
    }
    if (!info.ftms) { this.modo = 'manual'; this.aoMudarModo(this.modo); return Promise.resolve(this.modo); }
    if (this.passadeira) {
      this.gamaInclinacao = FTMS.lerGamaInclinacao(info.gamaInclinacao);
      if (!(feat && feat.alvoInclinacao)) { this.modo = 'manual'; this.aoMudarModo(this.modo); return Promise.resolve(this.modo); }
      if (!this.gamaInclinacao) this.gamaInclinacao = { min: 0, max: 10, passo: 0.5 };
      return this._comando(FTMS.cmd.pedirControlo()).then(function (r) {
        self.controlo = r;
        self.modo = 'inclinacao';
        self.aoMudarModo(self.modo);
        return self.modo;
      });
    }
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
    if (this.modo === 'inclinacao') return this._inclinarPassadeira(inclinacao, forcar);
    var valor = this.modo === 'simulacao' ? Math.round(inclinacao * 10) / 10 : FTMS.resistenciaDaFracao(this.gama, fracao);
    var mudou = this.ultimaInclinacao === null || Math.abs(valor - this.ultimaInclinacao) >= (this.modo === 'simulacao' ? 0.3 : 1);
    if (!forcar && !mudou && agora - this.ultimoEnvio < 10000) return;
    if (this.domyos) {
      // a Domyos não responde aos comandos de nível: o pedido segue no próximo «estou aqui»
      this.ultimaInclinacao = valor; this.ultimoEnvio = agora; this.valorEnviado = valor;
      this.domyos.definirNivel(valor / 10);
      return;
    }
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
  // Passadeira: a inclinação muda devagar (o motor é lento), no máximo de 4 em 4 segundos,
  // nunca abaixo de 0 % e sempre dentro da gama que a máquina anuncia.
  Bicicleta.prototype.inclinacaoPassadeira = function (inclinacao) {
    var g = this.gamaInclinacao || { min: 0, max: 10, passo: 0.5 };
    var v = Math.max(Math.max(0, g.min), Math.min(g.max, inclinacao));
    return Math.round(Math.round(v / g.passo) * g.passo * 10) / 10;
  };
  Bicicleta.prototype._inclinarPassadeira = function (inclinacao, forcar) {
    var agora = Date.now();
    var valor = this.inclinacaoPassadeira(inclinacao);
    if (valor === this.ultimaInclinacao) return;
    if (!forcar && agora - this.ultimoEnvio < 4000) return;
    if (this.ocupada) return;
    this.ocupada = true;
    this.ultimaInclinacao = valor;
    this.ultimoEnvio = agora;
    this.valorEnviado = valor;
    var self = this;
    this._comando(FTMS.cmd.inclinacaoAlvo(valor)).then(function (r) {
      self.ocupada = false;
      if (!r.ok && r.codigo === 5) self._comando(FTMS.cmd.pedirControlo());
      else if (!r.ok && r.codigo === 2) { self.modo = 'manual'; self.aoMudarModo(self.modo); }
      if (!r.ok) self.registoErros.push(r.texto);
    });
  };
  Bicicleta.prototype.desligar = function () {
    var self = this;
    if (this.passadeira) {
      // não manda parar o tapete: só volta a pôr a passadeira plana
      var plano = this.modo === 'inclinacao' && this.ultimaInclinacao ? this._comando(FTMS.cmd.inclinacaoAlvo(this.inclinacaoPassadeira(0))) : Promise.resolve();
      return plano.then(function () { self.t.desligar(); }, function () { self.t.desligar(); });
    }
    if (this.domyos) {
      this.domyos.parar();
      this.t.desligar();
      return Promise.resolve();
    }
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
