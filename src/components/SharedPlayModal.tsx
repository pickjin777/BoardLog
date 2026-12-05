import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, X, Check } from 'lucide-react';
import { resultLabel } from '../i18n/labels';
import { type SharedPlay, resultFor } from '../utils/sharedPlay';
import { formatDuration, formatLocaleDate } from '../utils/formatters';
import { useDialogA11y } from './useDialogA11y';

interface SharedPlayModalProps {
  shared: SharedPlay | null;
  onClose: () => void;
  onAdd: (myIndex: number) => Promise<void>;
}

export const SharedPlayModal: React.FC<SharedPlayModalProps> = ({ shared, onClose, onAdd }) => {
  const { t } = useTranslation();
  const [myIndex, setMyIndex] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(!!shared, onClose, dialogRef);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `shared` is the reset trigger (a new link clears the picked row); the effect body does not read it
  useEffect(() => {
    setMyIndex(null);
  }, [shared]);

  const handleAdd = async () => {
    if (myIndex === null) return;
    setIsSaving(true);
    try {
      await onAdd(myIndex);
    } finally {
      setIsSaving(false);
    }
  };

  const myResult = shared && myIndex !== null ? resultFor(shared, myIndex) : null;

  return (
    <AnimatePresence>
      {shared && (
        <motion.div
          id="shared-play-modal"
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-3 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
            initial={{ y: 12 }}
            animate={{ y: 0 }}
            exit={{ y: 12 }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-[#E2B657]">
                  {shared.sharedBy ? t('play.shared.by', { name: shared.sharedBy }) : t('play.shared.received')}
                </p>
                <h3 className="mt-0.5 text-lg font-black text-[#1E272E]">{shared.gameTitle}</h3>
                <p className="mt-0.5 text-xs text-[#636E72]">
                  {[
                    formatLocaleDate(shared.date),
                    shared.location,
                    shared.durationMinutes > 0 ? formatDuration(shared.durationMinutes) : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="rounded-full p-1 text-[#636E72] hover:bg-[#F1F3F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-2 text-xs font-bold text-[#1E272E]">{t('play.shared.who')}</p>
            <div className="space-y-1.5" role="radiogroup">
              {shared.participants.map((p, i) => {
                const selected = myIndex === i;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: TBD-018: custom radio built from a button; semantic element not adopted yet
                  <button
                    // biome-ignore lint/suspicious/noArrayIndexKey: static, never reordered list; no stable id exists
                    key={`${p.name}-${i}`}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMyIndex(i)}
                    className={`flex w-full items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs transition-colors ${
                      selected ? 'border-[#E2B657] bg-[#E2B657]/5' : 'border-[#E9ECEF] bg-[#F8F9FA] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        selected ? 'border-[#E2B657] bg-[#E2B657] text-white' : 'border-[#636E72] bg-white'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 truncate font-bold text-[#1E272E]">{p.name}</span>
                    {p.score !== null && <span className="text-[#636E72]">{t('play.points', { n: p.score })}</span>}
                    {p.isWinner && <Trophy className="h-3.5 w-3.5 text-[#F5A623]" aria-label={t('play.winner')} />}
                  </button>
                );
              })}
            </div>

            <p className="mt-3 min-h-4 text-xs text-[#636E72]">
              {myResult ? (
                <>
                  {t('play.shared.myResult')} <strong className="text-[#1E272E]">{resultLabel(myResult)}</strong>
                </>
              ) : (
                t('play.shared.pickHint')
              )}
            </p>

            <button
              id="shared-play-add-btn"
              type="button"
              onClick={handleAdd}
              disabled={myIndex === null || isSaving}
              className="mt-4 w-full rounded-full bg-[#E2B657] py-3 text-xs font-bold text-white transition-colors hover:bg-[#C9A24A] disabled:opacity-40"
            >
              {isSaving ? t('play.saving') : t('play.shared.add')}
            </button>
            <p className="mt-2 text-center text-[10px] text-[#636E72]">{t('play.shared.notShared')}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
