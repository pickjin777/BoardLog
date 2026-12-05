import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractLocaleTitles } from '../../scripts/localeTitlePlugin';

describe('locale title chunks', () => {
  it('moves de, fr, and ja titles out of the catalog source without dropping the Korean or English name', () => {
    const source = ['src/data/seedGames.ts', 'src/data/seedGamesExtra.ts']
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n');
    const { code, maps } = extractLocaleTitles(source);
    expect(Object.keys(maps.titleDe)).toHaveLength(41);
    expect(Object.keys(maps.titleFr)).toHaveLength(37);
    expect(Object.keys(maps.titleJa)).toHaveLength(370);
    expect(maps.titleDe['seed-2']).toBe('Die Siedler von Catan');
    expect(maps.titleFr['seed-2']).toBe('Les Colons de Catane');
    expect(maps.titleJa['seed-2']).toBe('カタンの開拓者');
    expect(code).not.toMatch(/titleDe:|titleFr:|titleJa:/);
    expect(code).toContain("title: '카탄'");
    expect(code).toContain("titleEn: 'Catan'");
  });
});
