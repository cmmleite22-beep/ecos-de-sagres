// Luz Falsa — desenho do Ilhéu da Bruma na TV (Canvas 2D, sem bibliotecas: as TVs com Chromecast são fracas).
// A parte fixa (mar, ilha, caminhos, salas) é pintada uma vez numa tela escondida; em cada frame só se juntam
// o feixe do farol, o nevoeiro, os vultos e os avisos.
import { SALAS, IDS, CAMINHOS, ALCAPOES, anguloFeixe, BEAM_HALF } from '../mapa.js';

const W = 1600, H = 900;
// contorno da ilha (à mão, no mesmo espaço das salas)
const COSTA = [[170, 650], [140, 470], [210, 300], [360, 140], [560, 110], [760, 160], [960, 150], [1150, 90], [1330, 60], [1480, 120],
  [1490, 300], [1420, 480], [1440, 640], [1370, 820], [1150, 860], [930, 830], [720, 800], [520, 820], [330, 870], [190, 800]];
const ROCHAS = [[1530, 520], [1560, 600], [1510, 680], [1580, 420]];

function curva(ctx, pts, dx = 0, dy = 0, k = 1) {
  const cx = 800, cy = 470;
  const P = pts.map(([x, y]) => [cx + (x - cx) * k + dx, cy + (y - cy) * k + dy]);
  ctx.beginPath();
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (i === 0) ctx.moveTo(m[0], m[1]); else ctx.quadraticCurveTo(a[0], a[1], m[0], m[1]);
  }
  const a = P[0], b = P[1];
  ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  ctx.closePath();
}

export class Ilha {
  constructor(canvas, nomeSala) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.nomeSala = nomeSala;
    this.flashes = [];   // vultos mostrados pelo feixe
    this.fogs = Array.from({ length: 9 }, (_, i) => ({ x: (i * 211) % W, y: 120 + ((i * 337) % 700), r: 160 + (i % 3) * 60, v: 8 + (i % 4) * 4 }));
    this.resize();
    addEventListener('resize', () => this.resize());
    this.paintStatic();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, window.IS_CAST ? 1 : 2);
    this.c.width = Math.round(innerWidth * dpr); this.c.height = Math.round(innerHeight * dpr);
    const s = Math.min(this.c.width / W, this.c.height / H);
    this.view = { s, ox: (this.c.width - W * s) / 2, oy: (this.c.height - H * s) / 2 };
  }
  relabel() { this.paintStatic(); }
  paintStatic() {
    const off = this.off = document.createElement('canvas');
    off.width = W; off.height = H;
    const g = off.getContext('2d');
    // mar
    const sea = g.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#0a1a33'); sea.addColorStop(1, '#06122a');
    g.fillStyle = sea; g.fillRect(0, 0, W, H);
    // rebentação + ilha
    g.fillStyle = 'rgba(160,200,230,.12)'; curva(g, COSTA, 0, 0, 1.05); g.fill();
    g.fillStyle = '#5b4a36'; curva(g, COSTA, 0, 10); g.fill();          // falésia
    const land = g.createRadialGradient(800, 420, 100, 800, 470, 800);
    land.addColorStop(0, '#3f6b3a'); land.addColorStop(1, '#2a4a2c');
    g.fillStyle = land; curva(g, COSTA); g.fill();
    g.fillStyle = 'rgba(214,190,140,.55)'; curva(g, [[1080, 800], [1300, 760], [1380, 820], [1150, 860]]); g.fill(); // praia do cais
    // pedras e erva
    for (let i = 0; i < 140; i++) {
      const x = 200 + ((i * 97) % 1250), y = 130 + ((i * 53) % 700);
      g.fillStyle = i % 3 ? 'rgba(20,40,20,.25)' : 'rgba(120,110,90,.25)';
      g.beginPath(); g.arc(x, y, 3 + (i % 4), 0, 7); g.fill();
    }
    // rochas onde os navios encalham
    g.fillStyle = '#2b2a2f';
    for (const [x, y] of ROCHAS) { g.beginPath(); g.moveTo(x - 22, y + 12); g.lineTo(x - 6, y - 18); g.lineTo(x + 16, y - 6); g.lineTo(x + 24, y + 12); g.fill(); }
    // caminhos
    g.strokeStyle = 'rgba(230,210,160,.55)'; g.lineWidth = 7; g.setLineDash([16, 12]); g.lineCap = 'round';
    for (const [a, b] of CAMINHOS) { g.beginPath(); g.moveTo(SALAS[a].x, SALAS[a].y); g.lineTo(SALAS[b].x, SALAS[b].y); g.stroke(); }
    g.setLineDash([]);
    // salas
    for (const id of IDS) {
      const s = SALAS[id];
      g.fillStyle = 'rgba(10,20,30,.55)'; g.beginPath(); g.arc(s.x, s.y + 6, 50, 0, 7); g.fill();
      g.fillStyle = s.lit ? '#efe2c0' : '#a99a86'; g.beginPath(); g.arc(s.x, s.y, 46, 0, 7); g.fill();
      g.strokeStyle = '#3a2c1c'; g.lineWidth = 4; g.stroke();
      g.font = '46px "Noto Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s.icon, s.x, s.y + 3);
      if (ALCAPOES.includes(id)) { /* os alçapões são segredo: não se desenham */ }
      const label = this.nomeSala(id);
      g.font = '800 26px Nunito, sans-serif';
      g.lineWidth = 6; g.strokeStyle = 'rgba(5,10,20,.85)'; g.strokeText(label, s.x, s.y + 74);
      g.fillStyle = '#fff6e0'; g.fillText(label, s.x, s.y + 74);
    }
    // torre do farol
    const f = SALAS.farol;
    g.save(); g.translate(f.x + 70, f.y - 30);
    g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(-14, 40); g.lineTo(-9, -30); g.lineTo(9, -30); g.lineTo(14, 40); g.fill();
    g.fillStyle = '#d33'; g.fillRect(-11, -8, 22, 10); g.fillRect(-13, 18, 26, 10);
    g.fillStyle = '#333'; g.fillRect(-12, -40, 24, 10);
    g.restore();
  }
  // vultos: o feixe passou por uma sala
  flash(room, n) { this.flashes.push({ room, n, t: performance.now() }); }

  draw(st, clock) {
    const { ctx } = this, { s, ox, oy } = this.view;
    const t = performance.now() / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050c1c'; ctx.fillRect(0, 0, this.c.width, this.c.height);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.drawImage(this.off, 0, 0);
    // ondas
    ctx.strokeStyle = 'rgba(150,190,230,.10)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = 40 + i * 160, ph = t * 0.6 + i;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, y + Math.sin(x / 90 + ph) * 6);
      ctx.stroke();
    }
    const sabo = st?.sabo, play = st && ['play', 'roles'].includes(st.phase);
    const apagao = sabo?.kind === 'apagao';
    const f = SALAS.farol, fx = f.x + 70, fy = f.y - 65;
    // feixe
    if (!apagao) {
      const a = anguloFeixe(clock);
      const len = 1900;
      const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, len);
      grad.addColorStop(0, 'rgba(255,240,170,.55)'); grad.addColorStop(0.5, 'rgba(255,240,170,.18)'); grad.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.arc(fx, fy, len, a - BEAM_HALF, a + BEAM_HALF); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(fx, fy, 12 + Math.sin(t * 6) * 2, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(180,20,20,.12)'; ctx.fillRect(0, 0, W, H);
      // a luz falsa dos piratas, na costa, a enganar o navio
      ctx.fillStyle = `rgba(255,120,40,${0.5 + Math.sin(t * 8) * 0.3})`; ctx.beginPath(); ctx.arc(1450, 600, 10, 0, 7); ctx.fill();
    }
    // navio: ao largo; no apagão aproxima-se das rochas
    let sx, sy;
    if (apagao) { const k = 1 - (sabo.left / 45); sx = 1590 - k * 50; sy = 110 + k * 440; }
    else { sx = ((t * 12) % (W + 200)) - 100; sy = 40; }
    this.ship(ctx, sx, sy, apagao);
    // vultos do feixe
    const now = performance.now();
    this.flashes = this.flashes.filter((fl) => now - fl.t < 2600);
    for (const fl of this.flashes) {
      const r = SALAS[fl.room], al = Math.min(1, (2600 - (now - fl.t)) / 600);
      ctx.globalAlpha = al;
      ctx.fillStyle = 'rgba(255,245,200,.25)'; ctx.beginPath(); ctx.arc(r.x, r.y, 70, 0, 7); ctx.fill();
      if (fl.n === null) { this.bubble(ctx, r.x, r.y - 80, '?'); }
      else {
        const n = fl.n, sp = 22;
        for (let i = 0; i < Math.min(n, 6); i++) this.vulto(ctx, r.x - ((Math.min(n, 6) - 1) * sp) / 2 + i * sp, r.y - 74);
        this.bubble(ctx, r.x + 64, r.y - 92, String(n));
      }
      ctx.globalAlpha = 1;
    }
    // portas trancadas
    if (sabo?.kind === 'portas' && sabo.room) { const r = SALAS[sabo.room]; this.bubble(ctx, r.x, r.y - 70, '🔒', '#c33'); }
    if (apagao) {
      for (const part of ['farol', 'radio']) { const r = SALAS[part]; this.bubble(ctx, r.x - 60, r.y - 50, sabo.parts?.[part] ? '✅' : '❗', sabo.parts?.[part] ? '#2a7' : '#c33'); }
    }
    // nevoeiro
    const dense = sabo?.kind === 'nevoeiro';
    for (const fg of this.fogs) {
      fg.x += fg.v / 60; if (fg.x - fg.r > W) fg.x = -fg.r;
      const gr = ctx.createRadialGradient(fg.x, fg.y, 0, fg.x, fg.y, fg.r * (dense ? 1.7 : 1));
      gr.addColorStop(0, `rgba(200,210,225,${dense ? 0.45 : 0.12})`); gr.addColorStop(1, 'rgba(200,210,225,0)');
      ctx.fillStyle = gr; ctx.fillRect(fg.x - fg.r * 2, fg.y - fg.r * 2, fg.r * 4, fg.r * 4);
    }
    if (!play) { ctx.fillStyle = 'rgba(3,8,18,.55)'; ctx.fillRect(0, 0, W, H); }
  }
  vulto(ctx, x, y) {
    ctx.fillStyle = 'rgba(15,18,28,.95)';
    ctx.beginPath(); ctx.arc(x, y - 18, 7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 9, y + 10); ctx.quadraticCurveTo(x, y - 22, x + 9, y + 10); ctx.fill();
    ctx.fillRect(x - 11, y - 26, 22, 4); // chapéu de oleado
  }
  bubble(ctx, x, y, text, bg = '#fff3c4') {
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x, y, 24, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = bg === '#fff3c4' ? '#1b1b1b' : '#fff';
    ctx.font = '800 28px Nunito, "Noto Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
  }
  ship(ctx, x, y, danger) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(performance.now() / 400) * (danger ? 0.12 : 0.04));
    ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.lineTo(24, 14); ctx.lineTo(-24, 14); ctx.fill();
    ctx.fillStyle = '#eee6d0'; ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(-2, -40); ctx.lineTo(24, -6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(-6, -32); ctx.lineTo(-28, -6); ctx.fill();
    ctx.restore();
  }
}
