import { translate } from '../i18n/translate';

/** Local calendar date, YYYY-MM-DD. */
export function formatBackupDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Whole local calendar days from `saved` to `now`. A later clock reads as today. */
export function backupAgeDays(saved: Date, now: Date): number {
  const start = Date.UTC(saved.getFullYear(), saved.getMonth(), saved.getDate());
  const end = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end - start) / 86_400_000);
}

/**
 * Shown on the My backup card.
 * No stamp, or a stamp that is not a date, stays on the empty sentence.
 * The same calendar day says 오늘. Later days say N일 전.
 */
export function lastBackupLabel(savedAtIso: string | null | undefined, now: Date): string {
  if (!savedAtIso) return translate('mypage.lastBackupNone');
  const saved = new Date(savedAtIso);
  if (Number.isNaN(saved.getTime())) return translate('mypage.lastBackupNone');
  const date = formatBackupDay(saved);
  const days = backupAgeDays(saved, now);
  if (days <= 0) return translate('mypage.lastBackupToday', { date });
  return translate('mypage.lastBackupDays', { days, date });
}
