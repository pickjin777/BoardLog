/** Titles the catalog or a saved game may carry. Empty strings count as missing. */
export interface LocalizedTitle {
  title: string;
  titleEn?: string;
  titleDe?: string;
  titleFr?: string;
  titleJa?: string;
}

const LOCALE_FIELD = {
  en: 'titleEn',
  de: 'titleDe',
  fr: 'titleFr',
  ja: 'titleJa'
} as const;

function filled(value: string | undefined): string {
  return value?.trim() ?? '';
}

/**
 * Title for the active locale.
 * The locale's own title, otherwise the English title for any non-Korean locale, otherwise `title`.
 */
export function displayTitle(game: LocalizedTitle, locale: string): string {
  const lang = locale.trim().toLowerCase().split('-')[0];
  if (lang === 'ko' || lang === '') return game.title;
  const field = LOCALE_FIELD[lang as keyof typeof LOCALE_FIELD];
  const localized = field ? filled(game[field]) : '';
  if (localized) return localized;
  if (filled(game.titleEn)) return filled(game.titleEn);
  return game.title;
}

/** Second line under the locale title: the Korean name, or the English name when Korean is already showing. */
export function secondaryTitle(game: LocalizedTitle, locale: string): string {
  const primary = displayTitle(game, locale);
  if (primary !== game.title && filled(game.title)) return game.title;
  const english = filled(game.titleEn);
  if (english && english !== primary) return english;
  return '';
}
