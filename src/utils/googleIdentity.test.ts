import { describe, expect, it } from 'vitest';
import {
  acceptedGoogleIdentity,
  adoptionSourceUids,
  googleUid,
  nicknameForGoogleSignIn,
  readGoogleIdToken,
  safePhotoUrl
} from './googleIdentity';

const CLIENT = 'client.apps.googleusercontent.com';
const NOW = 1_700_000_000_000;

function token(header: object, payload: object, sig = 'sig'): string {
  const enc = (value: object) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
  return `${enc(header)}.${enc(payload)}.${sig}`;
}

function claims(overrides: Record<string, unknown> = {}) {
  return {
    iss: 'https://accounts.google.com',
    aud: CLIENT,
    exp: Math.floor(NOW / 1000) + 3600,
    sub: 'abc_123',
    email: 'Pickjin777@gmail.com',
    email_verified: true,
    name: '  진상두  ',
    ...overrides
  };
}

const rs = { alg: 'RS256', typ: 'JWT' };

describe('readGoogleIdToken', () => {
  it('reads a verified address, trims the name, and keeps an https photo', () => {
    const read = readGoogleIdToken(
      token(rs, claims({ picture: ' https://lh3.googleusercontent.com/a/photo ' })),
      CLIENT,
      NOW
    );
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.identity.email).toBe('pickjin777@gmail.com');
    expect(read.identity.name).toBe('진상두');
    expect(read.identity.picture).toBe('https://lh3.googleusercontent.com/a/photo');
    expect(read.identity.emailVerified).toBe(true);
    expect(googleUid(read.identity.sub)).toBe('google_abc_123');
  });

  it('accepts the issuer without a scheme and an audience list', () => {
    const read = readGoogleIdToken(
      token(rs, claims({ iss: 'accounts.google.com', aud: ['other', CLIENT], name: 1, picture: 2 })),
      CLIENT,
      NOW
    );
    expect(read).toMatchObject({ ok: true, identity: { name: '', picture: null } });
  });

  it('rejects a token that is not a signed Google ID token', () => {
    expect(readGoogleIdToken('a.b', CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    expect(readGoogleIdToken('a..c', CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    expect(readGoogleIdToken('!!!.@@@.sig', CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    expect(readGoogleIdToken(token([], claims()), CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    expect(readGoogleIdToken(token({ alg: 'none' }, claims()), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'malformed'
    });
    expect(readGoogleIdToken(token(rs, []), CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    expect(readGoogleIdToken(token(rs, claims({ iss: 'https://evil.example' })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'issuer'
    });
    expect(readGoogleIdToken(token(rs, claims({ aud: 'other' })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'audience'
    });
    expect(readGoogleIdToken(token(rs, claims({ aud: 1 })), CLIENT, NOW)).toEqual({ ok: false, reason: 'audience' });
    expect(readGoogleIdToken(token(rs, claims({ aud: ['other'] })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'audience'
    });
    expect(readGoogleIdToken(token(rs, claims({ exp: 'soon' })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'expired'
    });
    const infinityPayload = JSON.stringify(claims()).replace(/"exp":\d+/, '"exp":1e999');
    const infinityToken = `${Buffer.from(JSON.stringify(rs)).toString('base64url')}.${Buffer.from(infinityPayload).toString('base64url')}.sig`;
    expect(readGoogleIdToken(infinityToken, CLIENT, NOW)).toEqual({ ok: false, reason: 'expired' });
    expect(readGoogleIdToken(token(rs, claims({ iss: 4 })), CLIENT, NOW)).toEqual({ ok: false, reason: 'issuer' });
    const textHeader = `${Buffer.from('"nope"').toString('base64url')}.${Buffer.from(JSON.stringify(claims())).toString('base64url')}.sig`;
    expect(readGoogleIdToken(textHeader, CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    const textPayload = `${Buffer.from(JSON.stringify(rs)).toString('base64url')}.${Buffer.from('"nope"').toString('base64url')}.sig`;
    expect(readGoogleIdToken(textPayload, CLIENT, NOW)).toEqual({ ok: false, reason: 'malformed' });
    const noEmail = claims() as Record<string, unknown>;
    delete noEmail.email;
    expect(readGoogleIdToken(token(rs, noEmail), CLIENT, NOW)).toEqual({ ok: false, reason: 'email' });
    expect(readGoogleIdToken(token(rs, claims({ exp: Math.floor(NOW / 1000) })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'expired'
    });
    expect(readGoogleIdToken(token(rs, claims({ sub: 'has space' })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'subject'
    });
    expect(readGoogleIdToken(token(rs, claims({ email_verified: false })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'email'
    });
    expect(readGoogleIdToken(token(rs, claims({ email_verified: 'true' })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'email'
    });
    expect(readGoogleIdToken(token(rs, claims({ email: 'not-an-email' })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'email'
    });
    expect(readGoogleIdToken(token(rs, claims({ email: `${'a'.repeat(320)}@b.co` })), CLIENT, NOW)).toEqual({
      ok: false,
      reason: 'email'
    });
  });
});

describe('safePhotoUrl and acceptedGoogleIdentity', () => {
  it('drops anything that is not a short https URL', () => {
    expect(safePhotoUrl('')).toBeNull();
    expect(safePhotoUrl('   ')).toBeNull();
    expect(safePhotoUrl('http://example.com/a.png')).toBeNull();
    expect(safePhotoUrl('not a url')).toBeNull();
    expect(safePhotoUrl(`https://example.com/${'a'.repeat(2100)}`)).toBeNull();
    expect(safePhotoUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
  });

  it('accepts a verified identity and refuses the rest', () => {
    expect(
      acceptedGoogleIdentity({
        sub: 'abc',
        email: ' A@B.co ',
        emailVerified: true,
        name: ' 이름 ',
        picture: 'https://example.com/a.png'
      })
    ).toEqual({
      sub: 'abc',
      email: 'a@b.co',
      emailVerified: true,
      name: '이름',
      picture: 'https://example.com/a.png'
    });
    expect(
      acceptedGoogleIdentity({
        sub: 'bad sub',
        email: 'a@b.co',
        emailVerified: true,
        name: '이름',
        picture: null
      })
    ).toBeNull();
    expect(
      acceptedGoogleIdentity({
        sub: 'abc',
        email: 'a@b.co',
        emailVerified: false,
        name: '이름',
        picture: null
      })
    ).toBeNull();
    expect(
      acceptedGoogleIdentity({
        sub: 'abc',
        email: 'nope',
        emailVerified: true,
        name: '이름',
        picture: 'http://example.com/a.png'
      })
    ).toBeNull();
    expect(
      acceptedGoogleIdentity({
        sub: 'abc',
        email: `${'a'.repeat(320)}@b.co`,
        emailVerified: true,
        name: '이름',
        picture: null
      })
    ).toBeNull();
  });
});

describe('adoptionSourceUids', () => {
  const google = 'google_sub';

  it('moves a guest and the only legacy account, and leaves other Google accounts', () => {
    expect(adoptionSourceUids({ active: null, legacyUids: ['legacy'], googleUid: google })).toEqual([]);
    expect(
      adoptionSourceUids({
        active: { uid: google, isAnonymous: false, authProvider: 'google' },
        legacyUids: ['legacy'],
        googleUid: google
      })
    ).toEqual([]);
    expect(
      adoptionSourceUids({
        active: { uid: 'google_other', isAnonymous: false, authProvider: 'google' },
        legacyUids: ['legacy'],
        googleUid: google
      })
    ).toEqual([]);
    expect(
      adoptionSourceUids({
        active: { uid: 'legacy', isAnonymous: false, authProvider: 'legacy' },
        legacyUids: ['legacy', 'other'],
        googleUid: google
      })
    ).toEqual(['legacy']);
    expect(
      adoptionSourceUids({
        active: { uid: 'guest_1', isAnonymous: true },
        legacyUids: [],
        googleUid: google
      })
    ).toEqual(['guest_1']);
    expect(
      adoptionSourceUids({
        active: { uid: 'guest_1', isAnonymous: true },
        legacyUids: ['', 'guest_1', google, 'only'],
        googleUid: google
      })
    ).toEqual(['guest_1', 'only']);
    expect(
      adoptionSourceUids({
        active: { uid: 'guest_1', isAnonymous: true },
        legacyUids: ['one', 'two'],
        googleUid: google
      })
    ).toEqual(['guest_1']);
  });
});

describe('nicknameForGoogleSignIn', () => {
  it('keeps an edited nickname, then a legacy nickname, then the Google name', () => {
    expect(
      nicknameForGoogleSignIn({ googleName: '진상두', existingNickname: ' 내이름 ', adoptedLegacyNickname: '픽진' })
    ).toBe('내이름');
    expect(
      nicknameForGoogleSignIn({ googleName: '진상두', existingNickname: '   ', adoptedLegacyNickname: '픽진' })
    ).toBe('픽진');
    expect(
      nicknameForGoogleSignIn({ googleName: ' 진상두 ', existingNickname: null, adoptedLegacyNickname: null })
    ).toBe('진상두');
    expect(nicknameForGoogleSignIn({ googleName: ' ', existingNickname: null, adoptedLegacyNickname: '  ' })).toBe('');
  });
});
