// Salas online sem servidor nosso, para o site publicado (onde não há servidor de salas WebSocket).
// A TV (também o Chromecast) e os telemóveis ligam-se diretamente por WebRTC. O PeerJS (grátis, peerjs.com) só
// serve de ponto de encontro para o primeiro "aperto de mão" e, se a rede não deixar a ligação direta, de
// reencaminhamento (TURN). Assim qualquer telemóvel entra pelo código QR da TV, incluindo iPhone (Safari),
// onde o Chromecast do Chrome não existe.
// A sala é um código de 4 letras; o identificador PeerJS da TV é prefixo + código.
// Para testes: ?peer=host:porta usa um servidor PeerJS local em vez do público.

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I/O para não confundir com 1/0
const LIB = new URL('../vendor/peerjs.min.js', import.meta.url).href;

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
export const codigoValido = (c) => /^[A-Z]{4}$/.test(c || '');

// ---------------- lado da TV ----------------
// Abre a sala e entrega as mensagens no formato do servidor de salas:
// { t:'join', id, name, key }, { t:'leave', id } e as restantes com { ...m, id }.
// prefix: identifica o jogo ('luzfalsa-'); store: onde guardar o código (para a TV reaberta manter a mesma sala).
export class SalaOnline {
  constructor({ prefix, store, code, onCode, onMsg }) {
    Object.assign(this, { prefix, store, onCode, onMsg });
    this.conns = new Map(); // id -> DataConnection
    this.n = 0; this.peer = null; this.dead = false;
    this.base = Date.now().toString(36).slice(-4); // ids diferentes depois de a TV reabrir
    let saved = code || '';
    if (!codigoValido(saved)) try { saved = store?.getItem(prefix + 'sala') || ''; } catch {}
    this.code = codigoValido(saved) ? saved : novoCodigo();
    this.taken = 0;
  }

  async start() {
    let Peer;
    try { Peer = await loadPeer(); } catch { this.retry(10000); return; }
    if (this.dead) return;
    const peer = this.peer = new Peer(this.prefix + this.code, peerOptions());
    peer.on('open', () => {
      this.taken = 0;
      try { this.store?.setItem(this.prefix + 'sala', this.code); } catch {}
      this.onCode(this.code);
    });
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('disconnected', () => { if (!this.dead && !peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1500); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') {
        // o código ainda está preso à TV de há pouco (o PeerJS demora uns segundos a soltá-lo) ou é de outra TV:
        // tenta o mesmo algumas vezes, para quem já estava na sala reentrar sozinho, e depois muda
        peer.destroy();
        if (++this.taken > 6) { this.code = novoCodigo(); this.taken = 0; }
        setTimeout(() => this.start(), 2500);
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(e.type) && peer.disconnected && !peer.open) {
        this.onCode(null); peer.destroy(); this.retry(e.type === 'browser-incompatible' ? 0 : 5000);
      }
    });
  }
  retry(ms) { if (ms && !this.dead) setTimeout(() => this.start(), ms); }

  accept(conn) {
    const id = 'o' + this.base + (++this.n);
    let joined = false;
    conn.on('data', (m) => {
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
      if (m.t === 'join') {
        joined = true; this.conns.set(id, conn); // um segundo 'join' (telemóvel que voltou ao ecrã) só confirma o lugar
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

  // a TV foi desligada pelo anfitrião: fecha a sala (os telemóveis já não voltam a ligar-se)
  stop() {
    this.dead = true;
    try { this.store?.removeItem(this.prefix + 'sala'); } catch {}
    for (const c of this.conns.values()) try { c.close(); } catch {}
    this.conns.clear();
    try { this.peer?.destroy(); } catch {}
  }
  owns(id) { return this.conns.has(id); }
  send(id, msg) {
    if (id) { const c = this.conns.get(id); if (c?.open) try { c.send(msg); } catch {} return; }
    for (const c of this.conns.values()) if (c.open) try { c.send(msg); } catch {}
  }
}

// ---------------- lado do telemóvel ----------------
// Mesmo comportamento do transporte WebSocket: entra com { t:'join', name, key } e volta a entrar se cair.
// Se a TV fechar e reabrir (p. ex. a app do Chromecast reiniciou), continua a tentar durante uns minutos.
export class TransporteOnline {
  constructor(prefix, code, name, key, { onMsg, onLost, onNoRoom }) {
    Object.assign(this, { prefix, code, name, key, onMsg, onLost, onNoRoom });
    this.tries = 0; this.dead = false; this.conn = null; this.peer = null; this.everOpen = false; this.lostAt = 0;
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
          if (this.everOpen && Date.now() - this.lostAt < 5 * 60 * 1000) { this.conn = null; this.later(); return; }
          this.stop(); this.onNoRoom(); return;
        }
        if (!this.conn?.open) { this.conn = null; this.later(); }
      });
      this.peer.on('disconnected', () => { if (!this.dead && !this.peer.destroyed) setTimeout(() => this.peer && !this.peer.destroyed && this.peer.reconnect(), 1500); });
      await new Promise((ok) => { this.peer.once('open', ok); this.peer.once('error', ok); });
      if (this.dead) return;
      if (!this.peer.open) { this.peer.destroy(); this.later(); return; }
    }
    const conn = this.conn = this.peer.connect(this.prefix + this.code, { reliable: true });
    // sem resposta em 15 s (rede que não deixa ligar): tenta outra vez
    const guard = setTimeout(() => { if (this.conn === conn && !conn.open) { try { conn.close(); } catch {} this.conn = null; this.later(); } }, 15000);
    conn.on('open', () => {
      clearTimeout(guard);
      if (this.conn !== conn) return;
      this.tries = 0; this.everOpen = true;
      conn.send({ t: 'join', name: this.name, key: this.key });
    });
    conn.on('data', (m) => { if (this.conn === conn && m && typeof m === 'object') this.onMsg(m); });
    const lost = () => {
      clearTimeout(guard);
      if (this.dead || this.conn !== conn) return;
      this.conn = null; this.lostAt = Date.now();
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
  reconnect() { if (this.dead) return; if (this.conn?.open) this.send({ t: 'join', name: this.name, key: this.key }); else if (!this.conn) this.connect(); }
  send(m) { if (this.conn?.open) try { this.conn.send(m); } catch {} }
  stop() { this.dead = true; clearTimeout(this.timer); try { this.peer?.destroy(); } catch {} }
}
