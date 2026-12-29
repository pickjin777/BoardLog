import { describe, expect, it } from 'vitest';
import {
  gameMatchesFilters,
  playMatchesFilters,
  uniqueGameGenres,
  uniqueGameLocations,
  uniquePlayLocations
} from './collectionQuery';

describe('collection filters', () => {
  it('matches a game even when text fields are missing', () => {
    const broken = { title: '카탄', genre: undefined, tags: undefined, titleEn: undefined };
    expect(gameMatchesFilters(broken, { query: '카', ownership: '전체', tag: null })).toBe(true);
    expect(gameMatchesFilters(broken, { query: '없는말', ownership: '전체', tag: null })).toBe(false);
    expect(
      gameMatchesFilters({ title: '카탄', ownershipStatus: '보유중' }, { query: '', ownership: '빌림', tag: null })
    ).toBe(false);
    expect(gameMatchesFilters({ title: '카탄', tags: ['파티'] }, { query: '', ownership: '전체', tag: '파티' })).toBe(
      true
    );
    expect(gameMatchesFilters({ title: '카탄', tags: ['파티'] }, { query: '', ownership: '전체', tag: '전략' })).toBe(
      false
    );
  });

  it('matches a play even when participants are missing', () => {
    const play = { gameTitle: '카탄', location: '집', participants: undefined, myResult: '승리', date: '2026.11.01' };
    expect(playMatchesFilters(play, { query: '집', result: '전체', date: null })).toBe(true);
    expect(playMatchesFilters(play, { query: '없는', result: '전체', date: null })).toBe(false);
    expect(playMatchesFilters(play, { query: '', result: '패배', date: null })).toBe(false);
    expect(playMatchesFilters(play, { query: '', result: '전체', date: '2026.11.02' })).toBe(false);
    expect(
      playMatchesFilters(
        { ...play, participants: [{ name: '민수' }] },
        { query: '민수', result: '승리', date: '2026.11.01' }
      )
    ).toBe(true);
  });

  it('filters games by genre, player band, and shelf location', () => {
    const game = {
      title: '카탄',
      genre: ['전략', '가족'],
      minPlayers: 3,
      maxPlayers: 4,
      storageLocation: '거실',
      ownershipStatus: '보유중',
      tags: []
    };
    expect(gameMatchesFilters(game, { query: '', ownership: '전체', tag: null, genre: '전략' })).toBe(true);
    expect(gameMatchesFilters(game, { query: '', ownership: '전체', tag: null, genre: '파티' })).toBe(false);
    expect(gameMatchesFilters(game, { query: '', ownership: '전체', tag: null, players: 'under4' })).toBe(true);
    expect(gameMatchesFilters(game, { query: '', ownership: '전체', tag: null, players: 'twoPlayers' })).toBe(false);
    expect(gameMatchesFilters(game, { query: '', ownership: '전체', tag: null, location: '거실' })).toBe(true);
    expect(gameMatchesFilters(game, { query: '', ownership: '전체', tag: null, location: '서재' })).toBe(false);
  });

  it('filters plays by place and table size', () => {
    const play = {
      gameTitle: '카탄',
      location: '집',
      participants: [{ name: '나' }, { name: '민수' }],
      myResult: '승리',
      date: '2026.11.01'
    };
    expect(playMatchesFilters(play, { query: '', result: '전체', date: null, location: '집' })).toBe(true);
    expect(playMatchesFilters(play, { query: '', result: '전체', date: null, location: '카페' })).toBe(false);
    expect(playMatchesFilters(play, { query: '', result: '전체', date: null, players: 'two' })).toBe(true);
    expect(playMatchesFilters(play, { query: '', result: '전체', date: null, players: 'solo' })).toBe(false);
  });

  it('collects unique genres and places from real rows', () => {
    expect(uniqueGameGenres([{ genre: ['전략', '가족'] }, { genre: ['가족'] }, { genre: undefined }])).toEqual([
      '가족',
      '전략'
    ]);
    expect(
      uniqueGameLocations([{ storageLocation: '거실' }, { storageLocation: '' }, { storageLocation: '거실' }])
    ).toEqual(['거실']);
    expect(uniquePlayLocations([{ location: '집' }, { location: '  ' }, { location: '카페' }])).toEqual(['집', '카페']);
  });
});
