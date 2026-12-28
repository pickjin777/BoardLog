import { SHARE_ORIGIN, SHARE_PATH, SHARE_QUERY_KEY, SHARE_SCHEME } from '../config/share';
import { isNativeShell } from './nativeShell';
import { decodeSharePayload, encodeSharePayload, type SharedPlayPayload } from './sharePayload';
import type { PlayRecord } from '../types';

export function isSharePath(pathname: string): boolean {
  return pathname === SHARE_PATH || pathname === `${SHARE_PATH}/`;
}

/** Native shells always publish the public https origin so a camera scan opens the landing page. */
export function shareLinkOrigin(native: boolean, pageOrigin: string): string {
  return native ? SHARE_ORIGIN : pageOrigin.replace(/\/$/, '');
}

export function currentShareOrigin(scope: { location?: { origin?: string } } = globalThis): string {
  const pageOrigin = scope.location?.origin ?? SHARE_ORIGIN;
  return shareLinkOrigin(isNativeShell(scope), pageOrigin);
}

export async function buildSharePageLink(
  play: PlayRecord,
  sharerName: string,
  origin: string,
  catalogId = ''
): Promise<string | null> {
  const encoded = await encodeSharePayload(play, sharerName, catalogId);
  if (!encoded) return null;
  return `${origin.replace(/\/$/, '')}${SHARE_PATH}?${SHARE_QUERY_KEY}=${encoded}`;
}

export function payloadFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const value = params.get(SHARE_QUERY_KEY);
  return value && value.length > 0 ? value : null;
}

function payloadFromUrl(url: URL): string | null {
  if (url.protocol === `${SHARE_SCHEME}:`) {
    if (url.hostname !== 'share' && url.pathname !== `//share` && url.host !== 'share') return null;
    return payloadFromSearch(url.search);
  }
  if ((url.protocol === 'https:' || url.protocol === 'http:') && isSharePath(url.pathname)) {
    return payloadFromSearch(url.search);
  }
  return null;
}

/** Reads https App Links, the custom scheme, and a path+search pair from the current page. */
export function payloadFromIncomingUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith('/')) {
      const url = new URL(trimmed, SHARE_ORIGIN);
      return payloadFromUrl(url);
    }
    return payloadFromUrl(new URL(trimmed));
  } catch {
    return null;
  }
}

export function customSchemeShareUrl(httpsLink: string): string | null {
  const payload = payloadFromIncomingUrl(httpsLink);
  return payload ? `${SHARE_SCHEME}://share?${SHARE_QUERY_KEY}=${payload}` : null;
}

export function androidIntentShareUrl(httpsLink: string): string | null {
  const payload = payloadFromIncomingUrl(httpsLink);
  if (!payload) return null;
  const fallback = encodeURIComponent(httpsLink);
  return `intent://share?${SHARE_QUERY_KEY}=${payload}#Intent;scheme=${SHARE_SCHEME};package=com.pickjin.boardlog;S.browser_fallback_url=${fallback};end`;
}

export async function decodeIncomingShare(raw: string) {
  return decodeSharePayload(payloadFromIncomingUrl(raw));
}

export type { SharedPlayPayload };
