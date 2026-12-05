import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { X, Camera, Loader2, AlertCircle, Check, RotateCw, ArrowDown, ArrowRight } from 'lucide-react';
import type { UserGame } from '../types';
import { formatDate } from '../utils/formatters';
import { storage } from '../services/storage';
import {
  fetchScanAvailable,
  scanGamePhotos,
  type ScanCandidate,
  ScanConsentRequiredError,
  ScanDisabledError,
  ScanFailedError,
  ScanNotConfiguredError,
  type TitleOrientation,
  MAX_SCAN_IMAGES
} from '../services/gameScanner';
import { translate } from '../i18n/translate';
import { normalizeTitle } from '../utils/titleMatch';
import { useDialogA11y } from './useDialogA11y';

type NewGame = Omit<UserGame, 'id' | 'createdAt' | 'updatedAt'>;

/** Applied to a title the seed list does not contain, so the card is usable before it is filled in. */
const UNMATCHED_DEFAULTS = {
  genre: ['미분류'],
  minPlayers: 1,
  maxPlayers: 4,
  recommendedAge: 8,
  playTime: 30,
  weight: 2.0
} as const;

const ORIENTATION_LABEL: Record<TitleOrientation, { key: string; Icon: typeof ArrowRight }> = {
  horizontal: { key: 'game.scan.horizontal', Icon: ArrowRight },
  vertical: { key: 'game.scan.vertical', Icon: ArrowDown },
  rotated: { key: 'game.scan.rotated', Icon: RotateCw }
};

interface GameScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** False when the server has no scan key. A chosen photo stays on the device. */
  allowRecognition: boolean;
  onManualEntry: () => void;
  existingGames: UserGame[];
  onRegister: (games: NewGame[]) => Promise<void>;
}

export const GameScanModal: React.FC<GameScanModalProps> = ({
  isOpen,
  onClose,
  allowRecognition,
  onManualEntry,
  existingGames,
  onRegister
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [hasConsent, setHasConsent] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ScanCandidate[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [excluded, setExcluded] = useState<Record<string, boolean>>({});
  const [manualEntry, setManualEntry] = useState(false);
  const [pickedLabel, setPickedLabel] = useState('');

  const ownedTitles = useMemo(() => new Set(existingGames.map((g) => normalizeTitle(g.title))), [existingGames]);

  const reset = useCallback(() => {
    setCandidates([]);
    setTitles({});
    setExcluded({});
    setError(null);
    setIsScanning(false);
    setIsSaving(false);
    setManualEntry(false);
    setPickedLabel('');
  }, []);

  const handleClose = useCallback(() => {
    reset();
    setConsentChecked(false);
    onClose();
  }, [reset, onClose]);

  const recognitionOn = allowRecognition && storage.isPhotoRecognitionEnabled();
  useDialogA11y(isOpen, handleClose, dialogRef);

  useEffect(() => {
    if (!isOpen) return;
    setHasConsent(storage.hasPhotoScanConsent());
    setConsentChecked(false);
  }, [isOpen]);

  const handleFiles = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const picked = event.target.files;
      const files: File[] = [];
      for (let i = 0; i < (picked?.length ?? 0); i += 1) {
        const file = picked?.item(i);
        if (file) files.push(file);
      }
      event.target.value = '';
      if (files.length === 0) return;

      const label = files.map((file) => file.name).join(', ');
      setPickedLabel(label);
      if (!recognitionOn || !storage.hasPhotoScanConsent()) {
        setManualEntry(!recognitionOn);
        setError(null);
        setCandidates([]);
        return;
      }
      const ready = await fetchScanAvailable();
      if (!ready) {
        setManualEntry(true);
        setError(null);
        setCandidates([]);
        return;
      }

      setIsScanning(true);
      setError(null);
      setManualEntry(false);
      setCandidates([]);
      try {
        const found = await scanGamePhotos(files);
        if (found.length === 0) {
          setError(t('game.scan.noneFound'));
        }
        setCandidates(found);
        setTitles(Object.fromEntries(found.map((c) => [c.id, c.match?.game.title ?? c.detection.title])));
      } catch (err) {
        if (err instanceof ScanNotConfiguredError || err instanceof ScanDisabledError) {
          setManualEntry(true);
          setError(null);
          return;
        }
        if (err instanceof ScanConsentRequiredError) {
          setHasConsent(false);
          setError(null);
          return;
        }
        setError(
          err instanceof ScanFailedError ? err.message : err instanceof Error ? err.message : translate('scan.failed')
        );
      } finally {
        setIsScanning(false);
      }
    },
    [recognitionOn, t]
  );

  const selected = useMemo(
    () => candidates.filter((c) => !excluded[c.id] && (titles[c.id] ?? '').trim().length > 0),
    [candidates, excluded, titles]
  );

  const handleRegister = useCallback(async () => {
    if (selected.length === 0) return;
    setIsSaving(true);
    setError(null);

    const games: NewGame[] = selected.map((candidate) => {
      const title = (titles[candidate.id] ?? '').trim();
      const seed = candidate.match?.game;
      return {
        title,
        titleEn: seed?.titleEn ?? candidate.detection.titleEn ?? '',
        ...(seed && title === seed.title
          ? {
              ...(seed.titleDe ? { titleDe: seed.titleDe } : {}),
              ...(seed.titleFr ? { titleFr: seed.titleFr } : {}),
              ...(seed.titleJa ? { titleJa: seed.titleJa } : {})
            }
          : {}),
        imageUrl: seed?.imageUrl ?? '',
        ...(seed?.imageCredit
          ? {
              imageSource: seed.imageSource,
              imageLicense: seed.imageLicense,
              imageCredit: seed.imageCredit
            }
          : {}),
        genre: seed ? [...seed.genre] : [...UNMATCHED_DEFAULTS.genre],
        minPlayers: seed?.minPlayers ?? UNMATCHED_DEFAULTS.minPlayers,
        maxPlayers: seed?.maxPlayers ?? UNMATCHED_DEFAULTS.maxPlayers,
        bestPlayers: seed?.bestPlayers ?? '',
        recommendedAge: seed?.recommendedAge ?? UNMATCHED_DEFAULTS.recommendedAge,
        playTime: seed?.playTime ?? UNMATCHED_DEFAULTS.playTime,
        weight: seed?.weight ?? UNMATCHED_DEFAULTS.weight,
        publisher: seed?.publisher ?? '',
        purchaseDate: formatDate(),
        purchasePrice: 0,
        originalPrice: 0,
        marketPrice: 0,
        storageLocation: '',
        condition: '상',
        tags: seed ? [...seed.genre] : [...UNMATCHED_DEFAULTS.genre],
        notes: seed?.description ?? t('game.scan.defaultNotes'),
        ownershipStatus: '보유중',
        playCount: 0,
        priceMeta: { source: t('game.scan.registeredSource'), verifiedDate: formatDate(), isManual: false }
      };
    });

    try {
      await onRegister(games);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('game.scan.registerFailed'));
    } finally {
      setIsSaving(false);
    }
  }, [selected, titles, onRegister, reset, onClose, t]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            ref={dialogRef}
            id="scan-modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scan-modal-title"
            tabIndex={-1}
            className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl"
          >
            <div className="flex items-start justify-between p-4 sm:p-6 border-b border-[#E9ECEF] shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-[#4834D4]/10 text-[#4834D4] flex items-center justify-center">
                  <Camera className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 id="scan-modal-title" className="text-base font-black text-[#1E272E]">
                    {t('game.scan.title')}
                  </h2>
                  <p className="text-[11px] text-[#636E72]">{t('game.scan.subtitle')}</p>
                </div>
              </div>
              <button
                id="scan-modal-close-btn"
                type="button"
                aria-label={t('common.close')}
                onClick={handleClose}
                className="p-1.5 text-[#636E72] hover:text-[#1E272E] rounded-full hover:bg-[#F1F3F5] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
              <input
                id="scan-file-input"
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFiles}
                className="hidden"
              />

              {candidates.length === 0 && !isScanning && !manualEntry && recognitionOn && !hasConsent && (
                <div
                  id="scan-consent-dialog"
                  className="space-y-3 rounded-2xl border border-[#C6B48A] bg-[#F6EBD4] p-4"
                >
                  <h3 className="text-sm font-medium text-[#1C160E]">{t('game.scan.consentTitle')}</h3>
                  <p className="text-xs leading-relaxed text-[#1C160E]">
                    {t('game.scan.consentBody', { count: MAX_SCAN_IMAGES })}
                  </p>
                  <label
                    className="flex min-h-12 items-center gap-2 text-xs text-[#1C160E]"
                    htmlFor="scan-consent-check"
                  >
                    <input
                      id="scan-consent-check"
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(event) => setConsentChecked(event.target.checked)}
                    />
                    {t('game.scan.consentChecked')}
                  </label>
                  <div className="flex gap-2">
                    <button
                      id="scan-consent-decline"
                      type="button"
                      onClick={handleClose}
                      className="min-h-12 flex-1 rounded-full bg-[#243044] px-3 text-xs font-medium text-[#F6EBD4]"
                    >
                      {t('game.scan.decline')}
                    </button>
                    <button
                      id="scan-consent-confirm"
                      type="button"
                      disabled={!consentChecked}
                      onClick={() => {
                        storage.grantPhotoScanConsent();
                        setHasConsent(true);
                        setConsentChecked(false);
                      }}
                      className="btn-gold min-h-12 flex-1 rounded-full px-3 text-xs font-medium disabled:opacity-50"
                    >
                      {t('game.scan.accept')}
                    </button>
                  </div>
                </div>
              )}

              {candidates.length === 0 && !isScanning && !manualEntry && (!recognitionOn || hasConsent) && (
                <button
                  id="scan-pick-photos-btn"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-10 border-2 border-dashed border-[#E9ECEF] hover:border-[#4834D4] rounded-2xl flex flex-col items-center gap-2 transition-colors"
                >
                  <Camera className="w-7 h-7 text-[#636E72]" />
                  <span className="text-xs font-bold text-[#1E272E]">
                    {t('game.scan.pick', { count: MAX_SCAN_IMAGES })}
                  </span>
                  <span className="text-[11px] text-[#636E72]">
                    {allowRecognition ? t('game.scan.recognizeAll') : t('game.scan.stayOnDevice')}
                  </span>
                </button>
              )}

              {manualEntry && (
                <div id="scan-manual-fallback" className="rounded-2xl border border-[#898B8D] bg-[#F8F9FA] p-4">
                  <p className="text-xs font-bold text-[#1E272E]">{t('game.scan.notRead')}</p>
                  <p className="mt-1 break-all text-[11px] leading-relaxed text-[#636E72]">
                    {t('game.scan.notSent')}
                    {pickedLabel ? t('game.scan.pickedFile', { name: pickedLabel }) : ''}
                  </p>
                  <button
                    id="scan-manual-entry-btn"
                    type="button"
                    onClick={onManualEntry}
                    className="mt-3 inline-flex rounded-full bg-[#4834D4] px-4 py-2.5 text-[11px] font-bold text-white"
                  >
                    {t('game.form.manualEntry')}
                  </button>
                </div>
              )}

              {isScanning && (
                <div className="py-12 flex flex-col items-center gap-3">
                  <Loader2 className="w-7 h-7 text-[#4834D4] animate-spin" />
                  <span className="text-xs font-bold text-[#1E272E]">{t('game.scan.reading')}</span>
                  <span className="text-[11px] text-[#636E72]">{t('game.scan.mayTake')}</span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 p-3 bg-[#FDECEA] border border-[#F5C6C2] rounded-2xl">
                  <AlertCircle className="w-4 h-4 text-[#C0392B] shrink-0 mt-0.5" />
                  <p className="text-[11px] text-[#C0392B] leading-relaxed whitespace-pre-line break-all">{error}</p>
                </div>
              )}

              {candidates.length > 0 && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1E272E]">
                      {t('game.scan.summary', { found: candidates.length, selected: selected.length })}
                    </span>
                    <button
                      id="scan-rescan-btn"
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-bold text-[#4834D4] hover:underline"
                    >
                      {t('game.scan.retake')}
                    </button>
                  </div>

                  <div className="space-y-2">
                    {candidates.map((candidate) => {
                      const title = titles[candidate.id] ?? '';
                      const isOff = !!excluded[candidate.id];
                      const owned = ownedTitles.has(normalizeTitle(title));
                      const { key: orientKey, Icon: OrientIcon } = ORIENTATION_LABEL[candidate.detection.orientation];

                      return (
                        <div
                          key={candidate.id}
                          className={`p-3 rounded-[20px] border transition-colors ${
                            isOff ? 'border-[#E9ECEF] bg-[#F8F9FA] opacity-60' : 'border-[#E9ECEF] bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              aria-label={isOff ? t('game.scan.include') : t('game.scan.exclude')}
                              onClick={() => setExcluded((prev) => ({ ...prev, [candidate.id]: !prev[candidate.id] }))}
                              className={`w-5 h-5 mt-0.5 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                                isOff ? 'border-[#CED4DA] bg-white' : 'border-[#4834D4] bg-[#4834D4] text-white'
                              }`}
                            >
                              {!isOff && <Check className="w-3 h-3 stroke-[3]" />}
                            </button>

                            <div className="flex-1 min-w-0">
                              <input
                                id={`scan-title-${candidate.id}`}
                                type="text"
                                value={title}
                                onChange={(e) => setTitles((prev) => ({ ...prev, [candidate.id]: e.target.value }))}
                                className="w-full px-2.5 py-1.5 bg-[#F8F9FA] border border-[#E9ECEF] rounded-xl text-xs font-bold text-[#1E272E] focus:outline-hidden focus:border-[#4834D4] transition-colors"
                              />

                              <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                                {candidate.match ? (
                                  <span className="px-2 py-0.5 bg-[#E8F3ED] text-[#1B6B43] rounded-full text-[10px] font-bold">
                                    {t('game.scan.seedMatch', { percent: Math.round(candidate.match.score * 100) })}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-[#FBF3E2] text-[#8A6516] rounded-full text-[10px] font-bold">
                                    {t('game.scan.newGame')}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 bg-[#F1F3F5] text-[#636E72] rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                                  <OrientIcon className="w-2.5 h-2.5" />
                                  {t(orientKey)}
                                </span>
                                {owned && (
                                  <span className="px-2 py-0.5 bg-[#FDECEA] text-[#C0392B] rounded-full text-[10px] font-bold">
                                    {t('game.scan.alreadyOwned')}
                                  </span>
                                )}
                              </div>

                              {candidate.detection.title !== title && (
                                <p className="text-[10px] text-[#636E72] mt-1">
                                  {t('game.scan.readValue', { title: candidate.detection.title })}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {candidates.length > 0 && (
              <div className="p-4 sm:p-6 border-t border-[#E9ECEF] flex gap-2 shrink-0">
                <button
                  id="scan-cancel-btn"
                  type="button"
                  onClick={handleClose}
                  disabled={isSaving}
                  className="px-4 py-3 rounded-full text-xs font-bold text-[#636E72] hover:bg-[#F1F3F5] transition-colors disabled:opacity-50"
                >
                  {t('common.cancel')}
                </button>
                <button
                  id="scan-register-btn"
                  type="button"
                  onClick={handleRegister}
                  disabled={isSaving || selected.length === 0}
                  className="flex-1 py-3 bg-[#4834D4] text-white rounded-full text-xs font-bold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSaving ? t('game.scan.registering') : t('game.scan.registerCount', { count: selected.length })}
                  </span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
