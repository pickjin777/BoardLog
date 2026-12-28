import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../utils/imageCompressor', () => ({
  compressImage: vi.fn(async () => ({
    dataUrl: 'data:image/jpeg;base64,QQ==',
    sizeBytes: 1,
    width: 1,
    height: 1
  }))
}));

class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  clear() {
    this.data.clear();
  }
}

vi.stubGlobal('localStorage', new MemoryStorage());
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const { adminAccessToken } = vi.hoisted(() => ({
  adminAccessToken: vi.fn(async () => null as string | null)
}));

vi.mock('./cloud/session', () => ({
  adminAccessToken
}));

const { storage } = await import('./storage');
const {
  errorForScanResponse,
  fetchScanAvailable,
  planScanEntry,
  scanGamePhotos,
  scanPostHeaders,
  errorForScanTransport,
  OFFLINE_SCAN_ERROR,
  ScanConsentRequiredError,
  ScanDailyLimitError,
  ScanQuotaUnavailableError,
  ScanDisabledError,
  ScanFailedError,
  ONE_PHOTO_LIMIT_MESSAGE
} = await import('./gameScanner');
const { setLanguage } = await import('../i18n/language');
const { SEED_GAMES } = await import('../data/seedGames');

const file = {} as File;

describe('scan consent gate', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    adminAccessToken.mockReset();
    adminAccessToken.mockResolvedValue(null);
    storage.setAgeBand('14_or_over');
    storage.revokePhotoScanConsent();
    storage.setPhotoRecognitionEnabled(true);
  });

  it('does not call the network before consent or while recognition is off', async () => {
    storage.setAgeBand('14_or_over');
    expect(await fetchScanAvailable()).toBe(false);
    await expect(scanGamePhotos([file])).rejects.toBeInstanceOf(ScanConsentRequiredError);
    storage.grantPhotoScanConsent();
    storage.setPhotoRecognitionEnabled(false);
    expect(await fetchScanAvailable()).toBe(false);
    await expect(scanGamePhotos([file])).rejects.toBeInstanceOf(ScanDisabledError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not ask the server for under 14, even after an earlier consent', async () => {
    storage.setAgeBand('14_or_over');
    storage.grantPhotoScanConsent();
    storage.setAgeBand('under_14');
    expect(await fetchScanAvailable()).toBe(false);
    await expect(scanGamePhotos([file])).rejects.toBeInstanceOf(ScanDisabledError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('probes the server only after age 14 and consent', async () => {
    storage.setAgeBand('14_or_over');
    storage.grantPhotoScanConsent();
    fetchMock.mockResolvedValue({
      status: 200,
      json: async () => ({ available: true })
    });
    expect(await fetchScanAvailable()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('replaces provider text and model lists with one friendly message', () => {
    const failed = errorForScanResponse({
      error: 'gemini-2.5-flash not found\n쓸 수 있는 모델:\ngemini-x'
    });
    expect(failed).toBeInstanceOf(ScanFailedError);
    expect(failed.message).not.toMatch(/gemini|모델/);
    expect(errorForScanResponse({ code: 'VALIDATION', error: '사진은 한 장만 보낼 수 있습니다.' }).message).toBe(
      '사진은 한 장만 보낼 수 있습니다.'
    );
    expect(errorForScanResponse({ code: 'VALIDATION', error: '모델 목록 gemini-x' })).toBeInstanceOf(ScanFailedError);
    const script = '<script>alert(1)</script>';
    const limited = errorForScanResponse({ code: 'DAILY_LIMIT', error: script });
    expect(limited).toBeInstanceOf(ScanDailyLimitError);
    expect(limited.message).toBe('오늘 사진 인식을 모두 썼어요.');
    expect(limited.message).not.toContain('script');
    setLanguage('en');
    expect(new ScanDailyLimitError().message).toBe("You've used all of today's photo scans.");
    setLanguage('de');
    expect(new ScanDailyLimitError().message).toBe('Die Fotoerkennung für heute ist aufgebraucht.');
    expect(new ScanQuotaUnavailableError().message).toBe(
      'Die Fotoerkennung ist gerade nicht verfügbar. Bitte gleich noch einmal versuchen.'
    );
    setLanguage('ko');
    expect(errorForScanResponse({ code: 'QUOTA_UNAVAILABLE', error: script }).message).not.toContain('script');
  });

  it('turns a failed fetch into an offline message and hides the browser text', () => {
    const offline = errorForScanTransport(new TypeError('Failed to fetch'));
    expect(offline?.message).toBe(OFFLINE_SCAN_ERROR);
    expect(offline?.message).not.toMatch(/Failed to fetch/);
    expect(errorForScanTransport(new Error('다른 오류'))).toBeNull();
    expect(errorForScanTransport(Object.assign(new Error('timeout'), { status: 504 }))).toBeNull();
    expect(errorForScanTransport(new TypeError('timeout'))).toBeNull();
  });
});

describe('one photo, many games', () => {
  const seeds = SEED_GAMES.filter((game) => game.title === '카탄' || game.title === '스플렌더');

  beforeEach(() => {
    fetchMock.mockReset();
    adminAccessToken.mockReset();
    adminAccessToken.mockResolvedValue(null);
    localStorage.removeItem('boardlog_gemini_user_key');
    storage.setAgeBand('14_or_over');
    storage.setPhotoRecognitionEnabled(true);
    storage.grantPhotoScanConsent();
  });

  it('rejects a second photo before compressing or calling the server', async () => {
    await expect(scanGamePhotos([file, file], seeds)).rejects.toThrow(ONE_PHOTO_LIMIT_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the one photo to the server when the server key is on', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ available: true }) })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          games: [
            { title: '카탄', confidence: 0.91 },
            { title: 'Splendor', confidence: 0.8 },
            { title: '없는게임', confidence: 0.4 },
            { title: '카탄!', confidence: 0.2 }
          ]
        })
      });

    const found = await scanGamePhotos([file], seeds);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/api/scan-games');
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual({ 'Content-Type': 'application/json' });
    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(body.images).toHaveLength(1);
    expect(body.images[0].mimeType).toBe('image/jpeg');
    expect(found.map((candidate) => candidate.match?.game.title ?? candidate.detection.title)).toEqual([
      '카탄',
      '스플렌더',
      '없는게임'
    ]);
    expect(found.filter((candidate) => candidate.match === null)).toHaveLength(1);
    expect(scanPostHeaders(null)).toEqual({ 'Content-Type': 'application/json' });
  });

  it('sends a verified session token and shows the daily limit without the server payload', async () => {
    const token = 'header-token-not-a-secret';
    adminAccessToken.mockResolvedValue(token);
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ available: true }) })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: '<img onerror=alert(1)>', code: 'DAILY_LIMIT' })
      });
    await expect(scanGamePhotos([file], seeds)).rejects.toBeInstanceOf(ScanDailyLimitError);
    const headers = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${token}`);
    expect(String(fetchMock.mock.calls[1]?.[1]?.body)).not.toContain(token);
    expect(String(fetchMock.mock.calls[1]?.[0])).not.toContain(token);
  });

  it('skips a stuck server check when a personal key is already saved', async () => {
    localStorage.setItem('boardlog_gemini_user_key', 'already-saved');
    fetchMock.mockImplementation(() => new Promise(() => undefined));
    await expect(planScanEntry()).resolves.toBe('ready');
    expect(fetchMock).not.toHaveBeenCalled();
    localStorage.removeItem('boardlog_gemini_user_key');
  });

  it('opens the connect guide when the availability GET is 405', async () => {
    fetchMock.mockResolvedValue({ status: 405, json: async () => ({ error: '허용되지 않은 요청입니다.' }) });
    await expect(planScanEntry({ timeoutMs: 200 })).resolves.toBe('connect');
  });

  it('does not stay pending when the native HTTP call never settles', async () => {
    const previous = (globalThis as { Capacitor?: unknown }).Capacitor;
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { CapacitorHttp: { request: () => new Promise(() => undefined) } }
    };
    fetchMock.mockImplementation(() => new Promise(() => undefined));
    try {
      const started = Date.now();
      await expect(fetchScanAvailable({ timeoutMs: 40 })).resolves.toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(Date.now() - started).toBeLessThan(500);
    } finally {
      if (previous === undefined) delete (globalThis as { Capacitor?: unknown }).Capacitor;
      else (globalThis as { Capacitor?: unknown }).Capacitor = previous;
    }
    await expect(planScanEntry({ timeoutMs: 40 })).resolves.toBe('connect');
  });

  it('uses the device key when the server answers 405, and never puts that key in the url', async () => {
    const secret = 'device-key-not-a-server-secret';
    localStorage.setItem('boardlog_gemini_user_key', secret);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockResolvedValueOnce({ ok: false, status: 405, json: async () => ({}) }).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: JSON.stringify({ games: [{ title: '카탄', confidence: 0.9 }] }) }] } }
        ]
      })
    });

    const found = await scanGamePhotos([file], seeds);
    const googleCall = fetchMock.mock.calls[1];
    const url = String(googleCall?.[0]);
    const headers = googleCall?.[1]?.headers as Record<string, string>;
    expect(url).toContain('generativelanguage.googleapis.com');
    expect(url).not.toContain(secret);
    expect(headers['x-goog-api-key']).toBe(secret);
    expect(String(googleCall?.[1]?.body)).not.toContain(secret);
    expect(found.map((candidate) => candidate.match?.game.title)).toEqual(['카탄']);
    expect(log.mock.calls.flat().join(' ')).not.toContain(secret);
    log.mockRestore();
    localStorage.removeItem('boardlog_gemini_user_key');
  });

  it('maps a failed photo fetch to the offline sentence, not the timeout sentence', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ available: true }) })
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(scanGamePhotos([file], seeds)).rejects.toThrow(OFFLINE_SCAN_ERROR);
  });

  it('gives up when fetch never settles and ignores abort, and drops a late body', async () => {
    let late: (value: unknown) => void = () => undefined;
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ available: true }) })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            late = resolve;
          })
      );
    const started = Date.now();
    await expect(scanGamePhotos([file], seeds, { clientTimeoutMs: 40 })).rejects.toThrow(/다시 시도/);
    expect(Date.now() - started).toBeLessThan(500);
    late({
      ok: true,
      status: 200,
      json: async () => ({ games: [{ title: '카탄', confidence: 1 }] })
    });
    await new Promise((resolve) => setTimeout(resolve, 15));
  });

  it('keeps a personal-key rejection when the wait has not run out', async () => {
    localStorage.setItem('boardlog_gemini_user_key', 'device-key-not-a-server-secret');
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 405, json: async () => ({}) })
      .mockResolvedValueOnce({ status: 401, ok: false, json: async () => ({ error: 'nope' }) });
    await expect(scanGamePhotos([file], seeds)).rejects.toMatchObject({ kind: 'invalid' });
    localStorage.removeItem('boardlog_gemini_user_key');
  });
});
