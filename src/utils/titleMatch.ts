import type { SeedGame } from '../types';

/** Below this, a photographed title is treated as a game the seed list does not contain. */
export const MATCH_THRESHOLD = 0.72;

/**
 * Photographed titles carry spacing and punctuation that the seed list does not
 * ("테라포밍 마스" vs "테라포밍마스", "Catan!" vs "Catan"), so both sides are reduced
 * to letters and digits before comparison.
 */
export function normalizeTitle(raw: string): string {
  return raw
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i += 1) {
    const curr: number[] = [i + 1];
    for (let j = 0; j < b.length; j += 1) {
      curr[j + 1] = Math.min(prev[j + 1] + 1, curr[j] + 1, prev[j] + (a[i] === b[j] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - levenshtein(a, b) / longest;
}

export interface SeedMatch {
  game: SeedGame;
  score: number;
}

export interface TitleFields {
  title?: string;
  titleEn?: string;
  titleDe?: string;
  titleFr?: string;
  titleJa?: string;
  aliases?: readonly string[];
}

/** Korean title, English title, locale titles, and aliases. Blank fields are skipped. */
export function titleHaystack(game: TitleFields): string[] {
  return [game.title, game.titleEn, game.titleDe, game.titleFr, game.titleJa, ...(game.aliases ?? [])].filter(
    (name): name is string => typeof name === 'string' && name.trim().length > 0
  );
}

export function seedNames(game: TitleFields): string[] {
  return titleHaystack(game);
}

/** Case-insensitive substring match across every title field and alias. */
export function matchesAnyTitle(game: TitleFields, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return false;
  return titleHaystack(game).some((name) => name.toLowerCase().includes(query));
}

/** Search box match against every title field, aliases, and genre chips. */
export function seedMatchesQuery(game: SeedGame, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return false;
  return matchesAnyTitle(game, query) || game.genre.some((tag) => tag.toLowerCase().includes(query));
}

/**
 * A photographed English name is often the first word of titleEn ("Rummikub" on a box
 * whose list entry is "Rummikub Classic") or a name kept in aliases ("Spot It" for Dobble).
 * A whole-word hit scores just under an exact full-title hit, so the base game still wins
 * when the query is that game's own title.
 */
function scoreLabel(query: string, raw: string): number {
  const full = normalizeTitle(raw);
  if (full.length === 0) return 0;
  const direct = similarity(query, full);
  if (direct === 1) return 1;

  let score = direct;
  for (const part of raw.split(/[\s/,:()[\]]+/)) {
    const token = normalizeTitle(part);
    if (token.length < 4) continue;
    score = Math.max(score, token === query ? 0.99 : similarity(query, token));
  }
  return score;
}

/** Best seed-list entry for a photographed title, or null when nothing clears the threshold. */
export function findSeedMatch(rawTitle: string, seeds: SeedGame[]): SeedMatch | null {
  const query = normalizeTitle(rawTitle);
  if (!query) return null;
  // One-letter titles such as "뱅!" are real games. Fuzzy match would treat "뱅" as "뱅!" and also
  // as the start of a longer title, so a short query may only hit an exact normalized title.
  if (query.length < 2) {
    for (const game of seeds) {
      if (seedNames(game).some((name) => normalizeTitle(name) === query)) return { game, score: 1 };
    }
    return null;
  }

  let best: SeedMatch | null = null;
  for (const game of seeds) {
    let score = 0;
    for (const name of seedNames(game)) {
      score = Math.max(score, scoreLabel(query, name));
    }
    if (!best || score > best.score) best = { game, score };
  }

  return best && best.score >= MATCH_THRESHOLD ? best : null;
}
