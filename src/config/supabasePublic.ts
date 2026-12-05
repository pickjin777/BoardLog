/**
 * Public Supabase URL and anon key (D-032, D-061). Empty leaves notices,
 * requests, usage counts, and server catalog writes off. Not a service key.
 */
export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export function supabasePublicConfig(
  env: { url?: string; anonKey?: string } = {
    url: import.meta.env.VITE_SUPABASE_URL,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY
  }
): SupabasePublicConfig | null {
  const url = (env.url ?? '').trim().replace(/\/+$/, '');
  const anonKey = (env.anonKey ?? '').trim();
  if (!url || !anonKey) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol === 'https:') return { url, anonKey };
  if (parsed.protocol === 'http:' && local) return { url, anonKey };
  return null;
}

export function supabaseConfigured(): boolean {
  return supabasePublicConfig() !== null;
}
