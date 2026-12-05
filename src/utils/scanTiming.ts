import { SCAN_CANDIDATE_TIMEOUT_MS } from './scanPrompt';

/**
 * Stops waiting on one model. The loser keeps running, but the caller moves on.
 * The rejected error message is the word "timeout" so the server can classify it.
 */
export function withCandidateTimeout<T>(work: Promise<T>, ms = SCAN_CANDIDATE_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Object.assign(new Error('timeout'), { status: 504 }));
    }, ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/** How long the next model may run, or null when the overall budget is already spent. */
export function attemptTimeoutMs(deadline: number, now: number, cap: number): number | null {
  const remaining = deadline - now;
  if (remaining <= 0) return null;
  return Math.min(cap, remaining);
}

export function isTimeoutError(err: unknown): boolean {
  return err instanceof Error && (err.message === 'timeout' || (err as { status?: unknown }).status === 504);
}

/**
 * Walks model ids until one returns, the budget is spent, or the error is not worth another id.
 * A hanging attempt is cut by the race in `withCandidateTimeout`, even if that attempt ignores abort.
 * A result that arrives after the race is ignored.
 */
export async function scanWithDeadline<T>(args: {
  models: readonly string[];
  budgetMs: number;
  candidateMs: number;
  now?: () => number;
  attempt: (model: string, thinking: boolean) => Promise<T>;
  retryWithoutThinking: (err: unknown) => boolean;
  tryNext: (err: unknown) => boolean;
}): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  const now = args.now ?? Date.now;
  const deadline = now() + args.budgetMs;
  let lastError: unknown = Object.assign(new Error('timeout'), { status: 504 });
  for (const model of args.models) {
    const timeoutMs = attemptTimeoutMs(deadline, now(), args.candidateMs);
    if (timeoutMs === null) break;
    try {
      try {
        return { ok: true, value: await withCandidateTimeout(args.attempt(model, true), timeoutMs) };
      } catch (err) {
        if (!args.retryWithoutThinking(err)) throw err;
        const again = attemptTimeoutMs(deadline, now(), args.candidateMs);
        if (again === null) throw Object.assign(new Error('timeout'), { status: 504 });
        return { ok: true, value: await withCandidateTimeout(args.attempt(model, false), again) };
      }
    } catch (err) {
      lastError = err;
      if (!args.tryNext(err)) break;
    }
  }
  return { ok: false, error: lastError };
}

/** A 400 from an unsupported thinking block. A bad key is not this, and must not be retried as one. */
export function isThinkingRejection(err: unknown): boolean {
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (text.includes('api key') || text.includes('api_key_invalid') || text.includes('invalid api key')) return false;
  if (text.includes('thinking')) return true;
  const status = (err as { status?: unknown }).status;
  return status === 400;
}
