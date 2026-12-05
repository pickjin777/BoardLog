import { useSyncExternalStore } from 'react';
import { catalogGames, subscribeCatalog } from './activeCatalog';
import type { SeedGame } from '../types';

export function useCatalogGames(): SeedGame[] {
  return useSyncExternalStore(subscribeCatalog, catalogGames, catalogGames);
}
