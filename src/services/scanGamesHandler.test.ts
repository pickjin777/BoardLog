import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { classifyProviderError, isScanConfigured, nativeShellAllowOrigin } from '../../api/scan-games';
import { takeScanQuota } from '../../api/scanQuota';
import { scanSubjectHash } from '../utils/scanQuota';

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock('@google/genai', () => ({
  Type: { OBJECT: 'OBJECT', ARRAY: 'ARRAY', STRING: 'STRING', NUMBER: 'NUMBER' },
  GoogleGenAI: class {
    models = {
      generateContent,
      list: async function* list() {
        yield* [];
      }
    };
  }
}));

const ORIGINAL = process.env.GEMINI_API_KEY;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = ORIGINAL;
});

function capture() {
  const state: { status: number; body: unknown; headers: Record<string, string>; ended: boolean } = {
    status: 0,
    body: null,
    headers: {},
    ended: false
  };
  const res = {
    status(code: number) {
      state.status = code;
      return res;
    },
    setHeader(name: string, value: string) {
      state.headers[name] = value;
    },
    json(payload: unknown) {
      state.body = payload;
    },
    end() {
      state.ended = true;
    }
  };
  return { state, res };
}

describe('scan-games availability', () => {
  it('treats a blank key as not configured', () => {
    expect(isScanConfigured(undefined)).toBe(false);
    expect(isScanConfigured('')).toBe(false);
    expect(isScanConfigured('   ')).toBe(false);
    expect(isScanConfigured('present')).toBe(true);
  });

  it('GET reports availability and does not echo the key', async () => {
    delete process.env.GEMINI_API_KEY;
    const off = capture();
    await handler({ method: 'GET' }, off.res);
    expect(off.state.status).toBe(200);
    expect(off.state.body).toEqual({ available: false });
    expect(off.state.headers).toEqual({});

    process.env.GEMINI_API_KEY = 'not-a-real-key';
    const on = capture();
    await handler({ method: 'GET' }, on.res);
    expect(on.state.status).toBe(200);
    expect(on.state.body).toEqual({ available: true });
    expect(JSON.stringify(on.state.body)).not.toContain('not-a-real-key');
  });

  it('POST without a key still stops before any photo is required', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = capture();
    await handler({ method: 'POST', body: {} }, res.res);
    expect(res.state.status).toBe(503);
    expect(res.state.body).toMatchObject({ code: 'NOT_CONFIGURED' });
  });
});

const oneImage = { data: 'QQ==', mimeType: 'image/jpeg' };
const allowQuota = async () => 'allow' as const;
const QUOTA_ENV = { url: 'https://quota.example.test', serviceRole: 'test-service-role-not-real' };

function memoryQuota() {
  const used = new Map<string, number>();
  return (req: { headers?: Record<string, string | string[] | undefined> }) =>
    takeScanQuota(req, {
      env: QUOTA_ENV,
      consume: async (hash) => {
        const next = (used.get(hash) ?? 0) + 1;
        used.set(hash, next);
        return next;
      }
    });
}

describe('one photo limit and multi-game parse', () => {
  afterEach(() => {
    generateContent.mockReset();
  });

  it('rejects a second photo before Gemini is called', async () => {
    process.env.GEMINI_API_KEY = 'not-a-real-key';
    const res = capture();
    await handler({ method: 'POST', body: { images: [oneImage, oneImage] } }, res.res);
    expect(res.state.status).toBe(400);
    expect(res.state.body).toEqual({ error: '사진은 한 장만 보낼 수 있습니다.', code: 'VALIDATION' });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('parses every game from the one photo and drops a bad or duplicate row', async () => {
    process.env.GEMINI_API_KEY = 'not-a-real-key';
    generateContent.mockResolvedValue({
      text: JSON.stringify({
        games: [
          { title: '카탄', confidence: 0.4 },
          { title: '카탄', confidence: 0.9 },
          { title: '스플렌더', confidence: 0.7 },
          { title: '', confidence: 1 },
          { title: '확신없음', confidence: '높음' }
        ]
      })
    });
    const res = capture();
    await handler({ method: 'POST', body: { images: [oneImage] } }, res.res, { takeQuota: allowQuota });
    expect(res.state.status).toBe(200);
    expect(res.state.body).toEqual({
      games: [
        { title: '카탄', confidence: 0.9 },
        { title: '스플렌더', confidence: 0.7 }
      ]
    });
    expect(JSON.stringify(res.state.body)).not.toContain('not-a-real-key');
    const request = generateContent.mock.calls[0]?.[0] as {
      model: string;
      contents: { parts: { text?: string; inlineData?: unknown }[] }[];
      config: {
        thinkingConfig?: { thinkingLevel: string };
        responseSchema: { required: string[]; properties: { games: { items: { required: string[] } } } };
      };
    };
    const prompt = request.contents[0]?.parts[0]?.text ?? '';
    expect(prompt).toContain('one photo');
    expect(prompt).toContain('선물입니다');
    expect(prompt).toContain('독수리 눈치싸움');
    expect(prompt).toContain('confidence');
    expect(request.config.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    expect(request.model).toBe('gemini-3.1-flash-lite');
    expect(request.contents[0]?.parts.filter((part) => part.inlineData)).toHaveLength(1);
    expect(request.config.responseSchema.required).toEqual(['games']);
    expect(request.config.responseSchema.properties.games.items.required).toEqual(['title', 'confidence']);
    expect(JSON.stringify(request.config.responseSchema)).not.toContain('orientation');
  });

  it('retries without thinking, then tries the next model on 429, 503, or a timeout', async () => {
    process.env.GEMINI_API_KEY = 'not-a-real-key';
    generateContent.mockRejectedValueOnce(Object.assign(new Error('thinking level is not supported'), { status: 400 }));
    generateContent.mockResolvedValueOnce({ text: JSON.stringify({ games: [{ title: '도블', confidence: 0.8 }] }) });
    const retried = capture();
    await handler({ method: 'POST', body: { images: [oneImage] } }, retried.res, { takeQuota: allowQuota });
    expect(retried.state.status).toBe(200);
    expect(generateContent).toHaveBeenCalledTimes(2);
    const second = generateContent.mock.calls[1]?.[0] as { config: { thinkingConfig?: unknown } };
    expect(second.config.thinkingConfig).toBeUndefined();

    generateContent.mockReset();
    generateContent.mockRejectedValueOnce(Object.assign(new Error('API key not valid'), { status: 400 }));
    const badKey = capture();
    await handler({ method: 'POST', body: { images: [oneImage] } }, badKey.res, { takeQuota: allowQuota });
    expect(badKey.state.status).toBe(502);
    expect(generateContent).toHaveBeenCalledTimes(1);

    generateContent.mockReset();
    generateContent.mockRejectedValueOnce(Object.assign(new Error('rate limit quota'), { status: 429 }));
    generateContent.mockResolvedValueOnce({ text: '{"games":[]}' });
    const limited = capture();
    await handler({ method: 'POST', body: { images: [oneImage] } }, limited.res, { takeQuota: allowQuota });
    expect(limited.state.status).toBe(200);
    const nextCall = generateContent.mock.calls[1]?.[0] as { model: string } | undefined;
    expect(nextCall?.model).toBe('gemini-flash-lite-latest');

    generateContent.mockReset();
    generateContent.mockRejectedValueOnce(new Error('timeout'));
    generateContent.mockRejectedValueOnce(Object.assign(new Error('unavailable overloaded'), { status: 503 }));
    generateContent.mockResolvedValueOnce({ text: '{"games":[]}' });
    const slow = capture();
    await handler({ method: 'POST', body: { images: [oneImage] } }, slow.res, { takeQuota: allowQuota });
    expect(slow.state.status).toBe(200);
    expect(generateContent).toHaveBeenCalledTimes(3);
    expect(classifyProviderError(new Error('timeout')).reason).toBe('TIMEOUT');
    expect(classifyProviderError(new Error('The operation was aborted')).reason).toBe('TIMEOUT');
  });
});

describe('daily scan limit', () => {
  afterEach(() => {
    generateContent.mockReset();
  });

  it('allows ten scans, refuses the eleventh before Gemini, and counts another address apart', async () => {
    process.env.GEMINI_API_KEY = 'not-a-real-key';
    generateContent.mockResolvedValue({ text: '{"games":[]}' });
    const takeQuota = memoryQuota();

    for (let n = 0; n < 10; n += 1) {
      const res = capture();
      await handler(
        { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.10' }, body: { images: [oneImage] } },
        res.res,
        { takeQuota }
      );
      expect(res.state.status).toBe(200);
    }
    expect(generateContent).toHaveBeenCalledTimes(10);

    const blocked = capture();
    await handler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.10' }, body: { images: [oneImage] } },
      blocked.res,
      { takeQuota }
    );
    expect(blocked.state.status).toBe(429);
    expect(blocked.state.body).toMatchObject({ code: 'DAILY_LIMIT' });
    expect(generateContent).toHaveBeenCalledTimes(10);

    const other = capture();
    await handler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.11' }, body: { images: [oneImage] } },
      other.res,
      { takeQuota }
    );
    expect(other.state.status).toBe(200);
    expect(generateContent).toHaveBeenCalledTimes(11);
  });

  it('does not call Gemini when the counter is down, when the caller cannot be counted, or when the image is rejected', async () => {
    process.env.GEMINI_API_KEY = 'not-a-real-key';
    generateContent.mockResolvedValue({ text: '{"games":[]}' });
    let consumes = 0;
    const takeQuota = (req: { headers?: Record<string, string | string[] | undefined> }) =>
      takeScanQuota(req, {
        env: QUOTA_ENV,
        consume: async () => {
          consumes += 1;
          throw new Error('store down');
        }
      });

    const down = capture();
    await handler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.10' }, body: { images: [oneImage] } },
      down.res,
      { takeQuota }
    );
    expect(down.state.status).toBe(503);
    expect(down.state.body).toMatchObject({ code: 'QUOTA_UNAVAILABLE' });
    expect(generateContent).not.toHaveBeenCalled();
    expect(consumes).toBe(1);

    const unknown = capture();
    await handler({ method: 'POST', body: { images: [oneImage] } }, unknown.res, { takeQuota });
    expect(unknown.state.status).toBe(503);
    expect(generateContent).not.toHaveBeenCalled();

    const invalid = capture();
    await handler({ method: 'POST', body: { images: [oneImage, oneImage] } }, invalid.res, { takeQuota });
    expect(invalid.state.status).toBe(400);
    expect(consumes).toBe(1);

    const thrown = capture();
    await handler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': '203.0.113.10' }, body: { images: [oneImage] } },
      thrown.res,
      {
        takeQuota: async () => {
          throw new Error('quota exploded');
        }
      }
    );
    expect(thrown.state.status).toBe(503);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('uses one hash for a verified user across addresses', async () => {
    const seen: string[] = [];
    const takeQuota = (req: { headers?: Record<string, string | string[] | undefined> }) =>
      takeScanQuota(req, {
        env: QUOTA_ENV,
        verifyUserId: async () => 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        consume: async (hash) => {
          seen.push(hash);
          return seen.filter((item) => item === hash).length;
        }
      });
    process.env.GEMINI_API_KEY = 'not-a-real-key';
    generateContent.mockResolvedValue({ text: '{"games":[]}' });
    const send = async (ip: string) => {
      const res = capture();
      await handler(
        {
          method: 'POST',
          headers: { authorization: 'Bearer user-token-not-real', 'x-vercel-forwarded-for': ip },
          body: { images: [oneImage] }
        },
        res.res,
        { takeQuota }
      );
      return res.state.status;
    };
    expect(await send('203.0.113.10')).toBe(200);
    expect(await send('198.51.100.8')).toBe(200);
    expect(seen[0]).toBe(seen[1]);
    expect(seen[0]).toBe(await scanSubjectHash('user:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', QUOTA_ENV.serviceRole));
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});

describe('native shell CORS', () => {
  it('allows only the Capacitor local origins', () => {
    expect(nativeShellAllowOrigin(undefined)).toBeNull();
    expect(nativeShellAllowOrigin('https://evil.example')).toBeNull();
    expect(nativeShellAllowOrigin('https://localhost:3000')).toBeNull();
    expect(nativeShellAllowOrigin('https://localhost')).toBe('https://localhost');
    expect(nativeShellAllowOrigin('http://localhost')).toBe('http://localhost');
    expect(nativeShellAllowOrigin('capacitor://localhost')).toBe('capacitor://localhost');
    expect(nativeShellAllowOrigin(['https://localhost', 'https://evil.example'])).toBe('https://localhost');
  });

  it('answers a native preflight and leaves other origins untouched', async () => {
    const allowed = capture();
    await handler({ method: 'OPTIONS', headers: { origin: 'capacitor://localhost' } }, allowed.res);
    expect(allowed.state.status).toBe(204);
    expect(allowed.state.ended).toBe(true);
    expect(allowed.state.headers['Access-Control-Allow-Origin']).toBe('capacitor://localhost');
    expect(allowed.state.headers['Access-Control-Allow-Methods']).toContain('POST');
    expect(allowed.state.headers['Access-Control-Allow-Headers']).toContain('Authorization');

    const blocked = capture();
    await handler({ method: 'OPTIONS', headers: { origin: 'https://evil.example' } }, blocked.res);
    expect(blocked.state.status).toBe(405);
    expect(blocked.state.headers).toEqual({});
  });

  it('adds the allow header on a native GET without changing the body', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = capture();
    await handler({ method: 'GET', headers: { origin: 'https://localhost' } }, res.res);
    expect(res.state.status).toBe(200);
    expect(res.state.body).toEqual({ available: false });
    expect(res.state.headers['Access-Control-Allow-Origin']).toBe('https://localhost');
    expect(res.state.headers.Vary).toBe('Origin');
  });
});
