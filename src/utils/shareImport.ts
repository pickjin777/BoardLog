import type { MyGameResult } from '../types';
import { playDedupKey } from './backupImport';
import type { SharedPlayPayload } from './sharePayload';

const namesEqual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Unique seat matching the recipient's display name, or null when it is ambiguous. */
export function matchingSeat(shared: SharedPlayPayload, recipientName: string): number | null {
  const name = recipientName.trim();
  if (!name) return null;
  const hits = shared.participants.map((p, i) => (namesEqual(p.name, name) ? i : -1)).filter((i) => i >= 0);
  return hits.length === 1 ? hits[0] : null;
}

export function resultForSeat(shared: SharedPlayPayload, myIndex: number | null): MyGameResult {
  if (myIndex === null) {
    if (shared.participants.some((p) => p.isWinner)) return '참여';
    return shared.sharerResult === '무승부' ? '무승부' : '참여';
  }
  const me = shared.participants[myIndex];
  if (me?.isWinner) return '승리';
  if (shared.participants.some((p) => p.isWinner)) return '패배';
  return shared.sharerResult === '무승부' ? '무승부' : '참여';
}

/**
 * One-click import keeps every shared name. When the recipient's name matches one seat,
 * that row becomes '나' so the log still reads from their side.
 */
export function toOneClickRecord(shared: SharedPlayPayload, recipientName: string) {
  const myIndex = matchingSeat(shared, recipientName);
  const participants = shared.participants.map((p, i) => ({
    id: i === myIndex ? 'p_me' : `p_${i}`,
    name: i === myIndex ? '나' : p.name,
    score: p.score,
    rank: p.rank,
    isWinner: p.isWinner,
    characterOrFaction: p.characterOrFaction,
    notes: p.notes
  }));
  return {
    gameId: null,
    gameTitle: shared.gameTitle,
    gameImageUrl: '',
    date: shared.date,
    startTime: shared.startTime,
    endTime: shared.endTime,
    durationMinutes: shared.durationMinutes,
    location: shared.location,
    participants,
    myResult: resultForSeat(shared, myIndex),
    isTeamPlay: shared.isTeamPlay,
    hasExpansion: Boolean(shared.expansionName),
    expansionName: shared.expansionName,
    rating: 0,
    review: shared.notes,
    photos: []
  };
}

export function alreadyImported(
  shared: SharedPlayPayload,
  existing: readonly {
    gameTitle: string;
    date: string;
    startTime: string;
    participants: readonly { name: string }[];
  }[],
  recipientName: string
): boolean {
  const incoming = toOneClickRecord(shared, recipientName);
  const key = playDedupKey({
    ...incoming,
    participants: incoming.participants
  });
  return existing.some(
    (play) =>
      playDedupKey({
        gameTitle: play.gameTitle,
        date: play.date,
        startTime: play.startTime,
        participants: play.participants.map((person, index) => ({
          id: `p_${index}`,
          name: person.name,
          score: null,
          rank: null,
          isWinner: false
        }))
      }) === key
  );
}
