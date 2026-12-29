import { describe, expect, it } from 'vitest';
import { playStatusMarks } from './playStatusMarks';

describe('playStatusMarks', () => {
  it('keeps the result word even when a color is also shown', () => {
    expect(playStatusMarks({ myResult: '승리', participantCount: 3, genres: [] }).result).toBe('승리');
    expect(playStatusMarks({ myResult: '패배', participantCount: 2, genres: [] }).result).toBe('패배');
  });

  it('marks a one-person table as solo', () => {
    expect(playStatusMarks({ myResult: '참여', participantCount: 1, genres: [] }).solo).toBe(true);
    expect(playStatusMarks({ myResult: '승리', participantCount: 2, genres: [] }).solo).toBe(false);
  });

  it('marks a cooperative genre without replacing the result word', () => {
    const marks = playStatusMarks({ myResult: '참여', participantCount: 4, genres: ['가족', '협력'] });
    expect(marks.coop).toBe(true);
    expect(marks.result).toBe('참여');
  });

  it('treats missing genres as not cooperative', () => {
    expect(playStatusMarks({ myResult: '무승부', participantCount: 0, genres: undefined }).coop).toBe(false);
    expect(playStatusMarks({ myResult: '무승부', participantCount: 0, genres: undefined }).solo).toBe(true);
  });
});
