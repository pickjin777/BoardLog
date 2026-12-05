import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

type TitleField = 'titleDe' | 'titleFr' | 'titleJa';
type TitleMaps = Record<TitleField, Record<string, string>>;

const FIELDS: TitleField[] = ['titleDe', 'titleFr', 'titleJa'];
const VIRTUAL = 'virtual:boardlog-titles-';

const LINE = /^ {4}(titleDe|titleFr|titleJa): ('(?:\\'|[^'])*'|"(?:\\"|[^"])*"),\n/gm;

function unescapeLiteral(literal: string): string {
  const body = literal.slice(1, -1);
  if (literal.startsWith("'")) return body.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
  return body.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

/** Pull locale titles out of a seed module. The objects keep title, titleEn, and aliases. */
export function extractLocaleTitles(source: string): { code: string; maps: TitleMaps } {
  const maps: TitleMaps = { titleDe: {}, titleFr: {}, titleJa: {} };
  const code = source.replace(/\n {2}\{[\s\S]*?\n {2}\}/g, (block) => {
    const id = /id: '([^']+)'/.exec(block)?.[1];
    if (!id) return block;
    return block.replace(LINE, (_, field: TitleField, literal: string) => {
      maps[field][id] = unescapeLiteral(literal);
      return '';
    });
  });
  return { code, maps };
}

/**
 * Production build only: locale titles leave the main catalog chunk.
 * Dev and unit tests keep the fields on the objects, so search tests stay synchronous.
 * The app puts the titles back before the first paint.
 */
export function localeTitlePlugin(): Plugin {
  const maps: TitleMaps = { titleDe: {}, titleFr: {}, titleJa: {} };
  let strip = false;

  return {
    name: 'boardlog-locale-titles',
    enforce: 'pre',
    configResolved(config) {
      strip = config.command === 'build' && config.mode !== 'test';
    },
    buildStart() {
      if (!strip) return;
      for (const file of ['src/data/seedGames.ts', 'src/data/seedGamesExtra.ts']) {
        const extracted = extractLocaleTitles(readFileSync(file, 'utf8'));
        for (const field of FIELDS) Object.assign(maps[field], extracted.maps[field]);
      }
    },
    transform(code, id) {
      if (!strip) return null;
      if (!id.endsWith('/src/data/seedGames.ts') && !id.endsWith('/src/data/seedGamesExtra.ts')) return null;
      const extracted = extractLocaleTitles(code);
      return { code: extracted.code, map: null };
    },
    resolveId(source) {
      if (source.startsWith(VIRTUAL)) return `\0${source}`;
      return null;
    },
    load(id) {
      if (!id.startsWith(`\0${VIRTUAL}`)) return null;
      const field = id.slice(`\0${VIRTUAL}`.length) as TitleField;
      const data = strip ? (maps[field] ?? {}) : {};
      return `export default ${JSON.stringify(data)}`;
    }
  };
}
