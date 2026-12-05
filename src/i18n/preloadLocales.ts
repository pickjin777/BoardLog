import { loadLocale } from './messages';

/** Unit tests read every locale synchronously. The production bundle does not import this file. */
await loadLocale('en');
await loadLocale('de');
