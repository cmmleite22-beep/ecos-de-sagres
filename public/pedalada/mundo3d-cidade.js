// Cidades da Pedalada (Ribeira do Porto, Baixa de Lisboa): ruas com prédios dos dois lados, passeios de
// calçada portuguesa, telhados de telha e os marcos de cada cidade. Usa as texturas dos gráficos novos
// (mundo3d-real.js); cada troço do mundo fica com dois ou três desenhos (fachadas, telhados, ferro).
import * as THREE from 'three';

const E = 0.004; // margem dentro de cada célula do atlas, para as vizinhas não sangrarem
// células do atlas de fachadas (coluna, linha a contar de cima); ver tools/pedalada-real/montar.py
const CEL = {
  g1: [0, 0], g2: [1, 0], s1: [2, 0], s2: [3, 0],
  pA: [0, 1], pB: [1, 1], mA: [2, 1], mB: [3, 1],
  arcada: [0, 2], janela: [1, 2], porta: [2, 2], liso: [3, 2],
  cornija: [0, 3], cantaria: [1, 3], eletrico: [2, 3], g3: [3, 3],
};
// paredes que se repetem (paredes.jpg, 4 x 2): [coluna, linha, metros por repetição]
const PAR = { reboco: [0, 0, 2.6], pedra: [1, 0, 1.6], silharia: [2, 0, 1.5], madeira: [3, 0, 1.2], A: [0, 1, 0.56], B: [1, 1, 0.56], C: [2, 1, 0.56], D: [3, 1, 0.56] };


function aleatorio(semente) {
  let s = (Math.floor(semente) * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// junta quadriláteros num só BufferGeometry; corrige sozinho a ordem dos vértices pela normal pedida
class Pecas {
  constructor(comTinta) { this.p = []; this.n = []; this.u = []; this.t = comTinta ? [] : null; this.i = []; }
  quad(a, b, c, d, nrm, uv, tinta) {
    // a = baixo esquerda, b = baixo direita, c = cima esquerda, d = cima direita
    const k = this.p.length / 3;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    for (let q = 0; q < 4; q++) this.n.push(nrm[0], nrm[1], nrm[2]);
    this.u.push(uv[0], uv[1], uv[2], uv[1], uv[0], uv[3], uv[2], uv[3]);
    if (this.t) for (let q = 0; q < 4; q++) this.t.push(tinta[0], tinta[1], tinta[2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * nrm[0] + gy * nrm[1] + gz * nrm[2] >= 0) this.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    else this.i.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  tri(a, b, c, nrm, uvs, tinta) {
    const k = this.p.length / 3;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let q = 0; q < 3; q++) this.n.push(nrm[0], nrm[1], nrm[2]);
    this.u.push(uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]);
    if (this.t) for (let q = 0; q < 3; q++) this.t.push(tinta[0], tinta[1], tinta[2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * nrm[0] + gy * nrm[1] + gz * nrm[2] >= 0) this.i.push(k, k + 1, k + 2); else this.i.push(k, k + 2, k + 1);
  }
  // caixa alinhada por dois pontos (a → b), com largura e altura; serve para ferro de pontes, postes, etc.
  barra(a, b, larg, alt, uv, tinta) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
    const f = [dx / l, dy / l, dz / l];
    let s = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
    const r = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]];
    const rl = Math.hypot(r[0], r[1], r[2]); r[0] /= rl; r[1] /= rl; r[2] /= rl;
    const c = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const pt = (p, sr, sc) => [p[0] + r[0] * sr * larg / 2 + c[0] * sc * alt / 2, p[1] + r[1] * sr * larg / 2 + c[1] * sc * alt / 2, p[2] + r[2] * sr * larg / 2 + c[2] * sc * alt / 2];
    this.quad(pt(a, -1, 1), pt(b, -1, 1), pt(a, 1, 1), pt(b, 1, 1), c, uv, tinta);
    this.quad(pt(a, -1, -1), pt(b, -1, -1), pt(a, 1, -1), pt(b, 1, -1), [-c[0], -c[1], -c[2]], uv, tinta);
    this.quad(pt(a, 1, -1), pt(b, 1, -1), pt(a, 1, 1), pt(b, 1, 1), r, uv, tinta);
    this.quad(pt(a, -1, -1), pt(b, -1, -1), pt(a, -1, 1), pt(b, -1, 1), [-r[0], -r[1], -r[2]], uv, tinta);
  }
  geo() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (this.t) g.setAttribute('tinta', new THREE.Float32BufferAttribute(this.t, 3));
    g.setIndex(this.i);
    return g;
  }
}

// paredes: como as Pecas, mas a textura repete-se dentro da célula escolhida e cada fachada leva a sua sujidade
class Paredes {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.t = []; this.s = []; this.i = []; this.su = 0; this.sy0 = 0; this.sh = 1; this.ox = 0; }
  // a, b, c, d como nas Pecas; uv = [u0, v0, u1, v1] em metros; a sujidade sai da altura de cada vértice na fachada
  quad(a, b, c, d, nrm, par, uv, tinta) {
    const k = this.p.length / 3, rep = par[2];
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    this.u.push(uv[0] / rep, uv[1] / rep, uv[2] / rep, uv[1] / rep, uv[0] / rep, uv[3] / rep, uv[2] / rep, uv[3] / rep);
    const us = [uv[0], uv[2], uv[0], uv[2]], ps = [a, b, c, d];
    for (let q = 0; q < 4; q++) {
      this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(par[0] * 0.25, 0.5 - par[1] * 0.5); this.t.push(tinta[0], tinta[1], tinta[2]);
      this.s.push(this.su + (this.ox + us[q]) / 9, Math.max(0.02, Math.min(0.98, (ps[q][1] - this.sy0) / this.sh)));
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * nrm[0] + gy * nrm[1] + gz * nrm[2] >= 0) this.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    else this.i.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  geo() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('cel', new THREE.Float32BufferAttribute(this.c, 2));
    g.setAttribute('tinta', new THREE.Float32BufferAttribute(this.t, 3));
    g.setAttribute('suj', new THREE.Float32BufferAttribute(this.s, 2));
    g.setIndex(this.i);
    return g;
  }
}

function uvCel(nome) {
  const [c, l] = CEL[nome];
  return [c / 4 + E, 1 - (l + 1) / 4 + E, (c + 1) / 4 - E, 1 - l / 4 - E];
}
const BRANCO = [1, 1, 1];
const _c = new THREE.Color();
function tintaDe(hex, brilho) { _c.set(hex); return [_c.r * brilho, _c.g * brilho, _c.b * brilho]; }

// ---------- materiais ----------
export function preparar(real, opc) {
  const leve = !!(opc && opc.leve), tex = real.tex;
  const P = leve ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const std = (o) => { if (leve) { delete o.roughness; delete o.metalness; delete o.envMapIntensity; delete o.normalMap; delete o.normalScale; } return new P(o); };
  [tex.fachadas, tex.fachadasN, tex.fachadasM].forEach((t) => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });
  // fachadas: a cor do prédio (atributo «tinta») só pinta o reboco; cantarias, vidros, ferro e azulejo ficam como são
  const matFachada = std({ map: tex.fachadas, normalMap: tex.fachadasN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.86, metalness: 0, envMapIntensity: 0.45 });
  matFachada.onBeforeCompile = (sh) => {
    sh.uniforms.tMascara = { value: tex.fachadasM };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tinta; varying vec3 vTintaF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTintaF = tinta;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMascara; varying vec3 vTintaF;')
      .replace('#include <map_fragment>', `
        vec4 txF = texture2D(map, vMapUv);
        float mkF = texture2D(tMascara, vMapUv).g;
        float reboco = smoothstep(0.8, 0.95, mkF);
        diffuseColor.rgb *= txF.rgb * mix(vec3(1.0), vTintaF, reboco);
        #ifdef STANDARD
          // os vidros brilham com o céu; o reboco é baço
          float vidroF = smoothstep(0.3, 0.45, mkF) * (1.0 - smoothstep(0.6, 0.75, mkF));
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef STANDARD\nroughnessFactor = mix(roughnessFactor, 0.08, vidroF);\n#endif');
  };
  matFachada.customProgramCacheKey = () => 'fachadaCidade';
  tex.telha.repeat.set(1, 1); tex.telhaN.repeat.set(1, 1);
  const matTelhado = std({ map: tex.telha, normalMap: tex.telhaN, roughness: 0.9, metalness: 0, envMapIntensity: 0.25, color: 0xe9d6c8, side: THREE.DoubleSide });
  const matPasseio = std({ map: tex.calcada, normalMap: tex.calcadaN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.78, metalness: 0, envMapIntensity: 0.3 });
  tex.paralelo.repeat.set(2.4, 4.67); tex.paraleloN.repeat.set(2.4, 4.67);
  const matParalelo = std({ map: tex.paralelo, normalMap: tex.paraleloN, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.72, metalness: 0, envMapIntensity: 0.35, color: 0xb4b4b4 });
  const matFerro = std({ color: 0x3c4348, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.6 });
  // paredes: reboco, cantaria, silharia, madeira pintada e azulejos, a repetir dentro da célula; por cima, a sujidade da fachada
  [tex.paredes, tex.paredesN].forEach((x) => { x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; });
  tex.sujidade.wrapS = THREE.RepeatWrapping; tex.sujidade.wrapT = THREE.ClampToEdgeWrapping;
  const matParede = std({ map: tex.paredes, normalMap: tex.paredesN, normalScale: new THREE.Vector2(1, 1), roughness: 0.88, metalness: 0, envMapIntensity: 0.4 });
  matParede.onBeforeCompile = (sh) => {
    sh.uniforms.tSuj = { value: tex.sujidade };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tinta; attribute vec2 cel; attribute vec2 suj; varying vec3 vTintaF; varying vec2 vCel; varying vec2 vSuj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTintaF = tinta; vCel = cel; vSuj = suj;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSuj; varying vec3 vTintaF; varying vec2 vCel; varying vec2 vSuj;')
      .replace('#include <map_fragment>', `
        vec2 escP = vec2(0.25, 0.5);
        vec2 uvPar = (fract(vMapUv) * 0.96875 + 0.015625) * escP + vCel;
        vec2 dPx = dFdx(vMapUv) * escP * 0.96875, dPy = dFdy(vMapUv) * escP * 0.96875;
        vec4 txP = textureGrad(map, uvPar, dPx, dPy);
        float sujF = texture2D(tSuj, vSuj).g * 1.1;
        diffuseColor.rgb *= txP.rgb * vTintaF * mix(1.0, sujF, 0.9);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, step(vCel.y, 0.2));')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'textureGrad( normalMap, uvPar, dPx, dPy )'));
  };
  matParede.customProgramCacheKey = () => 'paredeCidade';
  tex.grade.wrapS = THREE.RepeatWrapping;
  const matGrade = std({ color: 0x1a1d1f, alphaMap: tex.grade, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.5, envMapIntensity: 0.5 });
  const matPonte = std({ color: 0x8f989e, roughness: 0.5, metalness: 0.45, envMapIntensity: 0.6 });
  return { matFachada, matParede, matGrade, matPonte, matTelhado, matPasseio, matParalelo, matFerro, leve };
}

// ---------- um prédio ----------
// f = { A, B: cantos da frente (x, z) ao nível do chão; nx, nz: normal da frente (para a rua); fundo: profundidade;
//       base: altura do passeio; chao: altura mais baixa do terreno; andares; cor (tinta); estilo }
function predioSimples(fach, telh, f, r) {
  const { A, B, nx, nz } = f;
  const larg = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (larg < 2.2) return;
  const tx = (B[0] - A[0]) / larg, tz = (B[1] - A[1]) / larg;
  const vaos = Math.max(1, Math.round(larg / (f.vao || 3)));
  const hR = f.arcada ? 4.6 : 3.7, hA = 3.15, hC = 0.5;
  const altura = hR + (f.andares - 1) * hA + hC;
  const y0 = f.base, yT = y0 + altura;
  const P = (u, y, fundo) => [A[0] + tx * u - nx * (fundo || 0), y, A[1] + tz * u - nz * (fundo || 0)];
  const nF = [nx, 0, nz], nT = [-nx, 0, -nz], nE = [-tx, 0, -tz], nD = [tx, 0, tz];
  const tinta = f.cor;
  // alicerce até ao terreno (ruas inclinadas)
  if (f.chao < y0 - 0.05) fach.quad(P(0, f.chao - 1), P(larg, f.chao - 1), P(0, y0), P(larg, y0), nF, uvCel('cantaria'), BRANCO);
  const portaEm = Math.floor(r() * vaos);
  for (let v = 0; v < vaos; v++) {
    const u0 = (v / vaos) * larg, u1 = ((v + 1) / vaos) * larg;
    // rés do chão
    const cel = v === portaEm ? 'porta' : 'janela';
    fach.quad(P(u0, y0), P(u1, y0), P(u0, y0 + hR), P(u1, y0 + hR), nF, uvCel(cel), tinta);
    for (let a = 1; a < f.andares; a++) {
      const ya = y0 + hR + (a - 1) * hA;
      const c2 = 'janela';
      fach.quad(P(u0, ya), P(u1, ya), P(u0, ya + hA), P(u1, ya + hA), nF, uvCel(c2), tinta);
      if (f.tras) fach.quad(P(u1, ya, f.fundo), P(u0, ya, f.fundo), P(u1, ya + hA, f.fundo), P(u0, ya + hA, f.fundo), nT, uvCel('janela'), tinta);
    }
    fach.quad(P(u0, yT - hC), P(u1, yT - hC), P(u0, yT), P(u1, yT), nF, uvCel('cornija'), BRANCO);
  }
  // empenas e traseiras em reboco liso
  const liso = uvCel('liso');
  const yB = Math.min(f.chao - 1, y0);
  if (f.tras) fach.quad(P(larg, yB, f.fundo), P(0, yB, f.fundo), P(larg, y0 + hR, f.fundo), P(0, y0 + hR, f.fundo), nT, liso, tinta);
  else fach.quad(P(larg, yB, f.fundo), P(0, yB, f.fundo), P(larg, yT, f.fundo), P(0, yT, f.fundo), nT, liso, tinta);
  const cume = yT + f.fundo * 0.2;
  const empena = (u, n) => {
    fach.quad(P(u, yB, f.fundo), P(u, yB, 0), P(u, yT, f.fundo), P(u, yT, 0), n, liso, tinta);
    fach.tri(P(u, yT, 0), P(u, yT, f.fundo), P(u, cume, f.fundo / 2), n, [liso[0], liso[1], liso[2], liso[1], (liso[0] + liso[2]) / 2, liso[3]], tinta);
  };
  if (f.empenaE) empena(0, nE);
  if (f.empenaD) empena(larg, nD);
  // telhado de duas águas, com beiral
  const bq = 0.35, incl = Math.hypot(f.fundo / 2 + bq, cume - yT);
  const nyF = (f.fundo / 2) / incl, nhF = (cume - yT) / incl;
  const uT = larg / 2.6, vT = incl / 2.6, du = r();
  telh.quad(P(0, yT - 0.08, -bq), P(larg, yT - 0.08, -bq), P(0, cume, f.fundo / 2), P(larg, cume, f.fundo / 2), [nx * nhF, nyF, nz * nhF], [du, 0, du + uT, vT]);
  telh.quad(P(larg, yT - 0.08, f.fundo + bq), P(0, yT - 0.08, f.fundo + bq), P(larg, cume, f.fundo / 2), P(0, cume, f.fundo / 2), [-nx * nhF, nyF, -nz * nhF], [du, 0, du + uT, vT]);
}


// Prédio da frente da rua, com relevo a sério: os vãos são abertos na parede e as janelas ficam recuadas, com
// molduras de cantaria salientes, varandas de laje e grade de ferro, frisos entre andares, cunhais, cornija e toldos.
const _toldos = [0x8a2f2a, 0x2f5a44, 0xd8cfb4, 0x35506e, 0xb8862e];
function predio(fach, telh, f, r, par, grd) {
  if (f.simples || !par) return predioSimples(fach, telh, f, r);
  const { A, B, nx, nz } = f;
  const larg = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (larg < 2.2) return;
  const tx = (B[0] - A[0]) / larg, tz = (B[1] - A[1]) / larg;
  const est = f.estilo;
  const vaos = Math.max(1, Math.round(larg / (est.vao || 2.7)));
  const hR = f.arcada ? 4.6 : est.hR || 3.7, hA = est.hA || 3.15, hC = 0.45;
  const altura = hR + (f.andares - 1) * hA + hC;
  const y0 = f.base, yT = y0 + altura;
  // u ao longo da fachada, y, o = para fora (para a rua)
  const Q = (u, y, o) => [A[0] + tx * u + nx * (o || 0), y, A[1] + tz * u + nz * (o || 0)];
  const P = (u, y, fundo) => Q(u, y, -(fundo || 0));
  const nF = [nx, 0, nz], nT = [-nx, 0, -nz], nE = [-tx, 0, -tz], nD = [tx, 0, tz], nC = [0, 1, 0], nB = [0, -1, 0];
  const tinta = f.cor, pedraT = est.pedra || BRANCO;
  par.su = r(); par.sy0 = y0; par.sh = altura; par.ox = 0;
  const parede = f.azulejo ? PAR[f.azulejo] : PAR.reboco, tintaP = f.azulejo ? BRANCO : tinta;
  const rcPedra = !f.arcada && r() < (est.rcPedra || 0);
  const paredeR = rcPedra ? PAR.silharia : parede, tintaR = rcPedra ? pedraT : tintaP;
  // pano de parede virado para a rua
  const W = (u0, u1, ya, yb, o, pr, tn) => { if (u1 - u0 > 0.01 && yb - ya > 0.01) par.quad(Q(u0, ya, o), Q(u1, ya, o), Q(u0, yb, o), Q(u1, yb, o), nF, pr, [u0, ya - y0, u1, yb - y0], tn); };
  // caixa saliente (friso, laje, cornija): frente, cima e baixo, e os topos se pedidos
  const saliente = (u0, u1, ya, yb, o0, o1, pr, tn, topos) => {
    W(u0, u1, ya, yb, o1, pr, tn);
    par.quad(Q(u0, yb, o1), Q(u1, yb, o1), Q(u0, yb, o0), Q(u1, yb, o0), nC, pr, [u0, 0, u1, o1 - o0], tn);
    par.quad(Q(u0, ya, o1), Q(u1, ya, o1), Q(u0, ya, o0), Q(u1, ya, o0), nB, pr, [u0, 0, u1, o1 - o0], tn);
    if (topos) {
      par.quad(Q(u0, ya, o0), Q(u0, ya, o1), Q(u0, yb, o0), Q(u0, yb, o1), nE, pr, [0, ya - y0, o1 - o0, yb - y0], tn);
      par.quad(Q(u1, ya, o0), Q(u1, ya, o1), Q(u1, yb, o0), Q(u1, yb, o1), nD, pr, [0, ya - y0, o1 - o0, yb - y0], tn);
    }
  };
  const grade = (u0, u1, yb, o) => {
    if (!grd) return;
    const g = (a, b, n) => grd.quad(a, b, [a[0], a[1] + 0.98, a[2]], [b[0], b[1] + 0.98, b[2]], n, [0, 0, Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.1)), 1]);
    g(Q(u0, yb, o), Q(u1, yb, o), nF); g(Q(u0, yb, 0), Q(u0, yb, o), nE); g(Q(u1, yb, 0), Q(u1, yb, o), nD);
  };
  // um vão: parede à volta, moldura de cantaria saliente, ombreiras e a caixilharia recuada
  const G = 0.2, EM = 0.05;
  const vao = (u0, u1, ya, yb, ab, pr, tn) => {
    const uc = (u0 + u1) / 2, w = Math.min(ab.w, u1 - u0 - 0.5), a0 = uc - w / 2, a1 = uc + w / 2, b0 = ya + ab.sill, b1 = Math.min(b0 + ab.h, yb - 0.25);
    W(u0, a0, ya, yb, 0, pr, tn); W(a1, u1, ya, yb, 0, pr, tn); W(a0, a1, ya, b0, 0, pr, tn); W(a0, a1, b1, yb, 0, pr, tn);
    fach.quad(Q(a0, b0, -G), Q(a1, b0, -G), Q(a0, b1, -G), Q(a1, b1, -G), nF, uvCel(ab.cel), BRANCO);
    const tm = ab.moldura == null ? 0.14 : ab.moldura, pd = PAR.pedra;
    if (tm > 0) {
      W(a0 - tm, a0, b0, b1, EM, pd, pedraT); W(a1, a1 + tm, b0, b1, EM, pd, pedraT);
      W(a0 - tm - 0.03, a1 + tm + 0.03, b1, b1 + tm + 0.03, EM + 0.02, pd, pedraT);
    }
    // ombreiras, verga e soleira (por dentro do vão)
    par.quad(Q(a0, b0, -G), Q(a0, b0, EM), Q(a0, b1, -G), Q(a0, b1, EM), nD, pd, [0, b0 - y0, G + EM, b1 - y0], pedraT);
    par.quad(Q(a1, b0, -G), Q(a1, b0, EM), Q(a1, b1, -G), Q(a1, b1, EM), nE, pd, [0, b0 - y0, G + EM, b1 - y0], pedraT);
    par.quad(Q(a0, b1, -G), Q(a1, b1, -G), Q(a0, b1, EM), Q(a1, b1, EM), nB, pd, [a0, 0, a1, G + EM], pedraT);
    if (ab.peitoril) saliente(a0 - tm - 0.06, a1 + tm + 0.06, b0 - 0.1, b0, -G, 0.1, pd, pedraT, true);
    else par.quad(Q(a0, b0, -G), Q(a1, b0, -G), Q(a0, b0, EM), Q(a1, b0, EM), nC, pd, [a0, 0, a1, G + EM], pedraT);
    return [a0, a1, b0, b1];
  };
  const jan = () => ['g1', 'g2', 'g1', 'g3'][Math.floor(r() * (est.madeira ? 4 : 3))];
  const sac = () => (r() < 0.3 ? 's2' : 's1');
  const portaEm = Math.floor(r() * vaos);
  const corrida = !f.arcada && f.andares > 2 && r() < (est.corrida || 0) ? 1 + Math.floor(r() * Math.min(2, f.andares - 1)) : -1;
  for (let v = 0; v < vaos; v++) {
    const u0 = (v / vaos) * larg, u1 = ((v + 1) / vaos) * larg, bw = u1 - u0;
    // rés do chão
    if (f.arcada) fach.quad(Q(u0, y0), Q(u1, y0), Q(u0, y0 + hR), Q(u1, y0 + hR), nF, uvCel('arcada'), tinta);
    else if (v === portaEm) vao(u0, u1, y0, y0 + hR, { w: 1.3, h: 2.85, sill: 0.03, cel: r() < 0.5 ? 'pA' : 'pB' }, paredeR, tintaR);
    else if (est.lojas > r() && bw > 2.4) {
      const [a0, a1, , b1] = vao(u0, u1, y0, y0 + hR, { w: bw - 0.45, h: 2.95, sill: 0.03, cel: r() < 0.5 ? 'mA' : 'mB', moldura: 0.1 }, paredeR, tintaR);
      if (r() < 0.4) { // toldo de lona
        const tl = tintaDe(_toldos[Math.floor(r() * _toldos.length)], 1), m = PAR.madeira;
        const p0 = Q(a0 - 0.1, b1 + 0.25, 0.06), p1 = Q(a1 + 0.1, b1 + 0.25, 0.06), p2 = Q(a0 - 0.1, b1 - 0.3, 1.25), p3 = Q(a1 + 0.1, b1 - 0.3, 1.25);
        const n1 = [nx * 0.4, 0.92, nz * 0.4];
        par.quad(p0, p1, p2, p3, n1, m, [a0, 0, a1, 1.4], tl); par.quad(p0, p1, p2, p3, [-n1[0], -n1[1], -n1[2]], m, [a0, 0, a1, 1.4], tl);
        par.quad(Q(a0 - 0.1, b1 - 0.52, 1.25), Q(a1 + 0.1, b1 - 0.52, 1.25), p2, p3, nF, m, [a0, 0, a1, 0.22], tl);
      }
    } else vao(u0, u1, y0, y0 + hR, { w: 1.1, h: 1.6, sill: 1.15, cel: jan(), peitoril: true }, paredeR, tintaR);
    for (let a = 1; a < f.andares; a++) {
      const ya = y0 + hR + (a - 1) * hA;
      const sacada = a <= est.varandas && bw > 2.0 && !(est.alternar && (a + v) % 2 && a > 1);
      if (sacada) {
        const [a0, a1, b0] = vao(u0, u1, ya, ya + hA, { w: 1.15, h: 2.45, sill: 0.06, cel: sac() }, parede, tintaP);
        if (a !== corrida) { saliente(a0 - 0.32, a1 + 0.32, b0 - 0.16, b0, 0, 0.55, PAR.pedra, pedraT, true); grade(a0 - 0.3, a1 + 0.3, b0, 0.52); }
      } else vao(u0, u1, ya, ya + hA, { w: 1.1, h: a === f.andares - 1 && est.ultimoBaixo ? 1.35 : 1.65, sill: 0.95, cel: jan(), peitoril: true }, parede, tintaP);
    }
  }
  if (corrida > 0) { const yc = y0 + hR + (corrida - 1) * hA + 0.06; saliente(0.12, larg - 0.12, yc - 0.16, yc, 0, 0.6, PAR.pedra, pedraT, true); grade(0.14, larg - 0.14, yc, 0.57); }
  // frisos entre andares, cunhais e cornija
  saliente(0, larg, y0 + hR - 0.09, y0 + hR + 0.09, 0, 0.07, PAR.pedra, pedraT, false);
  if (est.frisos) for (let a = 2; a < f.andares; a++) { const ya = y0 + hR + (a - 1) * hA; saliente(0, larg, ya - 0.06, ya + 0.06, 0, 0.05, PAR.pedra, pedraT, false); }
  if (larg > 5) { W(0, 0.3, y0 + hR + 0.09, yT - hC, 0.035, PAR.pedra, pedraT); W(larg - 0.3, larg, y0 + hR + 0.09, yT - hC, 0.035, PAR.pedra, pedraT); }
  saliente(-0.05, larg + 0.05, yT - hC, yT - hC + 0.2, 0, 0.16, PAR.pedra, pedraT, true);
  saliente(-0.1, larg + 0.1, yT - hC + 0.2, yT, 0, 0.42, PAR.pedra, pedraT, true);
  // alicerce até ao terreno (ruas inclinadas), traseiras e empenas em reboco
  if (f.chao < y0 - 0.05) W(0, larg, f.chao - 1, y0, 0, PAR.silharia, pedraT);
  const yB = Math.min(f.chao - 1, y0), rb = PAR.reboco;
  par.quad(P(larg, yB, f.fundo), P(0, yB, f.fundo), P(larg, yT, f.fundo), P(0, yT, f.fundo), nT, rb, [0, yB - y0, larg, yT - y0], tinta);
  const cume = yT + f.fundo * 0.2;
  const empena = (u, n) => {
    par.quad(P(u, yB, f.fundo), P(u, yB, 0), P(u, yT, f.fundo), P(u, yT, 0), n, rb, [0, yB - y0, f.fundo, yT - y0], tinta);
    par.quad(P(u, yT, f.fundo), P(u, yT, 0), P(u, cume, f.fundo / 2), P(u, cume, f.fundo / 2), n, rb, [0, yT - y0, f.fundo, cume - y0], tinta);
  };
  empena(0, nE); empena(larg, nD);
  // telhado de duas águas, com beiral sobre a cornija
  const bq = 0.6, incl = Math.hypot(f.fundo / 2 + bq, cume - yT);
  const nyF = (f.fundo / 2) / incl, nhF = (cume - yT) / incl;
  const uT = larg / 2.6, vT = incl / 2.6, du = r();
  telh.quad(Q(-0.12, yT + 0.02, bq), Q(larg + 0.12, yT + 0.02, bq), P(-0.12, cume, f.fundo / 2), P(larg + 0.12, cume, f.fundo / 2), [nx * nhF, nyF, nz * nhF], [du, 0, du + uT, vT]);
  telh.quad(P(larg, yT - 0.08, f.fundo + 0.35), P(0, yT - 0.08, f.fundo + 0.35), P(larg, cume, f.fundo / 2), P(0, cume, f.fundo / 2), [-nx * nhF, nyF, -nz * nhF], [du, 0, du + uT, vT]);
  // trapeiras (águas-furtadas) no telhado
  if (est.trapeiras && !f.arcada) {
    const decl = (cume - yT) / (f.fundo / 2);
    for (let v = 0; v < vaos; v++) {
      if ((v + (vaos % 2 ? 0 : 1)) % 2) continue;
      const uc = ((v + 0.5) / vaos) * larg, d0 = 1.3, w = 0.75, yb = yT + d0 * decl - 0.1, yt = yb + 1.55, d1 = Math.min(f.fundo / 2, (yt - yT) / decl);
      W(uc - w, uc + w, yb, yt, -d0, PAR.reboco, BRANCO);
      fach.quad(Q(uc - 0.5, yb + 0.22, -d0 + 0.03), Q(uc + 0.5, yb + 0.22, -d0 + 0.03), Q(uc - 0.5, yt - 0.14, -d0 + 0.03), Q(uc + 0.5, yt - 0.14, -d0 + 0.03), nF, uvCel('g1'), BRANCO);
      for (const [uu, n] of [[uc - w, nE], [uc + w, nD]]) par.quad(Q(uu, yb, -d0), Q(uu, yt, -d1), Q(uu, yt, -d0), Q(uu, yt, -d1), n, PAR.reboco, [0, 0, d1 - d0, 1.5], BRANCO);
      telh.quad(Q(uc - w - 0.12, yt + 0.02, -d0 + 0.2), Q(uc + w + 0.12, yt + 0.02, -d0 + 0.2), Q(uc - w - 0.12, yt + 0.12, -d1), Q(uc + w + 0.12, yt + 0.12, -d1), [0, 1, 0], [0, 0, 0.7, (d1 - d0) / 2.6]);
    }
  }
}

// ---------- um troço de rua ----------
// ctx = { cfg, s0, s1, k, semente, pt(s), chao(s, lat), temRio(s, lado), por(...), leve }
export function construir(cid, ctx) {
  const { cfg, s0, s1 } = ctx;
  const fach = new Pecas(true), telh = new Pecas(false), ferro = new Pecas(false), par = new Paredes(), grd = new Pecas(false), ponte = new Pecas(false);
  const eixo = (s) => { const p = ctx.pt(s); return { x: p.x, y: p.y, z: p.z, lx: Math.cos(p.rumo), lz: Math.sin(p.rumo) }; };
  const ponto = (s, lat) => { const e = eixo(s); return [e.x + e.lx * lat, e.z + e.lz * lat, e]; };
  const F = cfg.frente || 7.5;
  const frentes = [];
  const filas = [{ lat: F, fundo: cfg.fundo || 11, frente: true }, { lat: F + (cfg.fundo || 11) + 8, fundo: 10, tras: true, simples: true }];
  if (!cid.leve) [50, 76, 108, 150].forEach((lat, i) => filas.push({ lat, fundo: 11, tras: true, simples: true, longe: true, vao: 4.2, salto: 0.25 + i * 0.1 }));
  for (const lado of [-1, 1]) {
    filas.forEach((fila, nf) => {
      const r = aleatorio(ctx.semente * 131 + ctx.k * 977 + nf * 53 + (lado > 0 ? 7 : 0));
      let s = s0;
      let proxTravessa = fila.frente ? s0 + (cfg.travessa ? cfg.travessa[0] * (0.4 + r()) : 1e9) : 1e9;
      while (s < s1 - 0.5) {
        let larg = cfg.largura[0] + r() * (cfg.largura[1] - cfg.largura[0]);
        if (fila.longe) larg *= 1.5;
        let fim = Math.min(s1, s + larg);
        if (s1 - fim < cfg.largura[0] * 0.6) fim = s1;
        const meio = (s + fim) / 2;
        const livre = !ctx.temRio(meio, lado) && !ctx.temRio(s, lado) && !ctx.temRio(fim, lado);
        const saltar = fila.salto && r() < fila.salto;
        if (fila.frente && s >= proxTravessa) { // travessa: uma rua a sair para o lado
          proxTravessa = s + cfg.travessa[0] * (0.7 + r() * 0.6);
          s += cfg.travessa[1];
          continue;
        }
        if (livre && !saltar && !(cfg.vazio && cfg.vazio(ctx.fracao(meio), lado, fila))) {
          const lat = lado * fila.lat;
          const [ax, az, eA] = ponto(s, lat), [bx, bz, eB] = ponto(fim, lat);
          const eM = eixo(meio);
          // a frente olha para a rua
          const nx = -lado * eM.lx, nz = -lado * eM.lz;
          const est = cfg.estilo;
          const andares = fila.longe ? 2 + Math.floor(r() * 3) : est.andares[0] + Math.floor(r() * (est.andares[1] - est.andares[0] + 1));
          const cor = tintaDe(est.cores[Math.floor(r() * est.cores.length)], 0.86 + r() * 0.2);
          const az0 = !fila.simples && r() < (est.azulejo || 0) ? ['A', 'A', 'B', 'C'][Math.floor(r() * 4)] : null;
          let base, chaoMin;
          if (fila.frente) { base = Math.max(eA.y, eB.y) + 0.14; chaoMin = Math.min(eA.y, eB.y) - 0.3; }
          else { const q = ctx.chao(meio, lat + lado * fila.fundo / 2); base = q.h + 0.2; chaoMin = q.h - 3.5; }
          const ant = fila.frente && s > s0 + 0.1, dep = fila.frente && fim < s1 - 0.1;
          predio(fach, telh, {
            A: lado > 0 ? [bx, bz] : [ax, az], B: lado > 0 ? [ax, az] : [bx, bz], nx, nz, fundo: fila.fundo, base, chao: chaoMin, andares, cor, estilo: est,
            azulejo: az0, portadas: r() < (est.portadas || 0), arcada: !!(fila.frente && cfg.arcada && cfg.arcada(ctx.fracao(meio), lado)), simples: fila.simples, tras: fila.tras, vao: fila.vao,
            empenaE: true, empenaD: true,
          }, r, par, grd);
          if (fila.frente) frentes.push([s, fim, lado]);
        }
        s = fim;
      }
    });
  }
  // candeeiros de época: lanterna em coluna de ferro fundido; no Porto, onde há fachada, lanterna em consola na parede
  for (let s = Math.ceil(s0 / 28) * 28; s < s1; s += 28) {
    for (const lado of cfg.consolas ? [(s / 28) % 2 ? 1 : -1] : [-1, 1]) {
      const naParede = cfg.consolas && frentes.some((q) => q[2] === lado && s > q[0] + 0.8 && s < q[1] - 0.8);
      if (naParede) {
        const [x, z, e] = ponto(s, lado * (F - 0.03));
        ctx.por('candeeiroConsola', null, x, e.y + 4.25, z, Math.atan2(lado * e.lz, -lado * e.lx), 1, 0xffffff);
      } else if (!cfg.consolas || ctx.temRio(s, lado)) {
        const [x, z, e] = ponto(s, lado * 4.75);
        ctx.por('candeeiroEpoca', null, x, e.y + 0.14, z, 0, 1, 0xffffff);
      }
    }
  }
  if (cfg.extra) cfg.extra({ fach, telh, ferro, ponte, par, ponto, eixo }, ctx);
  const grupo = new THREE.Group();
  const junta = (pecas, mat, sombra) => { const g = pecas.geo(); if (!g) return; const m = new THREE.Mesh(g, mat); m.castShadow = sombra && !cid.leve; m.receiveShadow = !cid.leve; grupo.add(m); };
  junta(fach, cid.matFachada, true); junta(telh, cid.matTelhado, true); junta(ferro, cid.matFerro, true);
  junta(par, cid.matParede, true); junta(grd, cid.matGrade, false); junta(ponte, cid.matPonte, true);
  return grupo;
}

// ---------- marcos ----------
// Ponte Dom Luís I (Porto–Gaia, 1886, Théophile Seyrig): arco de ferro de 172 m de vão e cerca de 45 m de flecha, mais
// alto nos arranques do que no fecho, com as duas costelas a abrir para baixo; tabuleiro de cima (o do metro) em viga
// de treliça, pousado no fecho do arco, em pilares de ferro sobre o arco e nos grandes pilares das margens; tabuleiro
// de baixo ao nível do cais, suspenso do arco por tirantes, a passar entre torres de granito. Pintada de cinzento claro.
export function ponteDeFerro(u, ctx, s, lado, vao, altura) {
  const fe = u.ponte, par = u.par;
  const e = u.eixo(s), y0 = e.y;
  const em = (lat, y, ds) => [e.x + e.lx * lat * lado + (ds || 0) * -e.lz, y0 + y, e.z + e.lz * lat * lado + (ds || 0) * e.lx];
  const uv = [0, 0, 1, 1], A0 = 21, A1 = A0 + vao, H = altura, HV = 3.2; // HV = altura da viga do tabuleiro de cima
  const par4 = (t) => 4 * t * (1 - t);
  const yBaixo = (t) => -4 + (H - 9.6 + 4) * par4(t), yCima = (t) => 9 + (H - HV - 9) * par4(t), abre = (t) => 3.3 + 4.6 * (1 - par4(t));
  // --- arco: duas costelas em treliça
  const n = 28;
  for (const sg of [-1, 1]) {
    let ab = null, ac = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, lat = A0 + t * vao, ds = sg * abre(t);
      const b = em(lat, yBaixo(t), ds), c = em(lat, yCima(t), ds);
      if (ab) { fe.barra(ab, b, 0.75, 0.75, uv); fe.barra(ac, c, 0.65, 0.65, uv); fe.barra(ab, c, 0.26, 0.26, uv); fe.barra(ac, b, 0.26, 0.26, uv); }
      fe.barra(b, c, 0.32, 0.32, uv);
      ab = b; ac = c;
    }
  }
  for (let i = 0; i <= n; i += 2) { // travamento entre as costelas
    const t = i / n, lat = A0 + t * vao, d = abre(t);
    fe.barra(em(lat, yBaixo(t), -d), em(lat, yBaixo(t), d), 0.3, 0.3, uv); fe.barra(em(lat, yCima(t), -d), em(lat, yCima(t), d), 0.3, 0.3, uv);
    if (i < n) { const t2 = (i + 2) / n, l2 = A0 + t2 * vao, d2 = abre(t2); fe.barra(em(lat, yCima(t), -d), em(l2, yCima(t2), d2), 0.18, 0.18, uv); fe.barra(em(lat, yCima(t), d), em(l2, yCima(t2), -d2), 0.18, 0.18, uv); }
  }
  // --- tabuleiro de cima: viga de treliça de margem a margem, a passar por cima da rua e do casario
  const L0 = -74, L1 = A1 + 74, passo = 6.2, np = Math.round((L1 - L0) / passo);
  for (const ds of [-3.5, 3.5]) {
    fe.barra(em(L0, H, ds), em(L1, H, ds), 0.5, 0.5, uv); fe.barra(em(L0, H - HV, ds), em(L1, H - HV, ds), 0.5, 0.5, uv);
    fe.barra(em(L0, H + 1.25, ds * 1.1), em(L1, H + 1.25, ds * 1.1), 0.1, 0.1, uv);
    for (let i = 0; i <= np; i++) {
      const la = L0 + (L1 - L0) * i / np, lb = L0 + (L1 - L0) * Math.min(np, i + 1) / np;
      fe.barra(em(la, H, ds), em(la, H - HV, ds), 0.2, 0.2, uv);
      if (i < np) { fe.barra(em(la, H, ds), em(lb, H - HV, ds), 0.16, 0.16, uv); fe.barra(em(la, H - HV, ds), em(lb, H, ds), 0.16, 0.16, uv); }
      if (i % 2 === 0) fe.barra(em(la, H + 0.1, ds * 1.1), em(la, H + 1.25, ds * 1.1), 0.07, 0.07, uv);
    }
  }
  fe.quad(em(L0, H + 0.12, -3.9), em(L1, H + 0.12, -3.9), em(L0, H + 0.12, 3.9), em(L1, H + 0.12, 3.9), [0, 1, 0], uv);
  fe.quad(em(L0, H - 0.1, -3.9), em(L1, H - 0.1, -3.9), em(L0, H - 0.1, 3.9), em(L1, H - 0.1, 3.9), [0, -1, 0], uv);
  // --- pilares de ferro: em treliça, a afunilar para cima
  const pilarFerro = (lat, yb, dsB, latB) => {
    const yt = H - HV, nt = Math.max(1, Math.round((yt - yb) / 7.5));
    const canto = (k, sa, sb) => { const f = k / nt; return em(lat + sa * (latB + (1.3 - latB) * f), yb + (yt - yb) * f, sb * (dsB + (3.5 - dsB) * f)); };
    for (let k = 0; k < nt; k++) {
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) fe.barra(canto(k, sa, sb), canto(k + 1, sa, sb), 0.42, 0.42, uv);
      for (const sa of [-1, 1]) { fe.barra(canto(k, sa, -1), canto(k + 1, sa, 1), 0.16, 0.16, uv); fe.barra(canto(k, sa, 1), canto(k + 1, sa, -1), 0.16, 0.16, uv); fe.barra(canto(k + 1, sa, -1), canto(k + 1, sa, 1), 0.2, 0.2, uv); }
      for (const sb of [-1, 1]) { fe.barra(canto(k, -1, sb), canto(k + 1, 1, sb), 0.16, 0.16, uv); fe.barra(canto(k, 1, sb), canto(k + 1, -1, sb), 0.16, 0.16, uv); fe.barra(canto(k + 1, -1, sb), canto(k + 1, 1, sb), 0.2, 0.2, uv); }
    }
  };
  for (const t of [0.13, 0.27, 0.73, 0.87]) pilarFerro(A0 + t * vao, yCima(t), abre(t), 1.3);
  // --- cantaria: torres de granito nos arranques (o tabuleiro de baixo passa entre elas) e pilares em terra
  const sil = PAR.silharia, granito = [0.6, 0.59, 0.57];
  par.su = 0.3; par.sy0 = y0 - 14; par.sh = 80; par.ox = 0;
  const nLat = [e.lx * lado, 0, e.lz * lado], nDs = [-e.lz, 0, e.lx], neg = (v) => [-v[0], -v[1], -v[2]];
  const caixa = (l0, l1, d0, d1, ya, yb) => {
    par.quad(em(l0, ya, d0), em(l1, ya, d0), em(l0, yb, d0), em(l1, yb, d0), neg(nDs), sil, [l0, ya, l1, yb], granito);
    par.quad(em(l0, ya, d1), em(l1, ya, d1), em(l0, yb, d1), em(l1, yb, d1), nDs, sil, [l0, ya, l1, yb], granito);
    par.quad(em(l0, ya, d0), em(l0, ya, d1), em(l0, yb, d0), em(l0, yb, d1), neg(nLat), sil, [d0, ya, d1, yb], granito);
    par.quad(em(l1, ya, d0), em(l1, ya, d1), em(l1, yb, d0), em(l1, yb, d1), nLat, sil, [d0, ya, d1, yb], granito);
    par.quad(em(l0, yb, d0), em(l1, yb, d0), em(l0, yb, d1), em(l1, yb, d1), [0, 1, 0], sil, [l0, d0, l1, d1], granito);
    par.quad(em(l0, ya, d0), em(l1, ya, d0), em(l0, ya, d1), em(l1, ya, d1), [0, -1, 0], sil, [l0, d0, l1, d1], granito);
  };
  for (const lat of [A0 - 5.5, A1 + 5.5]) {
    for (const sg of [-1, 1]) caixa(lat - 3.6, lat + 3.6, sg * 4.7, sg * 9.2, -16, 13);
    caixa(lat - 3.6, lat + 3.6, -4.7, 4.7, 8.2, 13); caixa(lat - 4, lat + 4, -9.6, 9.6, 13, 14);
    pilarFerro(lat, 14, 7.4, 2.6);
  }
  caixa(-31, -25, -5.5, 5.5, -3, H - HV); caixa(-74, -68, -5.5, 5.5, -3, H - HV); caixa(A1 + 66, A1 + 72, -5.5, 5.5, -30, H - HV);
  // --- tabuleiro de baixo: ao nível do cais, suspenso do arco por tirantes
  const yD = 1.1, D0 = 8.2, D1 = A1 + 14;
  fe.quad(em(D0, yD, -4), em(D1, yD, -4), em(D0, yD, 4), em(D1, yD, 4), [0, 1, 0], uv);
  fe.quad(em(D0, yD - 1.3, -4), em(D1, yD - 1.3, -4), em(D0, yD - 1.3, 4), em(D1, yD - 1.3, 4), [0, -1, 0], uv);
  for (const ds of [-4, 4]) {
    fe.barra(em(D0, yD - 0.6, ds), em(D1, yD - 0.6, ds), 0.35, 1.3, uv);
    fe.barra(em(D0, yD + 1.1, ds), em(D1, yD + 1.1, ds), 0.09, 0.09, uv);
    for (let l = D0; l <= D1; l += 3) fe.barra(em(l, yD, ds), em(l, yD + 1.1, ds), 0.07, 0.07, uv);
    for (const t of [0.2, 0.32, 0.44, 0.56, 0.68, 0.8]) fe.barra(em(A0 + t * vao, yD, ds), em(A0 + t * vao, yBaixo(t), Math.sign(ds) * abre(t)), 0.24, 0.24, uv);
  }
}

// Arco triunfal sobre a rua (Arco da Rua Augusta): dois pilares, o arco e o ático com relógio.
export function arcoTriunfal(u, ctx, s) {
  const { fach } = u;
  const e = u.eixo(s), y0 = e.y + 0.1;
  const fx = -e.lz, fz = e.lx; // sentido da rua
  const cant = uvCel('cantaria'), corn = uvCel('cornija');
  const em = (lat, y, ds) => [e.x + e.lx * lat + fx * ds, y0 + y, e.z + e.lz * lat + fz * ds];
  const caixa = (l0, l1, ya, yb, d, cel) => {
    fach.quad(em(l0, ya, -d), em(l1, ya, -d), em(l0, yb, -d), em(l1, yb, -d), [-fx, 0, -fz], cel, BRANCO);
    fach.quad(em(l0, ya, d), em(l1, ya, d), em(l0, yb, d), em(l1, yb, d), [fx, 0, fz], cel, BRANCO);
    fach.quad(em(l0, ya, -d), em(l0, ya, d), em(l0, yb, -d), em(l0, yb, d), [-e.lx, 0, -e.lz], cel, BRANCO);
    fach.quad(em(l1, ya, -d), em(l1, ya, d), em(l1, yb, -d), em(l1, yb, d), [e.lx, 0, e.lz], cel, BRANCO);
    fach.quad(em(l0, yb, -d), em(l1, yb, -d), em(l0, yb, d), em(l1, yb, d), [0, 1, 0], cel, BRANCO);
    fach.quad(em(l0, ya, -d), em(l1, ya, -d), em(l0, ya, d), em(l1, ya, d), [0, -1, 0], cel, BRANCO);
  };
  // pilares (deixam a rua e os passeios livres) e colunas à frente
  for (const l of [-1, 1]) {
    caixa(l * 5.2, l * 9.6, 0, 16, 3.2, cant);
    for (const c of [6.2, 8.6]) caixa(l * c - 0.45, l * c + 0.45, 0, 14.5, 3.9, cant);
  }
  // arco: degraus a fechar por cima da rua
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI;
    const l0 = -Math.cos(a0) * 5.2, l1 = -Math.cos(a1) * 5.2, ym = 10 + Math.min(Math.sin(a0), Math.sin(a1)) * 5.2;
    caixa(l0, l1, ym, 16, 3.2, cant);
  }
  caixa(-10.2, 10.2, 16, 17.2, 3.8, corn);
  caixa(-7, 7, 17.2, 22, 2.6, cant);
  caixa(-7.4, 7.4, 22, 22.8, 3, corn);
  caixa(-2.2, 2.2, 22.8, 27.5, 1.6, cant);
}

// ---------- as cidades ----------
// «extra» acrescenta os marcos; ctx.marcos(f) dá as posições (em metros) dessa fração da volta dentro do troço.
export const CIDADES = {
  porto: {
    frente: 7.5, fundo: 10, largura: [4.6, 7.6], travessa: [95, 6], estrada: 'paralelo', consolas: true,
    estilo: {
      andares: [3, 6], varandas: 9, lojas: 0.5, azulejo: 0.4, vao: 2.5, corrida: 0.35, rcPedra: 0.45, madeira: true, alternar: false,
      pedra: tintaDe(0xb9b6ae, 1),
      cores: [0xe8dcc0, 0xd9a441, 0xc98a5e, 0xb5523f, 0xf0ede4, 0xa9bccb, 0xe3bfa8, 0xcfc8ae, 0xb9c4a0, 0xd9a09a, 0xe6cf98, 0xa64a3c],
    },
    extra(u, ctx) {
      for (const s of ctx.marcos(0.17)) ponteDeFerro(u, ctx, s, ctx.ladoRio, 172, 47);
      margemOposta(u, ctx, 215, [0xf2e8d2, 0xe9c46a, 0xd98a5a, 0xf4f1ea, 0xe7b7a0, 0xfaf6ee]);
    },
  },
  lisboa: {
    frente: 7.5, fundo: 13, largura: [13, 20], travessa: [74, 9], estrada: 'asfalto',
    estilo: {
      andares: [5, 5], varandas: 1, lojas: 0.6, azulejo: 0.12, vao: 2.9, rcPedra: 1, frisos: true, trapeiras: true, ultimoBaixo: true,
      pedra: tintaDe(0xf0e8d4, 1),
      cores: [0xf3e2a8, 0xf6ecd0, 0xf0d7b4, 0xe8c1b0, 0xdfe6ea, 0xf3e2a8, 0xfaf4e4, 0xe9d28a],
    },
    // a Praça do Comércio: arcadas amarelas junto ao rio, antes do arco
    arcada: (f) => f > 0.015 && f < 0.105,
    extra(u, ctx) {
      for (const s of ctx.marcos(0.112)) arcoTriunfal(u, ctx, s);
      // elétricos amarelos parados em algumas travessas
      const r = aleatorio(ctx.semente * 17 + ctx.k * 31);
      for (let s = Math.ceil(ctx.s0 / 150) * 150 + 40; s < ctx.s1; s += 150) {
        const lado = r() < 0.5 ? -1 : 1;
        if (ctx.temRio(s, lado) || ctx.fracao(s) < 0.12) continue;
        eletrico(u, ctx, s, lado * (4.9 + r() * 0.2));
      }
    },
  },
};

// A outra margem do rio (Gaia, Cacilhas): encosta com casario, a uns 200 m.
function margemOposta(u, ctx, dist, cores) {
  const { fach, telh } = u, lado = ctx.ladoRio;
  const r = aleatorio(ctx.semente * 71 + ctx.k * 13);
  const terra = tintaDe(0x6c7a4c, 1), liso = uvCel('liso');
  for (let s = ctx.s0; s < ctx.s1 - 1; s += 40) {
    const s2 = Math.min(ctx.s1, s + 40);
    if (!ctx.temRio(s, lado) || !ctx.temRio(s2, lado)) continue;
    const y0 = ctx.aguaY;
    // encosta em três patamares
    const niveis = [[dist - 14, -3], [dist + 30, 9], [dist + 80, 26], [dist + 170, 52], [dist + 420, 70]];
    for (let i = 0; i < niveis.length - 1; i++) {
      const [la, ya] = niveis[i], [lb, yb] = niveis[i + 1];
      const a = u.ponto(s, lado * la), b = u.ponto(s2, lado * la), c = u.ponto(s, lado * lb), d = u.ponto(s2, lado * lb);
      fach.quad([a[0], y0 + ya, a[1]], [b[0], y0 + ya, b[1]], [c[0], y0 + yb, c[1]], [d[0], y0 + yb, d[1]], [0, 1, 0], liso, terra);
    }
    // casario em filas, virado para o rio
    [[dist, 2.5], [dist + 26, 9], [dist + 56, 18], [dist + 92, 29], [dist + 140, 43]].forEach(([lat, alt], nf) => {
      let p = s;
      while (p < s2 - 2) {
        const larg = 6 + r() * 9, f = Math.min(s2, p + larg);
        if (r() < 0.82) {
          const A = u.ponto(p, lado * lat), B = u.ponto(f, lado * lat), e = u.eixo((p + f) / 2);
          predio(fach, telh, { A: [A[0], A[1]], B: [B[0], B[1]], nx: -lado * e.lx, nz: -lado * e.lz, fundo: 10, base: y0 + alt, chao: y0 + alt - 6, andares: 2 + Math.floor(r() * 3),
            cor: tintaDe(cores[Math.floor(r() * cores.length)], 0.9 + r() * 0.15), estilo: { lojas: 0, varandas: 0, portadas: 0 }, simples: true, vao: 4.4, empenaE: true, empenaD: true }, r);
        }
        p = f + (r() < 0.3 ? 3 + r() * 8 : 0);
      }
    });
  }
}

// Elétrico amarelo de Lisboa, parado junto ao passeio.
function eletrico(u, ctx, s, lat) {
  const { fach } = u;
  const comp = 8.4, larg = 2.3, alt = 3.1;
  const a = u.eixo(s), b = u.eixo(s + comp);
  const cel = uvCel('eletrico');
  const P = (e, l, y) => [e.x + e.lx * l, e.y + 0.42 + y, e.z + e.lz * l];
  const l0 = lat - Math.sign(lat) * larg / 2, l1 = lat + Math.sign(lat) * larg / 2;
  const n = [a.lx, 0, a.lz], sg = Math.sign(lat);
  fach.quad(P(a, l0, 0), P(b, l0, 0), P(a, l0, alt), P(b, l0, alt), [-sg * n[0], 0, -sg * n[2]], cel, BRANCO);
  fach.quad(P(a, l1, 0), P(b, l1, 0), P(a, l1, alt), P(b, l1, alt), [sg * n[0], 0, sg * n[2]], cel, BRANCO);
  // topos: usa-se um sexto da célula (uma janela e o amarelo por baixo)
  const topo = [cel[0], cel[1], cel[0] + (cel[2] - cel[0]) / 6, cel[3]];
  fach.quad(P(a, l0, 0), P(a, l1, 0), P(a, l0, alt), P(a, l1, alt), [a.lz, 0, -a.lx], topo, BRANCO);
  fach.quad(P(b, l0, 0), P(b, l1, 0), P(b, l0, alt), P(b, l1, alt), [-a.lz, 0, a.lx], topo, BRANCO);
  // tejadilho e rodado
  const corn = uvCel('cornija');
  fach.quad(P(a, l0, alt), P(b, l0, alt), P(a, l1, alt), P(b, l1, alt), [0, 1, 0], corn, BRANCO);
  u.ferro.barra(P(a, lat, -0.2), P(b, lat, -0.2), larg * 0.8, 0.5, [0, 0, 1, 1]);
  u.ferro.barra(P(u.eixo(s + comp / 2), lat, alt), P(u.eixo(s + comp / 2), lat, alt + 2.2), 0.08, 0.08, [0, 0, 1, 1]);
}
