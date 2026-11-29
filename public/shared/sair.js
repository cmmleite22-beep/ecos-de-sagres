// Botão «Sair» do comando (Risca e Arrisca e Luz Falsa).
// Toda a gente pode sair sozinha (e voltar a entrar). O anfitrião (o chefe da sala) pode ainda terminar o jogo,
// e todos voltam à sala de espera, ou desligar a TV, e o jogo fecha para todos sem ficar guardado para retomar.
// Os textos vêm de cada jogo: T('x.exit'), T('x.title'), T('x.end'), T('x.endSub'), T('x.close'), T('x.closeSub'),
// T('x.leave'), T('x.leaveSub'), T('x.leaveGuest'), T('x.cancel').

const CSS = `
#x-btn { position: fixed; bottom: max(10px, env(safe-area-inset-bottom)); left: 10px; z-index: 40; display: none;
  width: 44px; height: 44px; border: 0; border-radius: 50%; padding: 0; font: 700 1.3rem system-ui, sans-serif;
  background: rgba(20,28,48,.75); color: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.3); }
html.x-on #x-btn { display: block; }
#x-sheet { position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,.6); display: flex; align-items: flex-end; justify-content: center; }
#x-sheet.hidden { display: none; }
#x-sheet .x-box { width: 100%; max-width: 480px; background: #1b2236; color: #fff; border-radius: 18px 18px 0 0;
  padding: 18px 16px max(16px, env(safe-area-inset-bottom)); display: grid; gap: 10px; }
#x-sheet h3 { margin: 0 0 4px; font-size: 1.2rem; text-align: center; }
#x-sheet button { font: inherit; border: 0; border-radius: 14px; padding: 12px 14px; text-align: left; background: #2b3550; color: #fff; }
#x-sheet button b { display: block; font-size: 1.05rem; }
#x-sheet button small { display: block; opacity: .75; margin-top: 2px; }
#x-sheet button.x-danger { background: #8e2a26; }
#x-sheet button.x-cancel { text-align: center; background: transparent; border: 2px solid #3a4666; }
#x-sheet .hidden { display: none; }
`;

export function montarSair({ T, amLeader, emJogo, onEnd, onClose, onLeave }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button');
  btn.id = 'x-btn'; btn.type = 'button';
  const sheet = document.createElement('div');
  sheet.id = 'x-sheet'; sheet.className = 'hidden';
  sheet.innerHTML = `<div class="x-box" role="dialog" aria-modal="true">
    <h3 data-x="title"></h3>
    <button type="button" data-a="end"><b data-x="end"></b><small data-x="endSub"></small></button>
    <button type="button" data-a="close" class="x-danger"><b data-x="close"></b><small data-x="closeSub"></small></button>
    <button type="button" data-a="leave"><b data-x="leave"></b><small data-x="leaveSub"></small></button>
    <button type="button" data-a="cancel" class="x-cancel"><b data-x="cancel"></b></button>
  </div>`;
  document.body.append(btn, sheet);
  const q = (s) => sheet.querySelector(s);

  function textos() {
    btn.textContent = '⏻'; btn.title = T('x.exit'); btn.setAttribute('aria-label', T('x.exit'));
    for (const el of sheet.querySelectorAll('[data-x]')) el.textContent = T('x.' + el.dataset.x);
    if (!amLeader()) q('[data-x="leave"]').textContent = T('x.leaveGuest');
  }
  function abrir() {
    textos();
    const chefe = amLeader();
    q('[data-a="end"]').classList.toggle('hidden', !chefe || !emJogo());
    q('[data-a="close"]').classList.toggle('hidden', !chefe);
    sheet.classList.remove('hidden');
  }
  const fechar = () => sheet.classList.add('hidden');
  btn.onclick = abrir;
  sheet.onclick = (e) => {
    if (e.target === sheet) { fechar(); return; }
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    fechar();
    if (a === 'end') onEnd();
    else if (a === 'close') onClose();
    else if (a === 'leave') onLeave();
  };
  return {
    abrir, fechar, textos,
    get aberto() { return !sheet.classList.contains('hidden'); },
    // o botão só aparece depois de entrar na sala
    ligado(on) { document.documentElement.classList.toggle('x-on', !!on); if (!on) fechar(); },
  };
}

// Ecrã da TV depois de o anfitrião a desligar (no Chromecast a app fecha logo a seguir; num navegador fica este aviso).
export function ecraFim(text) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:999;display:grid;place-items:center;background:#08101f;color:#f4ead2;font:800 4vh Nunito,system-ui,sans-serif;text-align:center;padding:5vh';
  d.textContent = text;
  document.body.appendChild(d);
}
