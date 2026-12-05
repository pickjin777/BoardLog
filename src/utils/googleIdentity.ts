/**
 * Google sign-in claims and the device-account move that follows them.
 * Pure: no network, no storage. Signature checks live next to the sign-in call.
 */

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
}

export type TokenRejectReason = 'malformed' | 'issuer' | 'audience' | 'expired' | 'email' | 'subject';

export type TokenRead = { ok: true; identity: GoogleIdentity } | { ok: false; reason: TokenRejectReason };

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const SUB_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function normalizeEmail(email: string): string {
  return email.normalize('NFC').trim().toLowerCase();
}

export function googleUid(sub: string): string {
  return `google_${sub}`;
}

/** Profile photo URLs are loaded later, so only https URLs are kept. */
export function safePhotoUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function base64UrlToString(value: string): string {
  const pad = (4 - (value.length % 4)) % 4;
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function audienceMatches(aud: unknown, clientId: string): boolean {
  if (typeof aud === 'string') return aud === clientId;
  if (!Array.isArray(aud)) return false;
  return aud.some((item) => item === clientId);
}

/**
 * Reads an ID token payload. Does not check the signature.
 * `email_verified` must be the boolean true. A typed-in address never reaches this.
 */
export function readGoogleIdToken(token: string, clientId: string, nowMs: number): TokenRead {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) return { ok: false, reason: 'malformed' };
  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(base64UrlToString(parts[0]));
    payload = JSON.parse(base64UrlToString(parts[1]));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (!header || typeof header !== 'object' || Array.isArray(header)) return { ok: false, reason: 'malformed' };
  if ((header as { alg?: unknown }).alg !== 'RS256') return { ok: false, reason: 'malformed' };
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false, reason: 'malformed' };
  const claims = payload as Record<string, unknown>;
  if (typeof claims.iss !== 'string' || !GOOGLE_ISSUERS.has(claims.iss)) return { ok: false, reason: 'issuer' };
  if (!audienceMatches(claims.aud, clientId)) return { ok: false, reason: 'audience' };
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp * 1000 <= nowMs) {
    return { ok: false, reason: 'expired' };
  }
  if (typeof claims.sub !== 'string' || !SUB_PATTERN.test(claims.sub)) return { ok: false, reason: 'subject' };
  if (typeof claims.email !== 'string' || claims.email_verified !== true) return { ok: false, reason: 'email' };
  const email = normalizeEmail(claims.email);
  if (!email.includes('@') || email.length > 320) return { ok: false, reason: 'email' };
  const name = typeof claims.name === 'string' ? claims.name.trim() : '';
  return {
    ok: true,
    identity: {
      sub: claims.sub,
      email,
      emailVerified: true,
      name,
      picture: safePhotoUrl(claims.picture)
    }
  };
}

/** The same checks for a mock or a plugin result, after a real token has already been read. */
export function acceptedGoogleIdentity(value: {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
}): GoogleIdentity | null {
  if (!SUB_PATTERN.test(value.sub)) return null;
  if (value.emailVerified !== true) return null;
  const email = normalizeEmail(value.email);
  if (!email.includes('@') || email.length > 320) return null;
  return {
    sub: value.sub,
    email,
    emailVerified: true,
    name: value.name.trim(),
    picture: safePhotoUrl(value.picture)
  };
}

export interface SessionHint {
  uid: string;
  isAnonymous: boolean;
  authProvider?: 'google' | 'legacy' | null;
}

/**
 * Whose records move onto the Google account.
 * A different Google account is left alone. A guest plus the only legacy
 * device account on this device both move, so signing out first does not
 * strand the nickname account. Two legacy accounts are not guessed apart.
 */
export function adoptionSourceUids(input: {
  active: SessionHint | null;
  legacyUids: readonly string[];
  googleUid: string;
}): string[] {
  const { active, googleUid } = input;
  if (!active || active.uid === googleUid) return [];
  if (!active.isAnonymous && active.authProvider === 'google') return [];
  const sources = [active.uid];
  if (active.isAnonymous) {
    const legacy = [...new Set(input.legacyUids)].filter(
      (uid) => Boolean(uid) && uid !== active.uid && uid !== googleUid
    );
    if (legacy.length === 1) sources.push(legacy[0]);
  }
  return [...new Set(sources)].filter((uid) => uid !== googleUid);
}

/**
 * Google's name is the default. An edited nickname, or the nickname already
 * chosen on the legacy device account, wins over that default.
 */
export function nicknameForGoogleSignIn(input: {
  googleName: string;
  existingNickname: string | null;
  adoptedLegacyNickname: string | null;
}): string {
  const existing = (input.existingNickname ?? '').trim();
  if (existing) return existing;
  const legacy = (input.adoptedLegacyNickname ?? '').trim();
  if (legacy) return legacy;
  return input.googleName.trim();
}
