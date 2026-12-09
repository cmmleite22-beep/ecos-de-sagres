// Temporizadores no ecrã. O prazo vem do servidor; aqui só se desenha quanto falta, sem redesenhar o resto
// do ecrã (os botões não podem mudar de sítio debaixo do dedo a cada segundo).
import { h } from './dom';

/** Barra e segundos até `deadline`. Com `frozen` (jogo em pausa) mostra o tempo que faltava, parado. */
export function timerEl(deadline: number, startedAt: number, frozen: number | null = null): HTMLElement {
  const el = h('div', { class: 'timer', role: 'timer', 'data-deadline': String(deadline), 'data-total': String(Math.max(1, deadline - startedAt)) },
    h('div', { class: 'bar' }, h('i', {})), h('span', { class: 'secs' }));
  if (frozen !== null) el.setAttribute('data-frozen', String(frozen));
  return el;
}

/** Só os segundos, em grande (contagem para começar). */
export function countdownEl(deadline: number, frozen: number | null = null): HTMLElement {
  const el = h('div', { class: 'countdown timer', role: 'timer', 'data-deadline': String(deadline), 'data-total': '1' }, h('span', { class: 'secs' }));
  if (frozen !== null) el.setAttribute('data-frozen', String(frozen));
  return el;
}

export function tickTimers(now: number): void {
  const all = document.querySelectorAll<HTMLElement>('.timer');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    const frozen = el.getAttribute('data-frozen');
    const left = frozen !== null ? Number(frozen) : Math.max(0, Number(el.getAttribute('data-deadline')) - now);
    const secs = el.querySelector('.secs');
    const text = String(Math.ceil(left / 1000));
    if (secs && secs.textContent !== text) secs.textContent = text;
    const bar = el.querySelector<HTMLElement>('.bar i');
    if (bar) bar.style.width = `${Math.min(100, (left / Number(el.getAttribute('data-total'))) * 100)}%`;
    el.classList.toggle('late', left <= 5000 && frozen === null);
  }
}
