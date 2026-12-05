// Pedalada: escolher circuito, ligar a bicicleta e pedalar com a resistência a seguir a estrada.
(function (P) {
  'use strict';
  var C = P.Circuitos, L = P.Ligacao, Cena = P.Cena;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var RAPIDO = Math.max(1, Number(params.get('rapido')) || 1); // só para testes: acelera o tempo

  // ---------- definições guardadas ----------
  // Perfis de ciclista (sem password): cada um tem o seu histórico, peso e dificuldade.
  // O primeiro perfil (id '') usa as chaves antigas, para não se perder o que já estava guardado.
  var POR_PERFIL = { historico: 1, peso: 1, dificuldade: 1, ciclista: 1 };
  var perfilAtivo = '';
  function chaveDe(chave) { return 'pedalada.' + (POR_PERFIL[chave] && perfilAtivo ? 'p.' + perfilAtivo + '.' : '') + chave; }
  function lerGuardado(chave, omissao) {
    try { var v = localStorage.getItem(chaveDe(chave)); return v == null ? omissao : JSON.parse(v); } catch (e) { return omissao; }
  }
  function guardar(chave, valor) {
    try { localStorage.setItem(chaveDe(chave), JSON.stringify(valor)); } catch (e) { /* sem armazenamento */ }
  }
  var perfis = lerGuardado('perfis', [{ id: '', nome: 'Eu' }]);
  if (!perfis.length) perfis = [{ id: '', nome: 'Eu' }];
  perfilAtivo = lerGuardado('perfilAtivo', perfis[0].id);
  if (!perfis.some(function (x) { return x.id === perfilAtivo; })) perfilAtivo = perfis[0].id;
  var CICLISTA_BASE = { tipo: 'homem', camisola: '#e63946', pele: '#e8b896', cabelo: '#3a2a1c' };
  function lerCiclista() { return Object.assign({}, CICLISTA_BASE, lerGuardado('ciclista', {})); }
  var cfg = { dificuldade: lerGuardado('dificuldade', 50), peso: lerGuardado('peso', 75), ciclista: lerCiclista() };

  // atividade: 'bici' (bicicleta estática) ou 'corrida' (passadeira)
  // 'corrida' e 'caminhada' usam a passadeira; a caminhada só muda as distâncias, os textos e o lugar no passeio
  var atividade = params.get('atividade') || lerGuardado('atividade', 'bici');
  if (atividade !== 'corrida' && atividade !== 'caminhada') atividade = 'bici';
  function corrida() { return atividade !== 'bici'; }
  function caminhada() { return atividade === 'caminhada'; }
  function Tc(corr, cam) { return caminhada() ? cam : corr; }
  function T(bici, corr) { return corrida() ? corr : bici; }
  // em modo corrida, os textos falam da passadeira
  function tx(s) { return corrida() ? String(s).replace(/Bicicleta/g, 'Passadeira').replace(/bicicleta/g, 'passadeira') : s; }
  var METAS = [2, 5, 10, 21, 0], METAS_CAM = [1, 2, 3, 5, 0]; // km; 0 = sem fim
  var METAS_BICI = [0, 10, 20, 30]; // km; 0 = circuito completo
  var metaBici = lerGuardado('metaBici', 0);
  // meta de bicicleta em metros: a escolhida, se for mais curta do que o circuito
  function metaBiciDe(p) { return metaBici && metaBici * 1000 < p.distancia ? metaBici * 1000 : p.distancia; }
  var metaCorrida = lerGuardado('metaCorrida', 5), metaCaminhada = lerGuardado('metaCaminhada', 2);
  function metaAtual() { return caminhada() ? metaCaminhada : metaCorrida; }
  // ritmo em min/km a partir da velocidade em m/s
  function ritmoTxt(ms) { if (!(ms > 0.3)) return '–'; var seg = Math.round(1000 / ms); return Math.floor(seg / 60) + ':' + String(seg % 60).padStart(2, '0'); }

  var estado = P.estado = {
    bicicleta: null,
    transporte: null,
    perfil: null,
    volta: null,
    ecra: 'inicio',
  };

  // ---------- utilitários ----------
  function num(v, casas) { return v.toFixed(casas).replace('.', ','); }
  function tempoTxt(s) {
    s = Math.floor(s);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
  }
  var tempoMsg;
  function mensagem(txt, ms) {
    var el = $('mensagem');
    el.textContent = tx(txt);
    el.classList.remove('oculto');
    clearTimeout(tempoMsg);
    tempoMsg = setTimeout(function () { el.classList.add('oculto'); }, ms || 4000);
  }
  function mostrarEcra(nome) {
    estado.ecra = nome;
    ['inicio', 'pedalar', 'fim'].forEach(function (n) { $('ecra-' + n).classList.toggle('ativo', n === nome); });
    window.scrollTo(0, 0);
  }

  // ---------- estado da ligação ----------
  var TEXTO_MODO = {
    simulacao: 'A app comanda a resistência a partir da inclinação da estrada.',
    resistencia: 'A app comanda o nível de resistência da bicicleta.',
    manual: 'Esta bicicleta não deixa a app mudar a resistência: muda tu no painel quando a app pedir.',
  };
  function textoModo(b) {
    if (!b.passadeira) return TEXTO_MODO[b.modo];
    if (b.modo === 'inclinacao') return 'A app muda a inclinação da passadeira a seguir a estrada. A velocidade és sempre tu que escolhes na passadeira.';
    return b.info && b.info.ftms ? 'A app lê a velocidade da passadeira. A inclinação, se quiseres, muda-la tu.' : 'Esta passadeira não envia a velocidade: escolhe-a no ecrã com os botões + e −.';
  }
  function atualizarEstado(tipo, texto) {
    var el = $('estado-bicicleta');
    el.className = 'pilula ' + tipo;
    el.querySelector('span').textContent = tx(texto);
    var ligada = tipo === 'ligada';
    $('bt-ligar').classList.toggle('oculto', ligada);
    $('bt-demo').classList.toggle('oculto', ligada);
    $('bt-desligar').classList.toggle('oculto', !ligada);
    if (ligada && estado.bicicleta) {
      $('ligar-titulo').textContent = estado.bicicleta.nome || tx('Bicicleta ligada');
      $('ligar-detalhe').textContent = textoModo(estado.bicicleta) + ' Escolhe um circuito.';
    } else if (!ligada && tipo !== 'a-ligar') {
      $('ligar-titulo').textContent = tx('Liga a tua bicicleta');
      $('ligar-detalhe').textContent = !L.TransporteNativo.disponivel() && !L.TransporteWeb.disponivel()
        ? tx('Para ligar a bicicleta usa a app Android Pedalada (ou o Chrome). Aqui podes experimentar com a bicicleta de demonstração.')
        : T('Liga a bicicleta e o Bluetooth do telemóvel. Fecha o Zwift ou outras apps que estejam ligadas a ela.',
          'Liga a passadeira e o Bluetooth do telemóvel. Fecha outras apps que estejam ligadas a ela. A app nunca mexe na velocidade do tapete.');
    }
  }

  function aposLigar(transporte, info) {
    var b = new L.Bicicleta(transporte, corrida());
    estado.bicicleta = b;
    estado.transporte = transporte;
    b.aoDesligar = function (msg) {
      if (estado.bicicleta !== b) return;
      estado.bicicleta = null;
      atualizarEstado('desligada', 'Bicicleta desligada');
      mensagem(msg || 'A bicicleta desligou-se.');
      if (estado.volta && !estado.volta.terminada) { estado.volta.pausada = true; atualizarPausa(); }
    };
    b.aoMudarModo = function () { if (estado.bicicleta === b) atualizarEstado('ligada', b.nome || 'Bicicleta ligada'); };
    atualizarEstado('a-ligar', 'A preparar…');
    return b.preparar(info).then(function (modo) {
      atualizarEstado('ligada', b.nome || 'Bicicleta ligada');
      if (!info.ftms) {
        mensagem(b.passadeira ? 'Ligou, mas esta passadeira não usa o protocolo das apps de treino (FTMS). Podes correr na mesma: escolhe a velocidade no ecrã com os botões + e −.'
          : 'Ligou, mas esta bicicleta não usa o protocolo das apps de treino (FTMS). Serviços encontrados: ' + (info.servicos || []).join(', '), 12000);
      } else {
        mensagem(transporte.tipo === 'simulado' ? 'Bicicleta de demonstração ligada.' : 'Bicicleta ligada! ' + textoModo(b), 6000);
      }
    });
  }

  function falhaLigar(e) {
    estado.bicicleta = null;
    atualizarEstado('desligada', 'Bicicleta desligada');
    var nome = e && e.name;
    if (nome === 'NotFoundError') mensagem('Nenhuma bicicleta escolhida. Se não apareceu na lista, carrega outra vez em «Ligar bicicleta» para ver todos os aparelhos.', 7000);
    else mensagem('Não foi possível ligar: ' + ((e && e.message) || e), 7000);
  }

  // ---------- ligar: app Android ----------
  var procuraTodos = false, encontrados = {};
  function abrirProcura() {
    var t = estado.transporteNativo || (estado.transporteNativo = new L.TransporteNativo());
    encontrados = {};
    procuraTodos = false;
    $('lista-dispositivos').innerHTML = '';
    $('bt-procura-todos').textContent = 'Não aparece? Mostrar tudo';
    $('lista-dispositivos').innerHTML = '<li class="ajuda">À procura…</li>';
    document.querySelector('#janela-procura h3').textContent = tx('À procura de bicicletas…');
    document.querySelector('#janela-procura p.ajuda').textContent = T('Pedala um pouco para a bicicleta acordar. Só aparecem bicicletas e rolos de treino.', 'Liga a passadeira. Só aparecem passadeiras.');
    $('janela-procura').classList.remove('oculto');
    t.aoEncontrar = function (d) {
      encontrados[d.endereco] = Object.assign(encontrados[d.endereco] || {}, d);
      desenharDispositivos();
    };
    t.aoEstado = function (ev) {
      if (ev.s === 'erro') { mensagem(ev.msg, 7000); }
      else if (ev.s === 'a-ligar') atualizarEstado('a-ligar', 'A ligar…');
    };
    t.procurar();
  }
  function desenharDispositivos() {
    var ul = $('lista-dispositivos');
    ul.innerHTML = '';
    var lista = Object.keys(encontrados).map(function (k) { return encontrados[k]; })
      .filter(function (d) { return procuraTodos || d.ftms || (corrida() ? /tread|run|walk|passad|esteira|fitshow|^fs-|kingsmith|pad|domyos|xterra|horizon|sole|reebok|sportstech/i : /bike|bici|fila|cycl|spin|trainer|kickr|tacx|zwift/i).test(d.nome || ''); }) // só bicicletas; os outros aparelhos só com «Mostrar todos»
      .sort(function (a, b) { return (b.ftms - a.ftms) || (b.rssi - a.rssi); });
    if (!lista.length) ul.innerHTML = '<li class="ajuda">' + T('Ainda não encontrei nenhuma bicicleta. Pedala um pouco para ela acordar.', 'Ainda não encontrei nenhuma passadeira. Confirma que está ligada.') + '</li>';
    lista.forEach(function (d) {
      var li = document.createElement('li');
      var bt = document.createElement('button');
      bt.innerHTML = '<span><b></b><small></small></span>' + (d.ftms ? '<span class="etiqueta">' + T('BICICLETA', 'PASSADEIRA') + '</span>' : '');
      bt.querySelector('b').textContent = d.nome || 'Sem nome';
      bt.querySelector('small').textContent = d.endereco + ' · sinal ' + d.rssi + ' dBm';
      bt.onclick = function () { escolherDispositivo(d); };
      li.appendChild(bt);
      ul.appendChild(li);
    });
  }
  function fecharProcura() {
    $('janela-procura').classList.add('oculto');
    if (estado.transporteNativo) estado.transporteNativo.pararProcura();
  }
  function escolherDispositivo(d) {
    fecharProcura();
    var t = estado.transporteNativo;
    atualizarEstado('a-ligar', 'A ligar a ' + (d.nome || 'bicicleta') + '…');
    t.ligar(d.endereco).then(function (info) { return aposLigar(t, info); }).catch(falhaLigar);
  }

  // ---------- ligar: botões ----------
  var webFalhou = false;
  function ligar() {
    if (L.TransporteNativo.disponivel()) return abrirProcura();
    if (L.TransporteWeb.disponivel()) {
      var t = new L.TransporteWeb();
      atualizarEstado('a-ligar', 'A ligar…');
      var todos = webFalhou;
      t.ligar(todos).then(function (info) { webFalhou = false; return aposLigar(t, info); }).catch(function (e) {
        if (e && e.name === 'NotFoundError') webFalhou = !todos;
        falhaLigar(e);
      });
      return;
    }
    mensagem('Este navegador não tem Bluetooth. Usa a app Android Pedalada ou o Chrome.', 7000);
  }
  function ligarDemo(opcoes) {
    var t = new L.TransporteSimulado(opcoes || (corrida() ? { passadeira: true, velocidade: Number(params.get('vel')) || (caminhada() ? 5 : 9), semInclinacao: params.get('demo') === 'nivel' } : { semSimulacao: params.get('demo') === 'nivel' }));
    estado.demo = t;
    return t.ligar().then(function (info) { return aposLigar(t, info); });
  }
  function desligar() {
    var b = estado.bicicleta;
    estado.bicicleta = null;
    if (b) b.desligar();
    atualizarEstado('desligada', 'Bicicleta desligada');
  }

  // ---------- lista de circuitos ----------
  function hojeSemente() { var d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function todosCircuitos() { return C.lista.concat([C.aleatorio(hojeSemente()), C.livre]); }
  // cores do céu de cada cenário (as mesmas do mundo 3D), para o postal de cada circuito
  var CEUS = {
    alentejo: ['#2f6fd8', '#ffb469', '#ffe0a0'], marginal: ['#3a4fc8', '#ff8a6a', '#ffd08a'], vicentina: ['#1f63d6', '#7fc4ff', '#ffe6b0'],
    setecidades: ['#1c6fe0', '#6ec0ff', '#d9f4ff'], faial: ['#1257cf', '#58b4ff', '#fff0c2'], campo: ['#1e73e6', '#74c6ff', '#e8f7c8'],
    douro: ['#2a66cc', '#ffb070', '#ffe2b0'], sintra: ['#2a7fc8', '#9fe0d8', '#fff2c0'], monsanto: ['#2a7fc8', '#9fd8e8', '#fff2c8'], estrela: ['#1450c8', '#6aa8ff', '#ffd8b0'], madeira: ['#2a3fb8', '#ff7a8a', '#ffc070'],
    porto: ['#2a66cc', '#8fc4f0', '#ffe9c0'], viana: ['#2a66cc', '#8fc4f0', '#ffe2b0'], fragoso: ['#2a66cc', '#8fc4f0', '#ffe2b0'], lisboa: ['#2f78d8', '#9fd0ff', '#fff0c8'],
    geres: ['#2a72c8', '#9fd0e8', '#fff0c8'], arrabida: ['#1f6ad8', '#8fd0ff', '#fff4d8'], montado: ['#2f6fd8', '#ffc489', '#ffe8b0'], levadas: ['#5a7a98', '#b8c8d0', '#e8ece8'],
  };
  // separadores por cima dos circuitos: estrada (com a surpresa do dia e o treino livre) ou BTT; lembra-se do último
  var tipoCircuitos = lerGuardado('tipoCircuitos', 'estrada');
  function desenharTipos() {
    var cx = $('tipo-circuitos');
    cx.innerHTML = '';
    [['estrada', '🛣️ Estrada'], ['btt', '⛰️ BTT']].forEach(function (t) {
      var bt = document.createElement('button');
      bt.className = 'segmento' + (tipoCircuitos === t[0] ? ' ativo' : '');
      bt.textContent = t[1];
      bt.dataset.tipo = t[0];
      bt.onclick = function () { if (tipoCircuitos === t[0]) return; tipoCircuitos = t[0]; guardar('tipoCircuitos', tipoCircuitos); desenharLista(); };
      cx.appendChild(bt);
    });
  }
  function desenharLista() {
    desenharTipos();
    var grelha = $('lista-circuitos');
    grelha.innerHTML = '';
    todosCircuitos().filter(function (c) { return !!c.btt === (tipoCircuitos === 'btt'); }).forEach(function (c) {
      var p = C.construir(c);
      var bt = document.createElement('button');
      bt.className = 'circuito';
      bt.dataset.id = c.id;
      var ce = CEUS[c.cenario] || CEUS.campo;
      bt.innerHTML = '<div class="postal">' + (P.Postais ? P.Postais.svg(c.cenario) : '<i class="sol"></i>') + '<img class="foto" alt="" loading="lazy" decoding="async"><canvas></canvas></div><div class="corpo"><h4></h4><div class="local"></div><p></p><div class="numeros"></div></div>';
      bt.querySelector('.postal').style.background = 'linear-gradient(180deg,' + ce[0] + ' 0%,' + ce[1] + ' 62%,' + ce[2] + ' 100%)';
      // o cartão mostra o percurso como ele é no 3D (imagem tirada do próprio mundo, sem ciclista); se faltar, fica o postal desenhado
      var foto = bt.querySelector('.foto');
      foto.onerror = function () { foto.remove(); };
      foto.src = 'postais/' + c.id + '.webp';
      bt.querySelector('h4').textContent = c.nome;
      bt.querySelector('.local').innerHTML = '<span class="nivel n' + (c.dificuldade || 0) + '"></span> ';
      bt.querySelector('.local .nivel').textContent = C.DIFICULDADES[c.dificuldade || 0] || 'Livre';
      bt.querySelector('.local').appendChild(document.createTextNode(c.local));
      bt.querySelector('p').textContent = c.descricao;
      // circuitos feitos a partir de mapas: os créditos dos dados ficam à vista no cartão
      var Rc = C.dadosReais && C.dadosReais(c);
      if (Rc && Rc.creditos) { var cr = document.createElement('small'); cr.className = 'creditos'; cr.setAttribute('translate', 'no'); cr.textContent = Rc.creditos; bt.querySelector('p').after(cr); }
      bt.querySelector('.numeros').innerHTML = c.livre ? '<span>Distância <b>sem fim</b></span>'
        : corrida() ? '<span>' + (metaAtual() ? '<b>' + metaAtual() + '</b> km de ' + Tc('corrida', 'caminhada') : Tc('Corrida', 'Caminhada') + ' <b>sem fim</b>') + '</span><span>máx. <b>' + num(p.inclinacaoMax, 0) + '</b> %</span>'
        : metaBiciDe(p) < p.distancia ? '<span><b>' + num(metaBiciDe(p) / 1000, 0) + '</b> km de ' + num(p.distancia / 1000, 0) + '</span>' + '<span><b>' + Math.round(subidaAte(p, metaBiciDe(p))) + '</b> m a subir</span><span>máx. <b>' + num(p.inclinacaoMax, 0) + '</b> %</span>'
        : '<span><b>' + num(p.distancia / 1000, 0) + '</b> km' + (p.voltas > 1 ? ' (' + p.voltas + ' voltas)' : '') + '</span><span><b>' + Math.round(p.subida) + '</b> m a subir</span><span>máx. <b>' + num(p.inclinacaoMax, 0) + '</b> %</span>';
      bt.onclick = function () { comecar(c); };
      grelha.appendChild(bt);
      requestAnimationFrame(function () { Cena.desenharPerfil(bt.querySelector('canvas'), p, null, { margemTopo: 6, contorno: true, meta: !corrida() && !c.livre && metaBiciDe(p) < p.distancia ? metaBiciDe(p) % p.volta : null }); });
    });
  }
  function subidaAte(p, metros) {
    var s = 0, a0 = C.altitudeEm(p, 0);
    for (var m = p.passo; m <= metros; m += p.passo) { var a = C.altitudeEm(p, m); if (a > a0) s += a - a0; a0 = a; }
    return s;
  }
  function desenharHistorico() {
    var h = lerGuardado('historico', []);
    $('historico').classList.toggle('oculto', !h.length);
    $('lista-historico').innerHTML = '';
    var km = 0, kcal = 0, tempo = 0;
    h.forEach(function (v) { km += v.distancia / 1000; kcal += v.kcal || 0; tempo += v.tempo || 0; });
    var soBici = !h.some(function (v) { return v.corrida; });
    $('historico-total').textContent = h.length + (soBici ? (h.length === 1 ? ' pedalada' : ' pedaladas') : (h.length === 1 ? ' treino' : ' treinos')) + ' · ' + num(km, 1) + ' km · ' + tempoTxt(tempo) + ' · ' + Math.round(kcal) + ' kcal. Toca numa para ver as voltas.';
    h.slice(0, 12).forEach(function (v) {
      var li = document.createElement('li');
      li.innerHTML = '<button><span><b></b> · <span class="d"></span></span><span class="n"></span></button>';
      li.querySelector('b').textContent = (v.caminhada ? '🚶 ' : v.corrida ? '🏃 ' : '') + v.nome;
      li.querySelector('.d').textContent = new Date(v.data).toLocaleDateString(P.I18n.locale(), { day: 'numeric', month: 'short' });
      li.querySelector('.n').innerHTML = num(v.distancia / 1000, 1) + ' km · ' + tempoTxt(v.tempo) + (v.kcal != null ? ' · <i>' + Math.round(v.kcal) + ' kcal</i>' : '') + (v.fc ? ' · ' + Math.round(v.fc) + ' bpm' : '') + (v.terminado ? ' 🏁' : '');
      li.querySelector('button').onclick = function () { abrirVoltas(v); };
      $('lista-historico').appendChild(li);
    });
    desenharPerfilPotencia(h);
  }
  // apagar uma pedalada (ou todas): pede sempre um segundo toque para confirmar
  var antigaAberta = null;
  function confirmarDuasVezes(bt, texto, fazer) {
    if (bt.dataset.confirmar) { delete bt.dataset.confirmar; bt.textContent = texto; fazer(); return; }
    bt.dataset.confirmar = '1';
    bt.textContent = 'Toca outra vez para apagar';
    setTimeout(function () { if (bt.dataset.confirmar) { delete bt.dataset.confirmar; bt.textContent = texto; } }, 4000);
  }
  function apagarPedalada(data) {
    guardar('historico', lerGuardado('historico', []).filter(function (x) { return x.data !== data; }));
    desenharHistorico();
  }

  // ---------- perfil de potência: os melhores watts que já aguentaste em cada duração ----------
  var DURACOES = [[5, '5 s'], [30, '30 s'], [60, '1 min'], [300, '5 min'], [600, '10 min'], [1200, '20 min'], [3600, '1 h']];
  var ZONAS = [['Z1', 'Recuperação', 0, 0.55, '#8fa3b8'], ['Z2', 'Endurance', 0.55, 0.75, '#4fc3f7'], ['Z3', 'Ritmo', 0.75, 0.9, '#66bb6a'], ['Z4', 'Limiar', 0.9, 1.05, '#d4e157'], ['Z5', 'VO2 máx', 1.05, 1.2, '#ffa726'], ['Z6', 'Anaeróbico', 1.2, 1.5, '#ef5350']];
  // melhor média de potência em cada duração, a partir das amostras de 1 em 1 segundo
  function melhoresDe(amostras) {
    var n = amostras.length, soma = new Float64Array(n + 1), r = {};
    for (var i = 0; i < n; i++) soma[i + 1] = soma[i] + amostras[i];
    DURACOES.forEach(function (d) {
      var w = d[0];
      if (n < w) return;
      var m = 0;
      for (var k = w; k <= n; k++) { var x = (soma[k] - soma[k - w]) / w; if (x > m) m = x; }
      r[w] = Math.round(m);
    });
    return r;
  }
  function perfilPotencia(h) {
    var melhor = {}, quando = {}, comDados = 0;
    h.forEach(function (v) {
      var m = v.melhores;
      // pedaladas antigas (sem curva): a média vale para todas as durações até ao tempo total
      if (!m && v.pot > 0) { m = {}; DURACOES.forEach(function (d) { if (v.tempo >= d[0] && d[0] >= 300) m[d[0]] = v.pot; }); }
      if (!m) return;
      var teve = false;
      DURACOES.forEach(function (d) { var x = m[d[0]]; if (x > 0) { teve = true; if (!(melhor[d[0]] >= x)) { melhor[d[0]] = x; quando[d[0]] = v.data; } } });
      if (teve) comDados++;
    });
    var h1 = melhor[3600] || 0, m20 = (melhor[1200] || 0) * 0.95;
    var ftp = h1 || m20 ? Math.max(h1, m20) : melhor[600] ? melhor[600] * 0.9 : melhor[300] ? melhor[300] * 0.82 : 0;
    var base = h1 || m20 ? (h1 >= m20 ? '1 hora' : '20 minutos') : melhor[600] ? '10 minutos' : '5 minutos';
    return { melhor: melhor, quando: quando, ftp: Math.round(ftp), base: base, pedaladas: comDados };
  }
  function desenharPerfilPotencia(h) {
    var cx = $('perfil-potencia');
    if (!cx) return;
    var pp = perfilPotencia(h);
    cx.classList.toggle('oculto', !pp.pedaladas);
    if (!pp.pedaladas) return;
    $('pp-ftp').textContent = pp.ftp || '–';
    $('pp-wkg').textContent = pp.ftp ? num(pp.ftp / cfg.peso, 1) : '–';
    var estimada = h.some(function (v) { return v.potEstimada; });
    $('pp-nota').textContent = (pp.ftp ? 'O limiar (FTP) é a potência que aguentas cerca de uma hora. Está calculado a partir do teu melhor esforço de ' + pp.base + ', em ' + pp.pedaladas + (pp.pedaladas === 1 ? ' pedalada.' : ' pedaladas.')
      : 'Pedala pelo menos 5 minutos seguidos para a app calcular o teu limiar (FTP).') + (estimada ? ' A tua bicicleta não envia watts, por isso são estimados pela cadência e pela resistência.' : '');
    var max = 1;
    DURACOES.forEach(function (d) { if (pp.melhor[d[0]] > max) max = pp.melhor[d[0]]; });
    $('pp-melhores').innerHTML = DURACOES.map(function (d) {
      var x = pp.melhor[d[0]];
      return '<div class="pp-barra' + (x ? '' : ' vazia') + '"><i style="height:' + (x ? Math.max(8, Math.round((x / max) * 100)) : 4) + '%"></i><b>' + (x ? Math.round(x) : '–') + '</b><span>' + d[1] + '</span></div>';
    }).join('');
    $('pp-zonas').innerHTML = pp.ftp ? ZONAS.map(function (z) {
      return '<div class="pp-zona"><i style="background:' + z[4] + '"></i><b>' + z[0] + '</b><span>' + z[1] + '</span><em>' + (z[2] ? Math.round(pp.ftp * z[2]) : 0) + '–' + Math.round(pp.ftp * z[3]) + ' W</em></div>';
    }).join('') : '';
  }

  // ---------- voltas: tempos, calorias, pulsação… de cada volta ----------
  var KCAL_POR_JOULE = 1 / 4184 / 0.24; // o corpo gasta ~4 vezes a energia que chega aos pedais (rendimento de 24 %)
  function novoAcumulador(dist) { return { tempo: 0, energia: 0, cadSoma: 0, cadT: 0, fcSoma: 0, fcT: 0, fcMax: 0, subida: 0, dist0: dist || 0 }; }
  function acumular(a, dt, pot, cad, fc, subiu) {
    a.tempo += dt; a.energia += pot * dt; a.subida += subiu;
    if (cad > 0) { a.cadSoma += cad * dt; a.cadT += dt; }
    if (fc > 0) { a.fcSoma += fc * dt; a.fcT += dt; if (fc > a.fcMax) a.fcMax = fc; }
  }
  function resumoDe(a, distancia, n, parcial) {
    return {
      n: n, parcial: !!parcial, distancia: Math.round(distancia), tempo: Math.round(a.tempo), subida: Math.round(a.subida),
      vel: a.tempo > 0 ? (distancia / a.tempo) * 3.6 : 0, pot: a.tempo > 0 ? a.energia / a.tempo : 0,
      cad: a.cadT > 0 ? a.cadSoma / a.cadT : 0, fc: a.fcT > 0 ? a.fcSoma / a.fcT : 0, fcMax: a.fcMax, kcal: a.energia * KCAL_POR_JOULE,
    };
  }
  function tamanhoVolta(p) { return p.circular && !p.info.livre ? p.volta : 5000; }
  function fecharVolta(v, p) {
    var r = resumoDe(v.acVolta, v.distancia - v.acVolta.dist0, v.voltas.length + 1);
    v.voltas.push(r);
    v.acVolta = novoAcumulador(v.distancia);
    var el = $('aviso-volta');
    el.innerHTML = '<b></b><span></span>';
    el.querySelector('b').textContent = v.corrida ? 'Km ' + r.n + ' feito · ' + tempoTxt(r.tempo) : (p.info.livre ? 'Parcial ' : 'Volta ') + r.n + ' feita · ' + tempoTxt(r.tempo);
    el.querySelector('span').textContent = (v.corrida ? ritmoTxt(r.vel / 3.6) + ' min/km · ' + num(r.vel, 1) + ' km/h' : num(r.vel, 1) + ' km/h · ' + Math.round(r.pot) + ' W') + ' · ' + Math.round(r.kcal) + ' kcal' + (r.fc ? ' · ' + Math.round(r.fc) + ' bpm' : '');
    el.classList.remove('oculto');
    clearTimeout(fecharVolta.t);
    fecharVolta.t = setTimeout(function () { el.classList.add('oculto'); }, 7000);
    enviarTv({ t: 'volta', titulo: el.querySelector('b').textContent, texto: el.querySelector('span').textContent });
    if (P.Som) P.Som.tocar('campainha');
  }
  function voltasComAtual(v) {
    var l = v.voltas.slice();
    if (v.acVolta.tempo > 3) l.push(resumoDe(v.acVolta, v.distancia - v.acVolta.dist0, l.length + 1, true));
    return l;
  }
  function tabelaVoltas(el, voltas, total, corr) {
    if (!voltas || !voltas.length) { el.innerHTML = '<div class="vazio">Ainda não há voltas registadas.</div>'; return; }
    var temFc = voltas.some(function (r) { return r.fc > 0; });
    var h = '<table><tr><th>' + (corr ? 'Km' : 'Volta') + '</th><th>Tempo</th><th>km</th><th>km/h</th>' + (corr ? '<th>min/km</th>' : '<th>W</th><th>rpm</th>') + (temFc ? '<th>bpm</th><th>máx.</th>' : '') + '<th>kcal</th><th>subida</th></tr>';
    function linha(r, nome, cls) {
      return '<tr class="' + (cls || '') + '"><td>' + nome + '</td><td>' + tempoTxt(r.tempo) + '</td><td>' + num(r.distancia / 1000, 2) + '</td><td>' + num(r.vel, 1) + '</td>' + (corr ? '<td>' + ritmoTxt(r.vel / 3.6) + '</td>' : '<td>' + Math.round(r.pot) + '</td><td>' + Math.round(r.cad) + '</td>')
        + (temFc ? '<td>' + (r.fc ? Math.round(r.fc) : '–') + '</td><td>' + (r.fcMax ? Math.round(r.fcMax) : '–') + '</td>' : '') + '<td>' + Math.round(r.kcal) + '</td><td>' + Math.round(r.subida) + ' m</td></tr>';
    }
    voltas.forEach(function (r) { h += linha(r, r.n + (r.parcial ? ' (a meio)' : ''), r.parcial ? 'atual' : ''); });
    if (total && voltas.length > 1) h += linha(total, 'Total', 'atual');
    el.innerHTML = h + '</table>';
  }
  function abrirVoltas(antiga) {
    var v = estado.volta;
    antigaAberta = antiga || null;
    $('bt-voltas-apagar').classList.toggle('oculto', !antiga);
    if (antiga) {
      $('voltas-titulo').textContent = antiga.nome;
      $('voltas-resumo').textContent = new Date(antiga.data).toLocaleString(P.I18n.locale(), { dateStyle: 'long', timeStyle: 'short' }) + ' · ' + num(antiga.distancia / 1000, 2) + ' km em ' + tempoTxt(antiga.tempo)
        + (antiga.kcal != null ? ' · ' + Math.round(antiga.kcal) + ' kcal' : '') + (antiga.pot ? ' · ' + Math.round(antiga.pot) + ' W' : '') + (antiga.fc ? ' · ' + Math.round(antiga.fc) + ' bpm de média' : '');
      tabelaVoltas($('voltas-lista'), antiga.voltas || [], antiga, antiga.corrida);
    } else if (v) {
      $('voltas-titulo').textContent = v.caminhada ? 'Quilómetros desta caminhada' : v.corrida ? 'Quilómetros desta corrida' : 'Voltas desta pedalada';
      var t = resumoDe(v.acTotal, v.distancia, 0);
      $('voltas-resumo').textContent = num(v.distancia / 1000, 2) + ' km · ' + tempoTxt(v.tempo) + ' · ' + Math.round(t.kcal) + ' kcal' + (t.fc ? ' · ' + Math.round(t.fc) + ' bpm de média' : tx(' · sem pulsação (a bicicleta não a está a enviar)'));
      tabelaVoltas($('voltas-lista'), voltasComAtual(v), t, v.corrida);
    }
    $('janela-voltas').classList.remove('oculto');
  }

  // ---------- versão completa (só na app Android, onde existe window.LojaNative) ----------
  // Os primeiros treinos são grátis; depois é pedida a compra única pela Google Play.
  // A conta dos treinos é do telemóvel (todos os perfis juntos); a compra fica na conta Google.
  var GRATIS = (P.config && P.config.TREINOS_GRATIS) || 3;
  var loja = { existe: !!window.LojaNative, completa: !!lerGuardado('completa', false), preco: '', aComprar: false, aRepor: false };
  function gratisRestantes() { return Math.max(0, GRATIS - lerGuardado('treinos', 0)); }
  function bloqueada() { return loja.existe && !loja.completa && gratisRestantes() <= 0; }
  function desenharLoja() {
    var av = $('aviso-gratis'), n = gratisRestantes();
    av.classList.toggle('oculto', !loja.existe || loja.completa);
    av.textContent = n > 0 ? 'Treinos grátis por usar: ' + n + '. Ver a Pedalada completa' : 'Os treinos grátis acabaram. Desbloquear a Pedalada completa';
    $('loja-texto').textContent = n > 0 ? 'Ainda tens treinos grátis: ' + n + '. Depois disso, a Pedalada completa deixa-te continuar a treinar sem limites.'
      : 'Já fizeste os ' + GRATIS + ' treinos grátis. Desbloqueia a Pedalada completa para continuares a treinar sem limites.';
    $('bt-loja-comprar').textContent = loja.preco ? 'Desbloquear · ' + loja.preco : 'Desbloquear';
  }
  function abrirLoja() {
    desenharLoja();
    $('janela-loja').classList.remove('oculto');
    if (!loja.preco) { try { window.LojaNative.estado(); } catch (e) { /* sem loja */ } }
  }
  P.aoLoja = function (ev) {
    if (ev.ok === false) {
      var eraRepor = loja.aRepor;
      loja.aComprar = loja.aRepor = false;
      if (ev.msg === 'loja-indisponivel') { if (eraRepor || !$('janela-loja').classList.contains('oculto')) mensagem('Não foi possível falar com a Google Play. Confirma a ligação à internet.', 6000); }
      else if (ev.msg === 'produto-indisponivel') mensagem('A compra ainda não está disponível. Tenta mais tarde.', 6000);
      else if (ev.msg === 'compra-falhou') mensagem('A compra não foi concluída.', 6000);
      return;
    }
    if (ev.preco) loja.preco = ev.preco;
    if ('completa' in ev) {
      var antes = loja.completa;
      loja.completa = !!ev.completa;
      guardar('completa', loja.completa);
      if (loja.completa && (!antes || loja.aRepor)) {
        $('janela-loja').classList.add('oculto');
        mensagem('Obrigado! A Pedalada completa está desbloqueada.', 6000);
      } else if (ev.pendente) mensagem('O pagamento está pendente. A Pedalada completa desbloqueia assim que for aprovado.', 7000);
      else if (loja.aRepor) mensagem('Não encontrei nenhuma compra nesta conta Google.', 6000);
      loja.aComprar = loja.aRepor = false;
    }
    desenharLoja();
  };

  // ---------- pedalar ----------
  var wakeLock = null;
  function comecar(c) {
    if (bloqueada()) { abrirLoja(); return; }
    var inicio = estado.bicicleta ? Promise.resolve() : (mensagem('Sem bicicleta ligada: a usar a bicicleta de demonstração.'), ligarDemo());
    inicio.then(function () {
      var p = C.construir(c);
      C.trajeto(p);
      estado.perfil = p;
      estado.equipa = null; if ($('bt-equipa')) mostrarEquipa();
      estado.volta = { distancia: 0, tempo: 0, subida: 0, energia: 0, velocidade: 0, angPedal: 0, pausada: false, terminada: false, inclinLivre: 0, relogio: 0, potencia: 0, fisica: new C.Fisica({ massa: cfg.peso, crr: c.btt ? 0.012 : 0 }), voltas: [], acVolta: novoAcumulador(0), acTotal: novoAcumulador(0), amostras: [], amT: 0, amE: 0,
        corrida: corrida(), caminhada: caminhada(), meta: c.livre ? Infinity : corrida() ? (metaAtual() ? metaAtual() * 1000 : Infinity) : metaBiciDe(p), velManual: lerGuardado(caminhada() ? 'velManualCam' : 'velManual', caminhada() ? 5 : 8) };
      rotulosPainel(estado.volta);
      $('aviso-volta').classList.add('oculto');
      p.meta = isFinite(estado.volta.meta) ? estado.volta.meta : 0;
      if (P.Som) P.Som.iniciar(c.cenario);
      enviarTv({ t: 'circuito', info: c, ciclista: cfg.ciclista, corrida: corrida(), caminhada: caminhada(), meta: isFinite(estado.volta.meta) ? estado.volta.meta : 0 });
      $('p-nome').textContent = c.nome;
      $('p-local').textContent = c.local; ruaAtual = null;
      $('controlo-livre').classList.toggle('oculto', !c.livre || !!p.rede);
      $('m-dist-total').textContent = isFinite(estado.volta.meta) ? 'de ' + num(estado.volta.meta / 1000, 1) + ' km' : 'km';
      atualizarPausa();
      mostrarEcra('pedalar');
      if (p.rede) mensagem('Dois toques no ecrã mostram os botões.', 6000);
      if (estado.bicicleta) estado.bicicleta.ultimaInclinacao = null;
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wakeLock = w; }, function () {}); } catch (e) { /* sem wake lock */ }
      ultimo = performance.now();
      treinoNativo(true);
      requestAnimationFrame(ciclo);
    });
  }

  // treino livre: a inclinação escolhida aplica-se à estrada daqui para a frente
  function mudarInclinacaoLivre(delta) {
    var v = estado.volta;
    v.inclinLivre = Math.max(-8, Math.min(15, v.inclinLivre + delta));
    C.aplicarInclinacaoLivre(estado.perfil, v.distancia, v.inclinLivre);
    enviarTv({ t: 'livre', distancia: v.distancia, alvo: v.inclinLivre });
    mensagem('Inclinação da estrada: ' + (v.inclinLivre > 0 ? '+' : '') + v.inclinLivre + ' %', 1500);
  }

  // rótulos do painel: na corrida, o ritmo ocupa o lugar da potência e da cadência
  function rotulo(id, txt) { $(id).parentNode.querySelector('span').textContent = txt; }
  function rotulosPainel(v) {
    rotulo('m-pot', v.corrida ? 'Ritmo' : 'Potência');
    rotulo('m-cad', v.corrida ? 'Ritmo médio' : 'Cadência');
    $('m-cad').nextElementSibling.textContent = v.corrida ? 'min/km' : 'rpm';
    rotulo('m-res', v.corrida ? 'Passadeira' : 'Resistência');
    $('aviso-manual').firstChild.textContent = v.corrida ? 'Põe a passadeira a ' : 'Põe a bicicleta no nível ';
    rotulo('f-pot', v.corrida ? 'Ritmo médio' : 'Potência média');
    $('f-cad').parentNode.classList.toggle('oculto', !!v.corrida);
    $('bt-voltas').lastElementChild.textContent = v.corrida ? 'Km' : 'Voltas';
    $('controlo-vel').classList.add('oculto');
  }
  function mudarVelManual(delta) {
    var v = estado.volta;
    if (!v) return;
    v.velManual = Math.max(1, Math.min(20, Math.round((v.velManual + delta) * 2) / 2));
    guardar(v.caminhada ? 'velManualCam' : 'velManual', v.velManual);
    $('vel-manual').textContent = num(v.velManual, 1);
  }

  // corrida na passadeira: a velocidade é a do tapete (ou a escolhida no ecrã); a estrada só dita a inclinação
  function passoCorrida(v, p, b, d, fresco, inclin, dt) {
    var alvoInc = Math.max(0, inclin * (cfg.dificuldade / 100));
    v.inclinAlvo = b && b.passadeira ? b.inclinacaoPassadeira(alvoInc) : Math.round(alvoInc * 2) / 2;
    if (b && !v.pausada) b.definirInclinacao(alvoInc, 0);
    var temVel = !!(fresco && d.passadeira && d.velocidade != null);
    // só passa para a velocidade escolhida no ecrã se a passadeira não a enviar (ou deixar de a enviar há mais de 6 s)
    v.semVel = temVel ? 0 : (v.semVel || 0) + dt;
    v.manualVel = !!b && !temVel && (!(b.info && b.info.ftms) || v.semVel > 6);
    v.potencia = 0; v.cadencia = 0;
    if (v.pausada) { v.velocidade = 0; return; }
    var alvoV = temVel ? d.velocidade / 3.6 : v.manualVel ? v.velManual / 3.6 : 0;
    v.velocidade += (alvoV - v.velocidade) * Math.min(1, dt * 2.5);
    if (v.velocidade < 0.05) v.velocidade = 0;
    // gasto de energia pelas fórmulas do ACSM para andar e correr (ml de O2 por kg e por minuto)
    var incMaq = fresco && d.inclinacaoMaquina != null ? d.inclinacaoMaquina : b && b.modo === 'inclinacao' && b.valorEnviado != null ? b.valorEnviado : 0;
    v.inclinMaquina = fresco && d.inclinacaoMaquina != null ? d.inclinacaoMaquina : null;
    var mmin = v.velocidade * 60, g = Math.max(0, incMaq) / 100;
    var vo2 = v.velocidade < 0.2 ? 0 : (v.velocidade < 2.1 ? 0.1 * mmin + 1.8 * mmin * g : 0.2 * mmin + 0.9 * mmin * g) + 3.5;
    var potEq = (vo2 * cfg.peso / 200 / 60) / KCAL_POR_JOULE; // kcal por segundo, na unidade dos acumuladores
    var antes = C.altitudeEm(p, v.distancia);
    v.distancia += v.velocidade * dt;
    var depois = C.altitudeEm(p, v.distancia);
    var subiu = depois > antes ? depois - antes : 0;
    v.subida += subiu;
    if (v.velocidade > 0.3) {
      v.tempo += dt;
      var fc = fresco ? d.pulsacao || 0 : 0;
      acumular(v.acVolta, dt, potEq, 0, fc, subiu);
      acumular(v.acTotal, dt, potEq, 0, fc, subiu);
      v.energia += potEq * dt;
    }
    v.kcal = v.energia * KCAL_POR_JOULE;
    if (v.distancia - v.acVolta.dist0 >= 1000) fecharVolta(v, p);
    if (!v.completo && v.distancia >= v.meta) {
      v.completo = true;
      mensagem('Meta! 🏁 Podes continuar a ' + (v.caminhada ? 'caminhar' : 'correr') + ' ou carregar em Terminar.', 7000);
    }
  }

  // os botões do lado escondem-se ao fim de 5 s e voltam ao tocar no ecrã (em pausa ficam sempre à vista)
  var tempoBotoes, tempoChegar, toqueEm = 0, toqueX = 0, toqueY = 0;
  function mostrarBotoes(ev) {
    var barra = document.querySelector('#ecra-pedalar .barra-acoes');
    var alvo = ev && ev.target && ev.target.closest ? ev.target : null;
    // tocar no + e − (velocidade ou resistência) não chama os botões do lado
    if (alvo && alvo.closest('#controlo-vel, #controlo-livre') && barra.classList.contains('escondida')) return;
    // mapa livre: tocar nas setas de direção não chama os botões, e no resto do ecrã são precisos dois toques seguidos
    if (alvo && estado.perfil && estado.perfil.rede && barra.classList.contains('escondida')) {
      if (alvo.closest('#escolha-rumo, #mini-mapa')) return;
      var agora = Date.now(), dx = ev.clientX - toqueX, dy = ev.clientY - toqueY, segundo = agora - toqueEm < 450 && dx * dx + dy * dy < 80 * 80;
      toqueEm = segundo ? 0 : agora; toqueX = ev.clientX; toqueY = ev.clientY;
      if (!segundo) return;
    }
    if (barra.classList.contains('escondida')) {
      // o toque que os faz voltar nunca carrega neles: só respondem depois de chegarem
      barra.classList.add('a-chegar');
      clearTimeout(tempoChegar);
      tempoChegar = setTimeout(function () { barra.classList.remove('a-chegar'); }, 600);
    }
    barra.classList.remove('escondida');
    clearTimeout(tempoBotoes);
    if (RAPIDO > 1 && !params.get('esconder')) return; // nos testes acelerados os botões ficam à vista
    tempoBotoes = setTimeout(function () {
      if (estado.ecra === 'pedalar' && estado.volta && !estado.volta.pausada && $('janela-voltas').classList.contains('oculto')) barra.classList.add('escondida');
    }, 5000);
  }
  $('ecra-pedalar').addEventListener('pointerdown', mostrarBotoes, true);
  function atualizarPausa() {
    var v = estado.volta;
    mostrarBotoes();
    $('bt-pausa').textContent = v && v.pausada ? 'Continuar' : 'Pausa';
  }

  // na app Android, um serviço mantém o treino vivo com o ecrã bloqueado ou com a app em segundo plano
  function treinoNativo(ativo) { try { if (window.BikeNative && window.BikeNative.treino) window.BikeNative.treino(!!ativo); } catch (e) { /* app antiga */ } }
  var ultimo = 0;
  // com a app escondida (ecrã bloqueado ou outra app à frente) o navegador deixa de chamar o ciclo de desenho:
  // este relógio continua a fazer as contas e a enviar os dados para a TV, sem desenhar
  setInterval(function () {
    var agora = performance.now();
    if (estado.ecra !== 'pedalar' || !estado.volta || agora - ultimo < 600) return;
    var total = Math.min(5, (agora - ultimo) / 1000) * RAPIDO;
    ultimo = agora;
    while (total > 1e-6) { var dt = Math.min(0.1, total); passo(dt); total -= dt; }
    enviarTvPeriodico();
  }, 250);
  function ciclo(agora) {
    if (estado.ecra !== 'pedalar') return;
    var real = Math.min(0.25, (agora - ultimo) / 1000);
    ultimo = agora;
    // no modo de teste (?rapido=N) dá vários passos pequenos por imagem
    var total = real * RAPIDO;
    while (total > 1e-6) { var dt = Math.min(0.1, total); passo(dt); total -= dt; }
    desenhar(real);
    enviarTvPeriodico();
    requestAnimationFrame(ciclo);
  }

  function passo(dt) { passoJogador(dt); passoEquipa(dt); }
  // mapa livre: escolher a direção antes de cada cruzamento (toque nas setas ou teclas ← →)
  var rumo = P.Rumo.criar($('escolha-rumo'), function (k, i) {
    var p = estado.perfil, v = estado.volta;
    if (!p || !v || !C.escolherRede(p, v.distancia, k, i)) return;
    if (P.Som && P.Som.tocar) P.Som.tocar('mudanca');
    enviarTv({ t: 'rumo', esc: C.escolhasRede(p) });
  });
  var ruaAtual = null;
  var miniMapa = P.Rumo.mapa($('mini-mapa'));
  function atualizarRumo() {
    var p = estado.perfil, v = estado.volta;
    rumo.atualizar(p, v.distancia);
    miniMapa.atualizar(p, v.distancia);
    if (!p.rede) return;
    var o = C.ondeRede(p, v.distancia), nome = o ? o.nome : '';
    if (nome !== ruaAtual) { ruaAtual = nome; $('p-local').textContent = nome || p.info.local; if (nome) $('p-local').setAttribute('translate', 'no'); else $('p-local').removeAttribute('translate'); }
  }
  document.addEventListener('keydown', function (e) { if (estado.ecra === 'pedalar' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) rumo.mover(e.key === 'ArrowLeft' ? -1 : 1); });

  // ---------- equipa: colegas virtuais que puxam por ti ----------
  // Partem ao teu ritmo (média dos últimos ~40 s: potência de bicicleta, velocidade a correr ou a caminhar)
  // e de 30 em 30 s ajustam-se à tua resposta: se os acompanhas, apertam um pouco; se ficas para trás,
  // abrandam e esperam; se os passas, aceleram mais. Nunca se afastam demasiado: esperam por ti ou apanham-te.
  function chamarEquipa() {
    var v = estado.volta;
    if (!v || v.terminada) return;
    var e = estado.equipa;
    // se estavam a ir embora, voltam; senão chegam de trás, a apanhar-te
    if (e && e.saida) { e.saida = false; mostrarEquipa(); return; }
    var bici = !v.corrida;
    estado.equipa = { s: v.distancia - 45, v: v.velocidade, inc: 0.03, ref: bici ? Math.max(90, v.potencia || 150) : Math.max(1, v.velocidade || 2.2), bici: bici, t: 0, somaGap: 0, n: 0, chegada: true, saida: false };
    avisoCurto('A equipa vem a caminho', 'Seguem ao teu ritmo e vão puxando conforme respondes.');
    mostrarEquipa();
  }
  // dispensada, a equipa abranda e fica para trás até desaparecer
  function dispensarEquipa() { if (estado.equipa) estado.equipa.saida = true; mostrarEquipa(); }
  function mostrarEquipa() {
    var ativa = !!(estado.equipa && !estado.equipa.saida);
    $('txt-equipa').textContent = ativa ? 'Dispensar a equipa' : 'Chamar a equipa';
    $('bt-equipa').classList.toggle('ativo', ativa);
  }
  function passoEquipa(dt) {
    var v = estado.volta, e = estado.equipa, p = estado.perfil;
    if (!v || !e || v.terminada) return;
    var vj = v.velocidade || 0, gap = e.s - v.distancia, alvo;
    if (e.bici) { if (vj > 0.5 && v.potencia > 0) e.ref += (v.potencia - e.ref) * Math.min(1, dt / 40); }
    else if (vj > 0.3) e.ref += (vj - e.ref) * Math.min(1, dt / 40);
    var ritmo = e.bici ? C.velocidadeDaPotencia(e.ref * (1 + e.inc), C.inclinacaoEm(p, e.s), 82, p.info.btt ? 0.012 : 0) : e.ref * (1 + e.inc);
    if (e.saida) {
      // a ir embora: deixam-te seguir e ficam para trás; ao longe desaparecem
      alvo = Math.max(0, Math.min(vj * 0.55, ritmo * 0.55));
      if (gap < -90 || (vj < 0.2 && gap < -40)) { estado.equipa = null; mostrarEquipa(); return; }
      e.v += (alvo - e.v) * Math.min(1, dt * 0.7); e.s += Math.max(0, e.v) * dt;
      return;
    }
    if (e.chegada) {
      // a chegar por trás: mais depressa do que tu até estarem uns metros à frente
      // (o excesso de velocidade diminui à medida que se aproximam, para não travarem de repente)
      if (gap >= 5) { e.chegada = false; e.vj = vj; }
      else { alvo = vj + Math.min(3, (8 - gap) * 0.07 + 0.4); e.v += (alvo - e.v) * Math.min(1, dt * 0.8); e.s += Math.max(0, e.v) * dt; return; }
    }
    // sem saltos: a tua velocidade entra alisada (~2 s) e a distância a ti puxa-os como uma mola suave
    // (mais de ~7 m à frente abrandam, se os passas aceleram), em vez de mudarem de ritmo aos solavancos
    e.vj = e.vj == null ? vj : e.vj + (vj - e.vj) * Math.min(1, dt / 2);
    if (v.pausada || e.vj < 0.3) alvo = gap > 3 ? 0 : Math.min(ritmo, 1) * 0.5; // paras tu, param eles um pouco à frente
    else {
      var mola = Math.max(-0.35, Math.min(0.25, -(gap - 7) * 0.025 - (e.v - e.vj) * 0.12)); // fração do ritmo a tirar ou a pôr (com amortecimento)
      alvo = Math.max(e.vj * 0.8, ritmo) * (1 + mola);
      if (gap > 14) alvo = Math.min(alvo, e.vj * (1 - Math.min(0.15, (gap - 14) * 0.01)));
    }
    e.v += (alvo - e.v) * Math.min(1, dt * 0.3);
    e.s += Math.max(0, e.v) * dt;
    if (v.pausada || vj < 0.2) return;
    e.t += dt; e.somaGap += gap * dt; e.n += dt;
    if (e.t < 30) return;
    var media = e.somaGap / e.n;
    if (media < -3) e.inc = Math.min(0.25, e.inc + 0.04);
    else if (media <= 10) e.inc = Math.min(0.25, e.inc + 0.02);
    else if (media > 18) e.inc = Math.max(-0.12, e.inc - 0.03);
    e.t = 0; e.somaGap = 0; e.n = 0;
    // o ajuste é silencioso: nota-se só no ritmo da equipa
  }
  function avisoCurto(titulo, texto) {
    var el = $('aviso-volta');
    el.innerHTML = '<b></b><span></span>';
    el.querySelector('b').textContent = titulo;
    el.querySelector('span').textContent = texto;
    el.classList.remove('oculto');
    clearTimeout(fecharVolta.t);
    fecharVolta.t = setTimeout(function () { el.classList.add('oculto'); }, 5000);
    enviarTv({ t: 'volta', titulo: titulo, texto: texto });
  }

  function passoJogador(dt) {
    var v = estado.volta, p = estado.perfil, b = estado.bicicleta;
    if (!v || v.terminada) return;
    v.relogio += dt;
    var d = (b && b.dados) || {};
    var fresco = d.recebido && Date.now() - d.recebido < 3000;
    var cad = fresco ? d.cadencia || 0 : 0;
    var inclin = C.inclinacaoEm(p, v.distancia);
    var dif = cfg.dificuldade / 100;
    var fracao = C.fracaoDaInclinacao(inclin, dif);
    v.inclinacao = inclin;
    v.fracao = fracao;
    if (v.corrida) return passoCorrida(v, p, b, d, fresco, inclin, dt);
    v.cadencia = cad;
    if (b && !v.pausada) b.definirInclinacao(C.inclinacaoParaBicicleta(inclin, dif), fracao);

    var pot = 0;
    if (fresco && d.potencia > 0) pot = d.potencia;
    else if (cad > 0) pot = C.potenciaEstimada(cad, fracao);
    v.potencia = pot;
    v.potenciaEstimada = !(fresco && d.potencia > 0) && cad > 0;
    if (v.pausada) { v.velocidade = 0; v.fisica.v = 0; return; }

    var ponto = C.pontoEm(p, v.distancia);
    v.fisica.massaCiclista = cfg.peso;
    // BTT: cada piso rola de maneira diferente (a gravilha e a pedra prendem, o estradão e as tábuas rolam bem) e pede outra velocidade máxima
    var piso = p.pisos ? C.PISOS[C.pisoEm(p, v.distancia) || 'single'] : null;
    if (piso) { v.fisica.crr = piso.crr; v.fisica.vmaxPiso = piso.vmax; }
    v.velocidade = v.fisica.passo(dt, { potencia: pot, cadencia: cad, inclinacao: inclin, altitude: ponto.y, curvatura: ponto.curvatura });
    var antes = C.altitudeEm(p, v.distancia);
    v.distancia += v.velocidade * dt;
    var depois = C.altitudeEm(p, v.distancia);
    var subiu = depois > antes ? depois - antes : 0;
    v.subida += subiu;
    if (v.velocidade > 0.3 || cad > 0) {
      v.tempo += dt;
      var fc = fresco ? d.pulsacao || 0 : 0;
      acumular(v.acVolta, dt, pot, cad, fc, subiu);
      acumular(v.acTotal, dt, pot, cad, fc, subiu);
      // uma amostra de potência por segundo, para o perfil de potência
      v.amT += dt; v.amE += pot * dt;
      if (v.amT >= 1) { if (v.amostras.length < 36000) v.amostras.push(v.amE / v.amT); v.amE = 0; v.amT = 0; }
      if (v.potenciaEstimada) v.algumaEstimada = true;
    }
    v.energia += pot * dt;
    v.kcal = v.energia * KCAL_POR_JOULE;
    if (v.distancia - v.acVolta.dist0 >= tamanhoVolta(p)) fecharVolta(v, p);
    // as pernas do ciclista rodam à cadência que a bicicleta envia; se ela só enviar a velocidade do volante, usa-se essa
    var cadPernas = cad > 0 ? cad : fresco && d.velocidade > 2 ? Math.min(110, d.velocidade * 3) : 0;
    v.cadPernas = (v.cadPernas || 0) + (cadPernas - (v.cadPernas || 0)) * Math.min(1, dt * 4);
    v.angPedal += (v.cadPernas / 60) * Math.PI * 2 * dt;
    if (!p.info.livre && !v.completo && v.distancia >= v.meta) {
      v.completo = true;
      if (v.meta < p.distancia) mensagem('Meta! 🏁 Podes continuar a pedalar ou carregar em Terminar.', 7000);
      else mensagem('Circuito completo! 🏁 Podes continuar a dar voltas ou carregar em Terminar.', 7000);
    }
  }

  // Mundo 3D quando o WebGL e o Three.js estão disponíveis; senão, a vista de lado em 2D.
  var mundo = null, mundoPerfil = null, mundoCiclista = "", esperou3d = 0;
  // parte da altura do ecrã tapada pelo painel dos números
  function fracaoPainel() {
    var c = $('cena'), pn = document.querySelector('#ecra-pedalar .painel');
    return c.clientHeight && pn && pn.offsetHeight ? (pn.offsetHeight + 12) / c.clientHeight : 0;
  }
  function desenharMundo(v, p, dt) {
    // com a TV ligada é ela que desenha o mundo: o telemóvel poupa a bateria
    $('na-tv').classList.toggle('oculto', !tv.ligada);
    if (tv.ligada) return;
    if (!mundo && P.Mundo3D && !estado.usar2d) {
      try { mundo = P.Mundo3D.criarMundo($('cena'), { leve: params.get('leve') === '1', qualidade: params.get('qualidade'), real: params.get('real') === '0' ? false : undefined }); } catch (e) { estado.usar2d = true; console.warn('Sem 3D:', e); }
    }
    if (mundo) {
      if (mundoPerfil !== p) { mundo.definirCircuito(p); mundoPerfil = p; }
      var chaveCic = JSON.stringify(cfg.ciclista);
      if (mundoCiclista !== chaveCic && mundo.definirCiclista) { mundo.definirCiclista(cfg.ciclista); mundoCiclista = chaveCic; }
      if (mundo.definirModo) mundo.definirModo(v.caminhada ? 'caminhada' : v.corrida ? 'corrida' : 'bici');
      mundo.atualizar({ distancia: v.distancia, angPedal: v.angPedal, fisica: v.fisica, camara: estado.camara || 0, painel: fracaoPainel(), equipa: estado.equipa ? { gap: estado.equipa.s - v.distancia, v: estado.equipa.v } : null }, dt || 0.016);
      P.mundo = mundo;
      return;
    }
    esperou3d += dt || 0.016;
    if (P.sem3d || estado.usar2d || esperou3d > 3) {
      estado.usar2d = true;
      Cena.desenharCena($('cena'), { perfil: p, distancia: v.distancia, angPedal: v.angPedal, tempo: v.relogio });
    }
  }

  function desenhar(dtReal) {
    var v = estado.volta, p = estado.perfil, b = estado.bicicleta;
    if (!v) return;
    desenharMundo(v, p, dtReal);
    atualizarRumo();
    // com uma meta mais curta do que a volta, o gráfico mostra só o troço até à meta
    Cena.desenharPerfil($('perfil'), p, v.distancia, { fim: !v.completo && isFinite(v.meta) && v.meta < p.volta ? v.meta : 0 });
    var g = v.inclinacao || 0;
    var el = $('p-inclinacao');
    el.textContent = (g > 0.05 ? '+' : '') + num(g, 1) + '%';
    el.style.color = C.corInclinacao(g);
    $('m-inc-u').textContent = g > 0.5 ? 'a subir' : g < -0.5 ? 'a descer' : 'plano';
    var d = (b && b.dados) || {};
    $('m-vel').textContent = num(v.velocidade * 3.6, 1);
    if (v.corrida) {
      $('m-pot').textContent = ritmoTxt(v.velocidade);
      $('m-pot-u').textContent = 'min/km';
      $('m-cad').textContent = ritmoTxt(v.tempo > 5 ? v.distancia / v.tempo : 0);
    } else {
      $('m-cad').textContent = Math.round(v.cadencia || 0);
      $('m-pot').textContent = Math.round(v.potencia || 0);
      $('m-pot-u').textContent = v.potenciaEstimada ? 'W (estimada)' : 'W';
    }
    $('m-dist').textContent = num(v.distancia / 1000, 2);
    $('m-subida').textContent = Math.round(v.subida);
    $('m-kcal').textContent = Math.round(v.kcal || 0);
    if (P.Som) P.Som.atualizar({ v: v.velocidade, cad: v.cadencia || 0, pausa: v.pausada, mudanca: v.fisica.relacao, altitude: C.altitudeEm(p, v.distancia), travar: v.fisica.travar, agua: aguaPerto(p, v.distancia), mudo: tv.ligada, corrida: v.corrida, piso: p.pisos ? C.pisoEm(p, v.distancia) : null, zona: C.zonaEm(p, v.distancia), sino: C.marcoPerto(p, v.distancia, 'basilica', 420) });
    $('m-tempo').textContent = tempoTxt(v.tempo);
    if (p.circular && !v.corrida) {
      var volta = Math.floor(v.distancia / p.volta) + 1;
      $('p-local').textContent = (volta <= p.voltas ? 'Volta ' + volta + ' de ' + p.voltas : 'Volta ' + volta + ' (extra)') + ' · ' + p.info.local;
      v.voltaAtual = volta;
    }
    if (isFinite(v.meta) && !v.completo && v.velocidade > 0.5) $('m-falta').textContent = 'faltam ' + num((v.meta - v.distancia) / 1000, 1) + ' km';
    else $('m-falta').textContent = '';
    if (d.pulsacao) { $('m-fc').textContent = d.pulsacao; $('metrica-fc').style.opacity = 1; } else { $('m-fc').textContent = '–'; $('metrica-fc').style.opacity = 0.5; }
    var rel = v.fisica.relacao;
    var modo = b ? b.modo : 'manual';
    var niveis = b && b.gama ? Math.round(b.gama.max / 10) : 16;
    if (v.corrida) {
      var im = v.inclinMaquina != null ? v.inclinMaquina : modo === 'inclinacao' && b && b.valorEnviado != null ? b.valorEnviado : null;
      $('m-res').textContent = im == null ? '–' : num(im, 1) + '%';
      $('m-res-u').textContent = im == null ? '' : 'inclinação';
    } else if (d.resistencia != null) { $('m-res').textContent = d.resistencia; $('m-res-u').textContent = 'nível'; }
    else if (modo === 'simulacao' && b && b.valorEnviado != null) { $('m-res').textContent = num(b.valorEnviado, 1); $('m-res-u').textContent = '% enviado'; }
    else if (b && !v.corrida) { // a bicicleta não diz em que nível está: mostra-se o nível que a app pediu (ou o que sugere, se for à mão)
      $('m-res').textContent = Math.max(1, Math.round(1 + v.fracao * (niveis - 1)));
      $('m-res-u').textContent = modo === 'resistencia' ? 'nível pedido' : 'nível sugerido';
    } else { $('m-res').textContent = '–'; $('m-res-u').textContent = ''; }
    var manual = !!b && modo === 'manual';
    if (v.corrida) manual = manual && v.inclinAlvo >= 0.5 && v.tempo > 0; // só sugere a inclinação quando a estrada sobe
    $('aviso-manual').classList.toggle('oculto', !manual);
    if (manual) $('nivel-recomendado').textContent = v.corrida ? num(v.inclinAlvo, 1) + ' %' : Math.max(1, Math.round(1 + v.fracao * (niveis - 1)));
    $('controlo-vel').classList.toggle('oculto', !(v.corrida && v.manualVel));
    if (v.corrida && v.manualVel) { var pnl = document.querySelector('#ecra-pedalar .painel'); $('controlo-vel').style.bottom = (pnl.offsetHeight + 26) + 'px'; }
    if (v.corrida && v.manualVel) $('vel-manual').textContent = num(v.velManual, 1);
    $('aviso-pedala').classList.toggle('oculto', !(v.tempo === 0 && !v.pausada) || !!(v.corrida && v.manualVel));
    $('aviso-pedala').textContent = b ? T('Pedala para começar!', 'Põe a passadeira a andar para começar!') : tx('Liga a bicicleta para começar');
  }

  function terminar(chegou) {
    var v = estado.volta, p = estado.perfil;
    if (!v || v.terminada) return;
    $('janela-terminar').classList.add('oculto');
    chegou = chegou || !!v.completo;
    v.terminada = true;
    if (estado.bicicleta) estado.bicicleta.definirInclinacao(0, C.fracaoDaInclinacao(0, 0), true);
    if (wakeLock) { try { wakeLock.release(); } catch (e) { /* já libertado */ } wakeLock = null; }
    treinoNativo(false);
    var h = lerGuardado('historico', []);
    if (v.distancia > 50) {
      var tt = resumoDe(v.acTotal, v.distancia, 0);
      h.unshift({ nome: p.info.nome, id: p.info.id, data: Date.now(), distancia: Math.round(v.distancia), tempo: Math.round(v.tempo), subida: Math.round(v.subida), terminado: !!chegou,
        kcal: Math.round(tt.kcal), pot: v.corrida ? 0 : Math.round(tt.pot), cad: Math.round(tt.cad), fc: Math.round(tt.fc), fcMax: tt.fcMax, vel: tt.vel, voltas: voltasComAtual(v),
        melhores: v.corrida ? undefined : melhoresDe(v.amostras), potEstimada: !!v.algumaEstimada, corrida: v.corrida || undefined, caminhada: v.caminhada || undefined });
      guardar('historico', h.slice(0, 60));
      guardar('treinos', lerGuardado('treinos', 0) + 1); // conta para os treinos grátis (ver «versão completa»)
      desenharLoja();
    }
    $('f-titulo').textContent = v.caminhada ? (chegou ? 'Caminhada terminada!' : 'Caminhada guardada') : v.corrida ? (chegou ? 'Corrida terminada!' : 'Corrida guardada') : chegou ? 'Circuito terminado!' : 'Volta guardada';
    document.querySelector('.trofeu').textContent = chegou ? '🏁' : v.caminhada ? '🚶' : v.corrida ? '🏃' : '🚲';
    $('f-nome').textContent = p.info.nome + ' · ' + p.info.local;
    $('f-dist').textContent = num(v.distancia / 1000, 2) + ' km';
    $('f-tempo').textContent = tempoTxt(v.tempo);
    $('f-vel').textContent = num(v.tempo > 0 ? (v.distancia / v.tempo) * 3.6 : 0, 1) + ' km/h';
    $('f-subida').textContent = Math.round(v.subida) + ' m';
    $('f-pot').textContent = v.corrida ? ritmoTxt(v.tempo > 0 ? v.distancia / v.tempo : 0) + ' min/km' : Math.round(v.tempo > 0 ? v.energia / v.tempo : 0) + ' W';
    var tot = resumoDe(v.acTotal, v.distancia, 0);
    $('f-kcal').textContent = Math.round(tot.kcal) + ' kcal';
    $('f-cad').textContent = tot.cad ? Math.round(tot.cad) + ' rpm' : '–';
    $('f-fc').textContent = tot.fc ? Math.round(tot.fc) + ' bpm' : '–';
    tabelaVoltas($('f-voltas'), voltasComAtual(v), tot, v.corrida);
    $('aviso-volta').classList.add('oculto');
    if (P.Som) P.Som.parar();
    mostrarEcra('fim');
    enviarTv({ t: 'fim', chegou: !!chegou, corrida: !!v.corrida, caminhada: !!v.caminhada, distancia: v.distancia, tempo: v.tempo, subida: v.subida, potencia: v.tempo > 0 ? v.energia / v.tempo : 0, kcal: tot.kcal, fc: tot.fc });
  }

  // ---------- Chromecast: a TV mostra o mundo 3D e o telemóvel fica de comando ----------
  var CFG = P.config || {};
  var tv = { tipo: null, ligada: false, nome: '', sessao: null, ultimoEnvio: 0 };
  function mostrarBotoesTv() {
    ['bt-tv', 'bt-tv2'].forEach(function (id) {
      var el = $(id);
      el.classList.toggle('oculto', !tv.tipo);
      el.classList.toggle('ligada', tv.ligada);
      el.querySelector('.txt').textContent = tv.ligada ? (tv.nome || 'TV ligada') : 'TV';
    });
  }
  function enviarTv(obj) {
    if (!tv.ligada) return;
    if (obj.t !== 'estado') obj.lingua = P.I18n.lingua(); // a TV mostra os textos na língua do telemóvel
    var json = JSON.stringify(obj);
    if (tv.tipo === 'nativo') window.BikeNative.enviarTv(json);
    else if (tv.sessao) { try { tv.sessao.sendMessage(CFG.CAST_NAMESPACE, obj).catch(function () {}); } catch (e) { /* sessão a fechar */ } }
  }
  function estadoParaTv() {
    var v = estado.volta, b = estado.bicicleta, d = (b && b.dados) || {};
    return {
      t: 'estado', d: Math.round(v.distancia * 10) / 10, v: Math.round(v.velocidade * 100) / 100, cad: Math.round(v.cadencia || 0),
      pot: Math.round(v.potencia || 0), est: !!v.potenciaEstimada, inc: Math.round((v.inclinacao || 0) * 10) / 10,
      tempo: Math.round(v.tempo), subida: Math.round(v.subida), fc: d.pulsacao || 0, pausa: !!v.pausada,
      pe: !!v.fisica.dePe, enc: !!v.fisica.encolhido, lat: Math.round((v.fisica.inclinacaoLateral || 0) * 100) / 100,
      mud: v.fisica.relacao.prato + '×' + v.fisica.relacao.carreto,
      kcal: Math.round(v.kcal || 0), cam: estado.camara || 0, pn: estado.painel || 0, res: $('m-res').textContent, resU: $('m-res-u').textContent,
      nivel: v.corrida ? 0 : b && b.modo === 'manual' ? Math.max(1, Math.round(1 + v.fracao * ((b.gama ? Math.round(b.gama.max / 10) : 16) - 1))) : 0,
      cor: v.corrida ? 1 : 0, med: v.corrida && v.tempo > 5 ? Math.round((v.distancia / v.tempo) * 100) / 100 : 0,
      eq: estado.equipa ? [Math.round((estado.equipa.s - v.distancia) * 10) / 10, Math.round(estado.equipa.v * 100) / 100] : 0,
    };
  }
  function enviarTvPeriodico() {
    var agora = Date.now();
    if (!tv.ligada || !estado.volta || agora - tv.ultimoEnvio < 250) return;
    tv.ultimoEnvio = agora;
    enviarTv(estadoParaTv());
  }
  function tvLigou(nome) {
    tv.ligada = true;
    tv.nome = nome || 'TV';
    mostrarBotoesTv();
    mensagem('A mostrar na ' + tv.nome + '.');
    if (estado.ecra === 'pedalar' && estado.volta) {
      enviarTv({ t: 'circuito', info: estado.perfil.info, ciclista: cfg.ciclista, corrida: !!estado.volta.corrida, caminhada: !!estado.volta.caminhada, meta: isFinite(estado.volta.meta) ? estado.volta.meta : 0, inclinacoes: estado.perfil.info.livre && !estado.perfil.rede ? Array.from(estado.perfil.inclinacoes.slice(0, 4000)) : null, esc: estado.perfil.rede ? C.escolhasRede(estado.perfil) : null });
      enviarTv(estadoParaTv());
    } else enviarTv({ t: 'inicio' });
  }
  function tvDesligou() { tv.ligada = false; tv.sessao = null; mostrarBotoesTv(); }
  P.aoTv = function (ev) {
    if (ev.estado === 'ligada') tvLigou(ev.nome);
    else if (ev.estado === 'desligada') tvDesligou();
    else if (ev.estado === 'falhou') { tvDesligou(); mensagem('Não foi possível ligar à TV.'); }
    else if (ev.estado === 'erro') { fecharTvs(); mensagem('Erro na TV: ' + (ev.msg || '?'), 9000); }
    if (ev.estado === 'ligada' || ev.estado === 'falhou') fecharTvs(true);
  };
  // Lista de TVs desenhada na página (o diálogo nativo do Android fechava a app em alguns telemóveis).
  var tvsSemNada = false, tempoTvs;
  function abrirTvs() {
    tvsSemNada = false;
    clearTimeout(tempoTvs);
    tempoTvs = setTimeout(function () { tvsSemNada = true; if (!$('lista-tvs').querySelector('button')) P.aoTvs(ultimasTvs); }, 10000);
    $('lista-tvs').innerHTML = '<li class="ajuda">À procura de TVs…</li>';
    $('janela-tv').classList.remove('oculto');
    try { window.BikeNative.procurarTvs(); } catch (e) { fecharTvs(); mensagem('Erro na TV: ' + e.message, 9000); }
  }
  function fecharTvs(semParar) {
    if ($('janela-tv').classList.contains('oculto')) return;
    $('janela-tv').classList.add('oculto');
    if (!semParar) { try { window.BikeNative.pararProcuraTvs(); } catch (e) { /* sem ponte */ } }
  }
  var ultimasTvs = { lista: [] };
  P.aoTvs = function (ev) {
    ultimasTvs = ev;
    var ul = $('lista-tvs');
    var lista = ev.lista || [];
    ul.innerHTML = '';
    if (!lista.length) {
      var li0 = document.createElement('li');
      li0.className = 'ajuda';
      var outras = ev.outras || [];
      // o Chromecast foi visto, mas ainda não conhece a app Pedalada (acabada de publicar na Google)
      li0.textContent = outras.length
        ? 'Encontrei «' + outras.join('», «') + '», mas ainda não aceita a Pedalada. Desliga o Chromecast da corrente, volta a ligar e tenta outra vez.'
        : tvsSemNada ? 'Ainda não apareceu nenhum Chromecast. Confirma que a TV está ligada e que o telemóvel está no mesmo Wi-Fi (sem VPN).' : 'À procura de TVs…';
      ul.appendChild(li0);
      return;
    }
    lista.forEach(function (d) {
      var li = document.createElement('li');
      var bt = document.createElement('button');
      bt.innerHTML = '<span><b></b><small>Chromecast</small></span>';
      bt.querySelector('b').textContent = d.nome || 'TV';
      bt.onclick = function () {
        fecharTvs(true);
        mensagem('A ligar a ' + (d.nome || 'TV') + '…');
        try { window.BikeNative.escolherTvId(d.id); } catch (e) { mensagem('Erro na TV: ' + e.message, 9000); }
      };
      li.appendChild(bt);
      ul.appendChild(li);
    });
  };
  P.nativo = P.nativo || function (ev) {
    if (typeof ev === 'string') { try { ev = JSON.parse(ev); } catch (e) { return; } }
    if (ev.t === 'tv') P.aoTv(ev);
    else if (ev.t === 'tvs') P.aoTvs(ev);
    else if (ev.t === 'loja') P.aoLoja(ev);
  };
  function iniciarTv() {
    if (!CFG.CAST_APP_ID || CFG.CAST_APP_ID === 'CHANGE_ME') return;
    if (L.TransporteNativo.disponivel()) {
      if (window.BikeNative.castDisponivel && window.BikeNative.castDisponivel()) { tv.tipo = 'nativo'; mostrarBotoesTv(); }
      return;
    }
    // Chrome (computador ou Android): SDK Cast para web
    window.__onGCastApiAvailable = function (ok) {
      if (!ok || !window.cast || !cast.framework) return;
      var ctx = cast.framework.CastContext.getInstance();
      ctx.setOptions({ receiverApplicationId: CFG.CAST_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
      tv.tipo = 'web';
      mostrarBotoesTv();
      ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, function (e) {
        var S = cast.framework.SessionState;
        if (e.sessionState === S.SESSION_STARTED || e.sessionState === S.SESSION_RESUMED) {
          tv.sessao = ctx.getCurrentSession();
          var disp = tv.sessao.getCastDevice();
          tvLigou(disp && disp.friendlyName);
        } else if (e.sessionState === S.SESSION_ENDED) tvDesligou();
      });
    };
    var sc = document.createElement('script');
    sc.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
    document.head.appendChild(sc);
  }
  function botaoTv() {
    if (tv.tipo === 'nativo') {
      if (tv.ligada) { if (window.BikeNative.desligarTv) window.BikeNative.desligarTv(); }
      else if (window.BikeNative.procurarTvs) abrirTvs();
      else window.BikeNative.escolherTv();
      return;
    }
    if (tv.tipo === 'web') {
      var ctx = cast.framework.CastContext.getInstance();
      if (tv.ligada) ctx.endCurrentSession(true);
      else ctx.requestSession().catch(function () {});
    }
  }
  $('bt-tv').onclick = botaoTv;
  $('bt-tv2').onclick = botaoTv;
  $('bt-tv-cancelar').onclick = function () { fecharTvs(); };
  // câmara: o botão vai rodando pelas vistas (a escolha fica guardada e também vale para a TV)
  var NOMES_CAM = ['Atrás', 'Atrás, de longe', 'Rente à estrada', 'Guiador', 'De lado', 'Aérea', 'De frente'];
  estado.camara = lerGuardado('camara', 0) % NOMES_CAM.length;
  function mostrarCamara() { $('txt-camara').textContent = NOMES_CAM[estado.camara]; }
  $('bt-camara').onclick = function () { estado.camara = (estado.camara + 1) % NOMES_CAM.length; guardar('camara', estado.camara); mostrarCamara(); if (tv.ligada) enviarTv(estadoParaTv()); };
  mostrarCamara();
  // painel do treino: completo, minimalista (só os números principais, sem o perfil) ou desligado
  var NOMES_PAINEL = ['Painel completo', 'Painel mínimo', 'Sem painel'];
  estado.painel = lerGuardado('painel', 0) % 3;
  function mostrarPainel() {
    var e = $('ecra-pedalar');
    e.classList.toggle('painel-minimo', estado.painel === 1);
    e.classList.toggle('painel-desligado', estado.painel === 2);
    $('txt-painel').textContent = NOMES_PAINEL[estado.painel];
  }
  $('bt-equipa').onclick = function () { if (estado.equipa && !estado.equipa.saida) dispensarEquipa(); else chamarEquipa(); };
  $('bt-painel').onclick = function () { estado.painel = (estado.painel + 1) % 3; guardar('painel', estado.painel); mostrarPainel(); if (tv.ligada) enviarTv(estadoParaTv()); };
  mostrarPainel();
  // som
  var somLigado = lerGuardado('som', true);
  // quão perto se está de uma ribeira ou de uma cascata (o mundo 3D sabe onde estão)
  function aguaPerto(p, dist) {
    if (!mundo || !mundo.somAgua || mundoPerfil !== p) return null;
    var q = C.pontoEm(p, dist);
    return q ? mundo.somAgua(q.x, q.z) : null;
  }
  function mostrarSom() { $('txt-som').textContent = somLigado ? 'Som' : 'Sem som'; $('bt-som').classList.toggle('desligado', !somLigado); if (P.Som) P.Som.ligar(somLigado); }
  $('bt-som').onclick = function () { somLigado = !somLigado; guardar('som', somLigado); mostrarSom(); };
  mostrarSom();
  $('bt-voltas').onclick = function () { abrirVoltas(); };
  $('bt-voltas-fechar').onclick = function () { $('janela-voltas').classList.add('oculto'); };
  $('bt-voltas-apagar').onclick = function () { var bt = this; confirmarDuasVezes(bt, 'Apagar esta pedalada', function () { if (antigaAberta) apagarPedalada(antigaAberta.data); $('janela-voltas').classList.add('oculto'); }); };
  $('bt-apagar-tudo').onclick = function () { var bt = this; confirmarDuasVezes(bt, 'Apagar todas', function () { guardar('historico', []); desenharHistorico(); }); };
  iniciarTv();
  // Se a app fechou com um erro da última vez, mostra-o para se poder reportar.
  try {
    var erroAnterior = window.BikeNative && window.BikeNative.ultimoErro && window.BikeNative.ultimoErro();
    if (erroAnterior) mensagem('A app fechou da última vez: ' + String(erroAnterior).split('\n')[0], 12000);
  } catch (e) { /* sem ponte */ }

  // Botão «voltar» do Android: devolve false quando a app pode fechar.
  P.voltar = function () {
    if (!$('janela-loja').classList.contains('oculto')) { $('janela-loja').classList.add('oculto'); return true; }
    if (!$('janela-perfil').classList.contains('oculto')) { $('janela-perfil').classList.add('oculto'); return true; }
    if (!$('janela-definicoes').classList.contains('oculto')) { $('janela-definicoes').classList.add('oculto'); return true; }
    if (!$('janela-voltas').classList.contains('oculto')) { $('janela-voltas').classList.add('oculto'); return true; }
    if (!$('janela-tv').classList.contains('oculto')) { fecharTvs(); return true; }
    if (!$('janela-procura').classList.contains('oculto')) { fecharProcura(); atualizarEstado('desligada', 'Bicicleta desligada'); return true; }
    if (estado.ecra === 'pedalar') {
      if (estado.volta && !estado.volta.pausada) { estado.volta.pausada = true; atualizarPausa(); mensagem('Em pausa. Carrega «Terminar» para sair do circuito.'); }
      return true;
    }
    if (estado.ecra === 'fim') { mostrarEcra('inicio'); desenharHistorico(); return true; }
    return false;
  };
  P.ligarDemo = ligarDemo;
  P.comecar = function (id) { var c = todosCircuitos().filter(function (x) { return x.id === id; })[0]; comecar(c); };

  // ---------- eventos ----------
  $('bt-ligar').onclick = ligar;
  $('aviso-gratis').onclick = abrirLoja;
  $('bt-loja-fechar').onclick = function () { $('janela-loja').classList.add('oculto'); };
  $('bt-loja-comprar').onclick = function () { loja.aComprar = true; try { window.LojaNative.comprar(); } catch (e) { mensagem('A compra não foi concluída.'); } };
  $('bt-loja-repor').onclick = function () { loja.aRepor = true; try { window.LojaNative.estado(); } catch (e) { loja.aRepor = false; } };
  $('bt-demo').onclick = function () { ligarDemo(); };
  $('bt-desligar').onclick = desligar;
  $('bt-procura-cancelar').onclick = function () { fecharProcura(); };
  $('bt-procura-todos').onclick = function () {
    procuraTodos = !procuraTodos;
    this.textContent = procuraTodos ? T('Só bicicletas', 'Só passadeiras') : 'Não aparece? Mostrar tudo';
    desenharDispositivos();
  };
  $('bt-pausa').onclick = function () { var v = estado.volta; if (v) { v.pausada = !v.pausada; atualizarPausa(); if (estado.bicicleta) estado.bicicleta.ultimaInclinacao = null; } };
  // terminar pede confirmação, para um toque sem querer não acabar com o treino
  $('bt-terminar').onclick = function () { $('janela-terminar').classList.remove('oculto'); };
  $('bt-terminar-nao').onclick = function () { $('janela-terminar').classList.add('oculto'); };
  $('bt-terminar-sim').onclick = function () { $('janela-terminar').classList.add('oculto'); terminar(false); };
  $('bt-voltar').onclick = function () { mostrarEcra('inicio'); desenharHistorico(); enviarTv({ t: 'inicio' }); };
  $('bt-mais').onclick = function () { mudarInclinacaoLivre(1); };
  $('bt-menos').onclick = function () { mudarInclinacaoLivre(-1); };
  $('bt-vel-mais').onclick = function () { mudarVelManual(0.5); };
  $('bt-vel-menos').onclick = function () { mudarVelManual(-0.5); };

  // ---------- atividade: bicicleta ou corrida na passadeira ----------
  function desenharAtividade() {
    var cx = $('atividade');
    cx.innerHTML = '';
    [['bici', '🚲 Bicicleta'], ['corrida', '🏃 Corrida'], ['caminhada', '🚶 Caminhada']].forEach(function (a) {
      var bt = document.createElement('button');
      bt.className = 'segmento' + (atividade === a[0] ? ' ativo' : '');
      bt.textContent = a[1];
      bt.dataset.atividade = a[0];
      bt.onclick = function () {
        if (atividade === a[0]) return;
        // entre corrida e caminhada a passadeira é a mesma: não é preciso voltar a ligar
        if (estado.bicicleta && (atividade === 'bici' || a[0] === 'bici' || (estado.transporte && estado.transporte.tipo === 'simulado'))) desligar();
        atividade = a[0];
        guardar('atividade', atividade);
        desenharAtividade();
        desenharLista();
      };
      cx.appendChild(bt);
    });
    $('bt-ligar').textContent = T('Ligar bicicleta', 'Ligar passadeira');
    $('bt-demo').textContent = T('Experimentar sem bicicleta', 'Experimentar sem passadeira');
    $('titulo-perfis').textContent = T('Quem vai pedalar?', Tc('Quem vai correr?', 'Quem vai caminhar?'));
    $('rotulo-ciclista').textContent = T('Ciclista', Tc('Corredor', 'Figura'));
    $('rotulo-meta').textContent = corrida() ? Tc('Distância da corrida', 'Distância da caminhada') : 'Meta do treino';
    $('ajuda-dificuldade').textContent = T('100 % = a inclinação real. Com menos, as subidas custam menos.', '100 % = a inclinação real da estrada. A passadeira nunca desce abaixo de 0 %.');
    $('linha-meta').classList.remove('oculto');
    var m = $('meta-corrida');
    m.innerHTML = '';
    (corrida() ? (caminhada() ? METAS_CAM : METAS) : METAS_BICI).forEach(function (km) {
      var bt = document.createElement('button');
      var atual = corrida() ? metaAtual() : metaBici;
      bt.className = 'segmento' + (atual === km ? ' ativo' : '');
      bt.textContent = km ? km + ' km' : corrida() ? 'Sem fim' : 'Circuito completo';
      bt.onclick = function () { if (!corrida()) { metaBici = km; guardar('metaBici', km); } else if (caminhada()) { metaCaminhada = km; guardar('metaCaminhada', km); } else { metaCorrida = km; guardar('metaCorrida', km); } desenharAtividade(); desenharLista(); };
      m.appendChild(bt);
    });
    if (!estado.bicicleta) atualizarEstado('desligada', 'Bicicleta desligada');
  }

  // ---------- perfis ----------
  function perfilAtual() { return perfis.filter(function (x) { return x.id === perfilAtivo; })[0] || perfis[0]; }
  function desenharPerfis() {
    var cx = $('lista-perfis');
    cx.innerHTML = '';
    perfis.forEach(function (pf) {
      var bt = document.createElement('button');
      bt.className = 'perfil' + (pf.id === perfilAtivo ? ' ativo' : '');
      bt.innerHTML = '<i></i><span></span>';
      bt.querySelector('i').textContent = (pf.nome || '?').trim().charAt(0).toUpperCase();
      bt.querySelector('span').textContent = pf.nome;
      bt.onclick = function () { escolherPerfil(pf.id); };
      cx.appendChild(bt);
    });
    var novo = document.createElement('button');
    novo.className = 'perfil novo';
    novo.innerHTML = '<i>+</i><span>Novo</span>';
    novo.onclick = function () { abrirNomePerfil(null); };
    cx.appendChild(novo);
    $('bt-perfil-apagar').classList.toggle('oculto', perfis.length < 2);
  }
  function escolherPerfil(id) {
    perfilAtivo = id;
    guardar('perfilAtivo', id);
    cfg.dificuldade = lerGuardado('dificuldade', 50);
    cfg.peso = lerGuardado('peso', 75);
    cfg.ciclista = lerCiclista();
    desenharCiclista();
    ligarDeslizador('dificuldade', 'dificuldade', ' %');
    ligarDeslizador('peso', 'peso', ' kg');
    desenharPerfis();
    desenharHistorico();
  }
  var perfilAEditar = null;
  function abrirNomePerfil(pf) {
    perfilAEditar = pf;
    $('perfil-nome-titulo').textContent = pf ? 'Mudar o nome' : 'Novo perfil';
    $('perfil-nome').value = pf ? pf.nome : '';
    $('janela-perfil').classList.remove('oculto');
    setTimeout(function () { $('perfil-nome').focus(); }, 50);
  }
  function guardarNomePerfil() {
    var nome = $('perfil-nome').value.trim().slice(0, 18);
    if (!nome) { $('perfil-nome').focus(); return; }
    $('janela-perfil').classList.add('oculto');
    if (perfilAEditar) { perfilAEditar.nome = nome; guardar('perfis', perfis); desenharPerfis(); $('definicoes-titulo').textContent = 'Definições de ' + nome; return; }
    var pf = { id: 'p' + Date.now().toString(36), nome: nome };
    perfis.push(pf);
    guardar('perfis', perfis);
    escolherPerfil(pf.id);
  }
  function apagarPerfil() {
    if (perfis.length < 2) return;
    var id = perfilAtivo;
    ['historico', 'peso', 'dificuldade', 'ciclista'].forEach(function (k) { try { localStorage.removeItem(chaveDe(k)); } catch (e) { /* sem armazenamento */ } });
    perfis = perfis.filter(function (x) { return x.id !== id; });
    guardar('perfis', perfis);
    $('janela-definicoes').classList.add('oculto');
    escolherPerfil(perfis[0].id);
  }
  // aspeto do ciclista de cada perfil
  // escolha da língua (fica guardada no telemóvel; a TV segue a do telemóvel)
  (function () {
    var sel = $('lingua');
    if (!sel) return;
    P.I18n.linguas.forEach(function (l) { var o = document.createElement('option'); o.value = l; o.textContent = P.I18n.nomes[l]; o.setAttribute('translate', 'no'); sel.appendChild(o); });
    sel.value = P.I18n.lingua();
    sel.onchange = function () { P.I18n.definir(sel.value, true); desenharHistorico(); if (tv.ligada) enviarTv({ t: 'lingua' }); };
  })();
  var TIPOS = [['homem', 'Homem'], ['mulher', 'Mulher'], ['menino', 'Menino'], ['menina', 'Menina']];
  var CORES_CAMISOLA = ['#e63946', '#1e88e5', '#2e7d32', '#ff8f00', '#8e24aa', '#f5f5f5', '#ec407a', '#263238'];
  var CORES_PELE = ['#f6d3b3', '#e8b896', '#c98e62', '#a5714a', '#6f4a32'];
  var CORES_CABELO = ['#1a1410', '#3a2a1c', '#7a4a22', '#d9b26f', '#b5482a', '#9a9a9a'];
  function desenharCiclista() {
    function amostras(id, lista, chave) {
      var cx = $(id);
      cx.innerHTML = '';
      lista.forEach(function (cor) {
        var bt = document.createElement('button');
        bt.className = 'amostra' + (cfg.ciclista[chave] === cor ? ' ativo' : '');
        bt.style.background = cor;
        bt.setAttribute('aria-label', cor);
        bt.onclick = function () { cfg.ciclista[chave] = cor; guardar('ciclista', cfg.ciclista); desenharCiclista(); };
        cx.appendChild(bt);
      });
    }
    var cx = $('cic-tipo');
    cx.innerHTML = '';
    TIPOS.forEach(function (t) {
      var bt = document.createElement('button');
      bt.className = 'segmento' + ((cfg.ciclista.tipo === 'crianca' ? 'menino' : cfg.ciclista.tipo) === t[0] ? ' ativo' : ''); // 'crianca' é dos perfis antigos
      bt.textContent = t[1];
      bt.dataset.tipo = t[0];
      bt.onclick = function () { cfg.ciclista.tipo = t[0]; guardar('ciclista', cfg.ciclista); desenharCiclista(); };
      cx.appendChild(bt);
    });
    amostras('cic-camisola', CORES_CAMISOLA, 'camisola');
    amostras('cic-pele', CORES_PELE, 'pele');
    amostras('cic-cabelo', CORES_CABELO, 'cabelo');
  }
  desenharCiclista();
  $('bt-perfil-nome').onclick = function () { abrirNomePerfil(perfilAtual()); };
  $('bt-perfil-definicoes').onclick = function () { $('definicoes-titulo').textContent = 'Definições de ' + perfilAtual().nome; $('janela-definicoes').classList.remove('oculto'); };
  $('bt-definicoes-fechar').onclick = function () { $('janela-definicoes').classList.add('oculto'); };
  $('bt-perfil-apagar').onclick = function () { var bt = this; confirmarDuasVezes(bt, 'Apagar perfil', apagarPerfil); };
  $('bt-perfil-guardar').onclick = guardarNomePerfil;
  $('bt-perfil-cancelar').onclick = function () { $('janela-perfil').classList.add('oculto'); };
  $('perfil-nome').onkeydown = function (e) { if (e.key === 'Enter') guardarNomePerfil(); };
  desenharPerfis();

  function ligarDeslizador(id, chave, sufixo) {
    var el = $(id);
    el.value = cfg[chave];
    $('val-' + chave).textContent = cfg[chave] + sufixo;
    el.oninput = function () {
      cfg[chave] = Number(el.value);
      $('val-' + chave).textContent = cfg[chave] + sufixo;
      guardar(chave, cfg[chave]);
    };
  }
  ligarDeslizador('dificuldade', 'dificuldade', ' %');
  ligarDeslizador('peso', 'peso', ' kg');

  desenharAtividade();
  desenharLista();
  desenharHistorico();
  desenharLoja();
  if (loja.existe) { try { window.LojaNative.estado(); } catch (e) { /* sem loja */ } }
  window.addEventListener('resize', function () { if (estado.ecra === 'inicio') desenharLista(); });
})(window.Pedalada);
