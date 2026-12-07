/**
 * Public OAuth web client id (D-060). It is not a server secret: Google shows it
 * in the browser. Leave it empty until a Google Cloud client exists. The Android
 * client is matched by package name and SHA-1 and is not stored here.
 */
const PLACEHOLDERS = new Set(['your-web-client-id.apps.googleusercontent.com', 'YOUR_WEB_CLIENT_ID', 'unset']);

export function googleWebClientId(env: string | undefined = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID): string | null {
  const value = (env ?? '').trim();
  if (!value || PLACEHOLDERS.has(value)) return null;
  return value;
}
