import { describe, expect, it } from 'vitest';
import {
  coverLicenseHref,
  coverLicenseLabel,
  followExternalLink,
  httpsHref,
  matchingCoverAttribution
} from './coverAttribution';

describe('cover attribution links', () => {
  it('keeps only https links without embedded credentials', () => {
    expect(httpsHref(' https://commons.wikimedia.org/wiki/File:A.jpg ')).toBe(
      'https://commons.wikimedia.org/wiki/File:A.jpg'
    );
    expect(httpsHref('http://commons.wikimedia.org/wiki/File:A.jpg')).toBe('');
    expect(httpsHref('javascript:alert(1)')).toBe('');
    expect(httpsHref('https://user:pass@commons.wikimedia.org/a')).toBe('');
    expect(httpsHref('')).toBe('');
    expect(httpsHref('not a url')).toBe('');
    expect(httpsHref(undefined)).toBe('');
  });

  it('links CC0 to its deed and BY licenses to the file page', () => {
    const source = 'https://commons.wikimedia.org/wiki/File:A.jpg';
    expect(coverLicenseHref('CC0', source)).toBe('https://creativecommons.org/publicdomain/zero/1.0/');
    expect(coverLicenseHref(' CC-BY ', source)).toBe(source);
    expect(coverLicenseHref('CC-BY-SA', source)).toBe(source);
    expect(coverLicenseHref('CC-BY', 'http://commons.wikimedia.org/a')).toBe('');
    expect(coverLicenseHref('PD', source)).toBe('');
    expect(coverLicenseHref('CC BY-SA 4.0', source)).toBe('');
    expect(coverLicenseHref(undefined, source)).toBe('');
  });

  it('names the four catalog licenses and leaves an older string as written', () => {
    const translate = (key: string) => `t:${key}`;
    expect(coverLicenseLabel('CC-BY-SA', translate)).toBe('t:game.cover.attribution.licenseBySa');
    expect(coverLicenseLabel('PD', translate)).toBe('t:game.cover.attribution.licensePd');
    expect(coverLicenseLabel('CC BY 4.0', translate)).toBe('CC BY 4.0');
    expect(coverLicenseLabel('  ', translate)).toBe('');
    expect(coverLicenseLabel(undefined, translate)).toBe('');
  });

  it('opens an outside link only on the native shell', () => {
    const opened: string[] = [];
    const event = { preventDefault: () => opened.push('stopped') };
    followExternalLink(event, 'https://commons.wikimedia.org/wiki/File:A.jpg', false, (url) => opened.push(url));
    expect(opened).toEqual([]);
    followExternalLink(event, 'https://commons.wikimedia.org/wiki/File:A.jpg', true, (url) => opened.push(url));
    expect(opened).toEqual(['stopped', 'https://commons.wikimedia.org/wiki/File:A.jpg']);
    followExternalLink(event, 'javascript:alert(1)', true, (url) => opened.push(url));
    expect(opened).toEqual(['stopped', 'https://commons.wikimedia.org/wiki/File:A.jpg', 'stopped']);
  });

  it('attributes a play only when it shows that game cover', () => {
    const games = [
      {
        id: 'g1',
        title: '아줄',
        imageUrl: ' https://upload.wikimedia.org/a.jpg ',
        imageCredit: 'Gepsimos',
        imageLicense: 'CC0',
        imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg'
      }
    ];
    expect(
      matchingCoverAttribution(
        { gameId: 'g1', gameTitle: '아줄', gameImageUrl: 'https://upload.wikimedia.org/a.jpg' },
        games
      )
    ).toEqual({
      imageCredit: 'Gepsimos',
      imageLicense: 'CC0',
      imageSource: 'https://commons.wikimedia.org/wiki/File:A.jpg'
    });
    expect(
      matchingCoverAttribution(
        { gameId: 'other', gameTitle: '아줄', gameImageUrl: 'https://upload.wikimedia.org/a.jpg' },
        games
      ).imageCredit
    ).toBe('Gepsimos');
    expect(
      matchingCoverAttribution(
        { gameId: null, gameTitle: '없는 게임', gameImageUrl: 'https://upload.wikimedia.org/a.jpg' },
        games
      )
    ).toEqual({});
    expect(
      matchingCoverAttribution(
        { gameId: 'g1', gameTitle: '아줄', gameImageUrl: 'https://upload.wikimedia.org/other.jpg' },
        games
      )
    ).toEqual({});
    expect(matchingCoverAttribution(null, games)).toEqual({});
  });
});
