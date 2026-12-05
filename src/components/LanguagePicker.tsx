import type React from 'react';
import { useTranslation } from 'react-i18next';
import { activateLocale, localeMeta } from '../i18n';
import { storage } from '../services/storage';

const NAMES: Record<string, string> = {
  ko: 'language.ko',
  en: 'language.en',
  de: 'language.de',
  fr: 'language.fr',
  ja: 'language.ja'
};

/** Settings control. Adding a locale file makes it appear here. */
export const LanguagePicker: React.FC = () => {
  const { t, i18n } = useTranslation();
  const current = i18n.resolvedLanguage ?? i18n.language;
  return (
    <div id="settings-language" className="space-y-2 rounded-2xl border border-[#E9ECEF] bg-white p-4 shadow-sm">
      <h3 className="text-xs font-bold text-[#1E272E]">{t('language.label')}</h3>
      <label className="block text-[11px] text-[#636E72]" htmlFor="settings-language-select">
        {t('language.help')}
      </label>
      <select
        id="settings-language-select"
        aria-label={t('language.label')}
        value={current}
        onChange={(event) => {
          const next = event.target.value;
          storage.setUiLocale(next);
          void activateLocale(next);
        }}
        className="min-h-12 w-full rounded-2xl border border-[#E9ECEF] bg-[#F8F9FA] px-3 text-sm font-bold text-[#1E272E]"
      >
        {localeMeta.map((locale) => (
          <option key={locale.code} value={locale.code}>
            {t(NAMES[locale.code] ?? 'language.en')}
            {locale.draft ? ` (${t('language.draft')})` : ''}
          </option>
        ))}
      </select>
    </div>
  );
};
