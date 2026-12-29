import { describe, expect, it } from 'vitest';
import { backAction, topOverlay } from './overlayHistory';

describe('topOverlay', () => {
  it('is empty when nothing is open', () => {
    expect(topOverlay({})).toBeNull();
    expect(topOverlay({ treasure: false, gameForm: false })).toBeNull();
  });

  it('picks the front-most layer', () => {
    expect(topOverlay({ treasure: true })).toBe('treasure');
    expect(topOverlay({ game: true, gameForm: true })).toBe('gameForm');
    expect(topOverlay({ game: true, deleteGame: true })).toBe('deleteGame');
    expect(topOverlay({ play: true, deletePlay: true, deleteGame: true })).toBe('deletePlay');
    expect(topOverlay({ gameForm: true, scan: true })).toBe('scan');
    expect(topOverlay({ gameFilters: true })).toBe('gameFilters');
    expect(topOverlay({ playFilters: true, play: true })).toBe('play');
  });
});

describe('backAction', () => {
  it('closes the top overlay before anything else', () => {
    expect(backAction('gameForm', true)).toBe('closeOverlay');
    expect(backAction('deletePlay', false)).toBe('closeOverlay');
  });

  it('returns to the home tab from another tab', () => {
    expect(backAction(null, false)).toBe('homeTab');
  });

  it('leaves the app only from the home tab with nothing open', () => {
    expect(backAction(null, true)).toBe('leaveApp');
  });
});
