/** Stable, non-secret prefix so this hash is not a raw hash of the Google subject. */
export const USAGE_HASH_PREFIX = 'boardlog-usage-v1:';

export function usageSubjectMaterial(sub: string): string {
  return `${USAGE_HASH_PREFIX}${sub}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
