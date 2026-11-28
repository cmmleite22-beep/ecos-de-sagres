// Luz Falsa — minijogos das tarefas no telemóvel. Cada um é curto (5 a 15 s) e só usa toques.
// abrir(tipo, tarefa, area, T, feito) → função para limpar. area.__finish() acaba logo (testes).
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch {} };

// ícones dos minijogos de tocar: [antes, depois]
const TAPS = { rede: ['🕳️', '🧵'], regar: ['🥀', '🌱'], conchas: ['🐚', '✨'], lampioes: ['🕯️', '🔥'] };

export function abrir(tipo, tarefa, area, T, feito) {
  area.innerHTML = ''; area.className = 'mg mg-' + tipo;
  let ended = false; const timers = [];
  const done = () => { if (ended) return; ended = true; buzz([40, 30, 80]); area.classList.add('ok'); timers.push(setTimeout(feito, 450)); };
  area.__finish = done;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; area.appendChild(e); return e; };
  const every = (fn, ms) => { const id = setInterval(fn, ms); timers.push({ i: id }); return id; };
  const clean = () => { ended = true; for (const t of timers) { if (t && t.i) clearInterval(t.i); else clearTimeout(t); } area.innerHTML = ''; };

  switch (tipo) {
    // esfregar a lente até desaparecerem as manchas
    case 'rub': {
      const lens = el('div', 'lens');
      const spots = Array.from({ length: 7 }, () => {
        const s = document.createElement('i'); s.dataset.life = '12';
        s.style.left = rnd(12, 78) + '%'; s.style.top = rnd(12, 78) + '%'; lens.appendChild(s); return s;
      });
      const rub = (e) => {
        const r = lens.getBoundingClientRect();
        for (const s of spots) {
          if (+s.dataset.life <= 0) continue;
          const b = s.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
          if (Math.hypot(e.clientX - cx, e.clientY - cy) < r.width * 0.14) {
            const l = +s.dataset.life - 1; s.dataset.life = l; s.style.opacity = Math.max(0, l / 12);
          }
        }
        if (spots.every((s) => +s.dataset.life <= 0)) done();
      };
      lens.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') rub(e); });
      lens.addEventListener('pointerdown', (e) => { lens.setPointerCapture?.(e.pointerId); rub(e); });
      break;
    }
    // manter o dedo até a chama chegar à zona verde, e largar
    case 'hold': {
      const meter = el('div', 'meter', '<div class="zone"></div><i></i>');
      const btn = el('button', 'holdbtn', '🕯️');
      let v = 0, holding = false;
      const fill = meter.querySelector('i');
      every(() => { if (holding) { v = Math.min(100, v + 2.2); if (v >= 100) { v = 0; holding = false; buzz(120); } } fill.style.height = v + '%'; }, 30);
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); holding = true; });
      const up = () => { if (!holding) return; holding = false; if (v >= 68 && v <= 86) done(); else { v = 0; buzz(80); } };
      btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
      break;
    }
    // tocar nos números por ordem
    case 'order': {
      let next = 1;
      const grid = el('div', 'grid');
      for (const n of shuffle([1, 2, 3, 4, 5, 6])) {
        const b = document.createElement('button'); b.textContent = n; b.className = 'num';
        b.onclick = () => {
          if (n === next) { b.classList.add('on'); next++; buzz(10); if (next > 6) done(); }
          else { next = 1; buzz(100); grid.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); }
        };
        grid.appendChild(b);
      }
      break;
    }
    // acertar na frequência e esperar um segundo
    case 'tune': {
      const target = Math.round(rnd(15, 85));
      const wave = el('div', 'wave', '<svg viewBox="0 0 300 80" preserveAspectRatio="none"><path class="t"/><path class="m"/></svg>');
      const slider = el('input', 'slider'); slider.type = 'range'; slider.min = 0; slider.max = 100; slider.value = target > 50 ? 5 : 95;
      const pT = wave.querySelector('.t'), pM = wave.querySelector('.m');
      const path = (f) => { let d = 'M0 40'; for (let x = 0; x <= 300; x += 5) d += ` L${x} ${40 + Math.sin(x / (4 + f / 6)) * 28}`; return d; };
      pT.setAttribute('d', path(target));
      let good = 0;
      every(() => {
        const v = +slider.value; pM.setAttribute('d', path(v));
        const close = Math.abs(v - target) <= 3; wave.classList.toggle('close', close);
        good = close ? good + 1 : 0; if (good >= 10) done();
      }, 100);
      break;
    }
    // ver a sequência de bandeiras e repeti-la
    case 'simon': {
      const cols = ['#e8483f', '#3d8bfd', '#3fbf6a', '#f4c430'];
      const seq = Array.from({ length: 4 }, () => Math.floor(Math.random() * 4));
      const info = el('p', 'hint', '…');
      const grid = el('div', 'flags');
      const btns = cols.map((c, i) => { const b = document.createElement('button'); b.style.background = c; b.textContent = '🚩'; b.onclick = () => press(i); grid.appendChild(b); return b; });
      let pos = 0, showing = true;
      const flash = (i) => { btns[i].classList.add('lit'); timers.push(setTimeout(() => btns[i].classList.remove('lit'), 380)); };
      const show = () => {
        showing = true; pos = 0; info.textContent = T('mg.watch');
        seq.forEach((i, k) => timers.push(setTimeout(() => flash(i), 600 + k * 650)));
        timers.push(setTimeout(() => { showing = false; info.textContent = T('mg.repeat'); }, 600 + seq.length * 650));
      };
      const press = (i) => {
        if (showing || ended) return; flash(i);
        if (seq[pos] === i) { pos++; buzz(10); if (pos >= seq.length) done(); }
        else { buzz(150); info.textContent = '✗'; timers.push(setTimeout(show, 700)); showing = true; }
      };
      show();
      break;
    }
    // rodar o dedo à volta (enrolar o cabo, moer o milho)
    case 'circle': {
      const wheel = el('div', 'wheel', `<b>${tarefa === 'milho' ? '🌽' : '🪢'}</b><i></i>`);
      const prog = wheel.querySelector('i');
      let last = null, total = 0;
      const ang = (e) => { const r = wheel.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
      wheel.addEventListener('pointerdown', (e) => { wheel.setPointerCapture?.(e.pointerId); last = ang(e); });
      wheel.addEventListener('pointermove', (e) => {
        if (last === null) return;
        const a = ang(e); let d = a - last; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
        total += Math.abs(d); last = a;
        wheel.querySelector('b').style.transform = `rotate(${total}rad)`;
        prog.style.setProperty('--p', Math.min(1, total / (Math.PI * 6)));
        if (total >= Math.PI * 6) done();
      });
      const up = () => { last = null; };
      wheel.addEventListener('pointerup', up); wheel.addEventListener('pointercancel', up);
      break;
    }
    // tocar em todos os alvos
    case 'taps': {
      const [a, b] = TAPS[tarefa] || ['⭕', '✅'];
      const field = el('div', 'field');
      let left = 6;
      for (let i = 0; i < 6; i++) {
        const t = document.createElement('button'); t.textContent = a;
        t.style.left = (8 + (i % 3) * 30 + rnd(-4, 4)) + '%'; t.style.top = (12 + Math.floor(i / 3) * 42 + rnd(-6, 6)) + '%';
        t.onclick = () => { if (t.disabled) return; t.disabled = true; t.textContent = b; buzz(15); if (--left === 0) done(); };
        field.appendChild(t);
      }
      break;
    }
    // bombear depressa até encher
    case 'pump': {
      const tank = el('div', 'tank', '<i></i>');
      const btn = el('button', 'pumpbtn', '⬇️');
      let v = 0; const fill = tank.querySelector('i');
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); v = Math.min(100, v + 9); buzz(8); if (v >= 100) done(); });
      every(() => { if (!ended) v = Math.max(0, v - 1.2); fill.style.height = v + '%'; }, 100);
      break;
    }
  }
  return clean;
}

// botão de «manter premido» (reparar o farol, papel secreto): chama feito ao fim de ms
export function segurar(btn, ms, feito, onChange) {
  let t0 = 0, raf = 0;
  const step = () => {
    const p = Math.min(1, (performance.now() - t0) / ms);
    btn.style.setProperty('--p', p); onChange?.(p);
    if (p >= 1) { t0 = 0; feito(); return; }
    raf = requestAnimationFrame(step);
  };
  const down = (e) => { e.preventDefault(); t0 = performance.now(); raf = requestAnimationFrame(step); };
  const up = () => { cancelAnimationFrame(raf); t0 = 0; btn.style.setProperty('--p', 0); onChange?.(0); };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
  btn.__finish = feito;
}
