/** Summary numbers count up over this many milliseconds, then land on the real total. */
export const COUNT_UP_MS = 700;

export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

/**
 * Integer shown at `elapsedMs` while moving from `from` to `to`.
 * Reduced motion, a zero-length duration, or a finished run returns `to` exactly.
 */
export function countUpValue(
  from: number,
  to: number,
  elapsedMs: number,
  durationMs: number,
  reducedMotion: boolean
): number {
  if (reducedMotion || durationMs <= 0 || elapsedMs >= durationMs) return to;
  if (elapsedMs <= 0) return from;
  const progress = easeOutCubic(elapsedMs / durationMs);
  return Math.round(from + (to - from) * progress);
}

export function prefersReducedMotion(
  media: { matches: boolean } | null | undefined = typeof window === 'undefined'
    ? null
    : window.matchMedia('(prefers-reduced-motion: reduce)')
): boolean {
  return Boolean(media?.matches);
}
