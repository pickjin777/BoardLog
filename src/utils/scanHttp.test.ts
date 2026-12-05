import { afterEach, describe, expect, it, vi } from 'vitest';
import { nativeHttpRequest, postJson } from './scanHttp';
import { isTimeoutError } from './scanTiming';

afterEach(() => {
  delete (globalThis as { Capacitor?: unknown }).Capacitor;
});

describe('postJson', () => {
  it('settles when fetch never resolves and ignores abort, then drops a late body', async () => {
    let late: (value: Response) => void = () => undefined;
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          late = resolve;
        })
    );
    const started = Date.now();
    await expect(
      postJson('https://example.test/scan', { 'Content-Type': 'application/json' }, '{}', 30, fetchImpl)
    ).rejects.toSatisfy(isTimeoutError);
    expect(Date.now() - started).toBeLessThan(500);
    late(new Response('{"games":[]}', { status: 200 }));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  it('uses CapacitorHttp timeouts on the native shell and still races a stuck plugin', async () => {
    const request = vi.fn(async (options: { connectTimeout?: number; readTimeout?: number; data?: string }) => {
      void options;
      return { status: 200, data: { games: [{ title: '도블' }] } };
    });
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { CapacitorHttp: { request } }
    };
    expect(nativeHttpRequest()?.request).toBe(request);
    const response = await postJson(
      'https://example.test/scan',
      { 'Content-Type': 'application/json' },
      '{"a":1}',
      1_000
    );
    expect(request).toHaveBeenCalledTimes(1);
    const options = request.mock.calls[0]?.[0];
    expect(options?.connectTimeout).toBe(1_000);
    expect(options?.readTimeout).toBe(1_000);
    expect(options?.data).toBe('{"a":1}');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ games: [{ title: '도블' }] });

    const stuck = vi.fn(() => new Promise(() => undefined));
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { CapacitorHttp: { request: stuck } }
    };
    const started = Date.now();
    await expect(postJson('https://example.test/scan', {}, '{}', 30)).rejects.toSatisfy(isTimeoutError);
    expect(Date.now() - started).toBeLessThan(500);
    expect(stuck).toHaveBeenCalledTimes(1);
  });

  it('reads a string body from the plugin and falls back to fetch without it', async () => {
    const request = vi.fn(async () => ({ status: 429, data: 'slow down' }));
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { CapacitorHttp: { request } }
    };
    const native = await postJson('https://example.test/scan', {}, '{}', 1_000);
    expect(native.status).toBe(429);
    await expect(native.text()).resolves.toBe('slow down');

    const bare = vi.fn(async () => ({ status: 0, data: '' }));
    (globalThis as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: { CapacitorHttp: { request: bare } }
    };
    const empty = await postJson('https://example.test/scan', {}, '{}', 1_000);
    expect(empty.status).toBe(502);
    await expect(empty.text()).resolves.toBe('');

    delete (globalThis as { Capacitor?: unknown }).Capacitor;
    expect(nativeHttpRequest()).toBeNull();
    const fetchImpl = vi.fn(async () => new Response('{"ok":true}', { status: 200 }));
    const web = await postJson('https://example.test/scan', {}, '{}', 1_000, fetchImpl);
    expect(web.status).toBe(200);
    await expect(web.json()).resolves.toEqual({ ok: true });

    (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, Plugins: {} };
    expect(nativeHttpRequest()).toBeNull();
  });
});
