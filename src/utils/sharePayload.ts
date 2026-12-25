import type { MyGameResult, PlayRecord } from '../types';

/**
 * A play travels inside `/share?p=` so a friend can read it without a backend.
 * Photos, rating, account ids and emails stay off the link. Notes are included
 * because the recipient needs the table talk, not only the score.
 */

export const SHARE_PAYLOAD_VERSION = 2;
export const MAX_ENCODED_LENGTH = 3500;
export const MAX_DECOMPRESSED_BYTES = 16_384;
export const MAX_PARTICIPANTS = 20;
export const MAX_NAME_LENGTH = 30;
export const MAX_TEXT_LENGTH = 80;
export const MAX_NOTES_LENGTH = 400;
export const MAX_FACTION_LENGTH = 40;
export const MAX_PARTICIPANT_NOTE_LENGTH = 80;
export const MAX_CATALOG_ID_LENGTH = 40;

const RESULTS: readonly MyGameResult[] = ['승리', '패배', '무승부', '참여'];

export interface SharedPlayParticipant {
  name: string;
  score: number | null;
  rank: number | null;
  isWinner: boolean;
  characterOrFaction: string;
  notes: string;
}

export interface SharedPlayPayload {
  sharedBy: string;
  catalogId: string;
  gameTitle: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  location: string;
  isTeamPlay: boolean;
  expansionName: string;
  sharerResult: MyGameResult;
  notes: string;
  participants: SharedPlayParticipant[];
}

export type ShareDecodeResult =
  | { ok: true; play: SharedPlayPayload }
  | { ok: false; reason: 'missing' | 'tooBig' | 'damaged' };

const isMe = (p: { id?: string; name: string }) => p.id === 'p_me' || p.name === '나';

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    // A link cut short in a chat app can leave a length that is not valid base64.
    return null;
  }
}

async function readCapped(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function deflateRaw(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream !== 'function') return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream !== 'function') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await readCapped(stream, MAX_DECOMPRESSED_BYTES);
  } catch {
    return null;
  }
}

function compactPayload(play: PlayRecord, sharerName: string, catalogId: string) {
  const name = sharerName.trim().slice(0, MAX_NAME_LENGTH);
  return {
    v: SHARE_PAYLOAD_VERSION,
    by: name,
    gid: catalogId.trim().slice(0, MAX_CATALOG_ID_LENGTH),
    g: play.gameTitle.trim().slice(0, MAX_TEXT_LENGTH),
    d: play.date.trim().slice(0, 10),
    st: play.startTime.trim().slice(0, 5),
    et: play.endTime.trim().slice(0, 5),
    dm: Math.max(0, Math.min(24 * 60, play.durationMinutes || 0)),
    l: play.location.trim().slice(0, MAX_TEXT_LENGTH),
    t: play.isTeamPlay ? 1 : 0,
    x: play.hasExpansion ? play.expansionName.trim().slice(0, MAX_TEXT_LENGTH) : '',
    r: RESULTS.includes(play.myResult) ? play.myResult : '참여',
    n: play.review.trim().slice(0, MAX_NOTES_LENGTH),
    p: play.participants.slice(0, MAX_PARTICIPANTS).map((p) => ({
      n: (isMe(p) ? name : p.name).trim().slice(0, MAX_NAME_LENGTH),
      s: p.score,
      k: p.rank,
      w: p.isWinner ? 1 : 0,
      c: (p.characterOrFaction ?? '').trim().slice(0, MAX_FACTION_LENGTH),
      o: (p.notes ?? '').trim().slice(0, MAX_PARTICIPANT_NOTE_LENGTH)
    }))
  };
}

/** Compact, compressed, URL-safe payload. Empty when the play cannot be shared. */
export async function encodeSharePayload(play: PlayRecord, sharerName: string, catalogId = ''): Promise<string | null> {
  const payload = compactPayload(play, sharerName, catalogId);
  if (!payload.g || payload.p.length === 0 || payload.p.some((p) => !p.n)) return null;
  const json = JSON.stringify(payload);
  const compressed = await deflateRaw(json);
  const prefix = typeof CompressionStream === 'function' ? 'z.' : 'u.';
  const encoded = `${prefix}${toBase64Url(compressed)}`;
  return encoded.length <= MAX_ENCODED_LENGTH ? encoded : null;
}

function parseParticipants(raw: unknown): SharedPlayParticipant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_PARTICIPANTS)
    .map((p): SharedPlayParticipant | null => {
      if (typeof p !== 'object' || p === null) return null;
      const q = p as Record<string, unknown>;
      const name = clip(q.n, MAX_NAME_LENGTH);
      return name
        ? {
            name,
            score: numOrNull(q.s),
            rank: numOrNull(q.k),
            isWinner: q.w === 1,
            characterOrFaction: clip(q.c, MAX_FACTION_LENGTH),
            notes: clip(q.o, MAX_PARTICIPANT_NOTE_LENGTH)
          }
        : null;
    })
    .filter((p): p is SharedPlayParticipant => p !== null);
}

function parsePayload(raw: unknown): SharedPlayPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== SHARE_PAYLOAD_VERSION) return null;
  const participants = parseParticipants(o.p);
  const gameTitle = clip(o.g, MAX_TEXT_LENGTH);
  if (!gameTitle || participants.length === 0) return null;
  return {
    sharedBy: clip(o.by, MAX_NAME_LENGTH),
    catalogId: clip(o.gid, MAX_CATALOG_ID_LENGTH),
    gameTitle,
    date: clip(o.d, 10),
    startTime: clip(o.st, 5),
    endTime: clip(o.et, 5),
    durationMinutes: Math.max(0, Math.min(24 * 60, numOrNull(o.dm) ?? 0)),
    location: clip(o.l, MAX_TEXT_LENGTH),
    isTeamPlay: o.t === 1,
    expansionName: clip(o.x, MAX_TEXT_LENGTH),
    sharerResult: RESULTS.includes(o.r as MyGameResult) ? (o.r as MyGameResult) : '참여',
    notes: clip(o.n, MAX_NOTES_LENGTH),
    participants
  };
}

/** Untrusted input: size, alphabet, inflate bomb, types and extra fields are all rejected or dropped. */
export async function decodeSharePayload(encoded: string | null | undefined): Promise<ShareDecodeResult> {
  if (!encoded) return { ok: false, reason: 'missing' };
  if (encoded.length > MAX_ENCODED_LENGTH) return { ok: false, reason: 'tooBig' };

  const compressed = encoded.startsWith('z.');
  const plain = encoded.startsWith('u.');
  if (!compressed && !plain) return { ok: false, reason: 'damaged' };
  const body = encoded.slice(2);
  if (!body) return { ok: false, reason: 'damaged' };

  const bytes = fromBase64Url(body);
  if (!bytes) return { ok: false, reason: 'damaged' };

  const jsonBytes = compressed ? await inflateRaw(bytes) : bytes;
  if (!jsonBytes) return { ok: false, reason: 'damaged' };

  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(jsonBytes));
  } catch {
    return { ok: false, reason: 'damaged' };
  }
  const play = parsePayload(raw);
  return play ? { ok: true, play } : { ok: false, reason: 'damaged' };
}
