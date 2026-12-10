// Ecrãs da TV durante o jogo. Tudo o que aqui se mostra vem da vista pública que o servidor escreve:
// a resposta certa e as escolhas de cada jogador só chegam à TV quando o servidor as revela.
import type { RoomView } from '../shared/backend';
import { avatarUrl, h } from '../shared/dom';
import { catLabel, t, vaiVars, type TextKey } from '../shared/i18n';
import { movement, ranking, type Lang, type Player, type Round, type Session } from '../shared/model';
import { countdownEl, timerEl } from '../shared/timer';
import { awardList } from '../shared/awards';

const LETTERS = ['A', 'B', 'C', 'D'];
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Modos do jogo em curso (a roleta só aparece quando há mais de um). */
let gameModes: string[] = [];
/** Quando a TV viu cada ronda pela primeira vez: a roleta continua de onde ia mesmo que o ecrã seja redesenhado. */
const firstSeen = new Map<number, number>();
export const ROULETTE_MS = 1300;

/**
 * Roleta do modo: no começo de cada ronda, os nomes dos modos passam a rodar e param no modo da ronda.
 * É só espetáculo: o servidor já escolheu o modo, e a roleta não tira tempo de resposta (fica no cabeçalho).
 */
function roulette(lang: Lang, r: Round): HTMLElement | null {
  if (gameModes.length < 2) return null;
  const now = performance.now();
  if (!firstSeen.has(r.n)) {
    firstSeen.set(r.n, now);
    if (firstSeen.size > 30) firstSeen.delete(firstSeen.keys().next().value as number);
  }
  const elapsed = now - (firstSeen.get(r.n) as number);
  const label = (m: string) => t(lang, `mode_${m}` as TextKey);
  if (elapsed >= ROULETTE_MS) return h('span', { class: 'roulette done', id: 'roulette', 'data-mode': r.mode }, h('span', { class: 'reel' }, h('span', {}, label(r.mode))));
  // duas voltas pelos modos do jogo e, no fim, o modo desta ronda
  const reel = [...gameModes, ...gameModes, r.mode];
  return h('span', { class: 'roulette spin', id: 'roulette', 'data-mode': r.mode, style: `--steps:${reel.length - 1}` },
    h('span', { class: 'reel', style: `animation-delay:-${Math.round(elapsed)}ms` }, ...reel.map((m) => h('span', {}, label(m)))));
}

function topBar(lang: Lang, r: Round, frozen: number | null, withTimer: boolean): HTMLElement {
  return h('header', { class: 'top' },
    h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }),
    h('span', { class: 'round', id: 'round' }, t(lang, 'roundOf', { n: r.n, total: r.total })),
    r.phase === 'reveal' ? null : roulette(lang, r),
    r.cat ? h('span', { class: 'cat', id: 'cat' }, catLabel(lang, r)) : null,
    r.group ? h('span', { class: 'cat group', id: 'group' }, t(lang, 'groupChallenge')) : null,
    r.kind === 'vai' ? h('span', { class: 'cat hot' }, t(lang, 'tvBetTitle')) : null,
    withTimer ? timerEl(r.deadline, r.startedAt, frozen) : null);
}

/** Quem já escolheu ou respondeu (sem dizer o quê). */
function chips(players: Player[], done: string[]): HTMLElement {
  // cada jogador num pequeno pedestal que acende quando já respondeu (como no palco de um concurso)
  return h('ul', { class: 'chips', id: 'chips' }, ...players.map((p, i) =>
    h('li', { class: `chip${done.indexOf(p.uid) >= 0 ? ' done' : ''}${p.connected ? '' : ' off'}`, 'data-uid': p.uid, style: `--i:${i}` },
      h('img', { src: avatarUrl(p.avatar), alt: '' }), h('span', {}, p.name), h('small', { class: 'pts' }, String(p.score)))));
}

/**
 * Opções do quiz. Na revelação, cada opção mostra quem a escolheu (cara e pontos ganhos ou perdidos),
 * com um visto na certa e uma cruz nas erradas que alguém escolheu.
 */
function options(r: Round, players: Player[] = []): HTMLElement {
  const rev = r.reveal;
  const correct = rev ? rev.correct : -1;
  return h('ol', { class: 'options', id: 'options' }, ...r.options.map((o, i) => {
    const who = rev ? players.filter((p) => rev.players[p.uid] && rev.players[p.uid].answer === i) : [];
    const mark = correct === i ? '✓' : who.length ? '✗' : LETTERS[i];
    return h('li', { class: `opt o${i}${correct === i ? ' right' : correct >= 0 ? (who.length ? ' wrong' : ' dim') : ''}` },
      h('b', { class: 'hex' }, mark), h('span', {}, o),
      who.length ? h('div', { class: 'picks' }, ...who.slice(0, 6).map((p) => {
        const d = rev!.players[p.uid].delta;
        return h('em', { class: `pick ${d > 0 ? 'up' : d < 0 ? 'down' : 'zero'}`, 'data-uid': p.uid }, h('img', { src: avatarUrl(p.avatar), alt: p.name }), h('i', {}, signed(d)));
      })) : null);
  }));
}

/** O apresentador: uma frase curta sobre o que acabou de acontecer (só espetáculo, sem informação nova). */
function hostLine(text: string | null): HTMLElement | null {
  if (!text) return null;
  return h('div', { class: 'host', id: 'host' }, h('img', { class: 'mic', src: '../img/apresentador.svg', alt: '' }), h('p', {}, text));
}

function quip(lang: Lang, r: Round, players: Player[]): string | null {
  const rev = r.reveal;
  if (!rev) return null;
  const name = (uid: string | null | undefined) => (players.filter((p) => p.uid === uid)[0] || { name: '' }).name;
  if (r.mode === 'challenges') return rev.skipped ? null : t(lang, rev.approved ? 'hostChallengeDone' : 'hostChallengeFail', { name: name(r.actor) });
  if (r.mode === 'bluff') return t(lang, rev.fooled > 0 ? 'hostBluffFooled' : 'hostBluffCaught', { name: name(r.actor) });
  if (r.mode === 'who') return t(lang, 'hostWho');
  const res = Object.keys(rev.players).map((uid) => ({ uid, ...rev.players[uid] }));
  const played = res.filter((x) => x.answer !== null);
  const right = played.filter((x) => x.correct);
  const vaiWin = res.filter((x) => x.bet === 'vai' && x.correct);
  if (r.kind === 'vai' && vaiWin.length === 1) return t(lang, 'hostVaiWin', { name: name(vaiWin[0].uid) });
  if (played.length > 1 && right.length === played.length) return t(lang, 'hostAllRight');
  if (played.length > 0 && right.length === 0) return t(lang, 'hostNobodyRight');
  const leader = ranking(players)[0];
  const deltas: Record<string, number> = {};
  for (const x of res) deltas[x.uid] = x.delta;
  const m = leader ? movement(players, deltas)[leader.player.uid] : undefined;
  if (leader && m && m.before > 1 && ranking(players).filter((x) => x.place === 1).length === 1) return t(lang, 'hostNewLeader', { name: leader.player.name });
  if (rev.fastest) return t(lang, 'hostFastest', { name: name(rev.fastest) });
  return null;
}

function board(lang: Lang, players: Player[], r: Round | null, final: boolean): HTMLElement {
  const deltas: Record<string, number> = {};
  if (r && r.reveal) for (const uid of Object.keys(r.reveal.players)) deltas[uid] = r.reveal.players[uid].delta;
  const moves = r && r.reveal ? movement(players, deltas) : {};
  const rows = ranking(players).map(({ player: p, place }) => {
    const res = r && r.reveal ? r.reveal.players[p.uid] : undefined;
    const delta = res ? res.delta : 0;
    const m = moves[p.uid];
    // quem subiu ou desceu de lugar com esta ronda
    const move = m && m.after < m.before ? 'up' : m && m.after > m.before ? 'down' : '';
    return h('li', { class: `row${final && place === 1 ? ' first' : ''}${p.connected ? '' : ' off'}`, 'data-uid': p.uid, 'data-move': move || undefined, 'data-score': t(lang, 'points', { n: p.score }) },
      h('span', { class: `place p${place <= 3 ? place : 'n'}` }, String(place)),
      move ? h('span', { class: `move ${move}`, 'aria-hidden': 'true' }, move === 'up' ? '▲' : '▼') : r && r.reveal ? h('span', { class: 'move' }) : null,
      h('img', { src: avatarUrl(p.avatar), alt: '' }),
      h('span', { class: 'name' }, p.name),
      res && res.bet ? h('span', { class: `bet ${res.bet}` }, t(lang, res.bet)) : null,
      res ? h('span', { class: `delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : 'zero'}` }, signed(delta)) : null,
      h('span', { class: 'score' }, t(lang, 'points', { n: p.score })));
  });
  return h('ol', { class: `board${players.length > 6 ? ' tight' : ''}`, id: 'board' }, ...rows);
}

function playing(lang: Lang, s: Session, players: Player[], state: string, frozen: number | null): HTMLElement {
  const r = s.round!;
  if (state === 'STARTING' || r.phase === 'countdown') {
    return h('main', { class: 'center', id: 'screen-countdown' },
      h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }),
      h('p', { class: 'slogan' }, t(lang, 'tvGetReady')),
      countdownEl(r.deadline, frozen));
  }
  if (r.phase === 'bet' && r.mode === 'challenges') {
    const who = players.filter((p) => p.uid === r.actor)[0];
    return h('main', { class: 'game', id: 'screen-bet' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'betwrap' },
        who ? h('div', { class: 'actor', id: 'actor' }, h('img', { src: avatarUrl(who.avatar), alt: '' }), h('b', {}, who.name)) : null,
        h('h1', { class: 'bettitle small' }, t(lang, 'tvChallengeBet', { name: who ? who.name : '…' })),
        h('p', { class: 'bettheme', id: 'bet-theme' }, t(lang, 'tvChallengeBetType', { cat: catLabel(lang, r) })),
        h('div', { class: 'betcards' },
          h('div', { class: 'betcard vai' }, h('b', {}, t(lang, 'vai')), h('span', {}, t(lang, 'tvChallengeBetVai', vaiVars(s.points)))),
          h('div', { class: 'betcard racha' }, h('b', {}, t(lang, 'racha')), h('span', {}, t(lang, 'tvChallengeBetRacha'))))));
  }
  if (r.phase === 'bet') {
    return h('main', { class: 'game', id: 'screen-bet' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'betwrap' },
        h('h1', { class: 'bettitle' }, t(lang, 'tvBetTitle')),
        h('p', { class: 'bettheme', id: 'bet-theme' }, t(lang, 'tvBetTheme', { cat: catLabel(lang, r) })),
        h('div', { class: 'betcards' },
          h('div', { class: 'betcard vai' }, h('b', {}, t(lang, 'vai')), h('span', {}, t(lang, 'tvBetVai', vaiVars(s.points)))),
          h('div', { class: 'betcard racha' }, h('b', {}, t(lang, 'racha')), h('span', {}, t(lang, 'tvBetRacha'))))),
      h('footer', {}, h('p', { class: 'progress', id: 'progress' }, t(lang, 'tvChosen', { n: r.answered.length, total: players.length })), chips(players, r.answered)));
  }
  if (r.phase === 'answer') {
    return h('main', { class: 'game', id: 'screen-answer' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'question' }, h('div', { class: 'qhead' }, h('b', { class: 'qnum' }, String(r.n)), h('h1', { id: 'question' }, r.q)), options(r)),
      // numa ronda VAI ou RACHA não se diz quantos faltam: isso revelava quantos arriscaram
      h('footer', {}, r.kind === 'vai' ? null : h('p', { class: 'progress', id: 'progress' }, t(lang, 'tvAnswered', { n: r.answered.length, total: players.length })), chips(players, r.answered)));
  }
  const actor = players.filter((p) => p.uid === r.actor)[0];
  const actorName = actor ? actor.name : '…';
  const votersCount = players.filter((p) => p.connected && (r.mode === 'who' || p.uid !== r.actor)).length;
  const voteFooter = h('footer', {},
    h('p', { class: 'progress', id: 'progress' }, t(lang, 'tvVoted', { n: r.answered.length, total: votersCount })),
    chips(r.mode === 'who' ? players : players.filter((p) => p.uid !== r.actor), r.answered));
  const actorBadge = actor ? h('div', { class: 'actor', id: 'actor' }, h('img', { src: avatarUrl(actor.avatar), alt: '' }), h('b', {}, actor.name)) : null;

  if (r.phase === 'show') {
    // desafio: quem atua e o que tem de fazer
    return h('main', { class: 'game', id: 'screen-show' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'stage' }, actorBadge,
        h('p', { class: 'stagelabel' }, t(lang, 'tvChallengeFor', { name: actorName })),
        h('h1', { id: 'question' }, r.q),
        r.group ? h('p', { class: 'stagelabel', id: 'group-note' }, t(lang, 'tvChallengeGroup', { name: actorName })) : null));
  }
  if (r.phase === 'tell') {
    // bluff: a afirmação só está no telemóvel de quem a apresenta
    return h('main', { class: 'game', id: 'screen-tell' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'stage' }, actorBadge,
        h('h1', { id: 'tell-title' }, t(lang, 'tvBluffTell', { name: actorName })),
        h('p', { class: 'stagelabel' }, t(lang, 'tvBluffListen'))));
  }
  if (r.phase === 'vote') {
    const title = r.mode === 'challenges' ? t(lang, 'tvChallengeVote', { name: actorName }) : r.mode === 'bluff' ? t(lang, 'tvBluffVote') : t(lang, 'tvWhoVote');
    return h('main', { class: 'game', id: 'screen-vote' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'stage' },
        r.mode === 'who' ? null : actorBadge,
        r.mode === 'challenges' ? null : h('h1', { id: 'question' }, r.q),
        h('p', { class: `stagelabel${r.mode === 'challenges' ? ' big' : ''}`, id: 'vote-title' }, title),
        r.mode === 'challenges' ? h('p', { class: 'stagelabel' }, t(lang, 'tvVoteOnPhone')) : null),
      voteFooter);
  }
  // revelação: o que aconteceu na ronda, o que cada um ganhou ou perdeu e a classificação
  const rev = r.reveal;
  let left: HTMLElement;
  if (r.mode === 'challenges') {
    const key: TextKey = rev && rev.skipped ? 'tvChallengeSkipped' : rev && rev.approved ? 'tvChallengeDone' : 'tvChallengeFailed';
    left = h('section', { class: 'stage small' }, actorBadge,
      h('h1', { id: 'verdict', class: rev && rev.approved ? 'good' : rev && rev.skipped ? '' : 'bad' }, t(lang, key, { name: actorName })),
      r.q ? h('p', { class: 'stagelabel', id: 'question' }, r.q) : null,
      rev && !rev.skipped ? h('p', { class: 'note', id: 'note' }, t(lang, 'tvVotesYesNo', { yes: rev.yes, no: rev.no })) : null);
  } else if (r.mode === 'bluff') {
    left = h('section', { class: 'stage small' },
      h('p', { class: 'stagelabel', id: 'question' }, r.q),
      h('h1', { id: 'verdict', class: rev && rev.truth ? 'good' : 'bad' }, t(lang, rev && rev.truth ? 'tvBluffTrue' : 'tvBluffFalse')),
      rev && rev.why ? h('p', { class: 'why', id: 'why' }, rev.why) : null,
      rev ? h('p', { class: 'note', id: 'note' }, t(lang, 'tvBluffFooled', { name: actorName, n: rev.fooled, total: rev.yes + rev.no })) : null);
  } else if (r.mode === 'who') {
    const counts = rev ? rev.counts : {};
    const max = Math.max(1, ...Object.keys(counts).map((k) => counts[k]));
    const voted = players.filter((p) => counts[p.uid] > 0).sort((a, b) => counts[b.uid] - counts[a.uid] || a.seat - b.seat);
    const top = rev ? players.filter((p) => rev.top.indexOf(p.uid) >= 0) : [];
    left = h('section', { class: 'stage small' },
      h('p', { class: 'stagelabel', id: 'question' }, r.q),
      h('h1', { id: 'verdict', class: 'good' }, top.length === 1 ? t(lang, 'tvWhoTop', { name: top[0].name }) : top.length > 1 ? t(lang, 'tvWhoTie') : t(lang, 'tvWhoNone')),
      h('ul', { class: 'bars', id: 'bars' }, ...voted.slice(0, 6).map((p) =>
        h('li', { class: rev && rev.top.indexOf(p.uid) >= 0 ? 'top' : '', 'data-uid': p.uid },
          h('img', { src: avatarUrl(p.avatar), alt: '' }), h('span', { class: 'name' }, p.name),
          h('span', { class: 'bar' }, h('i', { style: `width:${Math.round((counts[p.uid] / max) * 100)}%` })), h('b', {}, String(counts[p.uid]))))));
  } else {
    const fastest = rev && rev.fastest ? players.filter((p) => p.uid === rev.fastest)[0] : undefined;
    const nobody = r.kind === 'vai' && rev !== null && Object.keys(rev.players).every((uid) => rev.players[uid].bet !== 'vai');
    left = h('section', { class: 'question small' }, h('div', { class: 'qhead' }, h('b', { class: 'qnum' }, String(r.n)), h('h1', { id: 'question' }, r.q)), options(r, players),
      nobody ? h('p', { class: 'note', id: 'note' }, t(lang, 'tvNobodyDared'))
        : fastest ? h('p', { class: 'note', id: 'note' }, t(lang, 'tvFastest', { name: fastest.name, n: s.points.speed })) : null);
  }
  return h('main', { class: 'game', id: 'screen-reveal' },
    topBar(lang, r, frozen, false),
    h('div', { class: 'split' }, left,
      h('section', { class: 'rank' }, h('h2', {}, t(lang, 'tvRanking')), board(lang, players, r, false))),
    hostLine(quip(lang, r, players)));
}

/** Pódio: os três primeiros da classificação. Com empates, o número de cada degrau é o lugar verdadeiro (pode haver dois 1.os). */
function podium(lang: Lang, players: Player[]): HTMLElement {
  const three = ranking(players).slice(0, 3);
  const step = (i: number) => {
    const x = three[i];
    if (!x) return null;
    return h('div', { class: `step s${i + 1}`, 'data-uid': x.player.uid, 'data-place': String(x.place) },
      h('img', { src: avatarUrl(x.player.avatar), alt: '' }),
      h('b', { class: 'name' }, x.player.name),
      h('span', { class: 'pts' }, t(lang, 'points', { n: x.player.score })),
      h('div', { class: 'block' }, String(x.place)));
  };
  // como num pódio a sério: o 2.º à esquerda, o 1.º ao centro e mais alto, o 3.º à direita
  return h('div', { class: 'podium', id: 'podium' }, step(1), step(0), step(2));
}

const CONFETTI = ['var(--yellow)', 'var(--orange)', 'var(--violet)', 'var(--green)', 'var(--white)', '#1FA7E0', '#E0409A'];
const SHAPES = ['', 'dot', 'star', 'heart'];
/** Papelinhos (tiras, bolinhas, estrelas e corações): só com transformações, para não pesar numa TV fraca. */
function confetti(): HTMLElement {
  const bits: HTMLElement[] = [];
  for (let i = 0; i < 40; i++) {
    bits.push(h('i', { class: SHAPES[i % SHAPES.length], style: `left:${(i * 37) % 100}%;background:${CONFETTI[i % CONFETTI.length]};animation-delay:${2.3 + ((i * 7) % 15) / 10}s;animation-duration:${2.4 + ((i * 5) % 11) / 10}s` }));
  }
  return h('div', { class: 'confetti', 'aria-hidden': 'true' }, ...bits);
}

export function gameView(lang: Lang, view: RoomView): HTMLElement {
  const s = view.session!;
  gameModes = s.modes.slice();
  const players = view.players;
  if (s.state === 'FINISHED') {
    const top = ranking(players).filter((x) => x.place === 1);
    return h('main', { class: 'game final', id: 'screen-final' },
      h('header', { class: 'top' }, h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }), h('span', { class: 'round' }, t(lang, 'tvFinalTitle'))),
      h('div', { class: 'split' },
        h('section', { class: `winner${awardList(lang, s.awards, players, null) ? ' has-awards' : ''}` },
          h('h1', { id: 'winner' }, top.length === 1 ? t(lang, 'tvWinner', { name: top[0].player.name }) : t(lang, 'tvTie')),
          podium(lang, players),
          awardList(lang, s.awards, players, null),
          h('p', { class: 'note' }, t(lang, 'tvPlayAgainHint')),
          confetti()),
        h('section', { class: 'rank' }, h('h2', {}, t(lang, 'tvRanking')), board(lang, players, null, true))),
      hostLine(top.length === 1 ? t(lang, 'hostWinner', { name: top[0].player.name }) : t(lang, 'hostTie')));
  }
  if (s.state === 'PAUSED' && s.paused && s.round) {
    const under = playing(lang, s, players, s.paused.state, s.paused.remaining);
    under.appendChild(h('div', { class: 'paused', id: 'paused' }, h('p', {}, t(lang, 'tvPaused'))));
    return under;
  }
  if (!s.round) return h('main', { class: 'center pulse' }, h('p', { class: 'big' }, t(lang, 'tvInProgress')));
  return playing(lang, s, players, s.state, null);
}
