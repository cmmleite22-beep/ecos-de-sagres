// Mundo 3D da Pedalada (Three.js): estrada com curvas e relevo a seguir o perfil do circuito,
// terreno com colinas, mar e lagoas, árvores, céu com nevoeiro ao longe e o ciclista animado.
// Usado no telemóvel e no ecrã da TV (Chromecast). A estrada é gerada aos bocados de 400 m
// à volta do ciclista, por isso funciona com circuitos de qualquer tamanho.
import * as THREE from 'three';

const P = (window.Pedalada = window.Pedalada || {});
const C = P.Circuitos;

const TROCO = 400; // metros por bocado de estrada
const LATS = [-320, -220, -150, -100, -65, -40, -24, -14, -9, -6.6, -4.4, 4.4, 6.6, 9, 14, 24, 40, 65, 100, 150, 220, 320];

const CENARIOS = {
  acores: { ceu: 0x6fb2e6, horizonte: 0xd9ecf5, nevoeiro: 0xc9dfe8, erva: [0x3f8f3a, 0x2f7a31, 0x5aa246], rocha: 0x5b5e52, amp: 55, arvores: 55, pinheiros: 0.35, flores: [0x5b7cff, 0x9b6bff, 0x7fa8ff, 0xd77bd1], montanhas: 0x6f8f8a },
  serra: { ceu: 0x4f8fd4, horizonte: 0xdbe8f2, nevoeiro: 0xcfdbe4, erva: [0x6d7f45, 0x58693a, 0x7f8f55], rocha: 0x77756b, amp: 110, arvores: 38, pinheiros: 0.9, flores: [0xb9b9a8], montanhas: 0x8693a3, neve: 1700 },
  mar: { ceu: 0x5ea8e0, horizonte: 0xf3e2c4, nevoeiro: 0xe6dccb, erva: [0x8ea55a, 0x7a9450, 0xa2b468], rocha: 0x9b8c70, amp: 22, arvores: 22, pinheiros: 0.5, flores: [0xffffff, 0xf2c94c], montanhas: 0xa5a28f },
  alentejo: { ceu: 0x5ba3dc, horizonte: 0xf0e2c0, nevoeiro: 0xe8dcc0, erva: [0xc9a94f, 0xb8963f, 0xd8bf6a], rocha: 0x9a8566, amp: 14, arvores: 26, pinheiros: 0.04, sobreiros: true, flores: [0xffffff, 0xf2d16b], montanhas: 0xa89c80 },
  douro: { ceu: 0x5d9fd8, horizonte: 0xe3e6e0, nevoeiro: 0xd6dcd8, erva: [0x6a8a3a, 0x557531, 0x7d9a45], rocha: 0x7a6248, amp: 95, arvores: 18, pinheiros: 0.15, vinhas: true, flores: [0xd9c36a], montanhas: 0x7d8a78, agua: 0x2c5f6e },
  floresta: { ceu: 0x7fb0d8, horizonte: 0xd5e2e4, nevoeiro: 0xb9c9c4, erva: [0x2f5d2a, 0x264f24, 0x3e6e32], rocha: 0x5d5f55, amp: 70, arvores: 210, pinheiros: 0.55, flores: [0xc4d9a8, 0xffffff], montanhas: 0x5f7a6e, longe: 1000 },
  falesia: { ceu: 0x4f9de0, horizonte: 0xe9e2cc, nevoeiro: 0xdcd6c4, erva: [0x8a8f55, 0x6f7a45, 0xa8a070], rocha: 0xa07a50, amp: 26, arvores: 8, pinheiros: 0.7, flores: [0xf5e663, 0xffffff, 0xd98ad9], montanhas: 0x9a9480 },
  campo: { ceu: 0x5aa7e0, horizonte: 0xdcedf7, nevoeiro: 0xd2e3ec, erva: [0x5f9e45, 0x4c8a39, 0x86b34f], rocha: 0x6e6a5c, amp: 35, arvores: 80, pinheiros: 0.3, flores: [0xffd54f, 0xff8a65, 0xffffff], montanhas: 0x7f9a86 },
};

// ---------- ruído (determinístico) ----------
function h2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function ruido(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, y) {
  return ruido(x, y) * 0.6 + ruido(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.28 + ruido(x * 4.3 + 9.1, y * 4.3 + 3.7) * 0.12;
}
function suave(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function aleatorio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- texturas desenhadas em canvas ----------
function texturaAsfalto() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3d41';
  g.fillRect(0, 0, 256, 512);
  const r = aleatorio(7);
  for (let i = 0; i < 9000; i++) {
    const v = 40 + r() * 40;
    g.fillStyle = `rgba(${v},${v},${v + 3},${0.25 + r() * 0.35})`;
    g.fillRect(r() * 256, r() * 512, 1 + r() * 2, 1 + r() * 2);
  }
  // remendos e marcas de pneus
  g.fillStyle = 'rgba(20,20,22,.18)';
  g.fillRect(70, 0, 22, 512); g.fillRect(164, 0, 22, 512);
  // linhas laterais contínuas e linha do meio tracejada
  g.fillStyle = '#e9e6dc';
  g.fillRect(8, 0, 7, 512); g.fillRect(241, 0, 7, 512);
  g.fillRect(124, 0, 8, 230);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function texturaNuvem() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const r = aleatorio(11);
  for (let i = 0; i < 26; i++) {
    const x = 40 + r() * 176, y = 50 + r() * 40, rad = 18 + r() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function texturaMeta() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 16, j * 16, 16, 16); }
  g.fillStyle = 'rgba(255,122,26,.92)'; g.fillRect(150, 6, 212, 52);
  g.fillStyle = '#fff'; g.font = 'bold 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('META', 256, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- ciclista ----------
function criarCiclista(sombras, cores) {
  cores = cores || {};
  const mat = (cor, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.6, metalness: 0.05 }, extra || {}));
  const M = {
    quadro: mat(cores.quadro || 0xff6a1a, { metalness: 0.4, roughness: 0.35 }),
    preto: mat(0x151515, { roughness: 0.8 }),
    metal: mat(0xbfc4c9, { metalness: 0.9, roughness: 0.3 }),
    pneu: mat(0x1b1b1b, { roughness: 0.95 }),
    camisola: mat(cores.camisola || 0xe63946),
    camisola2: mat(cores.camisola2 || 0x1d3557),
    calcoes: mat(0x111318, { roughness: 0.8 }),
    pele: mat(cores.pele || 0xe8b896, { roughness: 0.7 }),
    capacete: mat(cores.capacete || 0xf5f5f5, { roughness: 0.4 }),
    sapato: mat(0xfafafa, { roughness: 0.5 }),
    oculos: mat(0x111111, { metalness: 0.6, roughness: 0.2 }),
  };
  const grupo = new THREE.Group();
  const bici = new THREE.Group();
  grupo.add(bici);
  const cil = new THREE.CylinderGeometry(1, 1, 1, 10);
  const esf = new THREE.SphereGeometry(1, 14, 10);
  const Y = new THREE.Vector3(0, 1, 0);
  function tubo(pai, a, b, r, m) {
    const malha = new THREE.Mesh(cil, m);
    colocarTubo(malha, a, b, r);
    malha.castShadow = sombras;
    pai.add(malha);
    return malha;
  }
  function colocarTubo(malha, a, b, r) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    malha.position.copy(a).addScaledVector(d, 0.5);
    malha.quaternion.setFromUnitVectors(Y, d.normalize());
    malha.scale.set(r, len, r);
  }
  function bola(pai, p, r, m, sx, sy, sz) {
    const malha = new THREE.Mesh(esf, m);
    malha.position.copy(p);
    malha.scale.set(r * (sx || 1), r * (sy || 1), r * (sz || 1));
    malha.castShadow = sombras;
    pai.add(malha);
    return malha;
  }
  const v = (x, y, z) => new THREE.Vector3(x, y, z || 0);
  const R = 0.34;
  const eixoTras = v(-0.5, R), eixoFrente = v(0.5, R), pedaleiro = v(0, 0.27);
  const selimP = v(-0.17, 0.78), direcaoCima = v(0.40, 0.80), direcaoBaixo = v(0.43, 0.62);
  // rodas
  const rodas = [];
  [eixoTras, eixoFrente].forEach((e) => {
    const roda = new THREE.Group();
    roda.position.copy(e);
    const pneu = new THREE.Mesh(new THREE.TorusGeometry(R - 0.014, 0.016, 8, 40), M.pneu);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(R - 0.04, 0.012, 6, 40), M.preto);
    pneu.castShadow = sombras;
    roda.add(pneu, aro);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI;
      tubo(roda, v(Math.cos(a) * (R - 0.04), Math.sin(a) * (R - 0.04), 0.01), v(-Math.cos(a) * (R - 0.04), -Math.sin(a) * (R - 0.04), -0.01), 0.0025, M.metal);
    }
    bola(roda, v(0, 0, 0), 0.025, M.metal, 1, 1, 2);
    bici.add(roda);
    rodas.push(roda);
  });
  // quadro
  const rq = 0.02;
  tubo(bici, eixoTras, pedaleiro, rq * 0.8, M.quadro);
  tubo(bici, eixoTras, selimP, rq * 0.7, M.quadro);
  tubo(bici, pedaleiro, selimP, rq, M.quadro);
  tubo(bici, pedaleiro, direcaoBaixo, rq * 1.2, M.quadro);
  tubo(bici, selimP, direcaoCima, rq * 0.9, M.quadro);
  tubo(bici, direcaoBaixo, direcaoCima, rq * 1.1, M.quadro);
  tubo(bici, direcaoBaixo, eixoFrente, rq * 0.8, M.preto);
  const espigao = v(-0.2, 0.86);
  tubo(bici, selimP, espigao, 0.012, M.preto);
  bola(bici, v(-0.21, 0.875), 0.06, M.preto, 2.2, 0.35, 0.9);
  const avanco = v(0.50, 0.86);
  tubo(bici, direcaoCima, avanco, 0.014, M.preto);
  tubo(bici, v(0.50, 0.86, -0.2), v(0.50, 0.86, 0.2), 0.012, M.preto);
  [-0.2, 0.2].forEach((z) => {
    tubo(bici, v(0.50, 0.86, z), v(0.58, 0.80, z), 0.012, M.preto);
    tubo(bici, v(0.58, 0.80, z), v(0.53, 0.72, z), 0.012, M.preto);
  });
  // pedaleira (roda com o pedalar)
  const pedaleira = new THREE.Group();
  pedaleira.position.copy(pedaleiro);
  bici.add(pedaleira);
  const prato = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 28), M.metal);
  prato.position.z = 0.05;
  pedaleira.add(prato);
  const braco = 0.17;
  const pedais = [];
  [0.08, -0.08].forEach((z, i) => {
    const ang = i * Math.PI;
    const ponta = v(Math.cos(ang) * braco, Math.sin(ang) * braco, z);
    tubo(pedaleira, v(0, 0, z), ponta, 0.011, M.metal);
    pedais.push({ z, fase: ang });
  });
  // corrente
  tubo(bici, v(0, 0.37, 0.05), v(-0.5, 0.375, 0.05), 0.004, M.metal);
  tubo(bici, v(0, 0.17, 0.05), v(-0.5, 0.305, 0.05), 0.004, M.metal);

  // corpo: ossos que são reposicionados a cada imagem
  const corpo = new THREE.Group();
  grupo.add(corpo);
  function osso(r, m) { const o = new THREE.Mesh(cil, m); o.castShadow = sombras; corpo.add(o); return { malha: o, r }; }
  function junta(r, m) { const o = new THREE.Mesh(esf, m); o.scale.setScalar(r); o.castShadow = sombras; corpo.add(o); return o; }
  const ossos = {
    tronco: osso(0.12, M.camisola), pescoco: osso(0.045, M.pele),
    coxaE: osso(0.068, M.calcoes), coxaD: osso(0.068, M.calcoes),
    pernaE: osso(0.048, M.pele), pernaD: osso(0.048, M.pele),
    bracoE: osso(0.045, M.camisola2), bracoD: osso(0.045, M.camisola2),
    anteE: osso(0.036, M.pele), anteD: osso(0.036, M.pele),
    peE: osso(0.04, M.sapato), peD: osso(0.04, M.sapato),
  };
  const juntas = {
    anca: junta(0.13, M.calcoes), ombros: junta(0.13, M.camisola),
    joelhoE: junta(0.055, M.pele), joelhoD: junta(0.055, M.pele),
    cotoveloE: junta(0.042, M.camisola2), cotoveloD: junta(0.042, M.camisola2),
    maoE: junta(0.04, M.preto), maoD: junta(0.04, M.preto),
    cabeca: junta(0.105, M.pele),
  };
  const capacete = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.capacete);
  capacete.castShadow = sombras;
  corpo.add(capacete);
  const oculos = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.17), M.oculos);
  corpo.add(oculos);

  // IK de dois ossos no plano do ciclista (x para a frente, y para cima)
  function ik(a, alvo, l1, l2, frente) {
    const d = new THREE.Vector3().subVectors(alvo, a);
    const dist = Math.min(l1 + l2 - 0.001, Math.max(0.05, d.length()));
    const base = Math.atan2(d.y, d.x);
    const cos = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
    const s = frente ? 1 : -1;
    return new THREE.Vector3(a.x + Math.cos(base + s * ang) * l1, a.y + Math.sin(base + s * ang) * l1, a.z + (alvo.z - a.z) * (l1 / (l1 + l2)));
  }
  function poseTubo(o, a, b) { colocarTubo(o.malha, a, b, o.r); }

  let balanco = 0;
  function animar(e, dt) {
    const pedal = e.angPedal || 0;
    pedaleira.rotation.z = -pedal;
    rodas.forEach((r) => { r.rotation.z = -(e.angRoda || 0); });
    const dePe = !!e.dePe, enc = !!e.encolhido;
    balanco += ((dePe ? 1 : 0) - balanco) * Math.min(1, dt * 3);
    const b = balanco;
    // bicicleta a baloiçar quando vai de pé
    bici.rotation.x = Math.sin(pedal) * 0.11 * b;
    const anca = v(-0.2 + 0.24 * b + (enc ? 0.04 : 0), 0.93 + 0.17 * b - (enc ? 0.02 : 0), Math.sin(pedal) * 0.05 * b);
    const ombro = enc ? v(0.33, 1.2) : v(0.24 + 0.17 * b, 1.36 + 0.06 * b, Math.sin(pedal) * 0.03 * b);
    ombro.y += Math.sin(pedal * 2) * 0.006;
    juntas.anca.position.copy(anca); juntas.anca.scale.set(0.12, 0.11, 0.15);
    juntas.ombros.position.copy(ombro); juntas.ombros.scale.set(0.11, 0.1, 0.19);
    poseTubo(ossos.tronco, anca, ombro);
    const cab = v(ombro.x + 0.13, ombro.y + 0.13 - (enc ? 0.03 : 0), ombro.z);
    poseTubo(ossos.pescoco, ombro, cab);
    juntas.cabeca.position.copy(cab);
    capacete.position.set(cab.x - 0.01, cab.y + 0.015, cab.z);
    capacete.rotation.z = -0.35;
    oculos.position.set(cab.x + 0.09, cab.y + 0.01, cab.z);
    // pernas (pedais)
    [['E', 0.09, 0], ['D', -0.09, Math.PI]].forEach(([lado, z, fase]) => {
      const a = pedal + fase;
      const pe = v(pedaleiro.x + Math.cos(-a) * braco, pedaleiro.y + Math.sin(-a) * braco + 0.03, z * 1.05);
      const quadril = v(anca.x, anca.y, z);
      const joelho = ik(quadril, pe, 0.46, 0.47, true);
      poseTubo(ossos['coxa' + lado], quadril, joelho);
      poseTubo(ossos['perna' + lado], joelho, pe);
      juntas['joelho' + lado].position.copy(joelho);
      poseTubo(ossos['pe' + lado], v(pe.x - 0.06, pe.y + 0.01, pe.z), v(pe.x + 0.09, pe.y - 0.01, pe.z));
    });
    // braços (mãos nos manípulos, ou em baixo quando encolhido)
    [['E', 0.19], ['D', -0.19]].forEach(([lado, z]) => {
      const mao = enc ? v(0.56, 0.75, z) : v(0.575, 0.84, z);
      const sh = v(ombro.x, ombro.y - 0.03, ombro.z + z * 0.95);
      const cot = ik(sh, mao, 0.3, 0.29, false);
      poseTubo(ossos['braco' + lado], sh, cot);
      poseTubo(ossos['ante' + lado], cot, mao);
      juntas['cotovelo' + lado].position.copy(cot);
      juntas['mao' + lado].position.copy(mao);
    });
  }
  animar({ angPedal: 0 }, 1);
  return { grupo, animar };
}

// ---------- peões (a caminhar ou a correr no passeio) ----------
function criarPeao(cores) {
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const M = { camisola: mat(cores.camisola), calcas: mat(cores.calcas), pele: mat(cores.pele), sapato: mat(0x2b2b2b), cabelo: mat(cores.cabelo) };
  const g = new THREE.Group();
  const corpo = new THREE.Group();
  g.add(corpo);
  const cil = new THREE.CylinderGeometry(1, 1, 1, 8);
  function membro(m, r, len) {
    const piv = new THREE.Group();
    const o = new THREE.Mesh(cil, m);
    o.scale.set(r, len, r);
    o.position.y = -len / 2;
    piv.add(o);
    return piv;
  }
  const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.62, 10), M.camisola);
  tronco.position.y = 1.22;
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), M.pele);
  cabeca.position.y = 1.67;
  const cabelo = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M.cabelo);
  cabelo.position.y = 1.69;
  corpo.add(tronco, cabeca, cabelo);
  const pernas = [], bracos = [];
  [-0.09, 0.09].forEach((z) => {
    const coxa = membro(M.calcas, 0.065, 0.45);
    coxa.position.set(0, 0.92, z);
    const perna = membro(M.calcas, 0.05, 0.45);
    perna.position.y = -0.45;
    const pe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.09), M.sapato);
    pe.position.set(0.05, -0.47, 0);
    perna.add(pe);
    coxa.add(perna);
    corpo.add(coxa);
    pernas.push({ coxa, perna });
    const braco = membro(M.camisola, 0.045, 0.3);
    braco.position.set(0, 1.48, z * 2.1);
    const ante = membro(M.pele, 0.037, 0.28);
    ante.position.y = -0.3;
    braco.add(ante);
    corpo.add(braco);
    bracos.push({ braco, ante });
  });
  function animar(fase, correr) {
    const amp = correr ? 0.9 : 0.45;
    pernas.forEach((p, i) => {
      const f = fase + i * Math.PI;
      p.coxa.rotation.z = Math.sin(f) * amp;
      p.perna.rotation.z = -Math.max(0, Math.sin(f + (correr ? 1.6 : 1.2))) * amp * 1.4;
    });
    bracos.forEach((b, i) => {
      const f = fase + i * Math.PI;
      b.braco.rotation.z = -Math.sin(f) * amp * 0.8;
      b.ante.rotation.z = correr ? 1.5 : 0.25;
    });
    corpo.rotation.z = correr ? -0.18 : -0.03;
    corpo.position.y = Math.abs(Math.sin(fase)) * (correr ? 0.09 : 0.03) - (correr ? 0.05 : 0);
  }
  animar(0, false);
  return { grupo: g, animar };
}

const CORES_CAMISOLAS = [0x2a7de1, 0xf2c94c, 0x27ae60, 0x8e44ad, 0x111111, 0xffffff, 0xe67e22, 0x16a085, 0xc0392b, 0xff4fa3];
const CORES_PELE = [0xf1c7a0, 0xe0ac80, 0xc68642, 0x8d5524, 0xf5d5bc];

// ---------- mundo ----------
function criarMundo(canvas, opcoes) {
  opcoes = opcoes || {};
  const leve = !!opcoes.leve;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !leve, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, leve ? 1 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !leve;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const cena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(58, 1, 0.3, 9000);
  const hemi = new THREE.HemisphereLight(0xdfefff, 0x4a5a3a, 1.1);
  cena.add(hemi);
  const sol = new THREE.DirectionalLight(0xfff1d6, 2.4);
  const dirSol = new THREE.Vector3(0.45, 0.75, 0.35).normalize();
  sol.castShadow = !leve;
  sol.shadow.mapSize.set(1024, 1024);
  Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 60 });
  sol.shadow.bias = -0.0005;
  cena.add(sol, sol.target);

  // céu: cúpula com degradê e sol
  const ceuMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cima: { value: new THREE.Color() }, horizonte: { value: new THREE.Color() }, dirSol: { value: dirSol } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform vec3 cima; uniform vec3 horizonte; uniform vec3 dirSol; varying vec3 vDir;',
      'void main(){ float h = max(vDir.y, 0.0); vec3 c = mix(horizonte, cima, pow(h, 0.55));',
      ' if (vDir.y < 0.0) c = horizonte;',
      ' float s = max(dot(normalize(vDir), dirSol), 0.0);',
      ' c += vec3(1.0,0.92,0.75) * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.18);',
      ' gl_FragColor = vec4(c, 1.0); }',
    ].join('\n'),
  });
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), ceuMat);
  ceu.renderOrder = -1;
  cena.add(ceu);

  // nuvens
  const nuvens = new THREE.Group();
  const texNuvem = texturaNuvem();
  const rN = aleatorio(3);
  for (let i = 0; i < (leve ? 8 : 16); i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: texNuvem, transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
    const ang = rN() * Math.PI * 2, dist = 1500 + rN() * 3500;
    m.position.set(Math.cos(ang) * dist, 500 + rN() * 700, Math.sin(ang) * dist);
    m.scale.set(1400 + rN() * 1400, 500 + rN() * 400, 1);
    nuvens.add(m);
  }
  cena.add(nuvens);

  // montanhas ao longe (seguem a câmara)
  let montanhas = null;
  function criarMontanhas(pal, semente) {
    if (montanhas) { cena.remove(montanhas); montanhas.geometry.dispose(); }
    const seg = 160, geo = new THREE.BufferGeometry();
    const pos = [], cor = [], idx = [];
    const base = new THREE.Color(pal.montanhas), nev = new THREE.Color(0xf4f7fb), ceuC = new THREE.Color(pal.horizonte);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const alt = 160 + 520 * Math.max(0, fbm(Math.cos(a) * 3 + semente, Math.sin(a) * 3) * 0.9 + 0.35) * (pal.amp / 70 + 0.3);
      const r = 5200;
      pos.push(Math.cos(a) * r, -250, Math.sin(a) * r, Math.cos(a) * r, alt, Math.sin(a) * r);
      const cTopo = pal.neve && alt > 520 ? nev : base.clone().lerp(ceuC, 0.35);
      const cBase = base.clone().lerp(ceuC, 0.6);
      cor.push(cBase.r, cBase.g, cBase.b, cTopo.r, cTopo.g, cTopo.b);
      if (i < seg) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setIndex(idx);
    montanhas = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    montanhas.renderOrder = 0;
    cena.add(montanhas);
  }

  // mar (plano grande que segue a câmara) e lagoas
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshStandardMaterial({ color: 0x1f5f8f, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.94 }));
  mar.rotation.x = -Math.PI / 2;
  mar.visible = false;
  cena.add(mar);
  const lagos = new THREE.Group();
  cena.add(lagos);

  const texAsfalto = texturaAsfalto();
  const matEstrada = new THREE.MeshStandardMaterial({ map: texAsfalto, roughness: 0.92, metalness: 0 });
  const matTerreno = new THREE.MeshLambertMaterial({ vertexColors: true });
  const matPasseio = new THREE.MeshLambertMaterial({ color: 0x8f8a80 });
  const geoTronco = new THREE.CylinderGeometry(0.18, 0.28, 1, 6); geoTronco.translate(0, 0.5, 0);
  const geoPinheiro = new THREE.ConeGeometry(1, 1, 7); geoPinheiro.translate(0, 0.5, 0);
  const geoCopa = new THREE.IcosahedronGeometry(1, 1);
  const geoFlor = new THREE.IcosahedronGeometry(1, 1);
  const matTronco = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
  const matFolhas = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const matPoste = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 });
  const matPosteTopo = new THREE.MeshLambertMaterial({ color: 0xd32f2f });
  const geoPoste = new THREE.BoxGeometry(0.18, 1, 0.12); geoPoste.translate(0, 0.5, 0);
  const matMeta = new THREE.MeshBasicMaterial({ map: texturaMeta(), side: THREE.DoubleSide });

  const ciclista = criarCiclista(!leve);
  cena.add(ciclista.grupo);

  // bots: ciclistas na estrada (nos dois sentidos) e peões a caminhar ou a correr no passeio
  const rBot = aleatorio(4242);
  const escolher = (l) => l[Math.floor(rBot() * l.length)];
  const bots = [];
  const nCic = leve ? 3 : 6, nPeoes = leve ? 6 : 14;
  for (let i = 0; i < nCic; i++) {
    const m = criarCiclista(false, { camisola: escolher(CORES_CAMISOLAS), camisola2: escolher(CORES_CAMISOLAS), quadro: escolher(CORES_CAMISOLAS), pele: escolher(CORES_PELE), capacete: escolher(CORES_CAMISOLAS) });
    cena.add(m.grupo);
    bots.push({ tipo: 'bici', m, sentido: i % 3 === 2 ? -1 : 1, potencia: 120 + rBot() * 160, s: 0, v: 6, pedal: rBot() * 6, roda: 0, lat: 0, ativo: false });
  }
  for (let i = 0; i < nPeoes; i++) {
    const correr = i % 2 === 1;
    const m = criarPeao({ camisola: escolher(CORES_CAMISOLAS), calcas: correr ? 0x1b1b1b : escolher([0x34495e, 0x2c3e50, 0x7f8c8d, 0x5d4037, 0x1a237e]), pele: escolher(CORES_PELE), cabelo: escolher([0x2b1b10, 0x5a3a20, 0xd9b26f, 0x111111, 0x8a4b2a]) });
    m.grupo.scale.setScalar(0.92 + rBot() * 0.16);
    cena.add(m.grupo);
    bots.push({ tipo: correr ? 'correr' : 'andar', m, sentido: rBot() < 0.5 ? 1 : -1, v: correr ? 2.6 + rBot() * 1.2 : 1.1 + rBot() * 0.5, s: 0, fase: rBot() * 6, lat: 0, ativo: false });
  }
  function colocarBot(b, d, inicio) {
    // reaparece à frente (ou atrás, para os ciclistas mais rápidos que o jogador)
    const frente = inicio ? 30 + rBot() * 700 : 450 + rBot() * 300;
    b.s = b.tipo === 'bici' && b.sentido === 1 && b.potencia > 230 && !inicio ? d - 120 - rBot() * 60 : d + frente;
    if (b.tipo === 'bici') b.lat = b.sentido === 1 ? 1.6 : -1.7;
    else b.lat = (rBot() < 0.7 ? 1 : -1) * (5.3 + rBot() * 0.6);
    b.ativo = true;
  }
  function atualizarBots(d, dt) {
    for (const b of bots) {
      if (!b.ativo) colocarBot(b, d, true);
      if (b.tipo === 'bici') {
        const g = C.inclinacaoEm(perfil, b.s) * b.sentido;
        const alvo = C.velocidadeDaPotencia(b.potencia, g, 82);
        b.v += (alvo - b.v) * Math.min(1, dt * 0.5);
        b.s += b.v * b.sentido * dt;
        b.pedal += (b.v > 1 ? 75 + b.potencia / 10 : 0) / 60 * Math.PI * 2 * dt;
        b.roda += (b.v / 0.335) * dt;
        // ultrapassa pelo lado de fora quando está perto do jogador
        const perto = b.sentido === 1 && Math.abs(b.s - d) < 6;
        b.latAlvo = b.sentido === 1 ? (perto ? 0.1 : 1.6) : -1.7;
        b.lat += (b.latAlvo - b.lat) * Math.min(1, dt * 1.5);
      } else {
        b.s += b.v * b.sentido * dt;
        b.fase += b.v * dt * (b.tipo === 'correr' ? 3.2 : 4.6);
      }
      if (b.s < d - 200 || b.s > d + 900 || (perfil.info.livre && (b.s > perfil.distancia || b.s < 0))) { colocarBot(b, d, false); continue; }
      const c = pt(b.s), f = pt(b.s + b.sentido * 1.2), t = pt(b.s - b.sentido * 1.2);
      const yaw = Math.PI / 2 - c.rumo + (b.sentido === -1 ? Math.PI : 0);
      const lat = b.lat;
      const x = c.x + Math.cos(c.rumo) * lat, z = c.z + Math.sin(c.rumo) * lat;
      if (b.tipo === 'bici') {
        b.m.grupo.position.set(x, c.y - alt0 + 0.04, z);
        b.m.grupo.rotation.set(0, yaw, Math.atan2(f.y - t.y, 2.4), 'YZX');
        const gg = C.inclinacaoEm(perfil, b.s) * b.sentido;
        b.m.animar({ angPedal: b.pedal, angRoda: b.roda, dePe: gg > 8 && b.potencia > 200, encolhido: gg < -4 }, dt);
      } else {
        b.m.grupo.position.set(x, c.y - alt0 + 0.12, z);
        b.m.grupo.rotation.set(0, yaw, 0);
        b.m.animar(b.fase, b.tipo === 'correr');
      }
    }
  }

  let perfil = null, pal = CENARIOS.campo, alt0 = 0, versao = -1;
  const trocos = new Map();
  const pt = (m) => C.pontoEm(perfil, m);

  let aguaY = 0;
  function alturaTerreno(s, lat, wx, wz, yEstrada) {
    const a = Math.abs(lat);
    const t = suave(7, 110, a);
    let h = yEstrada - 0.05 - 0.3 * suave(6.6, 8, a) * (1 - suave(8, 16, a));
    const n = fbm(wx * 0.0035 + 13, wz * 0.0035 + 7);
    const n2 = fbm(wx * 0.016, wz * 0.016);
    // encosta: um lado sobe, o outro desce (como numa estrada de montanha)
    const lado = Math.sin(s / 1300 + (perfil.semente || 0));
    const encosta = pal.amp * 0.006 * lat * lado;
    h += t * (n * pal.amp + n2 * pal.amp * 0.12 + encosta * 0.6 + a * 0.04 * pal.amp / 50);
    const info = perfil.info;
    const lim0 = info.marEsquerda ? info.marEsquerda : info.marDireita;
    const limite = lim0 && lim0 <= 1 ? lim0 * perfil.volta : lim0;
    const ladoMar = info.marEsquerda ? -1 : 1;
    const sv = C.naVolta(perfil, s);
    const pesoMar = limite ? Math.max(1 - suave(limite, limite + 400, sv), limite < perfil.volta ? suave(perfil.volta - 400, perfil.volta, sv) : 0) : 0;
    if (pesoMar > 0 && lat * ladoMar > 22) {
      const peso = pesoMar;
      // falésia: cai a pique; praia/rio: desce devagar
      const queda = pal === CENARIOS.falesia ? (a < 40 ? (a - 22) * 3.5 : 63 + (a - 40) * 0.2) : (a - 22) * 0.35;
      h -= peso * (queda + t * Math.max(0, n * pal.amp + a * 0.04 * pal.amp / 50) + 6 + (yEstrada - aguaY) * suave(22, 60, a));
    }
    else if (mar.visible) h = Math.max(h, aguaY + 1.2 + Math.min(a, 40) * 0.05);
    for (const l of perfil.lagosMundo || []) {
      const d = Math.hypot(wx - l.x, wz - l.z);
      if (d < l.raio * 1.6 && a > 18) h = Math.min(h, l.nivel - 10 + (h - l.nivel + 10) * suave(l.raio * 0.7, l.raio * 1.6, d));
    }
    return h;
  }

  const corTmp = new THREE.Color();
  const cores = { erva: [], rocha: null, neve: new THREE.Color(0xf3f6fa), areia: new THREE.Color(0xd8c8a0), berma: new THREE.Color(0x77705f) };
  function corTerreno(h, inclin, wx, wz, a) {
    const n = (fbm(wx * 0.02 + 3, wz * 0.02 + 9) + 1) / 2;
    const e = cores.erva;
    corTmp.copy(e[0]).lerp(e[1], n);
    if (n > 0.62) corTmp.lerp(e[2], (n - 0.62) * 2);
    if (a < 8) corTmp.lerp(cores.berma, 0.6);
    if (inclin > 0.55) corTmp.lerp(cores.rocha, Math.min(1, (inclin - 0.55) * 2));
    const abs = h + alt0;
    if (pal.neve && abs > pal.neve) corTmp.lerp(cores.neve, Math.min(1, (abs - pal.neve) / 120));
    if (pal.vinhas && a > 12 && a < 260) {
      // socalcos: filas de videiras e muros de xisto
      const banda = ((h / 3.2) % 1 + 1) % 1;
      if (banda < 0.22) corTmp.lerp(cores.rocha, 0.75);
      else if (((wx + wz) * 0.9 % 1 + 1) % 1 < 0.35) corTmp.multiplyScalar(0.72);
    }
    if (mar.visible && h < aguaY + 2.5 && h > aguaY - 6 && pal !== CENARIOS.douro) corTmp.lerp(cores.areia, 1 - suave(aguaY + 1, aguaY + 2.5, h));
    return corTmp;
  }

  function construirTroco(k) {
    const s0 = k * TROCO;
    const s1 = perfil.circular ? s0 + TROCO : Math.min(s0 + TROCO, perfil.distancia);
    if (s0 >= s1) return null;
    const g = new THREE.Group();
    const passo = 10;
    const linhas = Math.round((s1 - s0) / passo) + 1;
    const nc = LATS.length;
    const pos = new Float32Array(linhas * nc * 3);
    const cor = new Float32Array(linhas * nc * 3);
    const posE = [], uvE = [], posP = [];
    const centros = [];
    for (let i = 0; i < linhas; i++) {
      const s = Math.min(s0 + i * passo, s1);
      const p = pt(s);
      const dx = Math.cos(p.rumo), dz = Math.sin(p.rumo);
      const yE = p.y - alt0;
      centros.push({ s, p, dx, dz, yE });
      for (let j = 0; j < nc; j++) {
        const lat = LATS[j];
        const wx = p.x + dx * lat, wz = p.z + dz * lat;
        const h = alturaTerreno(s, lat, wx, wz, yE);
        const o = (i * nc + j) * 3;
        pos[o] = wx; pos[o + 1] = h; pos[o + 2] = wz;
      }
      // estrada: 7 m de largura, ligeiramente acima do terreno; passeios de 2 m de cada lado
      [-4.0, 4.0].forEach((lat, j) => {
        posE.push(p.x + dx * lat, yE + 0.04, p.z + dz * lat);
        uvE.push(j, s / 9);
      });
      [-5.9, -3.95, 3.95, 5.9].forEach((lat) => posP.push(p.x + dx * lat, yE + 0.1, p.z + dz * lat));
    }
    // cores do terreno (com a inclinação local para pôr rocha nas encostas)
    for (let i = 0; i < linhas; i++) {
      for (let j = 0; j < nc; j++) {
        const o = (i * nc + j) * 3;
        const jj = Math.min(nc - 1, j + 1), jl = Math.max(0, j - 1);
        const o2 = (i * nc + jj) * 3, o1 = (i * nc + jl) * 3;
        const dl = Math.hypot(pos[o2] - pos[o1], pos[o2 + 2] - pos[o1 + 2]) || 1;
        const inc = Math.abs(pos[o2 + 1] - pos[o1 + 1]) / dl;
        const c = corTerreno(pos[o + 1], inc, pos[o], pos[o + 2], Math.abs(LATS[j]));
        cor[o] = c.r; cor[o + 1] = c.g; cor[o + 2] = c.b;
      }
    }
    const idx = [];
    for (let i = 0; i < linhas - 1; i++) {
      for (let j = 0; j < nc - 1; j++) {
        if (LATS[j] < 0 && LATS[j + 1] > 0) continue; // por baixo da estrada
        const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const terreno = new THREE.Mesh(geo, matTerreno);
    terreno.receiveShadow = !leve;
    g.add(terreno);
    // por baixo da estrada (para não se ver o vazio nas curvas)
    const idxE = [];
    for (let i = 0; i < linhas - 1; i++) { const a = i * 2; idxE.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geoE = new THREE.BufferGeometry();
    geoE.setAttribute('position', new THREE.Float32BufferAttribute(posE, 3));
    geoE.setAttribute('uv', new THREE.Float32BufferAttribute(uvE, 2));
    geoE.setIndex(idxE);
    geoE.computeVertexNormals();
    const estrada = new THREE.Mesh(geoE, matEstrada);
    estrada.receiveShadow = !leve;
    g.add(estrada);
    const idxP = [];
    for (let i = 0; i < linhas - 1; i++) {
      const a = i * 4;
      idxP.push(a, a + 1, a + 4, a + 1, a + 5, a + 4, a + 2, a + 3, a + 6, a + 3, a + 7, a + 6);
    }
    const geoP = new THREE.BufferGeometry();
    geoP.setAttribute('position', new THREE.Float32BufferAttribute(posP, 3));
    geoP.setIndex(idxP);
    geoP.computeVertexNormals();
    const passeio = new THREE.Mesh(geoP, matPasseio);
    passeio.receiveShadow = !leve;
    g.add(passeio);

    // árvores, arbustos e flores
    const rnd = aleatorio((perfil.semente || 1) * 7919 + k * 104729);
    const nArv = Math.round(pal.arvores * (leve ? 0.5 : 1) * ((s1 - s0) / TROCO));
    const matriz = new THREE.Matrix4(), q = new THREE.Quaternion(), esc = new THREE.Vector3(), p3 = new THREE.Vector3();
    const tr = [], co = [], tipos = [];
    for (let i = 0; i < nArv; i++) {
      const s = s0 + rnd() * (s1 - s0);
      const lado = rnd() < 0.5 ? -1 : 1;
      const lat = lado * (9 + Math.pow(rnd(), 1.6) * 230);
      const c = centros[Math.min(centros.length - 1, Math.round((s - s0) / passo))];
      const wx = c.p.x + c.dx * lat, wz = c.p.z + c.dz * lat;
      const h = alturaTerreno(s, lat, wx, wz, c.yE);
      if (mar.visible && h < aguaY + 3) continue;
      if ((perfil.lagosMundo || []).some((l) => h < l.nivel + 2 && Math.hypot(wx - l.x, wz - l.z) < l.raio * 1.5)) continue;
      if (pal.neve && h + alt0 > pal.neve - 150) continue;
      const alto = 5 + rnd() * 9;
      tr.push([wx, h, wz, alto]);
      tipos.push(rnd() < pal.pinheiros ? 1 : 0);
      co.push(rnd());
    }
    function instancias(geo, mat, lista, f) {
      if (!lista.length) return;
      const im = new THREE.InstancedMesh(geo, mat, lista.length);
      lista.forEach((x, i) => { f(x, i); im.setMatrixAt(i, matriz); });
      im.castShadow = false;
      g.add(im);
      return im;
    }
    instancias(geoTronco, matTronco, tr, (x) => { matriz.compose(p3.set(x[0], x[1] - 0.3, x[2]), q.identity(), esc.set(1 + x[3] * 0.04, x[3] * 0.45, 1 + x[3] * 0.04)); });
    const pinh = tr.filter((_, i) => tipos[i] === 1), copas = tr.filter((_, i) => tipos[i] === 0);
    const corFolha = new THREE.Color();
    const imP = instancias(geoPinheiro, matFolhas, pinh, (x) => { matriz.compose(p3.set(x[0], x[1] + x[3] * 0.22, x[2]), q.identity(), esc.set(x[3] * 0.32, x[3] * 0.85, x[3] * 0.32)); });
    if (imP) pinh.forEach((x, i) => imP.setColorAt(i, corFolha.setHSL(0.30 + h2(x[0], x[2]) * 0.05, 0.45, 0.17 + h2(x[2], x[0]) * 0.06)));
    const imC = instancias(geoCopa, matFolhas, copas, (x) => {
      q.setFromAxisAngle(esc.set(0, 1, 0), x[0]);
      if (pal.sobreiros) matriz.compose(p3.set(x[0], x[1] + x[3] * 0.48, x[2]), q, esc.set(x[3] * 0.5, x[3] * 0.22, x[3] * 0.5));
      else matriz.compose(p3.set(x[0], x[1] + x[3] * 0.62, x[2]), q, esc.set(x[3] * 0.33, x[3] * 0.3, x[3] * 0.33));
    });
    if (imC) copas.forEach((x, i) => imC.setColorAt(i, corFolha.setHSL(0.24 + h2(x[0], x[2]) * 0.09, 0.5, 0.22 + h2(x[2], x[0]) * 0.1)));
    // sebes de flores (hortênsias nos Açores) junto à estrada
    const flores = [];
    const nFl = Math.round((leve ? 70 : 200) * ((s1 - s0) / TROCO));
    for (let i = 0; i < nFl; i++) {
      const s = s0 + rnd() * (s1 - s0);
      const lat = (rnd() < 0.5 ? -1 : 1) * (7.2 + rnd() * 2);
      const c = centros[Math.min(centros.length - 1, Math.round((s - s0) / passo))];
      flores.push([c.p.x + c.dx * lat, c.yE - 0.1, c.p.z + c.dz * lat, 0.25 + rnd() * 0.3, Math.floor(rnd() * pal.flores.length)]);
    }
    const imF = instancias(geoFlor, matFolhas, flores, (x) => { matriz.compose(p3.set(x[0], x[1] + x[3] * 0.6, x[2]), q.identity(), esc.set(x[3] * 1.3, x[3], x[3] * 1.3)); });
    if (imF) flores.forEach((x, i) => imF.setColorAt(i, corFolha.set(pal.flores[x[4]])));
    // marcos de quilómetro (lado direito)
    for (let m = Math.ceil(s0 / 1000) * 1000; m < s1; m += 1000) {
      if (m === 0) continue;
      const c = pt(m);
      const lat = 7.0;
      const poste = new THREE.Mesh(geoPoste, matPoste);
      poste.position.set(c.x + Math.cos(c.rumo) * lat, c.y - alt0, c.z + Math.sin(c.rumo) * lat);
      poste.scale.set(1, 1.1, 1);
      poste.rotation.y = Math.PI / 2 - c.rumo;
      const topo = new THREE.Mesh(geoPoste, matPosteTopo);
      topo.position.y = 1; topo.scale.set(1.02, 0.18, 1.05);
      poste.add(topo);
      g.add(poste);
    }
    // meta
    // arco de partida/chegada no início de cada volta
    for (let n = Math.ceil(s0 / perfil.volta); perfil.circular && n * perfil.volta < s1; n++) {
      const c = pt(n * perfil.volta);
      const arco = new THREE.Group();
      arco.position.set(c.x, c.y - alt0, c.z);
      arco.rotation.y = -c.rumo;
      [-4.6, 4.6].forEach((x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.4, 0.35), matPosteTopo); m.position.set(x, 2.7, 0); arco.add(m); });
      const faixa = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.2), matMeta);
      faixa.position.set(0, 5.1, 0);
      arco.add(faixa);
      g.add(arco);
    }
    cena.add(g);
    return g;
  }
  function libertar(g) {
    cena.remove(g);
    g.traverse((o) => { if (o.geometry && ![geoTronco, geoPinheiro, geoCopa, geoFlor, geoPoste].includes(o.geometry) && o.geometry.type !== 'BoxGeometry' && o.geometry.type !== 'PlaneGeometry') o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  }
  function limparTrocos() { trocos.forEach((g) => g && libertar(g)); trocos.clear(); }

  function definirCircuito(p) {
    perfil = p;
    if (!p.trajeto) C.trajeto(p);
    p.semente = p.semente || (Array.from(p.info.id || 'x').reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97) + 1;
    pal = CENARIOS[p.info.cenario] || CENARIOS.campo;
    alt0 = p.altitudes[0];
    versao = p.versao || 0;
    cores.erva = pal.erva.map((c) => new THREE.Color(c));
    cores.rocha = new THREE.Color(pal.rocha);
    ceuMat.uniforms.cima.value.set(pal.ceu);
    ceuMat.uniforms.horizonte.value.set(pal.horizonte);
    cena.fog = new THREE.Fog(pal.nevoeiro, pal.longe ? 60 : 120, Math.min(pal.longe || 2200, leve ? 1300 : 2200));
    hemi.groundColor.set(pal.erva[1]);
    mar.visible = !!(p.info.marEsquerda || p.info.marDireita);
    aguaY = (p.info.nivelAgua || 0) - alt0;
    mar.position.y = aguaY;
    mar.material.color.set(pal.agua || 0x1f5f8f);
    // lagoas: centro ao lado da estrada, nível um pouco abaixo da estrada nesse sítio
    lagos.clear();
    p.lagosMundo = (p.info.lagos || []).map((l) => {
      const c = pt(l.f * p.volta);
      const x = c.x + Math.cos(c.rumo) * l.lat, z = c.z + Math.sin(c.rumo) * l.lat;
      const nivel = c.y - alt0 - 14;
      const m = new THREE.Mesh(new THREE.CircleGeometry(l.raio * 1.25, 48), new THREE.MeshStandardMaterial({ color: l.cor, roughness: 0.15, metalness: 0.1 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, nivel, z);
      lagos.add(m);
      return { x, z, raio: l.raio, nivel };
    });
    criarMontanhas(pal, p.semente);
    limparTrocos();
    bots.forEach((b) => { b.ativo = false; });
  }

  function redimensionar() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camara.fov = w / h < 1 ? 70 : 55;
    camara.updateProjectionMatrix();
  }

  const camPos = new THREE.Vector3(), camAlvo = new THREE.Vector3();
  let primeiro = true;
  function atualizar(e, dt) {
    if (!perfil) return;
    if ((perfil.versao || 0) !== versao) {
      // treino livre: a estrada à frente mudou
      versao = perfil.versao || 0;
      trocos.forEach((g, k) => { if (k * TROCO + TROCO > e.distancia) { if (g) libertar(g); trocos.delete(k); } });
    }
    redimensionar();
    const d = e.distancia;
    // bocados de estrada: constrói um por imagem para não engasgar
    const k0 = Math.max(0, Math.floor((d - 450) / TROCO)), k1 = Math.floor((d + (leve ? 1500 : 2300)) / TROCO);
    trocos.forEach((g, k) => { if (k < k0 || k > k1) { if (g) libertar(g); trocos.delete(k); } });
    let feitos = 0;
    const kAtual = Math.floor(d / TROCO);
    const ordem = [];
    for (let k = k0; k <= k1; k++) ordem.push(k);
    ordem.sort((a, b) => Math.abs(a - kAtual) - Math.abs(b - kAtual));
    for (const k of ordem) {
      if (!trocos.has(k) && (feitos < 1 || primeiro || Math.abs(k - kAtual) <= 1)) { trocos.set(k, construirTroco(k)); feitos++; }
    }
    // ciclista
    const p = pt(d);
    const frente = pt(d + 1.2), tras = pt(d - 1.2);
    const pitch = Math.atan2(frente.y - tras.y, 2.4);
    const lateral = (e.fisica && e.fisica.inclinacaoLateral) || 0;
    ciclista.grupo.position.set(p.x + Math.cos(p.rumo) * 1.6, p.y - alt0 + 0.04, p.z + Math.sin(p.rumo) * 1.6);
    ciclista.grupo.rotation.set(lateral, Math.PI / 2 - p.rumo, pitch, 'YZX');
    ciclista.animar({
      angPedal: e.angPedal, angRoda: e.fisica ? e.fisica.angRoda : 0,
      dePe: e.fisica && e.fisica.dePe, encolhido: e.fisica && e.fisica.encolhido,
    }, dt);
    // câmara atrás e acima, a olhar para a estrada à frente
    const dist = e.camaraTv ? 9 : 6.5, alto = e.camaraTv ? 3.2 : 2.4;
    const pc = pt(Math.max(0, d - dist));
    const pa = pt(d + 9);
    const lc = 1.6 * 0.85;
    const alvoPos = new THREE.Vector3(pc.x + Math.cos(pc.rumo) * lc, Math.max(pc.y, p.y - 1) - alt0 + alto, pc.z + Math.sin(pc.rumo) * lc);
    const alvoOlhar = new THREE.Vector3(pa.x + Math.cos(pa.rumo) * 1.2, pa.y - alt0 + 1.0, pa.z + Math.sin(pa.rumo) * 1.2);
    const f = primeiro ? 1 : 1 - Math.exp(-dt * 4);
    camPos.lerp(alvoPos, f); camAlvo.lerp(alvoOlhar, f);
    if (primeiro) { camPos.copy(alvoPos); camAlvo.copy(alvoOlhar); }
    primeiro = false;
    atualizarBots(d, dt);
    camara.position.copy(camPos);
    camara.lookAt(camAlvo);
    ceu.position.copy(camara.position);
    if (montanhas) montanhas.position.set(camara.position.x, camara.position.y * 0.25, camara.position.z);
    nuvens.position.set(camara.position.x * 0.9, 0, camara.position.z * 0.9);
    mar.position.x = camara.position.x; mar.position.z = camara.position.z;
    sol.position.copy(ciclista.grupo.position).addScaledVector(dirSol, 30);
    sol.target.position.copy(ciclista.grupo.position);
    renderer.render(cena, camara);
  }

  return { definirCircuito, atualizar, redimensionar, renderer };
}

P.Mundo3D = { criarMundo };
window.dispatchEvent(new Event('pedalada-3d'));
