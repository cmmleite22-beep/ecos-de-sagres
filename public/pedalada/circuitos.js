// Circuitos (perfis de altimetria) e física da estrada virtual.
(function (raiz) {
  'use strict';

  // Cada circuito é uma lista de troços [quilómetros, inclinação em %].
  // Os perfis são aproximados (inspirados nos percursos reais), não traçados de GPS.
  var LISTA = [
    {
      id: 'alentejo', km: 60, voltas: 2, nome: 'Planície Alentejana', local: 'Évora a Monsaraz', dificuldade: 1,
      descricao: 'Duas voltas longas entre searas douradas e sobreiros. Fácil, mas comprido.',
      cenario: 'alentejo', alturaInicial: 250, curvas: 0.4,
      trocos: [[2, 0.5], [1.5, 2], [1, -1.5], [2, 0.5], [0.8, 3.5], [1.2, -2.5], [2.5, 0.5], [0.6, 4], [0.8, -3], [2, 1], [1, -1], [0.5, 4.5], [1, -3], [2, 0], [1.5, 1.5], [1.4, -2.5]],
    },
    {
      id: 'marginal', km: 40, voltas: 2, nome: 'Marginal de Lisboa a Cascais', local: 'Lisboa', dificuldade: 1,
      descricao: 'Ida e volta junto ao mar, plano para rolar depressa.',
      cenario: 'marginal', alturaInicial: 5, marEsquerda: 1e9, curvas: 0.6,
      trocos: [[2, 0.3], [0.5, 2.5], [0.6, -2], [2, 0.3], [0.4, 3.5], [0.5, -2.8], [1.5, 0.5], [0.8, 1.8], [0.8, -1.8], [2, 0.2], [0.3, 4], [0.4, -3], [1.5, 0.3], [0.7, 2], [1, -2], [1.5, 0]],
    },
    {
      id: 'vicentina', km: 25, nome: 'Costa Vicentina', local: 'Aljezur, Algarve', dificuldade: 2,
      descricao: 'Falésias sobre o Atlântico, com um sobe e desce suave.',
      cenario: 'vicentina', alturaInicial: 60, marEsquerda: 1e9, curvas: 0.9,
      trocos: [[1.5, 1], [1, 3.5], [0.8, -2.5], [0.6, 5], [1.2, -3.5], [1.5, 1.5], [0.8, 6], [0.5, 1], [1.2, -4.5], [1, 2], [0.4, 7], [0.9, -4], [1.5, 0.5], [1, -1.5]],
    },
    {
      id: 'sete-cidades', km: 32, nome: 'Lagoa das Sete Cidades', local: 'São Miguel, Açores', dificuldade: 2,
      descricao: 'Ao longo da costa, subida à Vista do Rei e descida pelas lagoas Azul e Verde.',
      cenario: 'setecidades', alturaInicial: 40, curvas: 1.2, marEsquerda: 0.12,
      lagos: [{ f: 0.38, lat: 330, raio: 230, cor: '#2a6fb0' }, { f: 0.43, lat: 360, raio: 200, cor: '#2f8a6a' }],
      trocos: [[1.5, 1], [1.5, 4.5], [0.6, -1.5], [1.5, 6.5], [0.8, 2], [1.2, 8], [0.5, -2], [0.8, 5], [1, -3], [1.5, -6.5], [0.6, 2.5], [1.5, -5.5], [1, -1.5], [1.5, 1], [1, -2]],
    },
    {
      id: 'faial', km: 45, nome: 'Volta ao Faial', local: 'Faial, Açores', dificuldade: 2,
      descricao: 'Sobe e desce constante à beira-mar, com vista para o Pico.',
      cenario: 'faial', alturaInicial: 20, marEsquerda: 1e9, curvas: 1,
      trocos: [[1.5, 1.5], [1, 5], [1.2, -3.5], [0.6, 7], [1, -5], [2, 1.5], [1.2, 6], [0.4, -1], [0.8, 4], [2, -4.5], [1.5, 0.5], [0.5, 8], [1, -3], [1, 3], [1.5, -4], [1.5, 0]],
    },
    {
      id: 'intervalos', km: 12, voltas: 3, nome: 'Rampas curtas', local: 'Treino no campo', dificuldade: 2,
      descricao: '3 voltas a um circuito com 4 rampas curtas de 7 a 9 % e descidas para recuperar entre elas.',
      cenario: 'campo', alturaInicial: 100,
      trocos: [[0.8, 0.5], [0.4, 7], [0.5, -2.5], [0.3, 4], [0.4, 7], [0.6, -2.5], [0.25, 9], [0.5, -1], [0.4, 7], [0.8, -2.5]],
    },
    {
      id: 'douro', km: 35, nome: 'Vale do Douro', local: 'Pinhão, Douro', dificuldade: 3,
      descricao: 'Junto ao rio e depois a subir pelos socalcos das vinhas.',
      cenario: 'douro', alturaInicial: 80, nivelAgua: 70, marEsquerda: 0.1, curvas: 1.5,
      aguas: [{ f: 0.27 }, { f: 0.66, cascata: true }],
      trocos: [[2.5, 0.5], [0.8, 3], [0.6, -1.5], [1.5, 6], [0.5, 2], [1.2, 7.5], [0.8, -3], [1, 5], [0.4, 9], [1.2, -4], [0.8, 1.5], [1.5, -6], [0.6, 2], [1.5, -4.5], [1, -0.5]],
    },
    {
      id: 'sintra', km: 21, voltas: 3, nome: 'Serra de Sintra', local: 'Sintra', dificuldade: 3,
      descricao: '3 voltas pela floresta cerrada, com curvas apertadas junto ao Palácio da Pena.',
      cenario: 'sintra', alturaInicial: 200, curvas: 2.2,
      aguas: [{ f: 0.2, cascata: true }, { f: 0.62 }],
      trocos: [[1, 2.5], [1, 7], [0.5, -2], [0.6, 9], [0.8, 4], [0.4, -4], [0.7, 10], [0.6, 5], [1, -6], [0.4, 6], [0.8, -8], [0.5, 3], [1, -5], [0.8, -1.5], [0.5, 1]],
    },
    {
      id: 'monsanto', km: 14, voltas: 2, nome: 'Trilhos da Serra da Lousã', local: 'Lousã · BTT', dificuldade: 3, btt: true,
      descricao: '2 voltas na serra: singletracks e estradões, pedra, raízes e gravilha, pontes de madeira sobre ribeiras e um troço junto à falésia.',
      cenario: 'monsanto', alturaInicial: 420, curvas: 3,
      // no BTT cada troço tem também o piso (ver PISOS); as pontes de madeira ficam onde passam as ribeiras
      // (o 4.º elemento põe uma ribeira a meio do troço, com a ponte de madeira)
      trocos: [[0.45, 1, 'estradao'], [0.35, -7, 'single'], [0.2, -1, 'single', 'riacho'], [0.3, 9, 'raizes'], [0.45, 7, 'estradao'], [0.3, 11, 'gravilha'], [0.3, 2, 'pedra'],
        [0.45, 1, 'falesia'], [0.45, -9, 'single'], [0.25, -1, 'single', 'ribeira'], [0.25, 12, 'raizes'], [0.3, 14, 'single'], [0.35, -10, 'pedra'], [0.5, -6, 'gravilha'], [0.5, -5, 'estradao']],
    },
    {
      id: 'geres', km: 16, voltas: 2, nome: 'Trilhos do Gerês', local: 'Peneda-Gerês · BTT', dificuldade: 3, btt: true,
      descricao: '2 voltas por carvalhais e granito, pela calçada romana da Geira, com ribeiras, pontes de madeira e um vau.',
      cenario: 'geres', alturaInicial: 620, curvas: 3,
      trocos: [[0.4, 1, 'estradao'], [0.35, 7, 'calcada'], [0.3, 9, 'calcada'], [0.25, -1, 'single', 'ribeira'], [0.3, 10, 'pedra'], [0.35, 4, 'single'], [0.3, -8, 'raizes'],
        [0.2, -1, 'single', 'vau'], [0.4, 8, 'estradao'], [0.3, 12, 'pedra'], [0.4, -6, 'single'], [0.2, -1, 'single', 'riacho'], [0.35, -7, 'calcada'], [0.4, -4, 'estradao']],
    },
    {
      id: 'arrabida', km: 14, voltas: 2, nome: 'Serra da Arrábida', local: 'Setúbal · BTT', dificuldade: 3, btt: true,
      descricao: '2 voltas por calcário e mato mediterrânico, com rampas secas e descidas de pedra sobre o mar.',
      cenario: 'arrabida', alturaInicial: 160, curvas: 3, marDireita: 0.6, nivelAgua: 0,
      trocos: [[0.4, 1, 'estradao'], [0.4, 8, 'gravilha'], [0.3, 12, 'pedra'], [0.45, 1.5, 'falesia'], [0.35, -9, 'single'], [0.3, -6, 'pedra'], [0.4, 1, 'estradao'],
        [0.3, 10, 'gravilha'], [0.35, 5, 'single'], [0.4, -10, 'pedra'], [0.45, -4, 'gravilha']],
    },
    {
      id: 'montado', km: 20, voltas: 2, nome: 'Montado Alentejano', local: 'Alentejo · BTT', dificuldade: 2, btt: true,
      descricao: '2 voltas rápidas entre sobreiros, por estradões de terra vermelha, com vaus nos ribeiros.',
      cenario: 'montado', alturaInicial: 220, curvas: 2,
      trocos: [[0.6, 1, 'estradao'], [0.4, 4, 'estradao'], [0.25, -1, 'single', 'vau'], [0.5, 3, 'single'], [0.4, -4, 'estradao'], [0.5, 1, 'gravilha'], [0.3, 6, 'single'],
        [0.3, -5, 'single'], [0.25, -0.5, 'estradao', 'vau'], [0.5, 2, 'estradao'], [0.4, -3, 'gravilha'], [0.5, 0, 'estradao']],
    },
    {
      id: 'levadas', km: 12, voltas: 2, nome: 'Levadas da Madeira', local: 'Madeira · BTT', dificuldade: 3, btt: true,
      descricao: '2 voltas ao lado das levadas, pela laurissilva e pelo nevoeiro, com raízes, pedra e pontes sobre as ribeiras.',
      cenario: 'levadas', alturaInicial: 880, curvas: 3.2,
      trocos: [[0.4, 0.5, 'levada'], [0.4, 1, 'levada'], [0.3, 9, 'single'], [0.3, 12, 'raizes'], [0.25, -1, 'single', 'riacho'], [0.5, 0.5, 'levada'], [0.3, -10, 'pedra'],
        [0.3, -8, 'raizes'], [0.25, -1, 'single', 'ribeira'], [0.4, 6, 'single'], [0.45, 0.5, 'levada']],
    },
    {
      id: 'ribeira', km: 15, voltas: 3, nome: 'Ribeira do Porto', local: 'Porto', dificuldade: 2,
      descricao: 'Pelo cais da Ribeira, por baixo da ponte de ferro, e depois a subir pelas ruas de azulejo até à Sé.',
      cenario: 'porto', alturaInicial: 8, nivelAgua: 2, marEsquerda: 0.34, curvas: 1.3,
      trocos: [[1.7, 0], [0.4, 5], [0.3, 9], [0.25, -2], [0.4, 7], [0.3, 3], [0.35, -4], [0.25, 8], [0.5, -6], [0.3, 2], [0.5, -6.5], [0.4, -1]],
    },
    {
      id: 'baixa', km: 16, voltas: 4, nome: 'Baixa de Lisboa', local: 'Lisboa', dificuldade: 1,
      descricao: 'Da Praça do Comércio pelo arco da Rua Augusta, entre prédios pombalinos, com uma subida ao Chiado.',
      cenario: 'lisboa', alturaInicial: 6, nivelAgua: 1, marEsquerda: 0.1, curvas: 0.5,
      trocos: [[1.2, 0], [0.4, 1], [0.3, 4], [0.3, 7], [0.25, -3], [0.25, 5], [0.45, -6], [0.3, 2], [0.4, -3.5], [0.5, -0.5]],
    },
    {
      // circuito real: o traçado, as altitudes e os edifícios vêm de circuito-viana.js (OpenStreetMap + Copernicus)
      id: 'viana', real: 'viana', voltas: 1, nome: 'Viana do Castelo: do Lima a Santa Luzia', local: 'Viana do Castelo', dificuldade: 3,
      descricao: 'Réplica das ruas reais de Viana: da ponte Eiffel à Praça da República, o Gil Eannes, a costa até Montedor, a subida ao monte e a descida pela basílica de Santa Luzia.',
      cenario: 'viana', nivelAgua: 0, exagero: 1.25,
    },
    {
      // mapa livre: todos os caminhos reais de Fragoso (Barcelos) e Alvarães, com escolha de direção em cada cruzamento
      // (a rede, as altitudes e os edifícios vêm de circuito-fragoso.js: OpenStreetMap + Copernicus)
      id: 'fragoso', real: 'fragoso', livre: true, btt: true, nome: 'Fragoso e Alvarães: mapa livre', local: 'Barcelos · Viana do Castelo', dificuldade: 2,
      descricao: 'Todas as ruas, caminhos de terra e trilhos das duas freguesias, tal como são. Começa junto à igreja de Fragoso e, em cada cruzamento, escolhe para onde virar. Não tem fim.',
      cenario: 'fragoso', exagero: 1,
    },
    {
      id: 'torre', km: 40, nome: 'Covilhã à Torre', local: 'Serra da Estrela', dificuldade: 3,
      descricao: 'Sobe à Torre, a grande subida de Portugal continental (quase 1200 m), e desce pela outra encosta.',
      cenario: 'estrela', alturaInicial: 650, curvas: 1.4,
      aguas: [{ f: 0.3, cascata: true }, { f: 0.58 }],
      trocos: [[1, 2.5], [2, 7], [0.8, -2], [3, 7], [1, 2.5], [0.6, -3], [2, 7.5], [1, 3], [1.5, 6.5], [0.5, -2], [2.5, 7.5], [3, -7.5], [0.6, 2], [4.5, -8], [0.5, 1.5], [2.5, -6.5], [1.5, -2]],
    },
    {
      id: 'arieiro', km: 44, nome: 'Pico do Arieiro', local: 'Madeira', dificuldade: 4,
      descricao: 'Rampas duras desde o Funchal até aos 1800 m e descida vertiginosa. Só para pernas fortes!',
      cenario: 'madeira', alturaInicial: 60, curvas: 1.6,
      aguas: [{ f: 0.22, cascata: true }, { f: 0.55, cascata: true }],
      trocos: [[1, 4], [1.5, 9], [0.6, 3], [2.5, 11], [0.6, -2], [2, 8], [1, 4.5], [1.5, 10], [0.8, -3], [2, 8.5], [0.8, 5], [1.2, 9], [2.5, -8], [0.6, 2], [2.5, -9], [0.8, 1], [2, -6], [1, -2]],
    },
  ];


  // gerador pseudoaleatório com semente (o circuito aleatório repete-se no mesmo dia)
  function aleatorio(semente) {
    var s = semente >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function circuitoAleatorio(semente, km) {
    var rnd = aleatorio(semente);
    var trocos = [];
    var total = 0;
    var alvo = km || (10 + Math.floor(rnd() * 16));
    // aquecimento suave, depois subidas e descidas alternadas de tamanhos variados (rampas curtas
    // e duras ou longas e moderadas), com rolante plano de vez em quando, e a acabar a descer devagar
    trocos.push([0.8, 1]); total += 0.8;
    var sobe = true;
    while (total < alvo - 0.8) {
      var comp, g;
      if (rnd() < 0.18) { comp = 0.5 + rnd() * 1; g = rnd() * 1.5 - 0.5; }
      else if (sobe) { var curta = rnd() < 0.45; comp = curta ? 0.25 + rnd() * 0.4 : 0.8 + rnd() * 1.4; g = curta ? 6 + rnd() * 4 : 2.5 + rnd() * 4.5; sobe = false; }
      else { comp = 0.4 + rnd() * 1.4; g = -(2 + rnd() * 5); sobe = true; }
      trocos.push([comp, Math.round(g * 2) / 2]);
      total += comp;
    }
    trocos.push([0.8, -1]);
    return {
      id: 'aleatorio', nome: 'Circuito surpresa', local: 'Gerado hoje',
      descricao: 'Um percurso novo todos os dias, com subidas e descidas ao acaso.',
      cenario: 'campo', alturaInicial: 200, trocos: trocos, dificuldade: 2,
    };
  }

  var LIVRE = {
    id: 'livre', nome: 'Treino livre', local: 'Sem fim',
    descricao: 'Estrada infinita: escolhe tu a inclinação com os botões + e −.',
    cenario: 'campo', alturaInicial: 100, livre: true, trocos: [[200, 0]],
  };

  var PASSO = 10; // metros entre pontos do perfil

  // Constrói o perfil: altitude a cada 10 m, com as mudanças de inclinação suavizadas.
  // Todos os circuitos são anéis fechados: uma volta acaba à altura e no sítio onde começou,
  // e pode-se continuar a dar voltas. «km» é a distância total e «voltas» as voltas previstas.
  function trocosVolta(c) {
    var tr = c.trocos.map(function (t) { return [t[0], t[1], t[2], t[3]]; });
    if (!c.livre) {
      var desnivel = tr.reduce(function (a, t) { return a + t[0] * 10 * t[1]; }, 0);
      if (Math.abs(desnivel) > 1) {
        var comp = Math.max(0.6, Math.abs(desnivel) / 55);
        tr.push([comp, -desnivel / (comp * 10), tr[tr.length - 1][2]]);
      }
    }
    if (c.km) {
      var soma = tr.reduce(function (a, t) { return a + t[0]; }, 0);
      var f = c.km / (c.voltas || 1) / soma;
      tr.forEach(function (t) { t[0] *= f; });
    }
    return tr;
  }

  // circuitos reais: dados gerados a partir de mapas (Pedalada.Reais, ver circuito-viana.js)
  function dadosReais(c) { return c.real && raiz.Reais ? raiz.Reais[c.real] : null; }
  function construir(c) {
    var inclin = [], pisos = c.btt ? [] : null, ribeiras = [];
    var R = dadosReais(c);
    if (R && R.rede) return construirRede(c, R);
    if (R) {
      // altitudes reais de 10 em 10 m: a inclinação de cada passo sai da diferença para o ponto seguinte (a volta fecha)
      var nA = R.alt.length;
      for (var a = 0; a < nA; a++) inclin.push(((R.alt[(a + 1) % nA] - R.alt[a]) / 10 / (R.volta / nA)) * 100);
      c.alturaInicial = R.alt[0] / 10;
      c.km = Math.round(nA * PASSO * (c.voltas || 1) / 100) / 10;
    } else trocosVolta(c).forEach(function (t) {
      var n = Math.max(1, Math.round((t[0] * 1000) / PASSO));
      if (t[3]) ribeiras.push({ i: inclin.length + n / 2, tipo: t[3] });
      for (var i = 0; i < n; i++) { inclin.push(t[1]); if (pisos) pisos.push(t[2] || 'single'); }
    });
    if (ribeiras.length) c.aguas = ribeiras.map(function (r) { var a = { f: r.i / inclin.length }; a[r.tipo] = true; return a; });
    var n = inclin.length;
    var circular = !c.livre;
    // média móvel de ~120 m (a dar a volta ao anel) para as transições não serem degraus
    var meio = c.btt || R ? 3 : 6; // no BTT as rampas são curtas: a média é de ~60 m (e as altitudes reais já vêm alisadas)
    var suave = inclin.map(function (_, i) {
      var s = 0, k = 0;
      for (var j = i - meio; j <= i + meio; j++) {
        if (circular) { s += inclin[(j + n) % n]; k++; }
        else if (j >= 0 && j < n) { s += inclin[j]; k++; }
      }
      return s / k;
    });
    if (circular) {
      // fecha a volta exatamente à mesma altura
      var desvio = suave.reduce(function (a, g) { return a + g; }, 0) / n;
      suave = suave.map(function (g) { return g - desvio; });
    }
    var alt = [c.alturaInicial || 0];
    for (var i = 0; i < n; i++) alt.push(alt[i] + (suave[i] / 100) * PASSO);
    var subida = 0, max = 0, altMax = -1e9, altMin = 1e9;
    for (i = 0; i < n; i++) {
      if (suave[i] > 0) subida += (suave[i] / 100) * PASSO;
      if (suave[i] > max) max = suave[i];
    }
    alt.forEach(function (a) { altMax = Math.max(altMax, a); altMin = Math.min(altMin, a); });
    var volta = n * PASSO;
    var voltas = c.livre ? 1 : (c.voltas || 1);
    // pontes de madeira do BTT: no sítio de cada ribeira (o mesmo que o mundo 3D usa), com o comprimento que o leito pede
    // (num vau não há ponte: o caminho entra na água)
    var pontes = pisos ? (c.aguas || []).map(function (a) { return { s: Math.round((a.f * volta) / 10) * 10, meia: a.vau ? 2.4 : a.ribeira ? 6.2 : 3.6, tipo: a.vau ? 'vau' : 'ponte' }; }) : null;
    return {
      pisos: pisos,
      pontes: pontes,
      info: c,
      circular: circular,
      volta: volta,
      voltas: voltas,
      passo: PASSO,
      inclinacoes: suave,
      altitudes: alt,
      distancia: volta * voltas,
      subida: subida * voltas,
      subidaVolta: subida,
      inclinacaoMax: max,
      altMax: altMax,
      altMin: altMin,
    };
  }

  // pisos do BTT: meia largura do caminho (m), resistência ao rolamento, velocidade máxima (m/s) e quanto a imagem treme
  var PISOS = {
    single: { meia: 0.65, crr: 0.011, vmax: 10, tremor: 0.8 },
    estradao: { meia: 2.1, crr: 0.008, vmax: 14, tremor: 0.45 },
    gravilha: { meia: 1.5, crr: 0.015, vmax: 11, tremor: 0.95 },
    pedra: { meia: 1.1, crr: 0.018, vmax: 6.5, tremor: 1.9 },
    raizes: { meia: 0.8, crr: 0.016, vmax: 7.5, tremor: 1.5 },
    falesia: { meia: 0.9, crr: 0.017, vmax: 6.5, tremor: 1.4 },
    ponte: { meia: 0.9, crr: 0.006, vmax: 8, tremor: 0.6 },
    calcada: { meia: 1.5, crr: 0.012, vmax: 9, tremor: 1.6 }, // calçada romana de lajes de granito (a Geira, no Gerês)
    asfalto: { meia: 2.7, crr: 0.005, vmax: 16, tremor: 0.05 }, // estradas e ruas alcatroadas dos mapas livres
    paralelo: { meia: 2.3, crr: 0.009, vmax: 12, tremor: 0.7 }, // ruas de cubos de granito
    vau: { meia: 1.3, crr: 0.03, vmax: 4, tremor: 1.1 }, // atravessar a ribeira por dentro de água
    levada: { meia: 0.6, crr: 0.010, vmax: 7, tremor: 0.6 }, // vereda ao lado de uma levada (Madeira)
  };
  function pisoEm(p, metros, semPontes) {
    if (!p.pisos) return null;
    if (p.rede) { garantirRede(p, metros); return PISO_REDE[p.pisos[Math.max(0, Math.min(p.pisos.length - 1, Math.floor(metros / p.passo)))]] || 'asfalto'; }
    var m = naVolta(p, metros);
    if (!semPontes) for (var k = 0; k < p.pontes.length; k++) {
      var d = Math.abs(m - p.pontes[k].s); d = Math.min(d, p.volta - d);
      if (d < p.pontes[k].meia) return p.pontes[k].tipo;
    }
    var i = Math.max(0, Math.min(p.pisos.length - 1, Math.floor(m / p.passo)));
    return p.pisos[i];
  }
  // meia largura do caminho, a mudar aos poucos de um piso para o outro (nas pontes é a da ponte)
  function larguraEm(p, metros) {
    var pz = pisoEm(p, metros);
    if (pz === 'ponte' || pz === 'vau') return PISOS[pz].meia;
    var s = 0;
    for (var k = -2; k <= 2; k++) s += PISOS[pisoEm(p, metros + k * 4, true)].meia;
    return s / 5;
  }
  // 0 a 1: quanto se está num troço de um piso (sobe e desce em ~30 m), para o terreno mudar sem degraus
  function pesoPisoEm(p, metros, tipo) {
    if (!p.pisos) return 0;
    var s = 0;
    for (var k = -3; k <= 3; k++) s += pisoEm(p, metros + k * 10, true) === tipo ? 1 : 0;
    return s / 7;
  }

  function naVolta(p, metros) {
    if (!p.circular) return Math.max(0, Math.min(p.volta, metros));
    var m = metros % p.volta;
    return m < 0 ? m + p.volta : m;
  }

  function inclinacaoEm(p, metros) {
    var i = Math.floor(naVolta(p, metros) / p.passo);
    if (i < 0) i = 0;
    if (i >= p.inclinacoes.length) i = p.inclinacoes.length - 1;
    return p.inclinacoes[i];
  }
  function altitudeEm(p, metros) {
    if (p.rede) garantirRede(p, metros);
    var x = naVolta(p, metros) / p.passo;
    var i = Math.floor(x);
    if (i >= p.altitudes.length - 1) return p.altitudes[p.altitudes.length - 1];
    var f = x - i;
    return p.altitudes[i] * (1 - f) + p.altitudes[i + 1] * f;
  }

  // Velocidade de equilíbrio (m/s) para uma potência numa inclinação:
  // P = v·(m·g·(Crr·cosθ + sinθ)) + ½·ρ·CdA·v³
  function velocidadeDaPotencia(potencia, inclinacao, massa, crr) {
    var m = massa || 85;
    var th = Math.atan(inclinacao / 100);
    var b = m * 9.81 * ((crr || 0.004) * Math.cos(th) + Math.sin(th));
    var a = 0.5 * 1.2 * 0.4;
    var P = Math.max(0, potencia || 0);
    var lo = 0, hi = 30;
    for (var k = 0; k < 50; k++) {
      var v = (lo + hi) / 2;
      if (a * v * v * v + b * v - P > 0) hi = v; else lo = v;
    }
    return (lo + hi) / 2;
  }

  // Potência estimada quando a bicicleta não a envia: a partir da cadência e do nível de resistência.
  function potenciaEstimada(cadencia, fracaoResistencia) {
    if (!cadencia) return 0;
    var f = fracaoResistencia == null ? 0.3 : fracaoResistencia;
    return Math.max(0, cadencia * (0.6 + 3.2 * f) * (cadencia / 80));
  }

  // Inclinação efetiva enviada à bicicleta: «dificuldade» como no Zwift (100 % = real),
  // e as descidas suavizadas para a bicicleta não ficar sem resistência nenhuma.
  function inclinacaoParaBicicleta(inclinacao, dificuldade) {
    var d = dificuldade == null ? 0.5 : dificuldade;
    var g = inclinacao * d;
    if (g < 0) g = g * 0.5;
    return Math.max(-10, Math.min(20, g));
  }

  // Para bicicletas sem simulação: inclinação → fração da resistência (0..1).
  function fracaoDaInclinacao(inclinacao, dificuldade, base) {
    var b = base == null ? 0.25 : base;
    var g = inclinacaoParaBicicleta(inclinacao, dificuldade);
    return Math.max(0, Math.min(1, b + g * 0.055));
  }

  function corInclinacao(g) {
    if (g < -2) return '#4fc3f7';
    if (g < 2) return '#66bb6a';
    if (g < 5) return '#d4e157';
    if (g < 8) return '#ffa726';
    if (g < 11) return '#ef5350';
    return '#ab47bc';
  }

  // ---------- traçado da estrada (curvas) ----------
  // O perfil só dá a altitude; as curvas são geradas com uma semente por circuito, suaves
  // (raio mínimo ~350 m) e mais apertadas nas subidas, como nas estradas de montanha.
  function semente(txt) {
    var h = 2166136261;
    for (var i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 1000;
  }
  // traçado real: os pontos vêm do mapa (de 5 em 5 m), já em metros; x para este, z para sul
  function trajetoReal(p, R) {
    var n = R.dx.length + 1, xs = new Float32Array(n + 1), zs = new Float32Array(n + 1), rumos = new Float32Array(n + 1), curv = new Float32Array(n + 1), i;
    var x = R.x0, z = R.z0;
    xs[0] = x / 10; zs[0] = z / 10;
    for (i = 1; i < n; i++) { x += R.dx[i - 1]; z += R.dz[i - 1]; xs[i] = x / 10; zs[i] = z / 10; }
    xs[n] = xs[0]; zs[n] = zs[0];
    var passoT = (p.volta / n);
    var bx = Float32Array.from(xs), bz = Float32Array.from(zs);
    for (i = 0; i < n; i++) { var ia = (i - 1 + n) % n, ib = (i + 1) % n; xs[i] = 0.2 * bx[ia] + 0.6 * bx[i] + 0.2 * bx[ib]; zs[i] = 0.2 * bz[ia] + 0.6 * bz[i] + 0.2 * bz[ib]; }
    xs[n] = xs[0]; zs[n] = zs[0];
    for (i = 0; i <= n; i++) {
      var a = (i - 1 + n) % n, b = (i + 1) % n;
      rumos[i] = Math.atan2(xs[b] - xs[a], -(zs[b] - zs[a]));
    }
    for (i = 1; i <= n; i++) {
      while (rumos[i] - rumos[i - 1] > Math.PI) rumos[i] -= 2 * Math.PI;
      while (rumos[i] - rumos[i - 1] < -Math.PI) rumos[i] += 2 * Math.PI;
    }
    // o mapa vem arredondado ao decímetro: sem alisar, o rumo e a inclinação nas curvas tremiam de ponto para ponto
    function alisar(v, voltas, total) {
      for (var k = 0; k < voltas; k++) {
        var o = new Float32Array(n + 1);
        for (var j = 0; j < n; j++) { var a = (j - 1 + n) % n, b = (j + 1) % n; o[j] = 0.25 * (v[a] - (j === 0 ? total : 0)) + 0.5 * v[j] + 0.25 * (v[b] + (j === n - 1 ? total : 0)); }
        o[n] = o[0] + total; v.set(o);
      }
    }
    var totalRumo = rumos[n] - rumos[0];
    alisar(rumos, 1, totalRumo);
    for (i = 0; i <= n; i++) curv[i] = i < n ? (rumos[i + 1] - rumos[i]) / passoT : curv[0];
    alisar(curv, 12, 0);
    p.trajeto = { x: xs, z: zs, rumo: rumos, curvatura: curv, passo: passoT, real: true };
    return p.trajeto;
  }
  function trajeto(p) {
    var Rr = dadosReais(p.info);
    if (p.rede) return p.trajeto;
    if (Rr) return trajetoReal(p, Rr);
    var n = p.inclinacoes.length;
    var s = semente(p.info.id || 'x');
    var fator = p.info.curvas == null ? 1 : p.info.curvas;
    var L = n * p.passo;
    var k = new Float64Array(n);
    var soma = 0;
    for (var i = 0; i < n; i++) {
      var m = i * p.passo;
      var subida = Math.min(1, Math.abs(p.inclinacoes[i] || 0) / 8);
      // curvatura em rad/m: ondas lentas, limitada a 1/350 (mais apertada nas subidas)
      var c = 0.0010 * Math.sin(m / 610 + s) + 0.0011 * Math.sin(m / 230 + s * 1.7) + 0.0007 * Math.sin(m / 97 + s * 3.1);
      c *= fator * (0.6 + 0.8 * subida);
      k[i] = Math.max(-1 / 350, Math.min(1 / 350, c));
      soma += k[i] * p.passo;
    }
    // anel: a direção dá exatamente uma volta completa (2π) ao longo da volta
    if (p.circular) { var corr = (2 * Math.PI - soma) / L; for (i = 0; i < n; i++) k[i] += corr; }
    var xs = new Float32Array(n + 1), zs = new Float32Array(n + 1), rumos = new Float32Array(n + 1), curv = new Float32Array(n + 1);
    var rumo = 0, x = 0, z = 0;
    var px = [0], pz = [0];
    for (i = 0; i < n; i++) {
      rumo += k[i] * p.passo;
      x += Math.sin(rumo) * p.passo;
      z -= Math.cos(rumo) * p.passo;
      px.push(x); pz.push(z);
    }
    // fecha o anel no sítio de partida (o erro distribui-se ao longo da volta)
    var ex = p.circular ? px[n] : 0, ez = p.circular ? pz[n] : 0;
    for (i = 0; i <= n; i++) { xs[i] = px[i] - (ex * i) / n; zs[i] = pz[i] - (ez * i) / n; }
    for (i = 0; i <= n; i++) {
      var a = Math.max(0, i - 1), b = Math.min(n, i + 1);
      if (p.circular && i === 0) a = n - 1;
      if (p.circular && i === n) b = 1;
      var dx = (i === 0 && p.circular ? xs[1] - xs[n - 1] : xs[b] - xs[a]);
      var dz = (i === 0 && p.circular ? zs[1] - zs[n - 1] : zs[b] - zs[a]);
      rumos[i] = Math.atan2(dx, -dz);
    }
    // direção contínua (sem saltos de 2π) e curvatura a partir dela
    for (i = 1; i <= n; i++) {
      while (rumos[i] - rumos[i - 1] > Math.PI) rumos[i] -= 2 * Math.PI;
      while (rumos[i] - rumos[i - 1] < -Math.PI) rumos[i] += 2 * Math.PI;
    }
    for (i = 0; i <= n; i++) curv[i] = i < n ? (rumos[i + 1] - rumos[i]) / p.passo : curv[i - 1];
    p.trajeto = { x: xs, z: zs, rumo: rumos, curvatura: curv };
    return p.trajeto;
  }
  function pontoEm(p, metros) {
    if (p.rede) garantirRede(p, metros);
    var t = p.trajeto || trajeto(p);
    var x = naVolta(p, metros) / (t.passo || p.passo);
    var i = Math.min(t.x.length - 2, Math.floor(x));
    var f = Math.min(1, x - i);
    if (t.real) {
      // traçado de mapa (pontos de 5 em 5 m): curva suave pelos pontos, em vez de retas com esquinas
      var n = t.x.length - 1, a = t.aberto ? Math.max(0, i - 1) : (i - 1 + n) % n, c = i + 1, d = i + 2 <= n ? i + 2 : t.aberto ? n : i + 2 - n, f2 = f * f, f3 = f2 * f;
      var cr = function (v) { return 0.5 * (2 * v[i] + (v[c] - v[a]) * f + (2 * v[a] - 5 * v[i] + 4 * v[c] - v[d]) * f2 + (3 * v[i] - v[a] - 3 * v[c] + v[d]) * f3); };
      // o rumo é a direção exata da curva nesse ponto (junto ao rumo guardado, para não saltar uma volta inteira)
      var dv = function (v) { return 0.5 * ((v[c] - v[a]) + 2 * (2 * v[a] - 5 * v[i] + 4 * v[c] - v[d]) * f + 3 * (3 * v[i] - v[a] - 3 * v[c] + v[d]) * f2); };
      var rg = t.rumo[i] + (t.rumo[i + 1] - t.rumo[i]) * f, rm = Math.atan2(dv(t.x), -dv(t.z));
      rm += Math.round((rg - rm) / (2 * Math.PI)) * 2 * Math.PI;
      // (antes da partida de um mapa livre a linha segue a direito para trás: a câmara fica atrás do ciclista)
      var rec = p.rede && metros < 0 ? metros : 0;
      return { x: cr(t.x) + Math.sin(rm) * rec, z: cr(t.z) - Math.cos(rm) * rec, y: altitudeEm(p, metros), rumo: rm, curvatura: t.curvatura[i] + (t.curvatura[i + 1] - t.curvatura[i]) * f };
    }
    return {
      x: t.x[i] + (t.x[i + 1] - t.x[i]) * f,
      z: t.z[i] + (t.z[i + 1] - t.z[i]) * f,
      y: altitudeEm(p, metros),
      rumo: t.rumo[i] + (t.rumo[i + 1] - t.rumo[i]) * f,
      curvatura: t.curvatura[i],
    };
  }

  // ---------- mapa livre: uma rede de caminhos reais em que se escolhe a direção em cada cruzamento ----------
  // A rede vem de circuito-<nome>.js (nós e troços com piso, zona e altitude). O «circuito» é uma linha sem fim que se vai
  // escrevendo à frente do ciclista: em cada cruzamento segue-se pelo caminho mais a direito, a não ser que o jogador
  // escolha outro; nos becos dá-se meia-volta. Mudar a escolha reescreve a linha a partir desse cruzamento.
  var PISO_REDE = { A: 'asfalto', P: 'paralelo', E: 'estradao', S: 'single' };
  var CAP_REDE = 300000, PT = 5; // comprimento máximo de uma sessão (m) e passo do traçado (m)
  function prepararRede(R) {
    if (R._g) return R._g;
    var D = R.rede, nos = [], i;
    for (i = 0; i < D.nos.length; i += 2) nos.push({ x: D.nos[i] / 10, z: D.nos[i + 1] / 10, ar: [] });
    var arestas = D.arestas.map(function (l, k) {
      var a = nos[l[0]], n = (l.length - 5) / 3 + 1, x = new Float32Array(n), z = new Float32Array(n), h = new Float32Array(n), s = new Float32Array(n);
      x[0] = a.x; z[0] = a.z; h[0] = l[4] / 10;
      for (var j = 1; j < n; j++) { x[j] = x[j - 1] + l[2 + j * 3] / 10; z[j] = z[j - 1] + l[3 + j * 3] / 10; h[j] = l[4 + j * 3] / 10; s[j] = s[j - 1] + Math.hypot(x[j] - x[j - 1], z[j] - z[j - 1]); }
      var e = { i: k, a: l[0], b: l[1], piso: l[2].charAt(0), zona: l[2].charAt(1), nome: l[3] >= 0 ? D.nomes[l[3]] : '', x: x, z: z, h: h, s: s, L: s[n - 1] };
      nos[e.a].ar.push({ e: e, ida: true }); nos[e.b].ar.push({ e: e, ida: false });
      return e;
    });
    R._g = { nos: nos, arestas: arestas, inicio: D.inicio };
    return R._g;
  }
  // ponto de um troço a uma distância do seu início no sentido em que se vai (ida: de a para b)
  function pontoAresta(e, ida, d, o) {
    var n = e.s.length, t = ida ? d : e.L - d, j = 1;
    t = Math.max(0, Math.min(e.L, t));
    // (procura binária)
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (e.s[m] <= t) lo = m; else hi = m; }
    j = hi; var f = e.s[j] > e.s[lo] ? (t - e.s[lo]) / (e.s[j] - e.s[lo]) : 0;
    o.x = e.x[lo] + (e.x[j] - e.x[lo]) * f; o.z = e.z[lo] + (e.z[j] - e.z[lo]) * f; o.h = e.h[lo] + (e.h[j] - e.h[lo]) * f;
    return o;
  }
  var _pa = { x: 0, z: 0, h: 0 }, _pb = { x: 0, z: 0, h: 0 };
  // rumo com que se sai de um nó por um troço (e, ao contrário, com que se chega a ele)
  function rumoSaida(e, ida) { var d = Math.min(9, e.L); pontoAresta(e, ida, 0, _pa); pontoAresta(e, ida, d, _pb); return Math.atan2(_pb.x - _pa.x, -(_pb.z - _pa.z)); }
  function rumoChegada(e, ida) { var d = Math.min(9, e.L); pontoAresta(e, ida, e.L - d, _pa); pontoAresta(e, ida, e.L, _pb); return Math.atan2(_pb.x - _pa.x, -(_pb.z - _pa.z)); }
  function angulo(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
  function construirRede(c, R) {
    var G = prepararRede(R), nA = CAP_REDE / PASSO, nT = CAP_REDE / PT;
    var p = {
      rede: G, info: c, circular: false, volta: CAP_REDE, voltas: 1, passo: PASSO, pontes: [],
      pisos: new Array(nA), zonas: new Array(nA), inclinacoes: new Float32Array(nA), altitudes: new Float32Array(nA + 1),
      distancia: CAP_REDE, subida: 0, subidaVolta: 0, inclinacaoMax: 0, altMax: 0, altMin: 0, versao: 0,
      trajeto: { x: new Float32Array(nT + 1), z: new Float32Array(nT + 1), rumo: new Float32Array(nT + 1), curvatura: new Float32Array(nT + 1), passo: PT, real: true, aberto: true },
      // passos: os troços já escritos, por ordem; escolhas: a opção pedida em cada passo (pelo índice do passo)
      plano: { passos: [], escolhas: {}, fim: 0, n: 0 },
    };
    c.km = 0;
    estenderRede(p, 6000);
    var a0 = p.altitudes[0], mn = a0, mx = a0;
    for (var i = 0; i < 600; i++) { mn = Math.min(mn, p.altitudes[i]); mx = Math.max(mx, p.altitudes[i]); }
    c.alturaInicial = a0; p.altMin = mn; p.altMax = mx;
    return p;
  }
  // as saídas possíveis de um nó para quem chega por (e, ida): todas menos voltar para trás, da esquerda para a direita
  function saidasRede(G, no, rumoIn, eIn) {
    var l = [];
    G.nos[no].ar.forEach(function (o) {
      if (eIn && o.e === eIn.e && (o.e.a !== o.e.b) ) return;
      l.push({ e: o.e, ida: o.ida, ang: angulo(rumoSaida(o.e, o.ida) - rumoIn) });
    });
    l.sort(function (a, b) { return a.ang - b.ang; });
    return l;
  }
  function estenderRede(p, ate) {
    var G = p.rede, pl = p.plano, t = p.trajeto, o = { x: 0, z: 0, h: 0 };
    ate = Math.min(ate, CAP_REDE - 50);
    var n0 = pl.n;
    while (pl.fim < ate) {
      var ult = pl.passos[pl.passos.length - 1], k = pl.passos.length, passo;
      if (!ult) {
        // partida: do nó de início; a direção por omissão é a da estrada principal (a primeira saída)
        var s0 = saidasRede(G, G.inicio, 0, null), e0 = pl.escolhas[0] != null ? pl.escolhas[0] : 0;
        passo = { e: s0[Math.min(s0.length - 1, e0)].e, ida: s0[Math.min(s0.length - 1, e0)].ida, s0: 0, no: G.inicio, opcoes: s0, escolhida: Math.min(s0.length - 1, e0), rumoIn: rumoSaida(s0[0].e, s0[0].ida) };
        passo.opcoes.forEach(function (q) { q.ang = angulo(rumoSaida(q.e, q.ida) - passo.rumoIn); });
      } else {
        var no = ult.ida ? ult.e.b : ult.e.a, rin = rumoChegada(ult.e, ult.ida), sd = saidasRede(G, no, rin, ult);
        if (!sd.length) {
          // beco: meia-volta em gota (sai para a direita, passa a ponta e volta pela esquerda), em vez de inverter no mesmo ponto
          var iE = Math.ceil((ult.s0 + ult.e.L) / PT - 1e-6), E = pontoAresta(ult.e, ult.ida, ult.e.L, o), fx = Math.sin(rin), fz = -Math.cos(rin), dx = Math.cos(rin), dz = Math.sin(rin);
          [[-5, 1], [-0.5, 2.5], [2, 0], [-0.5, -2.5]].forEach(function (g, j) {
            var ii = iE - 1 + j; if (ii < 1 || ii > t.x.length - 1) return;
            t.x[ii] = E.x + fx * g[0] + dx * g[1]; t.z[ii] = E.z + fz * g[0] + dz * g[1];
            if (ii % 2 === 0) { p.altitudes[ii / 2] = E.h; p.pisos[ii / 2] = ult.e.piso; p.zonas[ii / 2] = ult.e.zona; }
          });
          pl.n = iE + 3;
          passo = { e: ult.e, ida: !ult.ida, s0: (iE + 3) * PT - 5, no: no, opcoes: [], escolhida: -1, volta: true, rumoIn: rin };
        } else {
          // por omissão segue-se a direito. Numa rotunda (ou noutro nó de troços curtos) «a direito» conta-se a partir do
          // rumo com que se lá entrou, senão ficava-se a dar voltas ao anel; em caso de empate, pela direita
          var esc = pl.escolhas[k], m = 0, ref = ult.e.L >= 40 || ult.pedida || ult.volta || ult.ref == null ? rin : ult.ref, pedida = !(esc == null || esc >= sd.length);
          // (e, para não andar às voltas ao mesmo quarteirão, prefere-se um caminho por onde ainda não se passou há pouco)
          var recentes = pl.passos.slice(-40).map(function (q) { return q.e; });
          if (!pedida) { var desvio = function (q) { return Math.abs(angulo(q.ang + rin - ref)) - (q.ang > 0 ? 0.3 : 0) + (recentes.indexOf(q.e) >= 0 ? 1.2 : 0); }; for (var j = 1; j < sd.length; j++) if (desvio(sd[j]) < desvio(sd[m])) m = j; } else m = esc;
          passo = { e: sd[m].e, ida: sd[m].ida, s0: ult.s0 + ult.e.L, no: no, opcoes: sd, escolhida: m, rumoIn: rin, ref: ref, pedida: pedida };
        }
      }
      pl.passos.push(passo);
      // amostras de 5 em 5 m ao longo do troço (a contar do início da linha toda, para o passo ser sempre certo)
      var e = passo.e, fimP = passo.s0 + e.L;
      for (var i = Math.ceil(passo.s0 / PT - 1e-6); i * PT < fimP && i <= t.x.length - 1; i++) {
        pontoAresta(e, passo.ida, i * PT - passo.s0, o);
        if (passo.volta && i * PT - passo.s0 < 7) { o.x -= Math.cos(passo.rumoIn); o.z -= Math.sin(passo.rumoIn); }
        t.x[i] = o.x; t.z[i] = o.z;
        if (i % 2 === 0) { var ia = i / 2; p.altitudes[ia] = o.h; p.pisos[ia] = e.piso; p.zonas[ia] = e.zona; }
        pl.n = i + 1;
      }
      pl.fim = fimP;
    }
    if (pl.n <= n0) return;
    // prolonga a direito depois do fim escrito (o Catmull-Rom precisa de dois pontos à frente) e fecha altitudes e inclinações
    var u = pl.n - 1, q = Math.max(0, u - 1);
    for (var c2 = pl.n; c2 < Math.min(t.x.length, pl.n + 3); c2++) { t.x[c2] = t.x[u] + (t.x[u] - t.x[q]) * (c2 - u); t.z[c2] = t.z[u] + (t.z[u] - t.z[q]) * (c2 - u); }
    var iA = Math.floor(u / 2);
    for (c2 = iA + 1; c2 < Math.min(p.altitudes.length, iA + 4); c2++) { p.altitudes[c2] = p.altitudes[iA]; if (c2 < p.pisos.length) { p.pisos[c2] = p.pisos[iA]; p.zonas[c2] = p.zonas[iA]; } }
    var de = Math.max(0, Math.floor(n0 / 2) - 3);
    for (c2 = de; c2 <= iA + 2 && c2 < p.inclinacoes.length; c2++) p.inclinacoes[c2] = Math.max(-22, Math.min(22, ((p.altitudes[c2 + 1] - p.altitudes[c2]) / PASSO) * 100));
    // rumo (contínuo, sem saltos de 2π) e curvatura alisada dos pontos novos
    var d0 = Math.max(1, n0 - 8), fimI = Math.min(t.x.length - 2, pl.n + 1);
    if (d0 === 1) t.rumo[0] = Math.atan2(t.x[1] - t.x[0], -(t.z[1] - t.z[0]));
    for (i = d0; i <= fimI; i++) {
      var rm = Math.atan2(t.x[i + 1] - t.x[i - 1], -(t.z[i + 1] - t.z[i - 1]));
      t.rumo[i] = rm + Math.round((t.rumo[i - 1] - rm) / (2 * Math.PI)) * 2 * Math.PI;
    }
    for (i = d0; i < fimI; i++) t.curvatura[i] = (t.rumo[i + 1] - t.rumo[i]) / PT;
    for (var v = 0; v < 3; v++) { var ant = t.curvatura[d0 - 1]; for (i = d0; i < fimI - 1; i++) { var cur = t.curvatura[i]; t.curvatura[i] = 0.25 * ant + 0.5 * cur + 0.25 * t.curvatura[i + 1]; ant = cur; } }
  }
  function garantirRede(p, metros) { if (metros > p.plano.fim - 700) estenderRede(p, metros + 1600); }
  // o próximo cruzamento com escolha à frente de d: { passo (índice), s, falta (m), opcoes: [{ ang, nome, piso }], escolhida }
  function proximaEscolha(p, d) {
    if (!p.rede) return null;
    garantirRede(p, d + 400);
    var ps = p.plano.passos;
    for (var k = 0; k < ps.length; k++) {
      var q = ps[k];
      if (q.s0 < d - 0.5 && !(k === 0 && d < 3)) continue;
      if (q.volta) continue;
      if (q.opcoes.length < 2) { if (q.s0 > d + 400) break; continue; }
      return { passo: k, s: q.s0, falta: q.s0 - d, escolhida: q.escolhida, opcoes: q.opcoes.map(function (o) { return { ang: o.ang, nome: o.e.nome, piso: PISO_REDE[o.e.piso], beco: (o.ida ? p.rede.nos[o.e.b] : p.rede.nos[o.e.a]).ar.length === 1 }; }) };
    }
    return null;
  }
  // escolhe a saída de um cruzamento que ainda está à frente (ou a direção de partida, parado na partida)
  function escolherRede(p, d, k, opcao) {
    var pl = p.plano, q = pl.passos[k];
    if (!q || opcao < 0 || opcao >= q.opcoes.length || q.escolhida === opcao) return false;
    if (!(k === 0 && d < 3) && q.s0 - d < 6) return false;
    pl.escolhas[k] = opcao;
    for (var j in pl.escolhas) if (Number(j) > k) delete pl.escolhas[j];
    pl.passos.length = k; pl.fim = q.s0; pl.n = Math.ceil(q.s0 / PT - 1e-6);
    estenderRede(p, Math.max(d, q.s0) + 2600);
    p.mudouEm = q.s0; p.versao = (p.versao || 0) + 1;
    return true;
  }
  // põe a linha de acordo com as escolhas de outro ecrã (a TV segue o telemóvel): reescreve a partir da primeira diferença
  function aplicarEscolhas(p, json) {
    if (!p.rede) return false;
    var novas; try { novas = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return false; }
    var pl = p.plano, k = Infinity, j;
    for (j in novas) if (pl.escolhas[j] !== novas[j]) k = Math.min(k, Number(j));
    for (j in pl.escolhas) if (novas[j] !== pl.escolhas[j]) k = Math.min(k, Number(j));
    if (!isFinite(k)) return false;
    pl.escolhas = {}; for (j in novas) pl.escolhas[j] = novas[j];
    if (k < pl.passos.length) {
      var q = pl.passos[k];
      pl.passos.length = k; pl.fim = q.s0; pl.n = Math.ceil(q.s0 / PT - 1e-6);
      estenderRede(p, q.s0 + 2600);
      p.mudouEm = q.s0; p.versao = (p.versao || 0) + 1;
    }
    return true;
  }
  // onde se está na rede (para o mapa e para guardar): troço, nome do caminho, piso e zona
  function ondeRede(p, d) {
    var ps = p.plano.passos;
    for (var k = ps.length - 1; k >= 0; k--) if (ps[k].s0 <= d) return { passo: k, nome: ps[k].e.nome, piso: PISO_REDE[ps[k].e.piso], zona: ps[k].e.zona, aresta: ps[k].e.i };
    return null;
  }

  // ---------- física da bicicleta ----------
  // Integra F = m·a a cada passo: força dos pedais (P/v, com perdas na transmissão), gravidade,
  // atrito de rolamento, resistência do ar (densidade do ar cai com a altitude) e travões
  // quando a velocidade passa o que a curva ou a descida permitem.
  var RELACOES = (function () {
    var r = [];
    [50, 34].forEach(function (pr) { [11, 12, 13, 14, 15, 17, 19, 21, 24, 28].forEach(function (ca) { r.push({ prato: pr, carreto: ca, razao: pr / ca }); }); });
    return r.sort(function (a, b) { return a.razao - b.razao; });
  })();
  var PERIMETRO = 2.105; // roda 700x25c, em metros

  function Fisica(opcoes) {
    opcoes = opcoes || {};
    this.massaCiclista = opcoes.massa || 75;
    this.massaBicicleta = opcoes.crr ? 12.5 : 8.5; // bicicleta de BTT, mais pesada
    this.crr = opcoes.crr || 0;
    this.v = 0;
    this.travar = 0;
    this.dePe = false;
    this.encolhido = false;
    this.relacao = RELACOES[8];
    this.angRoda = 0;
  }
  Fisica.prototype.passo = function (dt, e) {
    var m = this.massaCiclista + this.massaBicicleta;
    var mEf = m + 1.4; // inércia das rodas
    var th = Math.atan((e.inclinacao || 0) / 100);
    var rho = 1.225 * Math.exp(-0.0001186 * Math.max(0, e.altitude || 0));
    var P = Math.max(0, e.potencia || 0) * 0.975;
    var cad = e.cadencia || 0;
    // posição do ciclista: de pé nas rampas duras com força, encolhido a descer sem pedalar
    this.dePe = (e.inclinacao > 7.5 && P > 180 && cad > 0 && cad < 85) || (this.dePe && e.inclinacao > 6 && P > 150);
    this.encolhido = !this.dePe && e.inclinacao < -3 && P < 40 && this.v > 9;
    var CdA = this.dePe ? 0.46 : this.encolhido ? 0.27 : 0.36;
    var fPedais = P > 0 ? Math.min(P / Math.max(this.v, 1.2), 700) : 0;
    var fGrav = m * 9.81 * Math.sin(th);
    var fRol = m * 9.81 * (this.crr || 0.0042) * Math.cos(th) * (this.v > 0.01 ? 1 : 0); // terra de trilho: ~0,012
    var vento = e.vento || 0;
    var vAr = this.v + vento;
    var fAr = 0.5 * rho * CdA * vAr * Math.abs(vAr);
    // travões: curva (aceleração lateral até ~3,5 m/s²) e limite de 70 km/h
    var r = Math.abs(e.curvatura || 0) > 1e-5 ? 1 / Math.abs(e.curvatura) : 1e9;
    // no trilho de terra trava-se mais cedo: até ~40 km/h e menos nas curvas
    var vMax = this.crr ? Math.min(this.vmaxPiso || 11, Math.sqrt(2.2 * r)) : Math.min(19.5, Math.sqrt(3.5 * r));
    var fTravao = 0;
    this.travar = 0;
    if (this.v > vMax) { fTravao = Math.min(m * 4, (this.v - vMax) * m * 1.5 + Math.max(0, -fGrav)); this.travar = 1; }
    var a = (fPedais - fGrav - fRol - fAr - fTravao) / mEf;
    this.v = Math.max(0, this.v + a * dt);
    if (this.v < 0.05 && fPedais <= 0 && fGrav >= 0) this.v = 0;
    // mudança automática: a que põe a cadência que a roda pede mais perto da do ciclista
    if (cad > 20 && this.v > 1) {
      var rpmRoda = (this.v / PERIMETRO) * 60;
      var melhor = this.relacao, erro = 1e9;
      for (var i = 0; i < RELACOES.length; i++) {
        var c = rpmRoda / RELACOES[i].razao;
        var err = Math.abs(c - cad) + (RELACOES[i] === this.relacao ? -6 : 0); // não saltar à toa
        if (err < erro) { erro = err; melhor = RELACOES[i]; }
      }
      this.relacao = melhor;
    }
    this.angRoda += (this.v / (PERIMETRO / (2 * Math.PI))) * dt;
    this.inclinacaoLateral = Math.max(-0.45, Math.min(0.45, Math.atan((this.v * this.v * (e.curvatura || 0)) / 9.81)));
    return this.v;
  };

  // Treino livre: a inclinação escolhida aplica-se à estrada daqui para a frente (com rampa de 80 m).
  function aplicarInclinacaoLivre(p, distancia, alvo) {
    var i0 = Math.floor(distancia / p.passo) + 1;
    var antes = inclinacaoEm(p, distancia);
    for (var i = i0; i < p.inclinacoes.length; i++) {
      var f = Math.min(1, (i - i0 + 1) / 8);
      p.inclinacoes[i] = antes + (alvo - antes) * f;
    }
    for (i = i0; i < p.inclinacoes.length; i++) p.altitudes[i + 1] = p.altitudes[i] + (p.inclinacoes[i] / 100) * p.passo;
    p.versao = (p.versao || 0) + 1;
  }

  var DIFICULDADES = ['', 'Fácil', 'Média', 'Difícil', 'Muito difícil'];

  raiz.Circuitos = {
    naVolta: naVolta,
    DIFICULDADES: DIFICULDADES,
    aplicarInclinacaoLivre: aplicarInclinacaoLivre,
    trajeto: trajeto,
    pontoEm: pontoEm,
    Fisica: Fisica,
    PISOS: PISOS,
    pisoEm: pisoEm,
    larguraEm: larguraEm,
    pesoPisoEm: pesoPisoEm,
    RELACOES: RELACOES,
    lista: LISTA,
    dadosReais: dadosReais,
    // circuitos reais: a zona do percurso (c, s, a, f, p) e a proximidade (0 a 1) de um monumento do mapa, para os sons
    proximaEscolha: proximaEscolha, escolherRede: escolherRede, ondeRede: ondeRede, garantirRede: garantirRede,
    aplicarEscolhas: aplicarEscolhas,
    escolhasRede: function (p) { return JSON.stringify(p.plano.escolhas); },
    zonaEm: function (p, d) { if (p.rede) return p.zonas[Math.max(0, Math.floor(d / p.passo))] || 'a'; var R = dadosReais(p.info); return R && R.zonas ? R.zonas.charAt(Math.min(R.zonas.length - 1, Math.floor(naVolta(p, d) / 100))) : null; },
    marcoPerto: function (p, d, nome, raio) {
      var R = dadosReais(p.info), m = R && R.marcos && R.marcos[nome]; if (!m) return 0;
      var q = pontoEm(p, d); return Math.max(0, 1 - Math.hypot(q.x - m[0], q.z - m[1]) / raio);
    },
    livre: LIVRE,
    aleatorio: circuitoAleatorio,
    construir: construir,
    inclinacaoEm: inclinacaoEm,
    altitudeEm: altitudeEm,
    velocidadeDaPotencia: velocidadeDaPotencia,
    potenciaEstimada: potenciaEstimada,
    inclinacaoParaBicicleta: inclinacaoParaBicicleta,
    fracaoDaInclinacao: fracaoDaInclinacao,
    corInclinacao: corInclinacao,
  };
})(typeof window !== 'undefined' ? (window.Pedalada = window.Pedalada || {}) : (globalThis.Pedalada = globalThis.Pedalada || {}));
