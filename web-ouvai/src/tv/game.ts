// Ecrãs da TV durante o jogo. Tudo o que aqui se mostra vem da vista pública que o servidor escreve:
// a resposta certa e as escolhas de cada jogador só chegam à TV quando o servidor as revela.
import type { RoomView } from '../shared/backend';
import { avatarUrl, h } from '../shared/dom';
import { t, type TextKey } from '../shared/i18n';
import { ranking, type Lang, type Player, type Round, type Session } from '../shared/model';
import { countdownEl, timerEl } from '../shared/timer';

const LETTERS = ['A', 'B', 'C', 'D'];
const catName = (lang: Lang, cat: string) => (cat ? t(lang, `cat_${cat}` as TextKey) : '');
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function topBar(lang: Lang, r: Round, frozen: number | null, withTimer: boolean): HTMLElement {
  return h('header', { class: 'top' },
    h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }),
    h('span', { class: 'round', id: 'round' }, t(lang, 'roundOf', { n: r.n, total: r.total })),
    r.cat ? h('span', { class: 'cat', id: 'cat' }, catName(lang, r.cat)) : null,
    r.kind === 'vai' ? h('span', { class: 'cat hot' }, t(lang, 'tvBetTitle')) : null,
    withTimer ? timerEl(r.deadline, r.startedAt, frozen) : null);
}

/** Quem já escolheu ou respondeu (sem dizer o quê). */
function chips(players: Player[], done: string[]): HTMLElement {
  return h('ul', { class: 'chips', id: 'chips' }, ...players.map((p) =>
    h('li', { class: `chip${done.indexOf(p.uid) >= 0 ? ' done' : ''}${p.connected ? '' : ' off'}`, 'data-uid': p.uid },
      h('img', { src: avatarUrl(p.avatar), alt: '' }), h('span', {}, p.name))));
}

function options(r: Round): HTMLElement {
  const correct = r.reveal ? r.reveal.correct : -1;
  return h('ol', { class: 'options', id: 'options' }, ...r.options.map((o, i) =>
    h('li', { class: `opt o${i}${correct === i ? ' right' : correct >= 0 ? ' dim' : ''}` }, h('b', {}, LETTERS[i]), h('span', {}, o))));
}

function board(lang: Lang, players: Player[], r: Round | null, final: boolean): HTMLElement {
  const rows = ranking(players).map(({ player: p, place }) => {
    const res = r && r.reveal ? r.reveal.players[p.uid] : undefined;
    const delta = res ? res.delta : 0;
    return h('li', { class: `row${final && place === 1 ? ' first' : ''}${p.connected ? '' : ' off'}`, 'data-uid': p.uid },
      h('span', { class: 'place' }, String(place)),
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
        h('p', { class: 'bettheme', id: 'bet-theme' }, t(lang, 'tvChallengeBetType', { cat: catName(lang, r.cat) })),
        h('div', { class: 'betcards' },
          h('div', { class: 'betcard vai' }, h('b', {}, t(lang, 'vai')), h('span', {}, t(lang, 'tvChallengeBetVai'))),
          h('div', { class: 'betcard racha' }, h('b', {}, t(lang, 'racha')), h('span', {}, t(lang, 'tvChallengeBetRacha'))))));
  }
  if (r.phase === 'bet') {
    return h('main', { class: 'game', id: 'screen-bet' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'betwrap' },
        h('h1', { class: 'bettitle' }, t(lang, 'tvBetTitle')),
        h('p', { class: 'bettheme', id: 'bet-theme' }, t(lang, 'tvBetTheme', { cat: catName(lang, r.cat) })),
        h('div', { class: 'betcards' },
          h('div', { class: 'betcard vai' }, h('b', {}, t(lang, 'vai')), h('span', {}, t(lang, 'tvBetVai'))),
          h('div', { class: 'betcard racha' }, h('b', {}, t(lang, 'racha')), h('span', {}, t(lang, 'tvBetRacha'))))),
      h('footer', {}, h('p', { class: 'progress', id: 'progress' }, t(lang, 'tvChosen', { n: r.answered.length, total: players.length })), chips(players, r.answered)));
  }
  if (r.phase === 'answer') {
    return h('main', { class: 'game', id: 'screen-answer' },
      topBar(lang, r, frozen, true),
      h('section', { class: 'question' }, h('h1', { id: 'question' }, r.q), options(r)),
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
        h('h1', { id: 'question' }, r.q)));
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
    left = h('section', { class: 'question small' }, h('h1', { id: 'question' }, r.q), options(r),
      nobody ? h('p', { class: 'note', id: 'note' }, t(lang, 'tvNobodyDared'))
        : fastest ? h('p', { class: 'note', id: 'note' }, t(lang, 'tvFastest', { name: fastest.name })) : null);
  }
  return h('main', { class: 'game', id: 'screen-reveal' },
    topBar(lang, r, frozen, false),
    h('div', { class: 'split' }, left,
      h('section', { class: 'rank' }, h('h2', {}, t(lang, 'tvRanking')), board(lang, players, r, false))));
}

export function gameView(lang: Lang, view: RoomView): HTMLElement {
  const s = view.session!;
  const players = view.players;
  if (s.state === 'FINISHED') {
    const top = ranking(players).filter((x) => x.place === 1);
    return h('main', { class: 'game final', id: 'screen-final' },
      h('header', { class: 'top' }, h('img', { class: 'logo', src: '../img/logo.svg', alt: 'Ou Vai, Ou Racha' }), h('span', { class: 'round' }, t(lang, 'tvFinalTitle'))),
      h('div', { class: 'split' },
        h('section', { class: 'winner' },
          ...top.slice(0, 3).map((x) => h('img', { class: 'bigavatar', src: avatarUrl(x.player.avatar), alt: '' })),
          h('h1', { id: 'winner' }, top.length === 1 ? t(lang, 'tvWinner', { name: top[0].player.name }) : t(lang, 'tvTie')),
          h('p', { class: 'note' }, t(lang, 'tvPlayAgainHint'))),
        h('section', { class: 'rank' }, h('h2', {}, t(lang, 'tvRanking')), board(lang, players, null, true))));
  }
  if (s.state === 'PAUSED' && s.paused && s.round) {
    const under = playing(lang, s, players, s.paused.state, s.paused.remaining);
    under.appendChild(h('div', { class: 'paused', id: 'paused' }, h('p', {}, t(lang, 'tvPaused'))));
    return under;
  }
  if (!s.round) return h('main', { class: 'center pulse' }, h('p', { class: 'big' }, t(lang, 'tvInProgress')));
  return playing(lang, s, players, s.state, null);
}
