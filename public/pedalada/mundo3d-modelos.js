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
  ico0: new THREE.IcosahedronGeometry(1, 0).toNonIndexed(),
  ico1: new THREE.IcosahedronGeometry(1, 1).toNonIndexed(),
  esfera: new THREE.SphereGeometry(1, 12, 8).toNonIndexed(),
  plano: new THREE.PlaneGeometry(1, 1).toNonIndexed(),
};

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
      if (amolgar) { const k = 1 + (h2(_v.x * 3.1 + _v.y * 1.7 + x, _v.z * 2.3 + z) - 0.5) * amolgar; _v.multiplyScalar(k); }
      _v.applyMatrix4(_m);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      // sombreado falso: mais escuro por baixo, para dar volume mesmo sem sombras
      const s = 0.72 + 0.28 * Math.max(0, _n.y * 0.6 + 0.4);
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
  bola(x, y, z, rx, ry, rz, cor, cor2, amolgar, fina) { return this.forma(fina ? 'ico1' : 'ico0', x, y, z, rx, ry, rz, cor, cor2, 0, x * 1.3 + z, 0, amolgar); }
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
function tronco(c, h, r, cor, torto) {
  const n = 3;
  for (let i = 0; i < n; i++) {
    const y0 = (h / n) * i, dx = torto ? Math.sin(i * 1.7) * torto : 0;
    c.forma('cil6', dx, y0 + h / n / 2, dx * 0.5, r * (1 - i * 0.18), h / n * 1.08, r * (1 - i * 0.18), cor, cor, 0, 0, torto ? Math.sin(i * 2.1) * 0.12 : 0);
  }
}
const ARVORES = {
  // carvalho / árvore de folha larga: copa de várias bolas
  folhosa(c) {
    tronco(c, 3.4, 0.28, 0x5b4331, 0.12);
    c.bola(0, 5.0, 0, 2.3, 1.9, 2.3, 0x3d7a2e, 0x7fbf45, 0.35);
    c.bola(1.4, 4.2, 0.5, 1.5, 1.3, 1.5, 0x356f2a, 0x6fb040, 0.35);
    c.bola(-1.3, 4.4, -0.6, 1.6, 1.3, 1.6, 0x39752c, 0x78b844, 0.35);
    c.bola(0.2, 6.3, -0.3, 1.5, 1.2, 1.5, 0x4a8a34, 0x93cf52, 0.35);
  },
  // pinheiro-manso: tronco alto e copa em guarda-chuva (a silhueta da costa portuguesa)
  manso(c) {
    tronco(c, 6.2, 0.26, 0x6b4a36, 0.18);
    c.bola(0, 7.6, 0, 3.4, 1.25, 3.4, 0x2f6a34, 0x6aa84a, 0.3);
    c.bola(1.6, 7.9, 0.8, 2.0, 0.9, 2.0, 0x2c6331, 0x5f9d44, 0.3);
    c.bola(-1.5, 8.0, -0.9, 2.1, 0.9, 2.1, 0x316c36, 0x70ad4d, 0.3);
  },
  // pinheiro / abeto: cones empilhados
  pinheiro(c) {
    tronco(c, 2.2, 0.22, 0x4f3a2b);
    c.cone(0, 1.6, 0, 2.2, 3.2, 0x1f5a34, 0x3f8a4a, 8);
    c.cone(0, 3.6, 0, 1.75, 2.9, 0x236238, 0x4a9652, 8);
    c.cone(0, 5.5, 0, 1.25, 2.6, 0x286a3c, 0x58a55b, 8);
    c.cone(0, 7.2, 0, 0.75, 2.2, 0x2f7442, 0x6bb768, 8);
  },
  // criptoméria (Açores) / cedro: cónica e densa
  criptomeria(c) {
    tronco(c, 1.6, 0.3, 0x5a3c2c);
    c.cone(0, 1.0, 0, 2.3, 9.5, 0x1d4f33, 0x3f8a50, 8);
    c.cone(0, 4.5, 0, 1.5, 6.5, 0x215637, 0x4a9a58, 8);
  },
  cipreste(c) {
    tronco(c, 1.2, 0.18, 0x4f3a2b);
    c.bola(0, 5.2, 0, 0.95, 4.6, 0.95, 0x1f4d30, 0x3d7d46, 0.15, true);
  },
  palmeira(c) {
    for (let i = 0; i < 6; i++) c.forma('cil6', Math.sin(i * 0.5) * 0.25, 0.7 + i * 1.35, 0, 0.3 - i * 0.02, 1.45, 0.3 - i * 0.02, 0x7a5f45, 0x8d7052, 0, 0, Math.cos(i * 0.5) * 0.06);
    const topo = 8.3;
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2, q = i % 2 ? 0.55 : 0.25;
      // folha: três segmentos a cair
      for (let k = 0; k < 3; k++) {
        const d = 0.9 + k * 1.25, y = topo + 0.5 - k * k * (0.28 + q * 0.35);
        c.forma('caixa', Math.cos(a) * d, y, Math.sin(a) * d, 1.45, 0.06, 0.75 - k * 0.2, 0x2f7d32, 0x8fd04a, 0, -a, -(0.15 + k * (0.3 + q * 0.3)));
      }
    }
    c.bola(0, topo, 0, 0.55, 0.5, 0.55, 0x6a4f2f, 0x8a6a3a);
  },
  sobreiro(c) {
    // tronco descortiçado (ferrugem) em baixo, cortiça cinzenta em cima
    c.forma('cil6', 0, 0.9, 0, 0.42, 1.8, 0.42, 0x8a3b22, 0xa2482a);
    c.forma('cil6', 0.15, 2.5, 0, 0.36, 1.5, 0.36, 0x6d6257, 0x7c7065, 0, 0, -0.15);
    c.forma('cil6', 0.9, 3.4, 0.2, 0.2, 1.8, 0.2, 0x6d6257, 0x7c7065, 0, 0, -0.9);
    c.forma('cil6', -0.8, 3.4, -0.2, 0.2, 1.7, 0.2, 0x6d6257, 0x7c7065, 0, 0, 0.85);
    c.bola(0.2, 4.7, 0, 3.3, 1.5, 3.1, 0x44662f, 0x86a94a, 0.35);
    c.bola(1.9, 4.3, 0.6, 1.9, 1.1, 1.9, 0x3f602c, 0x7a9d45, 0.35);
    c.bola(-1.8, 4.4, -0.5, 2.0, 1.1, 2.0, 0x48692f, 0x8cae4d, 0.35);
  },
  oliveira(c) {
    c.forma('cil6', 0, 0.8, 0, 0.36, 1.6, 0.3, 0x5c5046, 0x6d6156, 0, 0, 0.1);
    c.forma('cil6', 0.5, 1.9, 0, 0.16, 1.2, 0.16, 0x5c5046, 0x6d6156, 0, 0, -0.7);
    c.forma('cil6', -0.5, 1.9, 0.1, 0.16, 1.2, 0.16, 0x5c5046, 0x6d6156, 0, 0, 0.7);
    c.bola(0.8, 2.9, 0, 1.5, 1.1, 1.4, 0x6f8760, 0xb9c9a0, 0.4);
    c.bola(-0.8, 3.0, 0.2, 1.5, 1.1, 1.4, 0x67805a, 0xaebf96, 0.4);
    c.bola(0, 3.5, -0.3, 1.2, 0.9, 1.2, 0x75906a, 0xc4d2ad, 0.4);
  },
  // árvore de outono (Douro): vermelhos e dourados
  outono(c) {
    tronco(c, 3.0, 0.24, 0x4d382a, 0.1);
    c.bola(0, 4.6, 0, 2.1, 1.8, 2.1, 0xb5471d, 0xf2a22e, 0.35);
    c.bola(1.2, 4.0, 0.5, 1.4, 1.2, 1.4, 0xa63a1a, 0xe98a2a, 0.35);
    c.bola(-1.1, 4.2, -0.5, 1.5, 1.2, 1.5, 0xc2551f, 0xf6b93a, 0.35);
    c.bola(0.1, 5.8, -0.2, 1.3, 1.1, 1.3, 0xd0641f, 0xffd04a, 0.35);
  },
  // árvore em flor (jacarandá / amendoeira): copa lilás ou rosa conforme a cor da instância
  flor(c) {
    tronco(c, 3.0, 0.22, 0x4a3628, 0.14);
    c.bola(0, 4.7, 0, 2.2, 1.6, 2.2, 0xb48ad8, 0xf0d2ff, 0.35);
    c.bola(1.3, 4.1, 0.4, 1.5, 1.1, 1.5, 0xa77bd0, 0xe6c2ff, 0.35);
    c.bola(-1.2, 4.3, -0.5, 1.5, 1.1, 1.5, 0xbd94de, 0xf6dcff, 0.35);
  },
  arbusto(c) {
    c.bola(0, 0.55, 0, 1.0, 0.75, 1.0, 0x3d6b2c, 0x7fae45, 0.35);
    c.bola(0.7, 0.4, 0.3, 0.7, 0.55, 0.7, 0x36632a, 0x709f40, 0.35);
    c.bola(-0.6, 0.45, -0.3, 0.75, 0.55, 0.75, 0x41702e, 0x86b548, 0.35);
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
function janela(c, x, y, z, ry, acesa) {
  c.forma('caixa', x, y, z, 0.75, 0.95, 0.08, 0x23415f, 0x35618a, 0, ry, 0);
  if (acesa) c.brilho('caixa', x, y, z, 0.6, 0.8, 0.1, 0xffc86a, 1.6, ry);
}
const CONSTRUCOES = {
  // casa caiada com telhado de telha e barra de cor (a cor da barra vem na variante)
  casa(c, o) {
    const barra = o.barra || 0x2a62b8, w = 7, d = 6, h = 3.3;
    c.caixa(0, 0, 0, w, h, d, 0xddd5c4, 0, 0xefe9da);
    c.caixa(0, 0, 0, w + 0.06, 0.7, d + 0.06, barra);
    // telhado de duas águas
    c.forma('caixa', 0, h + 0.75, -d * 0.26, w + 0.6, 0.16, d * 0.62, 0xb5522e, 0xd97a45, 0.5, 0, 0);
    c.forma('caixa', 0, h + 0.75, d * 0.26, w + 0.6, 0.16, d * 0.62, 0xb5522e, 0xd97a45, -0.5, 0, 0);
    c.forma('caixa', -w / 2 + 0.02, h + 0.45, 0, 0.1, 1.1, d * 0.9, 0xf6f1e4);
    c.forma('caixa', w / 2 - 0.02, h + 0.45, 0, 0.1, 1.1, d * 0.9, 0xf6f1e4);
    c.caixa(2.2, h + 0.6, 1, 0.7, 1.5, 0.7, 0xf6f1e4);
    c.forma('caixa', 0.4, 1.05, d / 2 + 0.03, 1.0, 2.1, 0.08, barra);
    janela(c, -2.0, 1.9, d / 2 + 0.03, 0, o.acesa); janela(c, 2.3, 1.9, d / 2 + 0.03, 0, false);
    janela(c, -1.5, 1.9, -d / 2 - 0.03, 0, false); janela(c, 1.5, 1.9, -d / 2 - 0.03, 0, o.acesa);
    janela(c, w / 2 + 0.03, 1.9, 0, Math.PI / 2, false);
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
  moinho(c, o) {
    c.cilindro(0, 0, 0, 2.6, 6.2, 0xddd5c4, 0xefe9da, 2.0);
    c.caixa(0, 0, 0, 5.3, 0.6, 5.3, o.barra || 0x2a62b8, Math.PI / 4);
    c.cone(0, 6.2, 0, 2.35, 2.4, o.telhado || 0x5a4a3a, o.telhado2 || 0x7b6650, 8);
    c.forma('caixa', 0, 1.1, 2.4, 0.9, 2.0, 0.3, o.barra || 0x2a62b8);
  },
  farol(c) {
    c.cilindro(0, 0, 0, 2.4, 3, 0xf3efe6, 0xffffff, 2.2);
    c.cilindro(0, 3, 0, 1.6, 15, 0xffffff, 0xffffff, 1.05);
    c.cilindro(0, 7, 0, 1.42, 2.4, 0xd8322a, 0xe8483c, 1.3);
    c.cilindro(0, 18, 0, 1.7, 0.35, 0x2b2b2b, 0x2b2b2b, 1.7);
    c.cilindro(0, 18.35, 0, 1.0, 1.8, 0x23415f, 0x4f86b0, 1.0);
    c.brilho('esfera', 0, 19.2, 0, 0.75, 0.75, 0.75, 0xfff0b0, 4);
    c.cone(0, 20.15, 0, 1.25, 1.2, 0xc5302a, 0xd8483c, 8);
    c.caixa(5, 0, 0, 7, 3.4, 5, 0xddd5c4, 0, 0xefe9da);
    c.forma('caixa', 5, 3.9, 0, 7.5, 0.16, 5.6, 0xb5522e, 0xd97a45);
  },
  capela(c, o) {
    c.caixa(0, 0, 0, 5, 4.5, 8, 0xddd5c4, 0, 0xefe9da);
    c.caixa(0, 0, 0, 5.06, 0.8, 8.06, o.barra || 0xe0b23a);
    c.forma('caixa', -1.35, 5.3, 0, 3.2, 0.16, 8.4, 0xb5522e, 0xd97a45, 0, 0, 0.55);
    c.forma('caixa', 1.35, 5.3, 0, 3.2, 0.16, 8.4, 0xb5522e, 0xd97a45, 0, 0, -0.55);
    c.caixa(0, 4.5, 3.9, 2.0, 2.8, 0.5, 0xf6f1e4);
    c.brilho('caixa', 0, 5.9, 4.0, 0.5, 0.7, 0.6, 0xffd27a, 1.2);
    c.caixa(0, 7.3, 3.9, 0.14, 1.1, 0.14, 0x3a3a3a); c.caixa(0, 7.9, 3.9, 0.6, 0.14, 0.14, 0x3a3a3a);
    c.forma('caixa', 0, 1.3, 4.03, 1.3, 2.6, 0.1, 0x5a3a22);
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
  fardo(c) { c.forma('cil10', 0, 0.75, 0, 0.75, 1.3, 0.75, 0xc9a23c, 0xf3d877, 0, 0, Math.PI / 2); },
  vaca(c) {
    c.forma('caixa', 0, 1.0, 0, 1.75, 0.82, 0.68, 0xf4f1ea, 0xffffff);
    c.forma('caixa', -0.35, 1.08, 0.01, 0.75, 0.7, 0.7, 0x1a1a1a); c.forma('caixa', 0.55, 0.95, 0.02, 0.45, 0.5, 0.7, 0x1a1a1a);
    c.forma('caixa', 1.1, 1.05, 0, 0.55, 0.45, 0.4, 0xf4f1ea, 0xffffff, 0, 0, -0.5);
    c.forma('caixa', 1.32, 0.86, 0, 0.26, 0.2, 0.32, 0xe9b3a6);
    [[-0.65, 0.26], [-0.65, -0.26], [0.65, 0.26], [0.65, -0.26]].forEach((p) => c.caixa(p[0], 0, p[1], 0.14, 0.62, 0.14, 0xe8e4da));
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

// ---------- ciclista ----------
export function criarCiclista(opc) {
  opc = opc || {};
  const sombras = !!opc.sombras, cores = opc.cores || {}, rico = !!opc.rico;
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
    capacete: mat(cores.capacete || 0xf5f5f5, { roughness: 0.25, metalness: 0.1 }),
    sapato: mat(0xfafafa, { roughness: 0.4 }),
    oculos: mat(0x18222e, { metalness: 0.9, roughness: 0.08 }),
    acento: new THREE.MeshBasicMaterial({ color: new THREE.Color(cores.acento || 0xffb347).multiplyScalar(rico ? 1.6 : 1) }),
    luzTras: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.25, 0.15) }),
  };
  const grupo = new THREE.Group();
  const bici = new THREE.Group();
  grupo.add(bici);
  const cil = new THREE.CylinderGeometry(1, 1, 1, rico ? 12 : 8);
  const esf = new THREE.SphereGeometry(1, rico ? 16 : 10, rico ? 12 : 8);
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
  const eixoTras = v(-0.5, R), eixoFrente = v(0.5, R), pedaleiro = v(0, 0.27);
  const selimP = v(-0.17, 0.78), direcaoCima = v(0.40, 0.80), direcaoBaixo = v(0.43, 0.62);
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
  const oculos = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.17), M.oculos);
  corpo.add(capacete, oculos);
  const cabecaTudo = [juntas.cabeca, capacete, oculos, ossos.pescoco.malha, ossos.tronco.malha, juntas.ombros, juntas.anca];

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

  let balanco = 0, encolha = 0;
  const olhos = new THREE.Vector3();
  function animar(e, dt) {
    const pedal = e.angPedal || 0;
    pedaleira.rotation.z = -pedal;
    rodas.forEach((r) => { r.rotation.z = -(e.angRoda || 0); });
    balanco += ((e.dePe ? 1 : 0) - balanco) * Math.min(1, dt * 3);
    encolha += ((e.encolhido ? 1 : 0) - encolha) * Math.min(1, dt * 3);
    const b = balanco, en = encolha;
    bici.rotation.x = Math.sin(pedal) * 0.11 * b;
    const anca = v(-0.2 + 0.24 * b + 0.04 * en, 0.93 + 0.17 * b - 0.02 * en, Math.sin(pedal) * 0.05 * b);
    const ombro = v(0.24 + 0.17 * b + 0.09 * en, 1.36 + 0.06 * b - 0.16 * en, Math.sin(pedal) * 0.03 * b);
    ombro.y += Math.sin(pedal * 2) * 0.006;
    juntas.anca.position.copy(anca); juntas.anca.scale.set(0.12, 0.11, 0.15);
    juntas.ombros.position.copy(ombro); juntas.ombros.scale.set(0.11, 0.1, 0.19);
    poseTubo(ossos.tronco, anca, ombro);
    const cab = v(ombro.x + 0.13, ombro.y + 0.13 - 0.03 * en, ombro.z);
    poseTubo(ossos.pescoco, ombro, cab);
    juntas.cabeca.position.copy(cab);
    olhos.copy(cab);
    capacete.position.set(cab.x - 0.01, cab.y + 0.015, cab.z);
    capacete.rotation.z = -0.35;
    oculos.position.set(cab.x + 0.09, cab.y + 0.01, cab.z);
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
    [['E', 0.19], ['D', -0.19]].forEach(([lado, z]) => {
      const mao = v(0.575 - 0.015 * en, 0.84 - 0.09 * en, z);
      const sh = v(ombro.x, ombro.y - 0.03, ombro.z + z * 0.95);
      const cot = ik(sh, mao, 0.3, 0.29, false);
      poseTubo(ossos['braco' + lado], sh, cot);
      poseTubo(ossos['ante' + lado], cot, mao);
      juntas['cotovelo' + lado].position.copy(cot);
      juntas['mao' + lado].position.copy(mao);
    });
  }
  animar({ angPedal: 0 }, 1);
  // na vista do guiador esconde-se a cabeça e o tronco para não taparem a câmara
  function primeiraPessoa(sim) { cabecaTudo.forEach((o) => { o.visible = !sim; }); }
  return { grupo, animar, primeiraPessoa, olhos };
}

// ---------- peões (a caminhar ou a correr no passeio) ----------
export function criarPeao(cores) {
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
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.62, 10), M.camisola);
  tr.position.y = 1.22;
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), M.pele);
  cabeca.position.y = 1.67;
  const cabelo = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M.cabelo);
  cabelo.position.y = 1.69;
  corpo.add(tr, cabeca, cabelo);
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
