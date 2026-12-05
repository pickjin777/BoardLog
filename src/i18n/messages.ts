type Tree = Record<string, unknown>;

export interface LocaleMeta {
  code: string;
  draft: boolean;
  note: string;
}

/**
 * Korean is the fallback and is part of the first script.
 * Every other locale file is its own chunk, loaded when that language is the
 * device language or the person picks it. Adding French or Japanese is one new file here.
 */
const koEager = import.meta.glob('./locales/ko.json', { eager: true, import: 'default' }) as Record<string, Tree>;
const loaders = import.meta.glob(['./locales/*.json', '!./locales/ko.json']) as Record<
  string,
  () => Promise<{ default: Tree }>
>;

/** Shown on the language list before that file has been downloaded. The file's `_draft` replaces this. */
const DRAFT_BEFORE_LOAD = new Set(['de']);

function codeFromPath(path: string): string | undefined {
  return /([a-z]{2})\.json$/.exec(path)?.[1];
}

function unpack(raw: Tree): { draft: boolean; note: string; messages: Tree } {
  const draft = raw._draft === true;
  const note = typeof raw._note === 'string' ? raw._note : '';
  const messages: Tree = { ...raw };
  delete messages._draft;
  delete messages._note;
  return { draft, note, messages };
}

export const localeMeta: LocaleMeta[] = [];
export const catalogs: Record<string, Tree> = {};

function register(code: string, raw: Tree): void {
  const unpacked = unpack(raw);
  catalogs[code] = unpacked.messages;
  const existing = localeMeta.find((locale) => locale.code === code);
  if (existing) {
    existing.draft = unpacked.draft;
    existing.note = unpacked.note;
    return;
  }
  localeMeta.push({ code, draft: unpacked.draft, note: unpacked.note });
}

const koCatalog = Object.values(koEager)[0];
if (!koCatalog) throw new Error('Korean locale file is missing');
register('ko', koCatalog);

for (const path of Object.keys(loaders)) {
  const code = codeFromPath(path);
  if (!code || catalogs[code]) continue;
  localeMeta.push({ code, draft: DRAFT_BEFORE_LOAD.has(code), note: '' });
}

localeMeta.sort((a, b) => a.code.localeCompare(b.code));

export function availableLocaleCodes(): string[] {
  return localeMeta.map((locale) => locale.code);
}

/** Downloads one locale chunk. Korean is already present. A missing file returns false. */
export async function loadLocale(code: string): Promise<boolean> {
  if (catalogs[code]) return true;
  const loader = loaders[`./locales/${code}.json`];
  if (!loader) return false;
  try {
    const loaded = await loader();
    register(code, loaded.default);
    return true;
  } catch {
    return false;
  }
}

export function lookup(locale: string, key: string): string | undefined {
  const base = locale.toLowerCase().split('-')[0];
  let node: unknown = catalogs[base] ?? catalogs.ko;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Tree)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export function fill(template: string, vars?: Record<string, unknown>): string {
  if (!vars) return template;
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => {
    const value = vars[name];
    return value === undefined || value === null ? '' : String(value);
  });
}

/** Active locale, then Korean, then the key itself. */
export function message(locale: string, key: string, vars?: Record<string, unknown>): string {
  const template = lookup(locale, key) ?? lookup('ko', key) ?? key;
  return fill(template, vars);
}
