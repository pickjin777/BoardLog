import { type GoogleIdentity, readGoogleIdToken } from '../utils/googleIdentity';

export class GoogleSignInError extends Error {
  readonly reason: 'off' | 'canceled' | 'failed' | 'unverified';

  constructor(reason: 'off' | 'canceled' | 'failed' | 'unverified') {
    super(reason);
    this.name = 'GoogleSignInError';
    this.reason = reason;
  }
}

function base64UrlToBytes(value: string): Uint8Array {
  const pad = (4 - (value.length % 4)) % 4;
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function tokenKid(token: string): string | null {
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(token.split('.')[0]));
    const header = JSON.parse(json) as { kid?: unknown };
    return typeof header.kid === 'string' && header.kid.length > 0 ? header.kid : null;
  } catch {
    return null;
  }
}

function findJwk(body: unknown, kid: string): JsonWebKey | null {
  if (!body || typeof body !== 'object' || !('keys' in body) || !Array.isArray(body.keys)) return null;
  for (const key of body.keys) {
    if (!key || typeof key !== 'object') continue;
    const jwk = key as JsonWebKey & { kid?: string; alg?: string };
    if (jwk.kid !== kid || jwk.kty !== 'RSA') continue;
    if (jwk.alg && jwk.alg !== 'RS256') continue;
    return jwk;
  }
  return null;
}

/**
 * Checks the Google signature, then the claims. There is no BoardLog server,
 * so this is the check a normal sign-in goes through. A modified app can still
 * skip it; chest skins are cosmetic.
 */
export async function verifyGoogleIdToken(
  token: string,
  clientId: string,
  nowMs: number,
  fetchCerts: (url: string) => Promise<Response> = fetch
): Promise<GoogleIdentity> {
  const read = readGoogleIdToken(token, clientId, nowMs);
  if (!read.ok) throw new GoogleSignInError(read.reason === 'email' ? 'unverified' : 'failed');
  const kid = tokenKid(token);
  if (!kid) throw new GoogleSignInError('failed');
  let response: Response;
  try {
    response = await fetchCerts('https://www.googleapis.com/oauth2/v3/certs');
  } catch {
    throw new GoogleSignInError('failed');
  }
  if (!response.ok) throw new GoogleSignInError('failed');
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GoogleSignInError('failed');
  }
  const jwk = findJwk(body, kid);
  if (!jwk) throw new GoogleSignInError('failed');
  const parts = token.split('.');
  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  let signature: Uint8Array;
  try {
    signature = base64UrlToBytes(parts[2]);
  } catch {
    throw new GoogleSignInError('failed');
  }
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  } catch {
    throw new GoogleSignInError('failed');
  }
  let valid = false;
  try {
    valid = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, signature, data);
  } catch {
    throw new GoogleSignInError('failed');
  }
  if (!valid) throw new GoogleSignInError('failed');
  return read.identity;
}
