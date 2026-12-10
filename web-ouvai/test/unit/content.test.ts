import { describe, expect, it } from 'vitest';
import { catLabel, t, vaiVars } from '../../src/shared/i18n';
import { toRound, toSession } from '../../src/shared/backend';
import { DEFAULT_POINTS } from '../../src/shared/model';

describe('temas, desafios em grupo e pontos vindos do servidor', () => {
  it('temas conhecidos usam a tradução; temas novos da consola usam o nome que o servidor manda', () => {
    expect(catLabel('pt-PT', { cat: 'tv', catName: 'x' })).toBe('Televisão');
    expect(catLabel('es', { cat: 'confess' })).toBe('Confesiones');
    expect(catLabel('en', { cat: 'jardim', catName: 'Gardening' })).toBe('Gardening');
    expect(catLabel('en', { cat: '' })).toBe('');
  });
  it('a ronda traz o nome do tema e se o desafio é em grupo', () => {
    const r = toRound({ n: 1, total: 5, phase: 'show', mode: 'challenges', cat: 'jardim', catName: 'Jardinagem', group: true })!;
    expect(r).toMatchObject({ cat: 'jardim', catName: 'Jardinagem', group: true });
    expect(toRound({ n: 1, total: 5, phase: 'show', cat: '<script>' })!.cat).toBe('');
  });
  it('os textos do VAI mostram os pontos configurados (e os habituais se o servidor não os mandar)', () => {
    const s = toSession('x', { points: { vaiWin: 300, vaiLose: -150 } });
    expect(s.points).toEqual({ ...DEFAULT_POINTS, vaiWin: 300, vaiLose: -150 });
    expect(t('pt-PT', 'betVaiHint', vaiVars(s.points))).toBe('Acertas +300, erras −150');
    expect(t('en', 'tvBetVai', vaiVars(toSession('y', {}).points))).toBe('Right: +200 · Wrong: −100');
  });
});
