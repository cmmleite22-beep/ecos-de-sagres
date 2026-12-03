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

export function carregarCorpos(base) {
  if (promessa) return promessa;
  base = base || new URL('corpos/', import.meta.url).href;
  promessa = Promise.all(TIPOS.map(async (t) => {
    const [meta, bin] = await Promise.all([fetch(base + t + '.json').then((r) => r.json()), fetch(base + t + '.bin').then((r) => r.arrayBuffer())]);
    const B = meta.bin, f32 = (k) => new Float32Array(bin, B[k][0], B[k][1] / 4), u8 = (k) => new Uint8Array(bin, B[k][0], B[k][1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(f32('pos'), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(f32('nor'), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(f32('uv'), 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(u8('si')), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(u8('sw'), (x) => x / 255), 4));
    geo.setIndex(new THREE.BufferAttribute(meta.nv < 65536 ? new Uint16Array(bin, B.tri[0], B.tri[1] / 2) : new Uint32Array(bin, B.tri[0], B.tri[1] / 4), 1));
    geo.computeBoundingSphere();
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.BufferAttribute(f32('olhoPos'), 3));
    og.setAttribute('uv', new THREE.BufferAttribute(f32('olhoUv'), 2));
    og.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, B.olhoTri[0], B.olhoTri[1] / 2), 1));
    og.computeVertexNormals();
    dados[t] = { meta, geo, olhoGeo: og };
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
function geoCapacete(cb, corCasco, corVento, crianca) {
  const cx = (cb.testa + cb.tras) / 2 - 0.004, cy = cb.olho[1] + 0.036, folga = 0.021;
  const rx = (cb.testa - cb.tras) / 2 + folga, ry = cb.topo - cy + folga + 0.006, rz = cb.larg + folga + 0.004;
  const nu = 56, nv = 22, pos = [], cor = [], idx = [];
  const c1 = new THREE.Color(corCasco), c2 = new THREE.Color(corVento), c = new THREE.Color();
  // aberturas: sulcos ao comprido do capacete, mais marcados em cima; a cauda alonga-se atrás
  const sulco = (th, fi) => {
    const lat = Math.abs(Math.sin(th)), frente = Math.cos(th);
    const faixas = Math.pow(Math.max(0, Math.cos(fi * 7)), 3); // fi mede a volta transversal
    const ao_comprido = Math.max(0, 1 - Math.pow(Math.abs(frente + 0.05) / 0.82, 4));
    return faixas * ao_comprido;
  };
  for (let j = 0; j <= nv; j++) {
    const v = j / nv; // 0 = rebordo, 1 = topo
    for (let i = 0; i <= nu; i++) {
      const th = (i / nu) * Math.PI * 2; // 0 = frente
      const cs = Math.cos(th), sn = Math.sin(th);
      // rebordo inclinado: mais alto à frente (acima das sobrancelhas), mais baixo atrás (nuca)
      const base = -0.06 + 0.2 * Math.max(0, cs) ** 2 + 0.05 * Math.abs(sn) ** 3 - 0.16 * Math.max(0, -cs) ** 2;
      const el = base + (Math.PI / 2 - base) * v; // elevação
      const ce = Math.cos(el), se = Math.sin(el);
      const cauda = 1 + (crianca ? 0.05 : 0.11) * Math.max(0, -cs) ** 2 * (1 - 0.5 * v);
      // ângulo transversal para as aberturas
      const fi = Math.atan2(sn * ce, se);
      const s = v > 0.3 ? sulco(th, fi) * Math.min(1, (v - 0.3) / 0.15) * (v < 0.97 ? 1 : 0) : 0;
      const fundo = 1 - 0.045 * s;
      pos.push(cx + rx * cauda * ce * cs * fundo, cy + ry * se * fundo, rz * ce * sn * fundo);
      c.copy(c1).lerp(c2, Math.min(1, s * 2.2)); if (v < 0.035) c.set(0x0c0d10);
      cor.push(c.r, c.g, c.b);
    }
  }
  const fila = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * fila + i, b = a + 1, d = a + fila, e = d + 1; idx.push(a, d, b, b, d, e); }
  // forro interior escuro, para o capacete ter espessura no rebordo
  const n0 = pos.length / 3;
  for (let i = 0; i <= nu; i++) { const k = i * 3; pos.push(cx + (pos[k] - cx) * 0.9, pos[k + 1] + 0.004, pos[k + 2] * 0.9); cor.push(0.03, 0.03, 0.035); }
  for (let i = 0; i < nu; i++) idx.push(i, i + 1, n0 + i, i + 1, n0 + i + 1, n0 + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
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
  const S = opc.res || (opc.simples ? 512 : opc.rico ? 2048 : 1024);
  const map = texturaCor(tipo, C2, S);
  const rel = texturaFixa(tipo + '-relevo');
  const mat = opc.simples
    ? new THREE.MeshLambertMaterial({ map })
    : new THREE.MeshStandardMaterial({ map, roughness: 1, roughnessMap: rel, metalness: 0, bumpMap: rel, bumpScale: 2.2, envMapIntensity: 0.55 });
  const malha = new THREE.SkinnedMesh(D.geo, mat);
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
  const M = (o) => (opc.simples ? new THREE.MeshLambertMaterial({ color: o.color, vertexColors: !!o.vertexColors, map: o.map || null, side: o.side || THREE.FrontSide }) : new THREE.MeshStandardMaterial(o));
  naCabeca(D.olhoGeo, M({ map: texturaFixa('olho', true), roughness: 0.12, metalness: 0, envMapIntensity: 1 }));
  const cb = D.meta.cabeca;
  const corVento = new THREE.Color(C.capacete).multiplyScalar(0.12);
  naCabeca(geoCapacete(cb, C.capacete, corVento, crianca), M({ vertexColors: true, roughness: 0.28, metalness: 0.05, envMapIntensity: 1.1, side: THREE.DoubleSide }));
  if (opc.oculos !== false && !crianca) naCabeca(geoOculos(cb), M({ color: 0x0b0f14, roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6, side: THREE.DoubleSide }));
  if (opc.rabo) naCabeca(geoRabo(cb), M({ color: new THREE.Color(C.cabelo).multiplyScalar(0.9), roughness: 0.55, metalness: 0 }));
  function pose(nome, a, b, zRef, semEsticar) {
    const o = ossos[nome];
    const len = orientar(o.quaternion, a, b, zRef);
    o.position.copy(a);
    o.scale.y = semEsticar ? 1 : len / compr[nome];
  }
  return { malha, pose, ossos, P, compr, meta: D.meta, cores: C };
}
