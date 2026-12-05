import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEED_GAMES } from './seedGames';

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
  const ALLOWED_IMAGE = /^https:\/\/upload\.wikimedia\.org\//i;
  const ALLOWED_LICENSE = /^(CC0|CC BY|CC BY-SA|Public domain)/i;

  it('allows only an empty cover or a Commons image with a recorded license', () => {
    expect(SEED_GAMES.length).toBeGreaterThan(0);
    for (const game of SEED_GAMES) {
      if (!game.imageUrl) {
        expect(game.imageLicense ?? '', game.title).toBe('');
        expect(game.imageCredit ?? '', game.title).toBe('');
        continue;
      }
      expect(game.imageUrl, game.title).toMatch(ALLOWED_IMAGE);
      expect(game.imageLicense ?? '', game.title).toMatch(ALLOWED_LICENSE);
      expect(game.imageCredit ?? '', game.title).not.toBe('');
      expect(game.imageSource ?? '', game.title).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    }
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
