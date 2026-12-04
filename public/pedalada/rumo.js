// Mapa livre: o seletor de direção que aparece antes de cada cruzamento (no telemóvel escolhe-se; na TV só se mostra).
// Uma seta por saída, da esquerda para a direita, rodada para onde o caminho segue, com o nome da rua ou o tipo de piso.
(function (P) {
  'use strict';
  var PISO = { asfalto: 'Asfalto', paralelo: 'Paralelo', estradao: 'Terra batida', single: 'Trilho' };
  var SETA = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M12 3 L19 11 H14.2 V21 H9.8 V11 H5 Z" fill="currentColor"/></svg>';
  function criar(el, aoEscolher) {
    var C = P.Circuitos, titulo = el.querySelector('.rumo-titulo'), ops = el.querySelector('.rumo-ops'), chave = '', atual = null, txt = '';
    function esconder() { if (chave !== '-') { el.classList.add('oculto'); chave = '-'; atual = null; } }
    function atualizar(p, d, parado) {
      if (!p || !p.rede) return esconder();
      var q = C.proximaEscolha(p, d), inicio = q && q.passo === 0 && d < 3;
      if (!q || !(inicio || q.falta < 170)) return esconder();
      atual = q;
      var ch = q.passo + ':' + q.escolhida + ':' + (inicio ? 1 : 0);
      if (ch !== chave) {
        chave = ch;
        ops.innerHTML = '';
        // (na partida ainda não se vai em direção nenhuma: as setas são relativas à saída escolhida)
        var ref = inicio ? q.opcoes[q.escolhida].ang : 0;
        q.opcoes.forEach(function (o, i) {
          var b = document.createElement(aoEscolher ? 'button' : 'div'), a = o.ang - ref;
          while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
          b.className = 'rumo-op' + (i === q.escolhida ? ' escolhida' : '');
          b.innerHTML = '<span class="rumo-seta" style="transform:rotate(' + Math.round(Math.max(-150, Math.min(150, (a * 180) / Math.PI))) + 'deg)">' + SETA + '</span><small></small>' + (o.beco ? '<i>Sem saída</i>' : '');
          b.querySelector('small').textContent = o.nome || PISO[o.piso] || '';
          if (o.nome) b.querySelector('small').setAttribute('translate', 'no');
          if (aoEscolher) b.onclick = function (ev) { ev.stopPropagation(); aoEscolher(q.passo, i); };
          ops.appendChild(b);
        });
        el.classList.remove('oculto');
      }
      var t = inicio ? 'Escolhe a direção' : q.falta < 6 ? 'Cruzamento' : 'Cruzamento a ' + Math.max(10, Math.round(q.falta / 10) * 10) + ' m';
      if (t !== txt) { txt = t; titulo.textContent = t; }
      el.classList.toggle('fechado', !inicio && q.falta < 6);
    }
    // teclas ← →: muda para a saída ao lado
    function mover(delta) { if (atual && aoEscolher) { var i = Math.max(0, Math.min(atual.opcoes.length - 1, atual.escolhida + delta)); if (i !== atual.escolhida) aoEscolher(atual.passo, i); } }
    return { atualizar: atualizar, mover: mover, esconder: esconder };
  }
  P.Rumo = { criar: criar };
})(window.Pedalada = window.Pedalada || {});
