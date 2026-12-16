import { describe, expect, it } from 'vitest';
import { COMMONS_DETAIL_WIDTH, COMMONS_SHELF_WIDTH, commonsThumbnailUrl } from './commonsImage';

const AZUL = 'https://upload.wikimedia.org/wikipedia/commons/b/b3/Azul_board_game.jpg';
const CATAN =
  'https://upload.wikimedia.org/wikipedia/commons/2/2d/%D0%9A%D0%BB%D1%83%D0%B1_%D0%BD%D0%B0%D1%81%D1%82%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D1%85_%D1%96%D0%B3%D0%BE%D1%80_01.jpg';

describe('commonsThumbnailUrl', () => {
  it('builds a shelf thumb and a larger detail thumb from an upload original', () => {
    expect(commonsThumbnailUrl(AZUL, COMMONS_SHELF_WIDTH)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Azul_board_game.jpg/330px-Azul_board_game.jpg'
    );
    expect(commonsThumbnailUrl(AZUL, 320)).toContain('/330px-');
    expect(commonsThumbnailUrl(`  ${AZUL}  `, COMMONS_DETAIL_WIDTH)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Azul_board_game.jpg/960px-Azul_board_game.jpg'
    );
    expect(commonsThumbnailUrl(AZUL, 100)).toContain('/120px-');
    expect(commonsThumbnailUrl(AZUL, 2000)).toContain('/1920px-');
  });

  it('keeps the encoded file name in both path segments', () => {
    expect(commonsThumbnailUrl(CATAN, 320)).toContain(
      '/thumb/2/2d/%D0%9A%D0%BB%D1%83%D0%B1_%D0%BD%D0%B0%D1%81%D1%82%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D1%85_%D1%96%D0%B3%D0%BE%D1%80_01.jpg/330px-%D0%9A%D0%BB%D1%83%D0%B1_%D0%BD%D0%B0%D1%81%D1%82%D1%96%D0%BB%D1%8C%D0%BD%D0%B8%D1%85_%D1%96%D0%B3%D0%BE%D1%80_01.jpg'
    );
    expect(commonsThumbnailUrl(CATAN, 320)).not.toContain('?');
  });

  it('renders vector and document originals to png and leaves photos as themselves', () => {
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Board.svg', 200)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Board.svg/250px-Board.svg.png'
    );
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Scan.TIFF', 200)).toContain(
      '250px-Scan.TIFF.png'
    );
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Rules.pdf', 200)).toContain(
      '250px-Rules.pdf.png'
    );
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Tile.png', 200)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Tile.png/250px-Tile.png'
    );
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Old.JPEG', 200)).toContain(
      '250px-Old.JPEG'
    );
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Old.JPEG', 200)).not.toContain(
      '.png'
    );
  });

  it('drops a tracking query when the path is a commons original', () => {
    expect(commonsThumbnailUrl(`${AZUL}?utm_source=x`, 100)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Azul_board_game.jpg/120px-Azul_board_game.jpg'
    );
  });

  it('returns anything that is not a commons original unchanged', () => {
    const thumb =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Azul_board_game.jpg/320px-Azul_board_game.jpg';
    expect(commonsThumbnailUrl(thumb, 320)).toBe(thumb);
    expect(commonsThumbnailUrl('https://commons.wikimedia.org/wiki/File:Azul_board_game.jpg', 320)).toBe(
      'https://commons.wikimedia.org/wiki/File:Azul_board_game.jpg'
    );
    expect(
      commonsThumbnailUrl('http://upload.wikimedia.org/wikipedia/commons/b/b3/Azul_board_game.jpg', 320)
    ).toContain('http://');
    expect(
      commonsThumbnailUrl('https://user:pass@upload.wikimedia.org/wikipedia/commons/b/b3/Azul.jpg', 320)
    ).toContain('user:pass');
    expect(commonsThumbnailUrl('https://example.com/a.jpg', 320)).toBe('https://example.com/a.jpg');
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/en/a/ab/Flag.jpg', 320)).toContain(
      '/wikipedia/en/'
    );
    expect(commonsThumbnailUrl('not a url', 320)).toBe('not a url');
    expect(commonsThumbnailUrl('data:image/png;base64,aaaa', 320)).toBe('data:image/png;base64,aaaa');
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/b/b3/noext', 320)).toContain('/noext');
    expect(commonsThumbnailUrl(AZUL, 0)).toBe(AZUL);
    expect(commonsThumbnailUrl(AZUL, -4)).toBe(AZUL);
    expect(commonsThumbnailUrl(AZUL, 1.5)).toBe(AZUL);
    expect(commonsThumbnailUrl('', 320)).toBe('');
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/file.jpg', 320)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/file.jpg'
    );
    expect(commonsThumbnailUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/%ZZ.jpg', 320)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/a/ab/%ZZ.jpg'
    );
  });
});
