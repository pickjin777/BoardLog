import { matchesAnyTitle } from './titleMatch';
import type { SharePlayerPreset } from './shareGameFilter';

function text(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export type GamePlayerFilter = SharePlayerPreset;
export type PlayPlayerFilter = 'all' | 'solo' | 'two' | 'group' | 'party';

export interface GameQuery {
  query: string;
  ownership: string;
  tag: string | null;
  genre?: string | null;
  players?: GamePlayerFilter;
  location?: string | null;
}

/** Search that stays up when an older row is missing a string or a list. */
export function gameMatchesFilters(
  game: {
    title?: unknown;
    titleEn?: unknown;
    titleDe?: unknown;
    titleFr?: unknown;
    titleJa?: unknown;
    aliases?: unknown;
    publisher?: unknown;
    storageLocation?: unknown;
    genre?: unknown;
    tags?: unknown;
    ownershipStatus?: unknown;
    minPlayers?: unknown;
    maxPlayers?: unknown;
  },
  input: GameQuery
): boolean {
  const query = input.query.trim().toLowerCase();
  const matchesSearch =
    query.length === 0 ||
    matchesAnyTitle(
      {
        title: asString(game.title),
        titleEn: asString(game.titleEn),
        titleDe: asString(game.titleDe),
        titleFr: asString(game.titleFr),
        titleJa: asString(game.titleJa),
        aliases: list(game.aliases).filter((name): name is string => typeof name === 'string')
      },
      query
    ) ||
    text(game.publisher).includes(query) ||
    text(game.storageLocation).includes(query) ||
    list(game.genre).some((tag) => text(tag).includes(query));
  const matchesOwnership = input.ownership === '전체' || game.ownershipStatus === input.ownership;
  const matchesTag = input.tag === null || list(game.tags).includes(input.tag);
  const genre = input.genre ?? null;
  const matchesGenre = genre === null || list(game.genre).includes(genre);
  const minPlayers = typeof game.minPlayers === 'number' ? game.minPlayers : 0;
  const maxPlayers = typeof game.maxPlayers === 'number' ? game.maxPlayers : 0;
  const players = input.players ?? 'all';
  const matchesPlayers =
    players === 'all' ||
    (players === 'under4' && minPlayers <= 4) ||
    (players === 'twoPlayers' && minPlayers <= 2 && maxPlayers >= 2) ||
    (players === 'party5Plus' && maxPlayers >= 5);
  const location = input.location ?? null;
  const matchesLocation = location === null || asString(game.storageLocation) === location;
  return matchesSearch && matchesOwnership && matchesTag && matchesGenre && matchesPlayers && matchesLocation;
}

export interface PlayQuery {
  query: string;
  result: string;
  date: string | null;
  location?: string | null;
  players?: PlayPlayerFilter;
}

function playTableSize(participants: unknown): number {
  return list(participants).length;
}

export function playMatchesFilters(
  play: {
    gameTitle?: unknown;
    location?: unknown;
    participants?: unknown;
    myResult?: unknown;
    date?: unknown;
  },
  input: PlayQuery
): boolean {
  const query = input.query.trim().toLowerCase();
  const matchesSearch =
    query.length === 0 ||
    text(play.gameTitle).includes(query) ||
    text(play.location).includes(query) ||
    list(play.participants).some((person) => text((person as { name?: unknown } | null)?.name).includes(query));
  const matchesResult = input.result === '전체' || play.myResult === input.result;
  const matchesDate = input.date === null || play.date === input.date;
  const location = input.location ?? null;
  const matchesLocation = location === null || asString(play.location) === location;
  const size = playTableSize(play.participants);
  const players = input.players ?? 'all';
  const matchesPlayers =
    players === 'all' ||
    (players === 'solo' && size <= 1) ||
    (players === 'two' && size === 2) ||
    (players === 'group' && size >= 3 && size <= 4) ||
    (players === 'party' && size >= 5);
  return matchesSearch && matchesResult && matchesDate && matchesLocation && matchesPlayers;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim() !== ''))].sort((a, b) => a.localeCompare(b, 'ko'));
}

export function uniqueGameGenres(games: readonly { genre?: unknown }[]): string[] {
  return uniqueSorted(
    games.flatMap((game) => list(game.genre).filter((item): item is string => typeof item === 'string'))
  );
}

export function uniqueGameLocations(games: readonly { storageLocation?: unknown }[]): string[] {
  return uniqueSorted(games.map((game) => asString(game.storageLocation)));
}

export function uniquePlayLocations(plays: readonly { location?: unknown }[]): string[] {
  return uniqueSorted(plays.map((play) => asString(play.location)));
}

export function uniqueGameTags(games: readonly { tags?: unknown }[]): string[] {
  return uniqueSorted(
    games.flatMap((game) => list(game.tags).filter((item): item is string => typeof item === 'string'))
  );
}
