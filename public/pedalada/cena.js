// Desenho da estrada virtual (vista de lado, com paralaxe) e dos perfis de altimetria.
(function (raiz) {
  'use strict';
  var C = raiz.Circuitos;

  var PALETAS = {
    acores: { ceu: ['#6fb6e8', '#cfe9f7'], mar: '#2a6f9e', longe: '#5e8f86', perto: '#3e7d4a', chao: '#3f8a3c', chao2: '#2f6e2e', flor: ['#6f8cff', '#c77dff', '#8fb3ff'] },
    serra: { ceu: ['#4f8fd0', '#d8e8f3'], mar: null, longe: '#8a96a3', perto: '#6b7d5c', chao: '#7c8a52', chao2: '#5f6b3e', neve: true, flor: ['#b7b7b7', '#9a9a9a'] },
    mar: { ceu: ['#f6a96b', '#fde3b8'], mar: '#2f7fb0', longe: '#c7a77a', perto: '#a88b5f', chao: '#d9c08a', chao2: '#bfa36d', flor: ['#ffffff'] },
    campo: { ceu: ['#5aa7e0', '#d6ecf8'], mar: null, longe: '#7fa36b', perto: '#5d8c45', chao: '#6aa84f', chao2: '#4f8a3a', flor: ['#ffd54f', '#ff8a65', '#ffffff'] },
  };

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function cume(x, semente, amp) {
    return amp * (0.55 * Math.sin(x * 0.0021 + semente) + 0.3 * Math.sin(x * 0.0057 + semente * 2.3) + 0.15 * Math.sin(x * 0.013 + semente * 5.1));
  }

  function ajustar(canvas) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function desenharCena(canvas, e) {
    var a = ajustar(canvas);
    var ctx = a.ctx, W = a.w, H = a.h;
    if (!W || !H) return;
    var p = e.perfil;
    var pal = PALETAS[p.info.cenario] || PALETAS.campo;
    var d = e.distancia;

    // céu
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.7);
    g.addColorStop(0, pal.ceu[0]);
    g.addColorStop(1, pal.ceu[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // sol e nuvens
    ctx.fillStyle = 'rgba(255,250,220,.9)';
    ctx.beginPath(); ctx.arc(W * 0.82, H * 0.16, Math.min(W, H) * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (var n = 0; n < 5; n++) {
      var nx = ((n * 397 - d * 0.03 - e.tempo * 4) % (W + 300) + W + 300) % (W + 300) - 150;
      var ny = H * (0.08 + hash(n) * 0.2);
      var nr = 18 + hash(n + 9) * 22;
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, Math.PI * 2); ctx.arc(nx + nr, ny + 4, nr * 0.8, 0, Math.PI * 2); ctx.arc(nx - nr, ny + 6, nr * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    var horizonte = H * 0.52;
    if (pal.mar) {
      ctx.fillStyle = pal.mar;
      ctx.fillRect(0, horizonte, W, H - horizonte);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (var o = 0; o < 6; o++) {
        var ox = ((o * 211 - d * 0.05) % W + W) % W;
        ctx.fillRect(ox, horizonte + 6 + o * 9, 40, 2);
      }
    }

    // cordilheiras ao longe (paralaxe)
    function camada(fator, base, amp, cor, semente, neve) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      var pontos = [];
      for (var x = 0; x <= W + 8; x += 8) {
        var y = base - Math.abs(cume(x + d * fator, semente, amp));
        pontos.push([x, y]);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = cor;
      ctx.fill();
      if (neve) {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        pontos.forEach(function (pt) { if (pt[1] < base - amp * 0.72) ctx.fillRect(pt[0], pt[1], 8, 5); });
      }
    }
    camada(0.04, horizonte + (pal.mar ? 4 : 10), H * 0.2, pal.longe, 1.7, pal.neve);
    camada(0.12, horizonte + H * 0.12, H * 0.12, pal.perto, 4.2, false);

    // estrada: escala horizontal e exagero vertical
    var sx = W / 260;
    var sy = sx * 2.4;
    var cx = W * 0.32;
    var baseY = H * 0.7;
    var altCiclista = C.altitudeEm(p, d);
    function yEstrada(m) { return baseY - (C.altitudeEm(p, m) - altCiclista) * sy; }

    // chão
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (var px = 0; px <= W + 4; px += 4) ctx.lineTo(px, yEstrada(d + (px - cx) / sx) + 6);
    ctx.lineTo(W, H);
    ctx.closePath();
    var gc = ctx.createLinearGradient(0, baseY - 60, 0, H);
    gc.addColorStop(0, pal.chao);
    gc.addColorStop(1, pal.chao2);
    ctx.fillStyle = gc;
    ctx.fill();

    // árvores, flores e postes ao lado da estrada
    var m0 = Math.floor((d - cx / sx) / 9) * 9;
    for (var m = m0; m < d + (W - cx) / sx + 20; m += 9) {
      var h1 = hash(m * 0.37 + 3);
      var x = cx + (m - d) * sx;
      var y = yEstrada(m);
      if (h1 < 0.22) arvore(ctx, x, y - 2, 0.6 + hash(m) * 0.7, pal);
      else if (h1 < 0.5) {
        ctx.fillStyle = pal.flor[Math.floor(hash(m + 1) * pal.flor.length)];
        for (var f = 0; f < 5; f++) { ctx.beginPath(); ctx.arc(x + f * 4 - 8, y - 3 - hash(m + f) * 6, 2.6, 0, Math.PI * 2); ctx.fill(); }
      }
    }

    // estrada
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (px = -10; px <= W + 10; px += 4) {
      var yy = yEstrada(d + (px - cx) / sx);
      if (px === -10) ctx.moveTo(px, yy); else ctx.lineTo(px, yy);
    }
    ctx.strokeStyle = '#3b3f45'; ctx.lineWidth = 10; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.setLineDash([10, 12]);
    ctx.lineDashOffset = d * sx;
    ctx.stroke();
    ctx.setLineDash([]);

    // marcos de quilómetro e meta
    var kmIni = Math.ceil((d - cx / sx) / 1000) * 1000;
    for (var k = Math.max(1000, kmIni); k < d + (W - cx) / sx; k += 1000) {
      if (!p.info.livre && k >= p.distancia) break;
      var kx = cx + (k - d) * sx, ky = yEstrada(k);
      ctx.fillStyle = '#fff'; ctx.fillRect(kx - 9, ky - 34, 18, 22);
      ctx.fillStyle = '#d32f2f'; ctx.fillRect(kx - 9, ky - 34, 18, 6);
      ctx.fillStyle = '#222'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(String(k / 1000), kx, ky - 16);
      ctx.fillStyle = '#ddd'; ctx.fillRect(kx - 1, ky - 12, 2, 8);
    }
    if (!p.info.livre) {
      var mx = cx + (p.distancia - d) * sx;
      if (mx < W + 60) {
        var my = yEstrada(p.distancia);
        ctx.fillStyle = '#333'; ctx.fillRect(mx - 40, my - 70, 4, 66); ctx.fillRect(mx + 36, my - 70, 4, 66);
        for (var q = 0; q < 10; q++) {
          ctx.fillStyle = q % 2 ? '#111' : '#fff';
          ctx.fillRect(mx - 40 + q * 8, my - 78, 8, 8);
          ctx.fillStyle = q % 2 ? '#fff' : '#111';
          ctx.fillRect(mx - 40 + q * 8, my - 70, 8, 8);
        }
      }
    }

    // ciclista
    var inclinVisual = Math.atan(((C.altitudeEm(p, d + 4) - C.altitudeEm(p, d - 4)) / 8) * (sy / sx));
    ciclista(ctx, cx, baseY - 5, Math.max(-0.6, Math.min(0.6, inclinVisual)), Math.max(16, Math.min(34, H * 0.055)), e.angPedal);
  }

  function arvore(ctx, x, y, s, pal) {
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(x - 2 * s, y - 16 * s, 4 * s, 16 * s);
    ctx.fillStyle = pal.chao2;
    ctx.beginPath(); ctx.arc(x, y - 24 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.perto;
    ctx.beginPath(); ctx.arc(x - 4 * s, y - 28 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
  }

  function ciclista(ctx, x, y, ang, r, pedal) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-ang);
    var rd = r; // raio da roda
    var tras = -rd * 1.25, frente = rd * 1.25;
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(0, 4, rd * 2.4, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // rodas
    ctx.strokeStyle = '#111'; ctx.lineWidth = 3.2;
    [tras, frente].forEach(function (wx) {
      ctx.beginPath(); ctx.arc(wx, -rd, rd, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.strokeStyle = 'rgba(40,40,40,.6)'; ctx.lineWidth = 1;
      for (var i = 0; i < 4; i++) {
        var aa = pedal * 1.6 + (i * Math.PI) / 4;
        ctx.beginPath(); ctx.moveTo(wx + Math.cos(aa) * rd, -rd + Math.sin(aa) * rd); ctx.lineTo(wx - Math.cos(aa) * rd, -rd - Math.sin(aa) * rd); ctx.stroke();
      }
      ctx.restore();
    });
    // quadro
    var pedaleiro = { x: 0, y: -rd * 0.95 };
    var selim = { x: -rd * 0.35, y: -rd * 2.15 };
    var guiador = { x: rd * 0.95, y: -rd * 2.2 };
    ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tras, -rd); ctx.lineTo(pedaleiro.x, pedaleiro.y); ctx.lineTo(selim.x, selim.y + 4); ctx.lineTo(tras, -rd);
    ctx.moveTo(pedaleiro.x, pedaleiro.y); ctx.lineTo(guiador.x - 4, guiador.y + 6); ctx.lineTo(selim.x + 2, selim.y + 6);
    ctx.moveTo(guiador.x - 4, guiador.y + 6); ctx.lineTo(frente, -rd);
    ctx.stroke();
    ctx.strokeStyle = '#222'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(selim.x - 6, selim.y); ctx.lineTo(selim.x + 6, selim.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(guiador.x - 4, guiador.y + 4); ctx.lineTo(guiador.x + 4, guiador.y); ctx.lineTo(guiador.x + 6, guiador.y + 6); ctx.stroke();

    // corpo
    var anca = { x: selim.x, y: selim.y - 3 };
    var ombro = { x: rd * 0.55, y: -rd * 3.2 };
    var coxa = rd * 1.05, perna = rd * 1.05;
    function pernaEm(fase, cor) {
      var pe = { x: pedaleiro.x + Math.cos(fase) * rd * 0.42, y: pedaleiro.y + Math.sin(fase) * rd * 0.42 };
      var dx = pe.x - anca.x, dy = pe.y - anca.y;
      var dist = Math.min(coxa + perna - 0.1, Math.hypot(dx, dy));
      var base = Math.atan2(dy, dx);
      var abre = Math.acos(Math.max(-1, Math.min(1, (coxa * coxa + dist * dist - perna * perna) / (2 * coxa * dist))));
      var joelho = { x: anca.x + Math.cos(base - abre) * coxa, y: anca.y + Math.sin(base - abre) * coxa };
      ctx.strokeStyle = cor; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(anca.x, anca.y); ctx.lineTo(joelho.x, joelho.y); ctx.lineTo(pe.x, pe.y); ctx.stroke();
      ctx.strokeStyle = '#555'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pedaleiro.x, pedaleiro.y); ctx.lineTo(pe.x, pe.y); ctx.stroke();
    }
    pernaEm(pedal + Math.PI, '#1d3557');
    // tronco e braço
    ctx.strokeStyle = '#e63946'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(anca.x, anca.y); ctx.lineTo(ombro.x, ombro.y); ctx.stroke();
    ctx.strokeStyle = '#f1c7a0'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(ombro.x, ombro.y); ctx.lineTo(guiador.x - 2, guiador.y - rd * 0.35); ctx.lineTo(guiador.x + 3, guiador.y + 1); ctx.stroke();
    pernaEm(pedal, '#264b7a');
    // cabeça e capacete
    ctx.fillStyle = '#f1c7a0';
    ctx.beginPath(); ctx.arc(ombro.x + rd * 0.32, ombro.y - rd * 0.42, rd * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(ombro.x + rd * 0.28, ombro.y - rd * 0.5, rd * 0.33, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Perfil completo do circuito, com a parte feita mais clara e um marcador na posição atual.
  function desenharPerfil(canvas, p, distancia, opcoes) {
    var a = ajustar(canvas);
    var ctx = a.ctx, W = a.w, H = a.h;
    if (!W || !H) return;
    opcoes = opcoes || {};
    ctx.clearRect(0, 0, W, H);
    var fim = p.volta || p.distancia;
    var inicio = 0;
    if (distancia != null && p.circular) distancia = C.naVolta(p, distancia);
    if (opcoes.fim && opcoes.fim < fim) fim = opcoes.fim;
    if (p.info.livre) { inicio = Math.max(0, distancia - 2500); fim = inicio + 5000; }
    var amin = 1e9, amax = -1e9;
    for (var m = inicio; m <= fim; m += p.passo) {
      var al = C.altitudeEm(p, m);
      amin = Math.min(amin, al); amax = Math.max(amax, al);
    }
    if (amax - amin < 20) { var meio = (amax + amin) / 2; amin = meio - 10; amax = meio + 10; }
    var mt = opcoes.margemTopo == null ? 6 : opcoes.margemTopo;
    function X(m) { return ((m - inicio) / (fim - inicio)) * W; }
    function Y(al) { return H - 3 - ((al - amin) / (amax - amin)) * (H - mt - 3); }
    var passoPx = Math.max(1, Math.floor(W / 300));
    for (var px = 0; px < W; px += passoPx) {
      var mm = inicio + (px / W) * (fim - inicio);
      var g = C.inclinacaoEm(p, mm);
      ctx.fillStyle = C.corInclinacao(g);
      ctx.globalAlpha = distancia != null && mm > distancia ? 0.45 : 1;
      var yv = Y(C.altitudeEm(p, mm));
      ctx.fillRect(px, yv, passoPx + 0.5, H - yv);
    }
    ctx.globalAlpha = 1;
    if (opcoes.contorno) {
      // contorno: uma sombra escura fina e uma linha clara por cima, para o perfil se destacar da imagem de fundo
      var linha = function (cor, largura, dy) {
        ctx.beginPath();
        for (var q = 0; q <= W; q += 2) { var yy = Y(C.altitudeEm(p, inicio + (q / W) * (fim - inicio))) + dy; if (q) ctx.lineTo(q, yy); else ctx.moveTo(q, yy); }
        ctx.strokeStyle = cor; ctx.lineWidth = largura; ctx.lineJoin = 'round'; ctx.stroke();
      };
      linha('rgba(8, 12, 22, .55)', 3.5, 0.5);
      linha('rgba(255, 255, 255, .9)', 1.4, 0);
    }
    if (opcoes.meta != null) {
      // onde fica a meta escolhida: linha axadrezada
      var xm = X(opcoes.meta);
      for (var yq = 0; yq < H; yq += 4) { ctx.fillStyle = (yq / 4) % 2 ? '#111' : '#fff'; ctx.fillRect(xm - 1.5, yq, 3, 4); }
    }
    if (distancia != null) {
      var x = X(distancia);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 1, 0, 2, H);
      ctx.beginPath(); ctx.arc(x, Y(C.altitudeEm(p, distancia)), 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  raiz.Cena = { desenharCena: desenharCena, desenharPerfil: desenharPerfil };
})(window.Pedalada = window.Pedalada || {});
