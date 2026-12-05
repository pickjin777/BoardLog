import { describe, expect, it } from 'vitest';
import { localeMeta } from './messages';
import { baseLanguage, resolveLocale } from './resolveLocale';

const available = ['ko', 'en', 'de'];

describe('resolveLocale', () => {
  it('uses a saved language ahead of the device', () => {
    expect(resolveLocale('en', ['de-DE', 'ko-KR'], available)).toBe('en');
  });

  it('reads a regional tag down to the language', () => {
    expect(resolveLocale('', ['de-DE', 'en-US'], available)).toBe('de');
    expect(baseLanguage('JA-jp')).toBe('ja');
  });

  it('falls back to Korean when the device language has no file', () => {
    expect(resolveLocale('', ['fr-FR', 'ja'], available)).toBe('ko');
    expect(resolveLocale('fr', ['ja'], available)).toBe('ko');
    expect(resolveLocale('not-a-tag', [], available)).toBe('ko');
  });

  it('ignores a blank device list and a language code that is not two letters', () => {
    expect(resolveLocale('', [], available)).toBe('ko');
    expect(baseLanguage('')).toBe('');
    expect(baseLanguage('en-US')).toBe('en');
  });

  it('uses the first available file when Korean itself is missing', () => {
    expect(resolveLocale('', ['zh-CN'], ['en', 'de'])).toBe('en');
  });
});

describe('locale files', () => {
  it('ships Korean and English as complete, and German as a draft', () => {
    const byCode = new Map(localeMeta.map((locale) => [locale.code, locale]));
    expect(byCode.get('ko')?.draft).toBe(false);
    expect(byCode.get('en')?.draft).toBe(false);
    expect(byCode.get('de')?.draft).toBe(true);
    expect(byCode.get('de')?.note.toLowerCase()).toContain('native');
    expect(byCode.has('fr')).toBe(false);
    expect(byCode.has('ja')).toBe(false);
  });
});
