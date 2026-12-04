// Postais dos circuitos: uma pequena ilustração de cada lugar, desenhada em SVG (sem imagens externas).
(function (P) {
  'use strict';
  var n = 0;
  function ceu(id, c) {
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".62" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient>'
      + '<radialGradient id="' + id + 's"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff7d6" stop-opacity=".95"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs>'
      + '<rect width="320" height="120" fill="url(#' + id + ')"/>';
  }
  function sol(id, x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="url(#' + id + 's)"/>'; }
  function nuvem(x, y, s, o) { return '<g fill="#fff" opacity="' + (o || 0.8) + '" transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><ellipse cx="0" cy="0" rx="20" ry="6"/><ellipse cx="-8" cy="-4" rx="9" ry="6"/><ellipse cx="6" cy="-5" rx="11" ry="7"/></g>'; }
  function casa(x, y, s, barra) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-9" y="-9" width="18" height="9" fill="#f6f1e4"/><rect x="-9" y="-2.2" width="18" height="2.2" fill="' + barra + '"/><path d="M-11 -9 L0 -16 L11 -9 Z" fill="#c8623a"/><rect x="-2" y="-6" width="3.4" height="6" fill="' + barra + '"/><rect x="4" y="-7" width="3" height="3" fill="#2f4f6f"/><rect x="5" y="-17" width="2.4" height="5" fill="#f6f1e4"/></g>';
  }
  function arvore(x, y, s, cor) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-1" y="-8" width="2" height="8" fill="#4d3828"/><ellipse cx="0" cy="-12" rx="8" ry="6" fill="' + cor + '"/><ellipse cx="-3" cy="-14" rx="5" ry="4" fill="#fff" opacity=".12"/></g>'; }
  function cipreste(x, y, s) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0 0 C-4 -6 -3 -20 0 -27 C3 -20 4 -6 0 0Z" fill="#1f4d30"/>'; }
  function palmeira(x, y, s) {
    var f = '';
    [-70, -35, -5, 25, 60, 95, -105].forEach(function (a) { f += '<path transform="rotate(' + a + ')" d="M0 0 Q9 -5 17 2 Q9 -1 0 0Z" fill="#2f7d32"/>'; });
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="M-1.2 0 Q1 -14 0 -27 L2 -27 Q3 -14 1.4 0Z" fill="#7a5f45"/><g transform="translate(1 -27)">' + f + '</g></g>';
  }
  function pinheiroManso(x, y, s) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="M-1 0 L-.4 -17 L.8 -17 L1.2 0Z" fill="#5b4331"/><ellipse cx="0" cy="-19" rx="11" ry="4.5" fill="#2f6a34"/></g>'; }
  function farol(x, y, s, risca) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="M-3.4 0 L-2.2 -24 L2.2 -24 L3.4 0Z" fill="#fff"/><rect x="-2.9" y="-15" width="5.8" height="5" fill="' + risca + '"/><rect x="-3.2" y="-26" width="6.4" height="2" fill="#333"/><rect x="-1.8" y="-30" width="3.6" height="4" fill="#ffe9a0"/><path d="M-2.8 -30 L0 -34 L2.8 -30Z" fill="#c5302a"/><path d="M1.8 -28 L34 -34 L34 -22Z" fill="#fff6c8" opacity=".35"/></g>';
  }
  function estrada(d) { return '<path d="' + d + '" fill="none" stroke="#3a3d44" stroke-width="5" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="#fff" stroke-width=".8" stroke-dasharray="5 5" opacity=".8"/>'; }
  var CENAS = {
    alentejo: function (id) {
      return ceu(id, ['#3f7fe0', '#ffb469', '#ffe0a0']) + sol(id, 248, 46, 30)
        + '<path d="M0 78 Q80 60 170 74 T320 66 V120 H0Z" fill="#d9a441"/><path d="M0 90 Q90 72 190 88 T320 82 V120 H0Z" fill="#c98f2e"/>'
        + '<g opacity=".5" stroke="#b07a20" stroke-width=".8">' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<path d="M0 ' + (96 + i * 5) + ' Q160 ' + (86 + i * 5) + ' 320 ' + (94 + i * 5) + '" fill="none"/>'; }).join('') + '</g>'
        + '<g transform="translate(70 82) scale(1.5)"><path d="M-1.4 0 L-.8 -9 L1.2 -9 L1.6 0Z" fill="#8a3b22"/><ellipse cx="0" cy="-13" rx="13" ry="6" fill="#44662f"/><ellipse cx="6" cy="-11" rx="7" ry="4" fill="#3a5a29"/></g>'
        + cipreste(214, 84, 0.9) + cipreste(224, 85, 1.1) + casa(250, 86, 1.25, '#2a62b8') + arvore(292, 88, 0.9, '#55772f');
    },
    marginal: function (id) {
      return ceu(id, ['#3a4fc8', '#ff8a6a', '#ffd08a']) + sol(id, 96, 62, 34)
        + '<rect y="66" width="320" height="54" fill="#2f6fb0"/><rect y="66" width="320" height="54" fill="#ff9a6a" opacity=".22"/>'
        + '<g stroke="#fff" stroke-width="1" opacity=".55"><path d="M60 74 H132"/><path d="M76 82 H118"/><path d="M40 92 H96"/></g>'
        + '<path d="M150 120 Q190 92 320 84 V120Z" fill="#e7d9b8"/>' + estrada('M170 122 Q220 96 322 90')
        + farol(196, 88, 1.0, '#2a62b8') + palmeira(236, 92, 1.1) + palmeira(262, 90, 1.3) + palmeira(296, 88, 1.5)
        + '<path d="M0 66 L24 58 L46 63 L60 66Z" fill="#6a5a8a" opacity=".7"/>';
    },
    vicentina: function (id) {
      return ceu(id, ['#1f63d6', '#7fc4ff', '#ffe6b0']) + sol(id, 60, 30, 24) + nuvem(150, 24, 0.9) + nuvem(250, 40, 0.6, 0.6)
        + '<rect y="70" width="320" height="50" fill="#1f86b8"/><rect y="70" width="320" height="8" fill="#7fd6e8" opacity=".5"/>'
        + '<path d="M320 44 L250 46 L226 52 L214 80 L204 120 H320Z" fill="#d9a05a"/><path d="M320 44 L250 46 L226 52 L232 58 L320 56Z" fill="#7da348"/><path d="M226 52 L214 80 L204 120 L224 120 L232 80 L236 58Z" fill="#b87f3e"/>'
        + '<path d="M150 62 L190 60 L198 68 L192 96 L140 96 L138 74Z" fill="#c9924f"/><path d="M150 62 L190 60 L198 68 L142 70Z" fill="#86a84a"/>'
        + '<path d="M132 98 Q150 92 168 98 T204 98" fill="none" stroke="#fff" stroke-width="2" opacity=".85"/><path d="M196 114 Q206 108 216 114" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>'
        + farol(282, 47, 0.8, '#d8322a') + casa(258, 49, 0.6, '#2a62b8');
    },
    setecidades: function (id) {
      return ceu(id, ['#1c6fe0', '#6ec0ff', '#d9f4ff']) + nuvem(70, 22, 1.0) + nuvem(240, 30, 0.8, 0.7)
        + '<path d="M0 60 Q40 34 90 46 Q150 26 210 42 Q270 30 320 52 V120 H0Z" fill="#3f8a50"/>'
        + '<path d="M0 78 Q60 58 130 66 Q200 56 320 74 V120 H0Z" fill="#2f7340"/>'
        + '<ellipse cx="116" cy="86" rx="64" ry="13" fill="#2f8fd8"/><ellipse cx="226" cy="90" rx="50" ry="11" fill="#3fae7a"/><rect x="176" y="80" width="5" height="16" fill="#d8d2c2"/>'
        + '<path d="M0 104 Q80 92 160 104 T320 100 V120 H0Z" fill="#2a6638"/>'
        + [[30, 106, '#8fa8ff'], [48, 110, '#c9a0ff'], [70, 106, '#8fc7ff'], [250, 108, '#c9a0ff'], [274, 104, '#8fa8ff'], [296, 109, '#9fd0ff']].map(function (h) { return '<circle cx="' + h[0] + '" cy="' + h[1] + '" r="5.5" fill="' + h[2] + '"/><circle cx="' + (h[0] - 2) + '" cy="' + (h[1] - 2) + '" r="2" fill="#fff" opacity=".5"/>'; }).join('');
    },
    faial: function (id) {
      return ceu(id, ['#1257cf', '#58b4ff', '#fff0c2']) + sol(id, 262, 34, 24)
        + '<path d="M70 70 Q120 66 150 30 Q158 22 166 30 Q196 66 250 70Z" fill="#5a6f9a"/><path d="M144 38 Q158 22 172 38 Q164 34 158 37 Q152 33 144 38Z" fill="#fff" opacity=".9"/>' + nuvem(150, 52, 1.3, 0.75)
        + '<rect y="70" width="320" height="50" fill="#1b6fb8"/><path d="M0 120 V92 Q60 80 130 96 Q170 104 200 120Z" fill="#3f8a50"/>'
        + '<g transform="translate(64 92)"><path d="M-6 0 L-4 -14 L4 -14 L6 0Z" fill="#f6f1e4"/><path d="M-5 -14 L0 -21 L5 -14Z" fill="#c5302a"/><g stroke="#7a2a20" stroke-width="1.6"><path d="M0 -15 L-13 -24"/><path d="M0 -15 L13 -24"/><path d="M0 -15 L-11 -4"/><path d="M0 -15 L11 -4"/></g></g>'
        + [[104, 98], [118, 102], [26, 100], [136, 108]].map(function (h) { return '<circle cx="' + h[0] + '" cy="' + h[1] + '" r="5" fill="#7fa8ff"/>'; }).join('')
        + '<g transform="translate(246 96)"><path d="M-12 0 Q0 6 12 0 L9 5 H-9Z" fill="#fff"/><path d="M0 -1 V-16 L9 -3Z" fill="#fff"/></g>';
    },
    campo: function (id) {
      return ceu(id, ['#1e73e6', '#74c6ff', '#e8f7c8']) + sol(id, 250, 30, 24) + nuvem(90, 26, 1.0) + nuvem(190, 44, 0.6, 0.6)
        + '<path d="M0 70 Q70 48 150 64 T320 56 V120 H0Z" fill="#7fbf55"/><path d="M0 86 Q90 66 180 84 T320 78 V120 H0Z" fill="#5fa644"/>'
        + '<path d="M120 84 L180 76 L210 90 L150 100Z" fill="#e3c95a" opacity=".85"/><path d="M20 96 L80 88 L100 100 L40 110Z" fill="#8fd060" opacity=".8"/>'
        + estrada('M-4 118 Q110 96 200 100 T324 86')
        + '<g transform="translate(248 80)"><rect x="-7" y="-12" width="14" height="12" fill="#f6f1e4"/><path d="M-8 -12 L0 -19 L8 -12Z" fill="#c8623a"/><rect x="5" y="-24" width="6" height="24" fill="#f6f1e4"/><path d="M4 -24 L8 -31 L12 -24Z" fill="#c8623a"/><rect x="-1.5" y="-6" width="3" height="6" fill="#5a3a22"/></g>'
        + arvore(60, 84, 1.0, '#3d7a2e') + arvore(84, 86, 0.8, '#356f2a') + arvore(290, 82, 1.1, '#3d7a2e');
    },
    douro: function (id) {
      var soc = '';
      for (var i = 0; i < 6; i++) soc += '<path d="M0 ' + (52 + i * 9) + ' Q70 ' + (40 + i * 10) + ' 150 ' + (70 + i * 8) + '" fill="none" stroke="#5c7a2a" stroke-width="2.2" opacity=".9"/><path d="M320 ' + (46 + i * 9) + ' Q250 ' + (40 + i * 10) + ' 186 ' + (72 + i * 8) + '" fill="none" stroke="#a8542a" stroke-width="2.2" opacity=".85"/>';
      return ceu(id, ['#2a66cc', '#ffb070', '#ffe2b0']) + sol(id, 168, 44, 28)
        + '<path d="M0 40 Q60 26 120 50 Q150 66 160 120 H0Z" fill="#8a9a3a"/><path d="M320 34 Q250 24 200 52 Q176 70 176 120 H320Z" fill="#c9843a"/>' + soc
        + '<path d="M150 62 Q176 70 170 86 Q160 104 196 120 H120 Q150 100 148 84 Q146 72 150 62Z" fill="#4f9ac8"/><path d="M156 70 Q168 76 164 86" fill="none" stroke="#fff" stroke-width="1" opacity=".6"/>'
        + casa(66, 60, 0.7, '#e0b23a') + '<g transform="translate(176 104)"><path d="M-12 0 Q0 5 14 0 L16 -3 H-10Z" fill="#3a2a1a"/><path d="M0 -3 V-14 L8 -4Z" fill="#f6f1e4"/></g>';
    },
    sintra: function (id) {
      return ceu(id, ['#2a7fc8', '#9fe0d8', '#fff2c0']) + sol(id, 70, 34, 24) + nuvem(250, 26, 0.9, 0.7)
        + '<path d="M0 84 Q60 60 120 56 Q160 40 200 54 Q270 60 320 82 V120 H0Z" fill="#2f6a3c"/>'
        + '<g transform="translate(160 50)"><rect x="-26" y="-12" width="30" height="14" fill="#e8b830"/><rect x="-34" y="-20" width="12" height="22" fill="#c0392b"/><path d="M-34 -20 Q-28 -30 -22 -20Z" fill="#d9a520"/><rect x="2" y="-22" width="9" height="24" fill="#e8b830"/><path d="M2 -22 Q6.500 -31 11 -22Z" fill="#f2ead8"/><rect x="12" y="-10" width="16" height="12" fill="#c0392b"/><rect x="-10" y="-26" width="5" height="16" fill="#dcd3c0"/><path d="M-11 -26 L-7.500 -33 L-4 -26Z" fill="#7a4fa0"/>'
        + [-24, -18, -12, -6, 14, 20, 26].map(function (x) { return '<rect x="' + x + '" y="' + (x > 10 ? -12.5 : -14.5) + '" width="3" height="2.5" fill="' + (x > 10 ? '#c0392b' : '#e8b830') + '"/>'; }).join('') + '</g>'
        + '<path d="M0 96 Q80 74 160 88 T320 86 V120 H0Z" fill="#245a32"/>'
        + [20, 46, 74, 104, 220, 250, 282, 306].map(function (x, i) { return '<path d="M' + x + ' ' + (104 - (i % 3) * 3) + ' l-7 0 l7 -22 l7 22Z" fill="' + (i % 2 ? '#1d4f33' : '#215637') + '"/>'; }).join('');
    },
    viana: function (id) {
      // o monte com a basílica de Santa Luzia, a ponte Eiffel sobre o Lima e o casario branco de telha
      var casas = '';
      for (var i = 0; i < 8; i++) { var x = 150 + i * 21, h = 16 + ((i * 5) % 3) * 5, y = 92 - h; casas += '<rect x="' + x + '" y="' + y + '" width="20" height="' + h + '" fill="' + (i % 3 ? '#f4f1e8' : '#efe2bb') + '"/><path d="M' + (x - 1) + ' ' + y + ' L' + (x + 10) + ' ' + (y - 6) + ' L' + (x + 21) + ' ' + y + 'Z" fill="#b5532f"/><rect x="' + (x + 4) + '" y="' + (y + 5) + '" width="4" height="5" fill="#34465a"/><rect x="' + (x + 12) + '" y="' + (y + 5) + '" width="4" height="5" fill="#34465a"/>'; }
      return ceu(id, ['#2a66cc', '#8fc4f0', '#ffe2b0']) + sol(id, 60, 30, 22) + nuvem(250, 20, 0.9, 0.7)
        + '<path d="M120 92 Q170 30 230 26 Q290 30 320 60 V92Z" fill="#4f7a3c"/>'
        + '<g transform="translate(232 27)" fill="#b3ab99"><rect x="-13" y="-12" width="26" height="14"/><rect x="-17" y="-16" width="6" height="18"/><rect x="11" y="-16" width="6" height="18"/><path d="M-8 -12 a8 9 0 0 1 16 0Z" fill="#8f8b80"/><path d="M-17 -16 a3 3 0 0 1 6 0Z M11 -16 a3 3 0 0 1 6 0Z" fill="#8f8b80"/><rect x="-1" y="-25" width="2" height="5" fill="#8f8b80"/><circle cx="0" cy="-5" r="3" fill="#2c4a78"/></g>'
        + casas
        + '<g fill="none" stroke="#8f989e"><path d="M-4 74 H150 M-4 82 H150" stroke-width="2"/>' + [0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120, 128, 136, 144].map(function (x) { return '<path d="M' + x + ' 74 l8 8 M' + (x + 8) + ' 74 l-8 8" stroke-width=".7"/>'; }).join('') + '</g>'
        + [30, 80, 130].map(function (x) { return '<rect x="' + (x - 3) + '" y="83" width="6" height="12" fill="#8a8474"/>'; }).join('')
        + '<rect y="92" width="320" height="28" fill="#3f7fa8"/><path d="M0 98 H320 M0 106 H320" stroke="#fff" stroke-width=".7" opacity=".35"/>';
    },
    porto: function (id) {
      var casas = '';
      var cores = ['#e9c46a', '#f4f1ea', '#d98a5a', '#9db7c9', '#c8553d', '#f2e8d2', '#b5c8a0', '#e7b7a0', '#f0d9a0'];
      for (var i = 0; i < 9; i++) {
        var x = 150 + i * 19, h = 26 + ((i * 7) % 4) * 6, y = 92 - h;
        casas += '<rect x="' + x + '" y="' + y + '" width="18" height="' + h + '" fill="' + cores[i] + '"/><path d="M' + (x - 1) + ' ' + y + ' L' + (x + 9) + ' ' + (y - 6) + ' L' + (x + 19) + ' ' + y + 'Z" fill="#b5532f"/>';
        for (var j = 0; j < Math.floor(h / 9); j++) casas += '<rect x="' + (x + 3) + '" y="' + (y + 4 + j * 9) + '" width="4" height="5" fill="#34465a"/><rect x="' + (x + 11) + '" y="' + (y + 4 + j * 9) + '" width="4" height="5" fill="#34465a"/>';
      }
      return ceu(id, ['#2a66cc', '#8fc4f0', '#ffe9c0']) + sol(id, 250, 30, 22) + nuvem(70, 22, 0.9, 0.7)
        + '<path d="M0 70 Q40 52 90 60 Q130 64 150 78 V120 H0Z" fill="#7d8a5c"/>'
        + '<g fill="none" stroke="#3c4348" stroke-linecap="round"><path d="M-4 40 H150" stroke-width="3.2"/><path d="M6 92 Q70 0 140 92" stroke-width="2.6"/><path d="M-4 86 H150" stroke-width="2"/>'
        + [22, 38, 54, 70, 86, 102, 118].map(function (x) { return '<path d="M' + x + ' 40 V' + (92 - 46 * Math.sin((x - 6) / 134 * Math.PI)).toFixed(1) + '" stroke-width="1"/>'; }).join('') + '</g>'
        + casas + '<rect y="92" width="320" height="28" fill="#3f7fa8"/><path d="M0 98 H320 M0 106 H320" stroke="#fff" stroke-width=".7" opacity=".35"/>'
        + '<g transform="translate(96 102)"><path d="M-16 0 Q0 6 18 0 L21 -4 H-13Z" fill="#3a2a1a"/><path d="M0 -4 V-18 L10 -6Z" fill="#f6f1e4"/></g>';
    },
    lisboa: function (id) {
      var jan = '';
      [[20, 0], [196, 0]].forEach(function (b) {
        for (var i = 0; i < 6; i++) for (var j = 0; j < 3; j++) jan += '<rect x="' + (b[0] + 8 + i * 17) + '" y="' + (46 + j * 13) + '" width="6" height="8" fill="#3a4a5c"/>';
        for (var a = 0; a < 6; a++) jan += '<path d="M' + (b[0] + 5 + a * 17) + ' 104 V94 a6 6 0 0 1 12 0 V104Z" fill="#4a3a2a"/>';
      });
      return ceu(id, ['#2f78d8', '#9fd0ff', '#fff0c8']) + sol(id, 60, 26, 20) + nuvem(260, 20, 0.9, 0.7)
        + '<rect x="20" y="40" width="104" height="64" fill="#f3d67a"/><rect x="196" y="40" width="104" height="64" fill="#f3d67a"/><rect x="16" y="36" width="112" height="5" fill="#b5532f"/><rect x="192" y="36" width="112" height="5" fill="#b5532f"/>' + jan
        + '<g fill="#efe6d2"><rect x="124" y="46" width="18" height="58"/><rect x="178" y="46" width="18" height="58"/><rect x="120" y="34" width="80" height="14"/><rect x="134" y="20" width="52" height="14"/><rect x="150" y="8" width="20" height="12"/></g>'
        + '<path d="M142 104 V70 a18 18 0 0 1 36 0 V104Z" fill="#9fd0ff"/><circle cx="160" cy="27" r="4" fill="#fff" stroke="#8a8272" stroke-width="1"/>'
        + '<rect y="104" width="320" height="16" fill="#e9e4d8"/><path d="M0 110 Q20 106 40 110 T80 110 T120 110 T160 110 T200 110 T240 110 T280 110 T320 110" fill="none" stroke="#3a3a3a" stroke-width="1.6"/>'
        + '<g transform="translate(232 96)"><rect x="-20" y="-14" width="40" height="18" rx="2" fill="#f2c21a"/><rect x="-20" y="-14" width="40" height="7" fill="#f6f2e4"/>' + [-16, -8, 0, 8].map(function (x) { return '<rect x="' + x + '" y="-12" width="6" height="5" fill="#3a4a5c"/>'; }).join('') + '<circle cx="-11" cy="5" r="2.5" fill="#333"/><circle cx="11" cy="5" r="2.5" fill="#333"/></g>';
    },
    estrela: function (id) {
      return ceu(id, ['#1450c8', '#6aa8ff', '#ffd8b0']) + sol(id, 250, 40, 24)
        + '<path d="M0 84 L50 52 L84 66 L130 30 L176 62 L214 44 L262 70 L320 54 V120 H0Z" fill="#8d8679"/>'
        + '<path d="M130 30 L112 46 L122 44 L130 52 L140 42 L152 48Z" fill="#fff"/><path d="M214 44 L202 54 L212 52 L220 58 L228 52Z" fill="#fff"/><path d="M50 52 L40 60 L50 58 L58 62Z" fill="#fff"/>'
        + '<g transform="translate(130 30)"><rect x="-2" y="-9" width="4" height="9" fill="#6f695e"/><circle cx="-8" cy="-3" r="4" fill="#f2efe8"/><circle cx="9" cy="-2" r="3.2" fill="#f2efe8"/></g>'
        + '<path d="M0 100 Q90 80 180 96 T320 90 V120 H0Z" fill="#6f7a52"/>' + estrada('M-4 116 Q60 104 90 108 Q140 114 150 100 Q160 88 210 96 T324 88')
        + [[30, 100], [250, 98], [286, 104]].map(function (r) { return '<ellipse cx="' + r[0] + '" cy="' + r[1] + '" rx="9" ry="5" fill="#a8a193"/>'; }).join('');
    },
    madeira: function (id) {
      return ceu(id, ['#2a3fb8', '#ff7a8a', '#ffc070']) + sol(id, 220, 52, 32)
        + '<path d="M0 78 L40 44 L62 58 L100 22 L128 50 L150 40 L176 72 L200 60 L230 84 V120 H0Z" fill="#3a3550"/><path d="M100 22 L128 50 L150 40 L176 72 L150 76 L120 60Z" fill="#5a4a6a"/>'
        + '<path d="M100 22 L92 34 L100 31 L108 36Z" fill="#ffb08a" opacity=".8"/>'
        + '<g fill="#fff"><ellipse cx="60" cy="92" rx="70" ry="12" opacity=".95"/><ellipse cx="170" cy="96" rx="80" ry="13" opacity=".92"/><ellipse cx="280" cy="90" rx="70" ry="12" opacity=".9"/><ellipse cx="120" cy="84" rx="40" ry="8" opacity=".8"/><ellipse cx="250" cy="80" rx="46" ry="7" opacity=".7"/><rect y="96" width="320" height="24" opacity=".95"/></g>'
        + '<g fill="#ffb08a" opacity=".35"><ellipse cx="200" cy="86" rx="70" ry="6"/><ellipse cx="90" cy="100" rx="60" ry="5"/></g>';
    },
  };
  CENAS.mar = CENAS.marginal; CENAS.falesia = CENAS.vicentina; CENAS.acores = CENAS.setecidades; CENAS.floresta = CENAS.sintra; CENAS.monsanto = CENAS.sintra; CENAS.serra = CENAS.estrela;
  CENAS.geres = CENAS.sintra; CENAS.arrabida = CENAS.vicentina; CENAS.montado = CENAS.alentejo; CENAS.levadas = CENAS.madeira;
  P.Postais = {
    svg: function (cenario) {
      var f = CENAS[cenario] || CENAS.campo;
      return '<svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + f('pc' + (n++)) + '</svg>';
    },
  };
})(window.Pedalada = window.Pedalada || {});
