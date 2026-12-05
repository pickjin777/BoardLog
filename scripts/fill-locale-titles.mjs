/**
 * Fills optional SeedGame titleDe / titleFr / titleJa from BoardGameGeek public alternate names.
 *
 * The XML API (xmlapi2) now answers 401 without a token. The public geekitems JSON
 * (https://api.geekdo.com/api/geekitems) still returns primaryname and alternatenames
 * for a thing id. Names do not carry a language code, so a field is written only when
 * the name is clearly German, French, or Japanese and clearly this game's short title.
 * Edition names, mixed-language names, and collisions with another game are left empty.
 *
 * Usage:
 *   node scripts/fill-locale-titles.mjs            # fetch missing ids, then write
 *   node scripts/fill-locale-titles.mjs --fetch    # cache only
 *   node scripts/fill-locale-titles.mjs --apply    # write from the cache
 *
 * Cache: /tmp/boardlog-bgg-names.json (not committed). Requests are spaced out.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const CACHE = '/tmp/boardlog-bgg-names.json';
const GAP_MS = 1200;
const FILES = ['src/data/seedGames.ts', 'src/data/seedGamesExtra.ts'];
const UA = 'BoardLogCatalog/1.0 (locale titles from public alternate names; noncommercial)';

const EDITION =
  /edition|erweiterung|ausgabe|big\s*box|expansion|promo|deluxe|anniversary|jubil[aä]um|édition|extension|sommerspa|weihnacht|拡張|スタンダード|記念|에디션|디럭스|기념/i;
const POLISH = /[ąćęłńśźżĄĆĘŁŃŚŹŻ]/;
const SPANISH = /[ñÑ¿¡]/;
const PORTUGUESE = /[ãõÃÕ]/;
const GERMAN_CHAR = /[äöüÄÖÜß]/;
const FRENCH_CHAR = /[œèêëùûîïœ«»ÈÊËÙÛÎÏ]/;
const OTHER_LANG = /[áíóúőűøåæñãõşșțğıİăâ]/;
const KANA = /[\u3040-\u30ff\u31f0-\u31ff]/;
const HANGUL = /[\uac00-\ud7a3]/;
const CYRILLIC = /[\u0400-\u04ff]/;
const HEBREW = /[\u0590-\u05ff]/;
const THAI = /[\u0e00-\u0e7f]/;
const HAN = /[\u4e00-\u9fff]/;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function norm(value) {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, '');
}

function tsString(value) {
  if (value.includes("'") && !value.includes('"') && !value.includes('\n')) {
    return `"${value.replace(/\\/g, '\\\\')}"`;
  }
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function loadCache() {
  if (!existsSync(CACHE)) return {};
  return JSON.parse(readFileSync(CACHE, 'utf8'));
}

function saveCache(cache) {
  writeFileSync(CACHE, JSON.stringify(cache));
}

function bggIdsIn(text) {
  return [...text.matchAll(/bggId:\s*(\d+)/g)].map((match) => Number(match[1]));
}

async function fetchNames(id) {
  const url = `https://api.geekdo.com/api/geekitems?objecttype=thing&objectid=${id}`;
  let wait = GAP_MS;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (response.status === 429 || response.status === 503) {
      await sleep(wait);
      wait *= 2;
      continue;
    }
    if (!response.ok) {
      return { id, error: response.status, primary: '', alternates: [] };
    }
    const body = await response.json();
    const item = body.item ?? {};
    const primary = item.primaryname?.name ?? item.name ?? '';
    const alternates = Array.isArray(item.alternatenames)
      ? item.alternatenames
          .filter((entry) => entry && entry.secondaryname !== true && typeof entry.name === 'string')
          .map((entry) => entry.name.trim())
          .filter(Boolean)
      : [];
    return { id, error: 0, primary, alternates };
  }
  return { id, error: 429, primary: '', alternates: [] };
}

async function fetchMissing(ids) {
  const cache = loadCache();
  let done = 0;
  for (const id of ids) {
    if (cache[id] && cache[id].error === 0) continue;
    const row = await fetchNames(id);
    cache[id] = { primary: row.primary, alternates: row.alternates, error: row.error };
    done += 1;
    if (done % 25 === 0) {
      saveCache(cache);
      console.log(`fetched ${done} (latest ${id}, cached ${Object.keys(cache).length})`);
    }
    await sleep(GAP_MS);
  }
  saveCache(cache);
  console.log(`fetch complete, cache ${Object.keys(cache).length}`);
}

function isEdition(name) {
  if (EDITION.test(name)) return true;
  if (name.includes(':') || name.includes('：') || name.includes(' / ') || name.includes('...') || name.includes('('))
    return true;
  if (/gratisspiel|schule/i.test(name)) return true;
  if ([...name].length > 42) return true;
  return false;
}

function blockedScript(name) {
  return HANGUL.test(name) || CYRILLIC.test(name) || HEBREW.test(name) || THAI.test(name);
}

function germanClear(name) {
  if (blockedScript(name) || KANA.test(name) || HAN.test(name) || OTHER_LANG.test(name)) return false;
  if (FRENCH_CHAR.test(name) || SPANISH.test(name) || PORTUGUESE.test(name) || POLISH.test(name)) return false;
  // ü alone is also Turkish, Hungarian, and Estonian. "die" alone is also Dutch.
  if (/ß/.test(name)) return true;
  if (/sch/i.test(name) && GERMAN_CHAR.test(name)) return true;
  const cue = /\b(von|für|und|spiel|zug|siedler|händler|dorf|schloss|insel|karte|karten)\b/i;
  if (cue.test(name)) return true;
  return GERMAN_CHAR.test(name) && /\b(der|die|das|ein|eine)\b/i.test(name);
}

function frenchClear(name) {
  if (blockedScript(name) || KANA.test(name) || HAN.test(name) || OTHER_LANG.test(name)) return false;
  if (GERMAN_CHAR.test(name) || SPANISH.test(name) || PORTUGUESE.test(name) || POLISH.test(name)) return false;
  if (/\sy\s/i.test(name) || /\bvan\b/i.test(name)) return false;
  // è/ê/œ are French. é, ç, and l' also appear in Portuguese, Spanish, and Italian.
  if (FRENCH_CHAR.test(name)) return true;
  if (/\b(les|une)\b/i.test(name)) return true;
  if (/[àâ]/i.test(name) && /\b(la|le|les|de|du|des|d')\b/i.test(name)) return true;
  return false;
}

function japaneseClear(name) {
  if (blockedScript(name)) return false;
  if (!KANA.test(name)) return false;
  // A Latin letter mixed into kana is a romanization note, not a Japanese title.
  if (/[A-Za-z]/.test(name)) return false;
  return true;
}

function similarity(a, b) {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let row = prev;
  for (let i = 0; i < a.length; i += 1) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j += 1) {
      next[j + 1] = Math.min(row[j + 1] + 1, next[j] + 1, row[j] + (a[i] === b[j] ? 0 : 1));
    }
    row = next;
  }
  return 1 - row[b.length] / longest;
}

function pick(candidates, ownNorms) {
  const cleaned = [];
  for (const name of candidates) {
    const trimmed = name.trim();
    if (!trimmed || isEdition(trimmed)) continue;
    if (ownNorms.has(norm(trimmed))) continue;
    if (!cleaned.includes(trimmed)) cleaned.push(trimmed);
  }
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];
  const shortest = [...cleaned].sort((a, b) => [...a].length - [...b].length)[0];
  if (cleaned.every((name) => name.includes(shortest))) return shortest;
  const keys = cleaned.map(norm);
  const close = keys.every((a) => keys.every((b) => similarity(a, b) >= 0.72 || a.includes(b) || b.includes(a)));
  return close ? shortest : '';
}

function readGames(text) {
  const games = [];
  const re = /bggId:\s*(\d+)/g;
  for (const match of text.matchAll(re)) {
    const id = Number(match[1]);
    const start = text.lastIndexOf('\n  {', match.index);
    const end = text.indexOf('\n  }', match.index);
    if (start < 0 || end < 0) continue;
    const block = text.slice(start, end);
    const title = block.match(/\btitle:\s*'((?:\\'|[^'])*)'/)?.[1] ?? '';
    const titleEn = block.match(/\btitleEn:\s*'((?:\\'|[^'])*)'/)?.[1] ?? '';
    games.push({ id, title, titleEn, start, end });
  }
  return games;
}

function chooseFor(game, record, taken) {
  const own = new Set([norm(game.title), norm(game.titleEn)].filter(Boolean));
  const names = record?.alternates ?? [];
  const chosen = {
    titleDe: pick(names.filter(germanClear), own),
    titleFr: pick(names.filter(frenchClear), own),
    titleJa: pick(names.filter(japaneseClear), own)
  };
  for (const field of ['titleDe', 'titleFr', 'titleJa']) {
    const value = chosen[field];
    if (!value) continue;
    const key = norm(value);
    if (!key || taken.has(key)) {
      chosen[field] = '';
      continue;
    }
    taken.add(key);
  }
  return chosen;
}

function ownedNorms(text) {
  const owner = new Map();
  for (const game of readGames(text)) {
    const claim = (value) => {
      const key = norm(value);
      if (key.length < 2) return;
      if (!owner.has(key)) owner.set(key, game.id);
    };
    claim(game.title);
    claim(game.titleEn);
    const block = text.slice(game.start, game.end);
    for (const list of block.matchAll(/aliases:\s*\[([\s\S]*?)\]/g)) {
      for (const alias of list[1].matchAll(/'((?:\\'|[^'])*)'/g)) claim(alias[1]);
    }
  }
  return owner;
}

function apply() {
  const cache = loadCache();
  const texts = Object.fromEntries(FILES.map((file) => [file, readFileSync(file, 'utf8')]));
  const owner = new Map();
  for (const file of FILES) {
    for (const [key, id] of ownedNorms(texts[file])) {
      if (!owner.has(key)) owner.set(key, id);
    }
  }

  const stats = { titleDe: 0, titleFr: 0, titleJa: 0, games: 0, missing: 0 };
  for (const file of FILES) {
    let text = texts[file];
    const games = readGames(text).sort((a, b) => b.start - a.start);
    for (const game of games) {
      stats.games += 1;
      const record = cache[game.id];
      if (!record || record.error) {
        stats.missing += 1;
        continue;
      }
      const chosen = chooseFor(game, record, new Set());
      for (const field of ['titleDe', 'titleFr', 'titleJa']) {
        const key = norm(chosen[field]);
        const other = owner.get(key);
        if (!chosen[field] || (other !== undefined && other !== game.id)) {
          chosen[field] = '';
          continue;
        }
        owner.set(key, game.id);
        stats[field] += 1;
      }
      const lines = ['titleDe', 'titleFr', 'titleJa']
        .filter((field) => chosen[field])
        .map((field) => `    ${field}: ${tsString(chosen[field])},`);
      if (lines.length === 0) continue;
      const titleEnAt = text.indexOf('\n    titleEn:', game.start);
      if (titleEnAt < 0 || titleEnAt > game.end) continue;
      const lineEnd = text.indexOf('\n', titleEnAt + 1);
      text = `${text.slice(0, lineEnd)}\n${lines.join('\n')}${text.slice(lineEnd)}`;
    }
    texts[file] = text;
    writeFileSync(file, text);
  }
  console.log(JSON.stringify(stats));
}

const ids = [...new Set(FILES.flatMap((file) => bggIdsIn(readFileSync(file, 'utf8'))))];
const mode = process.argv[2] ?? '--all';
if (mode === '--apply') {
  apply();
} else if (mode === '--fetch') {
  await fetchMissing(ids);
} else {
  await fetchMissing(ids);
  apply();
}
