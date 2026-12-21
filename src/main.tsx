import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary, PreviewCrash } from './components/ErrorBoundary.tsx';
import './index.css';
import { installLocaleTitles } from './data/installLocaleTitles.ts';
import { deviceLanguages, initI18n } from './i18n/index.ts';
import { initAnalytics } from './services/analytics.ts';
import { storage } from './services/storage.ts';
import { isLocalHost } from './utils/analyticsEvents.ts';
import { isAdminPath } from './utils/adminGate.ts';
import { isSharePath, payloadFromIncomingUrl } from './utils/shareLink.ts';
import { supabaseConfigured } from './config/supabasePublic.ts';
import { isNativeShell, shouldRegisterOfflineShell } from './utils/nativeShell.ts';

const VercelAnalytics = lazy(() =>
  import('./components/VercelAnalytics.tsx').then((mod) => ({ default: mod.VercelAnalytics }))
);

function VisitAnalytics() {
  if (isLocalHost(window.location.hostname)) return null;
  return (
    <Suspense fallback={null}>
      <VercelAnalytics />
    </Suspense>
  );
}

initAnalytics();
startShell();
void boot();

function startShell(): void {
  const native = isNativeShell();
  if (shouldRegisterOfflineShell(import.meta.env.PROD, native)) {
    registerOfflineShell();
    return;
  }
  if (!native) return;
  unregisterOfflineShell();
  // Both compares are build-time constants. A default package drops the plugin chunks (D-048).
  if (
    __BOARDLOG_MONETIZATION_PACKAGE__ &&
    (import.meta.env.VITE_ADMOB_ENABLED === 'true' || import.meta.env.VITE_PLAY_BILLING_ENABLED === 'true')
  ) {
    void import('./services/nativeMonetization.ts').then((mod) => mod.prepareNativeMonetization());
  }
}

function unregisterOfflineShell(): void {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const registration of registrations) {
        void registration.unregister();
      }
    })
    .catch(() => {
      // A leftover worker must not block the native shell.
    });
}

function registerOfflineShell(): void {
  // Production web only. The caller already checked the native shell.
  // The first visit is not controlled yet, so after the worker is ready we hand it
  // the URLs this page already loaded. /api is filtered in the worker.
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const urls = performance
          .getEntriesByType('resource')
          .map((entry) => entry.name)
          .concat([`${window.location.origin}/`]);
        registration.active?.postMessage({ type: 'cache-urls', urls });
      })
      .catch(() => {
        // A missing shell must not block recording a play.
      });
  });
}

async function boot(): Promise<void> {
  // Korean is already in this script. The device language and the locale titles
  // are separate chunks, fetched before the first paint so search sees every title.
  await Promise.all([initI18n(storage.getUiLocale(), deviceLanguages()), installLocaleTitles()]);
  if (supabaseConfigured()) {
    void import('./services/cloud/publicCloud.ts').then((mod) => mod.warmPublicCloud());
  }

  const rootElement = document.getElementById('root');
  if (!rootElement) throw new Error('Root element #root not found');

  if (isNativeShell()) {
    void import('@capacitor/app').then(async ({ App: NativeApp }) => {
      const openShare = (raw: string | undefined) => {
        const payload = raw ? payloadFromIncomingUrl(raw) : null;
        if (!payload) return;
        const next = `/share?p=${encodeURIComponent(payload)}&import=1`;
        if (`${window.location.pathname}${window.location.search}` !== next) window.location.assign(next);
      };
      const launch = await NativeApp.getLaunchUrl();
      openShare(launch?.url);
      await NativeApp.addListener('appUrlOpen', ({ url }) => openShare(url));
    });
  }

  const admin = isAdminPath(window.location.pathname);
  const share = isSharePath(window.location.pathname);
  const Root = admin
    ? (await import('./admin/AdminApp.tsx')).AdminApp
    : share
      ? (await import('./share/ShareApp.tsx')).ShareApp
      : App;

  createRoot(rootElement).render(
    <StrictMode>
      <ErrorBoundary>
        <PreviewCrash />
        <Root />
        {admin || share ? null : <VisitAnalytics />}
      </ErrorBoundary>
    </StrictMode>
  );
}
