import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShareRecordView } from '../components/ShareRecordView';
import { appInstallUrl } from '../config/share';
import { ToastProvider, useToast } from '../context/ToastContext';
import { track } from '../services/analytics';
import { storage } from '../services/storage';
import { normalizePlay } from '../utils/backupImport';
import { isNativeShell } from '../utils/nativeShell';
import { alreadyImported, toOneClickRecord } from '../utils/shareImport';
import { androidIntentShareUrl, customSchemeShareUrl, payloadFromSearch } from '../utils/shareLink';
import { decodeSharePayload, type SharedPlayPayload } from '../utils/sharePayload';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; reason: 'missing' | 'tooBig' | 'damaged' }
  | { status: 'ready'; play: SharedPlayPayload };

const ShareScreen: React.FC = () => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const native = isNativeShell();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [importMode, setImportMode] = useState(
    () => native || new URLSearchParams(window.location.search).get('import') === '1'
  );
  const [saving, setSaving] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const [imported, setImported] = useState(false);
  const httpsLink = useMemo(() => window.location.href.split('#')[0], []);

  useEffect(() => {
    let cancelled = false;
    const encoded = payloadFromSearch(window.location.search);
    void decodeSharePayload(encoded).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setState({ status: 'error', reason: result.reason });
        return;
      }
      track('share_link_opened');
      setState({ status: 'ready', play: result.play });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (state.status !== 'ready' || !importMode) return;
    let cancelled = false;
    void (async () => {
      const session = (await storage.getActiveSession()) ?? (await storage.signInAnonymously());
      const plays = await storage.getUserPlays(session.uid);
      const name = storage.getShareName() || session.nickname;
      if (!cancelled) setDuplicate(alreadyImported(state.play, plays, name));
    })();
    return () => {
      cancelled = true;
    };
  }, [state, importMode]);

  const importPlay = async () => {
    if (state.status !== 'ready') return;
    setSaving(true);
    try {
      const session = (await storage.getActiveSession()) ?? (await storage.signInAnonymously());
      const name = storage.getShareName() || session.nickname;
      const imported = normalizePlay(toOneClickRecord(state.play, name));
      if (!imported) {
        showToast(t('shell.toast.shareUnreadable'), 'error');
        return;
      }
      const plan = await storage.planImport(session.uid, {
        games: [],
        plays: [imported],
        invalidCount: 0,
        progress: null
      });
      if (plan.newPlays.length === 0) {
        setDuplicate(true);
        showToast(t('sharePage.alreadyImported'), 'info');
        return;
      }
      await storage.commitImport(session.uid, plan);
      track('share_link_added');
      setImported(true);
      showToast(t('shell.toast.shareAdded'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('shell.toast.shareAddFailed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openInApp = () => {
    const intent = androidIntentShareUrl(httpsLink);
    const scheme = customSchemeShareUrl(httpsLink);
    window.location.href = intent ?? scheme ?? httpsLink;
  };

  return (
    <div className="min-h-screen bg-[#0E1628] px-4 py-6 text-[#F6EBD4]">
      <main className="mx-auto w-full max-w-md">
        <p className="mb-4 text-sm font-medium text-[#E2B657]">{t('sharePage.brand')}</p>
        {state.status === 'loading' ? <p className="text-sm">{t('common.loading')}</p> : null}
        {state.status === 'error' ? (
          <section id="share-error" className="paper rounded-3xl p-5 text-[#1C160E]">
            <h1 className="text-lg font-semibold">{t('sharePage.errorTitle')}</h1>
            <p className="mt-2 text-sm text-[#5C4632]">
              {state.reason === 'tooBig' ? t('sharePage.errorTooBig') : t('sharePage.errorDamaged')}
            </p>
            <a href="/" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-[#6B4423]">
              {t('sharePage.backHome')}
            </a>
          </section>
        ) : null}
        {state.status === 'ready' ? (
          <>
            <ShareRecordView play={state.play} />
            {importMode ? (
              <div className="mt-4 space-y-2">
                {duplicate ? (
                  <p id="share-duplicate" className="rounded-2xl bg-[#172033] px-4 py-3 text-sm">
                    {t('sharePage.alreadyImported')}
                  </p>
                ) : imported ? (
                  <p id="share-imported" className="rounded-2xl bg-[#172033] px-4 py-3 text-sm">
                    {t('shell.toast.shareAdded')}
                  </p>
                ) : (
                  <button
                    id="share-import-btn"
                    type="button"
                    onClick={() => void importPlay()}
                    disabled={saving}
                    className="flex min-h-12 w-full items-center justify-center rounded-full bg-[#E2B657] px-4 text-sm font-semibold text-[#1A1408] disabled:opacity-40"
                  >
                    {saving ? t('play.saving') : t('sharePage.import')}
                  </button>
                )}
                <a href="/" className="flex min-h-11 items-center justify-center text-sm text-[#E4D3B4]">
                  {t('sharePage.backHome')}
                </a>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <a
                  id="share-install-btn"
                  href={appInstallUrl()}
                  className="flex min-h-12 w-full items-center justify-center rounded-full bg-[#E2B657] px-4 text-sm font-semibold text-[#1A1408]"
                >
                  {t('sharePage.install')}
                </a>
                <p className="text-center text-sm text-[#E4D3B4]">{t('sharePage.reopenHint')}</p>
                <button
                  id="share-open-app-btn"
                  type="button"
                  onClick={openInApp}
                  className="flex min-h-12 w-full items-center justify-center rounded-full border border-[#E2B657] px-4 text-sm font-semibold text-[#F6EBD4]"
                >
                  {t('sharePage.openApp')}
                </button>
                <button
                  id="share-web-import-btn"
                  type="button"
                  onClick={() => setImportMode(true)}
                  className="flex min-h-12 w-full items-center justify-center rounded-full bg-[#172033] px-4 text-sm font-semibold text-[#F6EBD4]"
                >
                  {t('sharePage.webImport')}
                </button>
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
};

export function ShareApp() {
  return (
    <ToastProvider>
      <ShareScreen />
    </ToastProvider>
  );
}
