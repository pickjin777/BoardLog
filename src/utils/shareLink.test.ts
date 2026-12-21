import { describe, expect, it } from 'vitest';
import type { PlayRecord } from '../types';
import { SHARE_ORIGIN } from '../config/share';
import {
  androidIntentShareUrl,
  buildSharePageLink,
  currentShareOrigin,
  customSchemeShareUrl,
  decodeIncomingShare,
  isSharePath,
  payloadFromIncomingUrl,
  payloadFromSearch,
  shareLinkOrigin
} from './shareLink';

const play: PlayRecord = {
  id: 'play_1',
  gameId: null,
  gameTitle: '카탄',
  gameImageUrl: '',
  date: '2026.10.30',
  startTime: '19:00',
  endTime: '20:30',
  durationMinutes: 90,
  location: '',
  participants: [{ id: 'p_me', name: '나', score: 10, rank: 1, isWinner: true }],
  winnerNames: ['나'],
  myResult: '승리',
  isTeamPlay: false,
  hasExpansion: false,
  expansionName: '',
  rating: 0,
  review: '',
  photos: [],
  createdAt: '',
  updatedAt: ''
};

describe('share links', () => {
  it('recognizes the /share path', () => {
    expect(isSharePath('/share')).toBe(true);
    expect(isSharePath('/share/')).toBe(true);
    expect(isSharePath('/')).toBe(false);
  });

  it('uses the page origin on the web and the public origin in the native shell', () => {
    expect(shareLinkOrigin(false, 'http://localhost:4173/')).toBe('http://localhost:4173');
    expect(shareLinkOrigin(true, 'https://localhost')).toBe(SHARE_ORIGIN);
    expect(currentShareOrigin({ location: { origin: 'http://localhost:4173' } })).toBe('http://localhost:4173');
    expect(currentShareOrigin({})).toBe(SHARE_ORIGIN);
  });

  it('builds a compact /share?p= link and round-trips it', async () => {
    const link = await buildSharePageLink(play, '지민', 'https://boardlog.example');
    expect(link?.startsWith('https://boardlog.example/share?p=z.')).toBe(true);
    expect(link?.length).toBeLessThan(400);
    const decoded = await decodeIncomingShare(link ?? '');
    expect(decoded.ok && decoded.play.participants[0].name).toBe('지민');
  });

  it('returns null when the play cannot be encoded', async () => {
    expect(await buildSharePageLink({ ...play, gameTitle: '' }, '지민', 'https://x')).toBeNull();
  });

  it('reads payloads from https, the custom scheme, and a path', async () => {
    const link = (await buildSharePageLink(play, '지민', SHARE_ORIGIN)) ?? '';
    const payload = payloadFromSearch(new URL(link).search);
    expect(payloadFromIncomingUrl(link)).toBe(payload);
    expect(payloadFromIncomingUrl(`/share?p=${payload}`)).toBe(payload);
    expect(payloadFromIncomingUrl(`boardlog://share?p=${payload}`)).toBe(payload);
    expect(payloadFromSearch('')).toBeNull();
    expect(payloadFromIncomingUrl('')).toBeNull();
    expect(payloadFromIncomingUrl('not a url')).toBeNull();
    expect(payloadFromIncomingUrl('boardlog://other?p=abc')).toBeNull();
    expect(payloadFromIncomingUrl('https://boardlog.example/')).toBeNull();
    expect(payloadFromIncomingUrl(`http://localhost:4173/share/?p=${payload}`)).toBe(payload);
    expect(payloadFromIncomingUrl(`boardlog://share/?p=${payload}`)).toBe(payload);
    expect(customSchemeShareUrl(link)).toBe(`boardlog://share?p=${payload}`);
    expect(customSchemeShareUrl('https://x/')).toBeNull();
    expect(androidIntentShareUrl(link)).toContain('intent://share?p=');
    expect(androidIntentShareUrl('https://x/')).toBeNull();
  });
});
