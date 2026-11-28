// Salas online sem servidor nosso: a TV (browser de qualquer TV, Fire TV, portátil por HDMI, Chromecast)
// e os telemóveis ligam-se diretamente por WebRTC. O PeerJS (grátis, peerjs.com) só serve de ponto de encontro
// para o primeiro "aperto de mão" e, se a rede não deixar a ligação direta, de reencaminhamento (TURN).
// A sala é um código de 4 letras; o identificador PeerJS da TV é PREFIX + código.
// Para testes: ?peer=host:porta usa um servidor PeerJS local em vez do público.

const PREFIX = 'riscaearrisca-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I/O para não confundir com 1/0
const LIB = new URL('../../vendor/peerjs.min.js', import.meta.url).href;

let libPromise = null;
export function loadPeer() {
  if (window.peerjs?.Peer) return Promise.resolve(window.peerjs.Peer);
  libPromise ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = LIB;
    s.onload = () => (window.peerjs?.Peer ? ok(window.peerjs.Peer) : fail(new Error('peerjs')));
    s.onerror = () => { libPromise = null; fail(new Error('peerjs')); };
    document.head.appendChild(s);
  });
  return libPromise;
}

function peerOptions() {
  const p = new URLSearchParams(location.search).get('peer');
  if (!p) return { debug: 0 };
  const [host, port] = p.split(':');
  return { host, port: Number(port) || 9000, path: '/', secure: false, debug: 0 };
}

export const novoCodigo = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
export const codigoValido = (c) => /^[A-Z]{4}$/.test(c);

// ---------------- lado da TV ----------------
// Abre a sala e entrega as mensagens já no formato do servidor de salas:
// { t:'join', id, name, key }, { t:'leave', id } e as restantes com { ...m, id }.
export class SalaOnline {
  constructor({ onCode, onMsg }) {
    this.onCode = onCode; this.onMsg = onMsg;
    this.conns = new Map(); // id -> DataConnection
    this.n = 0; this.peer = null; this.dead = false;
    let code = '';
    try { code = sessionStorage.getItem('risca.sala') || ''; } catch {}
    this.code = codigoValido(code) ? code : novoCodigo(); // recarregar a página mantém o código
  }

  async start() {
    let Peer;
    try { Peer = await loadPeer(); } catch { this.retry(10000); return; }
    if (this.dead) return;
    const peer = this.peer = new Peer(PREFIX + this.code, peerOptions());
    peer.on('open', () => {
      try { sessionStorage.setItem('risca.sala', this.code); } catch {}
      this.onCode(this.code);
    });
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('disconnected', () => { if (!this.dead && !peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1500); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { // o código já está a ser usado por outra TV
        this.code = novoCodigo(); peer.destroy(); this.start(); return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(e.type) && peer.disconnected && !peer.open) {
        this.onCode(null); peer.destroy(); this.retry(e.type === 'browser-incompatible' ? 0 : 5000);
      }
    });
  }
  retry(ms) { if (ms && !this.dead) setTimeout(() => this.start(), ms); }

  accept(conn) {
    const id = 'o' + (++this.n);
    let joined = false;
    conn.on('data', (m) => {
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
      if (m.t === 'join') {
        joined = true; this.conns.set(id, conn);
        this.onMsg({ t: 'join', id, name: String(m.name || '').slice(0, 14), key: m.key ? String(m.key).slice(0, 40) : undefined });
        return;
      }
      if (joined) this.onMsg({ ...m, id });
    });
    const bye = () => {
      if (this.conns.get(id) !== conn) return;
      this.conns.delete(id);
      this.onMsg({ t: 'leave', id });
    };
    conn.on('close', bye);
    conn.on('error', bye);
    conn.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') { bye(); try { conn.close(); } catch {} } });
  }

  owns(id) { return this.conns.has(id); }
  send(id, msg) {
    if (id) { const c = this.conns.get(id); if (c?.open) try { c.send(msg); } catch {} return; }
    for (const c of this.conns.values()) if (c.open) try { c.send(msg); } catch {}
  }
}

// ---------------- lado do telemóvel ----------------
// Mesmo comportamento do transporte WebSocket: entra com { t:'join', name, key } e volta a entrar se cair.
export class TransporteOnline {
  constructor(code, name, key, { onMsg, onLost, onNoRoom }) {
    Object.assign(this, { code, name, key, onMsg, onLost, onNoRoom });
    this.tries = 0; this.dead = false; this.conn = null; this.peer = null; this.everOpen = false;
    this.connect();
  }

  async connect() {
    let Peer;
    try { Peer = await loadPeer(); } catch { this.later(); return; }
    if (this.dead) return;
    if (!this.peer || this.peer.destroyed) {
      this.peer = new Peer(peerOptions());
      this.peer.on('error', (e) => {
        if (this.dead) return;
        if (e.type === 'peer-unavailable') { // não há nenhuma TV com este código (ou desligou-se)
          if (this.everOpen && this.tries < 8) { this.later(); return; }
          this.stop(); this.onNoRoom(); return;
        }
        if (!this.conn?.open) this.later();
      });
      this.peer.on('disconnected', () => { if (!this.dead && !this.peer.destroyed) setTimeout(() => this.peer && !this.peer.destroyed && this.peer.reconnect(), 1500); });
      await new Promise((ok) => { this.peer.once('open', ok); this.peer.once('error', ok); });
      if (this.dead || !this.peer.open) return;
    }
    const conn = this.conn = this.peer.connect(PREFIX + this.code, { reliable: true });
    conn.on('open', () => {
      if (this.conn !== conn) return;
      this.tries = 0; this.everOpen = true;
      conn.send({ t: 'join', name: this.name, key: this.key });
    });
    conn.on('data', (m) => { if (this.conn === conn && m && typeof m === 'object') this.onMsg(m); });
    const lost = () => {
      if (this.dead || this.conn !== conn) return;
      this.conn = null;
      this.onLost();
      this.later();
    };
    conn.on('close', lost);
    conn.on('error', lost);
    conn.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'disconnected') { try { conn.close(); } catch {} lost(); } });
  }
  later() {
    if (this.dead || this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; if (!this.conn?.open) this.connect(); }, Math.min(5000, 800 * ++this.tries));
  }
  reconnect() { if (!this.dead && !this.conn?.open) { this.conn = null; this.connect(); } }
  send(m) { if (this.conn?.open) try { this.conn.send(m); } catch {} }
  stop() { this.dead = true; clearTimeout(this.timer); try { this.peer?.destroy(); } catch {} }
}
