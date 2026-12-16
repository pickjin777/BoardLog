import type { SeedGame } from '../types';
import records from '../../data/research/wikimedia-covers-verified.json';

/**
 * One verified Commons cover. Field names match the research file.
 * image_license is the catalog guard's four values, not a versioned deed name.
 */
export interface WikimediaCoverRecord {
  id: string;
  title: string;
  image_url: string;
  image_source: string;
  image_license: string;
  image_credit: string;
  confidence: string;
  note: string;
}

export const WIKIMEDIA_COVERS: readonly WikimediaCoverRecord[] = records;

const IMAGE_URL = /^https:\/\/(upload\.wikimedia\.org|commons\.wikimedia\.org)\//;
const IMAGE_SOURCE = /^https:\/\/commons\.wikimedia\.org\//;
const LICENSES = new Set(['CC0', 'CC-BY', 'CC-BY-SA', 'PD']);

export interface CommonsImageFields {
  imageUrl: string;
  imageSource: string;
  imageLicense: string;
  imageCredit: string;
}

/**
 * Same rule as catalog_entries: four fields all empty, or all valid.
 * Credit must contain a non-space character and stay within 200 characters.
 */
export function commonsImageIssues(fields: CommonsImageFields): string[] {
  const empty =
    fields.imageUrl === '' && fields.imageSource === '' && fields.imageLicense === '' && fields.imageCredit === '';
  if (empty) return [];
  const issues: string[] = [];
  if (!IMAGE_URL.test(fields.imageUrl)) issues.push('image_url');
  if (!IMAGE_SOURCE.test(fields.imageSource)) issues.push('image_source');
  if (!LICENSES.has(fields.imageLicense)) issues.push('image_license');
  if (fields.imageCredit.trim().length < 1 || fields.imageCredit.length > 200) issues.push('image_credit');
  return issues;
}

/** Copies the four image fields onto the matching id. Title and every other field stay. */
export function applyWikimediaCovers(seeds: readonly SeedGame[], covers: readonly WikimediaCoverRecord[]): SeedGame[] {
  if (covers.length === 0) return seeds as SeedGame[];
  const byId = new Map(covers.map((cover) => [cover.id, cover]));
  return seeds.map((seed) => {
    const cover = byId.get(seed.id);
    if (!cover) return seed;
    return {
      ...seed,
      imageUrl: cover.image_url,
      imageSource: cover.image_source,
      imageLicense: cover.image_license,
      imageCredit: cover.image_credit
    };
  });
}
