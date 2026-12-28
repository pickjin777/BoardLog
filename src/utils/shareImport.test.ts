import { describe, expect, it } from 'vitest';
import { alreadyImported, matchingSeat, resultForSeat, toOneClickRecord } from './shareImport';
import type { SharedPlayPayload } from './sharePayload';

const shared = (overrides: Partial<SharedPlayPayload> = {}): SharedPlayPayload => ({
  sharedBy: '철수',
  catalogId: 'seed-2',
  gameTitle: '카탄',
  date: '2026.10.30',
  startTime: '19:00',
  endTime: '20:30',
  durationMinutes: 90,
  location: '카페',
  isTeamPlay: false,
  expansionName: '',
  sharerResult: '패배',
  notes: '항구',
  participants: [
    { name: '철수', score: 8, rank: 2, isWinner: false, characterOrFaction: '', notes: '' },
    { name: '영희', score: 10, rank: 1, isWinner: true, characterOrFaction: '', notes: '' }
  ],
  ...overrides
});

describe('share import', () => {
  it('matches a unique recipient name and ignores ambiguous duplicates', () => {
    expect(matchingSeat(shared(), '영희')).toBe(1);
    expect(matchingSeat(shared(), ' 영희 ')).toBe(1);
    expect(matchingSeat(shared(), '')).toBeNull();
    expect(matchingSeat(shared(), '민수')).toBeNull();
    expect(
      matchingSeat(
        shared({
          participants: [
            { name: '영희', score: 1, rank: 1, isWinner: true, characterOrFaction: '', notes: '' },
            { name: '영희', score: 0, rank: 2, isWinner: false, characterOrFaction: '', notes: '' }
          ]
        }),
        '영희'
      )
    ).toBeNull();
  });

  it('scores the matched seat and otherwise records 참여', () => {
    expect(resultForSeat(shared(), 1)).toBe('승리');
    expect(resultForSeat(shared(), 0)).toBe('패배');
    expect(resultForSeat(shared(), null)).toBe('참여');
    const draw = shared({
      sharerResult: '무승부',
      participants: [
        { name: '철수', score: 5, rank: null, isWinner: false, characterOrFaction: '', notes: '' },
        { name: '영희', score: 5, rank: null, isWinner: false, characterOrFaction: '', notes: '' }
      ]
    });
    expect(resultForSeat(draw, 0)).toBe('무승부');
    expect(resultForSeat(draw, null)).toBe('무승부');
    const open = shared({
      sharerResult: '참여',
      participants: [{ name: '철수', score: null, rank: null, isWinner: false, characterOrFaction: '', notes: '' }]
    });
    expect(resultForSeat(open, 0)).toBe('참여');
    expect(resultForSeat(open, null)).toBe('참여');
    expect(resultForSeat(shared(), 9)).toBe('패배');
  });

  it('rewrites the matched seat to 나 and keeps notes without photos or rating', () => {
    const record = toOneClickRecord(shared({ expansionName: '항해자' }), '영희');
    expect(record.participants.map((p) => [p.id, p.name])).toEqual([
      ['p_0', '철수'],
      ['p_me', '나']
    ]);
    expect(record.myResult).toBe('승리');
    expect(record.review).toBe('항구');
    expect(record.rating).toBe(0);
    expect(record.photos).toEqual([]);
    expect(record.hasExpansion).toBe(true);
    expect(toOneClickRecord(shared(), '민수').participants.every((p) => p.name !== '나')).toBe(true);
    expect(toOneClickRecord(shared(), '민수').myResult).toBe('참여');
  });

  it('detects a play that is already on the recipient log', () => {
    const record = toOneClickRecord(shared(), '영희');
    expect(alreadyImported(shared(), [record], '영희')).toBe(true);
    expect(alreadyImported(shared(), [], '영희')).toBe(false);
  });
});
