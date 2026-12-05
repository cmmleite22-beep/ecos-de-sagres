// Modelos do mundo 3D da Pedalada: árvores, casas, monumentos, barcos, o ciclista e os peões.
// Cada modelo é uma só geometria com cores por vértice (para se desenharem centenas de uma vez).
import * as THREE from 'three';
import { criarCorpo, pintarTecido } from './mundo3d-corpo.js';
import { criarCorpoReal, corposProntos } from './mundo3d-corpo-real.js';

// ---------- ruído determinístico ----------
export function h2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function ruido(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y) {
  return ruido(x, y) * 0.6 + ruido(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.28 + ruido(x * 4.3 + 9.1, y * 4.3 + 3.7) * 0.12;
}
export function suave(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function aleatorio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- construtor de geometrias com cor por vértice ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _n = new THREE.Vector3(), _v = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color(), _nm = new THREE.Matrix3();
const BASE = {
  caixa: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  cil6: new THREE.CylinderGeometry(1, 1, 1, 6).toNonIndexed(),
  cil10: new THREE.CylinderGeometry(1, 1, 1, 10).toNonIndexed(),
  cone6: new THREE.ConeGeometry(1, 1, 6).toNonIndexed(),
  cone8: new THREE.ConeGeometry(1, 1, 8).toNonIndexed(),
  saia: new THREE.ConeGeometry(1, 1, 10, 2).toNonIndexed(),
  folha: new THREE.SphereGeometry(0.5, 6, 4).toNonIndexed(),
  ico0: new THREE.IcosahedronGeometry(1, 0).toNonIndexed(),
  ico1: new THREE.IcosahedronGeometry(1, 1).toNonIndexed(),
  esfera: new THREE.SphereGeometry(1, 12, 8).toNonIndexed(),
  plano: new THREE.PlaneGeometry(1, 1).toNonIndexed(),
};

// telhados: prisma de duas águas (cumeeira ao longo de x) e de quatro águas (cumeeira mais curta)
function geoTelhado(r) {
  const A = [-0.5, -0.5, -0.5], B = [0.5, -0.5, -0.5], C = [0.5, -0.5, 0.5], D = [-0.5, -0.5, 0.5], R1 = [-r, 0.5, 0], R2 = [r, 0.5, 0];
  const tri = [D, C, R2, D, R2, R1, B, A, R1, B, R1, R2, A, D, R1, C, B, R2, A, B, C, A, C, D];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  g.computeVertexNormals();
  return g;
}
BASE.telhado2 = geoTelhado(0.5);
BASE.telhado4 = geoTelhado(0.2);
['ico0', 'ico1', 'esfera'].forEach((n) => { const g = BASE[n], P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).normalize(); N.setXYZ(i, _v.x, _v.y, _v.z); } });

export class Construtor {
  constructor() { this.pos = []; this.nor = []; this.cor = []; this.luz = null; }
  // junta uma forma base: posição, escala, rotação (Euler), cor em baixo e cor em cima (degradê pela altura)
  forma(nome, x, y, z, sx, sy, sz, cor, cor2, rx, ry, rz, amolgar) {
    const g = BASE[nome];
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), _s.set(sx, sy, sz));
    _nm.getNormalMatrix(_m);
    _c1.set(cor); _c2.set(cor2 == null ? cor : cor2);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i);
      const t = Math.max(0, Math.min(1, _v.y + 0.5));
      if (amolgar) { const k = 1 + ruido(_v.x * 1.9 + _v.y * 1.3 + x * 3.7, _v.z * 1.9 - _v.y * 0.9 + z * 3.7) * amolgar * 0.6; _v.multiplyScalar(k); }
      _v.applyMatrix4(_m);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      // sombreado falso: mais escuro por baixo, para dar volume mesmo sem sombras
      let s = 0.72 + 0.28 * Math.max(0, _n.y * 0.6 + 0.4);
      if (amolgar) s *= 0.88 + 0.24 * h2(_v.x * 2.7 + _v.z * 1.3, _v.y * 3.1 + _v.z * 0.7);
      this.cor.push((_c1.r + (_c2.r - _c1.r) * t) * s, (_c1.g + (_c2.g - _c1.g) * t) * s, (_c1.b + (_c2.b - _c1.b) * t) * s);
    }
    return this;
  }
  caixa(x, y, z, w, h, d, cor, ry, cor2) { return this.forma('caixa', x, y + h / 2, z, w, h, d, cor, cor2, 0, ry || 0, 0); }
  cilindro(x, y, z, rb, h, cor, cor2, rt) {
    // cilindro com topo mais estreito: usa um cone truncado feito à mão
    const g = new THREE.CylinderGeometry(rt == null ? rb : rt, rb, 1, 8).toNonIndexed();
    BASE._tmp = g; this.forma('_tmp', x, y + h / 2, z, 1, h, 1, cor, cor2); g.dispose(); return this;
  }
  cone(x, y, z, r, h, cor, cor2, lados) { return this.forma(lados === 8 ? 'cone8' : 'cone6', x, y + h / 2, z, r, h, r, cor, cor2); }
  bola(x, y, z, rx, ry, rz, cor, cor2, amolgar, fina) { return this.forma(fina && DETALHE ? 'ico1' : 'ico0', x, y, z, rx, ry, rz, cor, cor2, 0, x * 1.3 + z, 0, amolgar); }
  // partes que brilham (janelas acesas, lanternas): vão para uma segunda geometria sem iluminação
  brilho(nome, x, y, z, sx, sy, sz, cor, intensidade, ry) {
    if (!this.luz) this.luz = new Construtor();
    const antes = this.luz.cor.length;
    this.luz.forma(nome, x, y, z, sx, sy, sz, cor, cor, 0, ry || 0, 0);
    const k = intensidade || 2;
    _c1.set(cor);
    for (let i = antes; i < this.luz.cor.length; i += 3) { this.luz.cor[i] = _c1.r * k; this.luz.cor[i + 1] = _c1.g * k; this.luz.cor[i + 2] = _c1.b * k; }
    return this;
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.cor, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- vegetação ----------
// 1 = árvores com copas detalhadas; 0 = versão leve (Chromecast)
let DETALHE = 1;
export function definirDetalhe(d) { if (DETALHE !== d) { DETALHE = d; cacheGeo.clear(); } }
const _ca = new THREE.Color(), _cb = new THREE.Color();
function mistura(a, b, t) { return _ca.set(a).lerp(_cb.set(b), t).getHex(); }
// tronco que afina para cima, com a base alargada (raízes) e ligeiramente torto
function tronco(c, h, r, cor, torto) {
  const n = 4, claro = mistura(cor, 0xc9b08a, 0.28), t = torto || 0;
  c.cilindro(0, 0, 0, r * 1.7, h * 0.1, mistura(cor, 0x000000, 0.25), cor, r * 1.05);
  let px = 0, pz = 0;
  for (let i = 0; i < n; i++) {
    const nx = i === n - 1 ? 0.1 * Math.sign(t) : Math.sin((i + 1) * 1.7) * t, nz = nx * 0.5, k = 1 - i * 0.1;
    ramo(c, px, (h / n) * i, pz, nx, (h / n) * (i + 1), nz, r * k, mistura(cor, claro, i / n), 'cil10');
    px = nx; pz = nz;
  }
}
// ramo: do ponto a ao ponto b
function ramo(c, ax, ay, az, bx, by, bz, r, cor, forma) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
  const ry = Math.atan2(-dz, dx), rz = -Math.acos(dy / len);
  c.forma(forma || 'cil6', (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, r, len * 1.06, r, mistura(cor, 0x000000, 0.12), mistura(cor, 0xc9b08a, 0.15), 0, ry, rz);
}
// copa: um miolo escuro e vários tufos de folhagem à volta, mais claros em cima (onde bate o sol)
function copa(c, x, y, z, rx, ry, rz, n, cor1, cor2, sem, amolgar) {
  const r = aleatorio(sem || 7), am = amolgar == null ? 0.42 : amolgar;
  if (!DETALHE) n = Math.min(3, n);
  const sombra = mistura(cor1, 0x0a1a10, 0.3);
  c.forma(DETALHE ? 'ico1' : 'ico0', x, y - ry * 0.08, z, rx * 0.74, ry * 0.72, rz * 0.74, sombra, cor1, 0, sem || 0, 0, 0.25);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + (sem || 0), u = 0.95 - 1.55 * ((i + 0.5) / n); // de cima para baixo
    const h = Math.sqrt(Math.max(0.05, 1 - u * u)), k = 0.46 + r() * 0.16, luz = Math.max(0, Math.min(1, (u + 0.6) / 1.5));
    c.bola(x + Math.cos(a) * h * rx * 0.6, y + u * ry * 0.58, z + Math.sin(a) * h * rz * 0.6, rx * k, ry * k * 0.92, rz * k,
      mistura(sombra, cor1, 0.7 + luz * 0.3), mistura(cor1, cor2, 0.4 + luz * 0.6), am, true);
  }
}
const ARVORES = {
  // carvalho / árvore de folha larga
  folhosa(c) {
    tronco(c, 3.3, 0.3, 0x5b4331, 0.12);
    ramo(c, 0.1, 2.6, 0, 1.5, 4.2, 0.5, 0.12, 0x5b4331);
    ramo(c, 0.1, 2.5, 0, -1.4, 4.3, -0.6, 0.12, 0x5b4331);
    copa(c, 0, 5.2, 0, 2.7, 2.2, 2.7, 7, 0x3a742c, 0x8fcb4c, 3);
    copa(c, 1.7, 4.2, 0.6, 1.3, 1.0, 1.3, 2, 0x346a28, 0x7dbb44, 5);
    copa(c, -1.6, 4.3, -0.7, 1.3, 1.0, 1.3, 2, 0x376e2a, 0x84c148, 9);
  },
  // pinheiro-manso: tronco alto e copa em guarda-chuva (a silhueta da costa portuguesa)
  manso(c) {
    tronco(c, 6.3, 0.27, 0x6b4a36, 0.18);
    ramo(c, 0.1, 5.6, 0, 1.9, 7.2, 0.7, 0.1, 0x6b4a36);
    ramo(c, 0.1, 5.4, 0, -1.8, 7.2, -0.8, 0.1, 0x6b4a36);
    ramo(c, 0.1, 5.8, 0, 0.3, 7.3, -1.7, 0.09, 0x6b4a36);
    copa(c, 0, 7.9, 0, 3.6, 1.35, 3.6, 8, 0x2b6332, 0x76b450, 11, 0.32);
  },
  // pinheiro / abeto: saias de ramos sobrepostas, mais claras nas pontas
  pinheiro(c) {
    tronco(c, 2.4, 0.22, 0x4f3a2b);
    const n = DETALHE ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), r = 2.4 - t * 1.75, h = 2.6 - t * 0.7, y = 1.5 + t * 6.0;
      c.forma(DETALHE ? 'saia' : 'cone8', 0, y + h / 2, 0, r, h, r, mistura(0x183f27, 0x245c38, t), mistura(0x3c8548, 0x7cc474, t), Math.sin(i * 2.3) * 0.05, i * 0.9, Math.cos(i * 1.7) * 0.05, DETALHE ? 0.22 : 0);
    }
  },
  // criptoméria (Açores) / cedro: cónica, alta e densa
  criptomeria(c) {
    tronco(c, 2.0, 0.32, 0x5a3c2c);
    const n = DETALHE ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), r = 2.3 - t * 1.75, h = 3.4 - t * 0.9, y = 1.0 + t * 7.8;
      c.forma(DETALHE ? 'saia' : 'cone8', 0, y + h / 2, 0, r, h, r, mistura(0x153d28, 0x1f5435, t), mistura(0x357c48, 0x62ad6a, t), Math.sin(i * 1.9) * 0.04, i * 1.1, Math.cos(i * 2.1) * 0.04, DETALHE ? 0.18 : 0);
    }
  },
  cipreste(c) {
    tronco(c, 1.2, 0.18, 0x4f3a2b);
    c.forma(DETALHE ? 'esfera' : 'ico1', 0, 5.2, 0, 0.95, 4.6, 0.95, 0x183f27, 0x4a8c50, 0, 0, 0, 0.14);
  },
  palmeira(c) {
    // tronco aos anéis, ligeiramente curvo
    const N = 9;
    for (let i = 0; i < N; i++) {
      const r = 0.33 - i * 0.012;
      c.forma('cil10', Math.sin(i * 0.33) * 0.3, 0.5 + i * 0.94, 0, r * (i % 2 ? 1 : 1.08), 1.0, r * (i % 2 ? 1 : 1.08), i % 2 ? 0x6e563f : 0x7d6348, i % 2 ? 0x8d7052 : 0x9a7c5c, 0, i * 0.5, Math.cos(i * 0.33) * 0.05);
    }
    const topo = 8.7, tx = Math.sin(N * 0.33) * 0.3;
    c.bola(tx, topo - 0.1, 0, 0.6, 0.75, 0.6, 0x5a4428, 0x8a6a3a);
    // folhas em arco, cada uma com dois lados de folíolos (em V) que estreitam para a ponta
    const nf = DETALHE ? 13 : 9, ns = 3;
    for (let i = 0; i < nf; i++) {
      const a = (i / nf) * Math.PI * 2 + (i % 2) * 0.2, q = (i % 3) / 2; // q: folhas novas (em pé) e velhas (caídas)
      let d = 0.25, y = topo + 0.25, inc = 0.8 - q * 0.75;
      const comp = (4.6 - q * 0.6) / ns;
      for (let k = 0; k < ns; k++) {
        const larg = 1.15 - k * 0.3;
        const mx = d + Math.cos(inc) * comp / 2, my = y + Math.sin(inc) * comp / 2;
        const cor = mistura(0x2a6d2c, 0x1f5a2a, q), cor2 = mistura(0x9bd650, 0x5fa83e, q);
        c.forma('folha', tx + Math.cos(a) * mx, my, Math.sin(a) * mx, comp * 1.35, 0.1, larg, k ? cor2 : cor, k === ns - 1 ? cor : cor2, 0, -a, inc);
        d += Math.cos(inc) * comp; y += Math.sin(inc) * comp; inc -= 0.6 + q * 0.12;
      }
    }
  },
  sobreiro(c) {
    // tronco descortiçado (ferrugem) em baixo, cortiça cinzenta em cima
    c.forma('cil6', 0, 0.9, 0, 0.42, 1.8, 0.42, 0x8a3b22, 0xa2482a);
    c.forma('cil6', 0.15, 2.5, 0, 0.36, 1.5, 0.36, 0x6d6257, 0x7c7065, 0, 0, -0.15);
    c.forma('cil6', 0.9, 3.4, 0.2, 0.2, 1.8, 0.2, 0x6d6257, 0x7c7065, 0, 0, -0.9);
    c.forma('cil6', -0.8, 3.4, -0.2, 0.2, 1.7, 0.2, 0x6d6257, 0x7c7065, 0, 0, 0.85);
    copa(c, 0.2, 4.8, 0, 3.5, 1.7, 3.3, 8, 0x40622c, 0x8fb350, 13);
    copa(c, 2.1, 4.2, 0.6, 1.4, 0.9, 1.4, 2, 0x3a5a29, 0x7fa348, 4);
  },
  oliveira(c) {
    c.forma('cil6', 0, 0.8, 0, 0.36, 1.6, 0.3, 0x5c5046, 0x6d6156, 0, 0, 0.1);
    c.forma('cil6', 0.5, 1.9, 0, 0.16, 1.2, 0.16, 0x5c5046, 0x6d6156, 0, 0, -0.7);
    c.forma('cil6', -0.5, 1.9, 0.1, 0.16, 1.2, 0.16, 0x5c5046, 0x6d6156, 0, 0, 0.7);
    copa(c, 0.7, 3.0, 0, 1.6, 1.2, 1.5, 4, 0x5f7853, 0xc0cfa6, 2);
    copa(c, -0.8, 3.1, 0.2, 1.6, 1.2, 1.5, 4, 0x587150, 0xb6c69c, 6);
  },
  // árvore de outono (Douro): vermelhos e dourados
  outono(c) {
    tronco(c, 3.0, 0.24, 0x4d382a, 0.1);
    ramo(c, 0.1, 2.4, 0, 1.3, 3.9, 0.4, 0.1, 0x4d382a);
    ramo(c, 0.1, 2.3, 0, -1.2, 3.9, -0.5, 0.1, 0x4d382a);
    copa(c, 0, 4.8, 0, 2.5, 2.1, 2.5, 7, 0xa63a1a, 0xffc23c, 5);
    copa(c, 1.5, 3.9, 0.5, 1.2, 0.9, 1.2, 2, 0x9a3318, 0xe98a2a, 8);
  },
  // árvore em flor (jacarandá / amendoeira): copa lilás ou rosa conforme a cor da instância
  flor(c) {
    tronco(c, 3.0, 0.22, 0x4a3628, 0.14);
    ramo(c, 0.1, 2.4, 0, 1.4, 3.9, 0.4, 0.09, 0x4a3628);
    ramo(c, 0.1, 2.3, 0, -1.3, 4.0, -0.5, 0.09, 0x4a3628);
    copa(c, 0, 4.7, 0, 2.6, 1.8, 2.6, 8, 0xa77bd0, 0xf6dcff, 4);
  },
  arbusto(c) {
    copa(c, 0, 0.6, 0, 1.15, 0.8, 1.15, 4, 0x36632a, 0x86b548, 2, 0.35);
  },
  // hortênsia: arbusto verde coberto de bolas de flor (a cor vem da instância)
  hortensia(c) {
    c.bola(0, 0.5, 0, 1.05, 0.7, 1.05, 0x2f5f2c, 0x4f8a3a, 0.3);
    const f = [[0.5, 0.95, 0.3], [-0.5, 0.9, 0.2], [0, 1.1, -0.4], [0.75, 0.6, -0.4], [-0.7, 0.6, -0.5], [0.1, 0.75, 0.8], [-0.2, 1.0, 0.3], [0.85, 0.55, 0.45], [-0.85, 0.5, 0.4]];
    f.forEach((p) => c.bola(p[0], p[1], p[2], 0.33, 0.28, 0.33, 0xbfd0ff, 0xffffff));
  },
  // tufo de erva alta / seara
  tufo(c) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, d = 0.12 + (i % 3) * 0.12;
      c.forma('cone6', Math.cos(a) * d, 0.42, Math.sin(a) * d, 0.07, 0.85 + (i % 3) * 0.18, 0.07, 0x9a9a4a, 0xf0e08a, Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
    }
  },
  flores(c) {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05, d = 0.1 + (i % 3) * 0.18;
      c.forma('cil6', Math.cos(a) * d, 0.2, Math.sin(a) * d, 0.015, 0.4, 0.015, 0x3f7a35);
      c.bola(Math.cos(a) * d, 0.42 + (i % 2) * 0.08, Math.sin(a) * d, 0.11, 0.08, 0.11, 0xffffff, 0xffffff);
    }
  },
  rocha(c) {
    c.bola(0, 0.5, 0, 1.2, 0.85, 1.0, 0x8a8478, 0xc9c2b2, 0.5);
    c.bola(0.9, 0.3, 0.4, 0.65, 0.5, 0.6, 0x7d776c, 0xb8b1a2, 0.5);
  },
  // fila de vinha (Douro): cepas baixas num arame
  vinha(c) {
    for (let i = -3; i <= 3; i++) {
      c.forma('cil6', i * 1.1, 0.35, 0, 0.05, 0.7, 0.05, 0x4a3628);
      c.bola(i * 1.1, 0.85, 0, 0.6, 0.4, 0.42, 0xffffff, 0xffffff, 0.3);
    }
  },
  // vinha em ramada do Minho: esteios de granito, travessas e a latada de folhas por cima (7,2 m por 3 m)
  ramada(c) {
    for (let i = -1; i <= 1; i++) for (const l of [-1, 1]) c.caixa(i * 3.4, 0, l * 1.35, 0.18, 2.05, 0.18, 0x9a958a, 0, 0xb8b2a4);
    for (const l of [-1, 1]) c.caixa(0, 2.0, l * 1.35, 7.2, 0.07, 0.07, 0x5a4632);
    for (let i = -1; i <= 1; i++) c.caixa(i * 3.4, 2.0, 0, 0.07, 0.07, 2.9, 0x5a4632);
    c.caixa(0, 2.04, 0, 7.3, 0.16, 3.0, 0x3d6b28, 0, 0x5f9438);
    for (let i = -3; i <= 3; i++) for (const l of [-1, 0, 1]) c.bola(i * 1.05 + l * 0.2, 2.12 - (i + l & 1) * 0.12, l * 1.05, 0.72, 0.3, 0.66, 0x44752c, 0x7fb04a, 0.35);
    for (let i = -3; i <= 3; i++) c.bola(i * 1.02 + 0.3, 1.72, (i & 1 ? 1 : -1) * 0.8, 0.13, 0.2, 0.13, 0x4a2d5c, 0x6d4a86);
  },
  cacto(c) { // piteira / agave das falésias
    for (let i = 0; i < 9; i++) { const a = i * 0.7; c.forma('cone6', Math.cos(a) * 0.35, 0.55, Math.sin(a) * 0.35, 0.16, 1.3, 0.07, 0x4f8a78, 0x9fd0b0, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); }
  },
};

// ---------- casas, muros e monumentos ----------
// janela com moldura de cantaria, vidro e portadas (ry = 0: virada para +z ou −z; ry = π/2: para ±x)
function janela(c, x, y, z, ry, acesa, portadas) {
  const lado = ry ? 1 : 0, fx = lado ? 0 : 1, fz = lado ? 1 : 0;
  c.forma('caixa', x, y, z, 1.0, 1.25, 0.1, 0xf4efe2, 0xfffaf0, 0, ry, 0);
  c.forma('caixa', x, y, z, 0.78, 1.02, 0.14, 0x1d3650, 0x3d6f9c, 0, ry, 0);
  c.forma('caixa', x, y, z, 0.05, 1.02, 0.17, 0xf4efe2, null, 0, ry, 0);
  c.forma('caixa', x, y, z, 0.78, 0.05, 0.17, 0xf4efe2, null, 0, ry, 0);
  c.forma('caixa', x, y - 0.66, z, 1.12, 0.09, 0.26, 0xe6dfcf, null, 0, ry, 0); // peitoril
  if (portadas) [-1, 1].forEach((k) => c.forma('caixa', x + fx * k * 0.66, y, z + fz * k * 0.66, 0.34, 1.08, 0.07, portadas, null, 0, ry, 0));
  if (acesa) c.brilho('caixa', x, y, z, 0.68, 0.92, 0.16, 0xffc86a, 1.6, ry);
}
// telhado de telha: empena caiada, duas ou quatro águas, beiral, cumeeira e fiadas de telha de canudo
function telhado(c, x, y, z, w, d, rh, o) {
  o = o || {};
  const t1 = o.cor || 0x9c4426, t2 = o.cor2 || 0xd9824c, quatro = !!o.quatro, aoComprido = !!o.aoComprido; // aoComprido: cumeeira ao longo de z
  const ry = aoComprido ? Math.PI / 2 : 0;
  const L = aoComprido ? d : w, P = aoComprido ? w : d; // L: comprimento da cumeeira; P: largura das águas
  // cornija branca por baixo do beiral
  c.forma('caixa', x, y - 0.09, z, w + 0.36, 0.2, d + 0.36, 0xf1ecdf, 0xfffaf0);
  if (!quatro) c.forma('telhado2', x, y + rh * 0.45, z, L + 0.34, rh * 0.9, (P + 0.9) * 0.9, 0xe9e2d2, 0xf8f3e6, 0, ry, 0); // empenas
  c.forma(quatro ? 'telhado4' : 'telhado2', x, y + rh / 2 + 0.02, z, L + (quatro ? 0.9 : 0.24), rh, P + 0.9, t1, t2, 0, ry, 0);
  const ang = Math.atan2(rh, (P + 0.9) / 2), comp = Math.hypot(rh, (P + 0.9) / 2);
  const rL = quatro ? (L + 0.9) * 0.2 : (L + 0.24) / 2;
  // cumeeira
  if (aoComprido) c.forma('cil6', x, y + rh + 0.03, z, 0.13, rL * 2, 0.13, t2, t2, Math.PI / 2, 0, 0);
  else c.forma('cil6', x, y + rh + 0.03, z, 0.13, rL * 2, 0.13, t2, t2, 0, 0, Math.PI / 2);
  // fiadas de telha (só na parte do telhado que tem a altura toda)
  const n = Math.max(2, Math.round(rL * 2 / 0.62)), cor = mistura(t1, 0x2a0f08, 0.35);
  for (let i = 0; i < n; i++) {
    const u = -rL + (i + 0.5) * (rL * 2 / n);
    [-1, 1].forEach((k) => {
      const oy = y + rh / 2 + 0.05, op = k * (P + 0.9) / 4;
      if (aoComprido) c.forma('caixa', x + op, oy, z + u, comp * 0.98, 0.05, 0.1, cor, t2, 0, 0, -k * ang);
      else c.forma('caixa', x + u, oy, z + op, 0.1, 0.05, comp * 0.98, cor, t2, k * ang, 0, 0);
    });
  }
}
function chamine(c, x, y, z, h) {
  c.caixa(x, y, z, 0.62, h, 0.62, 0xe9e2d2, 0, 0xf8f3e6);
  c.caixa(x, y + h, z, 0.8, 0.1, 0.8, 0xf8f3e6);
  c.caixa(x, y + h + 0.1, z, 0.5, 0.26, 0.5, 0x4a3a30);
  c.forma('telhado4', x, y + h + 0.5, z, 0.86, 0.3, 0.86, 0x9c4426, 0xd9824c);
}
function porta(c, x, z, ry, cor) {
  c.forma('caixa', x, 1.15, z, 1.3, 2.3, 0.1, 0xf4efe2, 0xfffaf0, 0, ry, 0);
  c.forma('caixa', x, 1.08, z, 1.0, 2.1, 0.15, mistura(cor, 0x000000, 0.25), cor, 0, ry, 0);
  c.forma('caixa', x, 0.07, z + 0.3, 1.5, 0.14, 0.6, 0xbdb5a4, null, 0, ry, 0); // degrau
}
// lanterna de quatro faces: prato, vidros foscos acesos, cantos de ferro, chapéu e remate
function lanterna(c, x, y, z, V, V2) {
  c.forma('caixa', x, y + 0.015, z, 0.2, 0.03, 0.2, V);
  c.brilho('caixa', x, y + 0.24, z, 0.25, 0.42, 0.25, 0xffe6b4, 1.5);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((q) => c.forma('caixa', x + q[0] * 0.125, y + 0.24, z + q[1] * 0.125, 0.028, 0.44, 0.028, V));
  c.forma('caixa', x, y + 0.47, z, 0.34, 0.03, 0.34, V);
  c.forma('cone8', x, y + 0.6, z, 0.24, 0.24, 0.24, V, V2, 0, Math.PI / 8, 0);
  c.bola(x, y + 0.76, z, 0.045, 0.06, 0.045, V);
}

const CONSTRUCOES = {
  // casa portuguesa caiada: telhado de telha, barra e portadas de cor (a cor vem na variante)
  casa(c, o) {
    const barra = o.barra || 0x2a62b8, w = 7.6, d = 6, h = 3.1, quatro = (barra & 3) === 1;
    c.caixa(0, 0, 0, w, h, d, 0xdcd4c2, 0, 0xf2ecdd);
    c.caixa(0, 0, 0, w + 0.08, 0.75, d + 0.08, mistura(barra, 0x000000, 0.15), 0, barra);
    // cunhais (cantos) com a cor da barra
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, k]) => c.caixa(i * w / 2, 0.75, k * d / 2, 0.34, h - 0.75, 0.34, barra));
    telhado(c, 0, h + 0.18, 0, w, d, quatro ? 1.75 : 1.9, { quatro });
    chamine(c, quatro ? 1.2 : 2.3, h + 0.6, -1.0, 1.9);
    porta(c, 0.3, d / 2 + 0.03, 0, barra);
    janela(c, -2.2, 1.85, d / 2 + 0.03, 0, o.acesa, barra); janela(c, 2.6, 1.85, d / 2 + 0.03, 0, false, barra);
    janela(c, -1.9, 1.85, -d / 2 - 0.03, 0, false, barra); janela(c, 1.9, 1.85, -d / 2 - 0.03, 0, o.acesa, barra);
    janela(c, w / 2 + 0.03, 1.85, 0, Math.PI / 2, false, barra); janela(c, -w / 2 - 0.03, 1.85, 0.3, Math.PI / 2, false, barra);
    // alpendre com vasos
    c.caixa(-2.2, 0, d / 2 + 0.55, 0.5, 0.45, 0.5, 0xb5622e, 0, 0xd98a52); c.bola(-2.2, 0.72, d / 2 + 0.55, 0.42, 0.36, 0.42, 0x3d7a2e, 0xe0527a, 0.3, true);
    c.caixa(2.6, 0, d / 2 + 0.55, 0.5, 0.45, 0.5, 0xb5622e, 0, 0xd98a52); c.bola(2.6, 0.72, d / 2 + 0.55, 0.42, 0.36, 0.42, 0x3d7a2e, 0xf2c94c, 0.3, true);
  },
  // moradia moderna (Marginal): volumes brancos e muito vidro
  moradia(c, o) {
    c.caixa(0, 0, 0, 11, 3.2, 8, 0xdcdad2, 0, 0xeeece6);
    c.caixa(-1.5, 3.2, -0.5, 8, 3.0, 6.5, 0xe2e0d8, 0, 0xf0eee8);
    c.caixa(-1.5, 6.2, -0.5, 8.6, 0.25, 7.1, 0xd9d4c8);
    c.caixa(0, 3.2, 0, 11.6, 0.2, 8.6, 0xd9d4c8);
    c.forma('caixa', 0, 1.6, 4.03, 8.5, 2.4, 0.08, 0x1c3f5a, 0x5fa3c8);
    c.forma('caixa', -1.5, 4.7, 2.78, 6.5, 2.2, 0.08, 0x1c3f5a, 0x6fb3d6);
    if (o.acesa) { c.brilho('caixa', -3.5, 1.6, 4.06, 2.2, 2.0, 0.06, 0xffd08a, 1.5); c.brilho('caixa', 0.5, 4.7, 2.82, 2.0, 1.8, 0.06, 0xffd9a0, 1.4); }
    c.caixa(3.5, 3.4, 2, 3.6, 0.9, 0.1, 0x9fd3e6); // guarda de vidro
    c.caixa(8.5, 0, 1, 5, 0.25, 9, 0xe7e1d2); // terraço
    c.caixa(8.5, 0.26, 1, 3.6, 0.06, 6.5, 0x2fc7d6, 0, 0x7fe9f0); // piscina
  },
  // moinho de vento: torre caiada a afunilar sobre soco de pedra, barra de cor, porta e janelas com moldura, capelo e mastro das velas
  moinho(c, o) {
    const B = o.barra || 0x2a62b8, CAL = 0xe9e3d4, CAL2 = 0xf8f4ea, T = o.telhado || 0x5a4a3a, T2 = o.telhado2 || 0x7b6650;
    c.cilindro(0, 0, 0, 3.05, 0.5, 0x8a8478, 0xa29c8e, 2.95); // soco de pedra
    c.cilindro(0, 0.5, 0, 2.75, 0.9, B, B, 2.66); // barra
    c.cilindro(0, 1.4, 0, 2.66, 4.9, CAL, CAL2, 2.05);
    c.cilindro(0, 6.3, 0, 2.16, 0.22, B, B, 2.16); // cinta por baixo do capelo
    c.cone(0, 6.5, 0, 2.5, 2.3, T, T2, 8);
    c.bola(0, 8.85, 0, 0.16, 0.16, 0.16, 0x2b2b2b);
    // porta com moldura e degrau
    c.forma('caixa', 0, 1.25, 2.6, 1.3, 2.5, 0.3, B); c.forma('caixa', 0, 1.15, 2.7, 0.95, 2.1, 0.2, 0x4a2f1c);
    c.caixa(0, 0, 3.0, 1.8, 0.22, 0.7, 0x9a9488);
    // janelas pequenas a meio da torre
    [[1, 0], [-1, 0], [0, -1]].forEach((d) => {
      const r = 2.32, ry = Math.atan2(d[0], d[1]);
      c.forma('caixa', d[0] * r, 4.2, d[1] * r, 0.8, 0.95, 0.2, B, B, 0, ry, 0);
      c.forma('caixa', d[0] * (r + 0.06), 4.2, d[1] * (r + 0.06), 0.5, 0.65, 0.16, 0x1e2a33, 0x1e2a33, 0, ry, 0);
    });
    // eixo das velas e rabo do capelo
    c.forma('cil6', 0, 6.9, 2.3, 0.14, 1.5, 0.14, 0x4a3a2a, 0x4a3a2a, Math.PI / 2, 0, 0);
    c.forma('caixa', 0, 5.6, -3.0, 0.14, 0.14, 3.6, 0x4a3a2a, 0x4a3a2a, 0.55, 0, 0);
  },
  // farol: casa do faroleiro, torre com faixa vermelha, varandim, lanterna envidraçada e cúpula
  farol(c) {
    const CAL = 0xf1ede2, CAL2 = 0xffffff, V = 0xc5302a, FE = 0x2b2b2b;
    c.cilindro(0, 0, 0, 2.7, 0.6, 0x8f897c, 0xa8a294, 2.6);
    c.cilindro(0, 0.6, 0, 2.4, 2.6, CAL, CAL2, 2.1);
    c.cilindro(0, 3.2, 0, 2.2, 0.25, V, V, 2.2);
    c.cilindro(0, 3.45, 0, 1.75, 6.0, CAL2, CAL2, 1.5);
    c.cilindro(0, 9.45, 0, 1.5, 2.6, V, 0xe0463a, 1.38);
    c.cilindro(0, 12.05, 0, 1.38, 5.6, CAL2, CAL2, 1.15);
    // janelas da escada
    [5.2, 8.2, 13.6, 15.8].forEach((y, i) => { const r = 1.72 - y * 0.035; c.forma('caixa', 0, y, r, 0.42, 0.8, 0.14, 0x1e2a33); c.forma('caixa', i % 2 ? r : -r, y + 0.9, 0, 0.14, 0.8, 0.42, 0x1e2a33); });
    c.forma('caixa', 0, 1.7, 2.2, 1.0, 2.1, 0.2, 0x244a37);
    // varandim com guarda
    c.cilindro(0, 17.65, 0, 1.5, 0.3, FE, FE, 2.05); c.cilindro(0, 17.95, 0, 2.05, 0.12, FE, FE, 2.05);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.caixa(Math.cos(a) * 1.95, 18.05, Math.sin(a) * 1.95, 0.06, 0.95, 0.06, FE); }
    // lanterna
    c.cilindro(0, 18.05, 0, 1.15, 0.5, CAL2, CAL2, 1.15);
    c.cilindro(0, 18.55, 0, 1.05, 1.7, 0x2e5878, 0x8fc4e6, 1.05);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.caixa(Math.cos(a) * 1.07, 18.55, Math.sin(a) * 1.07, 0.07, 1.7, 0.07, FE); }
    c.brilho('esfera', 0, 19.4, 0, 0.7, 0.7, 0.7, 0xfff0b0, 4);
    c.cilindro(0, 20.25, 0, 1.25, 0.16, V, V, 1.25);
    c.forma('esfera', 0, 20.4, 0, 1.15, 0.95, 1.15, V, 0xe0463a);
    c.caixa(0, 21.2, 0, 0.07, 1.0, 0.07, FE); c.bola(0, 21.45, 0, 0.14, 0.14, 0.14, FE);
    // casa do faroleiro
    c.caixa(5.4, 0, 0, 7.4, 0.5, 5.4, 0x8f897c);
    c.caixa(5.4, 0.5, 0, 7, 3.0, 5, 0xe6dfcf, 0, 0xf6f1e4);
    c.caixa(5.4, 0.5, 0, 7.06, 0.7, 5.06, V);
    telhado(c, 5.4, 3.6, 0, 7, 5, 1.5, { quatro: true });
    [3.6, 7.2].forEach((x) => { c.forma('caixa', x, 2.2, 2.52, 1.0, 1.3, 0.1, 0xffffff); c.forma('caixa', x, 2.2, 2.56, 0.75, 1.05, 0.08, 0x1e2a33); });
    c.forma('caixa', 5.4, 1.55, 2.54, 1.0, 2.1, 0.1, 0x244a37);
    c.caixa(7.6, 4.2, -0.8, 0.6, 1.3, 0.6, 0xf1ede2); c.caixa(7.6, 5.5, -0.8, 0.8, 0.15, 0.8, V);
  },
  // Igreja Matriz de Fragoso (Barcelos): nave caiada com cunhais e molduras de granito, frontão barroco de volutas com
  // pináculos, nicho e cruz, torre sineira do lado sul com coruchéu, sacristia baixa de granito e adro levantado, murado
  igrejaFragoso(c) {
    const CAL = 0xe9e4d6, CAL2 = 0xfbf7ec, GR = 0x9d968a, GR2 = 0xc2bbab, MAD = 0x4f3320, VID = 0x2a3f5c, FER = 0x33302c;
    const W = 11, L = 28, H = 8.6, ZF = L / 2; // largura e comprimento da nave, altura das paredes; a fachada fica em +z
    // adro: plataforma de granito claro, com muro caiado e capeamento de pedra do lado da rua (sul) e à frente
    c.caixa(2.2, -1.2, 2.5, 25, 1.5, 42, 0xb9b2a2, 0, 0xcfc8b8);
    c.caixa(14.9, -1.2, 2.5, 0.5, 2.3, 42, CAL2); c.caixa(14.9, 1.1, 2.5, 0.7, 0.14, 42.2, GR2);
    [[-7, 23.5, 7], [9.4, 23.5, 11]].forEach((m) => { c.caixa(m[0], -1.2, m[1], m[2], 2.1, 0.5, CAL2); c.caixa(m[0], 0.9, m[1], m[2] + 0.2, 0.14, 0.7, GR2); });
    c.caixa(0.6, -1.2, 24.3, 5.2, 1.05, 1.2, GR2); c.caixa(0.6, -1.2, 25.3, 5.2, 0.6, 1.0, GR2); // escadaria
    // nave e capela-mor
    c.caixa(0, 0.3, 0, W, H, L, CAL, 0, CAL2);
    c.caixa(0, 0.3, 0, W + 0.1, 1.0, L + 0.1, GR, 0, GR2);
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach((q) => c.caixa(q[0] * (W / 2 - 0.3), 0.3, q[1] * (ZF - 0.3), 0.75, H, 0.75, GR, 0, GR2));
    c.caixa(0, 0.3 + H - 0.3, 0, W + 0.3, 0.3, L + 0.3, GR2);
    telhado(c, 0, 0.3 + H, -0.55, W + 0.4, L - 0.7, 2.6, { aoComprido: true }); // (acaba atrás do frontão)
    c.caixa(0, 0.3, -ZF - 3.6, 8.4, 7.2, 7.2, CAL, 0, CAL2); c.caixa(0, 0.3, -ZF - 3.6, 8.5, 1.0, 7.3, GR, 0, GR2);
    telhado(c, 0, 7.5, -ZF - 3.6, 8.8, 7.6, 2.0, { aoComprido: true });
    // janelas de arco dos lados da nave, com moldura de granito e vitral
    [-1, 1].forEach((l) => [-9, -3, 3, 9].forEach((z) => {
      if (l > 0 && z > 5) return; // (aí fica a torre)
      const x = l * (W / 2 + 0.03);
      c.forma('caixa', x, 5.2, z, 0.14, 2.5, 1.7, GR2); c.forma('cil10', x, 6.45, z, 0.85, 0.14, 0.85, GR2, GR2, 0, 0, Math.PI / 2);
      c.forma('caixa', x + l * 0.04, 5.2, z, 0.12, 2.3, 1.25, VID); c.forma('cil10', x + l * 0.04, 6.35, z, 0.62, 0.12, 0.62, VID, 0x4f79a8, 0, 0, Math.PI / 2);
    }));
    // fachada: portal de granito, três janelas, cornija e frontão de volutas a subir em degraus, com nicho, pináculos e cruz
    const zf = ZF + 0.04;
    c.forma('caixa', 0, 2.55, zf, 2.7, 4.5, 0.2, GR2); c.forma('caixa', 0, 4.95, zf, 3.3, 0.3, 0.34, GR);
    c.forma('caixa', 0, 2.25, zf + 0.06, 1.9, 3.9, 0.16, MAD); c.forma('caixa', 0, 2.25, zf + 0.1, 0.06, 3.9, 0.12, 0x2e1c10);
    [[0, 6.9, 1.5, 2.4], [-3.2, 5.6, 1.25, 2.1], [3.2, 5.6, 1.25, 2.1]].forEach((j) => { c.forma('caixa', j[0], j[1], zf, j[2] + 0.45, j[3] + 0.45, 0.16, GR2); c.forma('caixa', j[0], j[1], zf + 0.05, j[2], j[3], 0.12, VID, 0x4f79a8); c.forma('caixa', j[0], j[1] - j[3] / 2 - 0.3, zf + 0.06, j[2] + 0.7, 0.16, 0.3, GR); });
    c.caixa(0, 0.3 + H - 0.1, ZF, W + 0.5, 0.4, 0.6, GR2);
    let y = 0.3 + H + 0.3;
    [[W, 1.3], [8.2, 1.2], [5.4, 1.2], [2.6, 1.1]].forEach((d, i) => {
      c.caixa(0, y, ZF - 0.05, d[0], d[1], 0.5, CAL2); c.caixa(0, y + d[1], ZF - 0.05, d[0] + 0.3, 0.18, 0.62, GR2);
      // volutas (os cantos redondos do frontão) e pináculos nos degraus
      [-1, 1].forEach((l) => { c.forma('cil10', l * (d[0] / 2 - 0.02), y + d[1] * 0.5, ZF - 0.05, d[1] * 0.52, 0.5, d[1] * 0.52, CAL2, CAL2, Math.PI / 2, 0, 0); if (i < 3) { c.caixa(l * (d[0] / 2 - 0.35), y + d[1] + 0.18, ZF - 0.05, 0.42, 0.5, 0.42, GR2); c.forma('cone8', l * (d[0] / 2 - 0.35), y + d[1] + 1.2, ZF - 0.05, 0.24, 1.1, 0.24, GR, GR2); c.forma('esfera', l * (d[0] / 2 - 0.35), y + d[1] + 1.8, ZF - 0.05, 0.13, 0.13, 0.13, GR2); } });
      y += d[1] + 0.18;
    });
    c.forma('caixa', 0, 0.3 + H + 2.3, ZF + 0.22, 1.0, 1.7, 0.12, GR2); c.forma('caixa', 0, 0.3 + H + 2.3, ZF + 0.26, 0.7, 1.4, 0.1, 0x3a4658); c.forma('caixa', 0, 0.3 + H + 2.15, ZF + 0.3, 0.3, 0.95, 0.12, 0xe8e2d2); c.forma('esfera', 0, 0.3 + H + 2.78, ZF + 0.3, 0.15, 0.15, 0.12, 0xe8e2d2);
    c.caixa(0, y, ZF - 0.05, 0.5, 0.5, 0.5, GR2); c.caixa(0, y + 0.5, ZF - 0.05, 0.16, 1.7, 0.16, GR); c.caixa(0, y + 1.55, ZF - 0.05, 0.9, 0.16, 0.16, GR);
    // torre sineira, encostada à fachada do lado sul: cunhais de granito, óculo, cornijas, sineiras de arco e coruchéu com pináculos
    const TX = W / 2 + 2.2, TZ = ZF - 2.2, TL = 4.4, TH = 14.4;
    c.caixa(TX, 0.3, TZ, TL, TH, TL, CAL, 0, CAL2); c.caixa(TX, 0.3, TZ, TL + 0.1, 1.0, TL + 0.1, GR, 0, GR2);
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach((q) => c.caixa(TX + q[0] * (TL / 2 - 0.28), 0.3, TZ + q[1] * (TL / 2 - 0.28), 0.62, TH + 4.6, 0.62, GR, 0, GR2));
    [9.0, 0.3 + TH].forEach((yy) => c.caixa(TX, yy, TZ, TL + 0.5, 0.35, TL + 0.5, GR2));
    c.forma('cil10', TX, 6.3, TZ + TL / 2 + 0.02, 0.62, 0.14, 0.62, GR2, GR2, Math.PI / 2, 0, 0); c.forma('cil10', TX, 6.3, TZ + TL / 2 + 0.06, 0.4, 0.12, 0.4, VID, VID, Math.PI / 2, 0, 0);
    c.forma('cil10', TX + TL / 2 + 0.02, 6.3, TZ, 0.62, 0.14, 0.62, GR2, GR2, 0, 0, Math.PI / 2); c.forma('cil10', TX + TL / 2 + 0.06, 6.3, TZ, 0.4, 0.12, 0.4, VID, VID, 0, 0, Math.PI / 2);
    const yS = 0.65 + TH;
    c.caixa(TX, yS, TZ, TL - 0.5, 4.2, TL - 0.5, CAL2, 0, 0xffffff);
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach((q) => {
      const ao = q[0] !== 0, px = TX + q[0] * (TL / 2 - 0.22), pz = TZ + q[1] * (TL / 2 - 0.22);
      c.forma('caixa', px, yS + 1.75, pz, ao ? 0.12 : 1.5, 2.7, ao ? 1.5 : 0.12, GR2); c.forma('caixa', px + q[0] * 0.04, yS + 1.75, pz + q[1] * 0.04, ao ? 0.12 : 1.05, 2.3, ao ? 1.05 : 0.12, 0x1c2026);
      c.forma('cil10', px, yS + 3.05, pz, 0.75, 0.12, 0.75, GR2, GR2, ao ? 0 : Math.PI / 2, 0, ao ? Math.PI / 2 : 0); c.forma('cil10', px + q[0] * 0.04, yS + 2.9, pz + q[1] * 0.04, 0.52, 0.12, 0.52, 0x1c2026, 0x1c2026, ao ? 0 : Math.PI / 2, 0, ao ? Math.PI / 2 : 0);
      c.forma('cone8', px - q[0] * 0.5, yS + 2.2, pz - q[1] * 0.5, 0.36, 0.6, 0.36, 0x8a6a22, 0xc9a84a);
    });
    c.caixa(TX, yS + 4.2, TZ, TL + 0.3, 0.35, TL + 0.3, GR2);
    c.forma('cone8', TX, yS + 6.6, TZ, 1.9, 4.2, 1.9, CAL2, 0xffffff, 0, Math.PI / 8, 0);
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach((q) => { c.caixa(TX + q[0] * (TL / 2 - 0.2), yS + 4.55, TZ + q[1] * (TL / 2 - 0.2), 0.4, 0.45, 0.4, GR2); c.forma('cone8', TX + q[0] * (TL / 2 - 0.2), yS + 5.6, TZ + q[1] * (TL / 2 - 0.2), 0.22, 1.2, 0.22, GR, GR2); });
    c.forma('esfera', TX, yS + 8.85, TZ, 0.24, 0.24, 0.24, GR2); c.caixa(TX, yS + 9.0, TZ, 0.1, 1.2, 0.1, FER); c.caixa(TX, yS + 9.75, TZ, 0.6, 0.1, 0.1, FER);
    // sacristia baixa, de granito aparelhado, ao longo do lado sul
    c.caixa(W / 2 + 2.9, 0.3, -3.5, 5.8, 3.5, 17, 0xc9c0ac, 0, 0xddd5c2);
    c.forma('telhado2', W / 2 + 2.9, 4.5, -3.5, 17.4, 1.4, 6.6, 0x9c4426, 0xd9824c, 0, Math.PI / 2, 0);
    [-9, -5, -1, 3].forEach((z) => { c.forma('caixa', W / 2 + 5.83, 2.2, z, 0.12, 1.5, 1.0, GR2); c.forma('caixa', W / 2 + 5.87, 2.2, z, 0.1, 1.2, 0.7, VID); });
    c.forma('caixa', W / 2 + 5.83, 1.55, -11.2, 0.12, 2.5, 1.3, GR2); c.forma('caixa', W / 2 + 5.87, 1.45, -11.2, 0.1, 2.2, 1.0, MAD);
  },
  // capela caiada: cunhais e barra de cor, frontão com sineira e sino, cruz, óculo, porta com moldura, escadaria e adro murado
  capela(c, o) {
    const B = o.barra || 0xe0b23a, CAL = 0xe6dfcf, CAL2 = 0xf7f2e6, PED = 0x9a9488, MAD = 0x4f3320;
    c.caixa(0, 0, 0, 5.6, 0.35, 8.6, PED);
    c.caixa(0, 0.35, 0, 5, 4.3, 8, CAL, 0, CAL2);
    c.caixa(0, 0.35, 0, 5.08, 0.8, 8.08, B);
    [[-2.4, 3.9], [2.4, 3.9], [-2.4, -3.9], [2.4, -3.9]].forEach((p) => c.caixa(p[0], 0.35, p[1], 0.42, 4.4, 0.42, B)); // cunhais
    telhado(c, 0, 4.75, 0, 5.2, 8.2, 1.9, { aoComprido: true });
    // frontão por cima da fachada
    c.caixa(0, 4.65, 3.95, 5.1, 0.22, 0.5, B);
    c.caixa(0, 4.87, 3.95, 3.9, 0.75, 0.42, CAL2); c.caixa(0, 5.62, 3.95, 2.7, 0.7, 0.42, CAL2);
    // sineira com arco e sino
    c.caixa(-0.72, 6.32, 3.95, 0.36, 1.5, 0.42, CAL2); c.caixa(0.72, 6.32, 3.95, 0.36, 1.5, 0.42, CAL2);
    c.caixa(0, 7.82, 3.95, 1.9, 0.3, 0.5, B); c.caixa(0, 8.12, 3.95, 1.2, 0.35, 0.42, CAL2);
    c.forma('cone8', 0, 7.2, 3.95, 0.36, 0.55, 0.36, 0x9a7a2a, 0xd8b85a); c.bola(0, 6.9, 3.95, 0.09, 0.09, 0.09, 0x3a3a3a);
    c.caixa(0, 8.47, 3.95, 0.13, 1.15, 0.13, 0x33302c); c.caixa(0, 9.15, 3.95, 0.62, 0.13, 0.13, 0x33302c);
    // porta, moldura e óculo
    c.forma('caixa', 0, 1.75, 4.03, 1.75, 3.0, 0.12, B); c.forma('caixa', 0, 1.65, 4.08, 1.3, 2.6, 0.1, MAD);
    c.forma('caixa', 0, 1.65, 4.12, 0.05, 2.6, 0.08, 0x2e1c10);
    c.forma('cil10', 0, 3.95, 4.03, 0.52, 0.12, 0.52, B, B, Math.PI / 2, 0, 0); c.forma('cil10', 0, 3.95, 4.07, 0.36, 0.12, 0.36, 0x22303c, 0x22303c, Math.PI / 2, 0, 0);
    // janelas laterais
    [-1, 1].forEach((l) => [-1.8, 1.4].forEach((z) => { c.forma('caixa', l * 2.52, 2.9, z, 0.1, 1.5, 0.85, B); c.forma('caixa', l * 2.56, 2.9, z, 0.08, 1.25, 0.6, 0x22303c); }));
    // escadaria e muro do adro
    c.caixa(0, 0, 4.75, 2.6, 0.18, 1.0, PED); c.caixa(0, 0.18, 4.55, 2.2, 0.17, 0.6, PED);
    [-1, 1].forEach((l) => { c.caixa(l * 3.6, 0, 5.6, 2.6, 0.75, 0.35, CAL2); c.caixa(l * 3.6, 0.75, 5.6, 2.7, 0.1, 0.45, B); c.caixa(l * 2.2, 0, 5.6, 0.45, 1.05, 0.45, CAL2); });
  },
  // Palácio da Pena (Sintra), visto do lado da estrada: sobre o penedo, a torre do relógio e o convento a vermelho,
  // a ala de azulejo azul-violeta ao centro e o palácio novo a amarelo, com o torreão redondo de cúpula; ameias por todo o lado
  palacio(c) {
    const VM = 0xb5332a, VM2 = 0xd9503c, AM = 0xe3ab22, AM2 = 0xf7cf4c, AZ = 0x6f6aa6, AZ2 = 0x9a95c8, PD = 0x8b8778, PD2 = 0xb3ae9c, JAN = 0x2a2a33, CAL = 0xefe7d2;
    const ameias = (x0, x1, y, z, cor, passo, ao) => { for (let x = x0; x <= x1 + 0.01; x += passo || 1.5) { if (ao) c.caixa(z, y, x, 0.5, 0.9, 0.75, cor); else c.caixa(x, y, z, 0.75, 0.9, 0.5, cor); } };
    const anelAmeias = (x, y, z, r, n, cor) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; c.caixa(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.6, 0.85, 0.6, cor, -a); } };
    const janela = (x, y, z, w, h, luz) => { c.forma('caixa', x, y, z, w + 0.35, h + 0.35, 0.12, CAL); if (luz) c.brilho('caixa', x, y, z + 0.06, w, h, 0.1, 0xffc86a, 1.3); else c.forma('caixa', x, y, z + 0.05, w, h, 0.1, JAN); c.forma('cone8', x, y + h / 2 + 0.28, z + 0.02, w / 2 + 0.1, 0.6, 0.08, CAL); };
    const torreao = (x, y, z, r, h, cor, cor2, cup) => { c.cilindro(x, y, z, r, h, cor, cor2, r * 0.96); c.cilindro(x, y + h, z, r * 1.12, 0.3, cor2, cor2, r * 1.12); c.forma('esfera', x, y + h + 0.3 + r * 0.55, z, r * 0.95, r * 0.95, r * 0.95, cup, cup); c.cone(x, y + h + 0.3 + r * 1.35, z, r * 0.22, r * 0.9, cup, cup, 8); };
    // penedo
    c.bola(0, -3, 0, 24, 7, 13, 0x6f6c5e, 0x8f8b78, 0.5, true); c.bola(-12, -1.5, 3, 9, 5, 7, 0x66634f, 0x8a8672, 0.5, true); c.bola(13, -2, -2, 10, 5.5, 8, 0x6a6756, 0x8d8975, 0.5, true);
    c.bola(4, -1, 7, 8, 3.5, 4, 0x4f6a3a, 0x6f8a4a, 0.4, true); c.bola(-17, -2, -4, 6, 4, 6, 0x4a6436, 0x688446, 0.4, true);
    // muralha de baixo com arcos (terraço) e ameias
    c.caixa(0, 0, 6.6, 36, 3.6, 1.2, PD, 0, PD2);
    for (let i = -7; i <= 7; i++) { c.forma('caixa', i * 2.3, 1.5, 7.22, 1.3, 2.0, 0.1, 0x3a3a36); c.forma('cil10', i * 2.3, 2.5, 7.2, 0.65, 0.12, 0.65, 0x3a3a36, 0x3a3a36, Math.PI / 2, 0, 0); }
    ameias(-17.5, 17.5, 3.6, 6.9, PD2, 1.6);
    // ----- convento e torre do relógio (vermelho) -----
    c.caixa(-9, 0, 0, 13, 11.5, 10, VM, 0, VM2);
    ameias(-15, -3, 11.5, 4.75, VM2, 1.5); ameias(-4.5, 4.5, 11.5, -2.7, VM2, 1.5, true);
    [-12.5, -9.5, -6.5].forEach((x, i) => { janela(x, 7.6, 5.02, 0.9, 1.9, i === 1); janela(x, 3.6, 5.02, 0.8, 1.5, false); });
    // torre do relógio: quadrada, com guaritas redondas nos cantos, relógio e coruchéu
    c.caixa(-15.5, 0, -1.5, 6.2, 21, 6.2, VM, 0, VM2);
    c.caixa(-15.5, 21, -1.5, 7.0, 0.5, 7.0, VM2);
    for (let i = -1; i <= 1; i++) { c.caixa(-15.5 + i * 2.2, 21.5, 1.75, 0.8, 0.95, 0.5, VM2); c.caixa(-15.5 + i * 2.2, 21.5, -4.75, 0.8, 0.95, 0.5, VM2); c.caixa(-12.25, 21.5, -1.5 + i * 2.2, 0.5, 0.95, 0.8, VM2); c.caixa(-18.75, 21.5, -1.5 + i * 2.2, 0.5, 0.95, 0.8, VM2); }
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b2]) => { const x = -15.5 + a * 3.2, z = -1.5 + b2 * 3.2; c.cilindro(x, 18, z, 0.5, 1.2, VM, VM2, 0.95); c.cilindro(x, 19.2, z, 0.95, 3.0, VM, VM2, 0.95); c.cone(x, 22.2, z, 1.15, 2.2, 0x8e8a7c, 0xb9b4a2, 8); });
    c.forma('cil10', -15.5, 17.2, 1.66, 1.35, 0.12, 1.35, CAL, CAL, Math.PI / 2, 0, 0); c.forma('cil10', -15.5, 17.2, 1.72, 1.1, 0.1, 1.1, 0xf8f4e6, 0xf8f4e6, Math.PI / 2, 0, 0);
    c.forma('caixa', -15.5, 17.6, 1.8, 0.1, 0.9, 0.05, 0x1c1c1c); c.forma('caixa', -15.15, 17.2, 1.8, 0.7, 0.1, 0.05, 0x1c1c1c);
    janela(-15.5, 12.5, 1.62, 0.9, 2.0, true); janela(-15.5, 7.2, 1.62, 0.8, 1.6, false);
    c.caixa(-15.5, 21.5, -1.5, 3.4, 3.2, 3.4, VM, 0, VM2); c.forma('esfera', -15.5, 25.6, -1.5, 1.9, 1.5, 1.9, 0x8e8a7c, 0xb9b4a2); c.cone(-15.5, 26.6, -1.5, 0.35, 1.8, 0x8e8a7c, 0xb9b4a2, 8);
    // ----- ala de azulejo (azul-violeta), com janelão trabalhado e torrinhas -----
    c.caixa(0.5, 0, 1, 7, 10, 9, AZ, 0, AZ2);
    for (let y = 1.2; y < 9.6; y += 1.2) c.forma('caixa', 0.5, y, 5.52, 7, 0.05, 0.04, 0x55508a);
    ameias(-2.6, 3.6, 10, 5.25, AZ2, 1.25);
    c.forma('caixa', 0.5, 6.2, 5.56, 2.6, 3.4, 0.14, PD2); c.brilho('caixa', 0.5, 6.0, 5.64, 1.5, 2.4, 0.1, 0xffc86a, 1.3); c.forma('cil10', 0.5, 7.9, 5.58, 1.3, 0.14, 1.3, PD2, PD2, Math.PI / 2, 0, 0);
    janela(-1.6, 2.8, 5.52, 0.8, 1.6, false); janela(2.6, 2.8, 5.52, 0.8, 1.6, false);
    [-3, 4].forEach((x) => torreao(x, 8, 5.5, 0.75, 3.4, AM, AM2, AM2));
    // ----- palácio novo (amarelo) e torreão redondo de cúpula -----
    c.caixa(9, 0, 0, 11, 9.5, 10, AM, 0, AM2);
    ameias(4.2, 13.8, 9.5, 4.75, AM2, 1.5);
    [5.8, 8.6, 11.4].forEach((x, i) => { janela(x, 6.2, 5.02, 0.9, 1.9, i !== 1); janela(x, 2.6, 5.02, 0.8, 1.5, false); });
    c.cilindro(16.5, 0, 1.5, 5.4, 13, AM, AM2, 5.2);
    c.cilindro(16.5, 13, 1.5, 5.8, 0.5, AM2, AM2, 5.8); anelAmeias(16.5, 13.5, 1.5, 5.5, 18, AM2);
    c.cilindro(16.5, 13.5, 1.5, 3.4, 2.2, AM, AM2, 3.3); c.forma('esfera', 16.5, 17.2, 1.5, 3.6, 3.0, 3.6, AM, AM2); c.cone(16.5, 19.8, 1.5, 0.5, 2.2, AM2, AM2, 8); c.bola(16.5, 22.2, 1.5, 0.3, 0.3, 0.3, 0xd8c070);
    for (let i = 0; i < 5; i++) { const a = -0.2 + i * 0.75; c.forma('caixa', 16.5 + Math.cos(a) * 5.36, 8.4, 1.5 + Math.sin(a) * 5.36, 0.9, 1.9, 0.14, JAN, JAN, 0, Math.PI / 2 - a, 0); c.forma('caixa', 16.5 + Math.cos(a) * 5.36, 4.2, 1.5 + Math.sin(a) * 5.36, 0.8, 1.5, 0.14, JAN, JAN, 0, Math.PI / 2 - a, 0); }
    torreao(11.5, 9.5, -3.5, 1.3, 5.5, AM, AM2, AM2);
    // pórtico de entrada em pedra, com duas guaritas
    c.caixa(-3.5, 0, 7.6, 5, 5.2, 1.6, PD, 0, PD2); c.forma('caixa', -3.5, 2.0, 8.42, 2.0, 3.4, 0.1, 0x2f2c28); c.forma('cil10', -3.5, 3.7, 8.4, 1.0, 0.12, 1.0, 0x2f2c28, 0x2f2c28, Math.PI / 2, 0, 0);
    [-5.6, -1.4].forEach((x) => { c.cilindro(x, 3.6, 8.2, 0.7, 2.6, PD, PD2, 0.7); c.cone(x, 6.2, 8.2, 0.9, 1.6, 0x77735f, 0x9d9884, 8); });
    ameias(-5.2, -1.8, 5.2, 8.1, PD2, 1.1);
  },
  // Torre da Serra da Estrela: o marco de pedra que leva o cume aos 2000 m, as duas torres do antigo radar com cúpula branca e os edifícios baixos de pedra
  torre(c) {
    const PD = 0x8d8679, PD2 = 0xb9b1a2, ESC = 0x6a655b, BR = 0xe6e3da, BR2 = 0xffffff, AR = 0x3b3d42;
    // marco: tronco de pedra a afunilar, cornija, e pilar geodésico no cimo
    c.cilindro(0, 0, 0, 3.0, 0.5, ESC, ESC, 2.9);
    c.cilindro(0, 0.5, 0, 2.5, 6.2, PD, PD2, 1.95);
    for (let y = 1.4; y < 6.5; y += 1.25) c.cilindro(0, y, 0, 2.52 - (y - 0.5) * 0.089, 0.06, ESC, ESC, 2.51 - (y - 0.5) * 0.089);
    c.cilindro(0, 6.7, 0, 2.2, 0.45, ESC, 0x7d776c, 2.2);
    c.cilindro(0, 7.15, 0, 0.5, 1.0, BR, BR2, 0.38); c.caixa(0, 8.15, 0, 0.9, 0.12, 0.9, AR);
    c.forma('caixa', 0, 1.3, 2.32, 1.0, 1.9, 0.2, 0x3a2c20); c.forma('caixa', 0, 3.6, 2.12, 1.1, 0.7, 0.1, 0xd9d2c0);
    // torres do radar: fuste redondo de pedra, plataforma e cúpula esférica de painéis
    [[-11, 2.5, 9.5, 4.0], [11, -4, 7.5, 3.5]].forEach(([x, z, h, r]) => {
      c.cilindro(x, 0, z, r * 0.82, h, PD, PD2, r * 0.74);
      for (let y = 2; y < h; y += 2.4) [0, 1.6, 3.2, 4.8].forEach((a) => c.forma('caixa', x + Math.cos(a) * r * 0.79, y, z + Math.sin(a) * r * 0.79, 0.5, 0.9, 0.12, AR, AR, 0, Math.PI / 2 - a, 0));
      c.cilindro(x, h, z, r * 1.02, 0.4, ESC, ESC, r * 1.02);
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; c.caixa(x + Math.cos(a) * r, h + 0.4, z + Math.sin(a) * r, 0.06, 0.9, 0.06, AR); }
      c.forma('esfera', x, h + 0.4 + r * 0.82, z, r * 0.95, r * 0.95, r * 0.95, BR, BR2);
      c.forma('caixa', x, 1.1, z + r * 0.8, 0.9, 2.0, 0.2, 0x3a2c20);
    });
    // edifícios baixos de pedra, de telhado escuro (lojas e abrigo)
    [[-3, -9, 14, 5.5], [9, 6, 8, 5]].forEach(([x, z, w, d]) => {
      c.caixa(x, 0, z, w, 3.0, d, PD, 0, PD2);
      telhado(c, x, 3.1, z, w + 0.5, d + 0.5, 1.5, { quatro: true, cor: 0x3a3d42, cor2: 0x5a5e64 });
      for (let i = 0; i < Math.floor(w / 2.6); i++) { const xx = x - w / 2 + 1.6 + i * 2.6; c.forma('caixa', xx, 1.6, z + d / 2 + 0.03, 1.0, 1.2, 0.1, i % 3 === 1 ? 0x3a2c20 : 0x26323a); }
    });
  },
  // ----- Viana do Castelo -----
  // Santuário de Santa Luzia (Ventura Terra, 1904–1959): cruz grega de granito, três grandes rosáceas, zimbório
  // central com lanternim e quatro torres de cúpula nos cantos, no alto do monte. A frente (escadaria) fica para +z.
  basilicaSantaLuzia(c) {
    const G = 0x8d8676, G2 = 0xb3ab99, ESC = 0x7d776a, CUP = 0x7f7b72, CUP2 = 0xa5a094, VID = 0x27405e, MAD = 0x4a3020;
    // adro e escadaria
    c.caixa(0, -3, 0, 46, 3.6, 46, ESC, 0, 0x9a958a);
    for (let i = 0; i < 7; i++) c.caixa(0, -3 + i * 0.5, 23 + (7 - i) * 0.9, 16 - i * 0.6, 0.5, 1.8, 0xb1ab9e);
    // braços da cruz: cada um com frontão, rosácea e contrafortes
    const braco = (ry, portal) => {
      const s = Math.sin(ry), k = Math.cos(ry), R = (x, z) => [x * k + z * s, -x * s + z * k];
      const cx = (x, y, z, w, h, d, cor, cor2) => { const p = R(x, z); c.caixa(p[0], y, p[1], w, h, d, cor, ry, cor2); };
      cx(0, 0.6, 12.5, 17, 21, 9, G, G2);
      c.forma('telhado2', R(0, 12.5)[0], 23.6, R(0, 12.5)[1], 17.4, 4.2, 9.4, G2, 0xd9d3c4, 0, ry + Math.PI / 2 * 0, 0);
      cx(0, 21.6, 16.9, 17.6, 0.5, 0.7, G2); cx(0, 0.6, 16.9, 17.6, 1.4, 0.6, ESC);
      [-8.2, 8.2].forEach((x) => { cx(x, 0.6, 16.6, 1.6, 23.5, 1.6, G, G2); const p = R(x, 16.6); c.cone(p[0], 24.1, p[1], 1.1, 2.6, CUP, CUP2, 8); });
      // rosácea: aro de cantaria, vitral e raios
      const pr = R(0, 17.05), pv = R(0, 17.14);
      c.forma('cil10', pr[0], 14.2, pr[1], 4.9, 0.3, 4.9, G2, G2, Math.PI / 2, 0, -ry); c.forma('cil10', pv[0], 14.2, pv[1], 4.1, 0.2, 4.1, 0x2c4a78, 0x5f86c4, Math.PI / 2, 0, -ry);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 6, q = R(0, 17.26); c.forma('caixa', q[0], 14.2, q[1], 8.2, 0.16, 0.1, G2, G2, 0, ry, a); }
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.26, q = R(Math.cos(a) * 2.9, 17.27); c.forma('esfera', q[0], 14.2 + Math.sin(a) * 2.9, q[1], 0.62, 0.62, 0.08, 0x7a2f3a, 0xc9a23c, 0, ry, 0); }
      // friso de arquinhos por baixo do frontão e janelas altas dos lados
      for (let x = -7; x <= 7; x += 1.4) { const q = R(x, 17.04); c.forma('caixa', q[0], 20.6, q[1], 0.7, 1.1, 0.14, G2, G2, 0, ry, 0); }
      [-6.2, 6.2].forEach((x) => { const q = R(x, 17.05); c.forma('caixa', q[0], 13.4, q[1], 1.1, 4.6, 0.12, VID, VID, 0, ry, 0); });
      const pc = R(0, 17.3); c.forma('cil10', pc[0], 14.2, pc[1], 1.0, 0.2, 1.0, G2, G2, Math.PI / 2, 0, -ry);
      if (portal) {
        // pórtico de três arcos com frontão
        cx(0, 0.6, 18.2, 13, 7.6, 2.4, G, G2); cx(0, 8.2, 18.2, 13.6, 0.6, 3, G2);
        c.forma('telhado2', R(0, 18.2)[0], 9.9, R(0, 18.2)[1], 13.6, 2.2, 3, G2, 0xd9d3c4, 0, ry, 0);
        [-4.2, 0, 4.2].forEach((x) => { const a = R(x, 19.42), b = R(x, 19.4); c.forma('caixa', a[0], 3.4, a[1], 2.6, 5.4, 0.12, x ? VID : MAD, null, 0, ry, 0); c.forma('cil10', b[0], 6.1, b[1], 1.3, 0.12, 1.3, x ? VID : MAD, null, Math.PI / 2, 0, -ry); });
      } else [-4.6, 4.6].forEach((x) => { const a = R(x, 17.04); c.forma('caixa', a[0], 5.2, a[1], 1.5, 5, 0.12, VID, null, 0, ry, 0); c.forma('cil10', a[0], 7.7, a[1], 0.75, 0.12, 0.75, VID, null, Math.PI / 2, 0, -ry); });
    };
    braco(0, true); braco(Math.PI / 2); braco(Math.PI); braco(-Math.PI / 2);
    // corpo central e torres dos cantos
    c.caixa(0, 0.6, 0, 17, 25, 17, G, 0, G2);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
      const x = a * 10.6, z = b * 10.6;
      c.caixa(x, 0.6, z, 5.6, 25, 5.6, G, 0, G2); c.caixa(x, 25.6, z, 6.2, 0.5, 6.2, G2);
      c.cilindro(x, 26.1, z, 2.6, 4.4, G, G2, 2.5);
      for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; c.forma('caixa', x + Math.cos(t) * 2.5, 28.3, z + Math.sin(t) * 2.5, 0.7, 2.8, 0.14, VID, VID, 0, Math.PI / 2 - t, 0); }
      c.cilindro(x, 30.5, z, 2.9, 0.4, G2, G2, 2.9); c.forma('esfera', x, 30.9, z, 2.7, 2.9, 2.7, CUP, CUP2); c.cone(x, 33.4, z, 0.4, 1.8, CUP2, CUP2, 8);
      [5.5, 11.5, 17.5].forEach((y) => { c.forma('caixa', x + a * 2.82, y, z, 0.1, 2.6, 1.0, VID); c.forma('caixa', x, y, z + b * 2.82, 1.0, 2.6, 0.1, VID); });
    });
    // zimbório: tambor com janelas e colunas, cúpula de granito, lanternim e cruz
    c.caixa(0, 25.6, 0, 18, 1.2, 18, G2);
    c.cilindro(0, 26.8, 0, 8.4, 9.2, G, G2, 8.2);
    for (let i = 0; i < 16; i++) { const t = i * Math.PI / 8; c.forma('caixa', Math.cos(t) * 8.25, 31.6, Math.sin(t) * 8.25, 1.5, 5.4, 0.2, VID, VID, 0, Math.PI / 2 - t, 0); const u = t + Math.PI / 16; c.cilindro(Math.cos(u) * 8.5, 27.2, Math.sin(u) * 8.5, 0.34, 8.4, G2, G2, 0.3); }
    c.cilindro(0, 36, 0, 9.0, 0.7, G2, G2, 9.0);
    c.forma('esfera', 0, 36.7, 0, 8.5, 8.9, 8.5, CUP, CUP2);
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4 + 0.2; c.forma('caixa', Math.cos(t) * 5.9, 42.3, Math.sin(t) * 5.9, 0.35, 7.6, 0.35, CUP2, CUP2, 0, -t, 0.78); }
    c.cilindro(0, 45, 0, 2.0, 4.4, G, G2, 1.9);
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; c.forma('caixa', Math.cos(t) * 1.95, 47.2, Math.sin(t) * 1.95, 0.6, 2.8, 0.12, VID, VID, 0, Math.PI / 2 - t, 0); }
    c.cilindro(0, 49.4, 0, 2.3, 0.35, G2, G2, 2.3); c.forma('esfera', 0, 49.7, 0, 2.0, 2.3, 2.0, CUP, CUP2);
    c.caixa(0, 51.8, 0, 0.22, 3.2, 0.22, 0x3b3833); c.caixa(0, 53.9, 0, 1.6, 0.22, 0.22, 0x3b3833);
    // ---- pormenor: cantarias, arcos, pináculos, balaustradas ----
    const disco = (x, y, z, r, t, cor, ry, lado) => (lado ? c.forma('cil10', x, y, z, r, t, r, cor, cor, 0, ry, Math.PI / 2) : c.forma('cil10', x, y, z, r, t, r, cor, cor, Math.PI / 2, 0, -ry));
    const cruz = (x, y, z, ry, e) => { c.forma('caixa', x, y + 1.1 * e, z, 0.22 * e, 2.2 * e, 0.22 * e, G2, G2, 0, ry, 0); c.forma('caixa', x, y + 1.5 * e, z, 1.2 * e, 0.22 * e, 0.22 * e, G2, G2, 0, ry, 0); };
    const pinaculo = (x, y, z, e) => { c.caixa(x, y, z, 0.7 * e, 1.1 * e, 0.7 * e, G, 0, G2); c.cone(x, y + 1.1 * e, z, 0.5 * e, 1.9 * e, CUP, CUP2, 8); c.bola(x, y + 3.1 * e, z, 0.16 * e, 0.16 * e, 0.16 * e, G2); };
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((ry, nb) => {
      const sn = Math.sin(ry), k = Math.cos(ry), R = (x, z) => [x * k + z * sn, -x * sn + z * k];
      const cx = (x, y, z, w, h, d, cor, cor2) => { const q = R(x, z); c.caixa(q[0], y, q[1], w, h, d, cor, ry, cor2); };
      // cruz no vértice do frontão, cornijas e cunhais
      const qc = R(0, 16.9); cruz(qc[0], 25.6, qc[1], ry, 1.1);
      cx(0, 9.3, 17.06, 15, 0.35, 0.3, G2); cx(0, 18.9, 17.06, 15, 0.3, 0.3, G2); cx(0, 2.0, 17.08, 15, 0.3, 0.34, G2);
      [-8.2, 8.2].forEach((x) => { [6, 12, 18].forEach((y) => cx(x, y, 16.6, 1.8, 0.3, 1.8, G2)); });
      // moldura de arcos à volta da rosácea
      for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, q = R(Math.cos(a) * 5.15, 17.12); c.forma('esfera', q[0], 14.2 + Math.sin(a) * 5.15, q[1], 0.34, 0.34, 0.12, G2, G2, 0, ry, 0); }
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, q = R(Math.cos(a) * 1.5, 17.3); c.forma('esfera', q[0], 14.2 + Math.sin(a) * 1.5, q[1], 0.3, 0.3, 0.07, 0x2f5d9a, 0x7fa6d8, 0, ry, 0); }
      // paredes laterais do braço: contrafortes e janelas de arco
      [-1, 1].forEach((l) => {
        [9.6, 14.2].forEach((z) => { cx(l * 8.9, 0.6, z, 1.0, 17.5, 1.3, G, G2); cx(l * 8.9, 18.1, z, 1.0, 0.3, 1.5, G2); const q = R(l * 8.8, z); c.forma('telhado2', q[0], 18.9, q[1], 1.3, 1.2, 1.0, G2, G2, 0, ry + Math.PI / 2, 0); });
        const q = R(l * 8.56, 11.9); c.forma('caixa', q[0], 12.6, q[1], 0.14, 5.4, 1.5, VID, VID, 0, ry, 0); disco(q[0], 15.3, q[1], 0.75, 0.14, VID, ry, true);
        const m = R(l * 8.53, 11.9); c.forma('caixa', m[0], 12.6, m[1], 0.1, 5.9, 2.0, G2, G2, 0, ry, 0); disco(m[0], 15.3, m[1], 1.0, 0.1, G2, ry, true);
        cx(l * 8.53, 21.3, 12.5, 0.3, 0.35, 9, G2);
        for (let z = 8.6; z <= 16.6; z += 1.3) { const a = R(l * 8.56, z); c.forma('caixa', a[0], 20.5, a[1], 0.14, 0.9, 0.6, G2, G2, 0, ry, 0); }
      });
      if (nb === 0) {
        // pórtico: colunas com capitel, arquivoltas, degraus e as duas pilastras com lampião
        [-6.3, -2.1, 2.1, 6.3].forEach((x) => { const q = R(x, 19.55); c.cilindro(q[0], 0.6, q[1], 0.36, 0.5, G2, G2, 0.3); c.cilindro(q[0], 1.1, q[1], 0.27, 5.2, G, G2, 0.24); c.cilindro(q[0], 6.3, q[1], 0.26, 0.45, G2, G2, 0.42); });
        [-4.2, 0, 4.2].forEach((x) => { const q = R(x, 19.36); disco(q[0], 6.1, q[1], 1.62, 0.1, G2, ry); });
        cx(0, 7.7, 19.5, 13.2, 0.4, 0.4, G2); const qf = R(0, 19.4); c.forma('esfera', qf[0], 9.9, qf[1], 0.8, 0.8, 0.12, G2, G2, 0, ry, 0); cruz(qf[0], 11.0, R(0, 18.2)[1], ry, 0.7);
        for (let i = 0; i < 3; i++) cx(0, 0.6 - (i + 1) * 0.2 + 0.2, 19.9 + i * 0.5, 13.6, 0.2, 1.0, 0xa9a396);
      } else {
        [-4.6, 4.6].forEach((x) => { const a = R(x, 17.0); c.forma('caixa', a[0], 5.2, a[1], 2.0, 5.5, 0.1, G2, G2, 0, ry, 0); disco(a[0], 7.7, a[1], 1.0, 0.1, G2, ry); });
        cx(0, 0.6, 17.3, 3.2, 5.2, 0.5, G2); const a = R(0, 17.58); c.forma('caixa', a[0], 2.9, a[1], 2.2, 4.4, 0.1, MAD, MAD, 0, ry, 0); disco(a[0], 5.1, a[1], 1.1, 0.1, MAD, ry);
      }
    });
    // torres: cornijas, sineiras de arco, pináculos nos cantos e cruz na cúpula
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
      const x = a * 10.6, z = b * 10.6;
      [8.8, 14.8, 20.6].forEach((y) => c.caixa(x, y, z, 6.0, 0.32, 6.0, G2));
      c.forma('caixa', x + a * 2.84, 22.9, z, 0.12, 3.0, 1.5, 0x23262b); disco(x + a * 2.84, 24.4, z, 0.75, 0.12, 0x23262b, 0, true);
      c.forma('caixa', x, 22.9, z + b * 2.84, 1.5, 3.0, 0.12, 0x23262b); disco(x, 24.4, z + b * 2.84, 0.75, 0.12, 0x23262b, 0);
      c.forma('caixa', x + a * 2.82, 22.9, z, 0.1, 3.6, 2.1, G2); c.forma('caixa', x, 22.9, z + b * 2.82, 2.1, 3.6, 0.1, G2);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([p, q]) => pinaculo(x + p * 2.75, 26.1, z + q * 2.75, 0.8));
      for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4 + Math.PI / 8; c.cilindro(x + Math.cos(t) * 2.62, 26.1, z + Math.sin(t) * 2.62, 0.16, 4.4, G2, G2, 0.14); }
      for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; c.forma('caixa', x + Math.cos(t) * 1.75, 32.2, z + Math.sin(t) * 1.75, 0.14, 2.5, 0.14, CUP2, CUP2, 0, -t, 0.72); }
      c.caixa(x, 35.1, z, 0.12, 1.3, 0.12, 0x3b3833); c.caixa(x, 35.9, z, 0.7, 0.12, 0.12, 0x3b3833);
      // janelas de arco nas faces de fora, com moldura
      [5.5, 11.5, 17.5].forEach((y) => { disco(x + a * 2.82, y + 1.3, z, 0.5, 0.1, VID, 0, true); disco(x, y + 1.3, z + b * 2.82, 0.5, 0.1, VID, 0); });
    });
    // zimbório: arcos das janelas, cornija de modilhões, mais nervuras e colunelos do lanternim
    for (let i = 0; i < 16; i++) {
      const t = i * Math.PI / 8;
      c.forma('cil10', Math.cos(t) * 8.27, 34.3, Math.sin(t) * 8.27, 0.75, 0.2, 0.75, VID, VID, 0, -t, Math.PI / 2);
      c.forma('caixa', Math.cos(t) * 8.2, 28.4, Math.sin(t) * 8.2, 1.9, 0.3, 0.3, G2, G2, 0, Math.PI / 2 - t, 0);
      const u = t + Math.PI / 16; c.cilindro(Math.cos(u) * 8.5, 35.4, Math.sin(u) * 8.5, 0.3, 0.5, G2, G2, 0.5);
      for (let j = 0; j < 2; j++) { const v = t + j * Math.PI / 16; c.caixa(Math.cos(v) * 8.95, 35.55, Math.sin(v) * 8.95, 0.3, 0.45, 0.3, G); }
      const w = t + Math.PI / 16; c.forma('caixa', Math.cos(w) * 5.9, 42.3, Math.sin(w) * 5.9, 0.22, 7.6, 0.22, CUP2, CUP2, 0, -w, 0.78);
    }
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([p, q]) => { pinaculo(p * 8.4, 26.8, q * 8.4, 1.1); });
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4 + Math.PI / 8; c.cilindro(Math.cos(t) * 2.05, 45, Math.sin(t) * 2.05, 0.14, 4.4, G2, G2, 0.12); }
    // adro: balaustrada de granito a toda a volta (aberta na escadaria), lampiões e o Sagrado Coração ao cimo da escada
    for (let i = -10; i <= 10; i++) {
      const d = i * 2.25;
      [[d, -22.7], [-22.7, d], [22.7, d]].forEach(([x, z]) => c.caixa(x, 0.6, z, 0.34, 1.0, 0.34, G2));
      if (Math.abs(d) > 8.5) c.caixa(d, 0.6, 22.7, 0.34, 1.0, 0.34, G2);
    }
    c.caixa(0, 1.5, -22.7, 45.8, 0.2, 0.42, G2); c.caixa(-22.7, 1.5, 0, 0.42, 0.2, 45.8, G2); c.caixa(22.7, 1.5, 0, 0.42, 0.2, 45.8, G2);
    [-1, 1].forEach((l) => { c.caixa(l * 15.8, 1.5, 22.7, 14.2, 0.2, 0.42, G2); c.caixa(l * 8.6, 0.6, 22.9, 1.1, 1.9, 1.1, G, 0, G2); c.bola(l * 8.6, 2.9, 22.9, 0.5, 0.5, 0.5, G2);
      for (let i = 0; i < 7; i++) c.caixa(l * (8.3 - i * 0.3), -3 + i * 0.5, 23 + (7 - i) * 0.9, 0.4, 1.3, 1.8, G2); });
    [[-19, 19], [19, 19], [-19, -19], [19, -19]].forEach(([x, z]) => { c.cilindro(x, 0.6, z, 0.2, 0.5, 0x18221e, 0x2e3d36, 0.14); c.cilindro(x, 1.1, z, 0.07, 2.9, 0x18221e, 0x2e3d36, 0.05); c.brilho('caixa', x, 4.25, z, 0.3, 0.42, 0.3, 0xffd58a, 3); c.cone(x, 4.5, z, 0.3, 0.3, 0x18221e, 0x18221e); });
    c.caixa(0, -3, 33.5, 3.0, 3.4, 3.0, G, 0, G2); c.caixa(0, 0.4, 33.5, 3.5, 0.3, 3.5, G2); c.cilindro(0, 0.7, 33.5, 0.5, 2.7, 0x6f6a5c, 0x9a9484, 0.3); c.bola(0, 3.7, 33.5, 0.34, 0.38, 0.34, 0x9a9484);
    c.forma('caixa', 0, 2.75, 33.5, 2.0, 0.24, 0.3, 0x8a8474, 0x9a9484, 0, 0, 0);
  },
  // Navio-hospital Gil Eannes (1955), atracado na doca: casco branco, superestrutura de três pisos, chaminé ocre de topo preto, mastros e paus de carga. A proa fica para +x.
  gilEannes(c) {
    const BR = 0xeeeae0, BR2 = 0xffffff, VD = 0x2f5a44, PR = 0x24262a, OC = 0xd9a441, MA = 0xc9a66a, JAN = 0x1e2a33;
    c.caixa(0, -1.5, 0, 74, 2.3, 13.2, VD); c.caixa(0, 0.8, 0, 74, 5.2, 13.4, BR, 0, BR2);
    c.caixa(37, -1.5, 0, 9.3, 2.3, 9.3, VD, Math.PI / 4); c.caixa(37, 0.8, 0, 9.5, 6.2, 9.5, BR, Math.PI / 4, BR2); c.caixa(40.5, 6.2, 0, 5.6, 0.9, 5.6, BR2, Math.PI / 4);
    c.cilindro(-37, -1.5, 0, 6.6, 2.3, VD, VD, 6.6); c.cilindro(-37, 0.8, 0, 6.7, 5.2, BR, BR2, 6.7);
    c.caixa(0, 6.0, 0, 86, 0.25, 13.6, MA); // convés
    for (let x = -34; x <= 34; x += 3.4) [-1, 1].forEach((l) => c.forma('esfera', x, 3.6, l * 6.72, 0.33, 0.33, 0.08, JAN, JAN));
    for (let x = -40; x <= 38; x += 2.6) [-1, 1].forEach((l) => c.caixa(x, 6.25, l * 6.6, 0.07, 1.0, 0.07, BR2));
    [-1, 1].forEach((l) => c.caixa(-1, 7.2, l * 6.6, 80, 0.07, 0.07, BR2));
    // superestrutura
    c.caixa(-3, 6.25, 0, 40, 2.7, 12, BR, 0, BR2); c.caixa(-2, 8.95, 0, 33, 2.6, 10.6, BR, 0, BR2); c.caixa(4, 11.55, 0, 13, 2.6, 9.4, BR, 0, BR2); c.caixa(4, 14.15, 0, 14, 0.2, 10.4, BR2);
    for (let x = -21; x <= 15; x += 2.4) [-1, 1].forEach((l) => { c.forma('caixa', x, 7.7, l * 6.02, 1.1, 0.9, 0.08, JAN); if (x > -17 && x < 13) c.forma('caixa', x, 10.4, l * 5.32, 1.1, 0.9, 0.08, JAN); });
    for (let z = -3.6; z <= 3.6; z += 1.2) c.forma('caixa', 10.52, 13.0, z, 0.08, 1.0, 0.9, JAN);
    // chaminé, mastros, paus de carga e baleeiras
    c.cilindro(-6, 11.55, 0, 2.3, 5.6, OC, 0xe6b85a, 2.1); c.cilindro(-6, 17.15, 0, 2.12, 1.3, PR, PR, 2.05);
    [[24, 17], [-27, 15]].forEach(([x, h]) => { c.cilindro(x, 6.2, 0, 0.36, h, OC, OC, 0.2); c.caixa(x, 6.2 + h * 0.62, 0, 0.14, 0.14, 7, OC); c.forma('caixa', x + (x > 0 ? 5 : -5), 11.5, 0, 12, 0.22, 0.22, OC, OC, 0, 0, x > 0 ? -0.5 : 0.5); c.caixa(x, 6.2, 0, 3.4, 2.4, 3.4, BR, 0, BR2); });
    [-14, -8, 0].forEach((x) => [-1, 1].forEach((l) => { c.forma('esfera', x, 12.4, l * 5.4, 2.4, 0.75, 0.9, BR2, BR2); c.caixa(x - 1.6, 11.55, l * 5.2, 0.12, 1.5, 0.12, PR); c.caixa(x + 1.6, 11.55, l * 5.2, 0.12, 1.5, 0.12, PR); }));
    c.caixa(-34, 6.25, 0, 7, 2.4, 8, BR, 0, BR2); c.caixa(30, 6.25, 0, 5, 1.2, 6, 0x6a5a48);
    c.caixa(43.4, 6.6, 0, 0.1, 3.4, 0.1, PR);
    // ---- pormenor ----
    const VM = 0xb5332b, CZ = 0x9aa0a4;
    // segunda fila de vigias, defensas, âncoras e nome à proa
    for (let x = -32; x <= 33; x += 3.4) [-1, 1].forEach((l) => c.forma('esfera', x + 1.7, 1.9, l * 6.72, 0.27, 0.27, 0.08, JAN, JAN));
    [-1, 1].forEach((l) => { c.caixa(0, 0.75, l * 6.72, 74, 0.16, 0.06, VD); c.caixa(0, 5.6, l * 6.74, 76, 0.22, 0.08, 0xd8d3c6); c.forma('caixa', 37.5, 3.4, l * 4.4, 1.5, 1.7, 0.2, PR, PR, 0, -l * Math.PI / 4, 0); c.forma('caixa', 34, 5.0, l * 6.05, 5.2, 0.5, 0.06, PR, PR, 0, -l * 0.42, 0); });
    // guardas dos conveses de cima, asas da ponte e escadas
    [[-3, 8.95, 40, 6.0], [-2, 11.55, 33, 5.3], [4, 14.35, 14, 5.2]].forEach(([x, y, w, z]) => [-1, 1].forEach((l) => { c.caixa(x, y + 0.9, l * z, w, 0.06, 0.06, BR2); c.caixa(x, y + 0.45, l * z, w, 0.04, 0.04, BR2); for (let d = -w / 2; d <= w / 2; d += 2.5) c.caixa(x + d, y, l * z, 0.06, 0.9, 0.06, BR2); }));
    [-1, 1].forEach((l) => { c.caixa(9, 11.55, l * 6.2, 3.2, 0.2, 3.4, BR2); c.caixa(9, 11.75, l * 7.8, 3.2, 1.0, 0.1, BR, 0, BR2); });
    c.caixa(4, 14.35, 0, 5, 1.9, 4.2, BR, 0, BR2); for (let z = -1.5; z <= 1.5; z += 1) c.forma('caixa', 6.54, 15.5, z, 0.08, 0.7, 0.75, JAN); c.caixa(4, 16.25, 0, 5.6, 0.14, 4.8, BR2);
    c.cilindro(3, 16.4, 0, 0.1, 4.2, OC, OC, 0.06); c.caixa(3, 19.4, 0, 0.08, 0.08, 3.2, OC); c.cilindro(5.2, 16.4, 1.2, 0.45, 0.3, BR2, BR2, 0.45); c.caixa(5.2, 16.7, 1.2, 1.5, 0.1, 0.25, CZ, 0.5);
    // chaminé: faixa, apito e escada; ventiladores de pescoço de cisne
    c.cilindro(-4.2, 16.2, 0, 0.09, 2.6, CZ, CZ, 0.09);
    [[-12, 3.6], [-12, -3.6], [1, 3.4], [1, -3.4], [16, 4.2], [16, -4.2], [-20, 4], [-20, -4], [21, 0]].forEach(([x, z]) => { const y = x > 14 || x < -18 ? 8.95 : x > -1 && x < 2 ? 14.15 : 11.55; c.cilindro(x, y, z, 0.3, 1.5, BR, BR2, 0.3); c.forma('esfera', x + 0.25, y + 1.6, z, 0.55, 0.5, 0.5, BR2, BR2); c.forma('cil10', x + 0.62, y + 1.6, z, 0.4, 0.06, 0.4, VM, VM, 0, 0, Math.PI / 2); });
    // mastros: vergas, cesto, cabos de aço até ao convés e antenas entre mastros
    [[24, 17], [-27, 15]].forEach(([x, h]) => {
      c.caixa(x, 6.2 + h * 0.82, 0, 0.1, 0.1, 4.4, OC); c.cilindro(x, 6.2 + h * 0.7, 0, 0.5, 0.7, BR, BR2, 0.55); c.caixa(x, 6.2 + h, 0, 0.05, 1.6, 0.05, PR);
      [[-1, 0], [1, 0]].forEach(([l]) => { const dz = 6.3, L = Math.hypot(dz, h * 0.9), a = Math.atan2(dz, h * 0.9); [-2.2, 2.2].forEach((dx) => c.forma('caixa', x + dx / 2, 6.2 + h * 0.45, l * dz / 2, 0.04, L, 0.04, PR, PR, l * a, 0, dx > 0 ? -0.12 : 0.12)); });
      [1, -1].forEach((sg) => c.forma('caixa', x + sg * 4.6, 12.2, 0, 10.2, 0.2, 0.2, OC, OC, 0, 0, -sg * 0.62));
      c.caixa(x, 8.6, 0, 2.4, 0.8, 4.6, CZ); [-1.6, 1.6].forEach((z) => c.cilindro(x + 1.3, 6.2, z, 0.55, 1.1, CZ, 0xc4c9cc, 0.55));
    });
    { const L = 51.2, a = Math.atan2(2, 51); c.forma('caixa', -1.5, 22.2, 0, L, 0.03, 0.03, PR, PR, 0, 0, a); }
    // escotilhas dos porões, cabrestante, turcos das baleeiras, bandeira à popa e prancha para o cais
    [[17, 4.6], [31, 3.6], [-22, 4.2]].forEach(([x, w]) => { c.caixa(x, 6.25, 0, 5.2, 0.7, w, 0x5d6a5a, 0, 0x7d8a78); c.caixa(x, 6.95, 0, 5.4, 0.08, w + 0.2, 0x4a5548); });
    c.cilindro(38.5, 6.4, 0, 0.6, 0.8, PR, CZ, 0.45); c.caixa(36, 6.4, 0, 1.6, 0.7, 2.6, CZ);
    [-14, -8, 0].forEach((x) => [-1, 1].forEach((l) => { c.forma('caixa', x - 1.6, 13.1, l * 5.7, 0.1, 0.1, 1.2, PR, PR, 0.5 * l, 0, 0); c.forma('caixa', x + 1.6, 13.1, l * 5.7, 0.1, 0.1, 1.2, PR, PR, 0.5 * l, 0, 0); c.forma('caixa', x, 12.75, l * 5.4, 4.6, 0.12, 0.14, 0x9c5a2e); }));
    c.caixa(-41.5, 6.2, 0, 0.08, 4.2, 0.08, BR2); c.forma('caixa', -42.5, 9.6, 0, 0.9, 1.2, 0.04, 0x1f6b3a); c.forma('caixa', -43.7, 9.6, 0, 1.5, 1.2, 0.04, 0xc8281e); c.forma('esfera', -43.0, 9.6, 0, 0.3, 0.3, 0.06, 0xf2c230, 0xf2c230);
    c.forma('caixa', -8, 4.4, 9.6, 1.3, 0.12, 7.4, 0x8d949b, 0x8d949b, 0.5, 0, 0); [-0.6, 0.6].forEach((d) => c.forma('caixa', -8 + d, 5.2, 9.6, 0.05, 0.05, 7.4, BR2, BR2, 0.5, 0, 0));
  },
  // Forte de Santiago da Barra (séc. XVI–XVII): muralha abaluartada de granito na foz do Lima, com guaritas nos ângulos, porta de armas e o casario baixo lá dentro.
  forteSantiago(c) {
    const G = 0x857f6f, G2 = 0xa39c8a, ESC = 0x746e60, ERV = 0x5f7a40, CAL = 0xe2dccb;
    const R = 62, pano = (x0, z0, x1, z1, h) => { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0); c.caixa((x0 + x1) / 2, -2, (z0 + z1) / 2, l, h + 2, 3.4, G, a, G2); c.caixa((x0 + x1) / 2, h, (z0 + z1) / 2, l, 0.5, 4.0, G2, a); c.caixa((x0 + x1) / 2, h + 0.5, (z0 + z1) / 2, l, 1.0, 0.9, G, a, G2);
      // cordão a meia altura, merlões e canhoneiras no parapeito, e o talude da base
      c.caixa((x0 + x1) / 2, h - 1.3, (z0 + z1) / 2, l, 0.35, 3.8, G2, a); c.caixa((x0 + x1) / 2, -2, (z0 + z1) / 2, l, 3.2, 4.6, ESC, a, G);
      const n = Math.max(1, Math.floor(l / 5.5)), ux = (x1 - x0) / l, uz = (z1 - z0) / l;
      for (let i = 0; i < n; i++) { const d = (i + 0.5) * l / n; c.caixa(x0 + ux * d, h + 1.5, z0 + uz * d, l / n - 1.6, 0.9, 1.3, G, a, G2); } };
    const guarita = (x, z) => { c.cilindro(x, 5.5, z, 0.9, 2.2, G, G2, 1.5); c.cilindro(x, 7.7, z, 1.5, 2.6, G, G2, 1.5); c.forma('esfera', x, 10.3, z, 1.6, 1.5, 1.6, G2, 0xd0cabb); c.bola(x, 12, z, 0.3, 0.3, 0.3, G2); };
    // baluartes em ponta de lança nos cinco ângulos
    const cantos = [];
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + 0.3; cantos.push([Math.cos(a) * R, Math.sin(a) * R, a]); }
    cantos.forEach(([x, z, a], i) => {
      const [x2, z2] = cantos[(i + 1) % 5];
      const f = 0.22, pa = [x + (x2 - x) * f, z + (z2 - z) * f], pb = [x + (x2 - x) * (1 - f), z + (z2 - z) * (1 - f)];
      pano(pa[0], pa[1], pb[0], pb[1], 8);
      const ponta = [Math.cos(a) * (R + 24), Math.sin(a) * (R + 24)], [x0, z0] = cantos[(i + 4) % 5], pc = [x + (x0 - x) * f, z + (z0 - z) * f];
      pano(pa[0], pa[1], ponta[0], ponta[1], 8); pano(pc[0], pc[1], ponta[0], ponta[1], 8);
      guarita(ponta[0], ponta[1]);
    });
    c.cilindro(0, -1, 0, R * 0.86, 6.5, ERV, 0x6f8a48, R * 0.84); // terrapleno (por dentro das cortinas)
    // porta de armas virada à cidade (+x), com ponte
    c.caixa(R * 0.83, 0, 6, 5, 10.5, 8, G, 0.3, G2); c.forma('caixa', R * 0.83 + 2.5, 3, 6.8, 0.3, 5, 3.2, 0x2f2c28, null, 0, 0.3, 0); c.caixa(R * 0.83 + 9, 0, 9, 14, 0.6, 4, ESC, 0.3);
    // casario do interior: quartéis de dois pisos e a capela
    [[-12, -10, 34, 9, 0.3], [8, 16, 26, 9, 1.2], [-20, 18, 18, 8, -0.4]].forEach(([x, z, w, d, ry]) => {
      c.caixa(x, 5.5, z, w, 6, d, CAL, ry, 0xfbf7ec);
      c.forma('telhado4', x, 12.6, z, w + 0.8, 2.4, d + 0.8, 0x9c4426, 0xd9824c, 0, ry, 0);
      // janelas de guilhotina nos dois pisos, cunhais de granito e chaminé
      const k = Math.cos(ry), sn = Math.sin(ry), R2 = (a, b) => [x + a * k + b * sn, z - a * sn + b * k];
      for (let a = -w / 2 + 2; a <= w / 2 - 2; a += 3.2) [-1, 1].forEach((l) => [6.6, 9.4].forEach((y) => { const q = R2(a, l * (d / 2 + 0.03)); c.forma('caixa', q[0], y + 0.6, q[1], 1.0, 1.5, 0.08, 0x2a3340, 0x2a3340, 0, ry, 0); const m = R2(a, l * (d / 2 + 0.01)); c.forma('caixa', m[0], y + 0.6, m[1], 1.3, 1.8, 0.06, G2, G2, 0, ry, 0); }));
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([p, q]) => { const m = R2(p * w / 2, q * d / 2); c.caixa(m[0], 5.5, m[1], 0.5, 6, 0.5, G2, ry); });
      const ch = R2(w / 4, 0); c.caixa(ch[0], 12.4, ch[1], 0.9, 2.2, 0.6, CAL, ry);
    });
    // Torre da Roqueta (a torre manuelina que deu origem ao forte), com ameias
    c.caixa(-34, 5.5, -22, 9, 11, 9, G, 0.3, G2); c.caixa(-34, 16.5, -22, 9.8, 0.5, 9.8, G2, 0.3);
    for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6 + 0.3, q = Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))); c.caixa(-34 + Math.cos(t) * 4.6 / q, 17, -22 + Math.sin(t) * 4.6 / q, 1.1, 1.3, 1.1, G, 0.3, G2); }
    c.forma('caixa', -34 + 4.4, 10, -22 - 1.4, 0.1, 1.8, 1.0, 0x2f2c28, null, 0, 0.3, 0);
    // capela de Santiago: frontão, sineira e cruz
    c.caixa(22, 5.5, -14, 7, 6.5, 12, CAL, 0.3, 0xfbf7ec); c.forma('telhado2', 22, 13.2, -14, 12.4, 2.4, 7.6, 0x9c4426, 0xd9824c, 0, 0.3 + Math.PI / 2, 0); c.caixa(22, 14.4, -14, 0.14, 1.4, 0.14, G2); c.caixa(22, 15.3, -14, 0.7, 0.14, 0.14, G2, 0.3);
    // porta de armas: arco, escudo de pedra e dois pináculos; mastro com a bandeira no baluarte da cidade
    c.forma('cil10', R * 0.83 + 2.52, 5.5, 6.8, 1.6, 0.3, 1.6, 0x2f2c28, 0x2f2c28, 0, 0.3, Math.PI / 2); c.forma('caixa', R * 0.83 + 2.6, 8.2, 6.8, 0.25, 1.6, 1.4, G2, G2, 0, 0.3, 0);
    [-1, 1].forEach((l) => { c.caixa(R * 0.83 + 2.2, 10.5, 6.8 + l * 3.2, 0.8, 1.2, 0.8, G2, 0.3); c.cone(R * 0.83 + 2.2, 11.7, 6.8 + l * 3.2, 0.5, 1.5, G2, G2, 8); });
    c.cilindro(R * 0.6, 5.5, -30, 0.14, 13, 0xe6e2d8, 0xffffff, 0.08); c.forma('caixa', R * 0.6 + 1.6, 17.4, -30, 1.3, 1.9, 0.05, 0x1f6b3a); c.forma('caixa', R * 0.6 + 3.3, 17.4, -30, 2.1, 1.9, 0.05, 0xc8281e);
    // peças de artilharia nas canhoneiras viradas ao rio e árvores na parada
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + 0.3 + Math.PI / 5, x = Math.cos(a) * (R * 0.78), z = Math.sin(a) * (R * 0.78); c.forma('cil10', x, 9.3, z, 0.22, 2.6, 0.22, 0x23262b, 0x3a3f44, 0, -a, Math.PI / 2); c.caixa(x - Math.cos(a) * 0.3, 8.5, z - Math.sin(a) * 0.3, 1.6, 0.6, 1.0, 0x5e3b24, -a); }
    [[-2, 30], [14, -30], [-30, 2], [30, 28], [-14, 34]].forEach(([x, z]) => { c.cilindro(x, 5.5, z, 0.3, 3.2, 0x4a3628, 0x5c4534, 0.2); c.bola(x, 10.4, z, 3.2, 2.6, 3.2, 0x2f5a2a, 0x6f9a48, 0.35, true); });
  },
  // Chafariz da Praça da República (João Lopes, o Velho, 1559): tanque, coluna com duas taças e remate com esfera armilar e cruz.
  chafarizViana(c) {
    const G = 0x89836f, G2 = 0xaaa390, AG = 0x3f7388;
    c.cilindro(0, 0, 0, 4.6, 0.3, 0x8f897c, 0x8f897c, 4.6); c.cilindro(0, 0.3, 0, 4.0, 0.3, 0x9a9488, 0x9a9488, 4.0);
    c.cilindro(0, 0.6, 0, 3.3, 1.0, G, G2, 3.4); c.cilindro(0, 1.45, 0, 3.05, 0.12, AG, 0x7fb8cc, 3.05);
    c.cilindro(0, 0.6, 0, 0.75, 2.6, G, G2, 0.5); c.cilindro(0, 3.2, 0, 0.5, 0.4, G2, G2, 1.9); c.cilindro(0, 3.6, 0, 1.9, 0.25, G, G2, 1.95); c.cilindro(0, 3.78, 0, 1.7, 0.08, AG, AG, 1.7);
    c.cilindro(0, 3.85, 0, 0.42, 1.8, G, G2, 0.32); c.cilindro(0, 5.65, 0, 0.32, 0.3, G2, G2, 1.05); c.cilindro(0, 5.95, 0, 1.05, 0.18, G, G2, 1.1);
    c.cilindro(0, 6.13, 0, 0.26, 1.1, G, G2, 0.2); c.bola(0, 7.6, 0, 0.42, 0.42, 0.42, G2);
    c.forma('cil10', 0, 7.6, 0, 0.5, 0.05, 0.5, 0x6a6558, 0x6a6558, 0.5, 0, 0.3);
    c.caixa(0, 8.0, 0, 0.09, 0.8, 0.09, G2); c.caixa(0, 8.5, 0, 0.5, 0.09, 0.09, G2);
    // ---- pormenor: tanque de oito faces com pilastras e almofadas, carrancas com fio de água, esfera armilar ----
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, b = a + Math.PI / 8;
      c.caixa(Math.cos(a) * 3.42, 0.6, Math.sin(a) * 3.42, 0.34, 1.12, 0.42, G2, -a); c.bola(Math.cos(a) * 3.42, 1.86, Math.sin(a) * 3.42, 0.18, 0.18, 0.18, G2);
      c.forma('caixa', Math.cos(b) * 3.33, 1.1, Math.sin(b) * 3.33, 0.1, 0.55, 1.7, 0x9d9783, 0xb5ae9b, 0, -b, 0);
      c.forma('caixa', Math.cos(b) * 3.2, 1.62, Math.sin(b) * 3.2, 0.5, 0.12, 2.5, G2, G2, 0, -b, 0);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      c.bola(Math.cos(a) * 1.9, 3.62, Math.sin(a) * 1.9, 0.2, 0.2, 0.2, G2); c.forma('cil6', Math.cos(a) * 2.1, 2.6, Math.sin(a) * 2.1, 0.03, 2.2, 0.03, 0xbfe4f2, 0xe8f6fb, 0, -a, 0.16);
      const d = a + Math.PI / 4; c.bola(Math.cos(d) * 1.05, 6.0, Math.sin(d) * 1.05, 0.14, 0.14, 0.14, G2); c.forma('cil6', Math.cos(d) * 1.3, 4.9, Math.sin(d) * 1.3, 0.025, 2.2, 0.025, 0xbfe4f2, 0xe8f6fb, 0, -d, 0.2);
      c.forma('caixa', Math.cos(a) * 0.62, 2.0, Math.sin(a) * 0.62, 0.14, 1.6, 0.3, G2, G2, 0, -a, 0); c.bola(Math.cos(a) * 0.5, 4.8, Math.sin(a) * 0.5, 0.16, 0.3, 0.16, G2);
    }
    c.cilindro(0, 3.05, 0, 0.62, 0.16, G2, G2, 0.62); c.cilindro(0, 5.5, 0, 0.42, 0.14, G2, G2, 0.42); c.cilindro(0, 7.1, 0, 0.3, 0.12, G2, G2, 0.3);
    c.forma('cil10', 0, 7.6, 0, 0.52, 0.05, 0.52, 0x6a6558, 0x6a6558, Math.PI / 2, 0, 0); c.forma('cil10', 0, 7.6, 0, 0.52, 0.05, 0.52, 0x6a6558, 0x6a6558, 0, 0, Math.PI / 2); c.forma('cil10', 0, 7.6, 0, 0.55, 0.07, 0.55, 0x7d7868, 0x7d7868, 0, 0, 0);
    c.cilindro(0, 0, 0, 5.3, 0.14, 0x9a9488, 0x9a9488, 5.3);
  },
  // Farol de Montedor (1910): torre quadrada de granito de 28 m com lanterna vermelha, e as casas brancas dos faroleiros.
  farolMontedor(c) {
    const G = 0x8a8474, G2 = 0xa8a18f, V = 0xb8322a, CAL = 0xe9e4d6, FE = 0x2b2b2b;
    c.caixa(0, 0, 0, 6.6, 1, 6.6, 0x8a857a);
    c.forma('caixa', 0, 12, 0, 5.6, 22, 5.6, G, G2);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => c.caixa(a * 2.75, 1, b * 2.75, 0.6, 22, 0.6, G2));
    [5, 10, 15, 20].forEach((y) => { c.forma('caixa', 0, y, 2.82, 0.8, 1.5, 0.1, 0x1e2a33); c.forma('caixa', 2.82, y, 0, 0.1, 1.5, 0.8, 0x1e2a33); });
    c.caixa(0, 23, 0, 7.2, 0.6, 7.2, G2);
    for (let i = -3; i <= 3; i++) { c.caixa(i * 1.1, 23.6, 3.5, 0.07, 1, 0.07, FE); c.caixa(i * 1.1, 23.6, -3.5, 0.07, 1, 0.07, FE); c.caixa(3.5, 23.6, i * 1.1, 0.07, 1, 0.07, FE); c.caixa(-3.5, 23.6, i * 1.1, 0.07, 1, 0.07, FE); }
    c.cilindro(0, 23.6, 0, 1.9, 1.2, V, V, 1.9); c.cilindro(0, 24.8, 0, 1.7, 1.9, 0x2e5878, 0x8fc4e6, 1.7);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.caixa(Math.cos(a) * 1.72, 24.8, Math.sin(a) * 1.72, 0.08, 1.9, 0.08, FE); }
    c.brilho('esfera', 0, 25.8, 0, 0.8, 0.8, 0.8, 0xfff0b0, 4);
    c.forma('esfera', 0, 26.7, 0, 2.0, 1.5, 2.0, V, 0xd8483a); c.caixa(0, 28.1, 0, 0.08, 1.2, 0.08, FE);
    [[-9, 0], [9, 0]].forEach(([x, z]) => { c.caixa(x, 0, z, 11, 4.2, 7, CAL, 0, 0xffffff); c.caixa(x, 0, z, 11.06, 0.8, 7.06, G); telhado(c, x, 4.2, z, 11, 7, 1.7, { quatro: true }); [-3, 0, 3].forEach((d) => c.forma('caixa', x + d, 2.4, z + 3.52, 1.0, 1.4, 0.1, d ? 0x1e2a33 : 0x244a37)); });
    // ---- pormenor: cachorros da varanda, porta e molduras, cúpula com ventilador e cata-vento, anexos e muro ----
    for (let i = -3; i <= 3; i++) { [[i * 1.0, 2.95, 0], [i * 1.0, -2.95, 0], [2.95, i * 1.0, 1], [-2.95, i * 1.0, 1]].forEach(([x, z, g]) => c.forma('caixa', x, 22.5, z, g ? 0.7 : 0.3, 0.9, g ? 0.3 : 0.7, G2, G)); }
    [[0, 3.6], [0, -3.6]].forEach(([x, z]) => c.caixa(x, 24.55, z, 7.2, 0.07, 0.07, FE)); [[3.6, 0], [-3.6, 0]].forEach(([x, z]) => c.caixa(x, 24.55, z, 0.07, 0.07, 7.2, FE));
    c.forma('caixa', 0, 2.3, 2.84, 1.3, 2.6, 0.12, 0x244a37); c.forma('caixa', 0, 2.5, 2.81, 1.9, 3.2, 0.1, G2); c.forma('caixa', 0, 4.5, 2.86, 1.2, 0.5, 0.1, 0xe9e4d6);
    [5, 10, 15, 20].forEach((y) => { c.forma('caixa', 0, y, 2.8, 1.2, 1.9, 0.08, G2); c.forma('caixa', 2.8, y, 0, 0.08, 1.9, 1.2, G2); c.forma('caixa', 0, y, -2.82, 0.8, 1.5, 0.1, 0x1e2a33); c.forma('caixa', -2.82, y, 0, 0.1, 1.5, 0.8, 0x1e2a33); });
    [7.5, 12.5, 17.5].forEach((y) => c.caixa(0, y, 0, 5.75, 0.22, 5.75, G2));
    c.cilindro(0, 26.6, 0, 2.05, 0.22, FE, FE, 2.05); c.bola(0, 28.0, 0, 0.3, 0.3, 0.3, V); c.caixa(0, 29.2, 0, 0.9, 0.05, 0.05, FE); c.forma('caixa', 0.5, 29.2, 0, 0.5, 0.3, 0.03, FE);
    [[-9, 0], [9, 0]].forEach(([x, z]) => { c.caixa(x - 3, 5.2, z - 1, 0.7, 1.6, 0.7, CAL); c.caixa(x + 3, 5.2, z - 1, 0.7, 1.6, 0.7, CAL); [-3, 0, 3].forEach((d) => { c.forma('caixa', x + d, 2.4, z + 3.5, 1.3, 1.8, 0.08, G2); c.forma('caixa', x + d, 2.4, z - 3.52, 1.0, 1.4, 0.1, 0x1e2a33); }); c.caixa(x, 0, z, 0.5, 4.2, 7.1, G2); });
    c.caixa(0, 0, 4.6, 5, 0.3, 2.4, 0x9a9488);
    [[0, 9.5, 31, 0.5], [0, -9.5, 31, 0.5], [15.5, 0, 0.5, 19.5], [-15.5, 0, 0.5, 19.5]].forEach(([x, z, w, d]) => { if (z > 0) { c.caixa(-9.2, -1, z, 12.6, 2.1, d, CAL, 0, 0xffffff); c.caixa(9.2, -1, z, 12.6, 2.1, d, CAL, 0, 0xffffff); } else c.caixa(x, -1, z, w, 2.1, d, CAL, 0, 0xffffff); });
    [-2.9, 2.9].forEach((x) => { c.caixa(x, -1, 9.5, 0.8, 2.6, 0.8, G, 0, G2); c.bola(x, 1.85, 9.5, 0.34, 0.34, 0.34, G2); });
  },
  // ---- mobiliário das cidades reais ----
  // vaso grande de granito com flores (a cor das flores vem da variante)
  vasoFlores(c, o) {
    const G = 0x8f897b, G2 = 0xb9b3a4, F = o.cor || 0xd8344a;
    c.cilindro(0, 0, 0, 0.42, 0.12, G, G2, 0.42); c.cilindro(0, 0.12, 0, 0.24, 0.16, G, G2, 0.3); c.cilindro(0, 0.28, 0, 0.36, 0.5, G, G2, 0.66); c.cilindro(0, 0.78, 0, 0.72, 0.1, G2, G2, 0.72);
    c.bola(0, 0.9, 0, 0.56, 0.2, 0.56, 0x2f5f2c, 0x5a9440, 0.2);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.08 + (i % 5) * 0.12, h = 1.22 - d * d * 0.6; c.bola(Math.cos(a) * d, h, Math.sin(a) * d, 0.19, 0.15, 0.19, F, mistura(F, 0xffffff, 0.35)); }
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; c.forma('cone6', Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62, 0.1, 0.5, 0.1, 0x3f7a35, 0x6fae4a, Math.sin(a) * 2.2, 0, -Math.cos(a) * 2.2); }
  },
  // banco de jardim: ripas de madeira em pés de ferro fundido (o assento fica virado para +z)
  bancoJardim(c) {
    const FE = 0x1b2420, MA = 0x7a4f2c, MA2 = 0xa06b3c;
    [-0.82, 0.82].forEach((x) => { c.caixa(x, 0, 0.18, 0.06, 0.44, 0.06, FE); c.caixa(x, 0, -0.2, 0.06, 0.86, 0.06, FE); c.caixa(x, 0.4, 0, 0.06, 0.05, 0.46, FE); c.forma('caixa', x, 0.62, 0.02, 0.05, 0.05, 0.44, FE, FE, 0.25, 0, 0); });
    for (let i = 0; i < 4; i++) c.caixa(0, 0.44, -0.17 + i * 0.13, 1.8, 0.035, 0.1, MA, 0, MA2);
    for (let i = 0; i < 3; i++) c.forma('caixa', 0, 0.58 + i * 0.13, -0.22 - i * 0.012, 1.8, 0.1, 0.035, MA, MA2, -0.12, 0, 0);
  },
  // cabeço de amarração do cais, de ferro fundido
  cabecoCais(c) {
    c.cilindro(0, 0, 0, 0.3, 0.07, 0x1d2023, 0x2c3035, 0.3); c.cilindro(0, 0.07, 0, 0.19, 0.4, 0x1d2023, 0x33383d, 0.16); c.cilindro(0, 0.47, 0, 0.27, 0.12, 0x2c3035, 0x3a4046, 0.24);
  },
  estacaPontao(c) { c.cilindro(0, 0, 0, 0.15, 3.3, 0x4a3a2a, 0x6b5640, 0.13); },
  // canteiro de jardim: bordadura de buxo aparado e duas cores de flores (as cores vêm da variante)
  canteiro(c, o) {
    const F = o.cor || 0xd8344a, F2 = o.cor2 || 0xf2c230;
    c.caixa(0, 0, 0, 3.6, 0.16, 2.2, 0x4a3a2c);
    c.caixa(0, 0, 1.1, 3.9, 0.36, 0.3, 0x24481f, 0, 0x3b6a2c); c.caixa(0, 0, -1.1, 3.9, 0.36, 0.3, 0x24481f, 0, 0x3b6a2c); c.caixa(1.8, 0, 0, 0.3, 0.36, 2.2, 0x24481f, 0, 0x3b6a2c); c.caixa(-1.8, 0, 0, 0.3, 0.36, 2.2, 0x24481f, 0, 0x3b6a2c);
    for (let i = 0; i < 26; i++) { const x = -1.45 + (i % 9) * 0.36 + ((i * 7) % 3) * 0.05, z = -0.72 + Math.floor(i / 9) * 0.6 + ((i * 5) % 4) * 0.06; c.bola(x, 0.3 + ((i * 3) % 4) * 0.03, z, 0.2, 0.15, 0.2, (Math.floor(i / 9) + (i % 9 > 4 ? 1 : 0)) % 2 ? F : F2, mistura((Math.floor(i / 9) + (i % 9 > 4 ? 1 : 0)) % 2 ? F : F2, 0xffffff, 0.3)); }
    c.bola(0, 0.34, 0, 0.42, 0.36, 0.42, 0x2f5f2c, 0x5a9440, 0.25);
  },
  // barco de pesca do Lima: casco de madeira pintado, casota à ré, mastro com farol e aprestos (a proa fica para +x)
  barcoPesca(c, o) {
    const v = o.v || 0, CASCO = [0x1f5aa8, 0xc0392b, 0x1e7a4c, 0xf1f1ec][v % 4], FX = [0xf4f1e8, 0xf2c230, 0xf4f1e8, 0x1f5aa8][v % 4], MA = 0xb98b56;
    c.forma('caixa', 0, 0.35, 0, 5.4, 1.0, 2.2, CASCO, CASCO); c.forma('caixa', 3.1, 0.45, 0, 1.75, 1.15, 1.75, CASCO, CASCO, 0, Math.PI / 4, 0); c.forma('caixa', -2.9, 0.4, 0, 0.7, 0.95, 1.8, CASCO, CASCO);
    c.caixa(0, 0.82, 0, 5.5, 0.12, 2.28, FX); c.forma('caixa', 3.1, 0.98, 0, 1.8, 0.12, 1.8, FX, FX, 0, Math.PI / 4, 0); c.caixa(0, 0.86, 0, 5.2, 0.06, 1.9, MA);
    c.caixa(-1.3, 0.9, 0, 1.7, 1.5, 1.4, 0xf4f1e8, 0, 0xffffff); c.caixa(-1.3, 2.4, 0, 1.95, 0.08, 1.65, CASCO); [-1, 1].forEach((l) => c.forma('caixa', -1.3, 1.8, l * 0.71, 1.1, 0.5, 0.05, 0x1e2a33)); c.forma('caixa', -0.44, 1.8, 0, 0.05, 0.5, 0.9, 0x1e2a33);
    c.cilindro(0.6, 0.9, 0, 0.06, 3.4, 0xd8d8d8, 0xd8d8d8, 0.04); c.forma('caixa', 1.5, 2.7, 0, 2.2, 0.05, 0.05, 0xd8d8d8, 0xd8d8d8, 0, 0, -0.5); c.brilho('esfera', 0.6, 4.35, 0, 0.07, 0.07, 0.07, 0xffe9b0, 2);
    c.caixa(1.9, 0.9, 0.4, 0.8, 0.4, 0.6, 0x2c7a6a); c.caixa(2.0, 0.9, -0.45, 0.6, 0.3, 0.5, 0xd67a2a); [-1.6, 0.4, 2.2].forEach((x) => [-1, 1].forEach((l) => c.forma('esfera', x, 0.5, l * 1.16, 0.2, 0.3, 0.1, 0xe8552e, 0xe8552e)));
  },
  muro(c, o) { // 6 m de muro baixo de pedra
    c.caixa(0, 0, 0, 6.05, 0.85, 0.45, o.cor || 0x7c766b, 0, o.cor2 || 0xa8a193);
    for (let i = -2; i <= 2; i++) c.bola(i * 1.2 + 0.2, 0.9, 0, 0.42, 0.16, 0.26, o.cor || 0x7c766b, o.cor2 || 0xb3ac9e, 0.4);
  },
  vedacao(c) { // 6 m de vedação de madeira
    [-3, 0, 3].forEach((x) => c.caixa(x, 0, 0, 0.14, 1.15, 0.14, 0x7b5a3c, 0, 0x9a744e));
    c.caixa(0, 0.45, 0, 6, 0.1, 0.06, 0x8a6746); c.caixa(0, 0.9, 0, 6, 0.1, 0.06, 0x8a6746);
  },
  rail(c) { // 6 m de rail metálico de proteção
    [-3, -1, 1, 3].forEach((x) => c.caixa(x, 0, 0, 0.1, 0.72, 0.1, 0x8d949b));
    c.caixa(0, 0.5, 0.06, 6.05, 0.28, 0.05, 0xc3c9cf, 0, 0xeef2f5);
  },
  candeeiro(c) {
    c.cilindro(0, 0, 0, 0.11, 6.2, 0x2f3338, 0x4a5058, 0.07);
    c.forma('caixa', 0.7, 6.25, 0, 1.6, 0.08, 0.1, 0x2f3338);
    c.forma('caixa', 1.4, 6.15, 0, 0.6, 0.12, 0.3, 0x2f3338);
    c.brilho('caixa', 1.4, 6.06, 0, 0.5, 0.06, 0.24, 0xffd58a, 3.5);
  },
  // candeeiros de época das cidades: lanterna de quatro faces em coluna de ferro fundido, e em consola de parede
  candeeiroEpoca(c) {
    const V = 0x18221e, V2 = 0x2e3d36;
    c.cilindro(0, 0, 0, 0.21, 0.42, V, V2, 0.16); c.cilindro(0, 0.42, 0, 0.14, 0.3, V, V2, 0.085);
    c.cilindro(0, 0.72, 0, 0.075, 2.7, V, V2, 0.048); c.cilindro(0, 1.5, 0, 0.095, 0.09, V, V2, 0.095); c.cilindro(0, 3.05, 0, 0.07, 0.07, V, V2, 0.07);
    c.forma('caixa', 0, 3.2, 0, 0.78, 0.035, 0.035, V); c.bola(0.39, 3.2, 0, 0.04, 0.04, 0.04, V); c.bola(-0.39, 3.2, 0, 0.04, 0.04, 0.04, V);
    c.cilindro(0, 3.42, 0, 0.05, 0.14, V, V2, 0.15);
    lanterna(c, 0, 3.56, 0, V, V2);
  },
  candeeiroConsola(c) {
    const V = 0x18221e, V2 = 0x2e3d36;
    c.forma('caixa', 0.025, 0.05, 0, 0.05, 0.62, 0.16, V);
    c.forma('caixa', 0.46, 0.3, 0, 0.92, 0.04, 0.04, V);
    c.forma('caixa', 0.36, 0.06, 0, 0.86, 0.035, 0.035, V, V, 0, 0, 0.6);
    c.bola(0.72, 0.36, 0, 0.06, 0.06, 0.06, V); c.bola(0.06, -0.2, 0, 0.05, 0.05, 0.05, V);
    c.forma('caixa', 0.86, 0.22, 0, 0.03, 0.16, 0.03, V);
    lanterna(c, 0.86, -0.42, 0, V, V2);
  },
  // elétrico amarelo de Lisboa (um «remodelado» de dois eixos), parado nos carris, com a vara no fio
  eletrico(c) {
    const AM = 0xeab308, AM2 = 0xffd23a, CR = 0xf7f1de, VD = 0x1c2730, FE = 0x23282b, TJ = 0x8f9290, TJ2 = 0xb9bbb8, MAD = 0x5e3420;
    // carris embutidos na calçada e fio aéreo
    c.caixa(0, -0.05, 0, 34, 0.05, 1.5, 0x5a5650);
    for (const z of [-0.45, 0.45]) c.caixa(0, -0.04, z, 34, 0.055, 0.07, 0x9aa0a4);
    c.caixa(0, 5.5, 0, 34, 0.025, 0.025, 0x1a1a1a);
    // rodado: dois eixos, caixas de óleo e molas
    for (const x of [-1.35, 1.35]) {
      for (const z of [-0.47, 0.47]) c.forma('cil10', x, 0.37, z, 0.37, 0.11, 0.37, FE, 0x4a5054, Math.PI / 2, 0, 0);
      c.forma('cil6', x, 0.37, 0, 0.07, 1.0, 0.07, FE, FE, Math.PI / 2, 0, 0);
      for (const z of [-0.62, 0.62]) c.caixa(x, 0.27, z, 0.5, 0.22, 0.1, 0x33393c);
    }
    for (const z of [-0.62, 0.62]) c.caixa(0, 0.36, z, 3.9, 0.12, 0.08, FE);
    c.caixa(0, 0.5, 0, 8.3, 0.22, 2.0, 0x2a2e30);
    // salão: saia amarela, friso, janelas e faixa de cima
    c.caixa(0, 0.72, 0, 5.4, 1.0, 2.3, AM, 0, AM2);
    c.caixa(0, 0.72, 0, 5.42, 0.09, 2.32, 0x8a6a10);
    c.caixa(0, 1.72, 0, 5.44, 0.07, 2.34, CR);
    c.caixa(0, 1.79, 0, 5.3, 0.9, 2.18, VD);
    for (let i = 0; i <= 8; i++) for (const z of [-1.12, 1.12]) c.caixa(-2.7 + i * 0.675, 1.79, z, i % 8 ? 0.07 : 0.12, 0.9, 0.07, CR);
    for (const z of [-1.12, 1.12]) c.caixa(0, 2.4, z, 5.4, 0.04, 0.05, CR);
    c.caixa(0, 2.69, 0, 5.44, 0.3, 2.3, CR);
    // plataformas das pontas: mais estreitas, com porta de madeira, para-brisas, farol e bandeira de destino
    for (const g of [-1, 1]) {
      c.caixa(g * 3.42, 0.72, 0, 1.45, 1.0, 2.1, AM, 0, AM2);
      c.caixa(g * 4.25, 0.72, 0, 0.3, 1.0, 1.66, AM, 0, AM2);
      for (const z of [-0.84, 0.84]) c.cilindro(g * 4.17, 0.72, z, 0.22, 1.0, AM, AM2);
      c.caixa(g * 3.5, 1.72, 0, 1.64, 0.07, 2.14, CR); c.caixa(g * 4.27, 1.72, 0, 0.3, 0.07, 1.72, CR);
      c.caixa(g * 3.42, 1.79, 0, 1.45, 0.9, 1.98, VD); c.caixa(g * 4.24, 1.79, 0, 0.26, 0.9, 1.58, VD);
      for (const z of [-0.82, 0.82]) { c.cilindro(g * 4.18, 1.79, z, 0.07, 0.9, CR); c.caixa(g * 3.42, 2.4, z * 1.24, 1.45, 0.04, 0.05, CR); }
      c.caixa(g * 4.38, 1.79, 0, 0.05, 0.9, 0.07, CR);
      for (const z of [-1.02, 1.02]) { c.caixa(g * 2.74, 1.79, z, 0.1, 0.9, 0.08, CR); c.caixa(g * 3.25, 0.74, z + Math.sign(z) * 0.035, 0.78, 1.92, 0.05, MAD, 0, 0x7a4a2c); c.caixa(g * 3.25, 1.85, z + Math.sign(z) * 0.05, 0.56, 0.7, 0.04, VD); c.caixa(g * 3.25, 0.42, z + Math.sign(z) * 0.16, 0.8, 0.05, 0.3, FE); }
      c.caixa(g * 3.5, 2.69, 0, 1.64, 0.3, 2.1, CR); c.caixa(g * 4.27, 2.69, 0, 0.3, 0.3, 1.7, CR);
      c.caixa(g * 4.43, 2.73, 0, 0.03, 0.2, 0.86, 0x121416);
      c.brilho('caixa', g * 4.45, 2.83, 0, 0.02, 0.13, 0.5, 0xffc24a, 1.6);
      c.forma('cil10', g * 4.42, 1.12, 0, 0.13, 0.08, 0.13, 0xd9d9d4, 0xffffff, 0, 0, Math.PI / 2);
      c.brilho('caixa', g * 4.47, 1.12, 0, 0.02, 0.15, 0.15, 0xfff2c8, 2.2);
      c.caixa(g * 4.44, 0.5, 0, 0.14, 0.18, 1.7, FE);
      c.forma('caixa', g * 4.5, 0.2, 0, 0.05, 0.32, 1.5, 0x3a4044, 0x3a4044, 0, 0, g * 0.35);
      c.caixa(g * 4.42, 1.3, g * 0.55, 0.04, 0.34, 0.5, 0xf3ecd6);
    }
    // tejadilho abaulado, base da vara e vara até ao fio
    c.caixa(0, 2.99, 0, 8.72, 0.07, 2.38, TJ);
    c.forma('cil10', 0, 3.04, 0, 0.34, 8.6, 1.12, TJ, TJ2, 0, 0, Math.PI / 2);
    c.caixa(0, 3.36, 0, 1.3, 0.1, 0.6, FE); c.cilindro(0, 3.4, 0, 0.12, 0.22, FE);
    c.forma('caixa', -1.85, 4.55, 0, 4.2, 0.05, 0.05, FE, FE, 0, 0, -0.5);
    c.bola(-3.7, 5.45, 0, 0.07, 0.07, 0.07, FE);
  },
  fardo(c) { c.forma('cil10', 0, 0.75, 0, 0.75, 1.3, 0.75, 0xc9a23c, 0xf3d877, 0, 0, Math.PI / 2); },
  // vaca malhada (frísia), de corpo arredondado, cabeça baixa, cornos, orelhas, úbere e rabo
  vaca(c) {
    const BR = 0xf1ede4, BR2 = 0xffffff, PR = 0x1b1a19, RO = 0xe2a79a;
    c.bola(0, 1.08, 0, 0.92, 0.5, 0.42, BR, BR2, 0, true);
    c.bola(-0.62, 1.12, 0, 0.42, 0.46, 0.4, BR, BR2, 0, true); c.bola(0.62, 1.1, 0, 0.42, 0.47, 0.39, BR, BR2, 0, true);
    // malhas pretas, ligeiramente fora do corpo
    c.bola(-0.3, 1.2, 0.2, 0.42, 0.3, 0.26, PR, PR, 0.2, true); c.bola(-0.35, 1.22, -0.2, 0.36, 0.3, 0.26, PR, PR, 0.2, true);
    c.bola(0.52, 1.02, -0.22, 0.3, 0.26, 0.22, PR, PR, 0.2, true); c.bola(0.6, 1.25, 0.16, 0.24, 0.2, 0.26, PR, PR, 0.2, true);
    // pescoço e cabeça
    c.forma('caixa', 1.02, 1.2, 0, 0.5, 0.42, 0.34, PR, PR, 0, 0, -0.55);
    c.bola(1.3, 1.22, 0, 0.3, 0.24, 0.2, PR, PR, 0, true);
    c.forma('caixa', 1.42, 1.2, 0, 0.3, 0.22, 0.1, BR, BR2);
    c.bola(1.56, 1.1, 0, 0.16, 0.14, 0.15, RO, RO, 0, true);
    c.bola(1.2, 1.4, 0.24, 0.07, 0.05, 0.14, PR); c.bola(1.2, 1.4, -0.24, 0.07, 0.05, 0.14, PR);
    c.forma('cone6', 1.16, 1.5, 0.13, 0.04, 0.2, 0.04, 0xd8cfb8, 0xefe8d6, 0.5, 0, 0); c.forma('cone6', 1.16, 1.5, -0.13, 0.04, 0.2, 0.04, 0xd8cfb8, 0xefe8d6, -0.5, 0, 0);
    // pernas com casco escuro
    [[-0.68, 0.22], [-0.68, -0.22], [0.66, 0.2], [0.66, -0.2]].forEach((p) => { c.forma('cil6', p[0], 0.4, p[1], 0.085, 0.8, 0.085, BR, BR2); c.forma('cil6', p[0], 0.05, p[1], 0.095, 0.1, 0.095, 0x2a2622, 0x2a2622); });
    c.bola(-0.42, 0.66, 0, 0.2, 0.14, 0.17, RO, RO, 0, true);
    c.forma('cil6', -1.02, 0.86, 0, 0.025, 0.75, 0.025, BR, BR, 0, 0, 0.1); c.bola(-1.06, 0.46, 0, 0.05, 0.1, 0.05, PR);
  },
  barco(c, o) {
    c.forma('caixa', 0, 0.3, 0, 6.5, 0.9, 1.9, 0xf7f7f2, 0xffffff);
    c.forma('caixa', 3.6, 0.4, 0, 1.6, 0.7, 1.3, 0xf7f7f2, 0xffffff, 0, Math.PI / 4, 0);
    c.caixa(0, 0.75, 0, 6.5, 0.14, 1.95, o.cor || 0x1f5aa8);
    c.caixa(-0.3, 0.75, 0, 0.1, 8.5, 0.1, 0xd8d8d8);
    c.forma('caixa', -1.9, 4.6, 0, 2.9, 6.4, 0.05, 0xffffff, 0xffffff, 0, 0, 0.21);
    c.forma('caixa', 1.3, 4.0, 0, 2.2, 5.2, 0.05, o.vela || 0xfff4d6, 0xffffff, 0, 0, -0.2);
  },
  // rochedo no mar (leixão) ou pedra grande de montanha
  leixao(c, o) {
    c.bola(0, 4, 0, 5, 9, 4.2, o.cor || 0xb27a3c, o.cor2 || 0xf0bd6a, 0.45, true);
    c.bola(4.5, 1.5, 1, 2.6, 4.5, 2.4, o.cor || 0xb27a3c, o.cor2 || 0xe7b060, 0.45, true);
  },
  bananeira(c) { // Madeira
    c.forma('cil6', 0, 1.2, 0, 0.2, 2.4, 0.2, 0x7d8a45, 0x9aa855);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; c.forma('caixa', Math.cos(a) * 1.0, 2.9, Math.sin(a) * 1.0, 2.2, 0.05, 0.7, 0x3f9a3a, 0x9fe05a, 0, -a, -0.5); }
  },
  sinal(c) { c.caixa(0, 0, 0, 0.09, 2.2, 0.09, 0x9aa0a6); },
};

// turbina eólica e velas de moinho: grupos com uma peça que roda
export function criarRotor(tipo, mat) {
  const c = new Construtor(), g = new THREE.Group(), r = new Construtor();
  if (tipo === 'eolica') {
    c.cilindro(0, 0, 0, 1.3, 46, 0xe9ecee, 0xffffff, 0.8);
    c.forma('caixa', 0, 46.6, 0.8, 2, 2, 5, 0xe9ecee, 0xffffff);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; r.forma('caixa', Math.cos(a) * 11.5, Math.sin(a) * 11.5, 0, 23, 1.5, 0.25, 0xf2f4f5, 0xffffff, 0, 0, a); }
    r.forma('esfera', 0, 0, 0, 1.3, 1.3, 1.6, 0xe9ecee);
    const rotor = new THREE.Mesh(r.geometria(), mat); rotor.position.set(0, 46.6, 3.6);
    g.add(new THREE.Mesh(c.geometria(), mat), rotor); g.userData.rotor = rotor; g.userData.vel = 0.9;
  } else {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      r.forma('caixa', Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0, 5.4, 0.1, 0.1, 0x5a4636, 0x5a4636, 0, 0, a);
      r.forma('caixa', Math.cos(a) * 3.3 - Math.sin(a) * 0.55, Math.sin(a) * 3.3 + Math.cos(a) * 0.55, 0.02, 3.6, 1.0, 0.04, 0xf7f2e6, 0xffffff, 0, 0, a);
    }
    const rotor = new THREE.Mesh(r.geometria(), mat); rotor.position.set(0, 6.6, 2.6);
    g.add(rotor); g.userData.rotor = rotor; g.userData.vel = 0.6;
  }
  return g;
}

const cacheGeo = new Map();
// devolve { geo, luz } para um modelo (com variante opcional); as geometrias são partilhadas
export function modelo(nome, variante) {
  const chave = nome + '|' + (variante ? JSON.stringify(variante) : '');
  if (cacheGeo.has(chave)) return cacheGeo.get(chave);
  const c = new Construtor();
  (ARVORES[nome] || CONSTRUCOES[nome])(c, variante || {});
  const r = { geo: c.geometria(), luz: c.luz ? c.luz.geometria() : null };
  cacheGeo.set(chave, r);
  return r;
}
export const ehPlanta = (n) => !!ARVORES[n];

// ---------- corpo humano: geometrias partilhadas ----------
// Cada membro é uma forma de revolução com o volume do músculo (coxa mais grossa em cima, barriga da perna, etc.).
const _geosCorpo = new Map();
function geosCorpo(seg) {
  if (_geosCorpo.has(seg)) return _geosCorpo.get(seg);
  const torno = (perfil) => new THREE.LatheGeometry(perfil.map(([t, r]) => new THREE.Vector2(Math.max(0.0005, r), t - 0.5)), seg);
  const pendurar = (g) => g.clone().translate(0, 0.5, 0).rotateZ(Math.PI); // começa em y=0 e desce até y=-1 (para os peões)
  const G = {
    coxa: torno([[0, 0.02], [0.02, 0.07], [0.12, 0.088], [0.35, 0.086], [0.6, 0.072], [0.82, 0.056], [0.93, 0.05], [0.98, 0.051], [1, 0.046]]),
    perna: torno([[0, 0.046], [0.03, 0.05], [0.1, 0.05], [0.24, 0.061], [0.4, 0.058], [0.6, 0.044], [0.82, 0.034], [0.97, 0.032], [1, 0.015]]),
    braco: torno([[0, 0.02], [0.04, 0.05], [0.2, 0.053], [0.45, 0.05], [0.8, 0.04], [0.96, 0.038], [1, 0.034]]),
    ante: torno([[0, 0.033], [0.04, 0.037], [0.22, 0.044], [0.5, 0.037], [0.85, 0.027], [0.96, 0.026], [1, 0.012]]),
    pescoco: torno([[0, 0.055], [0.5, 0.047], [1, 0.045]]),
    // tronco de raio ~1 (leva escala de profundidade e de largura): anca, cintura, peito, ombros
    tronco: torno([[0, 0.3], [0.03, 0.9], [0.14, 0.97], [0.34, 0.86], [0.62, 1.02], [0.84, 1.05], [0.94, 0.86], [1, 0.42]]),
    esfera: new THREE.SphereGeometry(1, seg + 2, Math.max(6, seg - 2)),
    meia: new THREE.SphereGeometry(1, seg + 2, Math.max(6, seg - 2), 0, Math.PI * 2, 0, Math.PI * 0.56),
  };
  G.coxaP = pendurar(G.coxa); G.pernaP = pendurar(G.perna); G.bracoP = pendurar(G.braco); G.anteP = pendurar(G.ante);
  G.troncoP = G.tronco.clone().translate(0, 0.5, 0);
  // sapato: bico arredondado e calcanhar, com a sola plana
  const sap = new THREE.SphereGeometry(1, seg, 8);
  sap.scale(0.125, 0.052, 0.05); sap.translate(0.05, 0, 0);
  const pos = sap.attributes.position;
  for (let i = 0; i < pos.count; i++) { if (pos.getY(i) < -0.028) pos.setY(i, -0.028); if (pos.getX(i) > 0.08) pos.setY(i, pos.getY(i) * 0.75 - 0.006); }
  sap.computeVertexNormals();
  G.sapato = sap;
  const oc = new THREE.TorusGeometry(0.088, 0.02, 6, 12, 2.3);
  oc.rotateZ(-1.15); oc.rotateX(Math.PI / 2); oc.scale(1, 1.25, 0.95);
  G.oculos = oc;
  _geosCorpo.set(seg, G);
  return G;
}

// ---------- texturas desenhadas: cara e camisola ----------
const _texturas = new Map();
function hex(c) { return '#' + new THREE.Color(c).getHexString(); }
function texturaDe(chave, w, h, desenhar) {
  if (_texturas.has(chave)) return _texturas.get(chave);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  desenhar(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _texturas.set(chave, t);
  return t;
}
// cara: a esfera da cabeça tem o centro da textura virado para a frente
function texturaCara(pele, cabelo, o) {
  o = o || {};
  return texturaDe('cara|' + pele + '|' + cabelo + '|' + (o.mulher ? 'm' : '') + (o.crianca ? 'c' : '') + (o.barba ? 'b' : ''), 512, 256, (g, W, H) => {
    const P = new THREE.Color(pele), escuro = '#' + P.clone().multiplyScalar(0.72).getHexString(), claro = '#' + P.clone().lerp(new THREE.Color(0xffffff), 0.18).getHexString();
    g.fillStyle = hex(pele); g.fillRect(0, 0, W, H);
    // sombra suave dos lados e do queixo, luz na testa e no nariz
    let gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0.1, escuro); gr.addColorStop(0.34, hex(pele)); gr.addColorStop(0.5, claro); gr.addColorStop(0.66, hex(pele)); gr.addColorStop(0.9, escuro);
    g.globalAlpha = 0.55; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    // cabelo: atrás, dos lados e na nuca
    g.fillStyle = hex(cabelo);
    g.fillRect(0, 0, W * 0.2, H * (o.mulher ? 0.8 : 0.66)); g.fillRect(W * 0.8, 0, W * 0.2, H * (o.mulher ? 0.8 : 0.66));
    g.fillRect(0, 0, W, H * 0.24);
    g.beginPath(); g.ellipse(W * 0.5, H * 0.27, W * 0.2, H * 0.09, 0, 0, Math.PI * 2); g.fillStyle = hex(pele); g.fill(); // testa
    g.fillStyle = hex(cabelo);
    [[0.225, 0.36], [0.775, 0.36]].forEach(([u, vv]) => { g.beginPath(); g.ellipse(W * u, H * vv, W * 0.04, H * 0.14, 0, 0, Math.PI * 2); g.fill(); }); // patilhas
    const cx = W * 0.5, oy = H * (o.crianca ? 0.57 : 0.55), dx = W * (o.crianca ? 0.06 : 0.055);
    // bochechas
    g.globalAlpha = 0.22; g.fillStyle = '#e0605a';
    [-1, 1].forEach((k) => { g.beginPath(); g.ellipse(cx + k * dx * 1.5, oy + H * 0.1, W * 0.03, H * 0.045, 0, 0, Math.PI * 2); g.fill(); });
    g.globalAlpha = 1;
    [-1, 1].forEach((k) => {
      const x = cx + k * dx, rx = W * (o.crianca ? 0.027 : 0.023), ry = H * (o.crianca ? 0.05 : 0.038);
      g.fillStyle = '#fbfbf8'; g.beginPath(); g.ellipse(x, oy, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = o.olhos || '#4a3626'; g.beginPath(); g.ellipse(x + k * 1, oy + 1, rx * 0.56, ry * 0.86, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0c0c0c'; g.beginPath(); g.ellipse(x + k * 1, oy + 1, rx * 0.27, ry * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - 2, oy - 2, rx * 0.14, ry * 0.2, 0, 0, Math.PI * 2); g.fill();
      // pálpebra e sobrancelha
      g.strokeStyle = '#2a1c14'; g.lineWidth = o.mulher ? 3 : 2; g.beginPath(); g.ellipse(x, oy, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      g.strokeStyle = hex(cabelo); g.lineWidth = o.mulher ? 3 : 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - k * rx * 1.1, oy - ry * 1.9); g.quadraticCurveTo(x, oy - ry * 2.5, x + k * rx * 1.3, oy - ry * 1.75); g.stroke();
    });
    // nariz (sombra) e boca
    g.strokeStyle = escuro; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 5, oy + H * 0.115); g.quadraticCurveTo(cx, oy + H * 0.135, cx + 5, oy + H * 0.115); g.stroke();
    g.strokeStyle = o.mulher ? '#b6453f' : '#8a4a40'; g.lineWidth = o.mulher ? 5 : 4;
    g.beginPath(); g.moveTo(cx - W * 0.03, oy + H * 0.185); g.quadraticCurveTo(cx, oy + H * 0.225, cx + W * 0.03, oy + H * 0.185); g.stroke();
    if (o.barba) { g.globalAlpha = 0.5; g.fillStyle = hex(cabelo); g.beginPath(); g.ellipse(cx, oy + H * 0.2, W * 0.12, H * 0.16, 0, 0, Math.PI); g.fill(); g.globalAlpha = 1; }
  });
}
// camisola de ciclismo: painéis laterais, faixa no peito, fecho, gola, bolsos e número nas costas
function texturaCamisola(cor, cor2, acento, numero) {
  return texturaDe('cam2|' + cor + '|' + cor2 + '|' + acento + '|' + numero, 512, 512, (g, W, H) => {
    const C = new THREE.Color(cor), esc = '#' + C.clone().multiplyScalar(0.62).getHexString();
    g.fillStyle = hex(cor); g.fillRect(0, 0, W, H);
    // u = 0,25 é o peito; u = 0,75 são as costas; u = 0 e 0,5 são os lados
    g.fillStyle = esc; g.fillRect(0, 0, W * 0.07, H); g.fillRect(W * 0.43, 0, W * 0.14, H); g.fillRect(W * 0.93, 0, W * 0.07, H);
    // faixas no peito e nas costas (dão a volta toda)
    g.fillStyle = hex(cor2); g.fillRect(0, H * 0.3, W, H * 0.15);
    g.fillStyle = hex(acento); g.fillRect(0, H * 0.455, W, H * 0.035); g.fillRect(0, H * 0.27, W, H * 0.02);
    // losango no peito
    g.fillStyle = hex(cor); g.beginPath(); g.moveTo(W * 0.25, H * 0.31); g.lineTo(W * 0.29, H * 0.375); g.lineTo(W * 0.25, H * 0.44); g.lineTo(W * 0.21, H * 0.375); g.closePath(); g.fill();
    // fecho e gola
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(W * 0.247, 0, W * 0.006, H * 0.7);
    g.fillStyle = esc; g.fillRect(0, 0, W, H * 0.07);
    // bainha com elástico e bolsos nas costas
    g.fillStyle = '#15161a'; g.fillRect(0, H * 0.95, W, H * 0.05);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
    g.strokeRect(W * 0.62, H * 0.72, W * 0.26, H * 0.2); g.beginPath(); g.moveTo(W * 0.707, H * 0.72); g.lineTo(W * 0.707, H * 0.92); g.moveTo(W * 0.793, H * 0.72); g.lineTo(W * 0.793, H * 0.92); g.stroke();
    // número nas costas (algarismos simétricos, para não se notar o espelho)
    g.fillStyle = '#15161a'; g.font = '900 ' + Math.round(H * 0.13) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(numero), W * 0.75, H * 0.38);
    // costuras dos painéis, malha do tecido e pregas
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.5; [0.07, 0.43, 0.57, 0.93].forEach((u) => { g.beginPath(); g.moveTo(W * u, 0); g.lineTo(W * u, H); g.stroke(); });
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; [0.074, 0.434, 0.574, 0.934].forEach((u) => { g.beginPath(); g.moveTo(W * u, 0); g.lineTo(W * u, H); g.stroke(); });
    pintarTecido(g, W, H, 1.1);
  });
}

// ---------- ciclista ----------
export function criarCiclista(opc) {
  opc = opc || {};
  const sombras = !!opc.sombras, cores = opc.cores || {}, rico = !!opc.rico, BT = !!opc.btt;
  const tipo = opc.tipo || 'homem', mulher = tipo === 'mulher', menina = tipo === 'menina', crianca = menina || tipo === 'menino' || tipo === 'crianca';
  // proporções: largura dos ombros e das ancas, grossura dos membros, tamanho da cabeça e altura
  const K = mulher ? { omb: 0.87, anca: 1.06, membro: 0.9, cab: 0.97, esc: 0.95 } : menina ? { omb: 0.8, anca: 0.92, membro: 0.8, cab: 1.2, esc: 0.73 } : crianca ? { omb: 0.86, anca: 0.88, membro: 0.86, cab: 1.2, esc: 0.75 } : { omb: 1, anca: 1, membro: 1, cab: 1, esc: 1 };
  const corCabelo = cores.cabelo || 0x3a2a1c;
  const mat = (cor, extra) => (opc.simples ? new THREE.MeshLambertMaterial({ color: cor })
    : new THREE.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.6, metalness: 0.05 }, extra || {})));
  const M = {
    quadro: mat(cores.quadro || 0xff5a1f, { metalness: 0.35, roughness: 0.28 }),
    carbono: mat(0x101114, { roughness: 0.32, metalness: 0.55 }),
    preto: mat(0x151515, { roughness: 0.8 }),
    metal: mat(0xd5dade, { metalness: 1, roughness: 0.18 }),
    pneu: mat(0x17181a, { roughness: 0.92 }),
    disco: mat(0x9aa0a6, { metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }),
    selim: mat(0x121316, { roughness: 0.55 }),
    fita: mat(0x16171a, { roughness: 0.95 }),
    garrafa: mat(0xdfe3e6, { roughness: 0.5 }),
    camisola: mat(cores.camisola || 0xe63946, { roughness: 0.75 }),
    camisola2: mat(cores.camisola2 || 0xfafafa, { roughness: 0.75 }),
    calcoes: mat(0x111318, { roughness: 0.7 }),
    pele: mat(cores.pele || 0xe8b896, { roughness: 0.65 }),
    capacete: mat(cores.capacete || 0x1c1e23, { roughness: 0.34, metalness: 0.1 }),
    sapato: mat(0xfafafa, { roughness: 0.4 }),
    oculos: mat(0x18222e, { metalness: 0.9, roughness: 0.08 }),
    acento: new THREE.MeshBasicMaterial({ color: new THREE.Color(cores.acento || 0xffb347).multiplyScalar(rico ? 1.6 : 1) }),
    luzTras: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.25, 0.15) }),
  };
  M.disco.side = THREE.DoubleSide;
  const grupo = new THREE.Group();
  grupo.scale.setScalar(K.esc);
  const bici = new THREE.Group();
  grupo.add(bici);
  const cil = new THREE.CylinderGeometry(1, 1, 1, rico ? 18 : 8);
  const esf = new THREE.SphereGeometry(1, rico ? 24 : 10, rico ? 16 : 8);
  const Y = new THREE.Vector3(0, 1, 0);
  function colocarTubo(malha, a, b, r) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    malha.position.copy(a).addScaledVector(d, 0.5);
    malha.quaternion.setFromUnitVectors(Y, d.normalize());
    malha.scale.set(r, len, r);
  }
  function tubo(pai, a, b, r, m) {
    const malha = new THREE.Mesh(cil, m);
    colocarTubo(malha, a, b, r);
    malha.castShadow = sombras;
    pai.add(malha);
    return malha;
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
  // a roda da frente fica bem à frente do tubo diagonal: o quadro nunca toca no pneu
  const eixoTras = v(-0.5, R), eixoFrente = v(0.6, R), pedaleiro = v(0, 0.27);
  const selimP = v(-0.17, 0.78), direcaoCima = v(0.405, 0.86), direcaoBaixo = v(0.44, 0.74);
  // rodas: pneu fino, aro de carbono de perfil médio, 24 raios, cubo e disco de travão
  const rodas = [];
  const nR = rico ? 56 : opc.simples ? 20 : 32;
  [eixoTras, eixoFrente].forEach((e, qual) => {
    const roda = new THREE.Group();
    roda.position.copy(e);
    // BTT: pneu largo com cardas (um segundo anel facetado por cima do pneu dá o relevo das cardas)
    const pneu = new THREE.Mesh(BT ? new THREE.TorusGeometry(R - 0.03, 0.03, 10, nR) : new THREE.TorusGeometry(R - 0.0125, 0.0125, 8, nR), M.pneu);
    pneu.castShadow = sombras;
    if (BT) roda.add(new THREE.Mesh(new THREE.TorusGeometry(R - 0.03, 0.032, 4, opc.simples ? 24 : 44), M.pneu));
    const aroG = new THREE.LatheGeometry([[R - 0.062, 0], [R - 0.05, 0.0085], [R - 0.024, 0.0105], [R - 0.021, 0], [R - 0.024, -0.0105], [R - 0.05, -0.0085], [R - 0.062, 0]].map((q) => new THREE.Vector2(q[0], q[1])), nR);
    aroG.rotateX(Math.PI / 2);
    const aro = new THREE.Mesh(aroG, M.carbono); aro.castShadow = sombras;
    const filete = new THREE.Mesh(new THREE.TorusGeometry(R - 0.064, 0.0022, 4, nR), M.acento);
    roda.add(pneu, aro, filete);
    const nRaios = opc.simples ? 6 : 12;
    for (let i = 0; i < nRaios; i++) {
      const a = (i / nRaios) * Math.PI, zz = i % 2 ? 0.014 : -0.014;
      tubo(roda, v(Math.cos(a) * (R - 0.06), Math.sin(a) * (R - 0.06), 0), v(0, 0, zz), 0.0012, M.metal).castShadow = false;
      tubo(roda, v(-Math.cos(a) * (R - 0.06), -Math.sin(a) * (R - 0.06), 0), v(0, 0, -zz), 0.0012, M.metal).castShadow = false;
    }
    tubo(roda, v(0, 0, -0.05), v(0, 0, 0.05), 0.014, M.carbono);
    tubo(roda, v(0, 0, -0.058), v(0, 0, 0.058), 0.005, M.metal);
    const disco = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.072, 20), M.disco); disco.position.z = -0.036; roda.add(disco);
    if (qual === 0) { const cass = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.026, 0.034, 16), M.metal); cass.rotation.x = Math.PI / 2; cass.position.z = 0.036; roda.add(cass); }
    bici.add(roda);
    rodas.push(roda);
  });
  // quadro de estrada: tubos de carbono com as uniões arredondadas, escoras e forqueta dos dois lados da roda
  const rq = 0.019;
  const no = (p, r, m) => bola(bici, p, r, m || M.quadro);
  const cimaSelim = v(-0.155, 0.75), topoDir = v(0.418, 0.83), fundoDir = v(0.455, 0.7);
  tubo(bici, pedaleiro, cimaSelim, rq * 1.0, M.quadro); // tubo do selim
  tubo(bici, pedaleiro, v(0.447, 0.72), rq * 1.5, M.quadro); // tubo diagonal
  tubo(bici, cimaSelim, v(0.425, 0.805), rq * 0.95, M.quadro); // tubo de cima
  tubo(bici, v(0.412, 0.85), fundoDir, rq * 1.3, M.quadro); // caixa de direção
  no(pedaleiro, 0.034); no(cimaSelim, rq * 1.05); no(v(0.44, 0.745), rq * 1.5);
  const cxPed = new THREE.Mesh(cil, M.quadro); cxPed.scale.set(0.03, 0.074, 0.03); cxPed.rotation.x = Math.PI / 2; cxPed.position.copy(pedaleiro); bici.add(cxPed);
  [-1, 1].forEach((k) => {
    tubo(bici, v(-0.02, 0.272, k * 0.03), v(eixoTras.x, eixoTras.y, k * 0.062), 0.0105, M.quadro); // escoras de baixo
    tubo(bici, v(-0.14, 0.715, k * 0.018), v(eixoTras.x, eixoTras.y, k * 0.062), 0.0078, M.quadro); // escoras de cima
    bola(bici, v(eixoTras.x, eixoTras.y, k * 0.062), 0.014, M.quadro);
    // forqueta
    tubo(bici, v(fundoDir.x, fundoDir.y - 0.005, k * 0.012), v(0.475, 0.655, k * 0.052), 0.0125, M.quadro);
    tubo(bici, v(0.475, 0.655, k * 0.052), v(eixoFrente.x, eixoFrente.y, k * 0.054), 0.0098, M.quadro);
    bola(bici, v(0.475, 0.655, k * 0.052), 0.0125, M.quadro); bola(bici, v(eixoFrente.x, eixoFrente.y, k * 0.054), 0.012, M.quadro);
  });
  bola(bici, v(fundoDir.x + 0.004, fundoDir.y - 0.012), 0.024, M.quadro, 1, 0.7, 1.9); // coroa da forqueta
  // pinças de travão de disco
  bola(bici, v(eixoFrente.x - 0.03, eixoFrente.y + 0.065, -0.05), 0.02, M.preto, 0.8, 1.3, 0.6); bola(bici, v(eixoTras.x + 0.055, eixoTras.y + 0.045, -0.05), 0.02, M.preto, 1.3, 0.8, 0.6);
  // espigão, selim com bico e carris
  const espigao = v(-0.196, 0.872);
  tubo(bici, cimaSelim, espigao, 0.0125, M.carbono);
  bola(bici, v(-0.19, 0.878), 0.016, M.metal, 1.6, 0.6, 1.2);
  [-1, 1].forEach((k) => tubo(bici, v(-0.27, 0.884, k * 0.02), v(-0.1, 0.884, k * 0.017), 0.0032, M.metal));
  bola(bici, v(-0.262, 0.905), 0.07, M.selim, 1.02, 0.25, 0.98); bola(bici, v(-0.17, 0.903), 0.07, M.selim, 1.05, 0.21, 0.52); bola(bici, v(-0.085, 0.899), 0.045, M.selim, 1.15, 0.26, 0.42);
  bola(bici, v(-0.325, 0.83), 0.013, M.luzTras, 0.8, 1.6, 1.2); tubo(bici, v(-0.3, 0.84), v(-0.2, 0.845), 0.005, M.preto); // luz traseira
  if (BT) {
    // avanço curto e guiador direito e largo de BTT, com punhos, manetes de travão e amortecedor na forqueta
    const av = v(0.47, 0.885);
    tubo(bici, topoDir, v(0.43, 0.88), 0.017, M.carbono); tubo(bici, v(0.43, 0.88), av, 0.016, M.carbono); no(av, 0.021, M.carbono);
    tubo(bici, v(av.x, av.y + 0.01, -0.36), v(av.x, av.y + 0.01, 0.36), 0.0115, M.carbono);
    [-1, 1].forEach((k) => {
      tubo(bici, v(av.x, av.y + 0.01, k * 0.27), v(av.x, av.y + 0.01, k * 0.37), 0.017, M.preto); // punho
      tubo(bici, v(av.x + 0.005, av.y + 0.012, k * 0.22), v(av.x + 0.085, av.y - 0.005, k * 0.27), 0.005, M.metal); // manete
      bola(bici, v(av.x, av.y + 0.012, k * 0.22), 0.015, M.preto, 1.2, 1, 1);
      tubo(bici, v(fundoDir.x + 0.01, fundoDir.y - 0.02, k * 0.05), v(0.5, 0.56, k * 0.054), 0.02, M.preto); // bainhas do amortecedor
    });
  } else {
  // avanço e guiador de estrada: barra, curvas, manetes
  const avanco = v(0.505, 0.862);
  tubo(bici, topoDir, v(0.41, 0.865), 0.0165, M.carbono);
  tubo(bici, v(0.41, 0.86), avanco, 0.0155, M.carbono); no(v(0.41, 0.862), 0.019, M.carbono); no(avanco, 0.02, M.carbono);
  tubo(bici, v(avanco.x, avanco.y, -0.2), v(avanco.x, avanco.y, 0.2), 0.0125, M.fita);
  tubo(bici, v(avanco.x, avanco.y, -0.055), v(avanco.x, avanco.y, 0.055), 0.0135, M.carbono);
  [-0.2, 0.2].forEach((z) => {
    const curva = [v(0.505, 0.862, z), v(0.55, 0.862, z), v(0.588, 0.852, z), v(0.606, 0.82, z), v(0.602, 0.775, z), v(0.578, 0.74, z), v(0.535, 0.724, z), v(0.485, 0.722, z)];
    for (let i = 0; i < curva.length - 1; i++) { tubo(bici, curva[i], curva[i + 1], 0.0125, M.fita); bola(bici, curva[i + 1], 0.0125, M.fita); }
    bola(bici, v(0.482, 0.722, z), 0.0135, M.acento, 0.5, 1, 1);
    // manete: corpo de borracha, bico e alavanca
    bola(bici, v(0.598, 0.868, z), 0.021, M.preto, 1.7, 1.0, 0.85); bola(bici, v(0.627, 0.893, z), 0.017, M.preto, 0.95, 1.5, 0.8);
    tubo(bici, v(0.632, 0.872, z), v(0.642, 0.79, z), 0.006, M.carbono); bola(bici, v(0.642, 0.79, z), 0.006, M.carbono);
  });
  }
  // bidões nos suportes
  [[v(0.1, 0.39), v(0.185, 0.495), M.camisola2], [v(-0.05, 0.4), v(-0.085, 0.53), M.carbono]].forEach(([a, b, m], i) => {
    tubo(bici, a, b, 0.034, i ? M.garrafa : m);
    const d = new THREE.Vector3().subVectors(b, a).normalize();
    tubo(bici, b, b.clone().addScaledVector(d, 0.03), 0.024, i ? M.garrafa : m); tubo(bici, b.clone().addScaledVector(d, 0.03), b.clone().addScaledVector(d, 0.05), 0.012, M.preto);
    tubo(bici, a.clone().addScaledVector(d, -0.012), a.clone().addScaledVector(d, 0.06), 0.037, M.carbono).scale.z *= 0.45;
  });
  // pedaleira (roda com o pedalar): prato, braços e pedais
  const pedaleira = new THREE.Group();
  pedaleira.position.copy(pedaleiro);
  bici.add(pedaleira);
  const prato = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.105, 28), M.disco);
  prato.position.z = 0.046;
  pedaleira.add(prato);
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; tubo(pedaleira, v(0, 0, 0.046), v(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.046), 0.008, M.carbono); }
  const braco = 0.17;
  [0.066, -0.066].forEach((z, i) => {
    const ang = i * Math.PI, px = Math.cos(ang) * braco, py = Math.sin(ang) * braco, k = Math.sign(z);
    const m = tubo(pedaleira, v(0, 0, z), v(px, py, z), 0.011, M.carbono); m.scale.z *= 0.6;
    bola(pedaleira, v(0, 0, z), 0.017, M.carbono); bola(pedaleira, v(px, py, z), 0.013, M.carbono);
    tubo(pedaleira, v(px, py, z), v(px, py, z + k * 0.07), 0.006, M.metal);
    bola(pedaleira, v(px, py, z + k * 0.045), 0.03, M.preto, 1.25, 0.3, 1.0);
  });
  // corrente, desviador de trás e de frente
  tubo(bici, v(0, 0.375, 0.046), v(-0.5, R + 0.045, 0.046), 0.0035, M.metal);
  tubo(bici, v(0, 0.165, 0.046), v(-0.47, 0.2, 0.046), 0.0035, M.metal);
  tubo(bici, v(-0.5, R, 0.06), v(-0.485, 0.25, 0.058), 0.007, M.preto); tubo(bici, v(-0.485, 0.25, 0.058), v(-0.465, 0.2, 0.05), 0.006, M.preto);
  [v(-0.488, 0.262, 0.046), v(-0.468, 0.2, 0.046)].forEach((p) => { const r = new THREE.Mesh(cil, M.metal); r.scale.set(0.02, 0.006, 0.02); r.rotation.x = Math.PI / 2; r.position.copy(p); bici.add(r); });
  bola(bici, v(-0.012, 0.4, 0.04), 0.018, M.preto, 1.5, 0.9, 0.5);

  // corpo: uma pele contínua com esqueleto; os ossos são reposicionados a cada imagem
  const corpo = new THREE.Group();
  grupo.add(corpo);
  const corCam = cores.camisola || 0xe63946, corCam2 = cores.camisola2 || 0xfafafa, corAc = cores.acento || 0xffb347;
  // aberturas do capacete: no capacete preto de origem levam a cor da camisola, para se ler a forma
  const corVento = new THREE.Color(corCam).multiplyScalar(0.8).getHex();
  M.manga = mat(corCam, { roughness: 0.78 });
  // corpo realista (malha do MakeHuman com equipamento pintado); sem os dados carregados fica o corpo antigo
  const real = opc.corpoReal !== false && corposProntos();
  const fig = real ? criarCorpoReal({
    tipo: mulher ? 'mulher' : menina ? 'menina' : crianca ? 'crianca' : 'homem', simples: !!opc.simples, rico, sombras, numero: opc.numero || 8, rabo: mulher || menina,
    cores: { pele: cores.pele || 0xe0ac8a, cabelo: corCabelo, camisola: corCam, camisola2: corCam2, acento: corAc, capacete: cores.capacete || 0x1c1e23, sapato: cores.sapato, meia: cores.meia },
  }) : criarCorpo({
    seg: rico ? 18 : opc.simples ? 8 : 12, simples: !!opc.simples, sombras, mulher: mulher || menina, traje: 'ciclista',
    K: { omb: K.omb, anca: K.anca, membro: K.membro, cab: K.cab },
    cores: { pele: cores.pele || 0xe8b896, cabelo: corCabelo, camisola: corCam, acento: corAc, calcas: 0x111318, sapato: cores.sapato || 0xf2f2f2, meia: cores.meia || 0x17191d, capacete: cores.capacete || 0x1c1e23 },
    mapaCamisola: texturaCamisola(corCam, corCam2, corAc, opc.numero || 8),
    capacete: true, crianca, corAberturas: cores.capacete ? 0x08090b : corVento, oculos: !crianca, rabo: mulher || menina || !!cores.rabo,
  });
  corpo.add(fig.malha);
  const pose = fig.pose;

  function ik(a, alvo, l1, l2, frente) {
    const d = new THREE.Vector3().subVectors(alvo, a);
    const dist = Math.min(l1 + l2 - 0.001, Math.max(0.05, d.length()));
    const base = Math.atan2(d.y, d.x);
    const cos = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
    const s = frente ? 1 : -1;
    return new THREE.Vector3(a.x + Math.cos(base + s * ang) * l1, a.y + Math.sin(base + s * ang) * l1, a.z + (alvo.z - a.z) * (l1 / (l1 + l2)));
  }

  // ---------- animação do corpo realista ----------
  // Trabalha em metros reais do corpo (a malha leva escala 1/kb e o grupo kb, por isso a bicicleta fica à medida
  // de quem a monta). As medidas saem dos ossos do próprio corpo: comprimento da coxa, da perna, do braço,
  // largura dos ombros e das ancas. Pés no pedal pela parte da frente do pé, joelhos e cotovelos por IK de dois
  // ossos com direção preferida, bacia que roda para a frente e tronco cujo ângulo se calcula para os braços
  // chegarem às manetes com os cotovelos um pouco dobrados.
  let kb = 1, animarReal = null;
  if (real) {
    const O = fig.P, V3 = (a) => new THREE.Vector3().fromArray(a);
    const len = (n) => fig.compr[n];
    const Lf = len('coxaE'), Lt = len('pernaE'), Lu = len('bracoE'), Lfo = len('anteE'), Lmao = len('maoE');
    const hipE = V3(O.coxaE[0]), hipD = V3(O.coxaD[0]), hipC = hipE.clone().add(hipD).multiplyScalar(0.5);
    const raiz0 = V3(O.bacia[0]), sp4 = V3(O.bacia[1]), sp2 = V3(O.lombar[1]), n1 = V3(O.peito[1]), hb0 = V3(O.cabeca[0]);
    const Llomb = len('lombar'), Lpeito = len('peito'), Lpesc = len('pescoco');
    const shE = V3(O.bracoE[0]), shD = V3(O.bracoD[0]);
    const torn0 = V3(O.peE[0]), ponta0 = V3(O.peE[1]);
    const peVec = ponta0.clone().sub(torn0); peVec.z = 0; // do tornozelo à ponta do pé, em descanso
    const alturaTorn = torn0.y, bolaPe = (ponta0.x - torn0.x) * 0.66 + 0.012; // a parte da frente do pé assenta no eixo do pedal
    const solaPedal = 0.024; // meia espessura do pedal + sola do sapato
    const escalaCorpo = fig.meta.altura / 1.75;
    const sobeAnca = 0.088 * escalaCorpo; // articulação da anca acima do selim
    const zPedal = 0.111;
    const qAux = new THREE.Quaternion(), eZ = new THREE.Vector3(0, 0, 1);
    const rodarZ = (vec, ang) => vec.applyAxisAngle(eZ, ang);
    // IK de dois ossos em 3D: devolve a articulação do meio, dobrada para o lado de «polo»
    const _n = new THREE.Vector3(), _p = new THREE.Vector3();
    function ik3(a, c, l1, l2, polo) {
      _n.subVectors(c, a);
      const d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-3, _n.length()));
      _n.normalize();
      const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      _p.copy(polo).addScaledVector(_n, -polo.dot(_n)).normalize();
      return a.clone().addScaledVector(_n, x).addScaledVector(_p, h);
    }
    // tornozelo a partir do eixo do pedal e da inclinação do pé (positivo = biqueira para baixo)
    function tornozelo(pedal, th) {
      const c = Math.cos(-th), s = Math.sin(-th), x = -bolaPe, y = alturaTorn;
      return new THREE.Vector3(pedal.x + x * c - y * s, pedal.y + solaPedal + x * s + y * c, pedal.z);
    }
    const inclinacaoPe = (a) => 0.22 + Math.sin(a + 0.6) * 0.2;
    // tamanho da bicicleta: a perna fica com o joelho a ~28° no ponto mais baixo da pedalada
    const ancaSentado = (k) => new THREE.Vector3(-0.205 * k, 0.925 * k + sobeAnca, 0);
    function extensao(k) {
      const H = ancaSentado(k); let m = 0;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, P = new THREE.Vector3((pedaleiro.x + Math.cos(-a) * braco) * k, (pedaleiro.y + Math.sin(-a) * braco) * k, 0);
        m = Math.max(m, tornozelo(P, inclinacaoPe(a)).distanceTo(H));
      }
      return m;
    }
    { let lo = 0.5, hi = 1.4; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (extensao(mid) < 0.955 * (Lf + Lt)) lo = mid; else hi = mid; } kb = (lo + hi) / 2; }
    grupo.scale.setScalar(kb);
    fig.malha.scale.setScalar(1 / kb);
    const B = (x, y, z) => new THREE.Vector3(x * kb, y * kb, (z || 0) * kb);

    // pontos do tronco para um ângulo «a» da coluna (radianos acima da horizontal) e uma bacia rodada «fi»
    function tronco(H, fi, a, curva) {
      const raiz = H.clone().sub(rodarZ(hipC.clone().sub(raiz0), -fi));
      const s4 = raiz.clone().add(rodarZ(sp4.clone().sub(raiz0), -fi));
      const aL = a + 0.1 + curva * 0.5, aP = a - 0.06 - curva * 0.5;
      const s2 = s4.clone().add(new THREE.Vector3(Math.cos(aL) * Llomb, Math.sin(aL) * Llomb, 0));
      const nn = s2.clone().add(new THREE.Vector3(Math.cos(aP) * Lpeito, Math.sin(aP) * Lpeito, 0));
      const rotP = aP - Math.PI / 2; // rotação do peito em relação à pose de pé
      const ombro = (sh) => s2.clone().add(rodarZ(sh.clone().sub(sp2), rotP)).add(new THREE.Vector3(0.018, -0.012, 0)); // ombros um pouco à frente e em baixo
      return { raiz, s4, s2, nn, aP, rotP, oE: ombro(shE), oD: ombro(shD) };
    }

    let balR = 0, encR = 0, apR = 0, aeR = 0;
    const olhoRel = V3([fig.meta.olhos.centro[0], fig.meta.olhos.centro[1], 0]).sub(hb0);
    animarReal = function (e, dt) {
      const pedal = e.angPedal || 0;
      pedaleira.rotation.z = -pedal;
      rodas.forEach((r) => { r.rotation.z = -(e.angRoda || 0); });
      balR += ((e.dePe ? 1 : 0) - balR) * Math.min(1, dt * 3);
      encR += ((e.encolhido ? 1 : 0) - encR) * Math.min(1, dt * 3);
      aeR += ((BT ? 0 : Math.max(0, Math.min(1, e.aero || 0))) - aeR) * Math.min(1, dt * 2);
      apR += ((e.parado ? 1 : 0) - apR) * Math.min(1, dt * 4);
      const b = balR, en = Math.max(encR, aeR) * (1 - b), ap = apR * apR * (3 - 2 * apR);
      const baixo = BT ? 0 : Math.max(0, Math.min(1, (en - 0.45) / 0.4));
      bici.rotation.x = Math.sin(pedal) * 0.11 * b + 0.085 * ap;
      if (fp) fp.rotation.x = bici.rotation.x * 0.6;
      const cb = Math.cos(bici.rotation.x), sb = Math.sin(bici.rotation.x);
      const comBici = (q) => { const y = q.y * cb - q.z * sb; q.z = q.y * sb + q.z * cb; q.y = y; return q; };
      zInc.set(0, -sb, cb);
      // anca: sentado no selim; de pé sobe e avança para cima do pedaleiro e balança com a bicicleta
      const H = ancaSentado(kb).lerp(B(-0.06, 0.925).add(new THREE.Vector3(0, sobeAnca + 0.15 * escalaCorpo, 0)), b);
      H.x -= 0.012 * en; H.z = Math.sin(pedal) * 0.04 * b + 0.07 * ap;
      comBici(H);
      const fi = (BT ? 0.28 : 0.42) + 0.3 * en - 0.18 * b; // a bacia roda para a frente quanto mais deitado
      // mãos: nas manetes, em baixo nas curvas quando deitado; no BTT nos punhos do guiador direito
      const maos = [1, -1].map((k) => comBici(BT ? B(0.47, 0.9, k * 0.31) : B(0.6 - 0.04 * baixo, 0.884 - 0.148 * baixo, k * 0.2)));
      const dm = (BT ? new THREE.Vector3(0.55, -0.35, 0) : new THREE.Vector3(0.8 - 0.4 * baixo, -0.55 - 0.25 * baixo, 0)).normalize();
      const pulsos = maos.map((m) => m.clone().addScaledVector(dm, -Lmao * 0.42));
      // ângulo do tronco: o que deixa os braços a ~90% do comprimento (mais dobrados quando deitado)
      const alvo = (0.905 - 0.1 * en - 0.03 * b) * (Lu + Lfo), curva = 0.05 + 0.06 * en;
      let lo = 0.12, hi = 1.45, T = null;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2; T = tronco(H, fi, mid, curva);
        const d = T.oE.distanceTo(new THREE.Vector3(pulsos[0].x, pulsos[0].y, T.oE.z));
        if (d > alvo) hi = mid; else lo = mid; // mais direito = ombros mais atrás = mais longe das mãos
      }
      T.oE.y += Math.sin(pedal * 2) * 0.004; T.oD.y += Math.sin(pedal * 2 + Math.PI) * 0.004;
      pose('bacia', T.raiz, T.s4); pose('lombar', T.s4, T.s2); pose('peito', T.s2, T.nn);
      // pescoço para a frente e cabeça levantada a olhar a estrada
      const aN = T.aP + (Math.PI / 2 - T.aP) * 0.45;
      const hb = T.nn.clone().add(new THREE.Vector3(Math.cos(aN) * Lpesc, Math.sin(aN) * Lpesc, 0));
      const aC = Math.PI / 2 - 0.16 + 0.1 * en - 0.06 * b;
      pose('pescoco', T.nn, hb);
      pose('cabeca', hb, hb.clone().add(new THREE.Vector3(Math.cos(aC), Math.sin(aC), 0).multiplyScalar(0.15)), null, true);
      olhos.copy(hb).add(rodarZ(olhoRel.clone(), aC - Math.PI / 2)).multiplyScalar(1 / kb);
      // pernas
      [['E', 1, 0, hipE], ['D', -1, Math.PI, hipD]].forEach(([lado, k, fase, hip0]) => {
        const a = pedal + fase;
        const P = comBici(new THREE.Vector3((pedaleiro.x + Math.cos(-a) * braco) * kb, (pedaleiro.y + Math.sin(-a) * braco) * kb, k * zPedal * kb));
        let th = inclinacaoPe(a);
        const noChao = lado === 'E' ? ap : 0;
        let torn = tornozelo(P, th);
        if (noChao) { torn.lerp(new THREE.Vector3(pedaleiro.x * kb - 0.03, alturaTorn + 0.012, 0.3 * kb), noChao); th *= 1 - noChao; }
        const quadril = H.clone().add(rodarZ(hip0.clone().sub(hipC), -fi)); quadril.z = H.z + hip0.z;
        const joelho = ik3(quadril, torn, Lf, Lt, new THREE.Vector3(1, 0.1, k * (0.06 + 0.1 * noChao)));
        pose('coxa' + lado, quadril, joelho);
        pose('perna' + lado, joelho, torn);
        const dirPe = rodarZ(peVec.clone(), -th + Math.atan2(-peVec.y, peVec.x) * 0); // o pé roda com a pedalada
        pose('pe' + lado, torn, torn.clone().add(dirPe), noChao > 0.5 ? null : zInc, true);
      });
      // braços: cotovelos para fora e para baixo
      [['E', 1, T.oE, pulsos[0]], ['D', -1, T.oD, pulsos[1]]].forEach(([lado, k, sh, pulso]) => {
        const cot = ik3(sh, pulso, Lu, Lfo, new THREE.Vector3(-0.15, -1, k * (0.75 + 0.3 * en)));
        const zMao = BT ? new THREE.Vector3(0, -k, 0.25 * k).normalize() : null;
        pose('braco' + lado, sh, cot);
        pose('ante' + lado, cot, pulso, BT ? new THREE.Vector3(0, -0.5 * k, 1).normalize() : null);
        pose('mao' + lado, pulso, pulso.clone().addScaledVector(dm, Lmao), zMao, true);
      });
    };
  }
  let balanco = 0, encolha = 0, apoio = 0, aero = 0; // apoio: 0 a pedalar, 1 parado com o pé esquerdo no chão; aero: 0 direito, 1 deitado sobre o guiador
  const olhos = new THREE.Vector3(), zInc = new THREE.Vector3();
  let fp = null, rodaFp = null; // guiador da vista na primeira pessoa (criado só quando é preciso)
  function animarAntigo(e, dt) {
    const pedal = e.angPedal || 0;
    pedaleira.rotation.z = -pedal;
    rodas.forEach((r) => { r.rotation.z = -(e.angRoda || 0); });
    balanco += ((e.dePe ? 1 : 0) - balanco) * Math.min(1, dt * 3);
    encolha += ((e.encolhido ? 1 : 0) - encolha) * Math.min(1, dt * 3);
    aero += ((BT ? 0 : Math.max(0, Math.min(1, e.aero || 0))) - aero) * Math.min(1, dt * 2);
    apoio += ((e.parado ? 1 : 0) - apoio) * Math.min(1, dt * 4);
    // quanto mais depressa, mais baixo vai o tronco; a descer sem pedalar fica deitado, com as mãos em baixo no guiador
    const b = balanco, en = Math.max(encolha, aero) * (1 - balanco), ap = apoio * apoio * (3 - 2 * apoio);
    const baixo = BT ? 0 : Math.max(0, Math.min(1, (en - 0.45) / 0.4)); // mãos nas curvas de baixo
    // parado, a bicicleta inclina-se um pouco para o lado do pé que vai ao chão
    bici.rotation.x = Math.sin(pedal) * 0.11 * b + 0.085 * ap;
    if (fp) fp.rotation.x = bici.rotation.x * 0.6;
    // de pé a bicicleta balança de um lado para o outro: as mãos e os pés acompanham o guiador e os pedais
    const cb = Math.cos(bici.rotation.x), sb = Math.sin(bici.rotation.x);
    const comBici = (q) => { const y = q.y * cb - q.z * sb; q.z = q.y * sb + q.z * cb; q.y = y; return q; };
    zInc.set(0, -sb, cb);
    const anca = v(-0.2 + 0.24 * b - 0.025 * en + 0.05 * ap, 0.945 + 0.17 * b - 0.012 * en - 0.015 * ap, Math.sin(pedal) * 0.05 * b + 0.085 * ap);
    const ombro = v(0.235 + 0.17 * b + 0.115 * en - 0.03 * ap, 1.33 + 0.07 * b - 0.225 * en + 0.035 * ap, Math.sin(pedal) * 0.03 * b + 0.11 * ap);
    ombro.y += Math.sin(pedal * 2) * 0.005;
    if (BT) { ombro.x -= 0.04; ombro.y += 0.05; } // no BTT vai-se mais direito
    // coluna: bacia, lombar e peito ao longo de umas costas arqueadas
    const dir = new THREE.Vector3().subVectors(ombro, anca).normalize(), perp = v(-dir.y, dir.x, 0);
    const base = anca.clone().addScaledVector(dir, -0.07), nuca = ombro.clone().addScaledVector(dir, 0.06);
    const arco = 0.03 + 0.03 * en - 0.02 * b;
    const l1 = base.clone().lerp(nuca, 0.3).addScaledVector(perp, arco * 0.8), l2 = base.clone().lerp(nuca, 0.67).addScaledVector(perp, arco);
    pose('bacia', base, l1); pose('lombar', l1, l2); pose('peito', l2, nuca);
    // pescoço e cabeça: a cabeça levanta-se para olhar em frente quando o tronco desce
    const fi = 0.2 - 0.06 * en - 0.08 * b;
    const cima = v(Math.sin(fi), Math.cos(fi), 0);
    const pesc = dir.clone().multiplyScalar(0.45).addScaledVector(cima, 0.55).normalize();
    const hb = nuca.clone().addScaledVector(pesc, 0.1);
    pose('pescoco', nuca, hb);
    pose('cabeca', hb, hb.clone().addScaledVector(cima, 0.2), null, true);
    olhos.copy(hb).addScaledVector(cima, 0.1);
    [['E', 0.09, 0], ['D', -0.09, Math.PI]].forEach(([lado, z, fase]) => {
      const a = pedal + fase;
      // o tornozelo fica acima do pedal e o pé inclina-se ao longo da pedalada
      const pedalP = v(pedaleiro.x + Math.cos(-a) * braco, pedaleiro.y + Math.sin(-a) * braco, z * 1.18);
      const inclPe = -0.28 - Math.sin(a + 0.6) * 0.22;
      const torn = v(pedalP.x - 0.075 * Math.cos(inclPe) - 0.06 * Math.sin(-inclPe), pedalP.y + 0.085 + 0.0375 * Math.sin(inclPe), pedalP.z);
      comBici(torn);
      // parado: o pé esquerdo sai do pedal e assenta no chão, ao lado da bicicleta
      const noChao = lado === 'E' ? ap : 0;
      if (noChao) torn.lerp(v(pedaleiro.x - 0.02, 0.072, 0.3), noChao);
      const quadril = v(anca.x, anca.y - 0.02, anca.z + z * K.anca);
      const joelho = ik(quadril, torn, 0.45, 0.45, true);
      joelho.z = z * (1.0 + 0.2 * Math.max(0, Math.sin(-a))) + (torn.z - pedalP.z) * (0.5 + 0.2 * noChao);
      pose('coxa' + lado, quadril, joelho);
      pose('perna' + lado, joelho, torn);
      const ip = inclPe * (1 - noChao);
      pose('pe' + lado, torn, v(torn.x + Math.cos(ip) * 0.2, torn.y + Math.sin(ip) * 0.2, torn.z), noChao > 0.5 ? null : zInc, true);
    });
    [['E', 1], ['D', -1]].forEach(([lado, k]) => {
      const z = k * (BT ? 0.31 : 0.2);
      // mãos nas manetes; em posição baixa descem para as curvas do guiador (no BTT, nos punhos do guiador direito)
      const mao = comBici(BT ? v(0.48, 0.92, z) : v(0.578 - 0.03 * baixo, 0.9 - 0.135 * baixo, z));
      const dm = v(0.72 - 0.35 * baixo, -0.69 - 0.2 * baixo, 0).normalize();
      const pulso = mao.clone().addScaledVector(dm, -0.045);
      const sh = l2.clone().lerp(nuca, 0.7).addScaledVector(perp, -0.012); sh.z += k * 0.168 * K.omb;
      const cot = ik(sh, pulso, 0.3, 0.29, false);
      cot.z = k * ((BT ? 0.32 : 0.2) + 0.035 - 0.05 * en) + (mao.z - z) * 0.5;
      pose('braco' + lado, sh, cot);
      pose('ante' + lado, cot, pulso);
      pose('mao' + lado, pulso, pulso.clone().addScaledVector(dm, 0.1), null, true);
    });
  }
  const animar = real ? animarReal : animarAntigo;
  animar({ angPedal: 0 }, 1);
  // na vista do guiador esconde-se a cabeça e o tronco para não taparem a câmara
  // vista do guiador: esconde o corpo e mostra um guiador de estrada visto de cima, com manetes,
  // fita, ciclocomputador e as mãos nas manetes (fica um pouco à frente e acima do guiador real, para caber na imagem)
  function criarGuiador() {
    fp = new THREE.Group();
    fp.scale.setScalar(1 / K.esc);
    const X = 0.72, H = 1.13, L = 0.2;
    const fita = mat(0x1b1c20, { roughness: 0.95 }), borracha = mat(0x0c0c0e, { roughness: 0.7 });
    const luva = mat(0x15161a, { roughness: 0.85 }), ecra = new THREE.MeshBasicMaterial({ color: 0x9fe8c8 });
    const arc = (pontos, r, m) => { for (let i = 0; i < pontos.length - 1; i++) { tubo(fp, pontos[i], pontos[i + 1], r, m); bola(fp, pontos[i + 1], r, m); } };
    // avanço, tampa da direção e aperto do guiador
    tubo(fp, v(X - 0.13, H - 0.012), v(X, H), 0.017, M.carbono);
    bola(fp, v(X - 0.13, H - 0.006), 0.021, M.carbono, 1, 0.55, 1);
    bola(fp, v(X - 0.13, H + 0.006), 0.009, M.metal, 1, 0.5, 1);
    bola(fp, v(X + 0.004, H), 0.024, M.carbono, 0.8, 1, 1.5);
    // barra: carbono ao centro, fita dos lados (estrada) ou guiador direito e largo com punhos (BTT)
    if (BT) tubo(fp, v(X, H + 0.012, -0.27), v(X, H + 0.012, 0.27), 0.0115, M.carbono);
    else tubo(fp, v(X, H, -0.07), v(X, H, 0.07), 0.0135, M.carbono);
    const punho = mat(0x2a2b30, { roughness: 0.95 }), dourado = mat(0xd9a640, { roughness: 0.35, metalness: 0.6 });
    [-1, 1].forEach((k) => {
      let z, mao;
      if (BT) {
        // guiador de BTT: barra direita com ligeiro recuo, punhos de borracha com anéis de aperto, manete de travão de um dedo
        z = k * 0.3;
        tubo(fp, v(X, H + 0.012, k * 0.26), v(X - 0.012, H + 0.016, k * 0.345), 0.0115, M.carbono);
        tubo(fp, v(X - 0.004, H + 0.013, k * 0.245), v(X - 0.013, H + 0.016, k * 0.35), 0.0175, punho);
        bola(fp, v(X - 0.003, H + 0.013, k * 0.242), 0.019, M.metal, 1, 1, 0.45); bola(fp, v(X - 0.013, H + 0.016, k * 0.353), 0.018, M.metal, 1, 1, 0.45);
        // corpo do travão hidráulico com depósito, e a alavanca a sair para fora, por cima dos dedos
        bola(fp, v(X + 0.01, H + 0.03, k * 0.215), 0.02, borracha, 1.2, 0.9, 1.3);
        arc([v(X + 0.02, H + 0.028, k * 0.22), v(X + 0.075, H + 0.024, k * 0.255), v(X + 0.085, H + 0.018, k * 0.30)], 0.0065, M.metal);
        arc([v(X + 0.005, H + 0.02, k * 0.215), v(X - 0.01, H + 0.022, k * 0.14), v(X - 0.025, H + 0.004, k * 0.06), v(X - 0.04, H - 0.05, k * 0.03)], 0.0035, borracha); // tubo do travão: corre junto à barra até ao avanço e desce por trás dele
        if (k > 0) { bola(fp, v(X - 0.02, H - 0.012, 0.195), 0.02, borracha, 1.3, 0.9, 1.2); tubo(fp, v(X - 0.02, H - 0.02, 0.21), v(X - 0.05, H - 0.04, 0.23), 0.007, M.metal); } // mudanças
        else { bola(fp, v(X - 0.018, H - 0.006, -0.19), 0.012, borracha, 1.4, 0.8, 1); } // comando do espigão telescópico
        // mão a agarrar o punho: o indicador fica pousado na manete
        mao = v(X - 0.008, H + 0.04, z);
        bola(fp, mao, 0.042, luva, 1.15, 0.65, 1.1);
        bola(fp, v(mao.x - 0.012, mao.y + 0.013, mao.z), 0.02, M.acento, 1.1, 0.35, 1.3);
        for (let d = 0; d < 4; d++) {
          const dz = z + k * (-0.018 + d * 0.019);
          if (d === 0) { tubo(fp, v(mao.x + 0.03, mao.y + 0.002, dz), v(mao.x + 0.085, mao.y - 0.012, dz + k * 0.004), 0.0092, luva); bola(fp, v(mao.x + 0.085, mao.y - 0.012, dz + k * 0.004), 0.0095, M.pele); continue; }
          tubo(fp, v(mao.x + 0.03, mao.y - 0.004, dz), v(mao.x + 0.04, mao.y - 0.045, dz), 0.0095, luva);
          tubo(fp, v(mao.x + 0.04, mao.y - 0.045, dz), v(mao.x + 0.005, mao.y - 0.062, dz), 0.0088, M.pele);
          bola(fp, v(mao.x + 0.04, mao.y - 0.045, dz), 0.0098, M.pele);
        }
        tubo(fp, v(mao.x + 0.005, mao.y - 0.012, z - k * 0.038), v(mao.x + 0.012, mao.y - 0.05, z - k * 0.03), 0.0115, M.pele); // polegar por baixo do punho
        bola(fp, v(mao.x + 0.012, mao.y - 0.05, z - k * 0.03), 0.0118, M.pele);
      } else {
        tubo(fp, v(X, H, k * 0.065), v(X, H, k * (L - 0.012)), 0.0165, fita);
        tubo(fp, v(X, H, k * 0.064), v(X, H, k * 0.07), 0.0175, M.acento); // remate da fita
        z = k * L;
        // curva para a frente até à manete e depois a descer (as «drops»)
        arc([v(X, H, k * (L - 0.012)), v(X + 0.035, H - 0.002, z), v(X + 0.08, H - 0.008, z), v(X + 0.108, H - 0.035, z), v(X + 0.112, H - 0.08, z), v(X + 0.09, H - 0.125, z), v(X + 0.04, H - 0.15, z), v(X - 0.02, H - 0.155, z)], 0.0165, fita);
        bola(fp, v(X - 0.024, H - 0.155, z), 0.0175, M.acento, 0.5, 1, 1);
        // manete: corpo de borracha, bico e alavanca do travão
        bola(fp, v(X + 0.092, H + 0.004, z), 0.026, borracha, 1.9, 1.05, 0.92);
        bola(fp, v(X + 0.135, H + 0.03, z), 0.021, borracha, 1, 1.45, 0.85);
        arc([v(X + 0.138, H + 0.005, z), v(X + 0.158, H - 0.05, z), v(X + 0.15, H - 0.12, z)], 0.0075, M.carbono);
        tubo(fp, v(X + 0.142, H - 0.01, z + k * 0.004), v(X + 0.15, H - 0.085, z + k * 0.004), 0.0045, M.metal);
        // mão com luva de dedos curtos pousada na manete
        mao = v(X + 0.07, H + 0.03, z + k * 0.004);
        bola(fp, mao, 0.041, luva, 1.25, 0.62, 1.02);
        bola(fp, v(mao.x - 0.012, mao.y + 0.012, mao.z), 0.02, M.acento, 1.1, 0.35, 1.3); // velcro da luva
        for (let d = 0; d < 4; d++) { // dedos à volta da manete
          const dz = z + k * (0.03 - d * 0.02);
          tubo(fp, v(mao.x + 0.035, mao.y - 0.002, dz), v(mao.x + 0.072, mao.y - 0.03, dz), 0.0095, luva);
          tubo(fp, v(mao.x + 0.072, mao.y - 0.03, dz), v(mao.x + 0.068, mao.y - 0.06, dz), 0.0088, M.pele);
          bola(fp, v(mao.x + 0.072, mao.y - 0.03, dz), 0.0098, M.pele);
        }
        tubo(fp, v(mao.x + 0.01, mao.y - 0.004, z - k * 0.036), v(mao.x + 0.06, mao.y - 0.012, z - k * 0.03), 0.0115, M.pele); // polegar
        bola(fp, v(mao.x + 0.06, mao.y - 0.012, z - k * 0.03), 0.0118, M.pele);
      }
      // braço com forma (pulso fino, músculo do antebraço, cotovelo, braço e manga com bainha);
      // sobe até ao ombro, que fica atrás dos olhos e por isso fora da imagem
      const pulso = v(mao.x - 0.05, mao.y + 0.012, z + k * 0.006);
      const cotovelo = v(X - 0.33, H + 0.03, z + k * (BT ? 0.0 : 0.075)), ombro = BT ? v(X - 0.9, H + 0.05, k * 0.23) : v(X - 0.9, H + 0.17, k * 0.2); // o ombro fica uns 20 cm abaixo dos olhos: os braços entram por baixo da imagem
      const km = K.membro;
      // perfil: pares [posição ao longo do membro 0..1, raio]
      const membro = (p0, p1, perfil, material, achatar) => {
        const g = new THREE.LatheGeometry(perfil.map((q) => new THREE.Vector2(q[1] * km, q[0] - 0.5)), 18);
        const malha = new THREE.Mesh(g, material);
        colocarTubo(malha, p0, p1, 1);
        if (achatar) malha.scale.x *= achatar; // o antebraço é mais largo do que alto
        fp.add(malha); return malha;
      };
      bola(fp, pulso, 0.026 * km, M.pele, 1.15, 0.8, 1.1);
      membro(pulso, cotovelo, [[0, 0.0235], [0.08, 0.0225], [0.22, 0.0255], [0.42, 0.0325], [0.62, 0.037], [0.8, 0.0365], [0.93, 0.033], [1, 0.031]], M.pele, 0.9);
      bola(fp, cotovelo, 0.033 * km, M.pele, 1, 0.95, 1);
      membro(cotovelo, ombro, [[0, 0.031], [0.1, 0.0335], [0.3, 0.038], [0.55, 0.042], [0.8, 0.044], [1, 0.046]], M.pele);
      // manga do equipamento: acaba numa bainha mais justa, com um friso da cor do acento
      membro(cotovelo.clone().lerp(ombro, 0.56), ombro, [[0, 0.0445], [0.03, 0.046], [0.3, 0.049], [1, 0.056]], M.manga);
      membro(cotovelo.clone().lerp(ombro, 0.545), cotovelo.clone().lerp(ombro, 0.575), [[0, 0.0455], [0.5, 0.0475], [1, 0.0468]], M.acento);
      if (k < 0) { // relógio no pulso esquerdo
        const rel = pulso.clone().lerp(cotovelo, 0.1);
        membro(pulso.clone().lerp(cotovelo, 0.07), pulso.clone().lerp(cotovelo, 0.13), [[0, 0.0262], [0.5, 0.0268], [1, 0.0262]], borracha, 0.9);
        const mostrador = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.008, 20), borracha); mostrador.position.set(rel.x, rel.y + 0.026, rel.z); fp.add(mostrador);
        const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.002, 20), ecra); visor.position.set(rel.x, rel.y + 0.0305, rel.z); fp.add(visor);
      }
    });
    // ciclocomputador no avanço
    const cc = new THREE.Group(); cc.position.set(X + 0.075, H + 0.022, 0); cc.rotation.z = 0.32;
    const caixa = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.014, 0.05), borracha); cc.add(caixa);
    const vidro = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.002, 0.04), ecra); vidro.position.y = 0.0078; cc.add(vidro);
    [[-0.016, 0.01], [0.004, 0.006], [0.02, 0.012]].forEach((b) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0025, 0.03), borracha); l.position.set(b[0], 0.0085, 0); l.scale.z = 0.4 + b[1] * 40; cc.add(l); });
    fp.add(cc);
    tubo(fp, v(X + 0.004, H + 0.004), v(X + 0.05, H + 0.012), 0.006, M.carbono); // suporte
    // o guiador não pode ficar suspenso: tubo da direção, quadro a vir até ao ciclista, forqueta e roda da frente
    const topoDir = v(X - 0.13, H - 0.02), fundoDir = v(X - 0.075, H - 0.31), eixo = v(X + 0.1, R);
    tubo(fp, v(X - 0.13, H + 0.004), topoDir, 0.019, M.carbono);
    bola(fp, topoDir, 0.024, M.metal, 1, 0.45, 1); // anilha da caixa de direção
    tubo(fp, topoDir, fundoDir, 0.027, M.quadro);
    bola(fp, fundoDir, 0.03, M.carbono, 1, 0.6, 1);
    tubo(fp, v(X - 0.118, H - 0.085), v(X - 0.8, H - 0.17), 0.021, M.quadro); // tubo de cima
    tubo(fp, v(X - 0.085, H - 0.27), v(X - 0.62, 0.3), 0.027, M.quadro); // tubo de baixo
    [-1, 1].forEach((k) => {
      if (BT) {
        // suspensão: coroa, bainhas douradas e botas pretas até ao eixo, a passar por fora do pneu largo
        tubo(fp, v(fundoDir.x, fundoDir.y, k * 0.02), v(fundoDir.x + 0.01, fundoDir.y - 0.03, k * 0.075), 0.02, borracha);
        tubo(fp, v(fundoDir.x + 0.01, fundoDir.y - 0.03, k * 0.075), v(fundoDir.x + 0.05, fundoDir.y - 0.2, k * 0.075), 0.017, dourado);
        tubo(fp, v(fundoDir.x + 0.045, fundoDir.y - 0.18, k * 0.075), v(eixo.x, eixo.y, k * 0.075), 0.022, borracha);
        if (k > 0) bola(fp, v(fundoDir.x - 0.005, fundoDir.y + 0.01, 0.075), 0.016, M.metal, 1, 1.4, 1); // regulação
        return;
      }
      tubo(fp, v(fundoDir.x, fundoDir.y, k * 0.02), v(fundoDir.x + 0.03, fundoDir.y - 0.07, k * 0.055), 0.014, M.carbono);
      tubo(fp, v(fundoDir.x + 0.03, fundoDir.y - 0.07, k * 0.055), v(eixo.x, eixo.y, k * 0.055), 0.012, M.carbono);
    });
    if (BT) bola(fp, v(fundoDir.x + 0.005, fundoDir.y - 0.02, 0), 0.03, borracha, 1.1, 0.7, 2.8); // coroa da suspensão
    const pneu = new THREE.Mesh(BT ? new THREE.TorusGeometry(R - 0.032, 0.032, 10, 48) : new THREE.TorusGeometry(R - 0.014, 0.0145, 10, 48), M.preto); pneu.position.copy(eixo); fp.add(pneu);
    if (BT) { const cardas = new THREE.Mesh(new THREE.TorusGeometry(R - 0.032, 0.035, 4, 40), M.preto); cardas.position.copy(eixo); fp.add(cardas); }
    const aro = new THREE.Mesh(new THREE.TorusGeometry(R - 0.04, 0.012, 8, 48), M.carbono); aro.position.copy(eixo); fp.add(aro);
    rodaFp = new THREE.Group(); rodaFp.position.copy(eixo); fp.add(rodaFp);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; tubo(rodaFp, v(0, 0), v(Math.cos(a) * (R - 0.045), Math.sin(a) * (R - 0.045)), 0.0018, M.metal); }
    tubo(fp, v(eixo.x, eixo.y, -0.055), v(eixo.x, eixo.y, 0.055), 0.016, M.metal);
    fp.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    grupo.add(fp);
  }
  function primeiraPessoa(sim) {
    corpo.visible = !sim;
    if (sim && !fp) criarGuiador();
    if (fp) fp.visible = sim;
    bici.visible = !sim; // a bicicleta verdadeira dá lugar à que se vê do selim
  }
  return { grupo, animar, primeiraPessoa, olhos, btt: BT, detalhe: fig.detalhe || null };
}

// ---------- peões (a caminhar ou a correr no passeio) ----------
// cores: { camisola, calcas, pele, cabelo, sapato?, correr?, variante? }
export function criarPeao(cores) {
  const correr = !!cores.correr, vr = cores.variante || 0;
  const menina = cores.tipo === 'menina', crianca = menina || cores.tipo === 'menino' || cores.tipo === 'crianca';
  const mulher = cores.tipo ? cores.tipo === 'mulher' : vr % 2 === 1, bone = !cores.tipo && vr % 5 === 2, mangaCurta = correr || vr % 3 !== 0, calcoes = correr || vr % 4 === 3;
  const esc = menina ? 0.73 : crianca ? 0.75 : mulher ? 0.94 : 1; // altura
  const K = menina ? { omb: 0.8, anca: 0.92, membro: 0.8, cab: 1.2 } : crianca ? { omb: 0.86, anca: 0.88, membro: 0.86, cab: 1.2 } : mulher ? { omb: 0.87, anca: 1.05, membro: 0.9, cab: 0.97 } : { omb: 1, anca: 1, membro: 1, cab: 1 };
  const g = new THREE.Group();
  const fig = criarCorpo({
    seg: cores.simples ? 8 : 12, simples: cores.simples !== false, sombras: !!cores.sombras, mulher: mulher || menina, crianca, traje: 'peao', K,
    cores: { pele: cores.pele, cabelo: cores.cabelo, camisola: cores.camisola, calcas: cores.calcas, sapato: cores.sapato || (correr ? 0xf0f0f0 : 0x2b2b2b), sola: correr ? 0xff7043 : 0x141414, meia: 0xf0f0f0 },
    bone, corBone: 0x2b3440, rabo: mulher || menina, mangaCurta, calcoes: calcoes ? (correr ? 0.8 : 0.66) : 0,
  });
  g.add(fig.malha);
  g.scale.setScalar(esc);
  const pose = fig.pose, V = (x, y, z) => new THREE.Vector3(x, y, z || 0);
  const zq = 0.09 * K.anca, zs = 0.168 * K.omb, zT = new THREE.Vector3();
  // os pés assentam no chão: a pose calcula-se uma vez sem desenhar, mede-se o ponto mais baixo dos pés
  // (calcanhar ou biqueira) e o corpo todo desce ou sobe para esse ponto ficar no chão
  // acerto fixo da altura, um por andamento: o ponto mais baixo dos pés ao longo da passada toca no chão.
  // (corrigir a cada imagem colava sempre um pé ao chão e tirava a fase no ar da corrida: o corpo dava solavancos)
  const acerto = {};
  function acertoDe(c) {
    const k = c ? 'c' : 'a';
    if (acerto[k] == null) { let m = Infinity; for (let i = 0; i < 32; i++) m = Math.min(m, posar((i / 32) * Math.PI * 2, c, 0, false)); acerto[k] = -m; }
    return acerto[k];
  }
  function animar(fase, aCorrer) {
    const c = aCorrer === undefined ? correr : aCorrer;
    posar(fase, c, acertoDe(c), true);
  }
  function posar(fase, c, sobe, aplicar) {
    const pose = aplicar ? fig.pose : () => {};
    let baixo = Infinity;
    const incl = c ? 0.2 : 0.04, tw = Math.sin(fase) * (c ? 0.2 : 0.1);
    const cima = V(Math.sin(incl), Math.cos(incl), 0);
    // bacia (roda ao contrário dos ombros) e coluna
    const b0 = V(-0.01, 0.9 + sobe, 0), b1 = b0.clone().addScaledVector(cima, 0.18), b2 = b1.clone().addScaledVector(cima, 0.22), b3 = b2.clone().addScaledVector(cima, 0.2);
    pose('bacia', b0, b1, zT.set(Math.sin(-tw * 0.7), 0, Math.cos(-tw * 0.7)));
    pose('lombar', b1, b2);
    zT.set(Math.sin(tw), 0, Math.cos(tw));
    pose('peito', b2, b3, zT);
    const ci = c ? 0.06 : 0.01, cab = V(Math.sin(ci), Math.cos(ci), 0);
    const hb = b3.clone().addScaledVector(cima, 0.05).addScaledVector(cab, 0.05);
    pose('pescoco', b3, hb);
    pose('cabeca', hb, hb.clone().addScaledVector(cab, 0.2), null, true);
    [['E', 1, 0], ['D', -1, Math.PI]].forEach(([l, k, df]) => {
      const f = fase + df, s = Math.sin(f), kk = Math.max(0, Math.cos(f + 0.45));
      const coxaA = c ? 0.22 + s * 0.72 : 0.06 + s * 0.4;
      // o joelho dobra quando a perna vem de trás para a frente
      const joelho = c ? 0.22 + kk * 1.75 : 0.06 + kk * 0.95;
      const anca = V(-Math.sin(-tw * 0.7) * k * zq * 0.5, 0.97 + sobe, k * zq);
      const jo = anca.clone().add(V(Math.sin(coxaA) * 0.45, -Math.cos(coxaA) * 0.45, 0));
      const a2 = coxaA - joelho, torn = jo.clone().add(V(Math.sin(a2) * 0.45, -Math.cos(a2) * 0.45, 0));
      // o pé pousa de calcanhar, fica plano e sai em bicos
      const pe = Math.max(-0.75, Math.min(0.45, (joelho - coxaA) * 0.55 - (s < 0 ? -s * (c ? 0.55 : 0.35) : 0))) + a2;
      pose('coxa' + l, anca, jo); pose('perna' + l, jo, torn);
      const bico = V(torn.x + Math.cos(pe) * 0.2, torn.y + Math.sin(pe) * 0.2, torn.z);
      // o tornozelo fica ~7 cm acima da sola; a biqueira ~2 cm
      baixo = Math.min(baixo, torn.y - 0.075, bico.y - 0.02);
      pose('pe' + l, torn, bico, null, true);
      // braços: balançam ao contrário das pernas; a correr vão dobrados
      const sb = -s, bA = sb * (c ? 0.85 : 0.42) - (c ? 0.1 : 0) - incl;
      const om = b2.clone().addScaledVector(cima, 0.14); om.x += Math.sin(tw) * k * zs; om.z += Math.cos(tw) * k * zs;
      const abre = k * (c ? 0.16 : 0.07);
      const cot = om.clone().add(V(Math.sin(bA) * 0.3, -Math.cos(bA) * 0.3 * Math.cos(abre), Math.sin(abre) * 0.3));
      const eA = bA + (c ? 1.45 + Math.max(0, -sb) * 0.35 : 0.22 + Math.max(0, -sb) * 0.3);
      const pu = cot.clone().add(V(Math.sin(eA) * 0.29, -Math.cos(eA) * 0.29, c ? -k * 0.05 : 0));
      const dm = pu.clone().sub(cot).normalize();
      pose('braco' + l, om, cot); pose('ante' + l, cot, pu); pose('mao' + l, pu, pu.clone().addScaledVector(dm, 0.1), null, true);
    });
    return baixo;
  }
  animar(0, correr);
  return { grupo: g, animar };
}
