import { describe, expect, it } from 'vitest';
import { findSeedMatch, normalizeTitle, seedMatchesQuery } from '../utils/titleMatch';
import { SEED_GAMES } from './seedGames';

describe('seed catalog', () => {
  it('keeps ids, BGG ids, and normalized names unique across games', () => {
    const ids = new Set<string>();
    const bggIds = new Set<number>();
    const names = new Map<string, string>();
    for (const game of SEED_GAMES) {
      expect(ids.has(game.id), game.id).toBe(false);
      ids.add(game.id);
      expect(game.title, game.title).not.toMatch(/미개봉|컴포업글|오거나이저/);
      if (game.bggId !== undefined) {
        expect(bggIds.has(game.bggId), `${game.title} ${game.bggId}`).toBe(false);
        bggIds.add(game.bggId);
      }
      if (game.minPlayers !== undefined && game.maxPlayers !== undefined) {
        expect(game.minPlayers, game.title).toBeLessThanOrEqual(game.maxPlayers);
      }
      if (game.weight !== undefined) {
        expect(game.weight, game.title).toBeGreaterThanOrEqual(1);
        expect(game.weight, game.title).toBeLessThanOrEqual(5);
      }
      for (const label of [game.title, ...(game.aliases ?? [])]) {
        const key = normalizeTitle(label);
        if (key.length < 2) continue;
        const owner = names.get(key);
        expect(owner === undefined || owner === game.id, `${label} also belongs to ${owner}`).toBe(true);
        names.set(key, game.id);
      }
    }
    expect(SEED_GAMES).toHaveLength(969);
  });

  it('finds alternate names and keeps corrected editions apart', () => {
    expect(findSeedMatch('레일로드 잉크', SEED_GAMES)?.game.title).toBe('레일로드 잉크');
    expect(findSeedMatch('레일로드 잉크: 딥 블루 에디션', SEED_GAMES)?.game.titleEn).toBe('Railroad Ink');
    expect(findSeedMatch('뱅 다이스', SEED_GAMES)?.game.titleEn).toBe('BANG! The Dice Game');
    expect(findSeedMatch('플립 7', SEED_GAMES)?.game.bggId).toBe(420087);
    expect(findSeedMatch('플립 7 매운맛', SEED_GAMES)?.game.bggId).toBe(463441);
    expect(seedMatchesQuery(SEED_GAMES[0], '스플렌더')).toBe(true);
    expect(seedMatchesQuery(SEED_GAMES[0], '전략')).toBe(true);
    expect(seedMatchesQuery(SEED_GAMES[0], '   ')).toBe(false);
    expect(seedMatchesQuery(SEED_GAMES[0], '없는게임이름')).toBe(false);
  });

  it('keeps the checked corrections on games that disagreed with the collection list', () => {
    const byTitle = new Map(SEED_GAMES.map((game) => [game.title, game]));
    expect(byTitle.get('파크스')).toMatchObject({ weight: 2.13, bestPlayers: '3인', bggId: 266524 });
    expect(byTitle.get('요코하마')?.bestPlayers).toBe('3인');
    expect(byTitle.get('아크 노바')?.bestPlayers).toBe('2인');
    expect(byTitle.get('스컬킹')?.bestPlayers).toBe('4-6인');
    expect(byTitle.get('꼬치의 달인')).toMatchObject({
      titleEn: 'Kushi Express',
      playTime: 20,
      weight: 1.17,
      bestPlayers: '4인'
    });
    expect(byTitle.get('카탄')).toMatchObject({
      titleEn: 'Catan',
      titleDe: 'Die Siedler von Catan',
      titleFr: 'Les Colons de Catane',
      titleJa: 'カタンの開拓者'
    });
    expect(byTitle.get('윙스팬')?.titleDe).toBe('Flügelschlag');
    expect(byTitle.get('치킨차차')).toMatchObject({
      titleEn: 'Chicken Cha Cha Cha',
      weight: 1.12,
      recommendedAge: 4,
      bggId: 3570
    });
    expect(byTitle.has('치킨차차차')).toBe(false);
  });
});
