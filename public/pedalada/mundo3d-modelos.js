// Modelos do mundo 3D da Pedalada: árvores, casas, monumentos, barcos, o ciclista e os peões.
// Cada modelo é uma só geometria com cores por vértice (para se desenharem centenas de uma vez).
import * as THREE from 'three';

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
  // Palácio da Pena (Sintra): torres amarelas e vermelhas com cúpulas
  palacio(c) {
    c.caixa(0, 0, 0, 22, 9, 12, 0xe8b830, 0, 0xffd95a);
    c.caixa(-13, 0, 1, 9, 12, 9, 0xc0392b, 0, 0xe4572e);
    c.cilindro(-13, 12, 1, 3.2, 9, 0xc0392b, 0xe4572e, 3.0);
    c.forma('esfera', -13, 21.5, 1, 3.4, 2.6, 3.4, 0xd9a520, 0xffe27a);
    c.cilindro(9, 9, -2, 2.6, 7, 0xe8b830, 0xffd95a, 2.4);
    c.forma('esfera', 9, 16.4, -2, 2.8, 2.2, 2.8, 0xf2ead8, 0xffffff);
    c.cilindro(2, 9, 3, 1.6, 11, 0xdcd3c0, 0xf5efe0, 1.4);
    c.cone(2, 20, 3, 2.0, 3.5, 0x7a4fa0, 0xa77bd0, 8);
    for (let i = -5; i <= 5; i++) c.caixa(i * 2, 9, 5.9, 1.0, 1.0, 0.5, 0xe8b830);
    for (let i = -2; i <= 2; i++) c.brilho('caixa', i * 3.6, 5, 6.05, 0.9, 1.6, 0.1, 0xffc86a, 1.5);
  },
  // Torre da Serra da Estrela: torre de pedra e as cúpulas do antigo radar
  torre(c) {
    c.cilindro(0, 0, 0, 2.6, 8.5, 0x8d8679, 0xb9b1a2, 2.3);
    c.cilindro(0, 8.5, 0, 2.7, 0.7, 0x6f695e, 0x6f695e, 2.7);
    c.caixa(-9, 0, 2, 7, 5, 7, 0xd6d0c4, 0, 0xeee9df);
    c.forma('esfera', -9, 8.3, 2, 3.8, 3.8, 3.8, 0xe9e6de, 0xffffff);
    c.caixa(9, 0, -3, 6, 4, 6, 0xd6d0c4, 0, 0xeee9df);
    c.forma('esfera', 9, 6.8, -3, 3.2, 3.2, 3.2, 0xe9e6de, 0xffffff);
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
  return texturaDe('cam|' + cor + '|' + cor2 + '|' + acento + '|' + numero, 512, 512, (g, W, H) => {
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
  });
}

// ---------- ciclista ----------
export function criarCiclista(opc) {
  opc = opc || {};
  const sombras = !!opc.sombras, cores = opc.cores || {}, rico = !!opc.rico;
  const tipo = opc.tipo || 'homem', mulher = tipo === 'mulher', menina = tipo === 'menina', crianca = menina || tipo === 'menino' || tipo === 'crianca';
  // proporções: largura dos ombros e das ancas, grossura dos membros, tamanho da cabeça e altura
  const K = mulher ? { omb: 0.87, anca: 1.06, membro: 0.9, cab: 0.97, esc: 0.95 } : menina ? { omb: 0.8, anca: 0.92, membro: 0.8, cab: 1.2, esc: 0.73 } : crianca ? { omb: 0.86, anca: 0.88, membro: 0.86, cab: 1.2, esc: 0.75 } : { omb: 1, anca: 1, membro: 1, cab: 1, esc: 1 };
  const corCabelo = cores.cabelo || 0x3a2a1c;
  const mat = (cor, extra) => (opc.simples ? new THREE.MeshLambertMaterial({ color: cor })
    : new THREE.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.6, metalness: 0.05 }, extra || {})));
  const M = {
    quadro: mat(cores.quadro || 0xff5a1f, { metalness: 0.85, roughness: 0.22 }),
    carbono: mat(0x101114, { roughness: 0.32, metalness: 0.55 }),
    preto: mat(0x151515, { roughness: 0.8 }),
    metal: mat(0xd5dade, { metalness: 1, roughness: 0.18 }),
    pneu: mat(0x17181a, { roughness: 0.92 }),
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
  // rodas de perfil alto, com aro de carbono e um filete de cor
  const rodas = [];
  [eixoTras, eixoFrente].forEach((e) => {
    const roda = new THREE.Group();
    roda.position.copy(e);
    const pneu = new THREE.Mesh(new THREE.TorusGeometry(R - 0.014, 0.017, 8, rico ? 48 : 24), M.pneu);
    pneu.castShadow = sombras;
    const aro = new THREE.Mesh(new THREE.RingGeometry(R - 0.085, R - 0.026, rico ? 48 : 24), M.carbono);
    const aro2 = aro.clone(); aro2.rotation.y = Math.PI; aro.position.z = 0.009; aro2.position.z = -0.009;
    const filete = new THREE.Mesh(new THREE.TorusGeometry(R - 0.088, 0.004, 4, rico ? 48 : 24), M.acento);
    // logótipo no aro: dois arcos claros que deixam ver a roda a girar
    for (let i = 0; i < 2; i++) {
      const arco = new THREE.Mesh(new THREE.RingGeometry(R - 0.07, R - 0.04, 12, 1, i * Math.PI, 0.7), M.acento);
      arco.position.z = 0.011; roda.add(arco);
      const arcoB = arco.clone(); arcoB.rotation.y = Math.PI; arcoB.position.z = -0.011; roda.add(arcoB);
    }
    roda.add(pneu, aro, aro2, filete);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      tubo(roda, v(Math.cos(a) * (R - 0.08), Math.sin(a) * (R - 0.08), 0.008), v(-Math.cos(a) * (R - 0.08), -Math.sin(a) * (R - 0.08), -0.008), 0.0022, M.metal);
    }
    bola(roda, v(0, 0, 0), 0.026, M.metal, 1, 1, 2);
    bici.add(roda);
    rodas.push(roda);
  });
  // quadro
  const rq = 0.021;
  tubo(bici, eixoTras, pedaleiro, rq * 0.75, M.quadro);
  tubo(bici, eixoTras, selimP, rq * 0.65, M.quadro);
  tubo(bici, pedaleiro, selimP, rq * 1.05, M.quadro);
  tubo(bici, pedaleiro, direcaoBaixo, rq * 1.45, M.quadro);
  tubo(bici, selimP, direcaoCima, rq * 1.0, M.quadro);
  tubo(bici, direcaoBaixo, direcaoCima, rq * 1.25, M.quadro);
  tubo(bici, direcaoBaixo, eixoFrente, rq * 0.85, M.carbono);
  const espigao = v(-0.2, 0.86);
  tubo(bici, selimP, espigao, 0.013, M.carbono);
  bola(bici, v(-0.21, 0.875), 0.06, M.preto, 2.2, 0.35, 0.9);
  bola(bici, v(-0.3, 0.8), 0.016, M.luzTras, 1, 1.4, 1.2); // luz traseira
  const avanco = v(0.50, 0.86);
  tubo(bici, direcaoCima, avanco, 0.014, M.carbono);
  tubo(bici, v(0.50, 0.86, -0.2), v(0.50, 0.86, 0.2), 0.012, M.carbono);
  [-0.2, 0.2].forEach((z) => {
    tubo(bici, v(0.50, 0.86, z), v(0.58, 0.80, z), 0.012, M.preto);
    tubo(bici, v(0.58, 0.80, z), v(0.53, 0.72, z), 0.012, M.preto);
  });
  tubo(bici, v(0.1, 0.42, 0.0), v(0.14, 0.6, 0.0), 0.034, M.camisola2); // bidão
  // pedaleira (roda com o pedalar)
  const pedaleira = new THREE.Group();
  pedaleira.position.copy(pedaleiro);
  bici.add(pedaleira);
  const prato = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.105, 24), M.metal);
  prato.position.z = 0.05; prato.material.side = THREE.DoubleSide;
  pedaleira.add(prato);
  const braco = 0.17;
  [0.08, -0.08].forEach((z, i) => {
    const ang = i * Math.PI;
    tubo(pedaleira, v(0, 0, z), v(Math.cos(ang) * braco, Math.sin(ang) * braco, z), 0.012, M.metal);
  });
  // corrente e carretos
  tubo(bici, v(0, 0.375, 0.05), v(-0.5, 0.385, 0.05), 0.004, M.metal);
  tubo(bici, v(0, 0.165, 0.05), v(-0.5, 0.295, 0.05), 0.004, M.metal);
  const carretos = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.03, 12), M.metal);
  carretos.rotation.x = Math.PI / 2; carretos.position.set(-0.5, R, 0.045); bici.add(carretos);

  // corpo: ossos que são reposicionados a cada imagem
  const corpo = new THREE.Group();
  grupo.add(corpo);
  const G = geosCorpo(rico ? 14 : 8);
  // aberturas do capacete: no capacete preto de origem levam a cor da camisola, para se ler a forma
  const corVento = new THREE.Color(cores.camisola || 0xe63946).multiplyScalar(0.8).getHex();
  M.meia = mat(0x17191d, { roughness: 0.8 });
  M.vento = mat(cores.capacete ? 0x14161a : corVento, { roughness: 0.5 });
  function osso(geo, m, sx, sz) { const o = new THREE.Mesh(geo, m); o.castShadow = sombras; corpo.add(o); return { malha: o, sx: sx || 1, sz: sz || sx || 1 }; }
  function junta(r, m) { const o = new THREE.Mesh(G.esfera, m); o.scale.setScalar(r); o.castShadow = sombras; corpo.add(o); return o; }
  const corCam = cores.camisola || 0xe63946, corCam2 = cores.camisola2 || 0xfafafa, corAc = cores.acento || 0xffb347;
  M.jersey = mat(0xffffff, { roughness: 0.78 }); M.jersey.map = texturaCamisola(corCam, corCam2, corAc, opc.numero || 8);
  M.manga = mat(corCam, { roughness: 0.78 });
  M.punho = mat(corAc, { roughness: 0.6 });
  M.cara = mat(0xffffff, { roughness: 0.62 }); M.cara.map = texturaCara(cores.pele || 0xe8b896, corCabelo, { mulher: mulher || menina, crianca, barba: !!cores.barba });
  M.cabelo = mat(corCabelo, { roughness: 0.85 });
  M.sola = mat(0x1a1b1e, { roughness: 0.7 });
  const mm = K.membro;
  const ossos = {
    tronco: osso(G.tronco, M.jersey, 0.108 * (mulher ? 0.94 : 1), 0.168 * K.omb), pescoco: osso(G.pescoco, M.pele, mm),
    // a coxa e a perna são mais fundas (frente-trás) do que largas, como num músculo a sério
    coxaE: osso(G.coxa, M.calcoes, 1.13 * mm, 0.96 * mm), coxaD: osso(G.coxa, M.calcoes, 1.13 * mm, 0.96 * mm),
    elasE: osso(cil, M.punho, 0.058 * mm, 0.05 * mm), elasD: osso(cil, M.punho, 0.058 * mm, 0.05 * mm),
    pernaE: osso(G.perna, M.pele, 1.12 * mm, 0.94 * mm), pernaD: osso(G.perna, M.pele, 1.12 * mm, 0.94 * mm),
    meiaE: osso(cil, M.meia, 0.037 * mm), meiaD: osso(cil, M.meia, 0.037 * mm),
    bracoE: osso(G.braco, M.pele, mm), bracoD: osso(G.braco, M.pele, mm),
    mangaE: osso(G.braco, M.manga, 1.16 * mm), mangaD: osso(G.braco, M.manga, 1.16 * mm),
    punhoE: osso(cil, M.punho, 0.052 * mm), punhoD: osso(cil, M.punho, 0.052 * mm),
    anteE: osso(G.ante, M.pele, mm), anteD: osso(G.ante, M.pele, mm),
  };
  const juntas = {
    anca: junta(0.13, M.calcoes), ombroE: junta(0.055 * mm, M.manga), ombroD: junta(0.055 * mm, M.manga),
    joelhoE: junta(0.046 * mm, M.pele), joelhoD: junta(0.046 * mm, M.pele),
    cotoveloE: junta(0.036 * mm, M.pele), cotoveloD: junta(0.036 * mm, M.pele),
    maoE: junta(0.04, M.preto), maoD: junta(0.04, M.preto),
    peE: new THREE.Group(), peD: new THREE.Group(),
  };
  [juntas.peE, juntas.peD].forEach((pe) => {
    const sap = new THREE.Mesh(G.sapato, M.sapato); sap.castShadow = sombras;
    const sola = new THREE.Mesh(G.sapato, M.sola); sola.scale.set(1.02, 0.3, 1.03); sola.position.y = -0.022;
    // três fitas de aperto por cima do pé
    [0.0, 0.05, 0.1].forEach((x, i) => { const f = new THREE.Mesh(cil, i === 2 ? M.punho : M.sola); f.scale.set(0.011, 0.085 - i * 0.012, 0.011); f.rotation.x = Math.PI / 2; f.position.set(x, 0.035 - i * 0.012, 0); sap.add(f); });
    pe.add(sap, sola);
    pe.scale.setScalar(crianca ? 0.9 : mulher ? 0.92 : 1);
  });
  corpo.add(juntas.peE, juntas.peD);
  // cabeça: cara desenhada, orelhas, nariz, capacete de estrada com aberturas e fitas
  const cabeca = new THREE.Group();
  cabeca.scale.setScalar(K.cab);
  const cranio = new THREE.Mesh(G.esfera, M.cara); cranio.scale.set(0.098, 0.118, 0.09); cranio.castShadow = sombras;
  const nariz = new THREE.Mesh(G.esfera, M.pele); nariz.scale.set(0.015, 0.021, 0.013); nariz.position.set(0.094, -0.04, 0);
  const queixo = new THREE.Mesh(G.esfera, M.pele); queixo.scale.set(0.045, 0.03, 0.048); queixo.position.set(0.028, -0.094, 0);
  const capacete = new THREE.Mesh(G.meia, M.capacete); capacete.scale.set(0.15, 0.115, 0.112); capacete.position.set(-0.02, 0.036, 0); capacete.rotation.z = 0.16; capacete.castShadow = sombras;
  cabeca.add(cranio, nariz, capacete);
  [-1, 1].forEach((k) => {
    const orelha = new THREE.Mesh(G.esfera, M.pele); orelha.scale.set(0.02, 0.03, 0.012); orelha.position.set(-0.005, -0.012, k * 0.09); cabeca.add(orelha);
  });
  if (opc.oculos) { const oculos = new THREE.Mesh(G.oculos, M.oculos); oculos.position.set(0.012, 0.012, 0); cabeca.add(oculos); }
  if (mulher || menina || cores.rabo) { // rabo de cavalo a sair por baixo do capacete
    const rabo = new THREE.Mesh(G.esfera, M.cabelo); rabo.scale.set(0.04, 0.13, 0.04); rabo.position.set(-0.12, -0.1, 0); rabo.rotation.z = -0.5; cabeca.add(rabo);
    cabeca.userData.rabo = rabo;
  }
  [-0.05, 0, 0.05].forEach((z) => {
    const ab = new THREE.Mesh(G.esfera, M.vento); ab.scale.set(0.085, 0.012, 0.014);
    ab.position.set(-0.012, 0.126 - Math.abs(z) * 0.4, z); ab.rotation.z = 0.12; cabeca.add(ab);
  });
  const fita = new THREE.Mesh(cil, M.vento); fita.scale.set(0.005, 0.12, 0.005); fita.position.set(0.012, -0.055, 0.09); fita.rotation.z = 0.3; cabeca.add(fita);
  const fita2 = fita.clone(); fita2.position.z = -0.09; cabeca.add(fita2);
  corpo.add(cabeca);
  const cabecaTudo = [cabeca, ossos.pescoco.malha, ossos.tronco.malha, juntas.ombroE, juntas.ombroD, juntas.anca];
  const _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
  // pedaço de um membro: entre a fração f0 e a fração f1 do caminho de a para b
  function posePedaco(o, a, b, f0, f1) { poseTubo(o, _pa.copy(a).lerp(b, f0), _pb.copy(a).lerp(b, f1)); }

  function ik(a, alvo, l1, l2, frente) {
    const d = new THREE.Vector3().subVectors(alvo, a);
    const dist = Math.min(l1 + l2 - 0.001, Math.max(0.05, d.length()));
    const base = Math.atan2(d.y, d.x);
    const cos = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
    const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
    const s = frente ? 1 : -1;
    return new THREE.Vector3(a.x + Math.cos(base + s * ang) * l1, a.y + Math.sin(base + s * ang) * l1, a.z + (alvo.z - a.z) * (l1 / (l1 + l2)));
  }
  function poseTubo(o, a, b) { colocarTubo(o.malha, a, b, 1); o.malha.scale.x = o.sx; o.malha.scale.z = o.sz; }

  let balanco = 0, encolha = 0, apoio = 0; // apoio: 0 a pedalar, 1 parado com o pé esquerdo no chão
  const olhos = new THREE.Vector3();
  let fp = null, rodaFp = null; // guiador da vista na primeira pessoa (criado só quando é preciso)
  function animar(e, dt) {
    const pedal = e.angPedal || 0;
    pedaleira.rotation.z = -pedal;
    rodas.forEach((r) => { r.rotation.z = -(e.angRoda || 0); });
    balanco += ((e.dePe ? 1 : 0) - balanco) * Math.min(1, dt * 3);
    encolha += ((e.encolhido ? 1 : 0) - encolha) * Math.min(1, dt * 3);
    apoio += ((e.parado ? 1 : 0) - apoio) * Math.min(1, dt * 4);
    const b = balanco, en = encolha, ap = apoio * apoio * (3 - 2 * apoio);
    // parado, a bicicleta inclina-se um pouco para o lado do pé que vai ao chão
    bici.rotation.x = Math.sin(pedal) * 0.11 * b + 0.085 * ap;
    if (fp) fp.rotation.x = bici.rotation.x * 0.6;
    // de pé a bicicleta balança de um lado para o outro: as mãos e os pés acompanham o guiador e os pedais
    const cb = Math.cos(bici.rotation.x), sb = Math.sin(bici.rotation.x);
    const comBici = (q) => { const y = q.y * cb - q.z * sb; q.z = q.y * sb + q.z * cb; q.y = y; return q; };
    const anca = v(-0.2 + 0.24 * b + 0.04 * en + 0.05 * ap, 0.93 + 0.17 * b - 0.02 * en - 0.015 * ap, Math.sin(pedal) * 0.05 * b + 0.085 * ap);
    const ombro = v(0.24 + 0.17 * b + 0.09 * en - 0.03 * ap, 1.36 + 0.06 * b - 0.16 * en + 0.02 * ap, Math.sin(pedal) * 0.03 * b + 0.11 * ap);
    ombro.y += Math.sin(pedal * 2) * 0.006;
    juntas.anca.position.set(anca.x - 0.01, anca.y - 0.01, anca.z); juntas.anca.scale.set(0.125, 0.105, 0.165 * K.anca);
    poseTubo(ossos.tronco, v(anca.x - 0.02, anca.y - 0.04, anca.z), v(ombro.x + 0.03, ombro.y + 0.02, ombro.z));
    const cab = v(ombro.x + 0.13, ombro.y + 0.13 - 0.03 * en, ombro.z);
    poseTubo(ossos.pescoco, v(ombro.x + 0.02, ombro.y + 0.01, ombro.z), cab);
    cabeca.position.set(cab.x + 0.02, cab.y + 0.045, cab.z);
    cabeca.rotation.z = -0.22 + 0.12 * en + 0.1 * b;
    if (cabeca.userData.rabo) cabeca.userData.rabo.rotation.z = -0.5 + Math.sin(pedal * 2) * 0.08;
    olhos.copy(cabeca.position);
    [['E', 0.09, 0], ['D', -0.09, Math.PI]].forEach(([lado, z, fase]) => {
      const a = pedal + fase;
      // o tornozelo fica acima do pedal e o pé inclina-se ao longo da pedalada
      const pedalP = v(pedaleiro.x + Math.cos(-a) * braco, pedaleiro.y + Math.sin(-a) * braco, z * 1.05);
      const inclPe = -0.28 - Math.sin(a + 0.6) * 0.22;
      const torn = v(pedalP.x - 0.075 * Math.cos(inclPe) - 0.06 * Math.sin(-inclPe), pedalP.y + 0.075 - 0.075 * Math.sin(inclPe) * -1 * 0.5, pedalP.z);
      comBici(torn);
      // parado: o pé esquerdo sai do pedal e assenta no chão, ao lado da bicicleta
      const noChao = lado === 'E' ? ap : 0;
      if (noChao) torn.lerp(v(pedaleiro.x - 0.02, 0.085, 0.3), noChao);
      const quadril = v(anca.x, anca.y - 0.02, z * K.anca);
      const joelho = ik(quadril, torn, 0.45, 0.45, true);
      joelho.z = z * (1.0 + 0.25 * Math.max(0, Math.sin(-a))) + (torn.z - pedalP.z) * (0.5 + 0.2 * noChao);
      poseTubo(ossos['coxa' + lado], quadril, joelho);
      poseTubo(ossos['perna' + lado], joelho, torn);
      posePedaco(ossos['meia' + lado], torn, joelho, 0, 0.22);
      posePedaco(ossos['elas' + lado], quadril, joelho, 0.8, 0.84);
      juntas['joelho' + lado].position.copy(joelho);
      const pe = juntas['pe' + lado];
      pe.position.set(torn.x + 0.01, torn.y - 0.045 * (noChao + (1 - noChao) * cb), torn.z - 0.045 * sb * (1 - noChao)); pe.rotation.z = inclPe * (1 - noChao); pe.rotation.x = bici.rotation.x * (1 - noChao);
    });
    [['E', 0.19], ['D', -0.19]].forEach(([lado, z]) => {
      const mao = comBici(v(0.575 - 0.015 * en, 0.845 - 0.09 * en, z));
      const sh = v(ombro.x + 0.01, ombro.y - 0.035, ombro.z + z * 0.86 * K.omb);
      const cot = ik(sh, mao, 0.3, 0.29, false);
      cot.z = z * (1.05 + 0.12 * en) + (mao.z - z) * 0.5;
      poseTubo(ossos['braco' + lado], sh, cot);
      posePedaco(ossos['manga' + lado], sh, cot, -0.04, 0.6);
      posePedaco(ossos['punho' + lado], sh, cot, 0.57, 0.62);
      poseTubo(ossos['ante' + lado], cot, mao);
      juntas['ombro' + lado].position.copy(sh);
      juntas['cotovelo' + lado].position.copy(cot);
      const m = juntas['mao' + lado]; m.position.copy(mao); m.scale.set(0.05, 0.036, 0.04);
    });
  }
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
    // barra: carbono ao centro, fita dos lados
    tubo(fp, v(X, H, -0.07), v(X, H, 0.07), 0.0135, M.carbono);
    [-1, 1].forEach((k) => {
      tubo(fp, v(X, H, k * 0.065), v(X, H, k * (L - 0.012)), 0.0165, fita);
      tubo(fp, v(X, H, k * 0.064), v(X, H, k * 0.07), 0.0175, M.acento); // remate da fita
      const z = k * L;
      // curva para a frente até à manete e depois a descer (as «drops»)
      arc([v(X, H, k * (L - 0.012)), v(X + 0.035, H - 0.002, z), v(X + 0.08, H - 0.008, z), v(X + 0.108, H - 0.035, z), v(X + 0.112, H - 0.08, z), v(X + 0.09, H - 0.125, z), v(X + 0.04, H - 0.15, z), v(X - 0.02, H - 0.155, z)], 0.0165, fita);
      bola(fp, v(X - 0.024, H - 0.155, z), 0.0175, M.acento, 0.5, 1, 1);
      // manete: corpo de borracha, bico e alavanca do travão
      bola(fp, v(X + 0.092, H + 0.004, z), 0.026, borracha, 1.9, 1.05, 0.92);
      bola(fp, v(X + 0.135, H + 0.03, z), 0.021, borracha, 1, 1.45, 0.85);
      arc([v(X + 0.138, H + 0.005, z), v(X + 0.158, H - 0.05, z), v(X + 0.15, H - 0.12, z)], 0.0075, M.carbono);
      tubo(fp, v(X + 0.142, H - 0.01, z + k * 0.004), v(X + 0.15, H - 0.085, z + k * 0.004), 0.0045, M.metal);
      // mão com luva de dedos curtos pousada na manete
      const mao = v(X + 0.07, H + 0.03, z + k * 0.004);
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
      // braço com forma (pulso fino, músculo do antebraço, cotovelo, braço e manga com bainha);
      // sobe até ao ombro, que fica atrás dos olhos e por isso fora da imagem
      const pulso = v(mao.x - 0.05, mao.y + 0.012, z + k * 0.006);
      const cotovelo = v(X - 0.33, H + 0.03, z + k * 0.075), ombro = v(X - 0.9, H + 0.17, k * 0.2); // o ombro fica uns 20 cm abaixo dos olhos: os braços entram por baixo da imagem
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
      tubo(fp, v(fundoDir.x, fundoDir.y, k * 0.02), v(fundoDir.x + 0.03, fundoDir.y - 0.07, k * 0.055), 0.014, M.carbono);
      tubo(fp, v(fundoDir.x + 0.03, fundoDir.y - 0.07, k * 0.055), v(eixo.x, eixo.y, k * 0.055), 0.012, M.carbono);
    });
    const pneu = new THREE.Mesh(new THREE.TorusGeometry(R - 0.014, 0.0145, 10, 48), M.preto); pneu.position.copy(eixo); fp.add(pneu);
    const aro = new THREE.Mesh(new THREE.TorusGeometry(R - 0.04, 0.012, 8, 48), M.carbono); aro.position.copy(eixo); fp.add(aro);
    rodaFp = new THREE.Group(); rodaFp.position.copy(eixo); fp.add(rodaFp);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; tubo(rodaFp, v(0, 0), v(Math.cos(a) * (R - 0.045), Math.sin(a) * (R - 0.045)), 0.0018, M.metal); }
    tubo(fp, v(eixo.x, eixo.y, -0.055), v(eixo.x, eixo.y, 0.055), 0.016, M.metal);
    fp.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    grupo.add(fp);
  }
  function primeiraPessoa(sim) {
    cabecaTudo.forEach((o) => { o.visible = !sim; });
    corpo.visible = !sim;
    if (sim && !fp) criarGuiador();
    if (fp) fp.visible = sim;
    bici.visible = !sim; // a bicicleta verdadeira dá lugar à que se vê do selim
  }
  return { grupo, animar, primeiraPessoa, olhos };
}

// ---------- peões (a caminhar ou a correr no passeio) ----------
// cores: { camisola, calcas, pele, cabelo, sapato?, correr?, variante? }
export function criarPeao(cores) {
  const correr = !!cores.correr, vr = cores.variante || 0;
  const menina = cores.tipo === 'menina', crianca = menina || cores.tipo === 'menino' || cores.tipo === 'crianca';
  const mulher = cores.tipo ? cores.tipo === 'mulher' : vr % 2 === 1, bone = !cores.tipo && vr % 5 === 2, mangaCurta = correr || vr % 3 !== 0, calcoes = correr || vr % 4 === 3;
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const M = { camisola: mat(cores.camisola), calcas: mat(cores.calcas), pele: mat(cores.pele), cabelo: mat(cores.cabelo),
    sapato: mat(cores.sapato || (correr ? 0xf4f4f4 : 0x2b2b2b)), sola: mat(correr ? 0xff7043 : 0x111111), meia: mat(0xf0f0f0) };
  const G = geosCorpo(10);
  const g = new THREE.Group();
  const corpo = new THREE.Group(); // bacia: sobe e desce com a passada
  g.add(corpo);
  const esc = menina ? 0.73 : crianca ? 0.75 : mulher ? 0.94 : 1; // altura
  const larg = menina ? 0.86 : crianca ? 0.9 : mulher ? 0.9 : 1;
  const malha = (geo, m, sx, sy, sz) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz === undefined ? sx : sz); return o; };
  const ANCA = 1.0, COXA = 0.45, PERNA = 0.45;
  // tronco (roda e inclina-se a partir da bacia)
  const tronco = new THREE.Group();
  tronco.position.y = ANCA;
  corpo.add(tronco);
  const bacia = malha(G.esfera, M.calcas, 0.1, 0.11, mulher ? 0.16 : 0.15);
  bacia.position.y = ANCA + 0.0;
  corpo.add(bacia);
  const tr = malha(G.troncoP, M.camisola, 0.108 * (mulher ? 0.95 : 1), 0.56, 0.172 * larg);
  tr.position.y = -0.07; tr.scale.y = 0.6;
  tronco.add(tr);
  const pesc = malha(G.pescoco, M.pele, 1, 0.12, 1); pesc.position.y = 0.57; tronco.add(pesc);
  const cabeca = new THREE.Group(); cabeca.position.y = 0.73; tronco.add(cabeca);
  const mCara = new THREE.MeshLambertMaterial({ color: 0xffffff, map: texturaCara(cores.pele, cores.cabelo, { mulher: mulher || menina, crianca }) });
  cabeca.add(malha(G.esfera, mCara, 0.097, 0.118, 0.09));
  [-1, 1].forEach((k) => { const o = malha(G.esfera, M.pele, 0.02, 0.03, 0.012); o.position.set(-0.005, -0.012, k * 0.089); cabeca.add(o); });
  const nariz = malha(G.esfera, M.pele, 0.02, 0.024, 0.016); nariz.position.set(0.092, -0.04, 0); cabeca.add(nariz);
  if (bone) {
    const b = malha(G.meia, M.camisola, 0.104, 0.1, 0.098); b.position.y = 0.03; cabeca.add(b);
    const pala = malha(G.esfera, M.camisola, 0.07, 0.008, 0.07); pala.position.set(0.1, 0.045, 0); cabeca.add(pala);
  } else {
    const cab = malha(G.meia, M.cabelo, 0.113, 0.13, 0.103); cab.position.set(-0.018, 0.008, 0); cab.rotation.z = 0.5; cabeca.add(cab);
  }
  if (mulher || menina) { // rabo de cavalo, que balança
    const rabo = malha(G.esfera, M.cabelo, 0.035, 0.11, 0.035); rabo.position.set(-0.115, -0.03, 0); rabo.rotation.z = -0.35; cabeca.add(rabo);
    cabeca.userData.rabo = rabo;
  }
  const pernas = [], bracos = [];
  [-1, 1].forEach((lado) => {
    const z = lado * 0.085 * (mulher ? 1.05 : 1);
    const coxa = new THREE.Group(); coxa.position.set(0, ANCA - 0.02, z);
    if (calcoes) {
      coxa.add(malha(G.coxaP, M.pele, 1, COXA, 1));
      const c = malha(G.coxaP, M.calcas, 1.13, COXA * (correr ? 0.5 : 0.78), 1.13); coxa.add(c);
    } else coxa.add(malha(G.coxaP, M.calcas, 1.06, COXA, 1.06));
    const perna = new THREE.Group(); perna.position.y = -COXA;
    perna.add(malha(G.esfera, calcoes ? M.pele : M.calcas, 0.055, 0.055, 0.055));
    perna.add(malha(G.pernaP, calcoes ? M.pele : M.calcas, calcoes ? 1 : 1.12, PERNA, calcoes ? 1 : 1.12));
    const pe = new THREE.Group(); pe.position.y = -PERNA;
    const sap = malha(G.sapato, M.sapato, 1, 1, 1); sap.position.set(0.0, -0.035, 0); pe.add(sap);
    const sola = malha(G.sapato, M.sola, 1.02, 0.35, 1.04); sola.position.set(0, -0.058, 0); pe.add(sola);
    if (calcoes) { const meia = malha(G.esfera, M.meia, 0.038, 0.05, 0.038); meia.position.y = -PERNA + 0.045; perna.add(meia); }
    perna.add(pe); coxa.add(perna); corpo.add(coxa);
    pernas.push({ coxa, perna, pe });
    const braco = new THREE.Group(); braco.position.set(0, 0.5, lado * 0.19 * larg);
    braco.add(malha(G.esfera, M.camisola, 0.042, 0.042, 0.042));
    if (mangaCurta) {
      braco.add(malha(G.bracoP, M.pele, 0.95, 0.3, 0.95));
      braco.add(malha(G.bracoP, M.camisola, 1.03, 0.15, 1.03));
    } else braco.add(malha(G.bracoP, M.camisola, 1.1, 0.3, 1.1));
    const ante = new THREE.Group(); ante.position.y = -0.29;
    ante.add(malha(G.esfera, mangaCurta ? M.pele : M.camisola, 0.04, 0.04, 0.04));
    ante.add(malha(G.anteP, mangaCurta ? M.pele : M.camisola, mangaCurta ? 0.95 : 1.1, 0.27, mangaCurta ? 0.95 : 1.1));
    const mao = malha(G.esfera, M.pele, 0.036, 0.048, 0.026); mao.position.y = -0.3; ante.add(mao);
    braco.add(ante); tronco.add(braco);
    bracos.push({ braco, ante, lado });
  });
  g.scale.setScalar(esc);
  if (crianca) cabeca.scale.setScalar(1.22); // as crianças têm a cabeça maior em proporção
  if (cores.sombras) g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  function animar(fase, aCorrer) {
    const c = aCorrer === undefined ? correr : aCorrer;
    pernas.forEach((p, i) => {
      const f = fase + i * Math.PI;
      const s = Math.sin(f), k = Math.max(0, Math.cos(f + 0.45));
      const coxaA = c ? 0.22 + s * 0.72 : 0.06 + s * 0.4;
      // o joelho dobra quando a perna vem de trás para a frente
      const joelho = c ? 0.22 + k * 1.75 : 0.06 + k * 0.95;
      p.coxa.rotation.z = coxaA;
      p.perna.rotation.z = -joelho;
      // o pé pousa de calcanhar, fica plano e sai em bicos
      p.pe.rotation.z = Math.max(-0.75, Math.min(0.45, (joelho - coxaA) * 0.55 - (s < 0 ? -s * (c ? 0.55 : 0.35) : 0)));
    });
    bracos.forEach((b, i) => {
      const f = fase + i * Math.PI;
      const s = Math.sin(f);
      b.braco.rotation.z = -s * (c ? 0.85 : 0.42) - (c ? 0.1 : 0);
      b.braco.rotation.x = b.lado * (c ? 0.16 : 0.07);
      b.ante.rotation.z = c ? 1.45 + Math.max(0, -s) * 0.35 : 0.22 + Math.max(0, -s) * 0.3;
    });
    tronco.rotation.z = c ? -0.2 : -0.04;
    tronco.rotation.y = Math.sin(fase) * (c ? 0.2 : 0.1);
    bacia.rotation.y = -Math.sin(fase) * (c ? 0.14 : 0.08);
    cabeca.rotation.y = -tronco.rotation.y * 0.8;
    cabeca.rotation.z = c ? 0.12 : 0.03;
    if (cabeca.userData.rabo) cabeca.userData.rabo.rotation.z = -0.35 + Math.sin(fase * 2) * (c ? 0.3 : 0.08);
    corpo.position.y = Math.cos(fase * 2) * (c ? 0.045 : 0.018) - (c ? 0.05 : 0.012);
  }
  animar(0, correr);
  return { grupo: g, animar };
}
