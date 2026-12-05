import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLanguage, setLanguage } from './language';
import { availableLocaleCodes, catalogs, loadLocale, message } from './messages';
import { resolveLocale } from './resolveLocale';

function bundles(): Record<string, { translation: (typeof catalogs)[string] }> {
  return Object.fromEntries(Object.entries(catalogs).map(([code, translation]) => [code, { translation }]));
}

function publishBundles(): void {
  for (const [code, translation] of Object.entries(catalogs)) {
    if (!i18n.hasResourceBundle(code, 'translation')) {
      i18n.addResourceBundle(code, 'translation', translation, true, true);
    }
  }
}

function ensure(lng: string): void {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources: bundles(),
      lng,
      fallbackLng: 'ko',
      interpolation: { escapeValue: false },
      returnNull: false
    });
    return;
  }
  publishBundles();
}

/** Safe to call from non-React modules. Initializes to Korean until the app picks a locale. */
export function translate(key: string, vars?: Record<string, unknown>): string {
  ensure(getLanguage());
  return message(getLanguage(), key, vars);
}

export function deviceLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  const list = navigator.languages?.length ? [...navigator.languages] : [navigator.language];
  return list.filter((lang): lang is string => typeof lang === 'string' && lang.length > 0);
}

/**
 * Loads Korean from the first script, and the device (or saved) language as its own chunk.
 * Other locale files stay unloaded until they are chosen.
 */
export async function initI18n(preferred: string, languages: readonly string[] = deviceLanguages()): Promise<void> {
  const lng = resolveLocale(preferred, languages, availableLocaleCodes());
  if (lng !== 'ko') await loadLocale(lng);
  const active = catalogs[lng] ? lng : 'ko';
  setLanguage(active);
  ensure(active);
  if (i18n.language !== active) await i18n.changeLanguage(active);
  if (typeof document !== 'undefined') document.documentElement.lang = active;
}

export async function activateLocale(code: string): Promise<void> {
  if (code !== 'ko') await loadLocale(code);
  const lng = catalogs[code] ? code : 'ko';
  setLanguage(lng);
  ensure(lng);
  if (i18n.language !== lng) await i18n.changeLanguage(lng);
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
}
