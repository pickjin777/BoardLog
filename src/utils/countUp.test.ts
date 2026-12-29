import { describe, expect, it } from 'vitest';
import { COUNT_UP_MS, countUpValue, easeOutCubic, prefersReducedMotion } from './countUp';

describe('easeOutCubic', () => {
  it('starts at 0 and ends at 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('moves faster at the start than a linear step', () => {
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});

describe('countUpValue', () => {
  it('shows the final number immediately when motion is reduced', () => {
    expect(countUpValue(0, 12, 0, COUNT_UP_MS, true)).toBe(12);
    expect(countUpValue(3, 12, 100, COUNT_UP_MS, true)).toBe(12);
  });

  it('starts at the previous value and ends on the real total', () => {
    expect(countUpValue(0, 8, 0, COUNT_UP_MS, false)).toBe(0);
    expect(countUpValue(0, 8, COUNT_UP_MS, COUNT_UP_MS, false)).toBe(8);
    expect(countUpValue(0, 8, COUNT_UP_MS + 40, COUNT_UP_MS, false)).toBe(8);
  });

  it('stays between the start and the real total while counting', () => {
    const mid = countUpValue(0, 10, COUNT_UP_MS / 2, COUNT_UP_MS, false);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(10);
  });

  it('counts down when the real total shrinks after a filter', () => {
    expect(countUpValue(9, 2, COUNT_UP_MS, COUNT_UP_MS, false)).toBe(2);
    const mid = countUpValue(9, 2, COUNT_UP_MS / 2, COUNT_UP_MS, false);
    expect(mid).toBeLessThan(9);
    expect(mid).toBeGreaterThan(2);
  });

  it('keeps a zero total at zero', () => {
    expect(countUpValue(0, 0, 200, COUNT_UP_MS, false)).toBe(0);
  });

  it('uses a duration between 0.6s and 0.8s', () => {
    expect(COUNT_UP_MS).toBeGreaterThanOrEqual(600);
    expect(COUNT_UP_MS).toBeLessThanOrEqual(800);
  });
});

describe('prefersReducedMotion', () => {
  it('is true only when the media query matches', () => {
    expect(prefersReducedMotion({ matches: true })).toBe(true);
    expect(prefersReducedMotion({ matches: false })).toBe(false);
    expect(prefersReducedMotion(null)).toBe(false);
  });
});
