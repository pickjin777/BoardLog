import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLanguage, setLanguage } from './language';
import { catalogs, message } from './messages';
import { resolveLocale } from './resolveLocale';

const resources = Object.fromEntries(Object.entries(catalogs).map(([code, translation]) => [code, { translation }]));

function ensure(lng: string): void {
  if (i18n.isInitialized) return;
  void i18n.use(initReactI18next).init({
    resources,
    lng,
    fallbackLng: 'ko',
    interpolation: { escapeValue: false },
    returnNull: false
  });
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

export function initI18n(preferred: string, languages: readonly string[] = deviceLanguages()): void {
  const lng = resolveLocale(preferred, languages, Object.keys(catalogs));
  setLanguage(lng);
  ensure(lng);
  if (i18n.resolvedLanguage !== lng && i18n.language !== lng) {
    void i18n.changeLanguage(lng);
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
}

export function activateLocale(code: string): void {
  const lng = catalogs[code] ? code : 'ko';
  setLanguage(lng);
  ensure(lng);
  void i18n.changeLanguage(lng);
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
}
