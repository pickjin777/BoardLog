import type { SeedGame } from '../types';
import { normalizeTitle } from './titleMatch';

/**
 * Catalog additions and hides. A Korean title is allowed only when a Korean
 * edition name is on record. Otherwise the title is the English name.
 * Images are Wikimedia Commons and CC or public domain only.
 */

export const CATALOG_FORMAT = 'boardlog-catalog';
export const CATALOG_VERSION = 1;
export const MAX_CATALOG_ENTRIES = 500;
export const IMAGE_LICENSES = ['CC0', 'CC-BY', 'CC-BY-SA', 'PD'] as const;

export type ImageLicense = (typeof IMAGE_LICENSES)[number];
export type TitleMode = 'ko' | 'en';

export interface CatalogEntry {
  id: string;
  titleMode: TitleMode;
  title: string;
  titleEn: string;
  aliases: string[];
  minPlayers: number | null;
  maxPlayers: number | null;
  playTime: number | null;
  weight: number | null;
  tags: string[];
  imageUrl: string;
  imageSource: string;
  imageLicense: ImageLicense | '';
  imageCredit: string;
  hidden: boolean;
}

export interface CatalogFile {
  format: typeof CATALOG_FORMAT;
  version: typeof CATALOG_VERSION;
  games: CatalogEntry[];
}

export interface CatalogIssue {
  entryId: string;
  field: string;
  message: string;
}

export interface SeedLabel {
  id: string;
  labels: readonly string[];
}

export type CatalogRead =
  | { ok: true; file: CatalogFile; issues: CatalogIssue[] }
  | { ok: false; reason: 'corrupt' | 'over-limit' };

const HANGUL = /[가-힣]/u;
const LATIN = /[A-Za-z]/;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

const LICENSE_ALIASES: Record<string, ImageLicense> = {
  CC0: 'CC0',
  PD: 'PD',
  'CC-BY': 'CC-BY',
  'CC BY': 'CC-BY',
  CCBY: 'CC-BY',
  'CC-BY-SA': 'CC-BY-SA',
  'CC BY-SA': 'CC-BY-SA',
  'CC BY SA': 'CC-BY-SA'
};

/**
 * PostgREST `in` filters are one string. Only a catalog id may be interpolated.
 * An empty list deletes every row, which is how an empty publish clears the table.
 * Returns null when any id could change the filter's meaning.
 */
export function catalogDeleteFilter(ids: readonly string[]): string | null {
  if (ids.length === 0) return 'id=not.is.null';
  for (const id of ids) {
    if (!ID_RE.test(id)) return null;
  }
  return `id=not.in.(${ids.join(',')})`;
}

export function newCatalogId(): string {
  const raw = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `cat-${raw}`;
}

export function blankCatalogEntry(id: string, titleMode: TitleMode): CatalogEntry {
  return {
    id,
    titleMode,
    title: '',
    titleEn: '',
    aliases: [],
    minPlayers: null,
    maxPlayers: null,
    playTime: null,
    weight: null,
    tags: [],
    imageUrl: '',
    imageSource: '',
    imageLicense: '',
    imageCredit: '',
    hidden: false
  };
}

export function normalizeImageLicense(value: unknown): ImageLicense | '' {
  if (typeof value !== 'string') return '';
  const key = value.trim().toUpperCase().replace(/\s+/g, ' ');
  return LICENSE_ALIASES[key] ?? '';
}

function stringList(value: unknown, maxItems: number): string[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length > maxItems) return null;
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return null;
    items.push(item.trim());
  }
  return items;
}

function optionalCount(value: unknown): number | null | undefined {
  if (value == null || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return value;
}

function entryFromUnknown(value: unknown): CatalogEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.titleEn !== 'string') return null;
  if (row.titleMode !== 'ko' && row.titleMode !== 'en') return null;
  const aliases = stringList(row.aliases ?? [], 8);
  const tags = stringList(row.tags ?? [], 8);
  if (!aliases || !tags) return null;
  const minPlayers = optionalCount(row.minPlayers);
  const maxPlayers = optionalCount(row.maxPlayers);
  const playTime = optionalCount(row.playTime);
  const weight = optionalCount(row.weight);
  if (minPlayers === undefined || maxPlayers === undefined || playTime === undefined || weight === undefined) {
    return null;
  }
  if (typeof row.imageUrl !== 'string' || typeof row.imageSource !== 'string' || typeof row.imageCredit !== 'string') {
    return null;
  }
  if (typeof row.hidden !== 'boolean') return null;
  const imageLicense = normalizeImageLicense(row.imageLicense);
  if (typeof row.imageLicense === 'string' && row.imageLicense.trim() !== '' && imageLicense === '') return null;
  return {
    id: row.id.trim(),
    titleMode: row.titleMode,
    title: row.title.trim(),
    titleEn: row.titleEn.trim(),
    aliases,
    minPlayers,
    maxPlayers,
    playTime,
    weight,
    tags,
    imageUrl: row.imageUrl.trim(),
    imageSource: row.imageSource.trim(),
    imageLicense,
    imageCredit: row.imageCredit.trim(),
    hidden: row.hidden
  };
}

export function readCatalogFile(input: unknown, seeds: readonly SeedLabel[] = []): CatalogRead {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, reason: 'corrupt' };
  const row = input as Record<string, unknown>;
  if (row.format !== CATALOG_FORMAT || row.version !== CATALOG_VERSION || !Array.isArray(row.games)) {
    return { ok: false, reason: 'corrupt' };
  }
  if (row.games.length > MAX_CATALOG_ENTRIES) return { ok: false, reason: 'over-limit' };
  const games: CatalogEntry[] = [];
  const issues: CatalogIssue[] = [];
  for (const item of row.games) {
    const entry = entryFromUnknown(item);
    if (!entry) {
      issues.push({ entryId: '', field: 'games', message: '항목을 읽지 못했습니다.' });
      continue;
    }
    games.push(entry);
  }
  const file: CatalogFile = { format: CATALOG_FORMAT, version: CATALOG_VERSION, games };
  return { ok: true, file, issues: [...issues, ...catalogIssues(file, seeds)] };
}

function issue(entryId: string, field: string, message: string): CatalogIssue {
  return { entryId, field, message };
}

function httpsHost(value: string, hosts: readonly string[]): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return false;
    return hosts.includes(url.hostname);
  } catch {
    return false;
  }
}

function playerIssues(entry: CatalogEntry): CatalogIssue[] {
  const { minPlayers, maxPlayers } = entry;
  if (minPlayers == null && maxPlayers == null) return [];
  if (minPlayers == null || maxPlayers == null) {
    return [issue(entry.id, 'players', '최소 인원과 최대 인원을 같이 적거나 둘 다 비우세요.')];
  }
  if (!Number.isInteger(minPlayers) || !Number.isInteger(maxPlayers) || minPlayers < 1 || maxPlayers > 20) {
    return [issue(entry.id, 'players', '인원은 1에서 20 사이의 정수입니다.')];
  }
  if (minPlayers > maxPlayers) {
    return [issue(entry.id, 'players', '최소 인원이 최대 인원보다 큽니다.')];
  }
  return [];
}

function imageIssues(entry: CatalogEntry): CatalogIssue[] {
  const empty =
    entry.imageUrl === '' && entry.imageSource === '' && entry.imageLicense === '' && entry.imageCredit === '';
  if (empty) return [];
  const issues: CatalogIssue[] = [];
  if (!httpsHost(entry.imageUrl, ['upload.wikimedia.org', 'commons.wikimedia.org'])) {
    issues.push(issue(entry.id, 'imageUrl', '이미지는 Wikimedia Commons 주소만 쓸 수 있습니다.'));
  }
  if (!httpsHost(entry.imageSource, ['commons.wikimedia.org'])) {
    issues.push(issue(entry.id, 'imageSource', '출처는 commons.wikimedia.org 문서 주소입니다.'));
  }
  if (entry.imageLicense === '') {
    issues.push(issue(entry.id, 'imageLicense', '라이선스는 CC0, CC BY, CC BY-SA, 퍼블릭 도메인 중 하나입니다.'));
  }
  if (entry.imageCredit.length < 1 || entry.imageCredit.length > 200) {
    issues.push(issue(entry.id, 'imageCredit', '이미지에는 만든 사람과 라이선스를 적습니다.'));
  }
  return issues;
}

function entryIssues(entry: CatalogEntry): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  if (!ID_RE.test(entry.id)) issues.push(issue(entry.id, 'id', 'id 형식이 아닙니다.'));
  if (entry.title.length < 1 || entry.title.length > 40) {
    issues.push(issue(entry.id, 'title', '제목은 40자 이하의 짧은 통칭입니다. 긴 이름은 별칭으로 옮기세요.'));
  }
  if (
    entry.titleEn.length < 1 ||
    entry.titleEn.length > 80 ||
    !LATIN.test(entry.titleEn) ||
    HANGUL.test(entry.titleEn)
  ) {
    issues.push(issue(entry.id, 'titleEn', '영문명을 적으세요. 한글을 영문명에 넣지 않습니다.'));
  }
  if (entry.titleMode === 'en') {
    if (entry.title !== entry.titleEn || HANGUL.test(entry.title)) {
      issues.push(
        issue(
          entry.id,
          'title',
          '한국어판 이름이 확인되지 않으면 제목은 영문명과 같아야 합니다. 한국어 이름을 만들지 마세요.'
        )
      );
    }
    if (entry.aliases.some((alias) => HANGUL.test(alias))) {
      issues.push(issue(entry.id, 'aliases', '한국어판 이름이 없으면 별칭에도 한글을 넣지 마세요.'));
    }
  } else if (!HANGUL.test(entry.title)) {
    issues.push(issue(entry.id, 'title', '한국어판 이름은 한글이 포함되어야 합니다. 없으면 영문명만 쓰기를 고르세요.'));
  }
  if (entry.aliases.some((alias) => alias.length < 1 || alias.length > 80)) {
    issues.push(issue(entry.id, 'aliases', '별칭은 1자에서 80자입니다.'));
  }
  if (entry.playTime != null && (!Number.isInteger(entry.playTime) || entry.playTime < 1 || entry.playTime > 600)) {
    issues.push(issue(entry.id, 'playTime', '시간은 1분에서 600분입니다. 모르면 비우세요.'));
  }
  if (entry.weight != null && (entry.weight < 1 || entry.weight > 5)) {
    issues.push(issue(entry.id, 'weight', '난이도는 1에서 5입니다. 모르면 비우세요.'));
  }
  if (entry.tags.some((tag) => tag.length < 1 || tag.length > 16 || tag.includes(','))) {
    issues.push(issue(entry.id, 'tags', '태그는 16자 이하이고 쉼표를 넣지 않습니다.'));
  }
  return [...issues, ...playerIssues(entry), ...imageIssues(entry)];
}

export function catalogIssues(file: CatalogFile, seeds: readonly SeedLabel[] = []): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Map<string, string>();
  const seedNames = new Map<string, string>();
  for (const seed of seeds) {
    for (const label of seed.labels) {
      const key = normalizeTitle(label);
      if (key.length < 2 || seedNames.has(key)) continue;
      seedNames.set(key, seed.id);
    }
  }
  for (const entry of file.games) {
    if (seenIds.has(entry.id)) issues.push(issue(entry.id, 'id', '같은 id가 두 번 있습니다.'));
    seenIds.add(entry.id);
    issues.push(...entryIssues(entry));
    for (const label of [entry.title, entry.titleEn, ...entry.aliases]) {
      const key = normalizeTitle(label);
      if (key.length < 2) continue;
      const owner = seenNames.get(key);
      if (owner !== undefined && owner !== entry.id) {
        issues.push(issue(entry.id, 'title', '같은 이름의 항목이 이미 있습니다.'));
      } else if (owner === undefined) {
        seenNames.set(key, entry.id);
      }
      const seedOwner = seedNames.get(key);
      if (seedOwner !== undefined && seedOwner !== entry.id) {
        issues.push(
          issue(entry.id, 'title', '시드 목록에 같은 이름이 있습니다. 그 항목을 고쳐 숨기거나 별칭을 바꾸세요.')
        );
      }
    }
  }
  return issues;
}

export function seedLabelsFromGames(seeds: readonly SeedGame[]): SeedLabel[] {
  return seeds.map((seed) => ({
    id: seed.id,
    labels: [seed.title, seed.titleEn, ...(seed.aliases ?? [])]
  }));
}

export function entryFromSeed(seed: SeedGame): CatalogEntry {
  const hangul = HANGUL.test(seed.title);
  const titleEn = seed.titleEn.trim();
  return {
    id: seed.id,
    titleMode: hangul ? 'ko' : 'en',
    title: hangul ? seed.title.trim() : titleEn || seed.title.trim(),
    titleEn: titleEn || (hangul ? '' : seed.title.trim()),
    aliases: [...(seed.aliases ?? [])],
    minPlayers: seed.minPlayers ?? null,
    maxPlayers: seed.maxPlayers ?? null,
    playTime: seed.playTime ?? null,
    weight: seed.weight ?? null,
    tags: [...seed.genre],
    imageUrl: seed.imageUrl.trim(),
    imageSource: (seed.imageSource ?? '').trim(),
    imageLicense: normalizeImageLicense(seed.imageLicense),
    imageCredit: (seed.imageCredit ?? '').trim(),
    hidden: false
  };
}

function seedFromEntry(base: SeedGame | null, entry: CatalogEntry): SeedGame {
  const next: SeedGame = {
    ...(base ?? {
      id: entry.id,
      title: entry.title,
      titleEn: entry.titleEn,
      imageUrl: '',
      genre: [],
      publisher: ''
    }),
    id: entry.id,
    title: entry.title,
    titleEn: entry.titleEn,
    aliases: entry.aliases,
    imageUrl: entry.imageUrl,
    genre: entry.tags,
    imageSource: entry.imageSource || undefined,
    imageLicense: entry.imageLicense || undefined,
    imageCredit: entry.imageCredit || undefined
  };
  if (entry.minPlayers == null) delete next.minPlayers;
  else next.minPlayers = entry.minPlayers;
  if (entry.maxPlayers == null) delete next.maxPlayers;
  else next.maxPlayers = entry.maxPlayers;
  if (entry.playTime == null) delete next.playTime;
  else next.playTime = entry.playTime;
  if (entry.weight == null) delete next.weight;
  else next.weight = entry.weight;
  return next;
}

/** Empty overlay returns the same array. Patches copy one game and leave the rest in place. */
export function applyCatalogOverlay(seeds: readonly SeedGame[], entries: readonly CatalogEntry[]): SeedGame[] {
  if (entries.length === 0) return seeds as SeedGame[];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const next: SeedGame[] = [];
  const seen = new Set<string>();
  for (const seed of seeds) {
    seen.add(seed.id);
    const patch = byId.get(seed.id);
    if (!patch) {
      next.push(seed);
      continue;
    }
    if (patch.hidden) continue;
    next.push(seedFromEntry(seed, patch));
  }
  for (const entry of entries) {
    if (seen.has(entry.id) || entry.hidden) continue;
    next.push(seedFromEntry(null, entry));
  }
  return next;
}
