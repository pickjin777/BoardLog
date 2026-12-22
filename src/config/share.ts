import { APP_ID } from './appIdentity';

/**
 * Native share links and App Links use this origin. The web app uses the page origin
 * so preview and local builds stay on the host that created the link.
 */
export const SHARE_ORIGIN = 'https://boardlog-app.vercel.app';

/** Play listing. Override with VITE_APP_INSTALL_URL for a beta APK page. */
export const DEFAULT_APP_INSTALL_URL = `https://play.google.com/store/apps/details?id=${APP_ID}`;

export const SHARE_PATH = '/share';
export const SHARE_QUERY_KEY = 'p';
export const SHARE_SCHEME = 'boardlog';

export function appInstallUrl(configured: string | undefined = import.meta.env.VITE_APP_INSTALL_URL): string {
  const value = configured?.trim() ?? '';
  return /^https:\/\//i.test(value) ? value : DEFAULT_APP_INSTALL_URL;
}
