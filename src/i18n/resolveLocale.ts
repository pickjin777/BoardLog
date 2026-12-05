/**
 * Preferred choice wins when that language has a locale file.
 * Otherwise the first device language that has a file.
 * Korean is the fallback when nothing matches, including an unknown device language.
 */
export function resolveLocale(
  preferred: string,
  deviceLanguages: readonly string[],
  available: readonly string[]
): string {
  const have = new Set(available.map((code) => code.toLowerCase()));
  const preferredBase = baseLanguage(preferred);
  if (preferredBase && have.has(preferredBase)) return preferredBase;
  for (const device of deviceLanguages) {
    const base = baseLanguage(device);
    if (base && have.has(base)) return base;
  }
  return have.has('ko') ? 'ko' : (available[0] ?? 'ko');
}

export function baseLanguage(tag: string): string {
  const base = tag.trim().toLowerCase().split('-')[0];
  return /^[a-z]{2}$/.test(base) ? base : '';
}
