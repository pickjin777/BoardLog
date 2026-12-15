import { describe, expect, it } from 'vitest';
import type { SeedGame } from '../types';
import {
  applyCatalogOverlay,
  blankCatalogEntry,
  catalogDeleteFilter,
  catalogIssues,
  CATALOG_FORMAT,
  CATALOG_VERSION,
  entryFromSeed,
  newCatalogId,
  normalizeImageLicense,
  readCatalogFile,
  seedLabelsFromGames,
  type CatalogEntry
} from './catalogDraft';

const seed = (patch: Partial<SeedGame> = {}): SeedGame => ({
  id: 'seed-1',
  title: '스플렌더',
  titleEn: 'Splendor',
  imageUrl: '',
  genre: ['전략'],
  publisher: '스페이스 카우보이즈',
  ...patch
});

function en(patch: Partial<CatalogEntry> = {}): CatalogEntry {
  return { ...blankCatalogEntry('cat-azul000001', 'en'), title: 'Azul', titleEn: 'Azul', ...patch };
}

function file(games: CatalogEntry[]) {
  return { format: CATALOG_FORMAT, version: CATALOG_VERSION, games } as const;
}

function messages(games: CatalogEntry[], seeds: { id: string; labels: string[] }[] = []) {
  return catalogIssues(file(games), seeds).map((item) => item.message);
}

describe('catalog delete filter', () => {
  it('builds an id list only from catalog ids', () => {
    expect(catalogDeleteFilter([])).toBe('id=not.is.null');
    expect(catalogDeleteFilter(['cat-azul000001', 'a'])).toBe('id=not.in.(cat-azul000001,a)');
    expect(catalogDeleteFilter(['cat-azul000001', 'id),or'])).toBeNull();
    expect(catalogDeleteFilter(['Ab'])).toBeNull();
    expect(catalogDeleteFilter(['a,b'])).toBeNull();
    expect(catalogDeleteFilter([''])).toBeNull();
  });
});

describe('catalog draft', () => {
  it('accepts an english title and strips extra fields', () => {
    const read = readCatalogFile({
      format: CATALOG_FORMAT,
      version: 1,
      userId: 'attacker',
      games: [{ ...en({ tags: ['tile'], minPlayers: 2, maxPlayers: 4, playTime: 40, weight: 1.8 }), order: 9 }]
    });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.file).not.toHaveProperty('userId');
    expect(read.file.games[0]).not.toHaveProperty('order');
    expect(read.file.games[0]).not.toHaveProperty('userId');
    expect(read.issues).toEqual([]);
  });

  it('rejects corrupt files and files over the cap', () => {
    expect(readCatalogFile(null).ok).toBe(false);
    expect(readCatalogFile('no').ok).toBe(false);
    expect(readCatalogFile({ format: 'other', version: 1, games: [] })).toEqual({ ok: false, reason: 'corrupt' });
    expect(readCatalogFile({ format: CATALOG_FORMAT, version: 2, games: [] })).toEqual({
      ok: false,
      reason: 'corrupt'
    });
    expect(readCatalogFile({ format: CATALOG_FORMAT, version: 1, games: 'no' })).toEqual({
      ok: false,
      reason: 'corrupt'
    });
    const games = Array.from({ length: 501 }, () => en());
    expect(readCatalogFile({ format: CATALOG_FORMAT, version: 1, games })).toEqual({ ok: false, reason: 'over-limit' });
  });

  it('skips a broken entry and explains it', () => {
    const read = readCatalogFile({
      format: CATALOG_FORMAT,
      version: 1,
      games: [null, { ...en(), minPlayers: '2', hidden: 'yes' }, en()]
    });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.file.games).toHaveLength(1);
    expect(read.issues.some((item) => item.message === '항목을 읽지 못했습니다.')).toBe(true);
  });

  it('blocks invented korean names, bad images, and duplicate names', () => {
    expect(messages([en({ title: '아줄' })])).toContain(
      '한국어판 이름이 확인되지 않으면 제목은 영문명과 같아야 합니다. 한국어 이름을 만들지 마세요.'
    );
    expect(messages([en({ aliases: ['아줄'] })])).toContain('한국어판 이름이 없으면 별칭에도 한글을 넣지 마세요.');
    expect(messages([{ ...en(), id: 'cat-ko00000001', titleMode: 'ko', title: 'Azul' }])).toContain(
      '한국어판 이름은 한글이 포함되어야 합니다. 없으면 영문명만 쓰기를 고르세요.'
    );
    expect(messages([en({ title: '', titleEn: '' })])).toContain('영문명을 적으세요. 한글을 영문명에 넣지 않습니다.');
    expect(messages([en({ id: 'NO' })])).toContain('id 형식이 아닙니다.');
    expect(messages([en(), en()])).toContain('같은 id가 두 번 있습니다.');
    expect(messages([en(), en({ id: 'cat-azul000002' })])).toContain('같은 이름의 항목이 이미 있습니다.');
    expect(
      messages(
        [en({ id: 'cat-new0000001', title: 'Splendor', titleEn: 'Splendor' })],
        [{ id: 'seed-1', labels: ['스플렌더', 'Splendor', 'Splendor'] }]
      )
    ).toContain('시드 목록에 같은 이름이 있습니다. 그 항목을 고쳐 숨기거나 별칭을 바꾸세요.');
    expect(
      messages(
        [en({ id: 'seed-1', titleMode: 'ko', title: '스플렌더', titleEn: 'Splendor' })],
        [{ id: 'seed-1', labels: ['스플렌더', 'Splendor'] }]
      )
    ).not.toContain('시드 목록에 같은 이름이 있습니다. 그 항목을 고쳐 숨기거나 별칭을 바꾸세요.');
    expect(messages([en({ title: 'A'.repeat(41), titleEn: 'A'.repeat(41) })])).toContain(
      '제목은 40자 이하의 짧은 통칭입니다. 긴 이름은 별칭으로 옮기세요.'
    );
    expect(messages([en({ aliases: [''] })])).toContain('별칭은 1자에서 80자입니다.');
    expect(messages([en({ playTime: 0 }), en({ id: 'cat-time0000002', playTime: 1.5 })])).toContain(
      '시간은 1분에서 600분입니다. 모르면 비우세요.'
    );
    expect(messages([en({ weight: 0.5 })])).toContain('난이도는 1에서 5입니다. 모르면 비우세요.');
    expect(messages([en({ tags: ['타일,배치'] })])).toContain('태그는 16자 이하이고 쉼표를 넣지 않습니다.');
    expect(messages([en({ minPlayers: 3, maxPlayers: null })])).toContain(
      '최소 인원과 최대 인원을 같이 적거나 둘 다 비우세요.'
    );
    expect(messages([en({ minPlayers: 0, maxPlayers: 4 })])).toContain('인원은 1에서 20 사이의 정수입니다.');
    expect(messages([en({ minPlayers: 4, maxPlayers: 2 })])).toContain('최소 인원이 최대 인원보다 큽니다.');
    expect(messages([en({ minPlayers: 2, maxPlayers: 4 })])).not.toContain('인원은 1에서 20 사이의 정수입니다.');
  });

  it('requires a commons source and a usable license together', () => {
    const image = {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a.jpg',
      imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg',
      imageLicense: 'CC0' as const,
      imageCredit: 'Someone / CC0'
    };
    expect(messages([en(image)])).toEqual([]);
    expect(messages([en({ ...image, imageUrl: 'http://upload.wikimedia.org/a.jpg' })])).toContain(
      '이미지는 Wikimedia Commons 주소만 쓸 수 있습니다.'
    );
    expect(messages([en({ ...image, imageUrl: 'https://user:pass@upload.wikimedia.org/a.jpg' })])).toContain(
      '이미지는 Wikimedia Commons 주소만 쓸 수 있습니다.'
    );
    expect(messages([en({ ...image, imageUrl: 'not a url' })])).toContain(
      '이미지는 Wikimedia Commons 주소만 쓸 수 있습니다.'
    );
    expect(messages([en({ ...image, imageSource: 'https://example.com/a' })])).toContain(
      '출처는 commons.wikimedia.org 문서 주소입니다.'
    );
    expect(messages([en({ ...image, imageLicense: '' })])).toContain(
      '라이선스는 CC0, CC BY, CC BY-SA, 퍼블릭 도메인 중 하나입니다.'
    );
    expect(messages([en({ ...image, imageCredit: '' })])).toContain('이미지에는 만든 사람과 라이선스를 적습니다.');
    expect(normalizeImageLicense('CC BY')).toBe('CC-BY');
    expect(normalizeImageLicense('cc by sa')).toBe('CC-BY-SA');
    expect(normalizeImageLicense('CC-BY-NC')).toBe('');
    expect(normalizeImageLicense(1)).toBe('');
    const rejected = readCatalogFile({
      format: CATALOG_FORMAT,
      version: 1,
      games: [en({ imageLicense: 'CC-BY-NC' as CatalogEntry['imageLicense'] })]
    });
    expect(rejected.ok).toBe(true);
    if (rejected.ok) expect(rejected.issues.some((item) => item.message === '항목을 읽지 못했습니다.')).toBe(true);
  });

  it('rejects malformed entries field by field', () => {
    const base = en();
    const wrap = (games: unknown[]) => readCatalogFile({ format: CATALOG_FORMAT, version: 1, games });
    const broken = [
      [],
      { ...base, aliases: 'no' },
      { ...base, aliases: Array.from({ length: 9 }, () => 'Alias') },
      { ...base, tags: [1] },
      { ...base, id: 1 },
      { ...base, title: 1 },
      { ...base, titleEn: 1 },
      { ...base, titleMode: 'ja' },
      { ...base, minPlayers: 'x' },
      { ...base, minPlayers: 2, maxPlayers: 'x' },
      { ...base, minPlayers: 2, maxPlayers: 2, playTime: 'x' },
      { ...base, weight: Number.NaN },
      { ...base, imageUrl: 1 },
      { ...base, imageUrl: '', imageSource: 1 },
      { ...base, imageCredit: 1 },
      { ...base, hidden: 1 }
    ];
    for (const item of broken) {
      const read = wrap([item]);
      expect(read.ok).toBe(true);
      if (read.ok) expect(read.file.games).toEqual([]);
    }
    const withoutLists = { ...(base as unknown as Record<string, unknown>) };
    delete withoutLists.aliases;
    delete withoutLists.tags;
    const lists = wrap([withoutLists]);
    expect(lists.ok && lists.file.games[0]?.aliases).toEqual([]);
    const blankCount = wrap([{ ...base, minPlayers: '' }]);
    expect(blankCount.ok && blankCount.file.games[0]?.minPlayers).toBeNull();
    expect(seedLabelsFromGames([seed(), seed({ aliases: ['젬'] })])[1]?.labels).toContain('젬');
    expect(
      entryFromSeed(
        seed({
          title: 'Azul',
          titleEn: '',
          minPlayers: 2,
          imageSource: 'https://commons.wikimedia.org/a',
          imageCredit: 'A'
        })
      ).title
    ).toBe('Azul');
  });

  it('hides and patches without changing the seed object', () => {
    expect(newCatalogId()).toMatch(/^cat-[a-z0-9]{12}$/);
    const original = seed();
    const seeds = [original];
    expect(applyCatalogOverlay(seeds, [])).toBe(seeds);
    const visible = entryFromSeed(original);
    expect(applyCatalogOverlay(seeds, [visible])[0]).not.toBe(original);
    expect(applyCatalogOverlay(seeds, [visible])[0]?.title).toBe('스플렌더');
    const patch = entryFromSeed(original);
    patch.hidden = true;
    expect(applyCatalogOverlay(seeds, [patch])).toEqual([]);
    const renamed = entryFromSeed(original);
    renamed.tags = ['카드'];
    renamed.minPlayers = null;
    renamed.maxPlayers = null;
    renamed.playTime = null;
    renamed.weight = null;
    const next = applyCatalogOverlay(seeds, [renamed, en()]);
    expect(next[0]?.genre).toEqual(['카드']);
    expect(next[0]?.publisher).toBe('스페이스 카우보이즈');
    expect(next[0]?.minPlayers).toBeUndefined();
    expect(next[1]?.title).toBe('Azul');
    expect(next[1]?.publisher).toBe('');
    expect(original.genre).toEqual(['전략']);
    const other = seed({ id: 'seed-2', title: '카탄', titleEn: 'Catan' });
    const withNew = applyCatalogOverlay([original, other], [en({ id: 'cat-hide0000001', hidden: true }), en()]);
    expect(withNew[0]).toBe(original);
    expect(withNew[1]).toBe(other);
    expect(withNew).toHaveLength(3);
    expect(withNew[2]?.title).toBe('Azul');
    const counted = applyCatalogOverlay(
      [],
      [
        en({
          minPlayers: 2,
          maxPlayers: 4,
          playTime: 30,
          weight: 2,
          imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a.jpg',
          imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg',
          imageLicense: 'PD',
          imageCredit: 'A / PD'
        })
      ]
    );
    expect(counted[0]).toMatchObject({ minPlayers: 2, maxPlayers: 4, playTime: 30, weight: 2, imageLicense: 'PD' });
    const english = entryFromSeed(seed({ id: 'seed-9', title: 'Azul', titleEn: 'Azul', genre: [] }));
    expect(english.titleMode).toBe('en');
    const bare = entryFromSeed(seed({ titleEn: '', imageUrl: '  ' }));
    expect(bare.titleMode).toBe('ko');
    expect(bare.imageUrl).toBe('');
  });
});
