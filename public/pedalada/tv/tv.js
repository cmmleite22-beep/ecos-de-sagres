// Ecrã da TV (receiver Chromecast): recebe do telemóvel o circuito e o estado da volta e desenha
// o mundo 3D em ecrã inteiro. Entre mensagens (4 por segundo) a posição é extrapolada pela velocidade.
(function (P) {
  'use strict';
  var C = P.Circuitos, Cena = P.Cena;
  var $ = function (id) { return document.getElementById(id); };
  var leve = /CrKey/i.test(navigator.userAgent) || new URLSearchParams(location.search).get('leve') === '1';
  var perfil = null, est = null, d = 0, angPedal = 0, mundo = null, ultimo = performance.now(), ultimaMsg = 0;
  var semMundo = false;
  var fisica = { angRoda: 0, dePe: false, encolhido: false, inclinacaoLateral: 0 };

  var tr = function (t) { return P.I18n && P.I18n.t ? P.I18n.t(t) : t; };
  function num(v, c) { return v.toFixed(c).replace('.', ','); }
  function tempoTxt(s) {
    s = Math.floor(s);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
  }

  var ciclista = null, ciclistaPosto = '', corrida = false, caminhada = false, meta = 0;
  function ritmoTxt(ms) { if (!(ms > 0.3)) return '–'; var seg = Math.round(1000 / ms); return Math.floor(seg / 60) + ':' + String(seg % 60).padStart(2, '0'); }
  function rotulo(id, txt) { $(id).parentNode.querySelector('span').textContent = P.I18n ? P.I18n.t(txt) : txt; }
  function unidade(id, txt) { $(id).parentNode.querySelector('small').textContent = txt; }
  var rumoTv = null;
  function receber(m) {
    if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } }
    if (!m || !m.t) return;
    ultimaMsg = performance.now();
    if (m.lingua && P.I18n && m.lingua !== P.I18n.lingua()) P.I18n.definir(m.lingua);
    if (m.t === 'circuito') {
      perfil = C.construir(m.info);
      ciclista = m.ciclista || null;
      corrida = !!m.corrida; caminhada = !!m.caminhada; meta = m.meta || 0;
      rotulo('pot', corrida ? 'Ritmo' : 'Potência'); unidade('pot', corrida ? 'min/km' : 'W');
      rotulo('cad', corrida ? 'Ritmo médio' : 'Cadência'); unidade('cad', corrida ? 'min/km' : 'rpm');
      if (m.inclinacoes) {
        for (var i = 0; i < m.inclinacoes.length && i < perfil.inclinacoes.length; i++) perfil.inclinacoes[i] = m.inclinacoes[i];
        for (i = 0; i < perfil.inclinacoes.length; i++) perfil.altitudes[i + 1] = perfil.altitudes[i] + (perfil.inclinacoes[i] / 100) * perfil.passo;
      }
      C.trajeto(perfil);
      if (m.esc) C.aplicarEscolhas(perfil, m.esc);
      if (!corrida && meta && meta < perfil.distancia) perfil.meta = meta;
      d = 0; est = null;
      $('nome').textContent = m.info.nome;
      $('local').textContent = m.info.local;
      $('dist-total').textContent = m.info.livre || (corrida && !meta) ? '' : 'de ' + num((meta || perfil.distancia) / 1000, 1) + ' km';
      $('fim').classList.add('oculto');
      document.body.classList.remove('espera');
      if (mundo) mundo.definirCircuito(perfil);
      if (P.Som) P.Som.iniciar(m.info.cenario);
    } else if (m.t === 'estado' && perfil) {
      est = m;
      // corrige a posição sem saltos (exceto se estiver muito longe)
      if (Math.abs(m.d - d) > 40) d = m.d;
      fisica.dePe = m.pe; fisica.encolhido = m.enc; fisica.inclinacaoLateral = m.lat || 0;
    } else if (m.t === 'volta') {
      var av = $('aviso-volta');
      av.querySelector('b').textContent = m.titulo; av.querySelector('span').textContent = m.texto;
      av.classList.remove('oculto');
      clearTimeout(receber.tv); receber.tv = setTimeout(function () { av.classList.add('oculto'); }, 8000);
      if (P.Som) P.Som.tocar('campainha');
    } else if (m.t === 'rumo' && perfil) {
      C.aplicarEscolhas(perfil, m.esc);
    } else if (m.t === 'livre' && perfil) {
      C.aplicarInclinacaoLivre(perfil, m.distancia, m.alvo);
    } else if (m.t === 'fim') {
      $('fim-titulo').textContent = m.caminhada ? (m.chegou ? 'Caminhada terminada!' : 'Caminhada guardada') : m.corrida ? (m.chegou ? 'Corrida terminada!' : 'Corrida guardada') : m.chegou ? 'Circuito terminado!' : 'Volta guardada';
      rotulo('f-pot', m.corrida ? 'Ritmo médio' : 'Potência média');
      $('f-dist').textContent = num(m.distancia / 1000, 2) + ' km';
      $('f-tempo').textContent = tempoTxt(m.tempo);
      $('f-subida').textContent = Math.round(m.subida) + ' m';
      $('f-pot').textContent = m.corrida ? ritmoTxt(m.tempo > 0 ? m.distancia / m.tempo : 0) + ' min/km' : Math.round(m.potencia) + ' W';
      $('f-kcal').textContent = Math.round(m.kcal || 0) + ' kcal';
      if (P.Som) P.Som.parar();
      $('fim').classList.remove('oculto');
    } else if (m.t === 'inicio' || m.t === 'saiu') {
      perfil = null; est = null;
      if (P.Som) P.Som.parar();
      document.body.classList.add('espera');
      $('fim').classList.add('oculto');
      $('espera-texto').textContent = m.t === 'saiu' ? 'O telemóvel desligou-se. Volta a ligar a TV na app.' : 'Escolhe um circuito no telemóvel para começar.';
    }
  }
  // fila do receiver Cast e entrada para testes
  window.__tvQ.forEach(receber);
  window.__tvQ = [];
  window.__tvSink = receber;
  P.receberTv = receber;

  function fracaoPainel() { var pn = document.querySelector('.hud-baixo'), h = $('cena').clientHeight; return pn && h ? (pn.offsetHeight + 16) / h : 0; }
  function ciclo(agora) {
    var dt = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    if (perfil && est) {
      var v = est.pausa ? 0 : est.v;
      d += v * dt;
      d += (est.d + v * ((agora - ultimaMsg) / 1000) - d) * Math.min(1, dt * 2);
      angPedal += (est.cad / 60) * Math.PI * 2 * dt;
      fisica.angRoda += (v / 0.335) * dt;
      atualizarHud();
    }
    // o mundo cria-se logo ao abrir, com o ecrã de espera à frente: as texturas e os ciclistas vão carregando
    // enquanto se escolhe o circuito no telemóvel, e o percurso aparece mais depressa
    if (!mundo && !semMundo && P.Mundo3D) {
      try { mundo = P.Mundo3D.criarMundo($('cena'), { leve: leve, qualidade: new URLSearchParams(location.search).get('qualidade') || (leve ? null : 'media') }); if (perfil) mundo.definirCircuito(perfil); } catch (e) { semMundo = true; console.warn(e); }
    }
    // até a imagem do percurso estar pronta fica o ecrã de espera («A preparar o percurso…»), em vez do painel sobre fundo preto
    var pronto = !perfil || !mundo || $('cena').style.opacity === '1';
    if (document.body.classList.contains('preparar') === pronto) { document.body.classList.toggle('preparar', !pronto); if (!pronto) $('espera-texto').textContent = 'A preparar o percurso…'; }
    if (perfil) {
      if (mundo && ciclista && mundo.definirCiclista && JSON.stringify(ciclista) !== ciclistaPosto) { ciclistaPosto = JSON.stringify(ciclista); mundo.definirCiclista(ciclista); }
      if (mundo && mundo.definirModo) mundo.definirModo(caminhada ? 'caminhada' : corrida ? 'corrida' : 'bici');
      if (mundo) mundo.atualizar({ distancia: d, angPedal: angPedal, fisica: fisica, camaraTv: true, camara: est ? est.cam || 0 : 0, painel: fracaoPainel(), equipa: est && est.eq ? { gap: est.eq[0], v: est.eq[1] } : null }, dt);
      if (P.Som && est) P.Som.atualizar({ v: est.pausa ? 0 : est.v, cad: est.cad, pausa: est.pausa, mudanca: est.mud ? { prato: est.mud, carreto: 0 } : null, altitude: C.altitudeEm(perfil, d), corrida: corrida, piso: perfil.pisos ? C.pisoEm(perfil, d) : null, zona: C.zonaEm(perfil, d), sino: C.marcoPerto(perfil, d, 'basilica', 420), agua: mundo && mundo.somAgua ? (function () { var q = C.pontoEm(perfil, d); return q ? mundo.somAgua(q.x, q.z) : null; })() : null });
      if (!rumoTv && P.Rumo) rumoTv = P.Rumo.criar($('escolha-rumo'), null);
      if (rumoTv) rumoTv.atualizar(perfil, d);
      Cena.desenharPerfil($('perfil'), perfil, d, { fim: perfil.meta && perfil.meta < perfil.volta && d < perfil.meta ? perfil.meta : 0 });
    }
    requestAnimationFrame(ciclo);
  }
  function atualizarHud() {
    var g = est.inc;
    var el = $('inclinacao');
    el.textContent = (g > 0.05 ? '+' : '') + num(g, 1) + '%';
    el.style.color = C.corInclinacao(g);
    $('vel').textContent = num(est.v * 3.6, 1);
    $('cad').textContent = corrida ? ritmoTxt(est.med) : est.cad;
    $('pot').textContent = corrida ? ritmoTxt(est.pausa ? 0 : est.v) : est.pot;
    $('dist').textContent = num(d / 1000, 2);
    $('subida').textContent = est.subida;
    $('kcal').textContent = est.kcal || 0;
    $('tempo').textContent = tempoTxt(est.tempo);
    if (perfil.circular && !corrida) {
      var volta = Math.floor(d / perfil.volta) + 1;
      $('local').textContent = (volta <= perfil.voltas ? 'Volta ' + volta + ' de ' + perfil.voltas : 'Volta ' + volta + ' (extra)') + ' · ' + perfil.info.local;
    }
    $('inc-u').textContent = tr(g > 0.5 ? 'a subir' : g < -0.5 ? 'a descer' : 'plano');
    $('res').textContent = est.res || '–'; $('res-u').textContent = est.resU || '\u00a0';
    // o painel segue o que se escolhe no telemóvel: completo, mínimo ou nenhum
    document.body.classList.toggle('painel-minimo', est.pn === 1);
    document.body.classList.toggle('painel-desligado', est.pn === 2);
    $('fc').textContent = est.fc || '–';
    $('caixa-fc').style.opacity = est.fc ? 1 : 0.4;
    var aviso = est.pausa ? 'Em pausa' : est.nivel ? 'Põe a bicicleta no nível ' + est.nivel : '';
    $('aviso').textContent = aviso;
    $('aviso').classList.toggle('oculto', !aviso);
  }
  requestAnimationFrame(ciclo);
})(window.Pedalada);
