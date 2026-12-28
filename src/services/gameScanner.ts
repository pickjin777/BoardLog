import type { SeedGame } from '../types';
import { PRODUCTION_ORIGIN } from '../config/appIdentity';
import { catalogGames } from '../data/activeCatalog';
import { storage } from './storage';
import { resolveApiUrl } from '../utils/apiOrigin';
import { compressImage } from '../utils/imageCompressor';
import { isNativeShell } from '../utils/nativeShell';
import { readGamesWithUserKey, UserGeminiError } from '../utils/geminiDirect';
import { postJson } from '../utils/scanHttp';
import { SCAN_CLIENT_TIMEOUT_MS } from '../utils/scanPrompt';
import { isTimeoutError, withCandidateTimeout } from '../utils/scanTiming';
import { probeScanServer, type NativeHttpResult } from '../utils/scanProbe';
import {
  MAX_SCAN_IMAGES,
  ONE_PHOTO_LIMIT_MESSAGE,
  matchRecognizedGames,
  parseRecognizedGames,
  type ScanCandidate
} from '../utils/scanRecognition';
import { readUserGeminiKey } from './geminiKeyStore';
import { adminAccessToken } from './cloud/session';
import { translate } from '../i18n/translate';

export { MAX_SCAN_IMAGES, ONE_PHOTO_LIMIT_MESSAGE };
export type { ScanCandidate };

export class ScanNotConfiguredError extends Error {
  constructor() {
    super(translate('scan.notConfigured'));
    this.name = 'ScanNotConfiguredError';
  }
}

export class ScanConsentRequiredError extends Error {
  constructor() {
    super(translate('scan.consentRequired'));
    this.name = 'ScanConsentRequiredError';
  }
}

export class ScanDisabledError extends Error {
  constructor() {
    super(translate('scan.disabled'));
    this.name = 'ScanDisabledError';
  }
}

export class ScanFailedError extends Error {
  constructor() {
    super(translate('scan.failed'));
    this.name = 'ScanFailedError';
  }
}

export class ScanDailyLimitError extends Error {
  constructor() {
    super(translate('scan.dailyLimit'));
    this.name = 'ScanDailyLimitError';
  }
}

export class ScanQuotaUnavailableError extends Error {
  constructor() {
    super(translate('scan.quotaUnavailable'));
    this.name = 'ScanQuotaUnavailableError';
  }
}

/** The server cannot scan, and this device has no Gemini key yet. No photo was sent. */
export class ScanNeedsUserKeyError extends Error {
  constructor() {
    super('내 제미나이 키를 연결하면 이 사진으로 인식할 수 있습니다.');
    this.name = 'ScanNeedsUserKeyError';
  }
}

export { UserGeminiError };

export const OFFLINE_SCAN_ERROR =
  '네트워크에 연결되지 않아 사진을 보내지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.';

/**
 * A failed fetch is a TypeError. The screen should say the device is offline, not the browser's English text.
 * A timeout is a different failure and must keep its own message.
 */
export function errorForScanTransport(err: unknown): Error | null {
  if (isTimeoutError(err)) return null;
  if (err instanceof TypeError) return new Error(OFFLINE_SCAN_ERROR);
  return null;
}

function looksLikeProviderDump(text: string): boolean {
  return /gemini|model|모델|쓸 수 있는/i.test(text);
}

/** Validation text we wrote may be shown. Provider text and model lists never are. */
export function scanPostHeaders(accessToken: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

export function errorForScanResponse(payload: { code?: unknown; error?: unknown }): Error {
  if (payload.code === 'NOT_CONFIGURED') return new ScanNotConfiguredError();
  if (payload.code === 'DAILY_LIMIT') return new ScanDailyLimitError();
  if (payload.code === 'QUOTA_UNAVAILABLE') return new ScanQuotaUnavailableError();
  if (payload.code === 'VALIDATION' && typeof payload.error === 'string' && !looksLikeProviderDump(payload.error)) {
    return new Error(payload.error);
  }
  return new ScanFailedError();
}

function assertScanAllowed(): void {
  if (!storage.isPhotoRecognitionEnabled()) throw new ScanDisabledError();
  if (!storage.hasPhotoScanConsent()) throw new ScanConsentRequiredError();
  if (!storage.allowsOffDeviceCollection()) throw new ScanDisabledError();
}

function toInlineImage(dataUrl: string): { data: string; mimeType: string } {
  const separator = dataUrl.indexOf(',');
  const header = dataUrl.slice(0, separator);
  const mimeType = header.slice(header.indexOf(':') + 1, header.indexOf(';'));
  return { data: dataUrl.slice(separator + 1), mimeType };
}

/**
 * Asks the server whether a scan key is configured. A missing route, a 405, a 503, a timeout,
 * or a network error all mean "off". No image is sent and Gemini is not called.
 *
 * On Android, CapacitorHttp rewrites window.fetch GET through a WebView proxy that can sit
 * forever on a non-200 answer. The plugin's own request() uses the native client instead.
 */
function scanApiUrl(): string {
  return resolveApiUrl('/api/scan-games', isNativeShell(), PRODUCTION_ORIGIN);
}

function nativeScanRequest(): ((url: string) => Promise<NativeHttpResult>) | null {
  if (!isNativeShell()) return null;
  const plugin = (globalThis as { Capacitor?: { Plugins?: { CapacitorHttp?: { request?: unknown } } } }).Capacitor
    ?.Plugins?.CapacitorHttp;
  if (!plugin || typeof plugin.request !== 'function') return null;
  const request = plugin.request as (options: {
    url: string;
    method: string;
    headers?: Record<string, string>;
  }) => Promise<NativeHttpResult>;
  return (url) => request({ url, method: 'GET', headers: { Accept: 'application/json' } });
}

export async function fetchScanAvailable(options?: { timeoutMs?: number }): Promise<boolean> {
  if (!storage.isPhotoRecognitionEnabled() || !storage.hasPhotoScanConsent()) return false;
  if (!storage.allowsOffDeviceCollection()) return false;
  const nativeRequest = nativeScanRequest();
  return probeScanServer(scanApiUrl(), {
    timeoutMs: options?.timeoutMs,
    nativeRequest: nativeRequest ?? undefined
  });
}

/** Photo picker route. A saved personal key skips the server probe so a stuck GET cannot trap the sheet. */
export async function planScanEntry(options?: { timeoutMs?: number }): Promise<'ready' | 'connect'> {
  const key = await readUserGeminiKey();
  if (key) return 'ready';
  const server = await fetchScanAvailable(options);
  return server ? 'ready' : 'connect';
}

async function scanOnServer(
  image: { data: string; mimeType: string },
  seeds: SeedGame[],
  timeoutMs: number,
  signal: AbortSignal
): Promise<ScanCandidate[]> {
  const response = await postJson(
    scanApiUrl(),
    scanPostHeaders(await adminAccessToken()),
    JSON.stringify({ images: [image] }),
    timeoutMs,
    fetch,
    signal
  );

  let payload: { games?: unknown; error?: unknown; code?: unknown; available?: unknown } = {};
  try {
    payload = await response.json();
  } catch {
    throw new Error(translate('errors.scanUnreadable'));
  }

  if (!response.ok) throw errorForScanResponse(payload);
  return matchRecognizedGames(parseRecognizedGames(payload), seeds);
}

/**
 * The Android fetch patch ignores AbortSignal, so aborting is not what ends the wait.
 * The race does. A photo result that arrives after the race is dropped.
 */
async function withinClientBudget(
  timeoutMs: number,
  work: (signal: AbortSignal) => Promise<ScanCandidate[]>
): Promise<ScanCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await withCandidateTimeout(work(controller.signal), timeoutMs);
  } catch (err) {
    if (isTimeoutError(err) || controller.signal.aborted) throw new ScanFailedError();
    const offline = errorForScanTransport(err);
    if (offline) throw offline;
    throw err;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function scanGamePhotos(
  files: File[],
  seeds: SeedGame[] = catalogGames(),
  options?: { clientTimeoutMs?: number }
): Promise<ScanCandidate[]> {
  assertScanAllowed();
  if (files.length === 0) return [];
  if (files.length > MAX_SCAN_IMAGES) throw new Error(ONE_PHOTO_LIMIT_MESSAGE);

  const timeoutMs = options?.clientTimeoutMs ?? SCAN_CLIENT_TIMEOUT_MS;
  const file = files[0];
  if (!file) return [];

  // The BoardLog server is used only when it reports a key. The user's key never rides along.
  if (await fetchScanAvailable()) {
    const compressed = await compressImage(file);
    const image = toInlineImage(compressed.dataUrl);
    return withinClientBudget(timeoutMs, (signal) => scanOnServer(image, seeds, timeoutMs, signal));
  }

  const userKey = await readUserGeminiKey();
  if (!userKey) throw new ScanNeedsUserKeyError();

  const compressed = await compressImage(file);
  const image = toInlineImage(compressed.dataUrl);
  return withinClientBudget(timeoutMs, async (signal) => {
    const payload = await readGamesWithUserKey(userKey, image, fetch, { signal, clientTimeoutMs: timeoutMs });
    return matchRecognizedGames(parseRecognizedGames(payload), seeds);
  });
}
