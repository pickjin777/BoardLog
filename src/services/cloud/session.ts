import { supabasePublicConfig, type SupabasePublicConfig } from '../../config/supabasePublic';
import { storage } from '../storage';
import { sessionFromTokenResponse, type CloudSession } from '../../utils/cloudSession';

const TIMEOUT_MS = 8000;

export function cloudHeaders(anonKey: string, accessToken: string | null, prefer?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: anonKey,
    Authorization: `Bearer ${accessToken ?? anonKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
  if (prefer) headers.Prefer = prefer;
  return headers;
}

async function request(url: string, init: RequestInit): Promise<Response | null> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return null;
  }
}

async function readJson(response: Response | null): Promise<unknown> {
  if (!response) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function refreshCloudSession(
  config: SupabasePublicConfig,
  refreshToken: string,
  nowMs = Date.now()
): Promise<CloudSession | null> {
  const response = await request(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: cloudHeaders(config.anonKey, null),
    body: JSON.stringify({ refresh_token: refreshToken })
  });
  if (!response?.ok) return null;
  return sessionFromTokenResponse(await readJson(response), nowMs);
}

/** Stores a session only after Supabase accepts the Google ID token. */
export async function openAdminSession(idToken: string, nowMs = Date.now()): Promise<boolean> {
  const config = supabasePublicConfig();
  if (!config || !idToken) return false;
  const response = await request(`${config.url}/auth/v1/token?grant_type=id_token`, {
    method: 'POST',
    headers: cloudHeaders(config.anonKey, null),
    body: JSON.stringify({ provider: 'google', id_token: idToken })
  });
  if (!response?.ok) return false;
  const session = sessionFromTokenResponse(await readJson(response), nowMs);
  if (!session) return false;
  storage.setCloudSession(session);
  return true;
}

export async function closeAdminSession(): Promise<void> {
  const config = supabasePublicConfig();
  const session = storage.getCloudSession();
  storage.clearCloudSession();
  if (!config || !session) return;
  await request(`${config.url}/auth/v1/logout`, {
    method: 'POST',
    headers: cloudHeaders(config.anonKey, session.accessToken),
    body: '{}'
  });
}

export async function adminAccessToken(nowMs = Date.now()): Promise<string | null> {
  const config = supabasePublicConfig();
  if (!config) return null;
  const session = storage.getCloudSession();
  if (!session) return null;
  if (session.expiresAtMs > nowMs + 30_000) return session.accessToken;
  const refreshed = await refreshCloudSession(config, session.refreshToken, nowMs);
  if (!refreshed) {
    storage.clearCloudSession();
    return null;
  }
  storage.setCloudSession(refreshed);
  return refreshed.accessToken;
}

export async function cloudGet(path: string, accessToken: string | null): Promise<unknown> {
  const config = supabasePublicConfig();
  if (!config) return null;
  const response = await request(`${config.url}${path}`, {
    method: 'GET',
    headers: cloudHeaders(config.anonKey, accessToken)
  });
  if (!response?.ok) return null;
  return readJson(response);
}

export async function cloudCall(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  accessToken: string | null,
  body: unknown,
  prefer?: string
): Promise<{ ok: boolean; body: unknown }> {
  const config = supabasePublicConfig();
  if (!config) return { ok: false, body: null };
  const response = await request(`${config.url}${path}`, {
    method,
    headers: cloudHeaders(config.anonKey, accessToken, prefer),
    body: body == null ? undefined : JSON.stringify(body)
  });
  return { ok: response?.ok === true, body: await readJson(response) };
}

export async function cloudSend(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  accessToken: string | null,
  body: unknown,
  prefer = 'return=minimal'
): Promise<boolean> {
  const result = await cloudCall(path, method, accessToken, body, prefer);
  return result.ok;
}
