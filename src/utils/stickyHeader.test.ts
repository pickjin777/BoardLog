import { describe, expect, it } from 'vitest';
import { STICKY_HEADER_MAX_RATIO, stickyHeaderFits } from './stickyHeader';

describe('stickyHeaderFits', () => {
  it('allows a compact bar on a short phone', () => {
    expect(stickyHeaderFits(72, 640)).toBe(true);
    expect(stickyHeaderFits(96, 844)).toBe(true);
  });

  it('rejects a bar taller than a quarter of the screen', () => {
    expect(stickyHeaderFits(161, 640)).toBe(false);
    expect(stickyHeaderFits(220, 844)).toBe(false);
  });

  it('treats a missing viewport as unfit', () => {
    expect(stickyHeaderFits(40, 0)).toBe(false);
    expect(STICKY_HEADER_MAX_RATIO).toBe(0.25);
  });
});
