import type { SeedGame } from '../types';
import rawOverlay from './catalogOverlay.json';
import { SEED_GAMES } from './seedGames';
import { applyCatalogOverlay, readCatalogFile, type CatalogEntry } from '../utils/catalogDraft';

const bundled = readCatalogFile(rawOverlay);
const entries: CatalogEntry[] = bundled.ok ? bundled.file.games : [];
let remote: CatalogEntry[] = [];
let snapshot: SeedGame[] = SEED_GAMES;
const listeners = new Set<() => void>();

function mergedEntries(): CatalogEntry[] {
  const map = new Map<string, CatalogEntry>();
  for (const entry of entries) map.set(entry.id, entry);
  for (const entry of remote) map.set(entry.id, entry);
  return [...map.values()];
}

function publish(): void {
  const next = applyCatalogOverlay(SEED_GAMES, mergedEntries());
  if (next === snapshot) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

if (entries.length > 0) publish();

export function catalogGames(): SeedGame[] {
  return snapshot;
}

export function subscribeCatalog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Live rows override the committed file by id. A failed fetch leaves the file in place. */
export function replaceRemoteCatalog(next: readonly CatalogEntry[]): void {
  remote = [...next];
  publish();
}
