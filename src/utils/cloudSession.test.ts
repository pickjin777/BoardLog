import { describe, expect, it } from 'vitest';
import { parseCloudSession, sessionFromTokenResponse } from './cloudSession';

const token = 'a'.repeat(20);

describe('cloud session', () => {
  it('keeps only the token fields and drops extras', () => {
    const parsed = parseCloudSession({
      accessToken: token,
      refreshToken: `${token}b`,
      expiresAtMs: 10,
      email: 'person@example.com',
      userId: 'nope'
    });
    expect(parsed).toEqual({ accessToken: token, refreshToken: `${token}b`, expiresAtMs: 10 });
    expect(parsed).not.toHaveProperty('email');
  });

  it('rejects corrupt and oversized sessions', () => {
    expect(parseCloudSession(null)).toBeNull();
    expect(parseCloudSession([])).toBeNull();
    expect(parseCloudSession({ accessToken: 'short', refreshToken: token, expiresAtMs: 1 })).toBeNull();
    expect(parseCloudSession({ accessToken: 'a'.repeat(8001), refreshToken: token, expiresAtMs: 1 })).toBeNull();
    expect(parseCloudSession({ accessToken: token, refreshToken: token, expiresAtMs: Number.NaN })).toBeNull();
    expect(parseCloudSession({ accessToken: 1, refreshToken: token, expiresAtMs: 1 })).toBeNull();
  });

  it('reads a token response and ignores the profile', () => {
    const now = 1_000;
    expect(
      sessionFromTokenResponse(
        { access_token: token, refresh_token: token, expires_in: 10, user: { email: 'a@b.c' } },
        now
      )
    ).toEqual({ accessToken: token, refreshToken: token, expiresAtMs: now + 10_000 });
    expect(sessionFromTokenResponse({ access_token: token, refresh_token: token }, now)?.expiresAtMs).toBe(
      now + 3_600_000
    );
    expect(sessionFromTokenResponse({ access_token: token }, now)).toBeNull();
    expect(sessionFromTokenResponse(null, now)).toBeNull();
    expect(
      sessionFromTokenResponse({ access_token: token, refresh_token: token, expires_in: 0 }, now)?.expiresAtMs
    ).toBe(now + 3_600_000);
  });
});
