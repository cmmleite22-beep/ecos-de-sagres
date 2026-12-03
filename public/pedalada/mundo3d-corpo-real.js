// Pedalada — corpos realistas dos ciclistas (homem, mulher, criança).
// A malha vem de tools/pedalada-corpos/gerar.py (malha base do MakeHuman, CC0) e tem os mesmos 17 ossos
// que mundo3d-corpo.js usa, por isso a animação da bicicleta (pose de cada osso entre dois pontos) é a mesma.
// O equipamento (camisola, calções, luvas, sapatos) é pintado sobre a pele a partir das máscaras de pintar.py,
// com as cores de cada ciclista; jogadores e bots usam exatamente a mesma malha e as mesmas texturas.
import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3(), _x = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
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

const TIPOS = ['homem', 'mulher', 'crianca', 'menina'];
const dados = {};        // tipo -> { meta, geo, olhoGeo }
const imagens = {};      // nome -> HTMLImageElement (máscaras e mapas de relevo)
let promessa = null;

function carregarImagem(src) {
  return new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = falha; i.src = src; });
}

function geometria(bin, B, nv) {
  const f32 = (k) => new Float32Array(bin, B[k][0], B[k][1] / 4), u8 = (k) => new Uint8Array(bin, B[k][0], B[k][1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(f32('pos'), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(f32('nor'), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(f32('uv'), 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(u8('si')), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(u8('sw'), (x) => x / 255), 4));
  geo.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(bin, B.tri[0], B.tri[1] / 2) : new Uint32Array(bin, B.tri[0], B.tri[1] / 4), 1));
  geo.computeBoundingSphere();
  const og = new THREE.BufferGeometry();
  og.setAttribute('position', new THREE.BufferAttribute(f32('olhoPos'), 3));
  og.setAttribute('uv', new THREE.BufferAttribute(f32('olhoUv'), 2));
  og.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, B.olhoTri[0], B.olhoTri[1] / 2), 1));
  og.computeVertexNormals();
  return { geo, og };
}
let soLeve = false;
// pele da cabeça (posição e normal em repouso), para colar as tiras do capacete; também acha orelha e queixo
function peleCabeca(D) {
  if (D.pele) return D.pele;
  const g = D.geo || D.geoLeve, P = g.attributes.position.array, N = g.attributes.normal.array, cb = D.meta.cabeca;
  const p = [], n = [];
  let queixo = null, orelha = -1e9;
  for (let k = 0; k < P.length; k += 3) {
    const x = P[k], y = P[k + 1], z = P[k + 2];
    if (y < cb.olho[1] - 0.17 || y > cb.olho[1] + 0.03 || x < cb.tras - 0.02 || x > cb.testa + 0.03 || Math.abs(z) > cb.larg + 0.02) continue;
    p.push(x, y, z); n.push(N[k], N[k + 1], N[k + 2]);
    // queixo: o ponto mais à frente perto do plano do meio e abaixo da boca
    if (Math.abs(z) < 0.008 && y < cb.olho[1] - 0.07 && y > cb.olho[1] - 0.14 && (!queixo || x - 0.6 * (queixo[1] - y) > queixo[0] - 0) && N[k + 1] < 0.2) { if (!queixo || x > queixo[0] - 0.004 && y < queixo[1]) queixo = [x, y]; }
    // orelha: o ponto mais saliente para o lado à altura dos olhos
    if (Math.abs(y - (cb.olho[1] - 0.02)) < 0.012 && Math.abs(z) > orelha) { orelha = Math.abs(z); D._orelhaX = x; }
  }
  D.pele = { p: Float32Array.from(p), n: Float32Array.from(n), queixo: queixo || [cb.testa - 0.03, cb.olho[1] - 0.105], orelha: D._orelhaX != null ? D._orelhaX : (cb.testa + cb.tras) / 2 };
  return D.pele;
}
// opc.soLeve: só a versão reduzida dos corpos (Chromecast e modo leve: menos de um terço dos dados)
export function carregarCorpos(opc) {
  if (promessa) return promessa;
  opc = opc || {};
  soLeve = !!opc.soLeve;
  const base = opc.base || new URL('corpos/', import.meta.url).href;
  const buscar = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r; });
  promessa = Promise.all(TIPOS.map(async (t) => {
    const [meta, leve, cheia] = await Promise.all([buscar(base + t + '.json').then((r) => r.json()), buscar(base + t + '-leve.bin').then((r) => r.arrayBuffer()),
      soLeve ? null : buscar(base + t + '.bin').then((r) => r.arrayBuffer())]);
    const L = geometria(leve, meta.leve.bin, meta.leve.nv), C = cheia ? geometria(cheia, meta.bin, meta.nv) : null;
    dados[t] = { meta, geo: C ? C.geo : L.geo, geoLeve: L.geo, olhoGeo: (C || L).og };
    // máscaras do equipamento, pele, relevo e caixa do número
    await Promise.all(['mascara', 'relevo', 'pele', 'numero'].map(async (n) => { imagens[t + '-' + n] = await carregarImagem(base + t + '-' + n + '.webp'); }));
  }).concat([carregarImagem(base + 'olho.webp').then((i) => { imagens.olho = i; })]));
  return promessa;
}
export const corposProntos = () => TIPOS.every((t) => dados[t]);

// ---------- textura de cor de cada ciclista ----------
// mascara.webp: R = camisola, G = calções, B = acessórios; o valor é o código do desenho (ver tools/pedalada-corpos/pintar.py)
// pele.webp: multiplica a cor da pele (lábios, sombras); relevo.webp: R relevo, G rugosidade, B cabelo, sobrancelhas e barba
// numero.webp: para cada texel da caixa das costas, R e G dizem que ponto do número lhe corresponde
const _pix = new Map();
function pixeis(nome, S) {
  const k = nome + '|' + S;
  if (_pix.has(k)) return _pix.get(k);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = !/mascara|numero/.test(nome); // os códigos das máscaras não se podem misturar
  g.drawImage(imagens[nome], 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data;
  _pix.set(k, d);
  return d;
}
const rgb = (c) => { const x = new THREE.Color(c); return [Math.round(x.r * 255), Math.round(x.g * 255), Math.round(x.b * 255)]; };
// THREE.Color guarda em linear: para pintar num canvas quer-se o valor sRGB
const srgb = (c) => { const x = new THREE.Color(c), h = x.getHex(THREE.SRGBColorSpace); return [h >> 16, (h >> 8) & 255, h & 255]; };
const _tex = new Map();
function texturaCor(tipo, C, Sfinal) {
  const chave = [tipo, C.pele, C.cabelo, C.camisola, C.camisola2, C.acento, C.calcoes, C.luva, C.sapato, C.meia, C.numero, Sfinal].join('|');
  if (_tex.has(chave)) return _tex.get(chave);
  // pinta-se ao dobro da resolução e reduz-se no fim: as bainhas ficam com contorno suave
  const S = Math.min(2048, Sfinal * 2);
  let cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const out = g.createImageData(S, S), O = out.data;
  const M = pixeis(tipo + '-mascara', S), P = pixeis(tipo + '-pele', S), N = pixeis(tipo + '-numero', S), Rl = pixeis(tipo + '-relevo', S);
  const cPele = srgb(C.pele), cCab = srgb(C.cabelo), cCam = srgb(C.camisola), cCam2 = srgb(C.camisola2), cAc = srgb(C.acento), cCal = srgb(C.calcoes);
  const cLuva = srgb(C.luva), cSap = srgb(C.sapato), cMeia = srgb(C.meia), preto = [20, 21, 24];
  // número: desenha-se num canvas pequeno e lê-se por cada texel da caixa das costas
  const nc = document.createElement('canvas'); nc.width = 128; nc.height = 96;
  const ng = nc.getContext('2d', { willReadFrequently: true });
  ng.fillStyle = '#000'; ng.fillRect(0, 0, 128, 96); ng.fillStyle = '#fff';
  ng.font = '900 84px system-ui, "Arial Black", sans-serif'; ng.textAlign = 'center'; ng.textBaseline = 'middle';
  ng.fillText(String(C.numero), 64, 52);
  const ND = ng.getImageData(0, 0, 128, 96).data;
  const cNum = (cCam2[0] + cCam2[1] + cCam2[2]) > 380 ? [24, 25, 30] : [245, 245, 245]; // o número lê-se sobre a faixa
  for (let i = 0; i < O.length; i += 4) {
    const a = Rl[i + 2] / 255;
    let r = cPele[0] * P[i] / 255, gg = cPele[1] * P[i + 1] / 255, b = cPele[2] * P[i + 2] / 255;
    if (a > 0.02) { const k = 0.75 + 0.25 * P[i] / 255; r += (cCab[0] * k - r) * a; gg += (cCab[1] * k - gg) * a; b += (cCab[2] * k - b) * a; }
    const mr = M[i], mg = M[i + 1], mb = M[i + 2];
    let c = null;
    if (mr > 40) c = mr > 212 ? cCam : mr > 127 ? cCam2 : cAc;
    else if (mg > 40) c = mg > 190 ? cCal : cAc;
    else if (mb > 35) c = mb > 227 ? cSap : mb > 170 ? cLuva : mb > 105 ? cMeia : preto;
    if (c) { const k = Math.min(1.06, P[i] / 238); r = c[0] * k; gg = c[1] * k; b = c[2] * k; }
    if (N[i + 2] > 127 && mr > 127) {
      const nx = Math.min(127, (N[i] / 255 * 128) | 0), ny = Math.min(95, (N[i + 1] / 255 * 96) | 0), t = ND[(ny * 128 + nx) * 4] / 255;
      r += (cNum[0] - r) * t; gg += (cNum[1] - gg) * t; b += (cNum[2] - b) * t;
    }
    O[i] = r; O[i + 1] = gg; O[i + 2] = b; O[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  if (S !== Sfinal) { const p = document.createElement('canvas'); p.width = p.height = Sfinal; const pg = p.getContext('2d'); pg.imageSmoothingQuality = 'high'; pg.drawImage(cv, 0, 0, Sfinal, Sfinal); cv = p; }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  _tex.set(chave, t);
  return t;
}
const _fixas = new Map();
function texturaFixa(nome, cor) {
  if (_fixas.has(nome)) return _fixas.get(nome);
  const t = new THREE.Texture(imagens[nome]); t.needsUpdate = true; t.anisotropy = 4;
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  _fixas.set(nome, t);
  return t;
}

// ---------- capacete, óculos e rabo de cavalo (à medida da cabeça de cada corpo) ----------
// Tudo em coordenadas da figura em descanso (de pé, virada para +x); depois passa para o osso da cabeça.
// entradas de ar do capacete, em (volta th, altura v): devolve [buraco, rebordo, nervura]
const ENTRADAS = [[-0.28, 0.62, 0.15, 0.5], [0.28, 0.62, 0.15, 0.5], [-0.78, 0.56, 0.13, 0.34], [0.78, 0.56, 0.13, 0.34], [-1.22, 0.5, 0.1, 0.2], [1.22, 0.5, 0.1, 0.2],
  [-0.3, -0.62, 0.13, 0.36], [0.3, -0.62, 0.13, 0.36], [-0.82, -0.5, 0.11, 0.26], [0.82, -0.5, 0.11, 0.26], [0, -0.92, 0.09, 0.14]];
const ssC = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function aberturasCapacete(th, v, d0, d1) {
  const cs = Math.cos(th), sn = Math.sin(th);
  const base = -0.07 + 0.21 * Math.max(0, cs) ** 2 + 0.05 * Math.abs(sn) ** 3 - 0.17 * Math.max(0, -cs) ** 2;
  const el = base + (Math.PI / 2 - base) * v, ce = Math.cos(el);
  const X = ce * cs, Y = Math.sin(el), Z = ce * sn;
  const ta = Math.atan2(Z, Y), lb = Math.asin(Math.max(-1, Math.min(1, X)));
  let buraco = 0, labio = 0;
  if (v > 0.12 && v < 0.995) for (const [ak, bk, w, h] of ENTRADAS) {
    const t = Math.max(0, 1 - Math.abs(lb - bk) / h);
    const ww = w * (0.55 + 0.45 * Math.sqrt(t));
    const d = Math.pow(Math.pow(Math.abs(ta - ak) / ww, 4) + Math.pow(Math.abs(lb - bk) / h, 4), 0.25);
    buraco = Math.max(buraco, ssC(d0, d1, d));
    labio = Math.max(labio, Math.exp(-(((d - 1.12) / 0.1) ** 2)));
  }
  labio *= 1 - buraco;
  const nervura = Math.exp(-((ta / 0.05) ** 2)) * ssC(0.25, 0.6, v) * (1 - buraco);
  return [buraco, labio, nervura];
}
// textura partilhada por todos os capacetes: entradas escuras de contorno nítido, rebordo claro e relevo
let texCapacete = null;
function texturaCapacete() {
  if (texCapacete) return texCapacete;
  const W = 1024, H = 384, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx2 = cv.getContext('2d'), img = cx2.createImageData(W, H), d = img.data;
  const cvB = document.createElement('canvas'); cvB.width = W; cvB.height = H;
  const cxB = cvB.getContext('2d'), imgB = cxB.createImageData(W, H), dB = imgB.data;
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H;
    for (let x = 0; x < W; x++) {
      const [b, l, n] = aberturasCapacete((x + 0.5) / W * Math.PI * 2, v, 1.0, 0.94);
      // fundo da entrada: forro de esferovite escuro; à volta, um fio mais claro (rebordo da casca)
      const k = (1 - b) * (1 + 0.1 * l) + b * 0.1, o = (y * W + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = Math.min(255, k * 232); d[o + 3] = 255;
      const r = Math.max(0, Math.min(255, 150 - b * 140 + l * 70 + n * 50));
      dB[o] = dB[o + 1] = dB[o + 2] = r; dB[o + 3] = 255;
    }
  }
  // canto branco para as tiras e o regulador
  cx2.putImageData(img, 0, 0); cxB.putImageData(imgB, 0, 0);
  cx2.fillStyle = '#e8e8e8'; cx2.fillRect(W - 4, 0, 4, 4);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(cvB); bump.anisotropy = 4;
  texCapacete = { map, bump };
  return texCapacete;
}
function geoCapacete(cb, corCasco, corAro, crianca, fino, pele) {
  // capacete de estrada: casca de superquádrica (menos redonda, topo mais plano), cauda afilada atrás,
  // duas filas de entradas de ar fundas (vê-se o forro escuro) com rebordos salientes, aro inferior
  // de outra cor, regulador atrás e tiras até ao queixo
  const cx = (cb.testa + cb.tras) / 2 - 0.004, cy = cb.olho[1] + 0.036, folga = 0.022;
  const rx = (cb.testa - cb.tras) / 2 + folga, ry = cb.topo - cy + folga + 0.002, rz = cb.larg + folga + 0.006;
  const nu = fino ? 168 : 84, nv = fino ? 60 : 30, pos = [], cor = [], idx = [];
  const cCasco = new THREE.Color(corCasco), cAro = new THREE.Color(corAro), cForro = new THREE.Color(0x15171b), cPreto = new THREE.Color(0x0b0c0e), c = new THREE.Color();
  const pw = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);
  for (let j = 0; j <= nv; j++) {
    const v = j / nv; // 0 = rebordo, 1 = topo
    for (let i = 0; i <= nu; i++) {
      const th = (i / nu) * Math.PI * 2; // 0 = frente
      const cs = Math.cos(th), sn = Math.sin(th);
      const base = -0.07 + 0.21 * Math.max(0, cs) ** 2 + 0.05 * Math.abs(sn) ** 3 - 0.17 * Math.max(0, -cs) ** 2;
      const el = base + (Math.PI / 2 - base) * v;
      const ce = Math.cos(el), se = Math.sin(el);
      const [buraco, labio, nervura] = aberturasCapacete(th, v, 1.16, 0.6);
      // cauda afilada e ligeiro "spoiler" atrás
      const tras = Math.max(0, -cs);
      const cauda = 1 + (crianca ? 0.05 : 0.12) * tras ** 2 * (1 - 0.55 * v) + (crianca ? 0 : 0.05) * Math.max(0, (tras - 0.75) / 0.25) ** 2 * Math.exp(-(((v - 0.22) / 0.14) ** 2));
      const prof = 1 - 0.085 * buraco + 0.01 * labio + 0.01 * nervura;
      const ceE = pw(ce, 0.82), seE = pw(se, 0.9), csE = pw(cs, 0.9), snE = pw(sn, 0.8);
      pos.push(cx + rx * cauda * ceE * csE * prof, cy + ry * seE * prof, rz * ceE * snE * prof);
      if (v < 0.03) c.copy(cPreto);
      else if (v < 0.11) c.copy(cAro);
      else c.copy(cCasco);
      cor.push(c.r, c.g, c.b);
    }
  }
  const fila = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * fila + i, b = a + 1, d = a + fila, e = d + 1; idx.push(a, d, b, b, d, e); }
  // forro interior escuro, para o capacete ter espessura no rebordo
  const n0 = pos.length / 3;
  for (let i = 0; i <= nu; i++) { const k = i * 3; pos.push(cx + (pos[k] - cx) * 0.88, pos[k + 1] + 0.005, pos[k + 2] * 0.88); cor.push(cForro.r, cForro.g, cForro.b); }
  for (let i = 0; i < nu; i++) idx.push(i, i + 1, n0 + i, i + 1, n0 + i + 1, n0 + i);
  const pp = (p, cc) => { pos.push(p[0], p[1], p[2]); cor.push(cc.r, cc.g, cc.b); return pos.length / 3 - 1; };
  // regulador atrás, por baixo do aro
  {
    const x0 = cb.tras - 0.014, y0 = cb.olho[1] - 0.012, lw = crianca ? 0.022 : 0.028, lh = 0.011, fx = 0.012;
    const q = [[x0, y0 + lh, -lw], [x0, y0 + lh, lw], [x0, y0 - lh, lw], [x0, y0 - lh, -lw]].map((p) => pp(p, cPreto));
    const qf = [[x0 + fx, y0 + lh, -lw], [x0 + fx, y0 + lh, lw], [x0 + fx, y0 - lh, lw], [x0 + fx, y0 - lh, -lw]].map((p) => pp(p, cPreto));
    idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    for (let k = 0; k < 4; k++) { const a = q[k], b2 = q[(k + 1) % 4], a2 = qf[k], b3 = qf[(k + 1) % 4]; idx.push(a, a2, b2, b2, a2, b3); }
    // botão redondo
    const r = 0.009, n = 12, cc = pp([x0 - 0.006, y0, 0], new THREE.Color(0x2a2d33));
    const anel = []; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; anel.push(pp([x0 - 0.001, y0 + Math.cos(a) * r, Math.sin(a) * r], new THREE.Color(0x2a2d33))); }
    for (let k = 0; k < n; k++) idx.push(cc, anel[(k + 1) % n], anel[k]);
  }
  // tiras: da frente e de trás do aro juntam-se por baixo da orelha e seguem até ao queixo, coladas à pele
  if (pele) {
    const larg = 0.0075, P0 = new THREE.Vector3(), out = new THREE.Vector3();
    const colar = (x, y, z, folgaPele) => {
      let m = -1, dm = 1e9; const P = pele.p;
      for (let k = 0; k < P.length; k += 3) { const d = (P[k] - x) ** 2 + (P[k + 1] - y) ** 2 + (P[k + 2] - z) ** 2; if (d < dm) { dm = d; m = k; } }
      const nx = pele.n[m], ny = pele.n[m + 1], nz = pele.n[m + 2], h = (x - P[m]) * nx + (y - P[m + 1]) * ny + (z - P[m + 2]) * nz;
      return out.set(x + nx * (folgaPele - h), y + ny * (folgaPele - h), z + nz * (folgaPele - h)).clone();
    };
    const fita = (ctrl, folgaPele) => {
      const curva = new THREE.CatmullRomCurve3(ctrl.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const vs = [], ns = [];
      for (let k = 0; k <= 14; k++) { const q = curva.getPoint(k / 14); vs.push(k === 0 ? q : colar(q.x, q.y, q.z, folgaPele)); }
      for (let r = 0; r < 3; r++) for (let k = 1; k < vs.length - 1; k++) vs[k].lerp(vs[k - 1].clone().add(vs[k + 1]).multiplyScalar(0.5), 0.5);
      const ids = [];
      vs.forEach((p, k) => {
        const seg = vs[Math.min(k + 1, vs.length - 1)].clone().sub(vs[Math.max(k - 1, 0)]).normalize();
        const nn = P0.set(p.x - cx, p.y - (cb.olho[1] - 0.04), p.z).normalize();
        const w = new THREE.Vector3().crossVectors(seg, nn).normalize().multiplyScalar(larg / 2);
        ids.push(pp([p.x + w.x, p.y + w.y, p.z + w.z], cPreto), pp([p.x - w.x, p.y - w.y, p.z - w.z], cPreto));
      });
      for (let k = 0; k < vs.length - 1; k++) { const a = ids[k * 2], b2 = ids[k * 2 + 1], d = ids[k * 2 + 2], e = ids[k * 2 + 3]; idx.push(a, d, b2, b2, d, e); }
    };
    const yo = cb.olho[1] - 0.055, xo = pele.orelha;
    const yq = pele.queixo[1] - 0.004, xq = pele.queixo[0] - 0.022;
    [-1, 1].forEach((s) => {
      const zl = s * cb.larg;
      fita([[xo + 0.034, cb.olho[1] + 0.022, s * (cb.larg + 0.01)], [xo + 0.024, cb.olho[1] - 0.02, zl], [xo + 0.004, yo, zl]], 0.004);
      fita([[xo - 0.04, cb.olho[1] + 0.012, s * (cb.larg + 0.006)], [xo - 0.026, cb.olho[1] - 0.025, zl], [xo + 0.004, yo, zl]], 0.004);
      fita([[xo + 0.004, yo, zl], [xo + 0.02, yo - 0.03, s * cb.larg * 0.85], [xq - 0.02, yq + 0.006, s * cb.larg * 0.5], [xq, yq, s * 0.006]], 0.005);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  // uv: (volta, altura) da casca; as outras peças ficam num canto branco da textura
  const uv = new Float32Array(pos.length / 3 * 2).fill(0.999);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = (j * fila + i) * 2; uv[k] = i / nu; uv[k + 1] = j / nv; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function geoOculos(cb) {
  // lente única curva à volta da cara, mais alta ao centro de cada olho, com hastes até às orelhas
  const ex = cb.olho[0], ey = cb.olho[1], ez = cb.olhoZ, rz = cb.larg + 0.004, pos = [], idx = [];
  const n = 28, m = 6, cxC = ex - rz * 0.62 + 0.012;
  for (let i = 0; i <= n; i++) {
    const u = i / n * 2 - 1, th = u * 1.02;
    const z = Math.sin(th) * rz, x = cxC + Math.cos(th) * rz * 0.78;
    const alt = 0.021 * (0.55 + 0.45 * Math.exp(-(((Math.abs(z) - ez) / 0.022) ** 2))) * (1 - 0.35 * Math.abs(u) ** 6);
    const nariz = 0.007 * Math.exp(-((z / 0.008) ** 2));
    for (let j = 0; j <= m; j++) { const v = j / m; pos.push(x + 0.004 * Math.sin(v * Math.PI), ey + 0.016 - v * (alt * 2 - nariz) + 0.002, z); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + 1, d = a + m + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
  // hastes
  [-1, 1].forEach((k) => {
    const b0 = pos.length / 3, th = 1.02, z = Math.sin(th) * rz * k, x = cxC + Math.cos(th) * rz * 0.78, xo = ex - 0.1;
    pos.push(x, ey + 0.012, z, x, ey + 0.003, z, xo, ey + 0.016, k * (cb.larg + 0.003), xo, ey + 0.009, k * (cb.larg + 0.003));
    idx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function geoRabo(cb) {
  // sai por baixo do capacete, atrás, e cai até aos ombros
  const y0 = cb.olho[1] - 0.012;
  const pts = [[cb.tras + 0.02, y0 + 0.01], [cb.tras - 0.018, y0 - 0.004], [cb.tras - 0.04, y0 - 0.05], [cb.tras - 0.046, y0 - 0.115], [cb.tras - 0.036, y0 - 0.18], [cb.tras - 0.028, y0 - 0.215]];
  const raios = [0.012, 0.021, 0.026, 0.023, 0.015, 0.003];
  const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], 0)));
  const n = 16, r = 10, pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curva.getPoint(t), tg = curva.getTangent(t), nx = new THREE.Vector3(-tg.y, tg.x, 0);
    const f = t * (raios.length - 1), k = Math.min(raios.length - 2, Math.floor(f)), rr = raios[k] + (raios[k + 1] - raios[k]) * (f - k);
    for (let j = 0; j <= r; j++) { const a = j / r * Math.PI * 2; pos.push(p.x + nx.x * Math.cos(a) * rr, p.y + nx.y * Math.cos(a) * rr, Math.sin(a) * rr * 1.15); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < r; j++) { const a = i * (r + 1) + j, b = a + 1, d = a + r + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// opc: { tipo: 'homem' | 'mulher' | 'crianca' | 'menina', cores, simples, sombras, numero, rabo, oculos, res }
export function criarCorpoReal(opc) {
  opc = opc || {};
  const tipo = dados[opc.tipo] ? opc.tipo : 'homem';
  const D = dados[tipo];
  if (!D) throw new Error('corpos ainda não carregados');
  const crianca = tipo === 'crianca' || tipo === 'menina';
  const C = Object.assign({ pele: 0xe0ac8a, cabelo: 0x3a2a1c, camisola: 0xe63946, camisola2: 0xfafafa, acento: 0xffb347, calcoes: 0x15171c, luva: 0x16171a, sapato: 0xf2f2f2, meia: 0xf4f4f4, capacete: 0x1c1e23, numero: opc.numero || 8 }, opc.cores || {});
  Object.keys(C).forEach((k) => { if (C[k] == null) delete C[k]; });
  const C2 = Object.assign({ sapato: 0xf2f2f2, meia: 0xf4f4f4 }, C);
  // textura: 1024 para quem joga, 512 para os bots e no modo leve (pinta-se ao dobro e reduz-se)
  const S = opc.res || (opc.simples || soLeve ? 512 : opc.rico ? 1024 : 512);
  const map = texturaCor(tipo, C2, S);
  const rel = texturaFixa(tipo + '-relevo');
  const mat = opc.simples
    ? new THREE.MeshLambertMaterial({ map })
    : new THREE.MeshStandardMaterial({ map, roughness: 1, roughnessMap: rel, metalness: 0, bumpMap: rel, bumpScale: 2.2, envMapIntensity: 0.55 });
  const malha = new THREE.SkinnedMesh(opc.leve || soLeve ? D.geoLeve : D.geo, mat);
  malha.frustumCulled = false;
  malha.castShadow = !!opc.sombras;
  const P = D.meta.ossos, nomes = D.meta.nomes;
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
  // peças presas à cabeça: olhos, capacete, óculos e rabo de cavalo (a geometria passa para o espaço do osso)
  const cab = ossos.cabeca, paraOsso = new THREE.Matrix4().copy(cab.matrixWorld).invert().multiply(malha.matrixWorld);
  const naCabeca = (geo, m) => { const x = new THREE.Mesh(geo.clone().applyMatrix4(paraOsso), m); x.castShadow = !!opc.sombras; x.frustumCulled = false; cab.add(x); return x; };
  const M = (o) => (opc.simples ? new THREE.MeshLambertMaterial({ color: o.color != null ? o.color : 0xffffff, vertexColors: !!o.vertexColors, map: o.map || null, side: o.side || THREE.FrontSide }) : new THREE.MeshStandardMaterial(o));
  naCabeca(D.olhoGeo, M({ map: texturaFixa('olho', true), roughness: 0.12, metalness: 0, envMapIntensity: 1 }));
  const cb = D.meta.cabeca;
  const corAro = new THREE.Color(C.capacete).multiplyScalar(0.32);
  // acabamento mate (pedido da pessoa): pouco brilho, sem reflexo metálico
  const tc = texturaCapacete();
  naCabeca(geoCapacete(cb, C.capacete, corAro, crianca, !!opc.rico && !soLeve, opc.simples ? null : peleCabeca(D)), M({ vertexColors: true, map: tc.map, bumpMap: tc.bump, bumpScale: 1.2, roughness: 0.62, metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide }));
  if (opc.oculos !== false && !crianca) naCabeca(geoOculos(cb), M({ color: 0x0b0f14, roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6, side: THREE.DoubleSide }));
  if (opc.rabo) naCabeca(geoRabo(cb), M({ color: new THREE.Color(C.cabelo).multiplyScalar(0.9), roughness: 0.55, metalness: 0 }));
  function pose(nome, a, b, zRef, semEsticar) {
    const o = ossos[nome];
    const len = orientar(o.quaternion, a, b, zRef);
    o.position.copy(a);
    o.scale.y = semEsticar ? 1 : len / compr[nome];
  }
  // detalhe: a malha reduzida tem os mesmos ossos, por isso troca-se a geometria sem mexer no esqueleto
  let leveAgora = malha.geometry === D.geoLeve;
  function detalhe(leve) { leve = leve || soLeve; if (leve !== leveAgora) { leveAgora = leve; malha.geometry = leve ? D.geoLeve : D.geo; } }
  return { malha, pose, ossos, P, compr, meta: D.meta, cores: C, detalhe };
}
