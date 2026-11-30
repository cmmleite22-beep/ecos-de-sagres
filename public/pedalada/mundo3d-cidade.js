// Cidades da Pedalada (Ribeira do Porto, Baixa de Lisboa): ruas com prédios dos dois lados, passeios de
// calçada portuguesa, telhados de telha e os marcos de cada cidade. Usa as texturas dos gráficos novos
// (mundo3d-real.js); cada troço do mundo fica com dois ou três desenhos (fachadas, telhados, ferro).
import * as THREE from 'three';

const E = 0.004; // margem dentro de cada célula do atlas, para as vizinhas não sangrarem
// células do atlas de fachadas (coluna, linha a contar de cima); ver tools/pedalada-real/montar.py
const CEL = {
  varanda: [0, 0], janela: [1, 0], portadas: [2, 0], liso: [3, 0],
  porta: [0, 1], loja: [1, 1], arcada: [2, 1], montra: [3, 1],
  azVaranda: [0, 2], azJanela: [1, 2], azAmarelo: [2, 2], azVerde: [3, 2],
  cornija: [0, 3], cantaria: [1, 3], eletrico: [2, 3], portaVermelha: [3, 3],
};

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
        float reboco = texture2D(tMascara, vMapUv).g;
        diffuseColor.rgb *= txF.rgb * mix(vec3(1.0), vTintaF, reboco);
        #ifdef STANDARD
          // os vidros brilham com o céu; o reboco é baço
          float vidroF = (1.0 - reboco) * smoothstep(0.42, 0.2, max(txF.r, max(txF.g, txF.b))) * step(txF.r, txF.b);
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef STANDARD\nroughnessFactor = mix(roughnessFactor, 0.12, vidroF);\n#endif');
  };
  matFachada.customProgramCacheKey = () => 'fachadaCidade';
  tex.telha.repeat.set(1, 1); tex.telhaN.repeat.set(1, 1);
  const matTelhado = std({ map: tex.telha, normalMap: tex.telhaN, roughness: 0.9, metalness: 0, envMapIntensity: 0.25, color: 0xe9d6c8, side: THREE.DoubleSide });
  const matPasseio = std({ map: tex.calcada, normalMap: tex.calcadaN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.78, metalness: 0, envMapIntensity: 0.3 });
  tex.paralelo.repeat.set(2.4, 4.67); tex.paraleloN.repeat.set(2.4, 4.67);
  const matParalelo = std({ map: tex.paralelo, normalMap: tex.paraleloN, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.72, metalness: 0, envMapIntensity: 0.35, color: 0xb4b4b4 });
  const matFerro = std({ color: 0x3c4348, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.6 });
  return { matFachada, matTelhado, matPasseio, matParalelo, matFerro, leve };
}

// ---------- um prédio ----------
// f = { A, B: cantos da frente (x, z) ao nível do chão; nx, nz: normal da frente (para a rua); fundo: profundidade;
//       base: altura do passeio; chao: altura mais baixa do terreno; andares; cor (tinta); estilo }
function predio(fach, telh, f, r) {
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
  const tinta = f.cor, est = f.estilo;
  // alicerce até ao terreno (ruas inclinadas)
  if (f.chao < y0 - 0.05) fach.quad(P(0, f.chao - 1), P(larg, f.chao - 1), P(0, y0), P(larg, y0), nF, uvCel('cantaria'), BRANCO);
  const portaEm = Math.floor(r() * vaos);
  for (let v = 0; v < vaos; v++) {
    const u0 = (v / vaos) * larg, u1 = ((v + 1) / vaos) * larg;
    // rés do chão
    let cel = f.arcada ? 'arcada' : v === portaEm ? (r() < 0.5 ? 'porta' : 'portaVermelha') : est.lojas > r() ? (r() < 0.5 ? 'loja' : 'montra') : 'janela';
    if (f.simples) cel = v === portaEm ? 'porta' : 'janela';
    fach.quad(P(u0, y0), P(u1, y0), P(u0, y0 + hR), P(u1, y0 + hR), nF, uvCel(cel), cel === 'arcada' ? tinta : tinta);
    for (let a = 1; a < f.andares; a++) {
      const ya = y0 + hR + (a - 1) * hA;
      let c2;
      if (f.azulejo) c2 = f.azulejo === 'A' ? ((a + v) % 2 || f.andares < 4 ? 'azVaranda' : 'azJanela') : f.azulejo === 'B' ? 'azAmarelo' : 'azVerde';
      else c2 = f.simples ? 'janela' : est.portadas > 0 && f.portadas ? 'portadas' : a <= est.varandas ? 'varanda' : 'janela';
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

// ---------- um troço de rua ----------
// ctx = { cfg, s0, s1, k, semente, pt(s), chao(s, lat), temRio(s, lado), por(...), leve }
export function construir(cid, ctx) {
  const { cfg, s0, s1 } = ctx;
  const fach = new Pecas(true), telh = new Pecas(false), ferro = new Pecas(false);
  const eixo = (s) => { const p = ctx.pt(s); return { x: p.x, y: p.y, z: p.z, lx: Math.cos(p.rumo), lz: Math.sin(p.rumo) }; };
  const ponto = (s, lat) => { const e = eixo(s); return [e.x + e.lx * lat, e.z + e.lz * lat, e]; };
  const F = cfg.frente || 7.5;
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
            empenaE: !fila.frente || true, empenaD: !fila.frente || true,
          }, r);
          void ant; void dep;
        }
        s = fim;
      }
    });
  }
  // candeeiros de rua (os da app antiga), de 30 em 30 m, alternados
  for (let s = Math.ceil(s0 / 30) * 30; s < s1; s += 30) {
    const lado = (s / 30) % 2 ? 1 : -1;
    const [x, z, e] = ponto(s, lado * 4.5);
    ctx.por('candeeiro', null, x, e.y + 0.14, z, Math.atan2(-lado * e.lz, lado * e.lx) + Math.PI, 1, 0xffffff);
  }
  if (cfg.extra) cfg.extra({ fach, telh, ferro, ponto, eixo }, ctx);
  const grupo = new THREE.Group();
  const junta = (pecas, mat, sombra) => { const g = pecas.geo(); if (!g) return; const m = new THREE.Mesh(g, mat); m.castShadow = sombra && !cid.leve; m.receiveShadow = !cid.leve; grupo.add(m); };
  junta(fach, cid.matFachada, true); junta(telh, cid.matTelhado, true); junta(ferro, cid.matFerro, true);
  return grupo;
}

// ---------- marcos ----------
// Ponte de ferro em arco sobre o rio (Dom Luís I): tabuleiro de cima, arco, tabuleiro de baixo e pilares de cantaria.
export function ponteDeFerro(u, ctx, s, lado, vao, altura) {
  const { ferro, fach } = u;
  const e = u.eixo(s), y0 = e.y;
  const em = (lat, y, ds) => [e.x + e.lx * lat + (ds || 0) * -e.lz, y0 + y, e.z + e.lz * lat + (ds || 0) * e.lx];
  // o arco nasce no cais (fora do passeio) e acaba na outra margem; o tabuleiro de cima passa por cima da rua
  const uv = [0, 0, 1, 1], A0 = 17, A1 = 17 + vao;
  for (const ds of [-3.2, 3.2]) {
    ferro.barra(em(-lado * 46, altura, ds), em(lado * (A1 + 60), altura, ds), 0.7, 1.6, uv);
    ferro.barra(em(lado * A0, 1.6, ds), em(lado * A1, 1.6, ds), 0.5, 1.0, uv);
    const n = 22;
    let ant = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, lat = lado * (A0 + t * vao), y = 1.5 + (altura - 4.5) * 4 * t * (1 - t);
      const p = em(lat, y, ds);
      if (ant) ferro.barra(ant, p, 0.7, 1.1, uv);
      if (i > 0 && i < n) { ferro.barra(p, em(lat, altura - 0.8, ds), 0.28, 0.28, uv); if (y > 4) ferro.barra(p, em(lat, 2, ds), 0.2, 0.2, uv); }
      ant = p;
    }
  }
  for (let i = 0; i <= 26; i++) {
    const lat = lado * (-40 + (A1 + 90) * i / 26);
    ferro.barra(em(lat, altura - 0.6, -3.2), em(lat, altura - 0.6, 3.2), 0.3, 0.3, uv);
  }
  for (const ds of [-3.6, 3.6]) ferro.barra(em(-lado * 46, altura + 1.5, ds), em(lado * (A1 + 60), altura + 1.5, ds), 0.12, 0.12, uv);
  // pilares de cantaria nas duas margens, em fiadas para a pedra não esticar
  const cant = uvCel('cantaria'), pedra = [0.8, 0.78, 0.74];
  const pilar = (lat) => {
    const w = 5, d = 9;
    const c = (a, b, y) => em(lat + a * w / 2, y, b * d / 2);
    for (let ya = -12; ya < altura - 1; ya += 6) {
      const yb = Math.min(altura - 0.8, ya + 6);
      fach.quad(c(-1, -1, ya), c(1, -1, ya), c(-1, -1, yb), c(1, -1, yb), [e.lz, 0, -e.lx], cant, pedra);
      fach.quad(c(-1, 1, ya), c(1, 1, ya), c(-1, 1, yb), c(1, 1, yb), [-e.lz, 0, e.lx], cant, pedra);
      fach.quad(c(-1, -1, ya), c(-1, 1, ya), c(-1, -1, yb), c(-1, 1, yb), [-e.lx, 0, -e.lz], cant, pedra);
      fach.quad(c(1, -1, ya), c(1, 1, ya), c(1, -1, yb), c(1, 1, yb), [e.lx, 0, e.lz], cant, pedra);
    }
  };
  pilar(lado * (A0 - 3)); pilar(lado * (A1 + 3));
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
    frente: 7.5, fundo: 10, largura: [4.6, 7.6], travessa: [95, 6], estrada: 'paralelo',
    estilo: {
      andares: [3, 6], varandas: 9, portadas: 0.14, lojas: 0.55, azulejo: 0.36,
      cores: [0xf2e8d2, 0xe9c46a, 0xd98a5a, 0xc8553d, 0xf4f1ea, 0x9db7c9, 0xe7b7a0, 0xd9d2b8, 0xb5c8a0, 0xe3a3a0, 0xf0d9a0],
    },
    extra(u, ctx) {
      for (const s of ctx.marcos(0.17)) ponteDeFerro(u, ctx, s, ctx.ladoRio, 190, 46);
      margemOposta(u, ctx, 215, [0xf2e8d2, 0xe9c46a, 0xd98a5a, 0xf4f1ea, 0xe7b7a0, 0xfaf6ee]);
    },
  },
  lisboa: {
    frente: 7.5, fundo: 13, largura: [13, 20], travessa: [74, 9], estrada: 'asfalto',
    estilo: {
      andares: [5, 5], varandas: 1, portadas: 0, lojas: 0.85, azulejo: 0.12,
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
