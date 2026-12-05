type Tree = Record<string, unknown>;

/** One JSON file per language. Adding French or Japanese is a new file in this folder. */
const localeFiles = import.meta.glob('./locales/*.json', { eager: true, import: 'default' }) as Record<string, Tree>;

export interface LocaleMeta {
  code: string;
  draft: boolean;
  note: string;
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

for (const [path, raw] of Object.entries(localeFiles)) {
  const code = /([a-z]{2})\.json$/.exec(path)?.[1];
  if (!code) continue;
  const unpacked = unpack(raw);
  catalogs[code] = unpacked.messages;
  localeMeta.push({ code, draft: unpacked.draft, note: unpacked.note });
}

localeMeta.sort((a, b) => a.code.localeCompare(b.code));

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
