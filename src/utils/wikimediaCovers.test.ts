import { describe, expect, it } from 'vitest';
import type { SeedGame } from '../types';
import { applyWikimediaCovers, commonsImageIssues, type WikimediaCoverRecord } from './wikimediaCovers';

const seed = (id: string, title = '게임'): SeedGame => ({
  id,
  title,
  titleEn: 'Game',
  imageUrl: '',
  genre: ['전략'],
  publisher: '출판사'
});

const cover = (id: string, title = '게임'): WikimediaCoverRecord => ({
  id,
  title,
  image_url: 'https://upload.wikimedia.org/wikipedia/commons/b/b3/Azul_board_game.jpg',
  image_source: 'https://commons.wikimedia.org/wiki/File:Azul_board_game.jpg',
  image_license: 'CC-BY-SA',
  image_credit: 'Gepsimos',
  confidence: 'high',
  note: '그대로'
});

describe('commons image guard', () => {
  it('accepts all empty or all valid, and rejects a partial or illegal set', () => {
    expect(commonsImageIssues({ imageUrl: '', imageSource: '', imageLicense: '', imageCredit: '' })).toEqual([]);
    expect(
      commonsImageIssues({
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/a.jpg',
        imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg',
        imageLicense: 'CC0',
        imageCredit: 'Someone'
      })
    ).toEqual([]);
    expect(
      commonsImageIssues({
        imageUrl: 'https://commons.wikimedia.org/wiki/File:A.jpg',
        imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg',
        imageLicense: 'PD',
        imageCredit: 'A'
      })
    ).toEqual([]);
    expect(
      commonsImageIssues({
        imageUrl: 'http://upload.wikimedia.org/a.jpg',
        imageSource: 'https://example.com/a',
        imageLicense: 'CC BY-SA 4.0',
        imageCredit: '   '
      })
    ).toEqual(['image_url', 'image_source', 'image_license', 'image_credit']);
    expect(
      commonsImageIssues({
        imageUrl: 'https://upload.wikimedia.org/a.jpg',
        imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg',
        imageLicense: 'CC-BY',
        imageCredit: 'x'.repeat(201)
      })
    ).toEqual(['image_credit']);
    expect(
      commonsImageIssues({
        imageUrl: '',
        imageSource: '',
        imageLicense: '',
        imageCredit: 'only credit'
      })
    ).toEqual(['image_url', 'image_source', 'image_license']);
  });
});

describe('applyWikimediaCovers', () => {
  it('copies the four fields onto the matching id and leaves the title alone', () => {
    const rows = [seed('seed-1', '스플렌더'), seed('seed-8', '빈 게임')];
    const next = applyWikimediaCovers(rows, [cover('seed-1', '다른 이름')]);
    expect(next[0]).toMatchObject({
      title: '스플렌더',
      titleEn: 'Game',
      imageUrl: cover('seed-1').image_url,
      imageSource: cover('seed-1').image_source,
      imageLicense: 'CC-BY-SA',
      imageCredit: 'Gepsimos'
    });
    expect(next[1]).toBe(rows[1]);
    expect(rows[0].imageUrl).toBe('');
  });

  it('returns the same array when there is nothing to merge', () => {
    const rows = [seed('seed-1')];
    expect(applyWikimediaCovers(rows, [])).toBe(rows);
  });
});
