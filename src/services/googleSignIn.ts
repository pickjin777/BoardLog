import { googleWebClientId } from '../config/googleAuth';
import { acceptedGoogleIdentity, type GoogleIdentity } from '../utils/googleIdentity';
import { isNativeShell } from '../utils/nativeShell';
import { GoogleSignInError, verifyGoogleIdToken } from './googleIdToken';

/**
 * Device sign-in (D-060). Not Firebase, and not the cloud login in D-012.
 * Web uses Google Identity Services and stays in the page. Android uses
 * Credential Manager through the Capacitor plugin, because Google blocks
 * the web sign-in inside a WebView. Both paths return an ID token. The web
 * client id is public and read from VITE_GOOGLE_WEB_CLIENT_ID. Empty means
 * the button stays off and guest use still works.
 */

const MOCK_HOOK = '__BOARDLOG_GOOGLE_MOCK__';

interface GoogleIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
  disableAutoSelect: () => void;
}

function hostnameOf(scope: object): string {
  if (!('location' in scope)) return '';
  const location = (scope as { location?: { hostname?: unknown } }).location;
  return typeof location?.hostname === 'string' ? location.hostname : '';
}

/**
 * Test double for localhost only, and only when no real client id is set.
 * board-log.vercel.app ignores it. A configured Android build ignores it too.
 */
export function readGoogleMock(scope: object = globalThis): GoogleIdentity | null {
  if (googleWebClientId() !== null) return null;
  const host = hostnameOf(scope);
  if (host !== 'localhost' && host !== '127.0.0.1') return null;
  const raw = (scope as Record<string, unknown>)[MOCK_HOOK];
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.sub !== 'string' || typeof value.email !== 'string' || typeof value.name !== 'string') return null;
  if (value.emailVerified !== true) return null;
  return acceptedGoogleIdentity({
    sub: value.sub,
    email: value.email,
    emailVerified: true,
    name: value.name,
    picture: typeof value.picture === 'string' ? value.picture : null
  });
}

export function googleMockReady(scope: object = globalThis): boolean {
  return readGoogleMock(scope) !== null;
}

function gisApi(): GoogleIdApi | null {
  const google = (globalThis as { google?: { accounts?: { id?: GoogleIdApi } } }).google;
  return google?.accounts?.id ?? null;
}

let gisLoad: Promise<void> | null = null;

function loadGis(): Promise<void> {
  const existing = gisApi();
  if (existing) return Promise.resolve();
  if (gisLoad) return gisLoad;
  gisLoad = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client?hl=ko';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoad = null;
      reject(new GoogleSignInError('failed'));
    };
    document.head.appendChild(script);
  });
  return gisLoad;
}

/** Official Google button. Web only, and only when a real client id is set. */
export async function renderOfficialGoogleButton(
  parent: HTMLElement,
  onCredential: (jwt: string) => void
): Promise<void> {
  const clientId = googleWebClientId();
  if (!clientId) throw new GoogleSignInError('off');
  await loadGis();
  const api = gisApi();
  if (!api) throw new GoogleSignInError('failed');
  api.initialize({
    client_id: clientId,
    callback: (response) => {
      if (response.credential) onCredential(response.credential);
    },
    auto_select: false,
    cancel_on_tap_outside: true
  });
  parent.replaceChildren();
  const width = Math.max(200, Math.min(320, Math.floor(parent.clientWidth) || 280));
  api.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    logo_alignment: 'left',
    width,
    locale: 'ko'
  });
}

async function nativeIdToken(clientId: string): Promise<string> {
  const { ErrorCode, GoogleSignIn } = await import('@capawesome/capacitor-google-sign-in');
  await GoogleSignIn.initialize({ clientId });
  try {
    const result = await GoogleSignIn.signIn();
    if (!result.idToken) throw new GoogleSignInError('failed');
    return result.idToken;
  } catch (err) {
    if (err instanceof GoogleSignInError) throw err;
    const code = typeof err === 'object' && err && 'code' in err ? (err as { code?: string }).code : '';
    if (code === ErrorCode.SignInCanceled) throw new GoogleSignInError('canceled');
    throw new GoogleSignInError('failed');
  }
}

/** Our button: the localhost mock, or the Android account picker. */
export async function requestGoogleIdentity(): Promise<GoogleIdentity> {
  const clientId = googleWebClientId();
  if (!clientId) {
    const mock = readGoogleMock();
    if (!mock) throw new GoogleSignInError('off');
    return mock;
  }
  if (!isNativeShell()) throw new GoogleSignInError('failed');
  const token = await nativeIdToken(clientId);
  return verifyGoogleIdToken(token, clientId, Date.now());
}

export async function identityFromGoogleCredential(jwt: string): Promise<GoogleIdentity> {
  const clientId = googleWebClientId();
  if (!clientId) throw new GoogleSignInError('off');
  return verifyGoogleIdToken(jwt, clientId, Date.now());
}

export async function signOutGoogle(): Promise<void> {
  const clientId = googleWebClientId();
  try {
    if (clientId && isNativeShell()) {
      const { GoogleSignIn } = await import('@capawesome/capacitor-google-sign-in');
      await GoogleSignIn.initialize({ clientId });
      await GoogleSignIn.signOut();
    }
  } catch {
    // The device session still ends. The next sign-in can open the picker again.
  }
  try {
    gisApi()?.disableAutoSelect();
  } catch {
    // Same as above.
  }
}
