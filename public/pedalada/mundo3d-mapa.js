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
      const o = { pisos: e[0], esc: e[1], tipo: e[2], pts, x0, x1, z0, z1, cx: cx / pts.length, cz: cz / pts.length, id: total++ };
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

// Relevo ao longe: toda a grelha, com menos pontos, um pouco afundada (e bem afundada junto ao percurso, onde o
// terreno pormenorizado dos troços a tapa). y = (altitude − alt0) × ampliação, como a estrada.
export function malhaLonge(mapa, perfil, o) {
  const rv = mapa.relevo, salto = o.leve ? 4 : 2, nx = Math.floor((rv.nx - 1) / salto) + 1, nz = Math.floor((rv.nz - 1) / salto) + 1;
  const pos = new Float32Array(nx * nz * 3), cor = new Float32Array(nx * nz * 3);
  // distância de cada ponto ao percurso (amostrado de 40 em 40 m)
  const t = perfil.trajeto, n = t.x.length - 1, de = Math.max(1, Math.round(40 / (t.passo || 10)));
  const ex = [], ez = [];
  for (let k = 0; k < n; k += de) { ex.push(t.x[k]); ez.push(t.z[k]); }
  const c = new THREE.Color(), verde = new THREE.Color(o.erva), rocha = new THREE.Color(o.rocha), areia = new THREE.Color(0xd9cba0), casas = new THREE.Color(0xb9b2a4), nev = new THREE.Color(o.nevoa);
  const alt = (i, j) => mapa.alt[Math.min(rv.nz - 1, j) * rv.nx + Math.min(rv.nx - 1, i)] / 10;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const gi = i * salto, gj = j * salto, x = rv.x0 + gi * rv.cel, z = rv.z0 + gj * rv.cel;
    // a altitude mais baixa da vizinhança: a malha grossa nunca fica acima do terreno fino
    let a = 1e9, aMax = -1e9;
    for (let dj = -salto; dj <= salto; dj += salto) for (let di = -salto; di <= salto; di += salto) { const v = alt(Math.max(0, gi + di), Math.max(0, gj + dj)); a = Math.min(a, v); aMax = Math.max(aMax, v); }
    let d2 = 1e18;
    for (let k = 0; k < ex.length; k++) { const dx = ex[k] - x, dz = ez[k] - z, d = dx * dx + dz * dz; if (d < d2) d2 = d; }
    const d = Math.sqrt(d2), perto = 1 - Math.max(0, Math.min(1, (d - 430) / 170));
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
