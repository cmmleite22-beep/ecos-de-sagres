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
  // Mini-mapa sem fundo: só as ruas, o caminho que se vai seguir e um ponto onde se está (norte para cima).
  // Um toque troca entre o mapa inteiro das freguesias e a vista de perto.
  function mapa(cv) {
    var C = P.Circuitos, ctx = cv.getContext('2d'), fundo = null, G = null, lim = null, perto = true, ultimo = 0, T = 0;
    function tamanho() { var r = cv.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1), t = Math.round(Math.max(60, r.width) * dpr); if (t !== T) { T = t; cv.width = cv.height = t; fundo = null; } return dpr; }
    function linhas(c, f, dpr, cx, cz, raio) {
      // f: de metros para píxeis; primeiro um contorno escuro, depois a rua clara (as de alcatrão mais grossas)
      [[0, 'rgba(6,10,18,.55)'], [1, 'rgba(255,255,255,.92)']].forEach(function (pas) {
        [true, false].forEach(function (alc) {
          c.beginPath();
          G.arestas.forEach(function (e) {
            if ((e.piso === 'A') !== alc) return;
            if (!raio && (e.piso === 'E' || e.piso === 'S')) return; // (no mapa inteiro, só as ruas calcetadas e de alcatrão)
            var n = e.x.length;
            if (raio && (Math.abs(e.x[0] - cx) > raio + e.L || Math.abs(e.z[0] - cz) > raio + e.L)) return;
            c.moveTo(f.x(e.x[0]), f.y(e.z[0]));
            for (var j = 1; j < n; j++) c.lineTo(f.x(e.x[j]), f.y(e.z[j]));
          });
          var g = (raio ? (alc ? 2.6 : 1.7) : (alc ? 1.2 : 0.7)) * dpr;
          c.lineWidth = pas[0] ? g : g + (raio ? 1.6 : 1) * dpr; c.strokeStyle = pas[1]; c.lineJoin = c.lineCap = 'round'; c.stroke();
        });
      });
    }
    function atualizar(p, d, agora) {
      if (!p || !p.rede) { cv.classList.add('oculto'); return; }
      cv.classList.remove('oculto');
      agora = agora || Date.now();
      if (agora - ultimo < 240) return;
      ultimo = agora;
      var dpr = tamanho();
      if (G !== p.rede) {
        G = p.rede; fundo = null; lim = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
        G.arestas.forEach(function (e) { for (var j = 0; j < e.x.length; j++) { lim.x0 = Math.min(lim.x0, e.x[j]); lim.x1 = Math.max(lim.x1, e.x[j]); lim.z0 = Math.min(lim.z0, e.z[j]); lim.z1 = Math.max(lim.z1, e.z[j]); } });
      }
      var q = C.pontoEm(p, d), q2 = C.pontoEm(p, d + 6), x = q.x, z = q.z, rumo = Math.atan2(q2.x - x, -(q2.z - z)), f;
      ctx.clearRect(0, 0, T, T);
      if (perto) {
        var raio = 380, k = T / (2 * raio);
        f = { x: function (v) { return (v - x) * k + T / 2; }, y: function (v) { return (v - z) * k + T / 2; } };
        ctx.save(); ctx.beginPath(); ctx.arc(T / 2, T / 2, T / 2 - dpr, 0, 7); ctx.clip();
        linhas(ctx, f, dpr, x, z, raio);
      } else {
        var m = 5 * dpr, k2 = Math.min((T - 2 * m) / (lim.x1 - lim.x0), (T - 2 * m) / (lim.z1 - lim.z0)), ox = (T - (lim.x1 - lim.x0) * k2) / 2, oz = (T - (lim.z1 - lim.z0) * k2) / 2;
        f = { x: function (v) { return (v - lim.x0) * k2 + ox; }, y: function (v) { return (v - lim.z0) * k2 + oz; } };
        if (!fundo) { fundo = document.createElement('canvas'); fundo.width = fundo.height = T; linhas(fundo.getContext('2d'), f, dpr, 0, 0, 0); }
        ctx.drawImage(fundo, 0, 0);
      }
      // o caminho que se vai seguir (até 600 m à frente), a dourado
      ctx.beginPath();
      for (var s = 0; s <= (perto ? 600 : 300); s += perto ? 12 : 30) { var a = C.pontoEm(p, d + s); if (s) ctx.lineTo(f.x(a.x), f.y(a.z)); else ctx.moveTo(f.x(a.x), f.y(a.z)); }
      ctx.strokeStyle = '#ffc46b'; ctx.lineWidth = (perto ? 3.2 : 2) * dpr; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke();
      // onde se está: ponto com seta para onde se vai
      var px = f.x(x), py = f.y(z), r = (perto ? 6.5 : 5) * dpr;
      ctx.translate(px, py); ctx.rotate(rumo);
      ctx.beginPath(); ctx.moveTo(0, -r * 1.9); ctx.lineTo(r * 1.05, r * 0.9); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r * 1.05, r * 0.9); ctx.closePath();
      ctx.fillStyle = '#ff5a3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6 * dpr; ctx.fill(); ctx.stroke();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (perto) ctx.restore();
    }
    cv.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); perto = !perto; cv.classList.toggle('inteiro', !perto); ultimo = 0; });
    return { atualizar: atualizar, perto: function (v) { if (v !== undefined) { perto = !!v; ultimo = 0; } return perto; } };
  }
  P.Rumo = { criar: criar, mapa: mapa };
})(window.Pedalada = window.Pedalada || {});
