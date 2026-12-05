/**
 * Formatting helpers. Stored dates stay `YYYY.MM.DD`. Display dates and numbers follow the UI locale.
 */
import { getLanguage } from '../i18n/language';
import { fill, lookup } from '../i18n/messages';

const INTL: Record<string, string> = {
  ko: 'ko-KR',
  en: 'en-US',
  de: 'de-DE',
  fr: 'fr-FR',
  ja: 'ja-JP'
};

export function intlLocale(language = getLanguage()): string {
  const base = language.toLowerCase().split('-')[0];
  return INTL[base] ?? 'ko-KR';
}

function phrase(key: string, vars?: Record<string, unknown>): string {
  const lang = getLanguage();
  const template = lookup(lang, key) ?? lookup('ko', key) ?? '';
  return fill(template, vars);
}

export function formatNumber(value: number): string {
  return value.toLocaleString(intlLocale());
}

export function formatWon(amount: number | null | undefined): string {
  if (amount === undefined || amount === null || Number.isNaN(amount) || amount === 0) {
    return '₩0';
  }
  return `₩${formatNumber(amount)}`;
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}.${month}.${day}`;
  }
  // Convert standard ISO or dash format to YYYY.MM.DD
  return dateStr.replace(/-/g, '.');
}

export function formatCurrentTime(): string {
  const d = new Date();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function calculateDurationMinutes(start: string, end: string): number {
  if (!start || !end) return 0;
  const [sH, sM] = start.split(':').map(Number);
  const [eH, eM] = end.split(':').map(Number);
  if (Number.isNaN(sH) || Number.isNaN(sM) || Number.isNaN(eH) || Number.isNaN(eM)) return 0;

  const startTotal = sH * 60 + sM;
  let endTotal = eH * 60 + eM;

  if (endTotal < startTotal) {
    // Cross midnight
    endTotal += 24 * 60;
  }
  return Math.max(0, endTotal - startTotal);
}

export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return phrase('duration.zero');
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return phrase('duration.hoursMinutes', { hours, minutes: mins });
  if (hours > 0) return phrase(hours === 1 ? 'duration.hours_one' : 'duration.hours_other', { count: hours });
  return phrase(mins === 1 ? 'duration.minutes_one' : 'duration.minutes_other', { count: mins });
}

/** Full calendar date for display. Korean keeps the stored `YYYY.MM.DD` look. */
export function formatLocaleDate(dateStr?: string): string {
  const dotted = formatDate(dateStr);
  if (getLanguage().split('-')[0] === 'ko') return dotted;
  const match = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(dotted);
  if (!match) return dotted;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat(intlLocale(), { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

/** Catalog player labels are stored as `3인` or `3-4인`. Other locales read that shape. */
export function formatPlayerLabel(raw: string): string {
  const text = raw.trim();
  const range = /^(\d+)\s*[-~]\s*(\d+)인$/.exec(text);
  if (range) return phrase('players.range', { min: range[1], max: range[2] });
  const one = /^(\d+)인$/.exec(text);
  if (!one) return raw;
  const count = Number(one[1]);
  const key = count === 1 ? 'players.one' : 'players.one_other';
  const lang = getLanguage();
  const template = lookup(lang, key) ?? lookup(lang, 'players.one') ?? lookup('ko', 'players.one') ?? '{{count}}인';
  return fill(template, { count });
}
