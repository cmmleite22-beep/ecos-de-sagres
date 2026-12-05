// Circuitos reais da Pedalada: relevo, água e edifícios tirados de mapas (ver tools/pedalada-viana).
// O relevo é uma grelha de altitudes (Copernicus DEM); os edifícios são os contornos do OpenStreetMap junto ao percurso.
// Aqui ficam a leitura dos ficheiros, as consultas rápidas (altitude num sítio, parte da estrada mais próxima, sítio
// ocupado por um edifício) e a malha do relevo ao longe (a serra, a outra margem do rio).
import * as THREE from 'three';

const CEL_ESTRADA = 24, CEL_EDIF = 32;

export async function carregar(R, perfil, C, base) {
  const [bin, ed] = await Promise.all([
    fetch(base + R.relevo.ficheiro).then((r) => { if (!r.ok) throw new Error('relevo ' + r.status); return r.arrayBuffer(); }),
    fetch(base + R.edificios).then((r) => { if (!r.ok) throw new Error('edifícios ' + r.status); return r.json(); }),
  ]);
  const rv = R.relevo, alt = new Int16Array(bin), nx = rv.nx, nz = rv.nz;
  if (alt.length !== nx * nz) throw new Error('relevo com tamanho errado');
  // altitude (m) em (x, z), interpolada; fora da grelha vale a da borda
  function altEm(x, z) {
    const u = Math.max(0, Math.min(nx - 1.001, (x - rv.x0) / rv.cel)), v = Math.max(0, Math.min(nz - 1.001, (z - rv.z0) / rv.cel));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * nx + i;
    return ((alt[o] * (1 - a) + alt[o + 1] * a) * (1 - b) + (alt[o + nx] * (1 - a) + alt[o + nx + 1] * a) * b) / 10;
  }
  // pontos da estrada numa grelha, para saber depressa qual é a parte da volta mais próxima de um sítio
  const t = perfil.trajeto || C.trajeto(perfil), n = t.x.length - 1, passo = t.passo || perfil.passo;
  const grelha = new Map();
  const chave = (i, j) => i * 65536 + j;
  for (let k = 0; k < n; k++) {
    const c = chave(Math.floor(t.x[k] / CEL_ESTRADA) + 32768, Math.floor(t.z[k] / CEL_ESTRADA) + 32768);
    let l = grelha.get(c); if (!l) grelha.set(c, (l = [])); l.push(k);
  }
  const _r = { d: 1e9, s: 0, k: -1 };
  // devolve a distância (até CEL_ESTRADA) ao ponto mais próximo da estrada e a sua posição na volta, em metros
  function estradaPerto(x, z) {
    const ci = Math.floor(x / CEL_ESTRADA) + 32768, cj = Math.floor(z / CEL_ESTRADA) + 32768;
    let m = CEL_ESTRADA * CEL_ESTRADA, mk = -1;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const l = grelha.get(chave(i, j)); if (!l) continue;
      for (const k of l) { const dx = t.x[k] - x, dz = t.z[k] - z, d = dx * dx + dz * dz; if (d < m) { m = d; mk = k; } }
    }
    if (mk < 0) { _r.d = 1e9; _r.k = -1; return _r; }
    // afina com os dois segmentos vizinhos (os pontos estão de 5 em 5 m)
    let melhor = m, sM = mk * passo;
    for (const a of [mk - 1, mk]) {
      const i0 = (a + n) % n, i1 = (i0 + 1) % n, ex = t.x[i1] - t.x[i0], ez = t.z[i1] - t.z[i0], l2 = ex * ex + ez * ez || 1;
      const f = Math.max(0, Math.min(1, ((x - t.x[i0]) * ex + (z - t.z[i0]) * ez) / l2)), dx = t.x[i0] + ex * f - x, dz = t.z[i0] + ez * f - z, d = dx * dx + dz * dz;
      if (d <= melhor) { melhor = d; sM = (i0 + f) * passo; }
    }
    _r.d = Math.sqrt(melhor); _r.s = sM; _r.k = mk;
    return _r;
  }
  // edifícios: por troço de 400 m, com o contorno em metros e a caixa que o contém
  const porTroco = new Map(), celulas = new Map();
  let total = 0;
  for (const k in ed.lista) {
    const lista = ed.lista[k].map((e) => {
      const pts = [];
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, cx = 0, cz = 0;
      for (let i = 3; i < e.length; i += 2) { const x = e[i] / 10, z = e[i + 1] / 10; pts.push([x, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += x; cz += z; }
      const o = { pisos: e[0], esc: e[1], tipo: e[2] & 7, cor: e[2] >> 3, pts, x0, x1, z0, z1, cx: cx / pts.length, cz: cz / pts.length, id: total++ };
      for (let i = Math.floor(x0 / CEL_EDIF); i <= Math.floor(x1 / CEL_EDIF); i++) for (let j = Math.floor(z0 / CEL_EDIF); j <= Math.floor(z1 / CEL_EDIF); j++) {
        const c = chave(i + 32768, j + 32768); let l = celulas.get(c); if (!l) celulas.set(c, (l = [])); l.push(o);
      }
      return o;
    });
    porTroco.set(Number(k), lista);
  }
  function dentro(o, x, z) {
    let c = false;
    for (let i = 0, j = o.pts.length - 1; i < o.pts.length; j = i++) {
      const a = o.pts[i], b = o.pts[j];
      if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  // há um edifício em (x, z)? (com uma margem à volta, para as copas das árvores não entrarem pelas paredes)
  function ocupado(x, z, margem) {
    const m = margem || 0, l = celulas.get(chave(Math.floor(x / CEL_EDIF) + 32768, Math.floor(z / CEL_EDIF) + 32768));
    if (!l) return false;
    for (const o of l) {
      if (x < o.x0 - m || x > o.x1 + m || z < o.z0 - m || z > o.z1 + m) continue;
      if (dentro(o, x, z)) return true;
      if (m) for (const [dx, dz] of [[m, 0], [-m, 0], [0, m], [0, -m]]) if (dentro(o, x + dx, z + dz)) return true;
    }
    return false;
  }
  // quão construído é o sítio (0 a 1): conta os edifícios das células vizinhas; serve para calcetar o chão das ruas
  function urbano(x, z) {
    let c = 0;
    const ci = Math.floor(x / CEL_EDIF) + 32768, cj = Math.floor(z / CEL_EDIF) + 32768;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const l = celulas.get(chave(i, j)); if (l) c += l.length; }
    return Math.min(1, c / 14);
  }
  // ---------- paisagem urbana do mapa: margens (linha de água), jardins, relvados e praças ----------
  const dm = (l, i0) => { const r = []; for (let i = i0; i + 1 < l.length; i += 2) r.push([l[i] / 10, l[i + 1] / 10]); return r; };
  const margensT = new Map(), celMargem = new Map();
  for (const k in ed.margens || {}) margensT.set(Number(k), ed.margens[k].map((l) => {
    const m = { cais: l[0] === 1, pts: dm(l, 1) };
    for (let i = 0; i + 1 < m.pts.length; i++) {
      const a = m.pts[i], b = m.pts[i + 1], sg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], cais: m.cais };
      for (let ci = Math.floor((Math.min(a[0], b[0]) - 26) / CEL_EDIF); ci <= Math.floor((Math.max(a[0], b[0]) + 26) / CEL_EDIF); ci++) for (let cj = Math.floor((Math.min(a[1], b[1]) - 26) / CEL_EDIF); cj <= Math.floor((Math.max(a[1], b[1]) + 26) / CEL_EDIF); cj++) {
        const c = chave(ci + 32768, cj + 32768); let q = celMargem.get(c); if (!q) celMargem.set(c, (q = [])); q.push(sg);
      }
    }
    return m;
  }));
  const _m = { d: 0, cais: false };
  // margem mais próxima (até 26 m): d > 0 em terra, d < 0 na água (a água fica do lado (tz, −tx) de cada pedaço)
  function margem(x, z) {
    const q = celMargem.get(chave(Math.floor(x / CEL_EDIF) + 32768, Math.floor(z / CEL_EDIF) + 32768));
    if (!q) return null;
    let m = 26 * 26, sM = null, lado = 1;
    for (const sg of q) {
      const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, l2 = ex * ex + ez * ez || 1, f = Math.max(0, Math.min(1, ((x - sg.ax) * ex + (z - sg.az) * ez) / l2));
      const dx = x - (sg.ax + ex * f), dz = z - (sg.az + ez * f), d = dx * dx + dz * dz;
      if (d < m) { m = d; sM = sg; lado = dx * ez - dz * ex > 0 ? -1 : 1; }
    }
    if (!sM) return null;
    _m.d = Math.sqrt(m) * lado; _m.cais = sM.cais;
    return _m;
  }
  const zonasT = new Map(), celZona = new Map();
  for (const k in ed.zonas || {}) zonasT.set(Number(k), ed.zonas[k].map((l) => {
    const pts = dm(l, 1); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, area = 0;
    pts.forEach((q, i) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); const b = pts[(i + 1) % pts.length]; area += q[0] * b[1] - b[0] * q[1]; });
    const o = { tipo: l[0], pts, x0, x1, z0, z1, area: Math.abs(area) / 2 };
    for (let i = Math.floor(x0 / CEL_EDIF); i <= Math.floor(x1 / CEL_EDIF); i++) for (let j = Math.floor(z0 / CEL_EDIF); j <= Math.floor(z1 / CEL_EDIF); j++) { const c = chave(i + 32768, j + 32768); let q = celZona.get(c); if (!q) celZona.set(c, (q = [])); q.push(o); }
    return o;
  }));
  // tipo de chão do mapa em (x, z): 'j' jardim, 'r' relvado, 'f' canteiro, 'p' praça; null se não houver
  function chaoEm(x, z) {
    const q = celZona.get(chave(Math.floor(x / CEL_EDIF) + 32768, Math.floor(z / CEL_EDIF) + 32768));
    if (!q) return null;
    let r = null;
    for (const o of q) if (x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1 && dentro(o, x, z)) { if (o.tipo !== 'p') return o.tipo; r = 'p'; }
    return r;
  }
  const pontosT = (o) => { const r = new Map(); for (const k in o || {}) r.set(Number(k), dm(o[k], 0)); return r; };
  const linhasT = (o) => { const r = new Map(); for (const k in o || {}) r.set(Number(k), o[k].map((l) => dm(l, 0))); return r; };
  const bancosT = pontosT(ed.bancos), murosT = linhasT(ed.muros), pontoesT = linhasT(ed.pontoes);
  const zona = (s) => { const m = ((s % perfil.volta) + perfil.volta) % perfil.volta; return R.zonas[Math.min(R.zonas.length - 1, Math.floor(m / 100))]; };
  const piso = (s) => { const m = ((s % perfil.volta) + perfil.volta) % perfil.volta; return R.piso[Math.min(R.piso.length - 1, Math.floor(m / 100))]; };
  // zona e piso de um troço inteiro: o que mais aparece nele
  function maioria(f, s0, s1) { const c = {}; let m = null; for (let s = s0 + 50; s < s1; s += 100) { const v = f(s); c[v] = (c[v] || 0) + 1; if (!m || c[v] > c[m]) m = v; } return m; }
  return {
    R, altEm, estradaPerto, ocupado, urbano, zona, piso, relevo: rv, alt, margem, chaoEm, dentro,
    extra: (k) => ({ margens: margensT.get(k) || [], zonas: zonasT.get(k) || [], bancos: bancosT.get(k) || [], muros: murosT.get(k) || [], pontoes: pontoesT.get(k) || [] }),
    edificios: (k) => porTroco.get(k) || [], arvores: ed.arvores || [], trocoDados: ed.troco || 400,
    zonaDoTroco: (s0, s1) => maioria(zona, s0, s1), pisoDoTroco: (s0, s1) => maioria(piso, s0, s1),
  };
}

// Mapa livre (ver circuito-fragoso.js): em vez de uma volta fixa há uma rede de caminhos, e a linha por onde se vai muda com
// as escolhas do jogador. As consultas passam a ser por sítio: o caminho da rede mais próximo (qualquer um, não só aquele
// por onde se vai), e os edifícios e os outros caminhos que cabem a cada troço da linha.
export async function carregarRede(R, perfil, C, base) {
  const [bin, ed] = await Promise.all([
    fetch(base + R.relevo.ficheiro).then((r) => { if (!r.ok) throw new Error('relevo ' + r.status); return r.arrayBuffer(); }),
    fetch(base + R.edificios).then((r) => { if (!r.ok) throw new Error('edifícios ' + r.status); return r.json(); }),
  ]);
  const rv = R.relevo, alt = new Int16Array(bin), nx = rv.nx, nz = rv.nz;
  if (alt.length !== nx * nz) throw new Error('relevo com tamanho errado');
  function altEm(x, z) {
    const u = Math.max(0, Math.min(nx - 1.001, (x - rv.x0) / rv.cel)), v = Math.max(0, Math.min(nz - 1.001, (z - rv.z0) / rv.cel));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * nx + i;
    return ((alt[o] * (1 - a) + alt[o + 1] * a) * (1 - b) + (alt[o + nx] * (1 - a) + alt[o + nx + 1] * a) * b) / 10;
  }
  const chave = (i, j) => i * 65536 + j;
  // ---- pontos de todos os caminhos, de ~6 em 6 m ----
  const G = perfil.rede, MEIA = { A: C.PISOS.asfalto.meia, P: C.PISOS.paralelo.meia, E: C.PISOS.estradao.meia, S: C.PISOS.single.meia };
  const PX = [], PZ = [], PH = [], PE = [], grelha = new Map(), deAresta = [];
  for (const e of G.arestas) {
    const n = Math.max(1, Math.ceil(e.L / 6)), i0 = PX.length;
    let j = 1;
    for (let k = 0; k <= n; k++) {
      const t = (e.L * k) / n;
      while (j < e.s.length - 1 && e.s[j] < t) j++;
      const f = e.s[j] > e.s[j - 1] ? (t - e.s[j - 1]) / (e.s[j] - e.s[j - 1]) : 0, x = e.x[j - 1] + (e.x[j] - e.x[j - 1]) * f, z = e.z[j - 1] + (e.z[j] - e.z[j - 1]) * f;
      const c = chave(Math.floor(x / CEL_ESTRADA) + 32768, Math.floor(z / CEL_ESTRADA) + 32768);
      let l = grelha.get(c); if (!l) grelha.set(c, (l = [])); l.push(PX.length);
      PX.push(x); PZ.push(z); PH.push(e.h[j - 1] + (e.h[j] - e.h[j - 1]) * f); PE.push(e.i);
    }
    deAresta.push([i0, PX.length - 1]);
  }
  const _r = { d: 1e9, s: 0, k: -1, alt: 0, meia: 2.5, piso: 'A', e: -1, p: -1 };
  // o ponto de caminho mais próximo (até 24 m): distância, altitude do caminho aí, meia largura e piso
  function estradaPerto(x, z) {
    const ci = Math.floor(x / CEL_ESTRADA) + 32768, cj = Math.floor(z / CEL_ESTRADA) + 32768;
    let m = CEL_ESTRADA * CEL_ESTRADA, mk = -1;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const l = grelha.get(chave(i, j)); if (!l) continue;
      for (const k of l) { const dx = PX[k] - x, dz = PZ[k] - z, d = dx * dx + dz * dz; if (d < m) { m = d; mk = k; } }
    }
    _r.k = -1; _r.p = mk;
    if (mk < 0) { _r.d = 1e9; _r.e = -1; return _r; }
    let melhor = m, h = PH[mk];
    for (const a of [mk - 1, mk]) {
      if (a < 0 || a + 1 >= PX.length || PE[a] !== PE[mk] || PE[a + 1] !== PE[mk]) continue;
      const ex = PX[a + 1] - PX[a], ez = PZ[a + 1] - PZ[a], l2 = ex * ex + ez * ez || 1;
      const f = Math.max(0, Math.min(1, ((x - PX[a]) * ex + (z - PZ[a]) * ez) / l2)), dx = PX[a] + ex * f - x, dz = PZ[a] + ez * f - z, d = dx * dx + dz * dz;
      if (d <= melhor) { melhor = d; h = PH[a] + (PH[a + 1] - PH[a]) * f; }
    }
    const e = G.arestas[PE[mk]];
    _r.d = Math.sqrt(melhor); _r.alt = h; _r.e = e.i; _r.piso = e.piso; _r.meia = MEIA[e.piso] || 2.5;
    return _r;
  }
  // a parte da linha (entre sA e sB) mais próxima de um sítio: { s, d }
  const _q = { s: 0, d: 1e9 };
  function rotaPerto(x, z, sA, sB) {
    const t = perfil.trajeto, i0 = Math.max(0, Math.floor(sA / t.passo)), i1 = Math.min(t.x.length - 2, Math.ceil(sB / t.passo));
    let m = 1e18, mi = i0;
    for (let i = i0; i <= i1; i++) { const dx = t.x[i] - x, dz = t.z[i] - z, d = dx * dx + dz * dz; if (d < m) { m = d; mi = i; } }
    let sM = mi * t.passo;
    for (const a of [mi - 1, mi]) {
      if (a < i0 || a + 1 > i1) continue;
      const ex = t.x[a + 1] - t.x[a], ez = t.z[a + 1] - t.z[a], l2 = ex * ex + ez * ez || 1, f = Math.max(0, Math.min(1, ((x - t.x[a]) * ex + (z - t.z[a]) * ez) / l2));
      const dx = t.x[a] + ex * f - x, dz = t.z[a] + ez * f - z, d = dx * dx + dz * dz;
      if (d <= m) { m = d; sM = (a + f) * t.passo; }
    }
    _q.s = sM; _q.d = Math.sqrt(m);
    return _q;
  }
  // ---- edifícios, por quadrículas ----
  const QUAD = ed.quad || 200, quads = new Map(), celulas = new Map();
  let total = 0;
  for (const k in ed.celulas) {
    const [qi, qj] = k.split(',').map(Number);
    quads.set(chave(qi + 32768, qj + 32768), ed.celulas[k].map((e) => {
      const pts = [];
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, cx = 0, cz = 0;
      for (let i = 3; i < e.length; i += 2) { const x = e[i] / 10, z = e[i + 1] / 10; pts.push([x, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += x; cz += z; }
      const o = { pisos: e[0], esc: e[1], tipo: e[2] & 7, cor: e[2] >> 3, pts, x0, x1, z0, z1, cx: cx / pts.length, cz: cz / pts.length, id: total++ };
      for (let i = Math.floor(x0 / CEL_EDIF); i <= Math.floor(x1 / CEL_EDIF); i++) for (let j = Math.floor(z0 / CEL_EDIF); j <= Math.floor(z1 / CEL_EDIF); j++) {
        const c = chave(i + 32768, j + 32768); let l = celulas.get(c); if (!l) celulas.set(c, (l = [])); l.push(o);
      }
      return o;
    }));
  }
  function dentro(o, x, z) {
    let c = false;
    for (let i = 0, j = o.pts.length - 1; i < o.pts.length; j = i++) {
      const a = o.pts[i], b = o.pts[j];
      if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function ocupado(x, z, margem) {
    const m = margem || 0, l = celulas.get(chave(Math.floor(x / CEL_EDIF) + 32768, Math.floor(z / CEL_EDIF) + 32768));
    if (!l) return false;
    for (const o of l) {
      if (x < o.x0 - m || x > o.x1 + m || z < o.z0 - m || z > o.z1 + m) continue;
      if (dentro(o, x, z)) return true;
      if (m) for (const [dx, dz] of [[m, 0], [-m, 0], [0, m], [0, -m]]) if (dentro(o, x + dx, z + dz)) return true;
    }
    return false;
  }
  function urbano(x, z) {
    let c = 0;
    const ci = Math.floor(x / CEL_EDIF) + 32768, cj = Math.floor(z / CEL_EDIF) + 32768;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const l = celulas.get(chave(i, j)); if (l) c += l.length; }
    return Math.min(1, c / 14);
  }
  // quadrículas tocadas por um troço da linha (com folga)
  function quadsDoTroco(s0, s1, folga, lado, fn) {
    const t = perfil.trajeto, vistos = new Set();
    for (let s = s0; s <= s1; s += 20) {
      const i = Math.min(t.x.length - 1, Math.round(s / t.passo)), x = t.x[i], z = t.z[i];
      for (let a = Math.floor((x - folga) / lado); a <= Math.floor((x + folga) / lado); a++) for (let b = Math.floor((z - folga) / lado); b <= Math.floor((z + folga) / lado); b++) {
        const c = chave(a + 32768, b + 32768); if (!vistos.has(c)) { vistos.add(c); fn(c); }
      }
    }
  }
  // um sítio cabe ao troço [s0, s1) se a parte da linha mais próxima dele (700 m para cada lado) estiver nesse troço
  function cabe(x, z, s0, s1, dMax) { const q = rotaPerto(x, z, s0 - 700, s1 + 700); return q.d < dMax && q.s >= s0 && q.s < s1 ? q.d : -1; }
  function edificiosDoTroco(s0, s1) {
    const l = [];
    quadsDoTroco(s0, s1, 240, QUAD, (c) => { for (const o of quads.get(c) || []) if (cabe(o.cx, o.cz, s0, s1, 230) >= 0) l.push(o); });
    return l;
  }
  // o que há à beira das ruas vistas uma a uma (muros, sebes, vinhas…): cada linha cabe ao troço que lhe passa mais perto
  const bermas = (R.bermas || []).map((l) => { const pts = []; for (let i = 1; i < l.length; i += 2) pts.push([l[i] / 10, l[i + 1] / 10]); return { tipo: l[0], pts, m: pts[pts.length >> 1] }; });
  const extraDoTroco = (s0, s1) => (bermas.length ? { margens: [], zonas: [], bancos: [], muros: [], pontoes: [], bermas: bermas.filter((b) => cabe(b.m[0], b.m[1], s0, s1, 120) >= 0) } : vazio);
  // os outros caminhos à vista de um troço (os que não são a linha por onde se vai): [{ piso, meia, pts: [[x, z, altitude], ...] }]
  function caminhosDoTroco(s0, s1) {
    const marc = new Map();
    quadsDoTroco(s0, s1, 170, CEL_ESTRADA, (c) => {
      for (const k of grelha.get(c) || []) { const d = cabe(PX[k], PZ[k], s0, s1, 160); if (d >= 1.2) { let l = marc.get(PE[k]); if (!l) marc.set(PE[k], (l = new Map())); l.set(k, d); } }
    });
    const saida = [];
    marc.forEach((conj, ei) => {
      const [i0, i1] = deAresta[ei], e = G.arestas[ei];
      let run = null;
      for (let k = i0; k <= i1 + 1; k++) {
        if (k <= i1 && conj.has(k)) { if (!run) { run = []; if (k > i0) run.push([PX[k - 1], PZ[k - 1], PH[k - 1], 0]); } run.push([PX[k], PZ[k], PH[k], conj.get(k)]); }
        else if (run) { if (k <= i1) run.push([PX[k], PZ[k], PH[k], 0]); if (run.length > 1) saida.push({ piso: e.piso, meia: MEIA[e.piso] || 2.5, pts: run }); run = null; }
      }
    });
    return saida;
  }
  const zona = (s) => perfil.zonas[Math.max(0, Math.min(perfil.zonas.length - 1, Math.floor(s / perfil.passo)))] || 'a';
  function zonaDoTroco(s0, s1) { C.garantirRede(perfil, s1); const c = {}; let m = null; for (let s = s0 + 50; s < s1; s += 100) { const v = zona(s); c[v] = (c[v] || 0) + 1; if (!m || c[v] > c[m]) m = v; } return m || 'a'; }
  const vazio = { margens: [], zonas: [], bancos: [], muros: [], pontoes: [] };
  return {
    R, rede: true, altEm, estradaPerto, rotaPerto, ocupado, urbano, zona, piso: () => 'a', relevo: rv, alt, margem: () => null, chaoEm: () => null, dentro,
    extra: () => vazio, extraDoTroco, edificios: () => [], edificiosDoTroco, caminhosDoTroco, arvores: {}, trocoDados: 400, zonaDoTroco, pisoDoTroco: () => 'a',
  };
}

// Relevo ao longe: toda a grelha, com menos pontos, um pouco afundada (e bem afundada junto ao percurso, onde o
// terreno pormenorizado dos troços a tapa). y = (altitude − alt0) × ampliação, como a estrada.
export function malhaLonge(mapa, perfil, o) {
  const rv = mapa.relevo, salto = o.leve ? 4 : 2, nx = Math.floor((rv.nx - 1) / salto) + 1, nz = Math.floor((rv.nz - 1) / salto) + 1;
  const pos = new Float32Array(nx * nz * 3), cor = new Float32Array(nx * nz * 3);
  // distância de cada ponto ao percurso (amostrado de 40 em 40 m)
  const t = perfil.trajeto, n = t.x.length - 1, de = Math.max(1, Math.round(40 / (t.passo || 10)));
  const ex = [], ez = [];
  if (!mapa.rede) for (let k = 0; k < n; k += de) { ex.push(t.x[k]); ez.push(t.z[k]); }
  const c = new THREE.Color(), verde = new THREE.Color(o.erva), rocha = new THREE.Color(o.rocha), areia = new THREE.Color(0xd9cba0), casas = new THREE.Color(0xb9b2a4), nev = new THREE.Color(o.nevoa);
  const alt = (i, j) => mapa.alt[Math.min(rv.nz - 1, j) * rv.nx + Math.min(rv.nx - 1, i)] / 10;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const gi = i * salto, gj = j * salto, x = rv.x0 + gi * rv.cel, z = rv.z0 + gj * rv.cel;
    // a altitude mais baixa da vizinhança: a malha grossa nunca fica acima do terreno fino
    let a = 1e9, aMax = -1e9;
    for (let dj = -salto; dj <= salto; dj += salto) for (let di = -salto; di <= salto; di += salto) { const v = alt(Math.max(0, gi + di), Math.max(0, gj + dj)); a = Math.min(a, v); aMax = Math.max(aMax, v); }
    let d2 = 1e18;
    if (!mapa.rede) for (let k = 0; k < ex.length; k++) { const dx = ex[k] - x, dz = ez[k] - z, d = dx * dx + dz * dz; if (d < d2) d2 = d; }
    // (no mapa livre a linha muda: a malha fica toda 7 m abaixo do terreno fino, que a tapa onde existe)
    const d = Math.sqrt(d2), perto = mapa.rede ? 0.12 : 1 - Math.max(0, Math.min(1, (d - 430) / 170));
    const p = (j * nx + i) * 3;
    pos[p] = x; pos[p + 2] = z;
    pos[p + 1] = (a - o.alt0) * o.ex - 2.5 - perto * (38 + (aMax - a) * o.ex);
    const incl = (aMax - a) / (rv.cel * salto * 2);
    c.copy(verde).multiplyScalar(0.8 + 0.25 * Math.sin(x * 0.011 + z * 0.017) * Math.sin(z * 0.009));
    if (incl > 0.42) c.lerp(rocha, Math.min(1, (incl - 0.42) * 3));
    if (a < 2.5) c.lerp(areia, 1 - Math.max(0, (a - 1) / 1.5));
    if (mapa.urbano(x, z) > 0.4) c.lerp(casas, 0.55);
    c.lerp(nev, 0.18);
    cor[p] = c.r; cor[p + 1] = c.g; cor[p + 2] = c.b;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, cc = a + nx, dd = cc + 1; idx.push(a, cc, b, b, cc, dd); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.frustumCulled = false; m.receiveShadow = false;
  return m;
}
