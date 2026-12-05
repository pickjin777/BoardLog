import type { CatalogEntry } from './catalogDraft';

export interface Announcement {
  id: string;
  title: string;
  body: string;
  startsAt: string;
  endsAt: string | null;
  published: boolean;
}

export type SupportKind = 'inquiry' | 'deletion';
export type SupportStatus = 'received' | 'in_progress' | 'done';

export interface SupportRequest {
  id: string;
  kind: SupportKind;
  status: SupportStatus;
  contactEmail: string;
  message: string;
  createdAt: string;
}

export interface UsageSummary {
  signupCount: number;
  dau: number;
  playCount: number;
  collectionCount: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS = new Set<SupportKind>(['inquiry', 'deletion']);
const STATUSES = new Set<SupportStatus>(['received', 'in_progress', 'done']);

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > max) return null;
  return trimmed;
}

function timestamp(value: unknown): string | null {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return null;
  return value;
}

export function announcementFromRow(value: unknown): Announcement | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !isUuid(row.id)) return null;
  const title = text(row.title, 80);
  const body = text(row.body, 2000);
  const startsAt = timestamp(row.starts_at);
  if (!title || !body || !startsAt || typeof row.published !== 'boolean') return null;
  let endsAt: string | null = null;
  if (row.ends_at != null) {
    endsAt = timestamp(row.ends_at);
    if (!endsAt) return null;
  }
  return { id: row.id, title, body, startsAt, endsAt, published: row.published };
}

export function isNoticeActive(
  row: { published: boolean; startsAt: string; endsAt: string | null },
  nowMs: number
): boolean {
  if (!row.published) return false;
  const start = Date.parse(row.startsAt);
  if (Number.isNaN(start) || start > nowMs) return false;
  if (row.endsAt == null) return true;
  const end = Date.parse(row.endsAt);
  if (Number.isNaN(end)) return false;
  return end > nowMs;
}

export function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDatetimeLocalValue(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function supportDraftIssues(input: { kind: string; email: string; message: string }): string[] {
  const issues: string[] = [];
  if (input.kind !== 'inquiry' && input.kind !== 'deletion') issues.push('문의 또는 계정 삭제를 고르세요.');
  const email = input.email.trim();
  if (email.length < 3 || email.length > 200 || !EMAIL.test(email)) issues.push('답장을 받을 이메일을 적으세요.');
  const message = input.message.trim();
  if (message.length < 1 || message.length > 2000) issues.push('내용은 2000자 이하로 적으세요.');
  return issues;
}

export function supportInsertBody(input: { kind: SupportKind; email: string; message: string }): {
  kind: SupportKind;
  status: 'received';
  contact_email: string;
  message: string;
} {
  return {
    kind: input.kind,
    status: 'received',
    contact_email: input.email.trim(),
    message: input.message.trim()
  };
}

export function supportRequestFromRow(value: unknown): SupportRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !isUuid(row.id)) return null;
  if (typeof row.kind !== 'string' || !KINDS.has(row.kind as SupportKind)) return null;
  if (typeof row.status !== 'string' || !STATUSES.has(row.status as SupportStatus)) return null;
  const contactEmail = text(row.contact_email, 200);
  const message = text(row.message, 2000);
  const createdAt = timestamp(row.created_at);
  if (!contactEmail || !message || !createdAt) return null;
  return {
    id: row.id,
    kind: row.kind as SupportKind,
    status: row.status as SupportStatus,
    contactEmail,
    message,
    createdAt
  };
}

function count(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return null;
}

export function usageSummaryFromRow(value: unknown): UsageSummary | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const signupCount = count(row.signup_count);
  const dau = count(row.dau);
  const playCount = count(row.play_count);
  const collectionCount = count(row.collection_count);
  if (signupCount == null || dau == null || playCount == null || collectionCount == null) return null;
  return { signupCount, dau, playCount, collectionCount };
}

export function catalogRowFromEntry(entry: CatalogEntry): Record<string, unknown> {
  return {
    id: entry.id,
    title_mode: entry.titleMode,
    title: entry.title,
    title_en: entry.titleEn,
    aliases: entry.aliases,
    min_players: entry.minPlayers,
    max_players: entry.maxPlayers,
    play_time: entry.playTime,
    weight: entry.weight,
    tags: entry.tags,
    image_url: entry.imageUrl,
    image_source: entry.imageSource,
    image_license: entry.imageLicense,
    image_credit: entry.imageCredit,
    hidden: entry.hidden
  };
}

export function entryFromCatalogRow(value: unknown): CatalogEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return {
    id: typeof row.id === 'string' ? row.id : '',
    titleMode: row.title_mode === 'en' ? 'en' : 'ko',
    title: typeof row.title === 'string' ? row.title : '',
    titleEn: typeof row.title_en === 'string' ? row.title_en : '',
    aliases: Array.isArray(row.aliases) ? row.aliases.filter((item): item is string => typeof item === 'string') : [],
    minPlayers: typeof row.min_players === 'number' ? row.min_players : null,
    maxPlayers: typeof row.max_players === 'number' ? row.max_players : null,
    playTime: typeof row.play_time === 'number' ? row.play_time : null,
    weight: typeof row.weight === 'number' ? row.weight : null,
    tags: Array.isArray(row.tags) ? row.tags.filter((item): item is string => typeof item === 'string') : [],
    imageUrl: typeof row.image_url === 'string' ? row.image_url : '',
    imageSource: typeof row.image_source === 'string' ? row.image_source : '',
    imageLicense:
      row.image_license === 'CC0' ||
      row.image_license === 'CC-BY' ||
      row.image_license === 'CC-BY-SA' ||
      row.image_license === 'PD'
        ? row.image_license
        : '',
    imageCredit: typeof row.image_credit === 'string' ? row.image_credit : '',
    hidden: row.hidden === true
  };
}
