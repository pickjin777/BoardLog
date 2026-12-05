import { describe, expect, it } from 'vitest';
import { GoogleSignInError, verifyGoogleIdToken } from './googleIdToken';

const CLIENT = 'client.apps.googleusercontent.com';
const NOW = 1_700_000_000_000;

function response(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body
  } as Response;
}

async function signed(payload: Record<string, unknown>, kid = 'kid-1') {
  const key = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const enc = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const h = enc(header);
  const p = enc(payload);
  const raw = await crypto.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    key.privateKey,
    new TextEncoder().encode(`${h}.${p}`)
  );
  const token = `${h}.${p}.${Buffer.from(raw).toString('base64url')}`;
  const jwk = { ...(await crypto.subtle.exportKey('jwk', key.publicKey)), kid, alg: 'RS256', use: 'sig' };
  return { token, jwk };
}

const claims = {
  iss: 'https://accounts.google.com',
  aud: CLIENT,
  exp: Math.floor(NOW / 1000) + 60,
  sub: 'signed-sub',
  email: 'person@gmail.com',
  email_verified: true,
  name: '사람'
};

describe('verifyGoogleIdToken', () => {
  it('accepts a token signed by the advertised key', async () => {
    const { token, jwk } = await signed(claims);
    const identity = await verifyGoogleIdToken(token, CLIENT, NOW, async () => response({ keys: [jwk] }));
    expect(identity.email).toBe('person@gmail.com');
    expect(identity.name).toBe('사람');
  });

  it('rejects a bad signature, a missing key, and an unverified address', async () => {
    const { token, jwk } = await signed(claims);
    const flipped = `${token.slice(0, -2)}aa`;
    await expect(
      verifyGoogleIdToken(flipped, CLIENT, NOW, async () => response({ keys: [jwk] }))
    ).rejects.toMatchObject({
      reason: 'failed'
    });
    await expect(verifyGoogleIdToken(token, CLIENT, NOW, async () => response({ keys: [] }))).rejects.toBeInstanceOf(
      GoogleSignInError
    );
    await expect(
      verifyGoogleIdToken(token, CLIENT, NOW, async () => response({ keys: [jwk] }, false))
    ).rejects.toMatchObject({ reason: 'failed' });
    await expect(
      verifyGoogleIdToken(token, CLIENT, NOW, async () => {
        throw new Error('offline');
      })
    ).rejects.toMatchObject({ reason: 'failed' });
    const unverified = await signed({ ...claims, email_verified: false });
    await expect(
      verifyGoogleIdToken(unverified.token, CLIENT, NOW, async () => response({ keys: [unverified.jwk] }))
    ).rejects.toMatchObject({ reason: 'unverified' });
    const noKid = token.split('.');
    const header = JSON.parse(Buffer.from(noKid[0], 'base64url').toString('utf8')) as { kid?: string };
    delete header.kid;
    noKid[0] = Buffer.from(JSON.stringify(header)).toString('base64url');
    await expect(
      verifyGoogleIdToken(noKid.join('.'), CLIENT, NOW, async () => response({ keys: [jwk] }))
    ).rejects.toMatchObject({ reason: 'failed' });
  });
});
