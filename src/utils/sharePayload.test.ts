import { describe, expect, it } from 'vitest';
import type { PlayRecord } from '../types';
import {
  decodeSharePayload,
  encodeSharePayload,
  MAX_DECOMPRESSED_BYTES,
  MAX_ENCODED_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_PARTICIPANTS
} from './sharePayload';

const makePlay = (overrides: Partial<PlayRecord> = {}): PlayRecord => ({
  id: 'play_1',
  gameId: 'game_local',
  gameTitle: '카탄',
  gameImageUrl: 'https://example.com/cover.png',
  date: '2026.10.30',
  startTime: '19:00',
  endTime: '20:30',
  durationMinutes: 90,
  location: '보드게임 카페',
  participants: [
    {
      id: 'p_me',
      name: '나',
      score: 10,
      rank: 1,
      isWinner: true,
      characterOrFaction: '빨강',
      notes: '도시 위주'
    },
    { id: 'p_1', name: '민수', score: 7, rank: 2, isWinner: false, characterOrFaction: '', notes: '' }
  ],
  winnerNames: ['나'],
  myResult: '승리',
  isTeamPlay: false,
  hasExpansion: false,
  expansionName: '',
  rating: 5,
  review: '길이 막혀서 항구로 돌림',
  photos: [{ id: 'ph1', url: 'data:image/png;base64,abc', caption: '', rotation: 0 }],
  createdAt: '',
  updatedAt: '',
  ...overrides
});

const encodeRaw = async (value: unknown, prefix: 'z' | 'u' = 'z') => {
  const json = JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let body = bytes;
  if (prefix === 'z') {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    body = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  let binary = '';
  body.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `${prefix}.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
};

const valid = (overrides: Record<string, unknown> = {}) => ({
  v: 2,
  by: '지민',
  gid: 'seed-2',
  g: '카탄',
  d: '2026.10.30',
  st: '19:00',
  et: '20:30',
  dm: 90,
  l: '카페',
  t: 0,
  x: '',
  r: '승리',
  n: '메모',
  p: [
    { n: '지민', s: 10, k: 1, w: 1, c: '', o: '' },
    { n: '민수', s: 7, k: 2, w: 0, c: '', o: '' }
  ],
  ...overrides
});

describe('encodeSharePayload', () => {
  it('round-trips a play, swaps 나, and keeps notes', async () => {
    const encoded = await encodeSharePayload(
      makePlay({ isTeamPlay: true, hasExpansion: true, expansionName: '항해자' }),
      '  지민  ',
      'seed-2'
    );
    expect(encoded?.startsWith('z.')).toBe(true);
    const decoded = await decodeSharePayload(encoded);
    expect(decoded).toEqual({
      ok: true,
      play: {
        sharedBy: '지민',
        catalogId: 'seed-2',
        gameTitle: '카탄',
        date: '2026.10.30',
        startTime: '19:00',
        endTime: '20:30',
        durationMinutes: 90,
        location: '보드게임 카페',
        isTeamPlay: true,
        expansionName: '항해자',
        sharerResult: '승리',
        notes: '길이 막혀서 항구로 돌림',
        participants: [
          {
            name: '지민',
            score: 10,
            rank: 1,
            isWinner: true,
            characterOrFaction: '빨강',
            notes: '도시 위주'
          },
          { name: '민수', score: 7, rank: 2, isWinner: false, characterOrFaction: '', notes: '' }
        ]
      }
    });
  });

  it('never carries photos, rating, local game ids, emails or user ids', async () => {
    const encoded = await encodeSharePayload(makePlay(), '지민');
    const decoded = await decodeSharePayload(encoded);
    const json = JSON.stringify(decoded);
    expect(json).not.toContain('game_local');
    expect(json).not.toContain('data:image');
    expect(json).not.toContain('rating');
    expect(json).not.toContain('play_1');
  });

  it('returns null when the title or a participant name is empty', async () => {
    expect(await encodeSharePayload(makePlay({ gameTitle: '  ' }), '지민')).toBeNull();
    expect(
      await encodeSharePayload(
        makePlay({
          participants: [{ id: 'p_1', name: '  ', score: null, rank: null, isWinner: false }]
        }),
        '지민'
      )
    ).toBeNull();
    expect(
      await encodeSharePayload(
        makePlay({
          myResult: '해킹' as PlayRecord['myResult'],
          participants: [{ id: 'x', name: '민수', score: null, rank: null, isWinner: false }]
        }),
        '지민'
      )
    ).not.toBeNull();
    expect(await encodeSharePayload(makePlay({ participants: [] }), '지민')).toBeNull();
  });

  it('drops the expansion name when the play had no expansion', async () => {
    const encoded = await encodeSharePayload(makePlay({ hasExpansion: false, expansionName: '남은 이름' }), '지민');
    const decoded = await decodeSharePayload(encoded);
    expect(decoded.ok && decoded.play.expansionName).toBe('');
  });

  it('returns null when the encoded form would exceed the QR-friendly cap', async () => {
    const original = globalThis.CompressionStream;
    Object.defineProperty(globalThis, 'CompressionStream', { value: undefined, configurable: true });
    try {
      const participants = Array.from({ length: MAX_PARTICIPANTS }, (_, i) => ({
        id: `p_${i}`,
        name: `이름${i}${'가'.repeat(20)}`,
        score: i,
        rank: i,
        isWinner: i === 0,
        characterOrFaction: '진영'.repeat(20),
        notes: '메모'.repeat(40)
      }));
      expect(
        await encodeSharePayload(
          makePlay({ participants, review: '한줄메모'.repeat(80), location: '장소'.repeat(40) }),
          '지민'
        )
      ).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'CompressionStream', { value: original, configurable: true });
    }
  });

  it('encodes without CompressionStream as an uncompressed payload', async () => {
    const original = globalThis.CompressionStream;
    Object.defineProperty(globalThis, 'CompressionStream', { value: undefined, configurable: true });
    try {
      const encoded = await encodeSharePayload(makePlay({ durationMinutes: 0 }), '지민');
      expect(encoded?.startsWith('u.')).toBe(true);
      expect((await decodeSharePayload(encoded)).ok).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'CompressionStream', { value: original, configurable: true });
    }
  });
});

describe('decodeSharePayload', () => {
  it('rejects a missing payload', async () => {
    expect(await decodeSharePayload(null)).toEqual({ ok: false, reason: 'missing' });
    expect(await decodeSharePayload('')).toEqual({ ok: false, reason: 'missing' });
  });

  it('rejects a payload longer than the cap', async () => {
    expect(await decodeSharePayload(`z.${'a'.repeat(MAX_ENCODED_LENGTH)}`)).toEqual({ ok: false, reason: 'tooBig' });
  });

  it('rejects text that is not a tagged base64 payload', async () => {
    expect(await decodeSharePayload('%%%')).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload('z.')).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload('z.!!!')).toEqual({ ok: false, reason: 'damaged' });
    // A length of 4n+1 is not valid base64: atob throws instead of returning bytes.
    expect(await decodeSharePayload('z.A')).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload('u.AAAAA')).toEqual({ ok: false, reason: 'damaged' });
    expect(
      await decodeSharePayload(`z.${btoa('not-deflate').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`)
    ).toEqual({
      ok: false,
      reason: 'damaged'
    });
  });

  it('reads an uncompressed u. payload and rejects an oversized one', async () => {
    const encoded = await encodeRaw(valid(), 'u');
    const decoded = await decodeSharePayload(encoded);
    expect(decoded.ok && decoded.play.gameTitle).toBe('카탄');
    const huge = `u.${'A'.repeat(Math.ceil(((MAX_DECOMPRESSED_BYTES + 10) * 4) / 3))}`;
    const oversized = await decodeSharePayload(huge.slice(0, MAX_ENCODED_LENGTH));
    expect(oversized.ok).toBe(false);
  });

  it('rejects JSON that is not a version 2 object with a title and players', async () => {
    expect(await decodeSharePayload(await encodeRaw(5))).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload(await encodeRaw(valid({ v: 1 })))).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload(await encodeRaw(valid({ g: '  ' })))).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload(await encodeRaw(valid({ p: [] })))).toEqual({ ok: false, reason: 'damaged' });
    expect(await decodeSharePayload(await encodeRaw(valid({ p: 'nope' })))).toEqual({ ok: false, reason: 'damaged' });
  });

  it('rejects compressed data that inflates past the decompress cap', async () => {
    const bomb = { ...valid(), pad: 'x'.repeat(MAX_DECOMPRESSED_BYTES + 50) };
    expect(await decodeSharePayload(await encodeRaw(bomb))).toEqual({ ok: false, reason: 'damaged' });
  });

  it('clips fields, caps players, and ignores extra keys', async () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ n: `P${i}`, s: i, k: i, w: 0 }));
    const decoded = await decodeSharePayload(
      await encodeRaw(
        valid({
          p: many,
          g: 'G'.repeat(200),
          by: 'B'.repeat(100),
          n: 'N'.repeat(800),
          userId: 'attacker',
          email: 'a@b.c',
          id: 'play_x'
        })
      )
    );
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.play.participants).toHaveLength(20);
    expect(decoded.play.gameTitle).toHaveLength(80);
    expect(decoded.play.sharedBy).toHaveLength(30);
    expect(decoded.play.notes).toHaveLength(MAX_NOTES_LENGTH);
    expect(decoded.play).not.toHaveProperty('userId');
    expect(decoded.play).not.toHaveProperty('email');
  });

  it('skips malformed participants and treats markup as text', async () => {
    const decoded = await decodeSharePayload(
      await encodeRaw(
        valid({
          p: [
            null,
            { n: '   ' },
            { n: '<img src=x onerror=alert(1)>', s: '9', k: Number.NaN, w: true },
            { n: '민수', w: 1 }
          ]
        })
      )
    );
    expect(decoded.ok && decoded.play.participants).toEqual([
      {
        name: '<img src=x onerror=alert(1)>',
        score: null,
        rank: null,
        isWinner: false,
        characterOrFaction: '',
        notes: ''
      },
      { name: '민수', score: null, rank: null, isWinner: true, characterOrFaction: '', notes: '' }
    ]);
  });

  it('clamps duration and falls back to 참여', async () => {
    const low = await decodeSharePayload(await encodeRaw(valid({ dm: -3, r: '해킹', t: true })));
    expect(low.ok && low.play.durationMinutes).toBe(0);
    expect(low.ok && low.play.sharerResult).toBe('참여');
    expect(low.ok && low.play.isTeamPlay).toBe(false);
    const high = await decodeSharePayload(await encodeRaw(valid({ dm: 99999, r: '무승부', t: 1 })));
    expect(high.ok && high.play.durationMinutes).toBe(1440);
    expect(high.ok && high.play.sharerResult).toBe('무승부');
    expect(high.ok && high.play.isTeamPlay).toBe(true);
  });

  it('treats a missing DecompressionStream as a damaged compressed link', async () => {
    const encoded = await encodeRaw(valid());
    const original = globalThis.DecompressionStream;
    Object.defineProperty(globalThis, 'DecompressionStream', { value: undefined, configurable: true });
    try {
      expect(await decodeSharePayload(encoded)).toEqual({ ok: false, reason: 'damaged' });
    } finally {
      Object.defineProperty(globalThis, 'DecompressionStream', { value: original, configurable: true });
    }
  });

  it('defaults a missing duration and treats omitted faction notes as empty', async () => {
    const decoded = await decodeSharePayload(await encodeRaw(valid({ dm: 'x', p: [{ n: '민수' }] })));
    expect(decoded.ok && decoded.play.durationMinutes).toBe(0);
    expect(decoded.ok && decoded.play.participants[0]).toEqual({
      name: '민수',
      score: null,
      rank: null,
      isWinner: false,
      characterOrFaction: '',
      notes: ''
    });
  });

  it('rejects JSON that is not parseable after inflate', async () => {
    const bytes = new TextEncoder().encode('not json');
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const body = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = '';
    body.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    const encoded = `z.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    expect(await decodeSharePayload(encoded)).toEqual({ ok: false, reason: 'damaged' });
  });
});
