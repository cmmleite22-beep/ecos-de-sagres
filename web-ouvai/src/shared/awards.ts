// Prémios do fim do jogo: a mesma lista na TV e no comando web (no comando, os meus ficam em destaque).

import { avatarUrl, h } from './dom';
import { t, type TextKey } from './i18n';
import type { Award, Lang, Player } from './model';

const ICON: Record<string, string> = { streak: '🔥', daredevil: '⚡', performer: '🎭', bluffer: '🃏', detective: '🔍' };

/** Nomes de quem ganhou: até três, e «+N» se houver mais empatados. */
function names(players: readonly Player[], uids: readonly string[]): string {
  const list = uids.map((u) => players.filter((p) => p.uid === u)[0]).filter((p): p is Player => !!p).map((p) => p.name);
  return list.length > 3 ? `${list.slice(0, 3).join(', ')} +${list.length - 3}` : list.join(', ');
}

/** Lista de prémios, ou null quando ninguém ganhou nenhum (por exemplo, num jogo curto só de votações). */
export function awardList(lang: Lang, awards: readonly Award[], players: readonly Player[], me: string | null): HTMLElement | null {
  const shown = awards.filter((a) => names(players, a.uids));
  if (!shown.length) return null;
  return h('section', { class: 'awards', id: 'awards' },
    h('h2', {}, t(lang, 'awardsTitle')),
    h('ul', {}, ...shown.map((a) => {
      const first = players.filter((p) => p.uid === a.uids[0])[0];
      return h('li', { class: `award${me && a.uids.indexOf(me) >= 0 ? ' mine' : ''}`, 'data-kind': a.kind },
        h('span', { class: 'icon', 'aria-hidden': 'true' }, ICON[a.kind] || '🏅'),
        first ? h('img', { src: avatarUrl(first.avatar), alt: '' }) : null,
        h('span', { class: 'what' },
          h('b', {}, t(lang, `award_${a.kind}` as TextKey)),
          h('span', { class: 'who' }, names(players, a.uids)),
          h('small', {}, t(lang, `award_${a.kind}_d` as TextKey, { n: a.value }))));
    })));
}
