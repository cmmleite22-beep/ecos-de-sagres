// Gráficos novos da Pedalada: texturas fotográficas com relevo, árvores com folhagem, plantas rasteiras,
// céu fotográfico. Tudo o que aqui está é opcional: se as texturas não carregarem, o mundo usa o aspeto antigo.
// As texturas vêm da Poly Haven (CC0) e são montadas por tools/pedalada-real/montar.py.
import * as THREE from 'three';

const BASE = new URL('./real/', import.meta.url).href;
const SOL_CEU = { u: 0.592, el: 0.83 }; // onde está o sol na fotografia do céu (fração da volta, elevação em radianos)

function aleatorio(semente) {
  let s = (semente * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function carregarTextura(nome, opc) {
  return new Promise((ok, erro) => {
    new THREE.TextureLoader().load(BASE + nome, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (opc && opc.cor) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = (opc && opc.aniso) || 4;
      ok(t);
    }, undefined, () => erro(new Error('textura em falta: ' + nome)));
  });
}

// texturas de cidade: só se carregam quando se escolhe um circuito de cidade
export async function carregarCidade(real, renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const nomes = { fachadas: ['fachadas.webp', 1], fachadasN: ['fachadas_n.jpg', 0], fachadasM: ['fachadas_m.jpg', 0], telha: ['telha.jpg', 1], telhaN: ['telha_n.jpg', 0],
    paredes: ['paredes.jpg', 1], paredesN: ['paredes_n.jpg', 0], sujidade: ['sujidade.jpg', 0], grade: ['grade.jpg', 0],
    calcada: ['calcada.jpg', 1], calcadaN: ['calcada_n.jpg', 0], paralelo: ['paralelo.jpg', 1], paraleloN: ['paralelo_n.jpg', 0] };
  const chaves = Object.keys(nomes).filter((k) => !real.tex[k]); // a telha já vem com as casas de aldeia
  const lista = await Promise.all(chaves.map((k) => carregarTextura(nomes[k][0], { cor: !!nomes[k][1], aniso })));
  chaves.forEach((k, i) => { real.tex[k] = lista[i]; });
  return real;
}

// ---------- geometria: juntar peças num só BufferGeometry ----------
class Malha {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  vertice(x, y, z, nx, ny, nz, u, v) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); return this.p.length / 3 - 1; }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i);
    g.userData.partilhada = true;
    g.computeBoundingSphere();
    return g;
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

// tubo afunilado ao longo de uma lista de pontos [{p: Vector3, r}], para troncos e ramos
function tubo(m, pontos, lados, uvEsc) {
  const aneis = [];
  let vAc = 0;
  for (let k = 0; k < pontos.length; k++) {
    const p = pontos[k].p, r = pontos[k].r;
    const dir = _a.copy(pontos[Math.min(k + 1, pontos.length - 1)].p).sub(pontos[Math.max(k - 1, 0)].p).normalize();
    const lado = _b.set(1, 0, 0); if (Math.abs(dir.x) > 0.9) lado.set(0, 0, 1);
    const e1 = _c.crossVectors(dir, lado).normalize(), e2 = _d.crossVectors(dir, e1).normalize();
    if (k > 0) vAc += p.distanceTo(pontos[k - 1].p);
    const anel = [];
    for (let j = 0; j <= lados; j++) {
      const a = (j / lados) * Math.PI * 2, cx = Math.cos(a), sx = Math.sin(a);
      const nx = e1.x * cx + e2.x * sx, ny = e1.y * cx + e2.y * sx, nz = e1.z * cx + e2.z * sx;
      anel.push(m.vertice(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz, (j / lados) * uvEsc, vAc * 0.45));
    }
    aneis.push(anel);
  }
  for (let k = 0; k < aneis.length - 1; k++) for (let j = 0; j < lados; j++) {
    const a = aneis[k][j], b = aneis[k][j + 1], c = aneis[k + 1][j], d = aneis[k + 1][j + 1];
    m.i.push(a, c, b, b, c, d);
  }
}

// raízes: quatro ou cinco contrafortes a sair da base do tronco e a afundar no chão
function raizes(m, r, base, raioT, detalhe) {
  const n = 4 + Math.floor(r() * 2), f = r() * 6.28;
  for (let k = 0; k < n; k++) {
    const a = f + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.6, dx = Math.cos(a), dz = Math.sin(a), comp = raioT * (2.4 + r() * 1.4);
    tubo(m, [
      { p: new THREE.Vector3(base.x + dx * raioT * 0.3, base.y + 0.9, base.z + dz * raioT * 0.3), r: raioT * 0.42 },
      { p: new THREE.Vector3(base.x + dx * raioT * 1.1, base.y + 0.45, base.z + dz * raioT * 1.1), r: raioT * 0.36 },
      { p: new THREE.Vector3(base.x + dx * comp, base.y + 0.12, base.z + dz * comp), r: raioT * 0.14 },
      { p: new THREE.Vector3(base.x + dx * comp * 1.3, base.y - 0.05, base.z + dz * comp * 1.3), r: raioT * 0.04 },
    ], detalhe ? 6 : 4, 1);
  }
}

// cartão de folhagem: um retângulo com a base em «base», a crescer segundo «cima», com a largura segundo «lado».
// As normais apontam para fora da copa (centro → cartão), para a luz cair como numa copa redonda.
function cartao(m, base, cima, lado, alt, larg, cel, centro, ancora) {
  const [u0, v0, u1, v1] = cel;
  const o = ancora === 'centro' ? -0.5 : 0;
  const cantos = [[-0.5, o, u0, v0], [0.5, o, u1, v0], [-0.5, o + 1, u0, v1], [0.5, o + 1, u1, v1]];
  const ids = cantos.map(([sx, sy, u, v]) => {
    const x = base.x + lado.x * sx * larg + cima.x * sy * alt, y = base.y + lado.y * sx * larg + cima.y * sy * alt, z = base.z + lado.z * sx * larg + cima.z * sy * alt;
    let nx = x - centro.x, ny = y - centro.y + alt * 0.25, nz = z - centro.z;
    const l = Math.hypot(nx, ny, nz) || 1;
    return m.vertice(x, y, z, nx / l, ny / l, nz / l, u, v);
  });
  m.i.push(ids[0], ids[1], ids[2], ids[1], ids[3], ids[2]);
}

// volume da copa: bolhas irregulares (esferas com o raio a ondular) que enchem o interior da folhagem.
// Os cartões ficam só por fora, a dar o recorte das folhas; por dentro a copa tem corpo e sombra própria
// em vez de se verem planos cruzados. As cores dos vértices escurecem o fundo e o interior (oclusão).
function bolha(m, cor, c, rx, ry, rz, r, centroCopa, raioCopa) {
  const an = 7, se = 11, f1 = r() * 6.28, f2 = r() * 6.28, f3 = r() * 6.28, amp = 0.22 + r() * 0.12;
  const ids = [];
  const pt = (ux, uy, uz) => {
    const ond = 1 + amp * (Math.sin(ux * 3.1 + f1) * Math.sin(uz * 2.7 + f2) + 0.6 * Math.sin(uy * 4.3 + f3 + ux * 2.0));
    const x = c.x + ux * rx * ond, y = c.y + uy * ry * ond, z = c.z + uz * rz * ond;
    const i = m.vertice(x, y, z, ux, uy, uz, Math.atan2(uz, ux) * 0.8, y * 0.25);
    // oclusão: mais escuro em baixo e perto do centro da copa
    const dc = Math.hypot(x - centroCopa.x, (y - centroCopa.y) * 1.3, z - centroCopa.z) / raioCopa;
    const ao = Math.max(0.35, Math.min(1.08, 0.5 + 0.35 * (uy * 0.5 + 0.5) + 0.35 * Math.min(1, dc))) * (0.9 + r() * 0.2);
    cor.push(ao, ao, ao);
    return i;
  };
  const topo = pt(0, 1, 0);
  for (let a = 1; a < an; a++) {
    const th = (a / an) * Math.PI, sy = Math.cos(th), sr = Math.sin(th), anel = [];
    for (let k = 0; k < se; k++) { const ph = (k / se) * Math.PI * 2; anel.push(pt(Math.cos(ph) * sr, sy, Math.sin(ph) * sr)); }
    ids.push(anel);
  }
  const fundo = pt(0, -1, 0);
  for (let k = 0; k < se; k++) {
    const k2 = (k + 1) % se;
    m.i.push(topo, ids[0][k2], ids[0][k]);
    m.i.push(fundo, ids[an - 2][k], ids[an - 2][k2]);
    for (let a = 0; a < an - 2; a++) { const p0 = ids[a][k], p1 = ids[a][k2], q0 = ids[a + 1][k], q1 = ids[a + 1][k2]; m.i.push(p0, p1, q0, p1, q1, q0); }
  }
}
function geoVolume(m, cor) {
  const g = m.geo();
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  return g;
}
// enche um elipsoide (centro, raios) de bolhas: uma grande ao meio e outras à volta, achatadas por baixo
function copaDeBolhas(r, centro, rx, ry, n) {
  const m = new Malha(), cor = [], d = new THREE.Vector3(), c = new THREE.Vector3(), raio = Math.max(rx, ry);
  bolha(m, cor, centro, rx * 0.55, ry * 0.62, rx * 0.55, r, centro, raio);
  for (let k = 0; k < n; k++) {
    dirAleatoria(r, d, -0.4, 1);
    c.set(centro.x + d.x * rx * 0.52, centro.y + d.y * ry * 0.5, centro.z + d.z * rx * 0.52);
    const t = 0.3 + r() * 0.14, tv = Math.min(1.4, (rx / ry) * 0.85);
    bolha(m, cor, c, rx * t, ry * t * Math.max(1.1, tv), rx * t, r, centro, raio);
  }
  return geoVolume(m, cor);
}
// coluna de bolhas a afunilar (cedros, ciprestes, sequoias): segue a forma do cone dos ramos
function coneDeBolhas(r, H, y0, y1, raio0, n) {
  const m = new Malha(), cor = [], c = new THREE.Vector3(), centro = new THREE.Vector3(0, (y0 + y1) / 2, 0);
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1), y = y0 + (y1 - y0) * f, rr = raio0 * (1 - f * 0.85);
    const a = r() * 6.28, des = rr * 0.25;
    c.set(Math.cos(a) * des, y, Math.sin(a) * des);
    bolha(m, cor, c, rr * 0.75, (y1 - y0) / n * 1.3, rr * 0.75, r, centro, raio0 * 1.4);
  }
  return geoVolume(m, cor);
}

const CEL = { folhaA: [0.005, 0.505, 0.495, 0.995], folhaB: [0.505, 0.505, 0.995, 0.995], abeto: [0.005, 0.005, 0.495, 0.495], pinho: [0.505, 0.005, 0.995, 0.495] };
const CELR = { feto1: [0.01, 0.5, 0.24, 1], feto2: [0.26, 0.5, 0.49, 1], ervaAlta: [0.505, 0.5, 0.995, 0.99], ervaBaixa: [0.005, 0.0, 0.495, 0.49], arbusto: [0.505, 0.005, 0.995, 0.495] };

function dirAleatoria(r, alvo, minY, maxY) {
  const a = r() * Math.PI * 2, y = minY + r() * (maxY - minY), h = Math.sqrt(Math.max(0, 1 - y * y));
  return alvo.set(Math.cos(a) * h, y, Math.sin(a) * h);
}

// ---------- árvores ----------
function arvoreFolhosa(semente, detalhe, o) {
  o = o || {};
  const r = aleatorio(semente), tr = new Malha(), co = new Malha();
  const H = (o.H || 11) + r() * (o.Hv || 4), raioT = (0.34 + r() * 0.12) * (o.grosso || 1), tf = o.tf || 0.62, torto = o.torto || 0.5;
  const tronco = [];
  let x = 0, z = 0;
  for (let k = 0; k <= 5; k++) {
    const y = (k / 5) * H * tf;
    tronco.push({ p: new THREE.Vector3(x, y - 0.4, z), r: raioT * (1 - 0.5 * k / 5) * (k === 0 ? 1.35 : 1) });
    x += (r() - 0.5) * torto; z += (r() - 0.5) * torto;
  }
  tubo(tr, tronco, detalhe ? 12 : 7, 2);
  raizes(tr, r, tronco[0].p, raioT, detalhe);
  const topo = tronco[tronco.length - 1].p;
  const centro = new THREE.Vector3(topo.x, H * (o.cy || 0.72), topo.z);
  const rx = H * (o.rx || 0.36), ry = H * (o.ry || 0.3);
  const volume = copaDeBolhas(r, centro, rx, ry, detalhe ? 14 : 8);
  // pernadas a abrir do tronco para dentro da copa
  const nPern = detalhe ? 6 : 4;
  const pontas = [];
  for (let k = 0; k < nPern; k++) {
    const de = tronco[2 + (k % 3)].p;
    const d = dirAleatoria(r, new THREE.Vector3(), 0.35, 0.85);
    const comp = H * (0.28 + r() * 0.16);
    const meio = de.clone().addScaledVector(d, comp * 0.5).add(new THREE.Vector3(0, comp * 0.1, 0));
    const fim = de.clone().addScaledVector(d, comp).add(new THREE.Vector3(0, comp * 0.25, 0));
    tubo(tr, [{ p: de.clone(), r: raioT * 0.42 }, { p: meio, r: raioT * 0.26 }, { p: fim, r: raioT * 0.08 }], detalhe ? 7 : 5, 1);
    pontas.push(meio, fim);
  }
  // cartões de folhagem: só na casca de fora (o interior é o volume de bolhas)
  const n = detalhe ? 110 : 55;
  const d = new THREE.Vector3(), lado = new THREE.Vector3(), base = new THREE.Vector3(), cima = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    dirAleatoria(r, d, -0.35, 1);
    const fr = 0.7 + r() * 0.3;
    base.set(centro.x + d.x * rx * fr, centro.y + d.y * ry * fr, centro.z + d.z * rx * fr);
    if (k < pontas.length * 2) base.copy(pontas[k % pontas.length]);
    cima.copy(d); cima.y += 0.25 - r() * 0.5; cima.normalize();
    dirAleatoria(r, lado, -0.5, 0.5); lado.cross(cima).normalize();
    const tam = H * (0.15 + r() * 0.08);
    cartao(co, base, cima, lado, tam, tam * 1.05, r() < 0.5 ? CEL.folhaA : CEL.folhaB, centro);
  }
  return { tronco: tr.geo(), copa: co.geo(), volume, casca: 'casca', altura: H, largura: rx * 3.3 };
}

function arvoreCedro(semente, detalhe, o) {
  o = o || {};
  const r = aleatorio(semente), tr = new Malha(), co = new Malha();
  const H = (o.H || 15) + r() * (o.Hv || 6), raioT = o.raio ? o.raio * (0.9 + r() * 0.2) : 0.3 + r() * 0.08;
  const tronco = [];
  for (let k = 0; k <= 4; k++) tronco.push({ p: new THREE.Vector3((r() - 0.5) * 0.15 * k, (k / 4) * H * 0.96 - 0.4, (r() - 0.5) * 0.15 * k), r: raioT * (1 - 0.92 * k / 4) * (k === 0 ? (o.raio ? 1.55 : 1.3) : 1) });
  if (o.raio) tronco.splice(1, 0, { p: new THREE.Vector3(0, H * 0.05, 0), r: raioT * 1.08 });
  tubo(tr, tronco, detalhe ? (o.raio ? 14 : 10) : 6, o.raio ? 5 : 2);
  if (o.raio) raizes(tr, r, tronco[0].p, raioT, detalhe);
  const centro = new THREE.Vector3(0, H * 0.5, 0);
  const volume = coneDeBolhas(r, H, H * ((o.base || 0.16) + 0.04), H * 0.88, H * (o.largura || 0.62) * 0.36, detalhe ? 9 : 6);
  const niveis = detalhe ? 13 : 8, porNivel = detalhe ? 6 : 5;
  const d = new THREE.Vector3(), lado = new THREE.Vector3(), base = new THREE.Vector3(), cima = new THREE.Vector3();
  for (let k = 0; k < niveis; k++) {
    const f = k / (niveis - 1), y = H * ((o.base || 0.16) + (o.sobe ? 0.72 : 0.8) * f);
    const comp = H * (o.abre || 0.3) * (1 - f * (o.sobe ? 0.6 : 0.86)) * (0.85 + r() * 0.3);
    const fase = r() * 6.28;
    for (let j = 0; j < porNivel; j++) {
      const a = fase + (j / porNivel) * Math.PI * 2 + (r() - 0.5) * 0.5;
      if (o.sobe) d.set(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(); else d.set(Math.cos(a), -0.18 - 0.3 * (1 - f) + (r() - 0.5) * 0.15, Math.sin(a)).normalize();
      base.set(0, y + (r() - 0.5) * 0.6, 0).addScaledVector(d, -comp * 0.06);
      cima.copy(d);
      lado.set(-Math.sin(a), 0, Math.cos(a));
      // dois cartões cruzados por ramo, para ter corpo de qualquer lado
      cartao(co, base, cima, lado, comp, comp * (o.larg || 0.8), CEL.abeto, centro);
      if (detalhe && k % 2 === 0) { lado.set(0, 1, 0).addScaledVector(d, -d.y).normalize(); cartao(co, base, cima, lado, comp, comp * 0.62, CEL.abeto, centro); }
    }
  }
  // ponta
  base.set(0, H * 0.9, 0); cima.set(0, 1, 0);
  cartao(co, base, cima, lado.set(1, 0, 0), H * 0.14, H * 0.11, CEL.abeto, centro);
  cartao(co, base, cima, lado.set(0, 0, 1), H * 0.14, H * 0.11, CEL.abeto, centro);
  return { tronco: tr.geo(), copa: co.geo(), volume, casca: o.casca || 'cascaPinho', altura: H * 1.05, largura: H * (o.largura || 0.62) };
}

function arvorePinheiro(semente, detalhe, o) {
  o = o || {};
  const r = aleatorio(semente), tr = new Malha(), co = new Malha();
  const H = (o.H || 16) + r() * (o.Hv || 6), raioT = 0.32 + r() * 0.1;
  const tronco = [];
  let x = 0, z = 0;
  for (let k = 0; k <= 5; k++) {
    tronco.push({ p: new THREE.Vector3(x, (k / 5) * H * 0.82 - 0.4, z), r: raioT * (1 - 0.6 * k / 5) * (k === 0 ? 1.3 : 1) });
    x += (r() - 0.5) * 0.7; z += (r() - 0.5) * 0.7;
  }
  tubo(tr, tronco, detalhe ? 12 : 7, 2);
  raizes(tr, r, tronco[0].p, raioT, detalhe);
  const topo = tronco[tronco.length - 1].p;
  const centro = new THREE.Vector3(topo.x, H * 0.84, topo.z);
  const d = new THREE.Vector3(), lado = new THREE.Vector3(), base = new THREE.Vector3(), cima = new THREE.Vector3();
  const nPern = detalhe ? 7 : 5;
  for (let k = 0; k < nPern; k++) {
    const de = tronco[3 + (k % 3)].p;
    dirAleatoria(r, d, 0.15, 0.6);
    const comp = H * (0.18 + r() * 0.1);
    const fim = de.clone().addScaledVector(d, comp);
    tubo(tr, [{ p: de.clone(), r: raioT * 0.3 }, { p: fim, r: raioT * 0.06 }], detalhe ? 7 : 5, 1);
  }
  const n = detalhe ? 46 : 26, rx = H * (o.rx || 0.27), ry = H * (o.ry || 0.13);
  const volume = copaDeBolhas(r, centro, rx * 0.85, ry * 1.1, detalhe ? 8 : 5);
  for (let k = 0; k < n; k++) {
    dirAleatoria(r, d, -0.2, 1);
    const fr = 0.65 + r() * 0.35;
    base.set(centro.x + d.x * rx * fr, centro.y + d.y * ry * fr, centro.z + d.z * rx * fr);
    dirAleatoria(r, cima, 0.2, 1);
    dirAleatoria(r, lado, -0.3, 0.3); lado.cross(cima).normalize();
    const tam = H * (0.16 + r() * 0.07);
    cartao(co, base, cima, lado, tam, tam, CEL.pinho, centro, 'centro');
  }
  return { tronco: tr.geo(), copa: co.geo(), volume, casca: 'cascaPinho', altura: H, largura: rx * 3.0 };
}

// sobreiro e oliveira: baixos, tronco grosso e torto, copa larga
const arvoreSobreiro = (semente, detalhe) => arvoreFolhosa(semente, detalhe, { H: 6.5, Hv: 2.5, tf: 0.5, cy: 0.7, rx: 0.5, ry: 0.27, torto: 1.0, grosso: 1.45 });
// pinheiro-manso: tronco nu e copa em chapéu de sol
const arvoreManso = (semente, detalhe) => arvorePinheiro(semente, detalhe, { H: 11, Hv: 4, rx: 0.4, ry: 0.075 });
// cipreste: coluna estreita, com os ramos a subir colados ao tronco
const arvoreCipreste = (semente, detalhe) => arvoreCedro(semente, detalhe, { H: 11, Hv: 5, sobe: true, abre: 0.3, larg: 0.3, base: 0.03, largura: 0.2 });
// sequoia: tronco enorme e avermelhado, com a copa lá no alto (há-as no parque da Pena)
const arvoreSequoia = (semente, detalhe) => arvoreCedro(semente, detalhe, { H: 30, Hv: 8, raio: 1.0, base: 0.4, abre: 0.17, largura: 0.36, casca: 'sequoia' });
// palmeira: tronco alto e uma coroa de frondes em arco (a folha é a do feto, em grande)
function arvorePalmeira(semente) {
  const r = aleatorio(semente), tr = new Malha(), co = new Malha();
  const H = 8 + r() * 3.5, raioT = 0.24;
  const tronco = [];
  const cx = (r() - 0.5) * 1.4, cz = (r() - 0.5) * 1.4;
  for (let k = 0; k <= 5; k++) { const f = k / 5; tronco.push({ p: new THREE.Vector3(cx * f * f, f * H - 0.4, cz * f * f), r: raioT * (k === 0 ? 1.5 : 1.05 - 0.2 * f) }); }
  tubo(tr, tronco, 7, 2);
  const topo = tronco[5].p, n = 17;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 * 2 + r() * 0.5, comp = 3.1 + r() * 1.1, larg = comp * 0.2, ergue = k < 6 ? 0.9 : k < 12 ? 0.45 : 0.05;
    const cel = r() < 0.5 ? CELR.feto1 : CELR.feto2;
    const dx = Math.cos(a), dz = Math.sin(a), lx = -dz, lz = dx;
    const pts = [[0, 0], [0.3, 0.3 * ergue + 0.05], [0.62, 0.42 * ergue], [0.86, 0.36 * ergue - 0.14], [1.0, 0.2 * ergue - 0.36]];
    let ant = null;
    pts.forEach(([f, h], q) => {
      const x = topo.x + dx * f * comp, z = topo.z + dz * f * comp, y = topo.y + h * comp;
      const v = cel[1] + (cel[3] - cel[1]) * (q / 4), w = larg * (q === 0 ? 0.5 : q === 4 ? 0.5 : 1);
      const e = co.vertice(x - lx * w, y, z - lz * w, dx * 0.4, 0.9, dz * 0.4, cel[0], v), d = co.vertice(x + lx * w, y, z + lz * w, dx * 0.4, 0.9, dz * 0.4, cel[2], v);
      if (ant) co.i.push(ant[0], ant[1], e, ant[1], d, e);
      ant = [e, d];
    });
  }
  return { tronco: tr.geo(), copa: co.geo(), casca: 'cascaPinho', folha: 'palma', altura: H + 2.6, largura: 8.4 };
}

// ---------- plantas rasteiras ----------
function feto(semente) {
  const r = aleatorio(semente), m = new Malha();
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r() * 0.6, comp = 0.8 + r() * 0.5, larg = comp * 0.36;
    const cel = r() < 0.5 ? CELR.feto1 : CELR.feto2;
    const dx = Math.cos(a), dz = Math.sin(a), lx = -dz, lz = dx;
    // fronde em arco: três troços, a subir e depois a pender
    const pts = [[0, 0], [0.38, 0.5], [0.75, 0.62], [1.05, 0.42]];
    let ant = null;
    pts.forEach(([f, h], q) => {
      const cx = dx * f * comp, cz = dz * f * comp, cy = h * comp;
      const v = cel[1] + (cel[3] - cel[1]) * (q / 3);
      const w = larg * (q === 3 ? 0.55 : 1);
      const e = m.vertice(cx - lx * w, cy, cz - lz * w, 0, 1, 0, cel[0], v), d = m.vertice(cx + lx * w, cy, cz + lz * w, 0, 1, 0, cel[2], v);
      if (ant) m.i.push(ant[0], ant[1], e, ant[1], d, e);
      ant = [e, d];
    });
  }
  return m.geo();
}
function tufo(cel, larg, alt, n, semente, inclinar) {
  const r = aleatorio(semente), m = new Malha();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI + r() * 0.4, dx = Math.cos(a), dz = Math.sin(a);
    const ox = (r() - 0.5) * larg * 0.3, oz = (r() - 0.5) * larg * 0.3;
    const tx = -dz * inclinar * (r() - 0.5) * alt, tz = dx * inclinar * (r() - 0.5) * alt;
    const e0 = m.vertice(ox - dx * larg / 2, 0, oz - dz * larg / 2, 0, 1, 0, cel[0], cel[1]), d0 = m.vertice(ox + dx * larg / 2, 0, oz + dz * larg / 2, 0, 1, 0, cel[2], cel[1]);
    const e1 = m.vertice(ox - dx * larg / 2 + tx, alt, oz - dz * larg / 2 + tz, 0, 1, 0, cel[0], cel[3]), d1 = m.vertice(ox + dx * larg / 2 + tx, alt, oz + dz * larg / 2 + tz, 0, 1, 0, cel[2], cel[3]);
    m.i.push(e0, d0, e1, d0, d1, e1);
  }
  return m.geo();
}
function arbusto(semente) {
  const r = aleatorio(semente), m = new Malha();
  const centro = new THREE.Vector3(0, 0.45, 0), d = new THREE.Vector3(), lado = new THREE.Vector3(), base = new THREE.Vector3(), cima = new THREE.Vector3();
  for (let k = 0; k < 16; k++) {
    dirAleatoria(r, d, 0, 1);
    base.set(d.x * 0.68, 0.3 + d.y * 0.52, d.z * 0.68);
    dirAleatoria(r, cima, 0.3, 1);
    dirAleatoria(r, lado, -0.3, 0.3); lado.cross(cima).normalize();
    cartao(m, base, cima, lado, 0.62, 0.62, CELR.arbusto, centro, 'centro');
  }
  return m.geo();
}
// o corpo do arbusto: bolhas por dentro dos cartões
const arbustoVolume = (semente) => copaDeBolhas(aleatorio(semente + 101), new THREE.Vector3(0, 0.42, 0), 0.62, 0.44, 4);
// bardo de vinha: seis metros de videiras em espaldeira, com esteios
function bardoVinha(semente) {
  const r = aleatorio(semente), m = new Malha();
  const centro = new THREE.Vector3(0, -1.2, 0), base = new THREE.Vector3(), cima = new THREE.Vector3(), lado = new THREE.Vector3();
  for (let k = 0; k < 4; k++) {
    base.set(-2.33 + k * 1.55 + (r() - 0.5) * 0.2, 0.2 + r() * 0.15, (k % 2 ? 0.14 : -0.14));
    cima.set((r() - 0.5) * 0.2, 1, (k % 2 ? 0.2 : -0.2)).normalize();
    lado.set(1, 0, (r() - 0.5) * 0.3).normalize();
    cartao(m, base, cima, lado, 1.5 + r() * 0.25, 1.75, k % 2 ? CEL.folhaA : CEL.folhaB, centro);
  }
  return m.geo();
}
// cabeças de flor da hortênsia: bolas facetadas pousadas na copa do arbusto (a cor vem de cada exemplar)
function floresHortensia(semente) {
  const r = aleatorio(semente), pos = [], nor = [];
  const bola = new THREE.IcosahedronGeometry(1, 1), P = bola.attributes.position, N = bola.attributes.normal;
  for (let k = 0; k < 16; k++) {
    const a = r() * Math.PI * 2, el = 0.15 + r() * 1.2, R = 0.62 + r() * 0.12, t = 0.15 + r() * 0.07;
    const cx = Math.cos(a) * Math.cos(el) * R, cy = 0.42 + Math.sin(el) * R * 0.75, cz = Math.sin(a) * Math.cos(el) * R;
    for (let i = 0; i < P.count; i++) { pos.push(cx + P.getX(i) * t, cy + P.getY(i) * t * 0.8, cz + P.getZ(i) * t); nor.push(N.getX(i), N.getY(i), N.getZ(i)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.userData.partilhada = true;
  return g;
}
// ---------- casa de aldeia: paredes caiadas, barra e molduras de cor, telhado de telha, chaminé ----------
// caixa com UV em metros (para a telha e a pedra não esticarem)
function caixaM(m, cx, cy, cz, w, h, d, esc) {
  const e = esc || 2, x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy, y1 = cy + h, z0 = cz - d / 2, z1 = cz + d / 2;
  const face = (a, b, c, dd, n, lu, lv) => {
    const i0 = m.vertice(a[0], a[1], a[2], n[0], n[1], n[2], 0, 0), i1 = m.vertice(b[0], b[1], b[2], n[0], n[1], n[2], lu / e, 0);
    const i2 = m.vertice(c[0], c[1], c[2], n[0], n[1], n[2], 0, lv / e), i3 = m.vertice(dd[0], dd[1], dd[2], n[0], n[1], n[2], lu / e, lv / e);
    m.i.push(i0, i1, i2, i1, i3, i2);
  };
  face([x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1], w, h);
  face([x1, y0, z0], [x0, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], w, h);
  face([x1, y0, z1], [x1, y0, z0], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], d, h);
  face([x0, y0, z0], [x0, y0, z1], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0], d, h);
  face([x0, y1, z1], [x1, y1, z1], [x0, y1, z0], [x1, y1, z0], [0, 1, 0], w, d);
}
// tipos de casa de aldeia. Todas têm paredes, telhado de duas águas, portas e janelas com portadas;
// mudam as medidas, os pisos, a pedra, o telhado e as chaminés. A cor de cada exemplar pinta a malha «bar».
//  terrea / terreaL: casa térrea caiada com barra e cunhais de cor (duas plantas)
//  dois: casa de dois pisos com sacada de ferro ao centro
//  xisto: casa de pedra da serra (xisto/granito), janelas pequenas de madeira pintada, telhado de lousa
//  monte: monte alentejano, comprido e baixo, barra alta, duas chaminés largas
//  acores: casa açoriana caiada com cunhais, molduras e soco de basalto, portadas de cor
const TIPOS_CASA = {
  terrea: { w: 7.6, d: 6, pisos: 1, hp: 3.1, alt: 1.9, barra: 0.72, cunhais: 'cor', mold: 'cor', chamines: [[0.3, 'alentejana']], porta: 0.45 },
  dois: { w: 8.2, d: 7, pisos: 2, hp: 2.9, alt: 2.1, barra: 0.6, cunhais: 'cor', mold: 'cor', portadas: true, chamines: [[0.32, 'simples']], porta: 0.5, sacada: true },
  xisto: { w: 7.2, d: 6.2, pisos: 1, hp: 2.9, alt: 1.6, barra: 0, cunhais: null, mold: 'cor', pedra: true, jan: 0.72, portadas: true, chamines: [[-0.3, 'pedra']], porta: 0.55, bei: 0.28 },
  monte: { w: 17, d: 6.6, pisos: 1, hp: 2.8, alt: 1.45, barra: 0.95, cunhais: 'cor', mold: 'cor', chamines: [[-0.33, 'alentejana'], [0.26, 'alentejana']], porta: 0.45, porta2: 0.77, passo: 3.2 },
  acores: { w: 8, d: 6.4, pisos: 1, hp: 3.2, alt: 2.0, barra: 0.45, cunhais: 'pedra', mold: 'pedra', portadas: true, chamines: [[-0.32, 'simples']], porta: 0.5 },
};
// quatro variantes de cada estilo: mudam a largura, os pisos, a porta, o anexo (−1/+1 = de que lado) e o telhado
const VARIANTES_CASA = {
  terrea: [{}, { w: 9.6, porta: 0.62, chamines: [[-0.3, 'alentejana']] }, { w: 7, pisos: 2, hp: 2.8, chamines: [[0.3, 'simples']], portadas: true }, { w: 7.8, anexo: 1, porta: 0.3 }],
  dois: [{}, { w: 10.4, sacada: false, varanda: true, porta: 0.3 }, { w: 6.6, anexo: -1, sacada: false, alt: 2.5 }, { w: 9, porta: 0.72, chamines: [[-0.3, 'simples'], [0.35, 'simples']] }],
  xisto: [{}, { w: 6.4, pisos: 2, hp: 2.6 }, { w: 9.4, anexo: 1, porta: 0.3 }, { w: 5.6, alt: 1.3, porta: 0.5, chamines: [[0.25, 'pedra']] }],
  monte: [{}, { w: 12.5, anexo: 1, porta2: undefined, chamines: [[-0.25, 'alentejana']] }, { w: 21, chamines: [[-0.38, 'alentejana'], [0, 'alentejana'], [0.34, 'alentejana']], porta: 0.3, porta2: 0.66 }, { w: 10.5, d: 7.4, alt: 1.7, porta2: undefined, anexo: -1 }],
  acores: [{}, { pisos: 2, hp: 2.9, w: 7.6 }, { w: 10, anexo: 1, porta: 0.35 }, { w: 6.8, alt: 2.4, porta: 0.42, chamines: [[0.3, 'simples']] }],
};
function casaAldeia(tipo, k) {
  const o = Object.assign({}, TIPOS_CASA[tipo], VARIANTES_CASA[tipo][k || 0]);
  const par = new Malha(), bar = new Malha(), tel = new Malha(), vid = new Malha(), mad = new Malha(), ped = new Malha();
  const { w, d, alt } = o, bei = o.bei || 0.38, h = o.hp * o.pisos, J = o.jan || 1;
  const mCunhal = o.cunhais === 'pedra' ? ped : bar, mMold = o.mold === 'pedra' ? ped : bar;
  caixaM(par, 0, 0, 0, w, h, d);
  // empenas (triângulos por cima das paredes dos topos)
  [-1, 1].forEach((k) => {
    const x = k * w / 2, a = par.vertice(x, h, k * d / 2, k, 0, 0, 0, 0), b = par.vertice(x, h, -k * d / 2, k, 0, 0, d / 2, 0), c = par.vertice(x, h + alt, 0, k, 0, 0, d / 4, alt / 2);
    par.i.push(a, b, c);
  });
  // barra (soco), cunhais e cimalha
  if (o.barra) caixaM(o.cunhais === 'pedra' ? ped : bar, 0, 0, 0, w + 0.1, o.barra, d + 0.1);
  if (o.cunhais) {
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, k]) => caixaM(mCunhal, i * (w / 2 - 0.12), o.barra, k * (d / 2 - 0.12), 0.36, h - o.barra, 0.36));
    caixaM(mCunhal, 0, h - 0.16, 0, w + 0.16, 0.16, d + 0.16);
    if (o.pisos > 1) caixaM(mCunhal, 0, o.hp - 0.1, 0, w + 0.08, 0.12, d + 0.08); // friso entre pisos
  }
  // telhado de duas águas com beiral
  [-1, 1].forEach((k) => {
    const z0 = k * (d / 2 + bei), y0 = h - bei * alt / (d / 2), comp = Math.hypot(d / 2 + bei, alt + bei * alt / (d / 2));
    const n = new THREE.Vector3(0, d / 2, k * alt).normalize(), x0 = -w / 2 - bei, x1 = w / 2 + bei;
    const a = tel.vertice(x0, y0 + 0.06, z0, n.x, n.y, n.z, 0, 0), b = tel.vertice(x1, y0 + 0.06, z0, n.x, n.y, n.z, (x1 - x0) / 2.2, 0);
    const c = tel.vertice(x0, h + alt + 0.06, 0, n.x, n.y, n.z, 0, comp / 2.2), e = tel.vertice(x1, h + alt + 0.06, 0, n.x, n.y, n.z, (x1 - x0) / 2.2, comp / 2.2);
    if (k > 0) tel.i.push(a, b, c, b, e, c); else tel.i.push(b, a, e, a, c, e);
  });
  caixaM(tel, 0, h + alt, 0, w + 2 * bei, 0.12, 0.3, 2.2);
  // chaminés: alentejana (larga, caiada, com remate de cor), simples (estreita, caiada) ou de pedra
  o.chamines.forEach(([fx, est]) => {
    const cx = fx * w, z = -d / 4, yb = h + alt * 0.5 - 0.2;
    if (est === 'alentejana') { caixaM(par, cx, yb, z, 1.25, h + alt + 1.0 - yb, 0.75); caixaM(bar, cx, h + alt + 1.0, z, 1.4, 0.14, 0.9); caixaM(par, cx, h + alt + 1.14, z, 0.9, 0.3, 0.5); }
    else if (est === 'pedra') { caixaM(par, cx, yb, z, 0.8, h + alt + 0.9 - yb, 0.7); caixaM(tel, cx, h + alt + 0.9, z, 0.95, 0.1, 0.85, 2.2); }
    else { caixaM(par, cx, yb, z, 0.7, h + alt + 0.8 - yb, 0.55); caixaM(mCunhal, cx, h + alt + 0.8, z, 0.82, 0.12, 0.67); }
  });
  // janela: moldura, vidro, caixilho branco, peitoril e (às vezes) portadas abertas encostadas à parede
  const janela = (x, z, k, lado, y0) => { // k = +1 frente, −1 trás; lado: nas paredes dos topos
    const P = (m, dx, y, prof, lw, lh, esp) => (lado ? caixaM(m, x + lado * prof, y0 + y, z + dx, esp, lh, lw) : caixaM(m, x + dx, y0 + y, z + k * prof, lw, lh, esp));
    const lw = 1.3 * J, lh = 1.62 * J, gw = 0.98 * J, gh = 1.34 * J, yb = 1.12 * (o.pisos > 1 ? 0.85 : 1);
    P(mMold, 0, yb, 0.03, lw, lh, 0.08); P(vid, 0, yb + 0.14, 0.05, gw, gh, 0.08);
    P(o.pedra ? mad : par, 0, yb + 0.14, 0.06, 0.06, gh, 0.09); P(o.pedra ? mad : par, 0, yb + 0.14 + gh / 2, 0.06, gw, 0.06, 0.09);
    P(o.pedra ? ped : o.mold === 'pedra' ? ped : par, 0, yb - 0.12, 0.07, lw + 0.12, 0.12, 0.16);
    if (o.portadas && !lado) [-1, 1].forEach((sx) => P(bar, sx * (lw / 2 + gw / 4 + 0.04), yb + 0.08, 0.06, gw / 2, gh + 0.06, 0.05));
  };
  // vãos da fachada: igualmente espaçados pela largura; no rés-do-chão a porta toma o lugar de uma janela
  const passo = o.passo || 2.5, n = Math.max(2, Math.round((w - 1.4) / passo)), vaos = [];
  for (let i = 0; i < n; i++) vaos.push(-w / 2 + 0.7 + (i + 0.5) * (w - 1.4) / n);
  const perto = (x, f) => f !== undefined && Math.abs(x - (f - 0.5) * w) < 1.25;
  const px1 = (o.porta - 0.5) * w, px2 = o.porta2 !== undefined ? (o.porta2 - 0.5) * w : undefined;
  const meio = vaos.reduce((m, x) => (Math.abs(x) < Math.abs(m) ? x : m), vaos[0]);
  for (let piso = 0; piso < o.pisos; piso++) {
    vaos.forEach((x) => {
      if (piso === 0 && (perto(x, o.porta) || perto(x, o.porta2))) return;
      if (piso > 0 && o.sacada && x === meio) return;
      janela(x, d / 2, 1, 0, piso * o.hp);
    });
    vaos.filter((x, i) => i % 2 === (piso % 2)).forEach((x) => janela(x, -d / 2, -1, 0, piso * o.hp));
  }
  if (!o.anexo || o.anexo !== 1) janela(w / 2, 0.2, 0, 1, 0);
  if (!o.anexo || o.anexo !== -1) janela(-w / 2, -0.3, 0, -1, 0);
  // portas: moldura, madeira, postigo de vidro e degrau
  const porta = (px) => {
    caixaM(mMold, px, 0, d / 2 + 0.03, 1.5, 2.5, 0.08); caixaM(o.pedra ? bar : mad, px, 0.08, d / 2 + 0.05, 1.08, 2.2, 0.08);
    caixaM(o.pedra || o.mold === 'pedra' ? ped : par, px, 0, d / 2 + 0.3, 1.7, 0.1, 0.5); caixaM(vid, px, 1.55, d / 2 + 0.06, 0.6, 0.5, 0.09);
  };
  porta(px1); if (px2 !== undefined) porta(px2);
  // anexo de um lado (palheiro, forno, arrumos): mais baixo, telhado de uma água, portão de madeira
  if (o.anexo) {
    const k = o.anexo, aw = 3.4, ad = d - 0.8, ah = Math.min(2.5, o.hp - 0.3), cx = k * (w / 2 + aw / 2);
    caixaM(par, cx, 0, -0.2, aw, ah, ad);
    if (o.barra) caixaM(o.cunhais === 'pedra' ? ped : bar, cx, 0, -0.2, aw + 0.06, o.barra, ad + 0.06);
    const xi = k * w / 2, xo = k * (w / 2 + aw + 0.35), yi = ah + 0.55, yo = ah - 0.05, z0 = -0.2 - ad / 2 - 0.3, z1 = -0.2 + ad / 2 + 0.3;
    const n = new THREE.Vector3(k * (yi - yo), aw + 0.35, 0).normalize(), L = Math.hypot(aw + 0.35, yi - yo) / 2.2;
    const A = tel.vertice(xi, yi, z0, n.x, n.y, n.z, 0, L), B = tel.vertice(xi, yi, z1, n.x, n.y, n.z, (z1 - z0) / 2.2, L);
    const C = tel.vertice(xo, yo, z0, n.x, n.y, n.z, 0, 0), D = tel.vertice(xo, yo, z1, n.x, n.y, n.z, (z1 - z0) / 2.2, 0);
    if (k > 0) tel.i.push(A, B, C, B, D, C); else tel.i.push(B, A, D, A, C, D);
    // as duas paredes da frente/trás sobem até ao telhado inclinado
    [z0 + 0.3, z1 - 0.3].forEach((z, j) => { const s2 = j ? 1 : -1, a2 = par.vertice(xi, ah, z, 0, 0, s2, 0, 0), b2 = par.vertice(k * (w / 2 + aw), ah, z, 0, 0, s2, 1, 0), c2 = par.vertice(xi, yi - 0.05, z, 0, 0, s2, 0, 0.3); if ((k > 0) === (j === 1)) par.i.push(a2, b2, c2); else par.i.push(b2, a2, c2); });
    caixaM(mMold, cx, 0, -0.2 + ad / 2 + 0.03, 2.2, 2.1, 0.08); caixaM(o.pedra ? bar : mad, cx, 0.05, -0.2 + ad / 2 + 0.05, 1.9, 1.95, 0.08);
  }
  // varanda corrida de madeira no piso de cima
  if (o.varanda) {
    const y = o.hp;
    caixaM(par, 0, y - 0.02, d / 2 + 0.55, w * 0.7, 0.14, 1.1);
    caixaM(mad, 0, y + 1.0, d / 2 + 1.06, w * 0.7, 0.07, 0.07);
    for (let x = -w * 0.35; x <= w * 0.35 + 0.01; x += 0.25) caixaM(mad, x, y + 0.12, d / 2 + 1.06, 0.04, 0.88, 0.04);
  }
  // sacada de ferro no piso de cima: laje, grade e porta envidraçada
  if (o.sacada && o.pisos > 1) {
    const sx = meio, y = o.hp;
    caixaM(mMold, sx, y + 0.05, d / 2 + 0.03, 1.4, 2.3, 0.08); caixaM(vid, sx, y + 0.15, d / 2 + 0.05, 1.0, 2.05, 0.08);
    caixaM(ped.p.length ? ped : par, sx, y - 0.02, d / 2 + 0.35, 1.9, 0.12, 0.7);
    caixaM(mad, sx, y + 1.0, d / 2 + 0.68, 1.9, 0.05, 0.05);
    for (let i = 0; i <= 8; i++) caixaM(mad, sx - 0.92 + i * 0.23, y + 0.1, d / 2 + 0.68, 0.03, 0.9, 0.03);
    [-1, 1].forEach((k) => { caixaM(mad, sx + k * 0.93, y + 1.0, d / 2 + 0.36, 0.05, 0.05, 0.64); for (let i = 1; i <= 2; i++) caixaM(mad, sx + k * 0.93, y + 0.1, d / 2 + 0.03 + i * 0.22, 0.03, 0.9, 0.03); });
  }
  return { par: par.geo(), bar: bar.geo(), tel: tel.geo(), vid: vid.geo(), mad: mad.geo(), ped: ped.p.length ? ped.geo() : null };
}

// raiz com ~3,4 m ao longo de x, ondulada e a afinar para as pontas, com um ramo; o eixo fica à altura 0 (meio enterrada)
function raiz(semente) {
  const r = aleatorio(semente);
  const tubo = (pts, r0, r1) => {
    const curva = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curva, 18, 1, 6, false);
    const p = g.attributes.position, n = g.attributes.normal;
    // afina ao longo do comprimento (a TubeGeometry faz anéis de 7 vértices por segmento)
    for (let i = 0; i < p.count; i++) {
      const anel = Math.floor(i / 7) / 18, c = curva.getPointAt(Math.min(1, anel));
      const rr = r0 + (r1 - r0) * anel;
      p.setXYZ(i, c.x + n.getX(i) * rr, c.y + n.getY(i) * rr, c.z + n.getZ(i) * rr);
    }
    g.computeVertexNormals();
    return g;
  };
  const pts = [];
  for (let k = 0; k <= 6; k++) pts.push(new THREE.Vector3(-1.7 + k * 0.57, Math.sin(k * 1.3 + r() * 3) * 0.035, (r() - 0.5) * 0.35));
  const g1 = tubo(pts, 0.12, 0.04);
  const b = pts[2 + Math.floor(r() * 3)];
  const g2 = tubo([b, new THREE.Vector3(b.x + 0.35, 0, b.z + 0.3 + r() * 0.2), new THREE.Vector3(b.x + 0.7 + r() * 0.4, -0.01, b.z + 0.75)], 0.07, 0.025);
  const g = juntarGeos([g1, g2]);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i));
  g.userData.partilhada = true;
  return g;
}
// pedra com forma própria: ruído 3D a desfazer a esfera, cortes planos que dão as faces partidas (como nas pedras
// de verdade), esticada de forma diferente em cada variante; as UV seguem a face (sem riscas a dar a volta)
function ruido3(semente) {
  const h = (x, y, z) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647 + semente * 144665) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const sv = (t) => t * t * (3 - 2 * t);
  const v = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sv(x - X), w = sv(y - Y), t = sv(z - Z);
    const l = (a, b, k) => a + (b - a) * k;
    return l(l(l(h(X, Y, Z), h(X + 1, Y, Z), u), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), w), l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), w), t) * 2 - 1;
  };
  return (x, y, z) => v(x, y, z) * 0.55 + v(x * 2.1, y * 2.1, z * 2.1) * 0.3 + v(x * 4.3, y * 4.3, z * 4.3) * 0.15;
}
function pedraForma(semente, o) {
  const r = aleatorio(semente), n3 = ruido3(semente);
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  const sx = o.sx[0] + r() * (o.sx[1] - o.sx[0]), sy = o.sy[0] + r() * (o.sy[1] - o.sy[0]), sz = o.sz[0] + r() * (o.sz[1] - o.sz[0]);
  const cortes = [];
  for (let k = 0; k < o.cortes; k++) {
    const a = r() * 6.283, e = (r() - 0.5) * o.inclinacao + (k === 0 && o.topo ? Math.PI / 2 : 0);
    cortes.push([Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a), k === 0 && o.topo ? o.topo : 0.55 + r() * 0.3]);
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    v.multiplyScalar(1 + o.rugas * n3(v.x * 1.4 + 7, v.y * 1.4, v.z * 1.4));
    for (const c of cortes) { const d = v.x * c[0] + v.y * c[1] + v.z * c[2]; if (d > c[3]) { v.x -= c[0] * (d - c[3]); v.y -= c[1] * (d - c[3]); v.z -= c[2] * (d - c[3]); } }
    p.setXYZ(i, v.x * sx, Math.max(o.chao, v.y) * sy, v.z * sz);
  }
  g.computeVertexNormals();
  const nr = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    let nx = 0, ny = 0, nz = 0;
    for (let j = 0; j < 3; j++) { nx += Math.abs(nr.getX(i + j)); ny += Math.abs(nr.getY(i + j)); nz += Math.abs(nr.getZ(i + j)); }
    for (let j = 0; j < 3; j++) {
      const x = p.getX(i + j), y = p.getY(i + j), z = p.getZ(i + j);
      if (ny >= nx && ny >= nz) uv.setXY(i + j, x * 0.7, z * 0.7); else if (nx >= nz) uv.setXY(i + j, z * 0.7, y * 0.7); else uv.setXY(i + j, x * 0.7, y * 0.7);
    }
  }
  g.userData.partilhada = true;
  return g;
}
const ROCHA = { sx: [0.9, 1.5], sy: [0.55, 0.95], sz: [0.75, 1.15], cortes: 5, inclinacao: 2.4, rugas: 0.32, chao: -0.4 };
const LAJE = { sx: [0.9, 1.4], sy: [0.2, 0.34], sz: [0.6, 1.0], cortes: 6, inclinacao: 0.5, topo: 0.55, rugas: 0.22, chao: -0.5 };
// água corrente num canal estreito (a levada): duas texturas de ondulação do three.js (as do exemplo Water2) a correr
// ao longo do canal a velocidades diferentes; é transparente ao meio, onde se vê o fundo, e espelha o céu e a mata
// nas margens e de lado (Fresnel); espuma fina junto às paredes e brilhos do sol. uv.x vai de margem a margem, uv.y em metros.
function aguaCorrente(n1, n2, leve) {
  const m = new THREE.ShaderMaterial({
    transparent: true, fog: false, depthWrite: false,
    uniforms: {
      tempo: { value: 0 }, n1: { value: n1 }, n2: { value: n2 }, ceu: { value: new THREE.Color() }, corSol: { value: new THREE.Color() }, dirSol: { value: new THREE.Vector3() },
      nevCor: { value: new THREE.Color() }, nevPerto: { value: 100 }, nevLonge: { value: 2000 }, centro: { value: new THREE.Vector3() },
      funda: { value: new THREE.Color(0x2f5a48) }, mata: { value: new THREE.Color(0x3c4a38) },
    },
    vertexShader: 'varying vec3 vMundo; varying vec2 vUvA; void main(){ vUvA = uv; vec4 w = modelMatrix * vec4(position,1.0); vMundo = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float tempo; uniform sampler2D n1; uniform sampler2D n2; uniform vec3 ceu; uniform vec3 corSol; uniform vec3 dirSol;
      uniform vec3 nevCor; uniform float nevLonge; uniform vec3 funda; uniform vec3 mata;
      varying vec3 vMundo; varying vec2 vUvA;
      void main(){
        float largura = 0.46;
        vec2 p = vec2(vUvA.x * largura, vUvA.y);
        // a corrente: ~0,9 m/s, com uma segunda camada mais lenta e de lado para não se ver a textura a deslizar
        vec3 a = texture2D(n1, p * vec2(1.1, 0.55) + vec2(0.0, -tempo * 0.5)).rgb * 2.0 - 1.0;
        vec3 b = texture2D(n2, p * vec2(1.7, 0.9) + vec2(tempo * 0.03, -tempo * 0.8)).rgb * 2.0 - 1.0;
        ${leve ? '' : 'vec3 c = texture2D(n1, p * vec2(3.1, 1.6) + vec2(-tempo * 0.05, -tempo * 1.25)).rgb * 2.0 - 1.0; b = b * 0.65 + c * 0.35;'}
        vec2 inc = (a.xy * 0.5 + b.xy * 0.5) * 0.9;
        vec3 n = normalize(vec3(inc.x, 1.0, inc.y));
        vec3 ver = normalize(cameraPosition - vMundo);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(ver, n), 0.0), 5.0);
        vec3 refl = reflect(-ver, n);
        // reflexo: a mata escura dos lados e algum céu por cima
        vec3 r = mix(mata, mix(nevCor, ceu, 0.5) * 1.1, smoothstep(0.3, 0.9, refl.y));
        float margem = min(vUvA.x, 1.0 - vUvA.x) * 2.0;
        // ao meio a água é límpida (vê-se o fundo); junto às paredes fica mais escura
        vec3 base = funda * (0.75 + 0.5 * margem);
        vec3 cor = mix(base, r, clamp(fres, 0.0, 0.9));
        float s = max(dot(refl, dirSol), 0.0);
        cor += corSol * (pow(s, 90.0) * 0.6 + pow(s, 700.0) * 5.0);
        // espuma: um debrum fino junto às paredes e fios que descem com a água
        float fio = smoothstep(0.55, 0.9, a.x * 0.5 + b.y * 0.5 + 0.5);
        float esp = smoothstep(0.22, 0.0, margem) * (0.45 + 0.55 * fio) + fio * 0.12;
        cor = mix(cor, vec3(0.86, 0.9, 0.88), clamp(esp, 0.0, 0.75));
        float alfa = clamp(0.1 + fres * 0.75 + esp * 0.5 + (1.0 - margem) * 0.2, 0.0, 0.95);
        float dc = length(cameraPosition - vMundo);
        cor = mix(cor, nevCor, smoothstep(nevLonge * 0.08, nevLonge * 0.6, dc) * 0.85);
        gl_FragColor = vec4(cor, alfa);
      }`,
  });
  m.userData.fixo = true;
  return m;
}
function juntarGeos(lista) {
  let np = 0, ni = 0;
  for (const g of lista) { np += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(np * 3), N = new Float32Array(np * 3), U = new Float32Array(np * 2), I = [];
  let o = 0;
  for (const g of lista) {
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < g.index.count; i++) I.push(g.index.array[i] + o);
    o += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
function trocoMuro() {
  // troço de muro de pedra com 6 m, com capeamento; as UV seguem as medidas para a pedra não esticar
  const g = new THREE.BoxGeometry(6.04, 0.95, 0.5, 6, 1, 1);
  g.translate(0, 0.42, 0);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / 1.6, z / 1.6 + 0.3); else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / 1.6, y / 1.6); else uv.setXY(i, x / 1.6, y / 1.6);
    // topo ligeiramente irregular
    if (y > 0.5) p.setY(i, y + Math.sin(x * 2.1) * 0.04);
  }
  g.computeVertexNormals();
  g.userData.partilhada = true;
  return g;
}

// ---------- materiais ----------
function comVento(mat, tempo, forca, normaisDeCopa) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTempo = tempo;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTempo;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 origemV = instanceMatrix[3].xyz;
        #else
          vec3 origemV = vec3(0.0);
        #endif
        float pesoV = max(position.y, 0.0) * ${forca.toFixed(4)};
        float faseV = uTempo * 1.4 + origemV.x * 0.37 + origemV.z * 0.29 + position.x * 0.6 + position.z * 0.5;
        transformed.x += (sin(faseV) + 0.5 * sin(faseV * 2.3 + 1.7)) * pesoV;
        transformed.z += cos(faseV * 0.8 + 0.6) * pesoV * 0.7;`);
    if (normaisDeCopa) {
      // as faces de trás usam a mesma normal das da frente: a copa ilumina-se como um volume e não como folhas de papel
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
        // as folhas deixam passar luz: o lado de trás da copa não fica preto contra o sol
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            float trasL = max(dot(-normal, directionalLights[0].direction), 0.0);
            reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * (0.07 + 0.2 * trasL);
          #endif`);
    }
  };
  mat.customProgramCacheKey = () => 'vento' + forca + (normaisDeCopa ? 'c' : '');
  return mat;
}

function materialEstrada(tex) {
  tex.asfalto.repeat.set(2.4, 4.67); tex.asfaltoN.repeat.set(2.4, 4.67);
  const m = new THREE.MeshStandardMaterial({ map: tex.asfalto, normalMap: tex.asfaltoN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.88, metalness: 0, color: 0xb9b9b9, envMapIntensity: 0.25 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFaixa;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvFaixa = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFaixa;').replace('#include <map_fragment>', `#include <map_fragment>
      float lx = abs(vFaixa.x - 0.5) * 7.2;
      float sm = vFaixa.y * 14.0;
      // desgaste: as marcas apagam-se onde a textura é mais clara/rugosa
      float gasto = texture2D(map, vFaixa * vec2(1.3, 2.9)).g;
      float gasto2 = texture2D(map, vFaixa * vec2(0.37, 0.61) + 0.3).g;
      float tinta = 0.5 + 0.5 * smoothstep(0.16, 0.42, gasto + gasto2 * 0.6 - 0.18);
      float aa = fwidth(lx) * 1.2;
      float borda = smoothstep(3.20 - aa, 3.20 + aa, lx) * (1.0 - smoothstep(3.34 - aa, 3.34 + aa, lx));
      float tra = step(fract(sm / 12.0), 0.34);
      float eixo = (1.0 - smoothstep(0.065 - aa, 0.065 + aa, lx)) * tra;
      float marca = max(borda, eixo) * tinta * 0.92;
      // rodeiras mais escuras e berma com pó
      float rodeira = exp(-pow((lx - 1.75) / 0.42, 2.0)) * 0.13 + exp(-pow((lx - 0.95) / 0.3, 2.0)) * 0.05;
      diffuseColor.rgb *= 1.0 - rodeira;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.30, 0.25), smoothstep(3.36, 3.6, lx) * 0.6 * gasto2 * 2.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.66, 0.62), marca);`);
  };
  m.customProgramCacheKey = () => 'estradaReal';
  return m;
}

function materialTerreno(tex, ref) {
  // dos dois lados: as encostas ao longe que se veem por baixo não ficam com buracos
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, map: tex.erva, normalMap: tex.ervaN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  tex.ervaN.repeat.set(14 * 0.21, 14 * 0.21);
  m.userData.ref = ref;
  m.userData.lajes = { value: 0 }; m.userData.tomChao = { value: new THREE.Color(1, 1, 1) }; m.userData.tomRocha = { value: new THREE.Color().setRGB(1.05, 1, 0.9) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLajes = m.userData.lajes; sh.uniforms.uTomChao = m.userData.tomChao; sh.uniforms.uTomRocha = m.userData.tomRocha; sh.uniforms.tFolhada = { value: tex.folhada }; sh.uniforms.tRocha = { value: tex.rocha }; sh.uniforms.uRef = ref; sh.uniforms.tMacro = { value: tex.macro };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color; attribute float esp;\nvarying vec3 vPosM; varying vec3 vNrmM; varying vec3 vTinta; varying float vEsp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosM = (modelMatrix * vec4(position, 1.0)).xyz; vNrmM = normal; vTinta = color; vEsp = esp;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tFolhada; uniform sampler2D tRocha; uniform sampler2D tMacro; uniform vec3 uRef; uniform vec3 uTomChao; uniform vec3 uTomRocha; uniform float uLajes;\nvarying vec3 vPosM; varying vec3 vNrmM; varying vec3 vTinta; varying float vEsp;')
      .replace('#include <map_fragment>', `
        vec2 uvp = vPosM.xz;
        vec3 cE = texture2D(map, uvp * 0.21).rgb;
        vec3 mE = texture2D(map, uvp * 0.023 + 0.37).rgb;
        vec3 cF = texture2D(tFolhada, uvp * 0.17).rgb;
        vec3 mF = texture2D(tFolhada, uvp * 0.0113).rgb;
        vec3 cR = texture2D(tRocha, uvp * 0.085).rgb;
        // variação larga: tira a repetição visível ao longe
        cE *= 0.55 + 1.45 * dot(mE, vec3(0.33));
        // vista aérea de prado: ao longe manda ela, ao perto só dá manchas mais claras e mais escuras
        vec3 mM = texture2D(tMacro, uvp * 0.0061).rgb * 0.6 + texture2D(tMacro, uvp * 0.0217 + 0.43).rgb * 0.4;
        float longeF = smoothstep(12.0, 140.0, distance(cameraPosition, vPosM));
        cE = mix(cE * (0.55 + 4.2 * dot(mM, vec3(0.33))), mM * 1.55, 0.2 + 0.6 * longeF);
        float manchas = smoothstep(0.24, 0.42, dot(mF, vec3(0.33)) + (cF.r - 0.3) * 0.25);
        vec3 c = mix(cE, cF * 0.85, manchas * 0.8);
        float incl = 1.0 - normalize(vNrmM).y;
        float wR = smoothstep(0.16, 0.34, incl + (cR.g - 0.4) * 0.25);
        // a cor do tema entra só como tom, para manter searas, neve e areia dos outros percursos (a rocha fica com a cor dela)
        vec3 tom = vTinta / max(uRef, vec3(0.02));
        float grao = 0.55 + 1.5 * dot(texture2D(map, uvp * 0.21).rgb, vec3(0.33));
        c *= uTomChao * mix(vec3(1.0), clamp(tom, 0.4, 1.8), 0.4 * (1.0 - wR));
        c = mix(c, cR * uTomRocha, wR);
        // searas, neve, areia e muros de socalco: aí manda a cor pintada no terreno, com o grão da fotografia por cima
        c = mix(c, vTinta * grao, vEsp * (1.0 - 0.45 * wR));
        // cidades dos circuitos reais: o chão calcetado (largos, cais, ruas sem trânsito) leva lajes de granito desencontradas
        if (uLajes > 0.5) {
          float satT = max(max(vTinta.r, vTinta.g), vTinta.b) - min(min(vTinta.r, vTinta.g), vTinta.b), lumT = dot(vTinta, vec3(0.3, 0.59, 0.11));
          float mkL = vEsp * (1.0 - smoothstep(0.07, 0.11, satT)) * smoothstep(0.4, 0.5, lumT) * (1.0 - smoothstep(0.75, 0.82, lumT));
          vec2 ql = vec2(uvp.x * 0.94 + uvp.y * 0.34, uvp.y * 0.94 - uvp.x * 0.34), bl = vec2(0.9, 0.55);
          float filaL = floor(ql.y / bl.y), uxL = ql.x / bl.x + 0.5 * mod(filaL, 2.0);
          vec2 fL = vec2(fract(uxL), fract(ql.y / bl.y));
          float longeL = smoothstep(0.1, 0.4, max(fwidth(ql.x), fwidth(ql.y)));
          float juntaL = smoothstep(0.0, 0.03, fL.x) * smoothstep(1.0, 0.97, fL.x) * smoothstep(0.0, 0.05, fL.y) * smoothstep(1.0, 0.95, fL.y);
          float tomL = fract(sin(dot(vec2(floor(uxL), filaL), vec2(12.9898, 78.233))) * 43758.5453);
          c *= mix(1.0, mix((0.66 + 0.34 * juntaL) * (0.86 + 0.26 * tomL), 0.97, longeL), mkL);
        }
        diffuseColor.rgb *= c;`);
  };
  m.customProgramCacheKey = () => 'terrenoReal';
  return m;
}

// ---------- céu fotográfico ----------
function criarCeu(tex) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { mapa: { value: tex }, rodar: { value: 0 }, nevoa: { value: new THREE.Color(0xc8d4e0) }, brilho: { value: 1 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D mapa; uniform float rodar; uniform vec3 nevoa; uniform float brilho;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float u = atan(d.z, d.x) / 6.2831853 + rodar;
        float v = clamp(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.004, 0.996);
        vec3 c = texture2D(mapa, vec2(u, v)).rgb * brilho;
        // o horizonte funde-se na neblina, para a linha das serras não ficar recortada contra o céu
        c = mix(nevoa, c, smoothstep(-0.01, 0.16, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const malha = new THREE.Mesh(new THREE.SphereGeometry(8000, 48, 24), mat);
  malha.renderOrder = -10; malha.frustumCulled = false; malha.visible = false;
  return { malha, mat };
}

// ---------- árvores ao longe: fotografa-se cada árvore uma vez e desenha-se como dois cartões cruzados ----------
function fotografar(renderer, arvores, matTroncos, matCopas) {
  const CELW = 256, CELH = 384, n = arvores.length;
  const alvo = new THREE.WebGLRenderTarget(CELW * n, CELH, { depthBuffer: true });
  const cena = new THREE.Scene();
  cena.add(new THREE.AmbientLight(0xffffff, 2.3));
  const luz = new THREE.DirectionalLight(0xffffff, 1.6); luz.position.set(0.4, 1, 0.5); cena.add(luz);
  const antes = { alvo: renderer.getRenderTarget(), cor: renderer.getClearColor(new THREE.Color()), alfa: renderer.getClearAlpha(), auto: renderer.autoClear, tm: renderer.toneMapping };
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(alvo);
  renderer.setClearColor(0x4a5a30, 0); renderer.autoClear = false; renderer.clear();
  const sombras = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
  const geos = [];
  arvores.forEach((a, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(a.tronco, matTroncos[a.casca]), new THREE.Mesh(a.copa, matCopas[a.folha || 'copa']));
    if (a.volume) g.add(new THREE.Mesh(a.volume, matCopas.volume));
    cena.add(g);
    // a fotografia apanha a copa toda (as folhas saem para lá da medida nominal): sem isto as árvores ao longe ficavam cortadas a direito
    a.copa.computeBoundingBox();
    const cx = a.copa.boundingBox, topo = Math.max(a.altura, cx.max.y + 0.3);
    const meia = Math.max(Math.abs(cx.min.x), Math.abs(cx.max.x), Math.abs(cx.min.z), Math.abs(cx.max.z), a.largura * 0.5, topo * CELW / CELH * 0.5) + 0.2;
    a.altura = topo;
    const cam = new THREE.OrthographicCamera(-meia, meia, a.altura, -0.4, 0.1, 200);
    cam.position.set(0, 0, 60); cam.lookAt(0, 0, 0); cam.position.y = 0; cam.updateMatrixWorld();
    alvo.viewport.set(i * CELW, 0, CELW, CELH); alvo.scissor.set(i * CELW, 0, CELW, CELH); alvo.scissorTest = true;
    renderer.setRenderTarget(alvo);
    renderer.render(cena, cam);
    cena.remove(g);
    // dois cartões cruzados com a medida da fotografia
    const m = new Malha(), u0 = i / n + 0.002, u1 = (i + 1) / n - 0.002;
    [[1, 0], [0, 1]].forEach(([dx, dz]) => {
      const e0 = m.vertice(-dx * meia, -0.4, -dz * meia, 0, 1, 0, u0, 0), d0 = m.vertice(dx * meia, -0.4, dz * meia, 0, 1, 0, u1, 0);
      const e1 = m.vertice(-dx * meia, a.altura, -dz * meia, 0, 1, 0, u0, 1), d1 = m.vertice(dx * meia, a.altura, dz * meia, 0, 1, 0, u1, 1);
      m.i.push(e0, d0, e1, d0, d1, e1);
    });
    geos.push(m.geo());
  });
  alvo.scissorTest = false;
  // passa-se a fotografia para uma tela: fica com mipmaps certos em todos os aparelhos e em sRGB
  const W = CELW * n, px = new Uint8Array(W * CELH * 4);
  renderer.readRenderTargetPixels(alvo, 0, 0, W, CELH, px);
  const tela = document.createElement('canvas'); tela.width = W; tela.height = CELH;
  const ctx = tela.getContext('2d'), img = ctx.createImageData(W, CELH);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lut[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
  for (let y = 0; y < CELH; y++) {
    const o = (CELH - 1 - y) * W * 4, d = y * W * 4;
    for (let x = 0; x < W * 4; x += 4) { img.data[d + x] = lut[px[o + x]]; img.data[d + x + 1] = lut[px[o + x + 1]]; img.data[d + x + 2] = lut[px[o + x + 2]]; img.data[d + x + 3] = px[o + x + 3]; }
  }
  ctx.putImageData(img, 0, 0);
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace; textura.anisotropy = 4;
  alvo.dispose();
  renderer.setRenderTarget(antes.alvo); renderer.setClearColor(antes.cor, antes.alfa); renderer.autoClear = antes.auto; renderer.toneMapping = antes.tm;
  renderer.shadowMap.enabled = sombras;
  return { textura, geos };
}

// cor média de uma textura (só os píxeis visíveis), para o volume das copas ter o mesmo tom das folhas
function corMedia(t) {
  try {
    const img = t.image, c = document.createElement('canvas'); c.width = c.height = 16;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < d.length; i += 4) { const w = d[i + 3] / 255; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w; }
    return a > 0.5 ? new THREE.Color().setRGB(r / a / 255, g / a / 255, b / a / 255, THREE.SRGBColorSpace) : null;
  } catch (e) { return null; }
}
function corRelativa(alvo, base) {
  const a = corMedia(alvo), b = corMedia(base);
  if (!a || !b) return new THREE.Color(0.75, 0.85, 0.7);
  return new THREE.Color(Math.min(2.5, a.r / Math.max(0.02, b.r)), Math.min(2.5, a.g / Math.max(0.02, b.g)), Math.min(2.5, a.b / Math.max(0.02, b.b))).multiplyScalar(0.85);
}

// ---------- pacote completo ----------
export async function carregar(renderer, opc) {
  const leve = !!(opc && opc.leve);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const nomes = {
    asfalto: ['asfalto.jpg', 1], asfaltoN: ['asfalto_n.jpg', 0], erva: ['erva.jpg', 1], ervaN: ['erva_n.jpg', 0], folhada: ['folhada.jpg', 1], rocha: ['rocha.jpg', 1],
    muro: ['muro.jpg', 1], muroN: ['muro_n.jpg', 0], casca: ['casca.jpg', 1], cascaN: ['casca_n.jpg', 0], cascaPinho: ['casca_pinho.jpg', 1], cascaPinhoN: ['casca_pinho_n.jpg', 0],
    macro: ['macro.jpg', 1], telha: ['telha.jpg', 1], telhaN: ['telha_n.jpg', 0], copas: ['copas.webp', 1], rasteiras: ['rasteiras.webp', 1], ceu: [leve ? 'ceu_leve.jpg' : 'ceu.jpg', 1],
    terra: ['terra.jpg', 1], gravilhaSolta: ['gravilha.jpg', 1], tabuas: ['tabuas.jpg', 1], rochaN: ['rocha_n.jpg', 0], lajeado: ['lajeado.jpg', 1], aguaN1: ['agua_n1.jpg', 0], aguaN2: ['agua_n2.jpg', 0],
  };
  const chaves = Object.keys(nomes);
  const lista = await Promise.all(chaves.map((k) => carregarTextura(nomes[k][0], { cor: !!nomes[k][1], aniso })));
  const tex = {}; chaves.forEach((k, i) => { tex[k] = lista[i]; });
  tex.ceu.wrapT = THREE.ClampToEdgeWrapping; tex.ceu.anisotropy = 1;
  [tex.copas, tex.rasteiras].forEach((t) => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });

  const tempo = { value: 0 }, ref = { value: new THREE.Color(0.2, 0.4, 0.2) };
  const P = leve ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const std = (o) => { if (leve) { delete o.roughness; delete o.metalness; delete o.envMapIntensity; delete o.normalMap; delete o.normalScale; } return new P(o); };
  const matEstrada = materialEstrada(tex), matTerreno = materialTerreno(tex, ref);
  // berma de gravilha: o mesmo grão do asfalto, mais claro e com pó
  tex.gravilha = tex.asfalto.clone(); tex.gravilha.repeat.set(1.7, 1.7); tex.gravilha.needsUpdate = true;
  const matBerma = std({ map: tex.gravilha, color: 0xe6d6ba, roughness: 1, metalness: 0, envMapIntensity: 0.2 });
  // trilho de BTT: o chão do bosque (folhas, agulhas, musgo); as cores dos vértices escurecem e tiram o verde ao meio, onde a terra está batida
  const matTrilho = std({ map: tex.folhada, vertexColors: true, color: 0xc8b8a0, roughness: 1, metalness: 0, envMapIntensity: 0.15 });
  // levada (Madeira): muros de pedra com o topo de cimento gasto, fundo de pedra com musgo e água corrente
  const matCanal = std({ map: tex.muro, normalMap: tex.muroN, color: 0xf4f2e8, roughness: 0.95, metalness: 0, envMapIntensity: 0.2, side: THREE.DoubleSide });
  const matCanalTopo = std({ map: tex.asfalto, normalMap: tex.asfaltoN, color: 0xd6d2c2, roughness: 0.95, metalness: 0, envMapIntensity: 0.2, side: THREE.DoubleSide });
  const matLeito = std({ map: tex.rocha, normalMap: tex.rochaN, color: 0xa8b878, roughness: 0.9, metalness: 0, envMapIntensity: 0.2 });
  const matAguaLevada = aguaCorrente(tex.aguaN1, tex.aguaN2, leve);
  const matFolhada = std({ map: tex.folhada, color: 0xe8e0c8, roughness: 1, metalness: 0, envMapIntensity: 0.15 });
  // pisos do BTT: estradão de terra batida, gravilha solta, laje de xisto (pedra e falésia) e tábuas das pontes;
  // ficam um pouco à frente do terreno de baixo (polygonOffset) para não tremerem ao longe
  const frente = (m) => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; return m; };
  const matPisos = {
    single: frente(matTrilho.clone()),
    raizes: frente(std({ map: tex.folhada, vertexColors: true, color: 0xb8a890, roughness: 1, metalness: 0, envMapIntensity: 0.15 })),
    estradao: frente(std({ map: tex.terra, color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.15 })),
    gravilha: frente(std({ map: tex.gravilhaSolta, color: 0xf0ece6, roughness: 1, metalness: 0, envMapIntensity: 0.2 })),
    pedra: frente(std({ map: tex.rocha, normalMap: tex.rochaN, color: 0xe2dcd2, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 })),
    ponte: frente(std({ map: tex.tabuas, color: 0xffffff, roughness: 0.85, metalness: 0, envMapIntensity: 0.2 })),
  };
  matPisos.falesia = matPisos.pedra;
  matPisos.calcada = frente(std({ map: tex.lajeado, color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.2 }));
  matPisos.vau = matPisos.gravilha; // o fundo do vau é de seixos (a água fica por cima)
  matPisos.levada = matPisos.single;
  // a cor de base de cada piso, para cada cenário a poder tingir (terra vermelha no Alentejo, calcário branco na Arrábida…)
  Object.values(matPisos).forEach((m) => { m.userData.base = m.color.clone(); });
  tex.terra.repeat.set(1.3, 1.3); tex.gravilhaSolta.repeat.set(1.6, 1.6);
  const matMadeiraPonte = std({ map: tex.tabuas, color: 0xd8ccbc, roughness: 0.85, metalness: 0, envMapIntensity: 0.2, side: THREE.DoubleSide });
  const matTroncos = {
    casca: std({ map: tex.casca, normalMap: tex.cascaN, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 }),
    cascaPinho: std({ map: tex.cascaPinho, normalMap: tex.cascaPinhoN, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 }),
  };
  matTroncos.sequoia = std({ map: tex.casca, normalMap: tex.cascaN, color: 0xa8623c, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 });
  const matCopa = comVento(std({ map: tex.copas, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 }), tempo, 0.006, true);
  const matPalma = comVento(std({ map: tex.rasteiras, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, metalness: 0, envMapIntensity: 0.3 }), tempo, 0.004, true);
  // volume das copas: a fotografia da erva dá o grão de folhas ao perto; a cor acerta com a média das folhas
  const matVolume = comVento(std({ map: tex.erva, color: corRelativa(tex.copas, tex.erva), vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.3 }), tempo, 0.006, false);
  const matCopas = { copa: matCopa, palma: matPalma, volume: matVolume };
  const matRasteira = comVento(std({ map: tex.rasteiras, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: 0.3 }), tempo, 0.07, true);
  const matMuro = std({ map: tex.muro, normalMap: tex.muroN, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 });
  const matRocha = std({ map: tex.rocha, normalMap: tex.rochaN, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95, metalness: 0, envMapIntensity: 0.2 });

  // modelos: cada nome tem as peças a desenhar em lote (perto) e, nas árvores, o cartão para longe
  const modelos = {};
  const arvores = [];
  const fazer = { r_folhosa: arvoreFolhosa, r_cedro: arvoreCedro, r_pinheiro: arvorePinheiro, r_sobreiro: arvoreSobreiro, r_manso: arvoreManso, r_cipreste: arvoreCipreste, r_palmeira: arvorePalmeira, r_sequoia: arvoreSequoia };
  Object.keys(fazer).forEach((nome, t) => {
    for (let v = 0; v < 2; v++) {
      const a = fazer[nome](t * 31 + v * 7 + 3, !leve);
      a.nome = nome + v;
      arvores.push(a);
    }
  });
  const longe = fotografar(renderer, arvores, matTroncos, matCopas);
  const matLonge = new THREE.MeshLambertMaterial({ map: longe.textura, alphaTest: 0.36, side: THREE.DoubleSide });
  // os cartões veem-se dos dois lados com a mesma luz (a normal aponta para cima e não se inverte nas costas)
  matLonge.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  matLonge.customProgramCacheKey = () => 'longeReal';
  arvores.forEach((a, i) => {
    const partes = [{ geo: a.tronco, mat: matTroncos[a.casca], sombra: true, cor: false }, { geo: a.copa, mat: matCopas[a.folha || 'copa'], sombra: true, cor: true }];
    if (a.volume) partes.push({ geo: a.volume, mat: matVolume, sombra: true, cor: true, recebe: true });
    modelos[a.nome] = { partes, longe: { geo: longe.geos[i], mat: matLonge } };
  });
  modelos.r_feto = { partes: [{ geo: feto(5), mat: matRasteira, cor: true }] };
  modelos.r_erva = { partes: [{ geo: tufo(CELR.ervaAlta, 1.0, 0.85, 3, 9, 0.25), mat: matRasteira, cor: true }] };
  modelos.r_ervabaixa = { partes: [{ geo: tufo(CELR.ervaBaixa, 1.1, 0.5, 3, 4, 0.2), mat: matRasteira, cor: true }] };
  const matVolumeArbusto = comVento(std({ map: tex.erva, color: corRelativa(tex.rasteiras, tex.erva), vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.3 }), tempo, 0.05, false);
  modelos.r_arbusto = { partes: [{ geo: arbustoVolume(8), mat: matVolumeArbusto, cor: true, sombra: true, recebe: true }, { geo: arbusto(8), mat: matRasteira, cor: true, sombra: true }] };
  // rochas e lajes em quatro feitios (o mundo escolhe um por sítio: r_rocha, r_rocha1, r_rocha2, r_rocha3)
  [3, 17, 29, 41].forEach((sem, k) => { modelos['r_rocha' + (k || '')] = { partes: [{ geo: pedraForma(sem, ROCHA), mat: matRocha, cor: true, sombra: true, recebe: true }] }; });
  const matFolhaEscura = comVento(std({ map: tex.rasteiras, color: 0x5f8f55, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: 0.3 }), tempo, 0.07, true);
  const matVolumeEscuro = matVolumeArbusto.clone(); matVolumeEscuro.color.multiply(new THREE.Color(0x5f8f55)); matVolumeEscuro.onBeforeCompile = matVolumeArbusto.onBeforeCompile;
  modelos.r_hortensia = { partes: [{ geo: arbustoVolume(21), mat: matVolumeEscuro, cor: false, sombra: true, recebe: true }, { geo: arbusto(21), mat: matFolhaEscura, cor: false, sombra: true }, { geo: floresHortensia(5), mat: std({ color: 0xffffff, roughness: 0.85, metalness: 0, envMapIntensity: 0.3 }), cor: true }] };
  // casas de aldeia (duas plantas); a cor de cada exemplar pinta a barra, os cunhais e as molduras
  const matCal = std({ color: 0xf3eee2, roughness: 0.93, metalness: 0, envMapIntensity: 0.25 }), matBarra = std({ color: 0xd9d9d9, roughness: 0.85, metalness: 0, envMapIntensity: 0.25 });
  const matTelha = std({ map: tex.telha, normalMap: tex.telhaN, color: 0xe6cdbc, roughness: 0.9, metalness: 0, envMapIntensity: 0.25, side: THREE.DoubleSide });
  const matVidro = std({ color: 0x24313b, roughness: 0.2, metalness: 0, envMapIntensity: 0.4 }), matMadeira = std({ color: 0x5b3a24, roughness: 0.7, metalness: 0, envMapIntensity: 0.3 });
  // pedra das casas da serra (o muro, mais cinzento), lousa (a telha escurecida) e basalto dos Açores
  const matPedraCasa = std({ map: tex.muro, normalMap: tex.muroN, color: 0xfff4e6, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 });
  const matLousa = std({ normalMap: tex.telhaN, color: 0x5d6168, roughness: 0.75, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide });
  const matBasalto = std({ map: tex.rocha, color: 0x4a4a4c, roughness: 0.92, metalness: 0, envMapIntensity: 0.2 });
  matPedraCasa.color.setRGB(1.75, 1.62, 1.48);
  const matFerro = std({ color: 0x1d1f22, roughness: 0.5, metalness: 0.6, envMapIntensity: 0.4 });
  Object.keys(TIPOS_CASA).forEach((t) => VARIANTES_CASA[t].forEach((vv, k) => {
    const c = casaAldeia(t, k), pedra = TIPOS_CASA[t].pedra, ferro = t === 'dois' && !vv.varanda;
    const partes = [{ geo: c.par, mat: pedra ? matPedraCasa : matCal, sombra: true, recebe: true }, { geo: c.bar, mat: matBarra, cor: true, recebe: true },
      { geo: c.tel, mat: pedra ? matLousa : matTelha, sombra: true }, { geo: c.vid, mat: matVidro }, { geo: c.mad, mat: ferro ? matFerro : matMadeira }];
    if (c.ped) partes.push({ geo: c.ped, mat: pedra ? matPedraCasa : matBasalto, recebe: true });
    modelos['r_casa_' + t + k] = { partes, larg: Object.assign({}, TIPOS_CASA[t], vv).w + (vv.anexo ? 3.4 : 0) };
  }));
  modelos.r_casa0 = modelos.r_casa_terrea0; modelos.r_casa1 = modelos.r_casa_terrea1;
  modelos.r_vinha = { partes: [{ geo: bardoVinha(11), mat: matCopa, cor: true }] };
  modelos.r_muro = { partes: [{ geo: trocoMuro(), mat: matMuro, cor: false, sombra: true, recebe: true }] };
  // raízes que atravessam o trilho (meio enterradas) e lajes de xisto soltas
  const matRaiz = std({ map: tex.casca, normalMap: tex.cascaN, color: 0xd8c4a8, roughness: 0.9, metalness: 0, envMapIntensity: 0.2 });
  for (let v = 0; v < 3; v++) modelos['r_raiz' + v] = { partes: [{ geo: raiz(41 + v * 13), mat: matRaiz, cor: true, sombra: true, recebe: true }] };
  [5, 13, 23, 37].forEach((sem, k) => { modelos['r_laje' + (k || '')] = { partes: [{ geo: pedraForma(sem, LAJE), mat: matRocha, cor: true, sombra: true, recebe: true }] }; });

  // espécies que só mudam no tom: a oliveira é um sobreiro prateado, a árvore de outono uma folhosa dourada
  for (let v = 0; v < 2; v++) { modelos['r_oliveira' + v] = Object.assign({}, modelos['r_sobreiro' + v]); modelos['r_outono' + v] = Object.assign({}, modelos['r_folhosa' + v]); modelos['r_flor' + v] = Object.assign({}, modelos['r_folhosa' + v]); }
  // tom de cada espécie (multiplica a cor de cada exemplar): as fotografias das folhas são mais secas do que a serra pede
  const tons = { r_folhosa: [0.78, 1, 0.7], r_pinheiro: [0.7, 0.96, 0.66], r_cedro: [0.88, 1, 0.84], r_sobreiro: [0.6, 0.8, 0.5], r_oliveira: [0.82, 0.95, 0.9], r_outono: [2.3, 1.0, 0.45], r_flor: [2.2, 0.9, 1.3], r_manso: [0.62, 0.92, 0.55], r_cipreste: [0.5, 0.7, 0.5], r_palmeira: [0.7, 0.95, 0.5], r_vinha: [3.4, 1.9, 4.0], r_sequoia: [0.62, 0.9, 0.6], r_erva: [0.56, 0.74, 0.42], r_ervabaixa: [0.56, 0.74, 0.42], r_arbusto: [0.42, 0.62, 0.34], r_feto: [0.7, 0.85, 0.6] };
  Object.keys(modelos).forEach((k) => { const t = tons[k.replace(/\d$/, '')]; if (t) modelos[k].tom = new THREE.Color().setRGB(t[0], t[1], t[2]); });
  const ceu = criarCeu(tex.ceu);
  return {
    tex, tempo, ref, matEstrada, matTerreno, matBerma, matTrilho, matFolhada, matCanal, matCanalTopo, matLeito, matAguaLevada, matPisos, matMadeiraPonte, modelos, ceu, solCeu: SOL_CEU,
    variantes: (nome) => (modelos[nome + '0'] ? 2 : 0),
  };
}
