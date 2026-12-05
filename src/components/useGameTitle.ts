import { useTranslation } from 'react-i18next';
import { displayTitle, secondaryTitle, type LocalizedTitle } from '../utils/displayTitle';

/** Primary title for the active locale, plus a secondary name when it adds information. */
export function useGameTitle(game: LocalizedTitle): { primary: string; secondary: string } {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  return {
    primary: displayTitle(game, locale),
    secondary: secondaryTitle(game, locale)
  };
}
