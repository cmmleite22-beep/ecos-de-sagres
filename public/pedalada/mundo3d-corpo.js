// Pedalada — corpo humano de pele contínua.
// Uma só malha com esqueleto: o tronco e os membros são tubos de secção anatómica (mais fundos à frente ou atrás,
// barriga da perna, glúteos, deltoide) e cada anel segue um ou dois ossos, por isso os joelhos, os cotovelos e a
// anca dobram sem bolas nem cortes. Serve o ciclista, os outros ciclistas, os caminhantes e os corredores.
import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
// orientação de um osso: o eixo Y aponta de a para b; o eixo Z fica o mais perto possível do lado (zRef)
function orientar(q, a, b, zRef) {
  _d.subVectors(b, a);
  const len = _d.length() || 1e-6;
  _d.multiplyScalar(1 / len);
  const r = zRef || Z;
  _z.copy(r).addScaledVector(_d, -_d.dot(r));
  if (_z.lengthSq() < 1e-8) _z.set(1, 0, 0).addScaledVector(_d, -_d.x);
  _z.normalize();
  _x.crossVectors(_d, _z);
  _m.makeBasis(_x, _d, _z);
  q.setFromRotationMatrix(_m);
  return len;
}

// ---------- construtor da pele ----------
class Pele {
  constructor(seg, nomes) {
    this.seg = seg; this.nomes = nomes;
    this.pos = []; this.uv = []; this.cor = []; this.si = []; this.sw = [];
    this.idx = [[], [], [], [], []]; this.costuras = []; this._c = new THREE.Color();
  }
  // aneis: { c: [x, y, z], a: [eixo «para cima»], f, t, l (raios à frente, atrás e de lado), w: { osso: peso }, cor, mat, v }
  // o material e a cor de cada anel valem para a faixa que vai dele até ao anel seguinte
  tubo(aneis, o) {
    o = o || {};
    const n = this.seg, base = this.pos.length / 3;
    const a = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), p = new THREE.Vector3();
    aneis.forEach((r) => {
      a.fromArray(r.a || o.a || [0, 1, 0]).normalize();
      w.copy(Z).addScaledVector(a, -a.z).normalize();
      u.crossVectors(a, w);
      const ws = Object.entries(r.w), tot = ws.reduce((s, e) => s + e[1], 0);
      this._c.set(r.cor == null ? 0xffffff : r.cor);
      for (let j = 0; j <= n; j++) {
        const th = (j / n) * Math.PI * 2 - Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th);
        p.fromArray(r.c).addScaledVector(u, cs * (cs > 0 ? r.f : r.t)).addScaledVector(w, sn * r.l);
        if (o.yMin != null && p.y < o.yMin) p.y = o.yMin;
        this.pos.push(p.x, p.y, p.z);
        this.uv.push(0.5 - j / n, r.v == null ? p.y : r.v);
        const c = o.corDe ? this._c.set(o.corDe(p, r)) : this._c;
        this.cor.push(c.r, c.g, c.b);
        for (let k = 0; k < 4; k++) { const e = ws[k]; this.si.push(e ? this.nomes.indexOf(e[0]) : 0); this.sw.push(e ? e[1] / tot : 0); }
      }
    });
    // triângulos virados para fora: confere-se pelo volume com sinal do tubo inteiro
    const fila = n + 1, ini = [];
    for (let i = 0; i < aneis.length - 1; i++) for (let j = 0; j < n; j++) { const p0 = base + i * fila + j, p1 = p0 + 1, p2 = p0 + fila, p3 = p2 + 1; ini.push(p0, p1, p2, p1, p3, p2); }
    const cen = new THREE.Vector3(); aneis.forEach((r) => cen.add(p.fromArray(r.c))); cen.multiplyScalar(1 / aneis.length);
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3();
    let vol = 0;
    for (let t = 0; t < ini.length; t += 3) { A.fromArray(this.pos, ini[t] * 3).sub(cen); Bv.fromArray(this.pos, ini[t + 1] * 3).sub(cen); Cv.fromArray(this.pos, ini[t + 2] * 3).sub(cen); vol += A.dot(Bv.cross(Cv)); }
    for (let i = 0; i < aneis.length - 1; i++) {
      const lista = this.idx[aneis[i].mat || 0];
      for (let t = i * n * 6; t < (i + 1) * n * 6; t += 3) { if (vol >= 0) lista.push(ini[t], ini[t + 1], ini[t + 2]); else lista.push(ini[t], ini[t + 2], ini[t + 1]); }
    }
    for (let i = 0; i < aneis.length; i++) this.costuras.push([base + i * fila, base + i * fila + n]);
  }
  // elipsoide (nariz, orelhas, óculos, aberturas do capacete…): um tubo curto fechado nas pontas
  bola(c, rx, ry, rz, w, cor, mat, a) {
    const aneis = [];
    const e = new THREE.Vector3().fromArray(a || [0, 1, 0]).normalize();
    [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].forEach((t) => {
      const k = Math.sqrt(Math.max(0.0004, 1 - t * t));
      aneis.push({ c: [c[0] + e.x * t * ry, c[1] + e.y * t * ry, c[2] + e.z * t * ry], a: [e.x, e.y, e.z], f: rx * k, t: rx * k, l: rz * k, w, cor, mat });
    });
    this.tubo(aneis);
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.cor, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    const todos = [];
    this.idx.forEach((l, m) => { if (l.length) g.addGroup(todos.length, l.length, m); for (let i = 0; i < l.length; i++) todos.push(l[i]); });
    g.setIndex(todos);
    g.computeVertexNormals();
    // a costura de cada anel (onde a textura dá a volta) fica com a mesma normal dos dois lados
    const N = g.attributes.normal;
    this.costuras.forEach(([p, q]) => {
      const x = N.getX(p) + N.getX(q), y = N.getY(p) + N.getY(q), z = N.getZ(p) + N.getZ(q), l = Math.hypot(x, y, z) || 1;
      N.setXYZ(p, x / l, y / l, z / l); N.setXYZ(q, x / l, y / l, z / l);
    });
    return g;
  }
}

// ---------- texturas desenhadas: tecido e cara ----------
const _tex = new Map();
function textura(chave, w, h, desenhar, repetir) {
  if (_tex.has(chave)) return _tex.get(chave);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  desenhar(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  if (repetir) { t.wrapT = THREE.RepeatWrapping; t.repeat.set(repetir[0], repetir[1]); }
  _tex.set(chave, t);
  return t;
}
function sorte(semente) { let a = semente >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
// malha do tecido e pregas suaves; desenha-se por cima de qualquer cor (multiplica)
export function pintarTecido(g, W, H, forca) {
  const r = sorte(77), k = forca == null ? 1 : forca;
  g.save();
  for (let y = 0; y < H; y += 2) { g.fillStyle = 'rgba(0,0,0,' + (0.035 * k) + ')'; g.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = 'rgba(0,0,0,' + (0.022 * k) + ')'; g.fillRect(x, 0, 1, H); }
  for (let i = 0; i < W * H / 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,' + (0.05 * k) + ')' : 'rgba(255,255,255,' + (0.05 * k) + ')'; g.fillRect(r() * W, r() * H, 1.5, 1.5); }
  // pregas: riscas largas e esbatidas, escuras de um lado e claras do outro
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = r() * W, y = r() * H, dx = (r() - 0.5) * W * 0.5, dy = (0.12 + r() * 0.2) * H * (r() < 0.5 ? 1 : -1), cx = x + dx * 0.5 + (r() - 0.5) * 30, cy = y + dy * 0.5;
    for (let p = 0; p < 4; p++) {
      g.strokeStyle = 'rgba(0,0,0,' + (0.03 * k) + ')'; g.lineWidth = (14 - p * 3) * W / 256;
      for (const o of [0, -W, W]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(cx + o, cy, x + dx + o, y + dy); g.stroke(); }
    }
    g.strokeStyle = 'rgba(255,255,255,' + (0.1 * k) + ')'; g.lineWidth = 2.5 * W / 256;
    for (const o of [0, -W, W]) { g.beginPath(); g.moveTo(x + o + 5, y - 3); g.quadraticCurveTo(cx + o + 5, cy - 3, x + dx + o + 5, y + dy - 3); g.stroke(); }
  }
  g.restore();
}
function texturaTecido() {
  return textura('tecido', 256, 256, (g, W, H) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, W, H); pintarTecido(g, W, H, 1.25); }, [3, 5]);
}
// cara pintada com sombras suaves: o centro da cara fica em u = 0,25; v vai do queixo (0) ao alto da cabeça (1)
function texturaCara(pele, cabelo, o) {
  o = o || {};
  return textura('cara3|' + pele + '|' + cabelo + '|' + (o.mulher ? 'm' : '') + (o.crianca ? 'c' : ''), 512, 256, (g, W, H) => {
    const P = new THREE.Color(pele), tom = (k, a) => { const n = parseInt(P.getHexString(), 16), q = (v) => Math.min(255, Math.round(v * k)); return 'rgba(' + q(n >> 16) + ',' + q((n >> 8) & 255) + ',' + q(n & 255) + ',' + (a == null ? 1 : a) + ')'; };
    const hexC = '#' + new THREE.Color(cabelo).getHexString();
    const cx = W * 0.25, Y = (v) => H * (1 - v);
    g.fillStyle = tom(1); g.fillRect(0, 0, W, H);
    // volume: mais claro ao centro da cara, mais escuro para os lados e por baixo do queixo
    let gr = g.createLinearGradient(cx - W * 0.25, 0, cx + W * 0.25, 0);
    gr.addColorStop(0, tom(0.84, 0.4)); gr.addColorStop(0.3, tom(0.97, 0.1)); gr.addColorStop(0.5, 'rgba(255,255,255,0.1)'); gr.addColorStop(0.7, tom(0.97, 0.1)); gr.addColorStop(1, tom(0.84, 0.4));
    g.fillStyle = gr; g.fillRect(0, 0, W * 0.5, H);
    gr = g.createLinearGradient(0, Y(0.2), 0, Y(0));
    gr.addColorStop(0, tom(0.7, 0)); gr.addColorStop(1, tom(0.62, 0.75));
    g.fillStyle = gr; g.fillRect(0, Y(0.2), W, H);
    const el = (x, y, rx, ry, cor) => { g.fillStyle = cor; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
    const esbatido = (x, y, rx, ry, cor0, cor1) => { const q = g.createRadialGradient(x, y, 0, x, y, 1); q.addColorStop(0, cor0); q.addColorStop(1, cor1); g.save(); g.translate(x, y); g.scale(rx, ry); g.translate(-x, -y); g.fillStyle = q; g.beginPath(); g.arc(x, y, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
    const yo = Y(0.548), dx = W * 0.058;
    // faces rosadas e sombra das órbitas
    [-1, 1].forEach((k) => { esbatido(cx + k * dx * 1.35, Y(0.36), 26, 20, 'rgba(214,96,86,0.2)', 'rgba(214,96,86,0)'); esbatido(cx + k * dx, yo - 2, 24, 13, tom(0.66, 0.42), tom(0.66, 0)); });
    // nariz: sombra dos dois lados da cana e das narinas
    [-1, 1].forEach((k) => { esbatido(cx + k * 9, Y(0.47), 5, 22, tom(0.7, 0.3), tom(0.7, 0)); el(cx + k * 6, Y(0.385), 3.2, 2, tom(0.42, 0.75)); });
    esbatido(cx, Y(0.44), 5, 18, 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)');
    // olhos pequenos, com pálpebra e sobrancelha esbatida
    [-1, 1].forEach((k) => {
      const x = cx + k * dx, rx = o.crianca ? 10 : 9, ry = o.crianca ? 4.6 : 3.6;
      el(x, yo, rx, ry, '#ecebe6');
      el(x, yo + 0.3, ry * 1.02, ry * 1.02, o.olhos || '#4b3525'); el(x, yo + 0.3, ry * 0.45, ry * 0.45, '#0b0b0b'); el(x - 1.2, yo - 1, 0.9, 0.9, 'rgba(255,255,255,0.8)');
      g.strokeStyle = tom(0.3, 0.9); g.lineWidth = o.mulher ? 2.2 : 1.6; g.beginPath(); g.ellipse(x, yo + 0.6, rx + 0.8, ry + 1.4, 0, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
      g.strokeStyle = tom(0.62, 0.5); g.lineWidth = 1; g.beginPath(); g.ellipse(x, yo - 0.6, rx + 0.5, ry + 1.6, 0, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
      g.strokeStyle = hexC; g.globalAlpha = 0.78; g.lineCap = 'round'; g.lineWidth = o.mulher ? 2.6 : 4;
      g.beginPath(); g.moveTo(x - k * rx * 1.25, yo - 11); g.quadraticCurveTo(x, yo - 15.5, x + k * rx * 1.45, yo - 10.5); g.stroke(); g.globalAlpha = 1;
    });
    // boca: lábio de cima mais escuro, o de baixo com luz, e a linha entre os dois
    const yb = Y(0.262), lb = o.mulher ? '#b4524c' : tom(0.72), lb2 = o.mulher ? '#c9655c' : tom(0.84);
    g.fillStyle = lb; g.beginPath(); g.moveTo(cx - 15, yb); g.quadraticCurveTo(cx - 6, yb - 6, cx, yb - 3.2); g.quadraticCurveTo(cx + 6, yb - 6, cx + 15, yb); g.closePath(); g.fill();
    g.fillStyle = lb2; g.beginPath(); g.moveTo(cx - 15, yb); g.quadraticCurveTo(cx, yb + 9, cx + 15, yb); g.closePath(); g.fill();
    g.strokeStyle = tom(0.4, 0.85); g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 15.5, yb - 0.3); g.quadraticCurveTo(cx, yb + 1.8, cx + 15.5, yb - 0.3); g.stroke();
    esbatido(cx, yb + 13, 14, 5, tom(0.7, 0.3), tom(0.7, 0)); // sombra por baixo do lábio
    if (!o.mulher && !o.crianca) { // barba por fazer
      const r = sorte(9);
      for (let i = 0; i < 900; i++) { const a = r() * Math.PI, d = 0.55 + r() * 0.45; g.fillStyle = 'rgba(40,30,25,0.1)'; g.fillRect(cx + Math.cos(a) * 62 * d, Y(0.3) + Math.sin(a) * 52 * d, 1.3, 1.3); }
    }
    // orelhas (u = 0 e 0,5) um pouco mais rosadas
    [0, 0.5, 1].forEach((u) => esbatido(W * u, Y(0.45), 12, 18, 'rgba(205,110,95,0.22)', 'rgba(205,110,95,0)'));
  });
}
// ---------- esqueleto em pose de descanso (de pé, braços ao longo do corpo, a olhar para +X) ----------
function pontosDeDescanso(zq, zs) {
  const P = {
    bacia: [[0, 0.90, 0], [0, 1.08, 0]], lombar: [[0, 1.08, 0], [0, 1.30, 0]], peito: [[0, 1.30, 0], [0, 1.50, 0]],
    pescoco: [[0.005, 1.50, 0], [0.015, 1.60, 0]], cabeca: [[0.015, 1.60, 0], [0.015, 1.80, 0]],
  };
  [['E', 1], ['D', -1]].forEach(([l, k]) => {
    P['coxa' + l] = [[0, 0.97, k * zq], [0, 0.52, k * zq]]; P['perna' + l] = [[0, 0.52, k * zq], [0, 0.07, k * zq]]; P['pe' + l] = [[0, 0.07, k * zq], [0.2, 0.07, k * zq]];
    P['braco' + l] = [[0, 1.44, k * zs], [0, 1.14, k * zs]]; P['ante' + l] = [[0, 1.14, k * zs], [0, 0.85, k * zs]]; P['mao' + l] = [[0, 0.85, k * zs], [0, 0.75, k * zs]];
  });
  return P;
}

// junta dois anéis colados a uma bainha (altura h), para a cor mudar de repente e não em degradê
function comBainha(lista, h) {
  if (!h) return lista;
  for (let i = 0; i < lista.length - 1; i++) {
    const a = lista[i], b = lista[i + 1];
    if (a[0] > h + 0.004 && b[0] < h - 0.004) {
      const em = (y) => { const t = (a[0] - y) / (a[0] - b[0]); return [y, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, t < 0.5 ? a[4] : b[4], t < 0.5 ? a[5] : b[5]]; };
      return lista.slice(0, i + 1).concat([em(h + 0.014), em(h + 0.002), em(h - 0.002)], lista.slice(i + 1));
    }
  }
  return lista;
}
const escurecer = (cor, k) => new THREE.Color(cor).multiplyScalar(k).getHex();

// opc: { seg, simples, sombras, mulher, crianca, K: { omb, anca, membro, cab }, traje: 'ciclista' | 'peao',
//        cores: { pele, cabelo, camisola, acento, calcas, sapato, sola, meia, capacete, luva }, mapaCamisola,
//        capacete, oculos, bone, rabo, mangaCurta, calcoes (0 = calças, senão a altura a que acabam os calções) }
export function criarCorpo(opc) {
  opc = opc || {};
  const K = Object.assign({ omb: 1, anca: 1, membro: 1, cab: 1 }, opc.K || {});
  const C = Object.assign({ pele: 0xe8b896, cabelo: 0x3a2a1c, camisola: 0xe63946, acento: 0xffb347, calcas: 0x14161b, sapato: 0xf4f4f4, sola: 0x1a1b1e, meia: 0x17191d, capacete: 0x23262c, luva: 0x15161a }, opc.cores || {});
  const ciclista = opc.traje !== 'peao', mulher = !!opc.mulher;
  const km = K.membro, ko = K.omb, ka = K.anca, kc = K.cab;
  const zq = 0.09 * ka, zs = 0.168 * ko;
  const P = pontosDeDescanso(zq, zs), nomes = Object.keys(P);
  const B = new Pele(opc.seg || 12, nomes);
  const pele = C.pele, peleEsc = escurecer(C.pele, 0.9);

  // ----- tronco -----
  const cint = mulher ? 0.9 : 1, peitoF = mulher ? 0.012 : 0;
  const jersey = ciclista && opc.mapaCamisola ? 1 : 3, corCam = jersey === 1 ? 0xffffff : C.camisola;
  const y0 = 0.992, y1 = 1.512, vT = (y) => (y - y0) / (y1 - y0);
  const T = (y, f, t, l, w, cor, mat, x) => ({ c: [x || 0, y, 0], f, t, l, w, cor, mat: mat == null ? 3 : mat, v: mat === 1 ? vT(y) : y });
  const calcasT = C.calcas, folga = ciclista ? 1 : 1.04; // a roupa de passeio é um pouco mais larga
  const tronco = [
    T(0.852, 0.008, 0.008, 0.008, { bacia: 1 }, calcasT),
    T(0.874, 0.06, 0.075, 0.085 * ka, { bacia: 1 }, calcasT),
    T(0.93, 0.092, 0.114, 0.158 * ka, { bacia: 1 }, calcasT),
    T(0.99, 0.098 * folga, 0.112, 0.166 * ka, { bacia: 1 }, ciclista ? 0x0c0d10 : escurecer(C.calcas, 0.6)),
    T(y0, 0.099 * folga, 0.112, 0.167 * ka, { bacia: 1 }, corCam, jersey),
    T(1.05, 0.098 * folga, 0.1, 0.156 * (ka + ko) / 2, { bacia: 0.6, lombar: 0.4 }, corCam, jersey),
    T(1.10, 0.096 * folga, 0.09, 0.142 * cint * folga, { bacia: 0.3, lombar: 0.7 }, corCam, jersey),
    T(1.17, 0.1 * folga, 0.092, 0.144 * ko * cint * folga, { lombar: 1 }, corCam, jersey),
    T(1.25, 0.108 + peitoF * 0.5, 0.1, 0.156 * ko, { lombar: 0.6, peito: 0.4 }, corCam, jersey),
    T(1.32, 0.118 + peitoF, 0.108, 0.168 * ko, { lombar: 0.3, peito: 0.7 }, corCam, jersey),
    T(1.39, 0.118 + peitoF * 0.7, 0.113, 0.174 * ko, { peito: 1 }, corCam, jersey),
    T(1.445, 0.1, 0.106, 0.166 * ko, { peito: 1 }, corCam, jersey),
    T(1.485, 0.076, 0.086, 0.12 * ko, { peito: 1 }, corCam, jersey),
    T(1.508, 0.06, 0.064, 0.066, { peito: 0.5, pescoco: 0.5 }, corCam, jersey),
    T(y1, 0.056, 0.059, 0.058, { peito: 0.5, pescoco: 0.5 }, pele, 0),
    T(1.545, 0.052 * km, 0.055 * km, 0.054 * km, { pescoco: 1 }, pele, 0, 0.005),
    T(1.585, 0.05 * km, 0.054 * km, 0.052 * km, { pescoco: 0.5, cabeca: 0.5 }, pele, 0, 0.012),
    T(1.62, 0.045 * km, 0.05 * km, 0.048 * km, { cabeca: 1 }, pele, 0, 0.015),
  ];
  B.tubo(tronco);

  // ----- cabeça (segue só o osso da cabeça) -----
  const hx = 0.018, hy = 1.6; // a cabeça cresce a partir da base do crânio
  const H = (y) => hy + (y - hy) * kc, R = (r) => r * kc, wc = { cabeca: 1 };
  const cab = (y, f, t, l, cor, x, mat) => ({ c: [hx + (x || 0) * kc, H(y), 0], f: R(f), t: R(t), l: R(l), w: wc, cor, mat: mat || 0, v: (y - 1.572) / 0.232 });
  const cara = (y, f, t, l, x) => cab(y, f, t, l, 0xffffff, x, 4);
  B.tubo([
    cara(1.572, 0.006, 0.006, 0.006, 0.03), cara(1.584, 0.044, 0.022, 0.038, 0.022), cara(1.607, 0.072, 0.05, 0.056, 0.008),
    cara(1.632, 0.085, 0.07, 0.066), cara(1.655, 0.088, 0.084, 0.072), cara(1.678, 0.09, 0.094, 0.076), cara(1.7, 0.086, 0.098, 0.077), cara(1.72, 0.089, 0.1, 0.078),
    cara(1.76, 0.076, 0.09, 0.072), cara(1.79, 0.046, 0.06, 0.05), cara(1.804, 0.006, 0.006, 0.006),
  ]);
  // nariz (cana e ponta), queixo e orelhas em relevo; olhos, sobrancelhas e boca vão pintados na cara
  B.bola([hx + R(0.086), H(1.686), 0], R(0.009), R(0.026), R(0.0085), wc, pele, 0, [0.3, 1, 0]);
  B.bola([hx + R(0.091), H(1.666), 0], R(0.0105), R(0.009), R(0.012), wc, pele);
  [-1, 1].forEach((k) => {
    B.bola([hx - R(0.008), H(1.674), k * R(0.078)], R(0.014), R(0.026), R(0.008), wc, peleEsc); // orelhas
    B.bola([hx - R(0.004), H(1.674), k * R(0.081)], R(0.007), R(0.015), R(0.004), wc, escurecer(C.pele, 0.7));
  });
  // cabelo
  const cabelo = C.cabelo;
  B.tubo([
    cab(1.612, 0.004, 0.004, 0.004, cabelo, -0.06), cab(1.628, 0.028, 0.05, 0.062, cabelo, -0.042), cab(1.67, 0.04, 0.074, 0.081, cabelo, -0.034),
    cab(1.716, 0.079, 0.094, 0.083, cabelo, -0.014), cab(1.762, 0.08, 0.096, 0.077, cabelo), cab(1.796, 0.05, 0.066, 0.055, cabelo), cab(1.813, 0.005, 0.005, 0.005, cabelo),
  ]);
  if (opc.rabo) { // rabo de cavalo
    B.tubo([cab(1.69, 0.004, 0.004, 0.004, cabelo, -0.1), cab(1.675, 0.026, 0.03, 0.028, cabelo, -0.115), cab(1.62, 0.024, 0.028, 0.026, cabelo, -0.128),
      cab(1.565, 0.018, 0.02, 0.02, cabelo, -0.134), cab(1.525, 0.008, 0.009, 0.009, cabelo, -0.13), cab(1.515, 0.002, 0.002, 0.002, cabelo, -0.128)]);
  }
  if (opc.capacete) { // capacete de estrada: casco alongado atrás, rebordo com espessura, aberturas
    const cp = C.capacete, he = (y, f, t, l, cor, x) => Object.assign(cab(y, f, t, l, cor, x == null ? -0.008 : x), { mat: 2 });
    B.tubo([he(1.722, 0.09, 0.104, 0.08, 0x0b0c0e), he(1.708, 0.103, 0.118, 0.09, 0x0b0c0e), he(1.703, 0.113, 0.136, 0.098, cp), he(1.742, 0.117, 0.146, 0.101, cp),
      he(1.782, 0.106, 0.13, 0.094, cp), he(1.812, 0.08, 0.104, 0.073, cp), he(1.832, 0.042, 0.06, 0.042, cp), he(1.84, 0.004, 0.004, 0.004, cp)]);
    const vt = opc.corAberturas == null ? 0x08090b : opc.corAberturas;
    [[0, 1.8335, 0.074], [0.03, 1.8245, 0.068], [-0.03, 1.8245, 0.068], [0.058, 1.803, 0.058], [-0.058, 1.803, 0.058], [0.082, 1.768, 0.046], [-0.082, 1.768, 0.046]].forEach(([z, y, r]) => {
      B.bola([hx - R(0.016), H(y), R(z)], R(0.0085), R(r), R(0.0105), wc, vt, 2, [1, 0.06, 0]);
    });
  } else if (opc.bone) {
    const cb = opc.corBone == null ? C.camisola : opc.corBone;
    B.tubo([cab(1.728, 0.09, 0.103, 0.081, cb), cab(1.768, 0.079, 0.094, 0.076, cb), cab(1.8, 0.05, 0.064, 0.054, cb), cab(1.816, 0.004, 0.004, 0.004, cb)]);
    B.bola([hx + R(0.115), H(1.734), 0], R(0.05), R(0.005), R(0.062), wc, cb, 0);
  }
  if (opc.oculos) B.bola([hx + R(0.08), H(1.7), 0], R(0.013), R(0.02), R(0.071), wc, 0x0d1218, 2);

  // ----- braços -----
  const manga = opc.mangaCurta === false ? 0.895 : 1.262 + (ciclista ? 0 : 0.03); // altura a que a manga acaba
  [['E', 1], ['D', -1]].forEach(([s, k]) => {
    const z = k * zs, br = 'braco' + s, an = 'ante' + s, ma = 'mao' + s;
    const corM = C.camisola, fm = ciclista ? 1 : 1.03;
    const A = ([y, f, t, l, w, dz]) => {
      const vestido = y > manga, g = vestido ? fm : 1;
      return { c: [0, y, z + k * (dz || 0)], f: f * km * g, t: t * km * g, l: l * km * g, w, cor: vestido ? (ciclista && y < manga + 0.008 ? C.acento : corM) : pele, mat: vestido ? 3 : 0 };
    };
    B.tubo(comBainha([
      [1.494, 0.008, 0.008, 0.008, { peito: 0.6, [br]: 0.4 }, -0.03], [1.482, 0.036, 0.036, 0.03, { peito: 0.5, [br]: 0.5 }, -0.016],
      [1.452, 0.05, 0.05, 0.044, { peito: 0.3, [br]: 0.7 }, -0.004], [1.40, 0.053, 0.052, 0.046, { [br]: 1 }], [1.33, 0.05, 0.048, 0.044, { [br]: 1 }],
      [1.25, 0.045, 0.045, 0.041, { [br]: 1 }], [1.19, 0.04, 0.04, 0.037, { [br]: 1 }], [1.158, 0.036, 0.038, 0.035, { [br]: 0.75, [an]: 0.25 }], [1.14, 0.035, 0.039, 0.035, { [br]: 0.5, [an]: 0.5 }],
      [1.12, 0.037, 0.038, 0.036, { [br]: 0.25, [an]: 0.75 }], [1.07, 0.042, 0.04, 0.039, { [an]: 1 }], [0.99, 0.036, 0.035, 0.034, { [an]: 1 }],
      [0.92, 0.027, 0.026, 0.028, { [an]: 1 }], [0.868, 0.024, 0.023, 0.022, { [an]: 0.7, [ma]: 0.3 }],
    ], manga).map(A));
    // mão: palma larga e fina, com a luva curta do ciclista
    const corMao = ciclista ? C.luva : pele;
    const Mo = (y, f, t, l, cor) => ({ c: [0, y, z], f: f * km, t: t * km, l: l * km, w: { [ma]: 1 }, cor: cor == null ? corMao : cor });
    B.tubo([{ c: [0, 0.872, z], f: 0.024 * km, t: 0.023 * km, l: 0.021 * km, w: { [an]: 0.6, [ma]: 0.4 }, cor: corMao }, Mo(0.85, 0.027, 0.025, 0.017),
      Mo(0.822, 0.036, 0.033, 0.016), Mo(0.79, 0.04, 0.035, 0.017), Mo(0.772, 0.038, 0.033, 0.016, pele), Mo(0.745, 0.033, 0.028, 0.015, pele), Mo(0.715, 0.02, 0.018, 0.011, pele), Mo(0.704, 0.003, 0.003, 0.003, pele)]);
    B.bola([0.03 * km, 0.815, z - k * 0.012], 0.012 * km, 0.03, 0.011 * km, { [ma]: 1 }, ciclista ? C.luva : pele, 0, [0.5, -1, 0]); // polegar
  });

  // ----- pernas -----
  const fimCalcao = ciclista ? 0.585 : (opc.calcoes || 0), topoMeia = ciclista ? 0.215 : 0.15;
  [['E', 1], ['D', -1]].forEach(([s, k]) => {
    const z = k * zq, cx = 'coxa' + s, pn = 'perna' + s, pe = 'pe' + s;
    const Lg = ([y, f, t, l, w]) => {
      const vestido = fimCalcao ? y > fimCalcao : true, g = vestido && !ciclista ? (y < 0.5 ? 1.32 : 1.14) : 1;
      let cor = vestido ? C.calcas : pele;
      if (ciclista && vestido && y < fimCalcao + 0.008) cor = C.acento;
      if (!vestido && y <= topoMeia) cor = C.meia;
      return { c: [0, y, z], f: f * km * g, t: t * km * g, l: l * km * g, w, cor, mat: vestido || (!ciclista && y <= topoMeia) || (ciclista && !vestido && y <= topoMeia) ? 3 : 0 };
    };
    B.tubo(comBainha(comBainha([
      [1.03, 0.012, 0.012, 0.012, { bacia: 1 }], [0.992, 0.068, 0.082, 0.068, { bacia: 0.7, [cx]: 0.3 }], [0.93, 0.088, 0.094, 0.082, { bacia: 0.35, [cx]: 0.65 }],
      [0.87, 0.09, 0.09, 0.084, { [cx]: 1 }], [0.78, 0.084, 0.083, 0.078, { [cx]: 1 }], [0.68, 0.072, 0.07, 0.067, { [cx]: 1 }], [0.61, 0.061, 0.059, 0.057, { [cx]: 1 }],
      [0.555, 0.055, 0.052, 0.052, { [cx]: 0.75, [pn]: 0.25 }], [0.52, 0.056, 0.05, 0.052, { [cx]: 0.5, [pn]: 0.5 }], [0.485, 0.05, 0.05, 0.05, { [cx]: 0.25, [pn]: 0.75 }],
      [0.43, 0.044, 0.058, 0.052, { [pn]: 1 }], [0.36, 0.042, 0.062, 0.053, { [pn]: 1 }], [0.27, 0.038, 0.05, 0.043, { [pn]: 1 }],
      [0.18, 0.033, 0.037, 0.034, { [pn]: 1 }], [0.12, 0.03, 0.032, 0.03, { [pn]: 1 }], [0.085, 0.03, 0.033, 0.031, { [pn]: 0.6, [pe]: 0.4 }], [0.055, 0.03, 0.034, 0.032, { [pe]: 1 }],
    ], fimCalcao), fimCalcao ? topoMeia : 0).map(Lg));
    // sapato: sola plana, calcanhar, peito do pé e biqueira
    const w = { [pe]: 1 }, ms = ciclista ? 2 : 0;
    const S = (x, baixo, cima, l) => ({ c: [x, 0.05, z], a: [1, 0, 0], f: baixo, t: cima, l, w, cor: C.sapato, mat: ms });
    B.tubo([S(-0.078, 0.004, 0.004, 0.004), S(-0.066, 0.04, 0.034, 0.028), S(-0.03, 0.05, 0.058, 0.037), S(0.02, 0.05, 0.056, 0.041), S(0.07, 0.05, 0.038, 0.046),
      S(0.12, 0.05, 0.026, 0.047), S(0.165, 0.05, 0.018, 0.041), S(0.195, 0.04, 0.012, 0.029), S(0.206, 0.004, 0.004, 0.004)],
    { yMin: 0.004, corDe: (p) => (p.y < 0.019 ? C.sola : p.y > 0.066 && p.x > 0.0 && p.x < 0.11 && Math.abs(p.z - z) < 0.02 ? escurecer(C.sapato, 0.45) : C.sapato) });
  });

  // ----- malha com esqueleto -----
  const geo = B.geometria();
  const base = opc.simples ? (o) => new THREE.MeshLambertMaterial(o) : (o) => new THREE.MeshStandardMaterial(o);
  const fosco = opc.simples ? {} : { roughness: 0.74, metalness: 0, envMapIntensity: 0.35 };
  const tecido = texturaTecido();
  const mats = [
    base(Object.assign({ vertexColors: true }, opc.simples ? {} : { roughness: 0.62, metalness: 0, envMapIntensity: 0.35 })),
    base(Object.assign({ color: 0xffffff, map: opc.mapaCamisola || null }, fosco, opc.simples ? {} : { bumpMap: tecido, bumpScale: 0.6, roughness: 0.82 })),
    base(Object.assign({ vertexColors: true }, opc.simples ? {} : { roughness: 0.32, metalness: 0.08, envMapIntensity: 0.7 })),
    base(Object.assign({ vertexColors: true, map: tecido }, fosco, opc.simples ? {} : { bumpMap: tecido, bumpScale: 0.9, roughness: 0.86 })),
    base(Object.assign({ color: 0xffffff, map: texturaCara(C.pele, C.cabelo, { mulher, crianca: !!opc.crianca }) }, opc.simples ? {} : { roughness: 0.6, metalness: 0, envMapIntensity: 0.35 })),
  ];
  if (opc.mapaCamisola) opc.mapaCamisola.wrapS = THREE.RepeatWrapping;
  const malha = new THREE.SkinnedMesh(geo, mats);
  malha.frustumCulled = false;
  malha.castShadow = !!opc.sombras;
  const ossos = {}, lista = [], compr = {};
  const va = new THREE.Vector3(), vb = new THREE.Vector3();
  nomes.forEach((n) => {
    const o = new THREE.Bone(); o.name = n;
    compr[n] = orientar(o.quaternion, va.fromArray(P[n][0]), vb.fromArray(P[n][1]));
    o.position.copy(va);
    malha.add(o); ossos[n] = o; lista.push(o);
  });
  malha.updateMatrixWorld(true);
  malha.bind(new THREE.Skeleton(lista));
  // põe um osso entre dois pontos (no espaço da figura); o comprimento estica a pele o que for preciso
  function pose(nome, a, b, zRef, semEsticar) {
    const o = ossos[nome];
    const len = orientar(o.quaternion, a, b, zRef);
    o.position.copy(a);
    o.scale.y = semEsticar ? 1 : len / compr[nome];
  }
  return { malha, pose, ossos, P, compr };
}
