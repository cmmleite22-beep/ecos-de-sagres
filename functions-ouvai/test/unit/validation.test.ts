import { describe, expect, it } from 'vitest';
import { minPlayersFor, modesFor } from '../../src/config.js';
import { checkAvatar, checkLang, checkMaxPlayers, checkModes, checkPin, checkRounds, cleanName, nameKey, randomPin, GameError } from '../../src/validation.js';

const reason = (f: () => unknown) => { try { f(); } catch (e) { return (e as GameError).reason; } return 'ok'; };

describe('nome', () => {
  it('limpa espaços e caracteres de controlo', () => {
    expect(cleanName('  Ana   Rita \u0007 ')).toBe('Ana Rita');
    expect(cleanName('Jo​ão')).toBe('João');
  });
  it('recusa vazio, demasiado longo ou não texto', () => {
    expect(reason(() => cleanName('   '))).toBe('invalid-name');
    expect(reason(() => cleanName('x'.repeat(17)))).toBe('invalid-name');
    expect(reason(() => cleanName(42))).toBe('invalid-name');
    expect(cleanName('🙂'.repeat(16))).toHaveLength(32); // 16 emojis contam como 16 caracteres
  });
  it('compara sem maiúsculas nem acentos', () => {
    expect(nameKey('JOÃO')).toBe(nameKey('joao'));
  });
});

describe('opções da sala', () => {
  it('aceita só as 3 línguas', () => {
    expect(checkLang('pt-PT')).toBe('pt-PT');
    expect(reason(() => checkLang('fr'))).toBe('invalid-lang');
  });
  it('modos: pelo menos um, sem repetidos, ordem fixa', () => {
    expect(checkModes(['who', 'quiz', 'quiz'])).toEqual(['quiz', 'who']);
    expect(reason(() => checkModes([]))).toBe('invalid-modes');
    expect(reason(() => checkModes(['poker']))).toBe('invalid-modes');
  });
  it('máximo de jogadores entre 4 e 10', () => {
    expect(checkMaxPlayers(4)).toBe(4);
    expect(checkMaxPlayers(10)).toBe(10);
    expect(reason(() => checkMaxPlayers(3))).toBe('invalid-max');
    expect(reason(() => checkMaxPlayers(11))).toBe('invalid-max');
    expect(reason(() => checkMaxPlayers(5.5))).toBe('invalid-max');
  });
  it('rondas entre 3 e 20; sem valor fica a habitual', () => {
    expect(checkRounds(undefined)).toBeNull();
    expect(checkRounds(null)).toBeNull();
    expect(checkRounds(3)).toBe(3);
    expect(checkRounds(20)).toBe(20);
    for (const bad of [2, 21, 7.5, '10', true]) expect(reason(() => checkRounds(bad))).toBe('invalid-rounds');
  });
  it('avatar só da lista', () => {
    expect(checkAvatar('polvo')).toBe('polvo');
    expect(reason(() => checkAvatar('../x'))).toBe('invalid-avatar');
  });
});

describe('PIN', () => {
  it('aceita 6 algarismos, mesmo com espaços', () => {
    expect(checkPin('123 456')).toBe('123456');
    expect(reason(() => checkPin('12345'))).toBe('invalid-pin');
    expect(reason(() => checkPin(undefined))).toBe('invalid-pin');
  });
  it('gera sempre 6 algarismos sem zero à esquerda', () => {
    expect(randomPin(() => 0)).toBe('100000');
    expect(randomPin(() => 0.999999)).toBe('999999');
  });
});

describe('jogadores mínimos', () => {
  it('2 com quiz ou desafios, 4 só com bluff e votação', () => {
    expect(minPlayersFor(['quiz'])).toBe(2);
    expect(minPlayersFor(['challenges', 'who'])).toBe(2);
    expect(minPlayersFor(['bluff', 'who'])).toBe(4);
  });
  it('abaixo de 4 jogadores tira o bluff e a votação', () => {
    expect(modesFor(['quiz', 'challenges', 'bluff', 'who'], 3)).toEqual(['quiz', 'challenges']);
    expect(modesFor(['quiz', 'who'], 2)).toEqual(['quiz']);
    expect(modesFor(['quiz', 'challenges', 'bluff', 'who'], 4)).toEqual(['quiz', 'challenges', 'bluff', 'who']);
  });
});
