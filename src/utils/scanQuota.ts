/** Server photo scans per Seoul day (D-062). The database stores only a hash of the subject. */
export const SCAN_DAILY_LIMIT = 10;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Vercel overwrites these with the connecting client, so a caller cannot pick an address.
 * `x-vercel-forwarded-for` stays put when another proxy later rewrites `x-forwarded-for`.
 */
const IP_HEADERS = ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'] as const;

export type HeaderBag = { [name: string]: string | string[] | undefined };

export function isScanUserId(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim().toLowerCase());
}

function headerValue(headers: HeaderBag | undefined, name: string): string | null {
  if (!headers) return null;
  const wanted = name.toLowerCase();
  for (const [key, raw] of Object.entries(headers)) {
    if (key.toLowerCase() !== wanted) continue;
    if (Array.isArray(raw)) {
      const first = raw.find((item) => typeof item === 'string');
      return first ?? null;
    }
    return typeof raw === 'string' ? raw : null;
  }
  return null;
}

function ipv4(value: string): string | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const numbers: string[] = [];
  for (const part of parts) {
    if (!/^[0-9]{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    numbers.push(String(octet));
  }
  return numbers.join('.');
}

function ipv6(value: string): string | null {
  const lower = value.toLowerCase();
  if (lower.includes(':::')) return null;
  const halves = lower.split('::');
  if (halves.length > 2) return null;
  const compressed = halves.length === 2;
  const groups = halves.flatMap((half) => (half === '' ? [] : half.split(':')));
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  if (!compressed && groups.length !== 8) return null;
  if (compressed && groups.length > 7) return null;
  return lower;
}

/** Canonical public address, or null when the header is not one address we can count. */
export function normalizeClientIp(value: string | null | undefined): string | null {
  if (!value) return null;
  const first = value
    .split(',')[0]
    .trim()
    .replace(/^\[|\]$/g, '');
  if (!first) return null;
  const mapped = /^::ffff:([0-9.]+)$/i.exec(first);
  if (mapped?.[1]) return ipv4(mapped[1]);
  if (first.includes('.')) return ipv4(first);
  if (first.includes(':')) return ipv6(first);
  return null;
}

export function clientIpFromHeaders(headers: HeaderBag | undefined): string | null {
  for (const name of IP_HEADERS) {
    const ip = normalizeClientIp(headerValue(headers, name));
    if (ip) return ip;
  }
  return null;
}

/**
 * A verified Supabase user id is one person across networks.
 * Anything else is the client IP. A device-local account id is not accepted:
 * the browser could send any value.
 */
export function scanQuotaSubject(input: { userId?: string | null; ip?: string | null }): string | null {
  if (isScanUserId(input.userId)) return `user:${input.userId.trim().toLowerCase()}`;
  const ip = normalizeClientIp(input.ip);
  if (ip) return `ip:${ip}`;
  return null;
}

export function bearerToken(headers: HeaderBag | undefined): string | null {
  const value = headerValue(headers, 'authorization');
  if (!value) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(value.trim());
  const token = match?.[1];
  if (!token || token.length > 8000) return null;
  return token;
}

export function quotaDecision(used: number): 'allow' | 'limit' | 'unavailable' {
  if (!Number.isInteger(used) || used < 1) return 'unavailable';
  if (used > SCAN_DAILY_LIMIT) return 'limit';
  return 'allow';
}

/** HMAC so an IPv4 address cannot be recovered from the stored hex by listing the address space. */
export async function scanSubjectHash(subject: string, pepper: string): Promise<string> {
  if (pepper.length === 0) throw new Error('missing pepper');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(subject));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
