import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import rejected from '../../data/research/wikimedia-covers-rejected.json';
import { SEED_GAMES } from './seedGames';
import { WIKIMEDIA_COVERS, commonsImageIssues } from '../utils/wikimediaCovers';

const ROOT = join(import.meta.dirname, '../..');
const BANNED = /unsplash\.com|images\.unsplash/i;

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'dist-ga' || name === 'android') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      sourceFiles(path, found);
      continue;
    }
    if (/\.(ts|tsx|css|html|json|xml)$/.test(name) && !name.endsWith('.test.ts')) found.push(path);
  }
  return found;
}

describe('seed covers', () => {
  it('uses only the verified Commons covers and the catalog image guard', () => {
    expect(WIKIMEDIA_COVERS).toHaveLength(209);
    expect(SEED_GAMES).toHaveLength(969);
    const byId = new Map(SEED_GAMES.map((game) => [game.id, game]));
    expect(byId.size).toBe(969);
    const covered = new Set<string>();
    for (const cover of WIKIMEDIA_COVERS) {
      const game = byId.get(cover.id);
      expect(game, cover.id).toBeTruthy();
      expect(game?.title, cover.id).toBe(cover.title);
      expect(game?.imageUrl, cover.id).toBe(cover.image_url);
      expect(game?.imageSource, cover.id).toBe(cover.image_source);
      expect(game?.imageLicense, cover.id).toBe(cover.image_license);
      expect(game?.imageCredit, cover.id).toBe(cover.image_credit);
      covered.add(cover.id);
    }
    const excluded = [...rejected.rejected.map((row) => row.id), ...rejected.review_needed.map((row) => row.id)];
    expect(excluded).toEqual(['seed-180', 'seed-802', 'seed-947', 'seed-714']);
    let withImage = 0;
    for (const game of SEED_GAMES) {
      const fields = {
        imageUrl: game.imageUrl,
        imageSource: game.imageSource ?? '',
        imageLicense: game.imageLicense ?? '',
        imageCredit: game.imageCredit ?? ''
      };
      expect(commonsImageIssues(fields), game.id).toEqual([]);
      if (game.imageUrl) {
        withImage += 1;
        expect(covered.has(game.id), game.id).toBe(true);
      }
    }
    expect(withImage).toBe(209);
    for (const id of excluded) expect(byId.get(id)?.imageUrl, id).toBe('');
  });

  it('has no Unsplash or other external image host in the app source', () => {
    const hits: string[] = [];
    const imageUrl = /https?:\/\/[^'"\s)]+\.(?:jpg|jpeg|png|webp)/gi;
    for (const path of sourceFiles(join(ROOT, 'src'))) {
      const text = readFileSync(path, 'utf8');
      if (BANNED.test(text)) hits.push(path.replace(`${ROOT}/`, ''));
      for (const match of text.match(imageUrl) ?? []) {
        if (!/^https:\/\/(?:upload\.wikimedia\.org|commons\.wikimedia\.org)\//i.test(match)) {
          hits.push(path.replace(`${ROOT}/`, ''));
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
