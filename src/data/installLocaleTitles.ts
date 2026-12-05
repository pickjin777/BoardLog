import { SEED_GAMES } from './seedGames';

type TitleField = 'titleDe' | 'titleFr' | 'titleJa';

function apply(map: Record<string, string>, field: TitleField): void {
  const byId = new Map(SEED_GAMES.map((game) => [game.id, game]));
  for (const [id, title] of Object.entries(map)) {
    const game = byId.get(id);
    if (game && title) game[field] = title;
  }
}

/**
 * In the production build the locale titles are separate chunks, so the main
 * script stays smaller. They are written back onto the same objects search reads.
 * Dev and unit tests already have the fields on the objects.
 */
export async function installLocaleTitles(): Promise<void> {
  if (!import.meta.env.PROD) return;
  try {
    const [de, fr, ja] = await Promise.all([
      import('virtual:boardlog-titles-titleDe'),
      import('virtual:boardlog-titles-titleFr'),
      import('virtual:boardlog-titles-titleJa')
    ]);
    apply(de.default, 'titleDe');
    apply(fr.default, 'titleFr');
    apply(ja.default, 'titleJa');
  } catch {
    // A missing chunk leaves the English and Korean titles, which search already uses.
  }
}
