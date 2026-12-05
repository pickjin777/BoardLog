import { describe, expect, it } from 'vitest';
import { SCAN_CANDIDATE_TIMEOUT_MS, SCAN_CLIENT_TIMEOUT_MS, SCAN_SERVER_BUDGET_MS } from './scanPrompt';
import {
  attemptTimeoutMs,
  isThinkingRejection,
  isTimeoutError,
  scanWithDeadline,
  withCandidateTimeout
} from './scanTiming';

describe('scan timing', () => {
  it('keeps the measured waits, with the server finishing before the screen gives up', () => {
    expect(SCAN_CANDIDATE_TIMEOUT_MS).toBe(10_000);
    expect(SCAN_CLIENT_TIMEOUT_MS).toBe(20_000);
    expect(SCAN_SERVER_BUDGET_MS).toBe(18_000);
    expect(SCAN_SERVER_BUDGET_MS).toBeLessThan(SCAN_CLIENT_TIMEOUT_MS);
  });

  it('returns the model result or a timeout, and still surfaces a real failure', async () => {
    await expect(withCandidateTimeout(Promise.resolve('ok'), 50)).resolves.toBe('ok');
    await expect(withCandidateTimeout(Promise.reject(new Error('not found')), 50)).rejects.toThrow('not found');
    const started = Date.now();
    await expect(withCandidateTimeout(new Promise(() => undefined), 20)).rejects.toThrow('timeout');
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('treats an unsupported thinking block as retryable and a bad key as not', () => {
    expect(isThinkingRejection(Object.assign(new Error('thinking level is not supported'), { status: 400 }))).toBe(
      true
    );
    expect(isThinkingRejection(Object.assign(new Error('bad request'), { status: 400 }))).toBe(true);
    expect(isThinkingRejection(Object.assign(new Error('API key not valid'), { status: 400 }))).toBe(false);
    expect(isThinkingRejection(new Error('API_KEY_INVALID'))).toBe(false);
    expect(isThinkingRejection(new Error('invalid api key'))).toBe(false);
    expect(isThinkingRejection(Object.assign(new Error('overloaded'), { status: 503 }))).toBe(false);
    expect(isThinkingRejection('thinking level is not supported')).toBe(true);
  });

  it('stops a model when the overall budget is already spent', () => {
    expect(attemptTimeoutMs(1_000, 1_000, 10_000)).toBeNull();
    expect(attemptTimeoutMs(1_000, 1_500, 10_000)).toBeNull();
    expect(attemptTimeoutMs(12_000, 1_000, 10_000)).toBe(10_000);
    expect(attemptTimeoutMs(4_000, 1_000, 10_000)).toBe(3_000);
    expect(isTimeoutError(new Error('timeout'))).toBe(true);
    expect(isTimeoutError(Object.assign(new Error('other'), { status: 504 }))).toBe(true);
    expect(isTimeoutError(new Error('offline'))).toBe(false);
    expect(isTimeoutError('timeout')).toBe(false);
  });

  it('skips later models when a hanging attempt uses up the budget and ignores a late body', async () => {
    const calls: string[] = [];
    let releaseLate: (value: string) => void = () => undefined;
    const outcome = await scanWithDeadline({
      models: ['a', 'b', 'c'],
      budgetMs: 45,
      candidateMs: 30,
      retryWithoutThinking: () => false,
      tryNext: (err) => isTimeoutError(err),
      attempt: (model) => {
        calls.push(model);
        return new Promise<string>((resolve) => {
          releaseLate = resolve;
        });
      }
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(isTimeoutError(outcome.error)).toBe(true);
    expect(calls).not.toContain('c');
    expect(calls[0]).toBe('a');
    releaseLate('too late');
    expect(outcome.ok).toBe(false);
  });

  it('retries without thinking only while budget remains, and stops on a bad key', async () => {
    const retried = await scanWithDeadline({
      models: ['a', 'b'],
      budgetMs: 1_000,
      candidateMs: 1_000,
      retryWithoutThinking: (err) => err instanceof Error && err.message === 'thinking',
      tryNext: () => true,
      attempt: (model, thinking) => {
        if (thinking && model === 'a') return Promise.reject(new Error('thinking'));
        return Promise.resolve(model);
      }
    });
    expect(retried).toEqual({ ok: true, value: 'a' });

    let clock = 0;
    const modes: boolean[] = [];
    const skipped = await scanWithDeadline({
      models: ['a'],
      budgetMs: 10,
      candidateMs: 10,
      now: () => clock,
      retryWithoutThinking: () => true,
      tryNext: () => false,
      attempt: (_model, thinking) => {
        modes.push(thinking);
        clock = 10;
        return Promise.reject(new Error('thinking level is not supported'));
      }
    });
    expect(modes).toEqual([true]);
    expect(skipped.ok).toBe(false);

    const stopped: string[] = [];
    const badKey = await scanWithDeadline({
      models: ['a', 'b'],
      budgetMs: 1_000,
      candidateMs: 1_000,
      retryWithoutThinking: () => false,
      tryNext: () => false,
      attempt: (model) => {
        stopped.push(model);
        return Promise.reject(new Error('bad key'));
      }
    });
    expect(stopped).toEqual(['a']);
    expect(badKey.ok).toBe(false);
  });
});
