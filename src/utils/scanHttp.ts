import { isNativeShell } from './nativeShell';
import { withCandidateTimeout } from './scanTiming';

interface NativeHttpResult {
  status?: number;
  data?: unknown;
}

interface NativeHttpRequest {
  request: (options: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    data?: string;
    connectTimeout?: number;
    readTimeout?: number;
  }) => Promise<NativeHttpResult>;
}

/**
 * The Android bridge patches `fetch` and drops AbortSignal. Calling the plugin
 * directly can still set the native socket timeouts. The JS race does not depend on either.
 */
export function nativeHttpRequest(scope: object = globalThis): NativeHttpRequest | null {
  if (!isNativeShell(scope)) return null;
  const plugin = (scope as { Capacitor?: { Plugins?: { CapacitorHttp?: { request?: unknown } } } }).Capacitor?.Plugins
    ?.CapacitorHttp;
  if (!plugin || typeof plugin.request !== 'function') return null;
  return plugin as NativeHttpRequest;
}

function responseFromNative(result: NativeHttpResult): Response {
  const text = typeof result.data === 'string' ? result.data : JSON.stringify(result.data ?? '');
  const status =
    typeof result.status === 'number' && result.status >= 200 && result.status <= 599 ? result.status : 502;
  return new Response(text, { status });
}

/**
 * One POST that always settles. A fetch that never resolves, and that ignores abort,
 * still loses the race. A body that arrives afterwards is not returned.
 */
export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
  parent?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const onParent = () => controller.abort();
  parent?.addEventListener('abort', onParent);
  const native = nativeHttpRequest();
  const work = native
    ? native
        .request({
          url,
          method: 'POST',
          headers,
          data: body,
          connectTimeout: timeoutMs,
          readTimeout: timeoutMs
        })
        .then(responseFromNative)
    : fetchImpl(url, { method: 'POST', headers, body, signal: controller.signal });
  let settled = false;
  try {
    const response = await withCandidateTimeout(work, timeoutMs);
    settled = true;
    return response;
  } finally {
    parent?.removeEventListener('abort', onParent);
    // Aborting a finished response cancels its body, so only cancel a call that lost the race.
    if (!settled) controller.abort();
  }
}
