// Arranque do ecrã da TV (browser normal ou Cast Web Receiver).
import { Jogo } from './jogo.js';
import { Net } from './net.js';
import { Som } from './som.js';
import { STATIC_MODE } from '../config.js';
import { traduzirPagina } from '../i18n.js';

const start = () => {
  const net = new Net();
  const jogo = new Jogo(net, new Som());
  traduzirPagina(jogo.settings.lang);
  jogo.hud.setCastMode(STATIC_MODE);
  jogo.lobbyChanged();
  net.start();
  window.__risca = jogo; // depuração e testes
};
// Browser de uma TV (Samsung, LG, Fire TV…) ou portátil: o OK do comando da TV põe em ecrã inteiro
// e o ecrã não se apaga a meio do jogo.
if (!window.IS_CAST) {
  const full = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); };
  addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.keyCode === 13) full(); });
  addEventListener('click', full);
  let lock = null;
  const awake = async () => { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') awake(); });
  awake();
}
Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(start);
