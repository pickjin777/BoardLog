import {
  bearerToken,
  clientIpFromHeaders,
  isScanUserId,
  quotaDecision,
  scanQuotaSubject,
  scanSubjectHash,
  type HeaderBag
} from '../src/utils/scanQuota';

export type QuotaDecision = 'allow' | 'limit' | 'unavailable';

export interface ScanQuotaEnv {
  url: string;
  serviceRole: string;
}

export interface ScanQuotaRequest {
  headers?: HeaderBag;
}

interface QuotaResponse {
  ok: boolean;
  json(): Promise<unknown>;
}

export interface ScanQuotaDeps {
  env?: ScanQuotaEnv | null;
  fetchImpl?: (url: string, init: RequestInit) => Promise<QuotaResponse>;
  verifyUserId?: (token: string) => Promise<string | null>;
  consume?: (subjectHash: string) => Promise<number>;
}

const QUOTA_TIMEOUT_MS = 4000;

function usableEnv(env: ScanQuotaEnv | null | undefined): ScanQuotaEnv | null {
  if (!env) return null;
  const url = env.url.trim().replace(/\/+$/, '');
  const serviceRole = env.serviceRole.trim();
  if (!url || !serviceRole) return null;
  try {
    const parsed = new URL(url);
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) return null;
  } catch {
    return null;
  }
  return { url, serviceRole };
}

function envFromProcess(source: NodeJS.ProcessEnv): ScanQuotaEnv | null {
  return usableEnv({
    url: source.SUPABASE_URL ?? '',
    serviceRole: source.SUPABASE_SERVICE_ROLE_KEY ?? ''
  });
}

async function verifiedUserId(
  env: ScanQuotaEnv,
  token: string,
  fetchImpl: (url: string, init: RequestInit) => Promise<QuotaResponse>
): Promise<string | null> {
  try {
    const response = await fetchImpl(`${env.url}/auth/v1/user`, {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS),
      headers: {
        apikey: env.serviceRole,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json'
      }
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { id?: unknown };
    const id = typeof body?.id === 'string' ? body.id : null;
    return isScanUserId(id) ? id.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

async function consumeHash(
  env: ScanQuotaEnv,
  subjectHash: string,
  fetchImpl: (url: string, init: RequestInit) => Promise<QuotaResponse>
): Promise<number> {
  const response = await fetchImpl(`${env.url}/rest/v1/rpc/consume_scan_quota`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS),
    headers: {
      apikey: env.serviceRole,
      Authorization: `Bearer ${env.serviceRole}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({ p_subject_hash: subjectHash })
  });
  if (!response.ok) throw new Error('quota store');
  const body = await response.json();
  if (typeof body !== 'number' || !Number.isInteger(body)) throw new Error('quota store');
  return body;
}

/**
 * Counts one server scan. Missing config, a store error, or no usable identity
 * is `unavailable`: the caller must not reach Gemini (D-062).
 * A failed user-token check falls back to the IP bucket so one auth blip
 * does not stop anonymous scans; the IP cap still applies.
 */
export async function takeScanQuota(req: ScanQuotaRequest, deps: ScanQuotaDeps = {}): Promise<QuotaDecision> {
  const env = usableEnv(deps.env === undefined ? envFromProcess(process.env) : deps.env);
  if (!env) return 'unavailable';
  const fetchImpl = deps.fetchImpl ?? fetch;

  let userId: string | null = null;
  const token = bearerToken(req.headers);
  if (token) {
    try {
      userId = deps.verifyUserId ? await deps.verifyUserId(token) : await verifiedUserId(env, token, fetchImpl);
    } catch {
      userId = null;
    }
  }

  const subject = scanQuotaSubject({ userId, ip: clientIpFromHeaders(req.headers) });
  if (!subject) return 'unavailable';

  let subjectHash: string;
  try {
    subjectHash = await scanSubjectHash(subject, env.serviceRole);
  } catch {
    return 'unavailable';
  }

  try {
    const used = deps.consume ? await deps.consume(subjectHash) : await consumeHash(env, subjectHash, fetchImpl);
    return quotaDecision(used);
  } catch {
    return 'unavailable';
  }
}
