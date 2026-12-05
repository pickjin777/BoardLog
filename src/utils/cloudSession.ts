/** Supabase session kept on this device. The access token is not a play record. */
export interface CloudSession {
  accessToken: string;
  refreshToken: string;
  expiresAtMs: number;
}

const MAX_TOKEN = 8000;

function token(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 10 || trimmed.length > MAX_TOKEN) return null;
  return trimmed;
}

/** Drops extra fields. A broken or oversized token is no session. */
export function parseCloudSession(input: unknown): CloudSession | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const row = input as Record<string, unknown>;
  const accessToken = token(row.accessToken);
  const refreshToken = token(row.refreshToken);
  if (!accessToken || !refreshToken) return null;
  if (typeof row.expiresAtMs !== 'number' || !Number.isFinite(row.expiresAtMs)) return null;
  return { accessToken, refreshToken, expiresAtMs: row.expiresAtMs };
}

export function sessionFromTokenResponse(body: unknown, nowMs: number): CloudSession | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const row = body as Record<string, unknown>;
  const accessToken = token(row.access_token);
  const refreshToken = token(row.refresh_token);
  if (!accessToken || !refreshToken) return null;
  const expiresIn = row.expires_in;
  const seconds = typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600;
  return { accessToken, refreshToken, expiresAtMs: nowMs + seconds * 1000 };
}
