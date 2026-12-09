import { describe, expect, it } from 'vitest';
import { ALL_TEXTS, errorText, t } from '../../src/shared/i18n';
import { cleanName, formatPin, joinLink, parseCastMessage, parsePin, pickLang } from '../../src/shared/model';

describe('regras do comando web', () => {
  it('limpa e valida nomes como o servidor', () => {
    expect(cleanName('  Ana   Maria ')).toBe('Ana Maria');
    expect(cleanName('')).toBeNull();
    expect(cleanName('x'.repeat(17))).toBeNull();
    expect(cleanName('😀'.repeat(16))).toBe('😀'.repeat(16));
    expect(cleanName('Zé​\u0007')).toBe('Zé');
  });
  it('lê e mostra o PIN', () => {
    expect(parsePin('123 456')).toBe('123456');
    expect(parsePin('12345')).toBeNull();
    expect(formatPin('123456')).toBe('123 456');
    expect(joinLink('https://x.test/ouvai/entrar/', '123456')).toBe('https://x.test/ouvai/entrar/?pin=123456');
  });
  it('escolhe a língua do aparelho; as que não temos ficam em inglês', () => {
    expect(pickLang(['pt-BR', 'en'])).toBe('pt-PT');
    expect(pickLang(['es-MX'])).toBe('es');
    expect(pickLang(['fr-FR', 'es'])).toBe('es');
    expect(pickLang(['de'])).toBe('en');
    expect(pickLang([])).toBe('en');
  });
});

describe('mensagens do canal Cast', () => {
  const ok = { type: 'attach', sessionId: 'AbCdEfGhIj0123456789', invite: 'a'.repeat(32) };
  it('aceita a mensagem do anfitrião, como objeto ou como texto', () => {
    expect(parseCastMessage(ok)).toEqual(ok);
    expect(parseCastMessage(JSON.stringify(ok))).toEqual(ok);
  });
  it('ignora tudo o que não tiver o formato certo', () => {
    expect(parseCastMessage(null)).toBeNull();
    expect(parseCastMessage('não é json')).toBeNull();
    expect(parseCastMessage({ ...ok, type: 'outra' })).toBeNull();
    expect(parseCastMessage({ ...ok, invite: 'curto' })).toBeNull();
    expect(parseCastMessage({ ...ok, sessionId: '../../x' })).toBeNull();
    expect(parseCastMessage({ ...ok, extra: '<script>' })).toEqual(ok); // campos a mais são deitados fora
  });
});

describe('textos nas três línguas', () => {
  const keys = (o: object) => Object.keys(o).sort();
  it('todas as línguas têm as mesmas chaves e nenhum texto vazio', () => {
    for (const lang of ['en', 'es'] as const) {
      expect(keys(ALL_TEXTS[lang])).toEqual(keys(ALL_TEXTS['pt-PT']));
      expect(keys(ALL_TEXTS[lang].errors)).toEqual(keys(ALL_TEXTS['pt-PT'].errors));
    }
    for (const lang of ['pt-PT', 'en', 'es'] as const) {
      for (const [k, v] of Object.entries(ALL_TEXTS[lang])) if (typeof v === 'string') expect(v, `${lang}.${k}`).not.toBe('');
    }
  });
  it('substitui variáveis e tem sempre um texto para erros desconhecidos', () => {
    expect(t('pt-PT', 'tvPlayers', { n: 3, max: 10 })).toBe('3 de 10 jogadores');
    expect(t('en', 'tvMissingMany', { n: 2 })).toBe('2 more players needed to start');
    expect(errorText('es', 'room-full')).toBe('La sala está llena.');
    expect(errorText('en', 'motivo-novo')).toBe('Something went wrong. Try again.');
  });
});
