import { describe, expect, it } from 'vitest';
import { displayTitle, secondaryTitle } from './displayTitle';

const game = {
  title: '카탄',
  titleEn: 'Catan',
  titleDe: 'Die Siedler von Catan',
  titleFr: 'Les Colons de Catane',
  titleJa: 'カタンの開拓者'
};

describe('displayTitle', () => {
  it('keeps the Korean title for Korean', () => {
    expect(displayTitle(game, 'ko')).toBe('카탄');
    expect(displayTitle(game, 'ko-KR')).toBe('카탄');
  });

  it('uses the locale title, then English, then the stored title', () => {
    expect(displayTitle(game, 'de')).toBe('Die Siedler von Catan');
    expect(displayTitle(game, 'de-AT')).toBe('Die Siedler von Catan');
    expect(displayTitle(game, 'fr')).toBe('Les Colons de Catane');
    expect(displayTitle(game, 'ja')).toBe('カタンの開拓者');
    expect(displayTitle(game, 'en')).toBe('Catan');
    expect(displayTitle({ title: '카탄', titleEn: 'Catan' }, 'de')).toBe('Catan');
    expect(displayTitle({ title: '카탄', titleEn: '  ' }, 'en')).toBe('카탄');
    expect(displayTitle({ title: '카탄', titleDe: '   ' }, 'de')).toBe('카탄');
    expect(displayTitle({ title: '카탄' }, 'en-US')).toBe('카탄');
  });

  it('shows the other name underneath when it is different', () => {
    expect(secondaryTitle(game, 'ko')).toBe('Catan');
    expect(secondaryTitle(game, 'de')).toBe('카탄');
    expect(secondaryTitle({ title: '카탄', titleEn: '' }, 'ko')).toBe('');
    expect(secondaryTitle({ title: 'Catan', titleEn: 'Catan' }, 'en')).toBe('');
  });
});
