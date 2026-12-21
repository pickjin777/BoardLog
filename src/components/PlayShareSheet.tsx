import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { Share2, Copy, Link, X } from 'lucide-react';
import type { PlayRecord, UserGame } from '../types';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { catalogGames } from '../data/activeCatalog';
import { formatPlayShareText } from '../utils/playShareText';
import { findSeedMatch } from '../utils/titleMatch';
import { buildSharePageLink, currentShareOrigin } from '../utils/shareLink';
import { PlayCard } from './PlayCard';
import { ShareQrCode } from './ShareQrCode';
import { useDialogA11y } from './useDialogA11y';

interface PlayShareSheetProps {
  play: PlayRecord | null;
  games?: readonly Pick<UserGame, 'id' | 'title' | 'genre' | 'tags'>[];
  onClose: () => void;
  onShared?: (playId: string) => void;
}

export const PlayShareSheet: React.FC<PlayShareSheetProps> = ({ play, games, onClose, onShared }) => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(!!play, onClose, dialogRef);
  const { user } = useAuth();
  const [sharerName, setSharerName] = useState(
    () => storage.getShareName() || (user && !user.isAnonymous ? user.nickname : '')
  );
  const [link, setLink] = useState('');
  const nameReady = sharerName.trim().length > 0;

  useEffect(() => {
    let cancelled = false;
    if (!play || !nameReady) {
      setLink('');
      return;
    }
    const catalogId = findSeedMatch(play.gameTitle, catalogGames())?.game.id ?? '';
    void buildSharePageLink(play, sharerName, currentShareOrigin(), catalogId).then((next) => {
      if (!cancelled) setLink(next ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [play, sharerName, nameReady]);

  const text = useMemo(() => {
    if (!play || !link) return '';
    return formatPlayShareText(play, link, sharerName);
  }, [play, sharerName, link]);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyValue = async (value: string, done: string) => {
    storage.setShareName(sharerName);
    try {
      await navigator.clipboard.writeText(value);
      if (play) onShared?.(play.id);
      showToast(done, 'success');
      onClose();
    } catch {
      showToast(t('play.share.copyFailed'), 'error');
    }
  };

  const share = async () => {
    storage.setShareName(sharerName);
    try {
      await navigator.share({ text, url: link });
      if (play) onShared?.(play.id);
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      await copyValue(text, t('play.share.copied'));
    }
  };

  return (
    <AnimatePresence>
      {play && (
        <motion.div
          id="play-share-sheet"
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-3 sm:items-center"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 1 }}
          onClick={onClose}
        >
          <motion.div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
            initial={{ y: 12 }}
            animate={{ y: 0 }}
            exit={{ y: 12 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <PlayCard play={play} games={games} variant="sheet" />
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-medium text-[#F6EBD4]">{t('play.share.title')}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="rounded-full p-1 text-[#636E72] hover:bg-[#F1F3F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="mb-3 flex flex-col gap-1">
              <span className="text-[11px] font-bold text-[#636E72]">{t('play.share.myName')}</span>
              <input
                id="play-share-name-input"
                type="text"
                value={sharerName}
                maxLength={30}
                onChange={(e) => setSharerName(e.target.value)}
                placeholder={t('play.share.namePlaceholder')}
                className="rounded-xl border border-[#E9ECEF] bg-white px-3 py-2 text-xs text-[#1E272E] focus:border-[#E2B657] focus:outline-none"
              />
            </label>

            {link ? (
              <div className="mb-4 rounded-2xl bg-[#0E1628] px-3 py-4">
                <ShareQrCode link={link} label={t('play.share.qrLabel')} />
                <p className="mt-3 text-center text-xs text-[#F6EBD4]">{t('play.share.qrHint')}</p>
              </div>
            ) : null}

            <pre className="mb-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-[#E9ECEF] bg-[#F8F9FA] p-4 font-sans text-xs leading-relaxed text-[#2D3436]">
              {text}
            </pre>

            <div className="flex flex-col gap-2">
              {canNativeShare && (
                <button
                  id="play-share-native-btn"
                  type="button"
                  onClick={share}
                  disabled={!nameReady || !link}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FEE500] py-2.5 text-xs font-black text-[#191919] transition-transform disabled:opacity-40"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {t('play.share.native')}
                </button>
              )}
              <div className="flex gap-2">
                <button
                  id="play-share-link-copy-btn"
                  type="button"
                  onClick={() => void copyValue(link, t('play.share.linkCopied'))}
                  disabled={!nameReady || !link}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#E2B657] py-2.5 text-xs font-bold text-[#1A1408] disabled:opacity-40"
                >
                  <Link className="h-3.5 w-3.5" />
                  {t('play.share.copyLink')}
                </button>
                <button
                  id="play-share-copy-btn"
                  type="button"
                  onClick={() => void copyValue(text, t('play.share.copied'))}
                  disabled={!nameReady || !link}
                  className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold transition-transform disabled:opacity-40 ${
                    canNativeShare ? 'bg-[#F1F3F5] text-[#2D3436]' : 'bg-[#FEE500] text-[#191919]'
                  }`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {t('play.copyPhrase')}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 w-full py-2 text-[11px] font-bold text-[#636E72] hover:text-[#2D3436]"
            >
              {t('play.later')}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
