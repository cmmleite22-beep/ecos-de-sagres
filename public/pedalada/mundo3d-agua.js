// Rios e cascatas da Pedalada: uma ribeira que atravessa a estrada por baixo de uma ponte de pedra e, nas que têm
// cascata, cai de um degrau de rocha do lado de cima, para um poço junto à estrada. O leito é escavado no terreno
// (ajustar), a água segue o leito a descer, e somPerto diz quão perto se está, para o som da água acompanhar.
import * as THREE from 'three';
import { suave } from './mundo3d-modelos.js';
import * as FX from './mundo3d-efeitos.js';

const PASSO = 4, ALT_QUEDA = 13, Q0 = 24, Q1 = 27.5; // a cascata cai num degrau de rocha entre 24 e 27,5 m da estrada, do lado de cima

// dep = { pt(s), base(s, lat, wx, wz, yE): terreno sem água, limite(s): [esq, dir], semente }
export function preparar(perfil, dep) {
  const lista = [];
  for (const a of perfil.info.aguas || []) {
    const s = Math.round((a.f * perfil.volta) / 10) * 10;
    const p = dep.pt(s), lx = Math.cos(p.rumo), lz = Math.sin(p.rumo);
    // corre do lado que sobe para o lado que desce
    const fl = Math.sin(s / 1300 + dep.semente) > 0 ? -1 : 1;
    const lim = dep.limite(s);
    const LU = Math.min(170, (fl > 0 ? lim[0] : lim[1]) - 12), LD = Math.min(190, (fl > 0 ? lim[1] : lim[0]) - 12);
    if (LU < 30 || LD < 30) continue;
    const cascata = !!a.cascata && LU > 70;
    // BTT: riachos e ribeiras de serra, estreitos e pouco fundos, com uma ponte de madeira para o trilho
    const ponte = perfil.pontes && perfil.pontes.find((b) => b.s === s);
    // (num vau o trilho entra na água: a ribeira corre por cima do caminho, pouco funda)
    const btt = !!ponte, vau = !!(ponte && ponte.tipo === 'vau'), meiaA = vau ? 1.5 : a.ribeira ? 1.6 : 0.6, prof = vau ? -0.12 : a.ribeira ? 1.3 : 0.8;
    const y0 = p.y - (btt ? prof : 3.6);
    const hb = (lp) => { const lat = lp * fl; return dep.base(s, lat, p.x + lx * lat, p.z + lz * lat, p.y); };
    const nU = Math.ceil(LU / PASSO), nD = Math.ceil(LD / PASSO);
    const niv = new Float32Array(nU + nD + 1);
    niv[nU] = y0;
    const plano = btt ? 4 : 8; // no BTT a água só fica à mesma altura por baixo da ponte
    for (let i = 1; i <= nD; i++) { const lp = i * PASSO; niv[nU + i] = lp <= plano ? y0 : Math.min(niv[nU + i - 1] - 0.03 * PASSO, hb(lp) - (btt ? 0.6 : 1.0)); }
    // (os ribeiros de serra descem a pique: no BTT a água sobe com a encosta, senão corria num rego fundo que não se via)
    for (let i = 1; i <= nU; i++) { const lp = -i * PASSO; niv[nU - i] = lp >= -plano ? y0 : niv[nU - i + 1] + Math.max(0.06, Math.min(btt ? 1.6 : 0.4, hb(lp) - (btt ? 0.6 : 1.0) - niv[nU - i + 1])); }
    const f = { s, fl, cascata, LU, LD, nU, niv, x: p.x, y: p.y, z: p.z, lx, lz, tx: -lz, tz: lx, y0, btt, vau, meiaA, ponte: ponte ? ponte.meia : 0, grande: !!a.ribeira };
    f.nivel = (lp) => {
      const q = Math.max(0, Math.min(niv.length - 1.001, lp / PASSO + nU)), i = Math.floor(q);
      return niv[i] + (niv[i + 1] - niv[i]) * (q - i) + (cascata ? ALT_QUEDA * suave(Q0, Q1, -lp) : 0);
    };
    lista.push(f);
  }
  return lista;
}

// altura do terreno com o leito escavado (e o degrau de rocha da cascata levantado)
export function ajustar(lista, volta, h, s, lat) {
  const sv = ((s % volta) + volta) % volta;
  for (const f of lista) {
    let d = Math.abs(sv - f.s); d = Math.min(d, volta - d);
    if (d > 150) continue;
    const lp = lat * f.fl;
    if (lp < -f.LU - 25 || lp > f.LD + 25) continue;
    if (f.cascata) h += ALT_QUEDA * suave(Q0, Q1, -lp) * (1 - suave(40, 130, d)) * (1 - 0.55 * suave(70, 170, -lp));
    const poco = f.cascata && lp > -Q0 - 0.5 && lp < -8.5 ? 10 : 0;
    const dd = Math.max(0, d - poco);
    const fim = suave(f.LD, f.LD + 25, lp) + suave(f.LU, f.LU + 25, -lp);
    // (o leito fica 1 m abaixo da água, como nas outras ribeiras: entre as colunas do terreno, que ao longe estão
    // espaçadas, a água ficava tapada. Por baixo de água a margem é a pique; acima, suave, para a água se ver de longe)
    if (f.btt) { const d1 = f.meiaA + 0.625, fundo = f.vau ? -0.45 : -1.0; h = Math.min(h, f.nivel(lp) + (d < d1 ? fundo + 1.6 * Math.max(0, d - f.meiaA) : 0.35 * (d - d1)) + fim * 40); continue; }
    h = Math.min(h, f.nivel(lp) - 1.2 + 0.27 * Math.min(dd, 10) + Math.max(0, dd - 10) * 0.45 + fim * 40);
  }
  return h;
}

function local(f, x, z) { const dx = x - f.x, dz = z - f.z; return [(dx * f.lx + dz * f.lz) * f.fl, dx * f.tx + dz * f.tz]; }

// (x, z) está dentro do leito, do poço ou em cima da ponte? (para não pôr lá árvores, muros nem casas)
export function dentro(lista, x, z) {
  for (const f of lista) {
    const [lp, t] = local(f, x, z);
    if (lp < -f.LU - 5 || lp > f.LD + 5) continue;
    if (f.btt) { if (Math.abs(t) < f.meiaA + 4 || (Math.abs(lp) < 3 && Math.abs(t) < f.ponte + 1)) return true; continue; }
    if (Math.abs(t) < (f.cascata && lp < -6 && lp > -Q1 - 6 ? 17 : Math.abs(lp) < 12 ? 16 : 7.5)) return true;
  }
  return false;
}

// quanto se ouve de ribeira e de cascata em (x, z): 0 a 1
export function somPerto(lista, x, z) {
  let ribeiro = 0, cascata = 0, grande = 0;
  for (const f of lista) {
    const [lp, t] = local(f, x, z);
    const dr = Math.hypot(t, lp - Math.max(-f.LU, Math.min(f.LD, lp)));
    const r = Math.pow(Math.max(0, 1 - dr / (f.btt && !f.grande ? 36 : 48)), 1.6);
    if (r > ribeiro) { ribeiro = r; grande = f.btt && !f.grande ? 0 : 1; }
    if (f.cascata) cascata = Math.max(cascata, Math.pow(Math.max(0, 1 - Math.hypot(t, lp + 26) / 120), 2));
  }
  return { ribeiro, cascata, grande };
}

export function materiais(leve, matPedra) {
  const rio = FX.criarMaterialAgua(leve, { rio: true });
  rio.uniforms.rasa.value.set(0x6f8f6a); rio.uniforms.funda.value.set(0x1f4038); rio.userData.fixo = true; rio.uniforms.corrente.value.set(0, 1.5);
  const queda = FX.criarMaterialQueda();
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c2 = cv.getContext('2d'), gr = c2.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, 64, 64);
  const nevoa = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.5 });
  const sombra = new THREE.MeshBasicMaterial({ color: 0x15130f });
  return { rio, queda, nevoa, pedra: matPedra, sombra };
}

class Tiras {
  constructor() { this.p = []; this.u = []; this.i = []; }
  quad(a, b, c, d, uv) { // a, b em baixo; c, d em cima; duas faces
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d); this.u.push(uv[0], uv[1], uv[2], uv[1], uv[0], uv[3], uv[2], uv[3]);
    this.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  malha(mat, sombra) {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = !!sombra; m.receiveShadow = !!sombra;
    return m;
  }
}

// o que se vê de cada ribeira no troço [s0, s1): água, queda, ponte de pedra e guardas
export function construir(lista, mats, ctx) {
  const { s0, s1, volta, pt } = ctx;
  const grupo = new THREE.Group();
  for (const f of lista) {
    for (let n = Math.floor(s0 / volta); n * volta + f.s < s1; n++) {
      const sr = n * volta + f.s;
      if (sr < s0) continue;
      const agua = new Tiras(), queda = new Tiras(), pedra = new Tiras(), escuro = new Tiras();
      const W = (lp, t, y) => { const lat = lp * f.fl; return [f.x + f.lx * lat + f.tx * t, y, f.z + f.lz * lat + f.tz * t]; };
      // largura que cabe no leito (por dentro das curvas as faixas do terreno apertam)
      const pa = pt(sr - 10), pb = pt(sr + 10);
      const aperto = (lp) => { const lat = lp * f.fl; const d = (q) => Math.hypot(q.x + Math.cos(q.rumo) * lat - (f.x + f.lx * lat), q.z + Math.sin(q.rumo) * lat - (f.z + f.lz * lat)) / 10; return Math.max(0.3, Math.min(1, d(pa), d(pb))); };
      const meia = f.btt ? (lp) => (f.meiaA + 0.65) * aperto(lp) * (1 - 0.6 * (suave(f.LD - 30, f.LD, lp) + suave(f.LU - 30, f.LU, -lp))) : (lp) => (f.cascata && lp > -Q0 && lp < -9 ? 11.5 * suave(-8, -13, lp) * (1 - 0.35 * suave(-17, -Q0, lp)) + 3.8 : 3.8) * aperto(lp) * (1 - 0.6 * (suave(f.LD - 30, f.LD, lp) + suave(f.LU - 30, f.LU, -lp)));
      let ant = null;
      for (let lp = -f.LU; lp <= f.LD + 0.01; lp = Math.round((lp + (lp > -Q1 - 0.6 && lp < -Q0 + 0.2 ? 0.5 : lp > -Q1 - 4 && lp < -6 ? 1.5 : PASSO)) * 100) / 100) {
        const naQ = f.cascata && lp >= -Q1 - 0.01 && lp <= -Q0 + 0.01;
        const y = f.nivel(lp) + (naQ ? 0.25 + 0.9 * Math.sin(Math.PI * (lp + Q1) / (Q1 - Q0)) : 0.02), w = meia(lp) * (naQ ? 0.8 : 1);
        const at = { lp, a: W(lp, -w * f.fl, y), b: W(lp, w * f.fl, y) }; // (com a corrente ao contrário, a ordem das margens troca: senão a água ficava virada para baixo e não se via)
        if (ant) {
          const naQueda = f.cascata && ant.lp >= -Q1 - 0.01 && lp <= -Q0 + 0.01;
          if (naQueda) queda.quad(at.a, at.b, ant.a, ant.b, [0, (lp + Q1) / (Q1 - Q0), 1, (ant.lp + Q1) / (Q1 - Q0)]);
          else agua.quad(ant.a, ant.b, at.a, at.b, [0, ant.lp / 8, 1, lp / 8]);
        }
        ant = at;
      }
      if (f.btt && !f.vau) pontePedonal(f, sr, pt, mats, grupo);
      // ponte: muros de face com arco, abóbada escura por baixo e guardas de pedra
      const ya = f.y0, arco = (t) => (Math.abs(t) < 3.9 ? ya + 2.5 * Math.sqrt(1 - (t / 3.9) * (t / 3.9)) : null);
      for (const lado of f.btt ? [] : [-1, 1]) {
        let pAnt = null;
        for (let t = -22; t <= 22.01; t += Math.abs(t) < 4.4 ? 0.65 : 2) {
          const q = pt(sr + t), lx = Math.cos(q.rumo), lz = Math.sin(q.rumo);
          const em = (lat, y) => [q.x + lx * lat, y, q.z + lz * lat];
          const yv = arco(t), yb = yv == null ? ya - 2.2 : yv;
          const at = { t, cima: em(lado * 5.9, q.y - 0.06), baixo: em(lado * 5.9, yb), fundo: em(-lado * 5.9, yb), g0: em(lado * 4.85, q.y - 0.1), g1: em(lado * 4.85, q.y + 0.85), g2: em(lado * 5.3, q.y + 0.85), g3: em(lado * 5.3, q.y - 0.1) };
          if (pAnt) {
            const u0 = pAnt.t / 2.2, u1 = t / 2.2;
            pedra.quad(lado > 0 ? pAnt.baixo : at.baixo, lado > 0 ? at.baixo : pAnt.baixo, lado > 0 ? pAnt.cima : at.cima, lado > 0 ? at.cima : pAnt.cima, [u0, (pAnt.baixo[1] - ya) / 2.2, u1, (pAnt.cima[1] - ya) / 2.2]);
            if (lado > 0 && (arco(t) != null || arco(pAnt.t) != null)) escuro.quad(at.baixo, pAnt.baixo, at.fundo, pAnt.fundo, [0, 0, 1, 1]);
            if (Math.abs(t) <= 16.01 && Math.abs(pAnt.t) <= 16.01) {
              const A = pAnt, B = at;
              pedra.quad(lado > 0 ? B.g0 : A.g0, lado > 0 ? A.g0 : B.g0, lado > 0 ? B.g1 : A.g1, lado > 0 ? A.g1 : B.g1, [u0, 0, u1, 0.43]);
              pedra.quad(lado > 0 ? A.g3 : B.g3, lado > 0 ? B.g3 : A.g3, lado > 0 ? A.g2 : B.g2, lado > 0 ? B.g2 : A.g2, [u0, 0, u1, 0.43]);
              pedra.quad(lado > 0 ? A.g1 : B.g1, lado > 0 ? B.g1 : A.g1, lado > 0 ? A.g2 : B.g2, lado > 0 ? B.g2 : A.g2, [u0, 0, u1, 0.2]);
            }
          }
          pAnt = at;
        }
      }
      const junta = (m, ordem) => { if (m) { if (ordem) m.renderOrder = ordem; grupo.add(m); } };
      junta(pedra.malha(mats.pedra, true)); junta(escuro.malha(mats.sombra, false));
      junta(agua.malha(mats.rio, false), 2); junta(queda.malha(mats.queda, false), 3);
      if (f.cascata) {
        for (let k = 0; k < 4; k++) {
          const sp = new THREE.Sprite(mats.nevoa);
          const p = W(-Q0 + 1.5 - k * 0.6, (k - 1.5) * 2.4, f.nivel(-Q0 + 2) + 1.2 + (k % 2) * 0.9);
          sp.position.set(p[0], p[1], p[2]); sp.scale.set(7 + k, 4.5 + k * 0.5, 1); sp.renderOrder = 4;
          grupo.add(sp);
        }
      }
    }
  }
  return grupo;
}

// ponte de madeira do trilho de BTT: o tabuleiro de tábuas é o próprio caminho (feito no mundo 3D); aqui ficam as vigas,
// as testeiras, os prumos e os corrimãos dos dois lados, e as estacas que descem até ao leito
function pontePedonal(f, sr, pt, mats, grupo) {
  const T = new Tiras(), L = f.ponte, w = 0.9;
  const em = (t, lat, dy) => { const q = pt(sr + t); return [q.x + Math.cos(q.rumo) * lat, q.y + dy, q.z + Math.sin(q.rumo) * lat]; };
  // barrote ao longo da ponte (secção retangular): lat ± b, dy0..dy1
  const barrote = (lat, b, dy0, dy1, t0, t1) => {
    for (let t = t0; t < t1 - 0.01; t += 0.5) {
      const u = Math.min(t1, t + 0.5), uv = [t / 1.1, 0, u / 1.1, (dy1 - dy0) / 1.1 + 0.05];
      T.quad(em(t, lat - b, dy0), em(u, lat - b, dy0), em(t, lat - b, dy1), em(u, lat - b, dy1), uv);
      T.quad(em(u, lat + b, dy0), em(t, lat + b, dy0), em(u, lat + b, dy1), em(t, lat + b, dy1), uv);
      T.quad(em(t, lat - b, dy1), em(u, lat - b, dy1), em(t, lat + b, dy1), em(u, lat + b, dy1), [t / 1.1, 0, u / 1.1, 0.08]);
      T.quad(em(t, lat + b, dy0), em(u, lat + b, dy0), em(t, lat - b, dy0), em(u, lat - b, dy0), [t / 1.1, 0, u / 1.1, 0.08]);
    }
  };
  // prumo ou estaca vertical
  const prumo = (t, lat, a, dy0, dy1) => {
    const c = [[-a, -a], [a, -a], [a, a], [-a, a]];
    for (let k = 0; k < 4; k++) {
      const p0 = c[k], p1 = c[(k + 1) % 4];
      T.quad(em(t + p0[0], lat + p0[1], dy0), em(t + p1[0], lat + p1[1], dy0), em(t + p0[0], lat + p0[1], dy1), em(t + p1[0], lat + p1[1], dy1), [0, 0, 0.12, (dy1 - dy0) / 1.1]);
    }
    T.quad(em(t - a, lat - a, dy1), em(t + a, lat - a, dy1), em(t - a, lat + a, dy1), em(t + a, lat + a, dy1), [0, 0, 0.1, 0.1]);
  };
  for (const lado of [-1, 1]) {
    barrote(lado * (w + 0.02), 0.025, -0.24, 0.05, -L, L); // testeira do tabuleiro
    barrote(lado * 0.55, 0.07, -0.42, -0.02, -L - 0.4, L + 0.4); // viga
    const n = Math.max(2, Math.round((2 * L) / 1.3));
    for (let k = 0; k <= n; k++) prumo(-L + 0.1 + (k * (2 * L - 0.2)) / n, lado * (w + 0.08), 0.045, -0.24, 1.02);
    barrote(lado * (w + 0.08), 0.05, 0.96, 1.06, -L + 0.05, L - 0.05); // corrimão
    barrote(lado * (w + 0.1), 0.025, 0.46, 0.54, -L + 0.05, L - 0.05); // travessa a meio
    // estacas até ao leito (nas pontas e, nas ribeiras, também a meio)
    for (const t of f.grande ? [-L + 0.5, 0, L - 0.5] : [-L + 0.5, L - 0.5]) {
      const q = pt(sr + t);
      prumo(t, lado * 0.55, 0.08, f.y0 - q.y - 0.6, -0.4);
    }
  }
  const m = T.malha(mats.madeira || mats.pedra, true);
  if (m) grupo.add(m);
}
