import { describe, expect, it } from 'vitest';
import { isSuggestedPlaceSelected } from './suggestedPlace';

describe('isSuggestedPlaceSelected', () => {
  it('selects only the chip whose label or stored Korean name matches', () => {
    expect(isSuggestedPlaceSelected('우리 집', '우리 집', '우리 집')).toBe(true);
    expect(isSuggestedPlaceSelected('우리 집', 'Our place', '우리 집')).toBe(true);
    expect(isSuggestedPlaceSelected(' 우리 집 ', '우리 집', '우리 집')).toBe(true);
  });

  it('does not treat a shared word as a match', () => {
    expect(isSuggestedPlaceSelected('우리 집', '친구 집', '친구 집')).toBe(false);
    expect(isSuggestedPlaceSelected('집', '우리 집', '우리 집')).toBe(false);
    expect(isSuggestedPlaceSelected('우리 집 거실', '우리 집', '우리 집')).toBe(false);
  });

  it('stays off for a blank place or a blank canonical name', () => {
    expect(isSuggestedPlaceSelected('', '우리 집', '우리 집')).toBe(false);
    expect(isSuggestedPlaceSelected('   ', '우리 집', '우리 집')).toBe(false);
    expect(isSuggestedPlaceSelected('보드게임 카페', 'Board game cafe', '')).toBe(false);
  });
});
