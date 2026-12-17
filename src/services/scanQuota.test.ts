import { afterEach, describe, expect, it, vi } from 'vitest';
import { scanSubjectHash } from '../utils/scanQuota';
import { takeScanQuota, type ScanQuotaDeps, type ScanQuotaEnv } from '../../api/scanQuota';

const ENV: ScanQuotaEnv = { url: 'https://quota.example.test', serviceRole: 'test-service-role-not-real' };
const USER = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const IP = '203.0.113.10';

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, json: async () => body };
}

afterEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

describe('takeScanQuota', () => {
  it('does nothing when the server store is not configured', async () => {
    const consume = vi.fn();
    expect(await takeScanQuota({ headers: { 'x-vercel-forwarded-for': IP } }, { consume })).toBe('unavailable');
    expect(consume).not.toHaveBeenCalled();
    expect(
      await takeScanQuota(
        { headers: { 'x-vercel-forwarded-for': IP } },
        { env: { url: 'http://evil.example', serviceRole: ENV.serviceRole }, consume }
      )
    ).toBe('unavailable');
    expect(
      await takeScanQuota(
        { headers: { 'x-vercel-forwarded-for': IP } },
        { env: { url: 'not a url', serviceRole: ENV.serviceRole }, consume }
      )
    ).toBe('unavailable');
    expect(consume).not.toHaveBeenCalled();
  });

  it('counts ten allows, then a limit, separately per person', async () => {
    const used = new Map<string, number>();
    const consume = async (hash: string) => {
      const next = (used.get(hash) ?? 0) + 1;
      used.set(hash, next);
      return next;
    };
    const deps: ScanQuotaDeps = { env: ENV, consume };
    const call = (ip: string) => takeScanQuota({ headers: { 'x-vercel-forwarded-for': ip } }, deps);

    for (let n = 1; n <= 10; n += 1) {
      expect(await call(IP)).toBe('allow');
    }
    expect(await call(IP)).toBe('limit');
    expect(await call('203.0.113.11')).toBe('allow');
    expect(used.size).toBe(2);
  });

  it('keeps one bucket for a verified user even when the address changes', async () => {
    const seen: string[] = [];
    const deps: ScanQuotaDeps = {
      env: ENV,
      verifyUserId: async () => USER,
      consume: async (hash) => {
        seen.push(hash);
        return 1;
      }
    };
    const headers = (ip: string) => ({
      authorization: 'Bearer header-token-not-a-secret',
      'x-vercel-forwarded-for': ip
    });
    expect(await takeScanQuota({ headers: headers(IP) }, deps)).toBe('allow');
    expect(await takeScanQuota({ headers: headers('198.51.100.8') }, deps)).toBe('allow');
    expect(seen[0]).toBe(seen[1]);
    expect(seen[0]).not.toContain(USER);
    expect(seen[0]).not.toContain(IP);

    const ipOnly = await scanSubjectHash(`ip:${IP}`, ENV.serviceRole);
    const fallen: string[] = [];
    expect(
      await takeScanQuota(
        { headers: headers(IP) },
        {
          env: ENV,
          verifyUserId: async () => {
            throw new Error('auth down');
          },
          consume: async (hash) => {
            fallen.push(hash);
            return 1;
          }
        }
      )
    ).toBe('allow');
    expect(fallen[0]).toBe(ipOnly);
  });

  it('posts the hash to the quota function and does not call Gemini storage with the raw address', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith('/auth/v1/user')) return jsonResponse(200, { id: USER.toUpperCase() });
      return jsonResponse(200, 4);
    });
    const decision = await takeScanQuota(
      { headers: { authorization: 'Bearer user-token-not-real', 'x-vercel-forwarded-for': IP } },
      { env: ENV, fetchImpl }
    );
    expect(decision).toBe('allow');
    expect(calls).toHaveLength(2);
    const auth = calls[0];
    expect(auth?.url).toBe(`${ENV.url}/auth/v1/user`);
    expect(auth?.init.headers).toMatchObject({ Authorization: 'Bearer user-token-not-real' });
    expect(JSON.stringify(auth?.init.headers)).not.toContain('user-token-not-realBearer');
    const rpc = calls[1];
    expect(rpc?.url).toBe(`${ENV.url}/rest/v1/rpc/consume_scan_quota`);
    const body = String(rpc?.init.body);
    expect(body).not.toContain(IP);
    expect(body).not.toContain(USER);
    expect(body).toContain(await scanSubjectHash(`user:${USER}`, ENV.serviceRole));
    expect(rpc?.init.headers).toMatchObject({
      apikey: ENV.serviceRole,
      Authorization: `Bearer ${ENV.serviceRole}`
    });
  });

  it('falls back to the address when the token is rejected, and stops when the store fails', async () => {
    const fetchImpl = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.endsWith('/auth/v1/user')) return jsonResponse(401, { id: USER });
      return jsonResponse(200, 1);
    });
    expect(
      await takeScanQuota(
        { headers: { authorization: 'Bearer user-token-not-real', 'x-vercel-forwarded-for': IP } },
        { env: ENV, fetchImpl }
      )
    ).toBe('allow');
    const rpcBody = String(fetchImpl.mock.calls[1]?.[1]?.body);
    expect(rpcBody).toContain(await scanSubjectHash(`ip:${IP}`, ENV.serviceRole));
    expect(rpcBody).not.toContain(USER);

    fetchImpl.mockResolvedValue(jsonResponse(500, { message: 'down' }));
    expect(await takeScanQuota({ headers: { 'x-vercel-forwarded-for': IP } }, { env: ENV, fetchImpl })).toBe(
      'unavailable'
    );

    fetchImpl.mockResolvedValue(jsonResponse(200, '11'));
    expect(await takeScanQuota({ headers: { 'x-vercel-forwarded-for': IP } }, { env: ENV, fetchImpl })).toBe(
      'unavailable'
    );

    fetchImpl.mockRejectedValue(new Error('network'));
    expect(await takeScanQuota({ headers: { 'x-vercel-forwarded-for': IP } }, { env: ENV, fetchImpl })).toBe(
      'unavailable'
    );

    expect(await takeScanQuota({ headers: {} }, { env: ENV, fetchImpl })).toBe('unavailable');
  });

  it('reads the server env when a caller does not pass one', async () => {
    process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = ENV.serviceRole;
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(200, 10));
    expect(await takeScanQuota({ headers: { 'x-real-ip': IP } }, { fetchImpl })).toBe('allow');
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain('http://127.0.0.1:54321/rest/v1/rpc/consume_scan_quota');
  });

  it('ignores a token check that returns a non-user and still counts the address', async () => {
    const fetchImpl = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.endsWith('/auth/v1/user')) return jsonResponse(200, { id: 'not-a-uuid' });
      return jsonResponse(200, 2);
    });
    expect(
      await takeScanQuota(
        { headers: { authorization: 'Bearer user-token-not-real', 'x-vercel-forwarded-for': IP } },
        { env: ENV, fetchImpl }
      )
    ).toBe('allow');
    expect(String(fetchImpl.mock.calls[1]?.[1]?.body)).toContain(await scanSubjectHash(`ip:${IP}`, ENV.serviceRole));
  });
});
