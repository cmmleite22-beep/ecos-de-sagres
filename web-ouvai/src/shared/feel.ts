// O que o telemóvel «sente» em cada ecrã novo do jogo.
import type { RoomView } from './backend';

/** Padrão de vibração para o ecrã novo: um toque quando é a minha vez, e um resumo de como correu a ronda. */
export function buzzFor(view: RoomView, me: string): number | number[] | null {
  const s = view.session!;
  if (s.state === 'FINISHED') return [80, 60, 80, 60, 200];
  const r = s.round;
  if (!r || s.state === 'PAUSED') return null;
  if (r.phase === 'reveal') {
    const res = r.reveal ? r.reveal.players[me] : undefined;
    return !res || res.delta === 0 ? null : res.delta > 0 ? [40, 60, 40] : 250;
  }
  if (r.phase === 'answer' || r.phase === 'bet') return r.mode === 'challenges' && r.actor !== me ? null : 60;
  if (r.phase === 'show' || r.phase === 'tell') return r.actor === me ? [60, 40, 60] : null;
  if (r.phase === 'vote') return r.mode !== 'who' && r.actor === me ? null : 60;
  return null;
}
