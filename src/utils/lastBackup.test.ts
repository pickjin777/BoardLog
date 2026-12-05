import { describe, expect, it } from 'vitest';
import { backupAgeDays, formatBackupDay, lastBackupLabel } from './lastBackup';

const now = new Date(2026, 11, 5, 15, 30, 0);

describe('lastBackupLabel', () => {
  it('says there is no backup when nothing was saved', () => {
    expect(lastBackupLabel(null, now)).toBe('아직 백업하지 않았어요');
    expect(lastBackupLabel(undefined, now)).toBe('아직 백업하지 않았어요');
    expect(lastBackupLabel('not-a-date', now)).toBe('아직 백업하지 않았어요');
  });

  it('calls the same local day 오늘 and older days N일 전', () => {
    const today = new Date(2026, 11, 5, 1, 0, 0);
    const yesterday = new Date(2026, 11, 4, 23, 0, 0);
    const older = new Date(2026, 10, 25, 8, 0, 0);
    expect(lastBackupLabel(today.toISOString(), now)).toBe(`마지막 백업: 오늘 (${formatBackupDay(today)})`);
    expect(lastBackupLabel(yesterday.toISOString(), now)).toBe(`마지막 백업: 1일 전 (${formatBackupDay(yesterday)})`);
    expect(lastBackupLabel(older.toISOString(), now)).toBe(`마지막 백업: 10일 전 (${formatBackupDay(older)})`);
  });

  it('treats a future stamp as today', () => {
    expect(backupAgeDays(new Date(2026, 11, 6, 9, 0, 0), now)).toBe(-1);
    expect(lastBackupLabel(new Date(2026, 11, 6, 9, 0, 0).toISOString(), now)).toBe('마지막 백업: 오늘 (2026-12-06)');
    expect(formatBackupDay(new Date(2026, 0, 2))).toBe('2026-01-02');
  });
});
