// Encenação da TV: decide quando um ecrã é novo (para animar a entrada e tocar o som certo uma só vez) e anima a
// classificação. A TV redesenha o ecrã sempre que chega uma novidade do servidor (alguém respondeu, por exemplo);
// sem isto, cada resposta voltaria a disparar as animações e os sons do ecrã inteiro.
import type { RoomView } from '../shared/backend';
import type { Cue, Sounds } from './sound';
import type { Track } from './music';

/** Identifica o ecrã que a TV está a mostrar. A pausa não muda de ecrã: é um aviso por cima do mesmo. */
export function screenKey(view: RoomView): string {
  const s = view.session;
  if (!s) return '';
  if (s.state === 'WAITING' || s.state === 'FINISHED') return s.state;
  const r = s.round;
  return r ? `${r.n}|${r.phase}` : 'GAME';
}

const ENTRY: Record<string, Cue> = { countdown: 'start', bet: 'bet', answer: 'question', show: 'question', tell: 'question', vote: 'question', reveal: 'reveal' };

export interface Step { key: string; fresh: boolean }

/** Faixa de música de cada ecrã (a contagem fica só com os tiques e o rufar começa quando todos já responderam). */
const TRACK: Record<string, Track> = { countdown: 'none', bet: 'bet', answer: 'think', show: 'think', tell: 'think', vote: 'think', reveal: 'results' };

/** Fases que acabam numa revelação: quando já ninguém falta responder, rufam os tambores. */
const BEFORE_REVEAL = ['answer', 'vote'];

export function trackFor(view: RoomView): Track {
  const s = view.session;
  if (!s) return 'none';
  if (s.state === 'WAITING') return 'lobby';
  if (s.state === 'FINISHED') return 'victory';
  return s.round ? TRACK[s.round.phase] || 'none' : 'none';
}

/** Já responderam todos os que tinham de responder? (no desafio, quem atua não vota) */
export function everyoneIn(view: RoomView): boolean {
  const r = view.session && view.session.round;
  if (!r || BEFORE_REVEAL.indexOf(r.phase) < 0) return false;
  const voters = view.players.filter((p) => p.connected !== false && p.uid !== r.actor).length;
  return voters > 0 && r.answered.length >= voters;
}

/**
 * A lista de jogadores e a sala chegam do servidor em mensagens separadas, quase ao mesmo tempo: o ecrã novo é
 * desenhado duas vezes seguidas. Durante este bocadinho o segundo desenho continua a contar como entrada.
 */
const ENTER_MS = 250;

const HOLD_MS = 1100;
const MOVE_MS = 700;

/** Animação da classificação de uma revelação: começa quando o ecrã aparece e sobrevive aos redesenhos seguintes. */
interface BoardAnim { key: string; t0: number; prev: Record<string, number>; to: Record<string, number>; seat: Record<string, number> }

export class Director {
  private key = '';
  private paused = false;
  private people = -1;
  private answered = 0;
  private done = new Set<string>();
  private lastTick = '';
  private rolling = false;
  private freshAt = 0;
  /** Pontos de cada jogador antes da revelação (os pontos só mudam quando o servidor revela). */
  private scores: Record<string, number> = {};
  private anim: BoardAnim | null = null;
  private root: HTMLElement | null = null;
  private points: (n: number) => string = String;

  constructor(private readonly sounds: Sounds, private readonly calm: boolean) {}

  /** Fora de uma sala (à espera, erro, sala fechada): a próxima sala começa do zero. */
  reset(): void { this.sounds.music.set('none'); this.rolling = false; this.key = ''; this.paused = false; this.people = -1; this.answered = 0; this.done.clear(); this.scores = {}; this.anim = null; }

  /** Chamado antes de desenhar: diz se o ecrã é novo e toca o som dessa mudança. */
  update(view: RoomView): Step {
    const s = view.session!;
    const key = screenKey(view);
    const fresh = key !== this.key;
    const r = s.round;
    if (fresh) {
      this.key = key;
      this.done.clear();
      this.answered = r ? r.answered.length : 0;
      this.lastTick = '';
      this.freshAt = performance.now();
      this.rolling = false;
      this.sounds.music.set(trackFor(view));
      this.sounds.music.setLate(false);
      if (s.state === 'FINISHED') this.sounds.play('final');
      else if (s.state !== 'WAITING' && r && ENTRY[r.phase]) this.sounds.play(ENTRY[r.phase]);
      // na revelação a plateia aplaude quem ganhou pontos; se ninguém ganhou, ouve-se o «ohhh»
      if (s.state !== 'FINISHED' && s.state !== 'WAITING' && r && r.phase === 'reveal' && r.reveal) {
        const won = Object.keys(r.reveal.players).some((uid) => r.reveal!.players[uid].delta > 0);
        this.sounds.play(won ? 'applause' : 'fail');
      }
      this.anim = null;
      if (!this.calm && s.state !== 'PAUSED' && s.state !== 'FINISHED' && r && r.phase === 'reveal' && r.reveal) {
        const prev: Record<string, number> = {};
        const to: Record<string, number> = {};
        const seat: Record<string, number> = {};
        for (const p of view.players) {
          const delta = r.reveal.players[p.uid] ? r.reveal.players[p.uid].delta : 0;
          // os pontos vistos antes da revelação valem mais do que contas feitas com uma lista que pode vir atrasada
          prev[p.uid] = p.uid in this.scores ? this.scores[p.uid] : p.score - delta;
          to[p.uid] = prev[p.uid] + delta;
          seat[p.uid] = p.seat;
        }
        this.anim = { key, t0: performance.now(), prev, to, seat };
        const anim = this.anim;
        window.setTimeout(() => this.release(anim), HOLD_MS);
      }
    } else if (r && r.answered.length > this.answered) {
      this.sounds.play('answered');
    }
    if (r) this.answered = r.answered.length;
    if (!r || r.phase !== 'reveal') { this.scores = {}; for (const p of view.players) this.scores[p.uid] = p.score; }
    if (s.state === 'WAITING') {
      // uma sala tem sempre o anfitrião: uma lista vazia é só a lista que ainda não chegou
      if (this.people > 0 && view.players.length > this.people) this.sounds.play('join');
      this.people = view.players.length;
    } else this.people = -1;
    const paused = s.state === 'PAUSED';
    if (paused && !this.paused) { this.sounds.play('pause'); this.sounds.music.duck(0.2); }
    if (!paused && this.paused) this.sounds.music.duck(1);
    this.paused = paused;
    if (!paused && !this.rolling && everyoneIn(view)) this.roll();
    return { key, fresh: (fresh || performance.now() - this.freshAt < ENTER_MS) && !this.calm && !paused };
  }

  /** Chamado depois de cada desenho: destaca quem acabou de responder e mantém a classificação a meio da animação. */
  after(root: HTMLElement, points: (n: number) => string): void {
    this.root = root;
    this.points = points;
    const chips = root.querySelectorAll<HTMLElement>('.chip.done[data-uid]');
    for (let i = 0; i < chips.length; i++) {
      const uid = chips[i].getAttribute('data-uid')!;
      if (!this.done.has(uid)) { this.done.add(uid); if (!this.calm) chips[i].classList.add('fresh'); }
    }
    const a = this.anim;
    if (a && a.key === this.key && performance.now() - a.t0 < HOLD_MS) holdBoard(root, a, points);
  }

  /** Passado o tempo de ver a classificação antiga: os pontos sobem e as linhas vão para o lugar novo. */
  private release(a: BoardAnim): void {
    if (this.anim !== a || !this.root) return;
    const root = this.root;
    const rows = boardRows(root);
    for (const row of rows) { row.style.transition = `transform ${MOVE_MS}ms cubic-bezier(.2,.9,.3,1)`; row.style.transform = ''; row.classList.remove('pre'); }
    const t0 = performance.now();
    const frame = (now: number) => {
      if (this.anim !== a) return;
      const k = Math.min(1, (now - t0) / MOVE_MS);
      // procura as linhas a cada imagem: a TV pode ter redesenhado o ecrã entretanto
      for (const row of boardRows(this.root || root)) {
        const uid = row.getAttribute('data-uid') || '';
        const score = row.querySelector<HTMLElement>('.score');
        const final = row.getAttribute('data-score');
        if (!score || !(uid in a.prev) || final === null) continue;
        row.classList.remove('pre');
        score.textContent = k >= 1 ? final : this.points(Math.round(a.prev[uid] + (a.to[uid] - a.prev[uid]) * k));
      }
      if (k < 1) window.requestAnimationFrame(frame);
    };
    window.requestAnimationFrame(frame);
  }

  /** Um «tique» por segundo na contagem para começar e nos últimos 5 segundos de cada prazo. */
  tick(): void {
    const el = document.querySelector<HTMLElement>('.timer:not([data-frozen])');
    if (!el) { this.lastTick = ''; return; }
    const secs = el.querySelector('.secs');
    const text = secs ? secs.textContent || '' : '';
    if (text === this.lastTick) return;
    const first = this.lastTick === '';
    this.lastTick = text;
    const late = el.classList.contains('late');
    if (this.sounds.music.track === 'think') this.sounds.music.setLate(late);
    if (text === '0' && !this.paused && el.closest('#screen-answer, #screen-vote')) this.roll();
    if (first || text === '0') return;
    if (late || el.classList.contains('countdown')) this.sounds.play('tick');
  }

  /** Rufar de tambores até chegar a revelação. */
  private roll(): void {
    if (this.rolling) return;
    this.rolling = true;
    this.sounds.music.set('roll');
  }
}

const boardRows = (root: HTMLElement) => Array.prototype.slice.call(root.querySelectorAll('#board .row')) as HTMLElement[];

/**
 * Mostra a classificação como estava antes da ronda: cada linha no lugar antigo e com os pontos antigos.
 * O que fica escrito no fim é exatamente o que o servidor mandou; isto só muda a forma de lá chegar.
 */
function holdBoard(root: HTMLElement, a: BoardAnim, points: (n: number) => string): void {
  const rows = boardRows(root);
  if (rows.length < 2) return;
  const old = Object.keys(a.prev).sort((x, y) => a.prev[y] - a.prev[x] || a.seat[x] - a.seat[y]);
  const pitch = rows[1].offsetTop - rows[0].offsetTop;
  rows.forEach((row, i) => {
    const uid = row.getAttribute('data-uid') || '';
    const score = row.querySelector<HTMLElement>('.score');
    if (!(uid in a.prev)) return;
    if (score) score.textContent = points(a.prev[uid]);
    row.classList.add('pre');
    const from = old.indexOf(uid);
    row.style.transition = 'none';
    row.style.transform = from >= 0 ? `translateY(${(from - i) * pitch}px)` : '';
  });
}
