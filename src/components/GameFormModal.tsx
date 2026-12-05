import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Search,
  Plus,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Save,
  HelpCircle,
  Tag,
  AlertCircle,
  Calendar,
  Camera
} from 'lucide-react';
import type { UserGame, SeedGame, GameOwnershipStatus, GameCondition } from '../types';
import { useCatalogGames } from '../data/useCatalogGames';
import { conditionLabel, genreLabel, ownershipLabel } from '../i18n/labels';
import { seedMatchesQuery } from '../utils/titleMatch';
import { storage } from '../services/storage';
import { formatDate, formatLocaleDate, formatPlayerLabel } from '../utils/formatters';
import { applyImageFallback } from '../utils/imageFallback';
import { cleanMemo, cleanTags } from '../utils/shelf';
import { coverLabels } from '../utils/temporaryCover';
import { CoverImage } from './CoverPlaceholder';
import { useDialogA11y } from './useDialogA11y';

interface GameFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (gameData: Omit<UserGame, 'id' | 'createdAt' | 'updatedAt'>, source: { fromSeed: boolean }) => Promise<void>;
  initialGame?: UserGame | null;
  defaultSearchQuery?: string;
  onOpenScan?: () => void;
  /** Opens the photo picker without calling recognition. Used when no scan key is configured. */
  onPickPhoto?: () => void;
}

const OWNERSHIP_OPTIONS: GameOwnershipStatus[] = [
  '보유중',
  '하고 싶음',
  '빌려줌',
  '빌림',
  '판매예정',
  '판매완료',
  '분실',
  '처분'
];

const CONDITION_OPTIONS: GameCondition[] = ['최상', '상', '중', '하', '미개봉'];

const GENRE_PRESETS = [
  '전략',
  '엔진빌딩',
  '일꾼배치',
  '타일배치',
  '덱빌딩',
  '추상전략',
  '파티',
  '블러핑',
  '추리',
  '마피아',
  '주사위',
  '협력',
  '가족',
  '2인전용',
  '경제',
  '셋컬렉션',
  '순발력'
];

export const GameFormModal: React.FC<GameFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialGame,
  defaultSearchQuery = '',
  onOpenScan,
  onPickPhoto
}) => {
  const { t } = useTranslation();
  // Search state (when adding a new game)
  const [searchQuery, setSearchQuery] = useState(defaultSearchQuery);
  const [selectedSeed, setSelectedSeed] = useState<SeedGame | null>(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageSource, setImageSource] = useState('');
  const [imageLicense, setImageLicense] = useState('');
  const [imageCredit, setImageCredit] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [minPlayers, setMinPlayers] = useState(2);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [bestPlayers, setBestPlayers] = useState('');
  const [recommendedAge, setRecommendedAge] = useState(8);
  const [playTime, setPlayTime] = useState(30);
  const [weight, setWeight] = useState(2.0);
  const [publisher, setPublisher] = useState('');

  // Ownership & Condition
  const [ownershipStatus, setOwnershipStatus] = useState<GameOwnershipStatus>('보유중');
  const [condition, setCondition] = useState<GameCondition>('최상');
  const [storageLocation, setStorageLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [tagText, setTagText] = useState('');
  const [memo, setMemo] = useState('');
  const [playCount, setPlayCount] = useState(0);

  // Price & Metas
  const [purchasePrice, setPurchasePrice] = useState<number | ''>('');
  const [originalPrice, setOriginalPrice] = useState<number | ''>('');
  const [marketPrice, setMarketPrice] = useState<number | ''>('');
  const [purchaseDate, setPurchaseDate] = useState(formatDate());
  const [priceSource, setPriceSource] = useState(() => t('game.form.manualSource'));

  // UI accordion for optional deep details
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const recognitionOn = storage.isPhotoRecognitionEnabled();

  // Initialize or reset form
  // biome-ignore lint/correctness/useExhaustiveDependencies: `isOpen` is a trigger so reopening the modal re-initializes the form; the body does not read it
  useEffect(() => {
    if (initialGame) {
      setTitle(initialGame.title || '');
      setTitleEn(initialGame.titleEn || '');
      setImageUrl(initialGame.imageUrl || '');
      setImageSource(initialGame.imageSource || '');
      setImageLicense(initialGame.imageLicense || '');
      setImageCredit(initialGame.imageCredit || '');
      setGenres(initialGame.genre || []);
      setMinPlayers(initialGame.minPlayers || 2);
      setMaxPlayers(initialGame.maxPlayers || 4);
      setBestPlayers(initialGame.bestPlayers || '');
      setRecommendedAge(initialGame.recommendedAge || 8);
      setPlayTime(initialGame.playTime || 30);
      setWeight(initialGame.weight || 2.0);
      setPublisher(initialGame.publisher || '');
      setOwnershipStatus(initialGame.ownershipStatus || '보유중');
      setCondition(initialGame.condition || '최상');
      setStorageLocation(initialGame.storageLocation || '');
      setNotes(initialGame.notes || '');
      setTagText((initialGame.tags || []).join(', '));
      setMemo(initialGame.memo || '');
      setPlayCount(initialGame.playCount || 0);
      setPurchasePrice(initialGame.purchasePrice || '');
      setOriginalPrice(initialGame.originalPrice || '');
      setMarketPrice(initialGame.marketPrice || '');
      setPurchaseDate(initialGame.purchaseDate || formatDate());
      setPriceSource(initialGame.priceMeta?.source || t('game.form.manualSource'));
      setSelectedSeed(null);
    } else {
      // Reset
      setTitle('');
      setTitleEn('');
      setImageUrl('');
      setImageSource('');
      setImageLicense('');
      setImageCredit('');
      setGenres(['전략']);
      setMinPlayers(2);
      setMaxPlayers(4);
      setBestPlayers('');
      setRecommendedAge(8);
      setPlayTime(30);
      setWeight(2.0);
      setPublisher('');
      setOwnershipStatus('보유중');
      setCondition('최상');
      setStorageLocation('');
      setNotes('');
      setTagText('');
      setMemo('');
      setPlayCount(0);
      setPurchasePrice('');
      setOriginalPrice('');
      setMarketPrice('');
      setPurchaseDate(formatDate());
      setPriceSource(t('game.form.manualSource'));
      setSearchQuery(defaultSearchQuery);
      setSelectedSeed(null);
    }
    setFormError(null);
  }, [initialGame, defaultSearchQuery, isOpen, t]);

  // Seed search matching
  const catalog = useCatalogGames();
  const filteredSeeds = searchQuery.trim() ? catalog.filter((g) => seedMatchesQuery(g, searchQuery)) : [];

  const handleSelectSeed = (seed: SeedGame) => {
    setSelectedSeed(seed);
    setTitle(seed.title);
    setTitleEn(seed.titleEn);
    setImageUrl(seed.imageUrl);
    setImageSource(seed.imageSource ?? '');
    setImageLicense(seed.imageLicense ?? '');
    setImageCredit(seed.imageCredit ?? '');
    setGenres([...seed.genre]);
    setMinPlayers(seed.minPlayers ?? 2);
    setMaxPlayers(seed.maxPlayers ?? 4);
    setBestPlayers(seed.bestPlayers ?? '');
    setRecommendedAge(seed.recommendedAge ?? 8);
    setPlayTime(seed.playTime ?? 30);
    setWeight(seed.weight ?? 2.0);
    setPublisher(seed.publisher ?? '');
    if (seed.description) {
      setNotes(seed.description);
    }
  };

  const toggleGenre = (genreTag: string) => {
    if (genres.includes(genreTag)) {
      setGenres(genres.filter((g) => g !== genreTag));
    } else {
      setGenres([...genres, genreTag]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError(t('game.form.nameRequired'));
      return;
    }
    if ((Number(minPlayers) || 1) > (Number(maxPlayers) || 1)) {
      setFormError(t('game.form.playersOrder'));
      return;
    }

    const localeTitleSource =
      selectedSeed && title.trim() === selectedSeed.title
        ? selectedSeed
        : !selectedSeed && initialGame && title.trim() === initialGame.title
          ? initialGame
          : null;

    setIsSubmitting(true);
    setFormError(null);

    try {
      await onSave(
        {
          title: title.trim(),
          titleEn: titleEn.trim(),
          titleDe: localeTitleSource?.titleDe ?? '',
          titleFr: localeTitleSource?.titleFr ?? '',
          titleJa: localeTitleSource?.titleJa ?? '',
          imageUrl: imageUrl.trim(),
          ...(imageCredit.trim()
            ? {
                imageSource: imageSource.trim(),
                imageLicense: imageLicense.trim(),
                imageCredit: imageCredit.trim()
              }
            : {}),
          genre: genres.length > 0 ? genres : ['기타'],
          minPlayers: Number(minPlayers) || 1,
          maxPlayers: Number(maxPlayers) || 4,
          bestPlayers: bestPlayers.trim() || `${minPlayers}~${maxPlayers}인`,
          recommendedAge: Number(recommendedAge) || 8,
          playTime: Number(playTime) || 30,
          weight: Number(weight) || 2.0,
          publisher: publisher.trim(),
          purchaseDate: purchaseDate || formatDate(),
          purchasePrice: Number(purchasePrice) || 0,
          originalPrice: Number(originalPrice) || 0,
          marketPrice: Number(marketPrice) || 0,
          storageLocation: storageLocation.trim(),
          condition,
          tags: cleanTags(tagText),
          notes: notes.trim(),
          memo: cleanMemo(memo),
          ownershipStatus,
          playCount: Number(playCount) || 0,
          priceMeta: {
            source: priceSource.trim() || t('game.form.manualSource'),
            verifiedDate: formatDate(),
            isManual: true
          }
        },
        { fromSeed: selectedSeed !== null }
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('game.form.saveFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  useDialogA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="game-form-modal-overlay"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-form-title"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#898B8D] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[#898B8D] flex items-center justify-between bg-white">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#E2B657] text-white flex items-center justify-center font-bold">
                <Plus className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 id="game-form-title" className="text-base font-black text-[#1E272E]">
                  {initialGame ? t('game.form.editTitle') : t('game.form.addTitle')}
                </h2>
                <p className="text-[11px] text-[#636E72]">{t('game.form.subtitle')}</p>
              </div>
            </div>
            <button
              id="game-form-close-btn"
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="p-1.5 text-[#636E72] hover:text-[#1E272E] rounded-full hover:bg-[#F1F3F5] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body content with scroll */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
            {/* Bulk path: one photo of a shelf instead of filling this form per game.
                Hidden until the server says a key exists, so a 503 does not dead-end the form. */}
            {!initialGame && recognitionOn && onOpenScan && (
              <button
                id="game-form-open-scan-btn"
                type="button"
                onClick={onOpenScan}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#E2B657] p-4 text-left text-[#1A1408] transition-colors hover:bg-[#C9A24A]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1A1408]/10">
                  <Camera className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold">{t('game.form.scanMany')}</span>
                  <span className="block text-[11px] text-[#1A1408]/80">{t('game.form.scanManyHint')}</span>
                </div>
              </button>
            )}
            {!initialGame && !recognitionOn && (
              <div
                id="game-form-scan-unavailable"
                className="w-full p-4 bg-[#F8F9FA] border border-[#898B8D] rounded-2xl text-left"
              >
                <p className="text-xs font-bold text-[#1E272E]">{t('scan.disabled')}</p>
                <p className="text-[11px] text-[#636E72] mt-1 leading-relaxed">{t('game.form.scanOffHint')}</p>
                {onPickPhoto && (
                  <button
                    id="game-form-pick-photo-btn"
                    type="button"
                    onClick={onPickPhoto}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-2 text-[11px] font-bold text-[#1E272E] border border-[#898B8D] hover:border-[#E2B657]"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {t('game.form.pickPhoto')}
                  </button>
                )}
              </div>
            )}

            {/* Step 1: Seed Search Quick Fill (Only for new game) */}
            {!initialGame && (
              <div className="rounded-2xl border border-[#E9ECEF] bg-[#F8F9FA] p-4">
                <label
                  htmlFor="seed-game-search-input"
                  className="block text-xs font-bold text-[#1E272E] mb-1.5 flex items-center gap-1.5"
                >
                  <span>{t('game.form.findSeed')}</span>
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#636E72]"
                    aria-hidden="true"
                  />
                  <input
                    id="seed-game-search-input"
                    type="text"
                    placeholder={t('game.form.seedPlaceholder')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-[#898B8D] rounded-2xl text-xs text-[#1E272E] focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                </div>

                {/* Seed Search Autocomplete Results */}
                {searchQuery.trim() && (
                  <div className="mt-2 max-h-48 overflow-y-auto bg-white rounded-2xl border border-[#898B8D] divide-y divide-[#898B8D] shadow-sm">
                    {filteredSeeds.length > 0 ? (
                      filteredSeeds.map((seed) => (
                        <button
                          key={seed.id}
                          type="button"
                          onClick={() => handleSelectSeed(seed)}
                          className={`w-full p-2.5 flex items-center gap-3 text-left hover:bg-[#F1F3F5] transition-colors ${
                            selectedSeed?.id === seed.id ? 'bg-[#E2B657]/10 font-bold' : ''
                          }`}
                        >
                          <CoverImage
                            title={seed.title}
                            imageUrl={seed.imageUrl}
                            labels={coverLabels(seed)}
                            credit={seed.imageCredit}
                            alt=""
                            className="w-10 h-10 rounded-xl object-cover bg-stone-100 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-black text-[#1E272E] truncate">{seed.title}</span>
                              <span className="text-[10px] text-[#636E72] truncate">{seed.titleEn}</span>
                            </div>
                            <p className="text-[10px] text-[#636E72] truncate">
                              {[
                                seed.genre.join(', '),
                                seed.minPlayers && seed.maxPlayers
                                  ? formatPlayerLabel(`${seed.minPlayers}~${seed.maxPlayers}인`)
                                  : '',
                                seed.playTime ? t('duration.minutes_other', { count: seed.playTime }) : ''
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-[#E2B657] shrink-0 bg-[#E2B657]/10 px-2.5 py-1 rounded-full">
                            {t('game.form.choose')}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="p-3 text-center text-xs text-[#636E72]">
                        {t('game.form.seedEmpty', { query: searchQuery })}{' '}
                        <button
                          type="button"
                          onClick={() => setTitle(searchQuery)}
                          className="text-[#E2B657] font-bold underline ml-1"
                        >
                          {t('game.form.manualEntry')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Error banner */}
            {formError && (
              <div className="p-3 bg-[#FEEBEC] border border-[#EB4D4B]/30 rounded-2xl text-[#EB4D4B] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Main Required Fields */}
            <div className="space-y-4">
              {/* Game Title */}
              <div>
                <label htmlFor="game-input-title" className="block text-xs font-bold text-[#1E272E] mb-1">
                  {t('game.form.titleKo')} <span className="text-[#EB4D4B]">*</span>
                </label>
                <input
                  id="game-input-title"
                  type="text"
                  required
                  placeholder={t('game.form.titlePlaceholder')}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs font-medium text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] transition-colors"
                />
              </div>

              {/* English Title & Publisher */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="game-input-title-en" className="block text-xs font-bold text-[#1E272E] mb-1">
                    {t('game.form.titleEn')}
                  </label>
                  <input
                    id="game-input-title-en"
                    type="text"
                    placeholder={t('game.form.titleEnPlaceholder')}
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="game-input-publisher" className="block text-xs font-bold text-[#1E272E] mb-1">
                    {t('game.form.publisher')}
                  </label>
                  <input
                    id="game-input-publisher"
                    type="text"
                    placeholder={t('game.form.publisherPlaceholder')}
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                </div>
              </div>

              {/* Box Art Image URL */}
              <div>
                <label
                  htmlFor="game-input-image-url"
                  className="block text-xs font-bold text-[#1E272E] mb-1 flex items-center justify-between"
                >
                  <span>{t('game.form.imageUrl')}</span>
                  <span className="text-[10px] text-[#636E72] font-normal">{t('game.form.imageHint')}</span>
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <ImageIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#636E72]" />
                    <input
                      id="game-input-image-url"
                      type="url"
                      placeholder="https://..."
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] transition-colors"
                    />
                  </div>
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt={t('game.form.previewAlt')}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover border border-[#898B8D] shrink-0"
                      onError={applyImageFallback}
                    />
                  )}
                </div>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-[#1E272E]">{t('game.form.myTags')}</span>
                <input
                  id="game-input-tags"
                  value={tagText}
                  onChange={(event) => setTagText(event.target.value)}
                  placeholder={t('game.form.tagsPlaceholder')}
                  className="w-full rounded-2xl border border-[#898B8D] bg-[#F1F3F5] px-3 py-2 text-xs text-[#1E272E]"
                />
              </label>

              {/* Ownership Status & Condition */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="game-select-ownership" className="block text-xs font-bold text-[#1E272E] mb-1">
                    {t('game.form.ownership')} <span className="text-[#EB4D4B]">*</span>
                  </label>
                  <select
                    id="game-select-ownership"
                    value={ownershipStatus}
                    onChange={(e) => setOwnershipStatus(e.target.value as GameOwnershipStatus)}
                    className="w-full px-3 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs font-bold text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  >
                    {OWNERSHIP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {ownershipLabel(opt)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="game-select-condition" className="block text-xs font-bold text-[#1E272E] mb-1">
                    {t('game.form.condition')}
                  </label>
                  <select
                    id="game-select-condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as GameCondition)}
                    className="w-full px-3 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs font-medium text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  >
                    {CONDITION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {conditionLabel(opt)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Purchase Date & Storage Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-[#F8F9FA] rounded-2xl border border-[#898B8D]">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="game-input-purchase-date"
                      className="text-xs font-bold text-[#1E272E] flex items-center gap-1"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#E2B657]" />
                      <span>{t('game.form.purchaseDate')}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setPurchaseDate(formatDate())}
                      className="text-[10px] text-[#E2B657] hover:underline font-bold"
                    >
                      {t('game.form.today')}
                    </button>
                  </div>
                  <input
                    id="game-input-purchase-date"
                    type="text"
                    placeholder="YYYY.MM.DD"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#898B8D] rounded-2xl text-xs font-bold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                  {/* Quick date presets */}
                  <div className="flex items-center gap-1 mt-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={() => setPurchaseDate(formatDate())}
                      className="px-2 py-0.5 rounded-md text-[10px] bg-white border border-[#898B8D] hover:bg-[#F1F3F5] text-[#636E72] font-bold shrink-0"
                    >
                      {t('game.form.todayDated', { date: formatLocaleDate() })}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setMonth(d.getMonth() - 1);
                        const ym = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
                        setPurchaseDate(ym);
                      }}
                      className="px-2 py-0.5 rounded-md text-[10px] bg-white border border-[#898B8D] hover:bg-[#F1F3F5] text-[#636E72] font-medium shrink-0"
                    >
                      {t('game.form.monthAgo')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setFullYear(d.getFullYear() - 1);
                        const ym = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
                        setPurchaseDate(ym);
                      }}
                      className="px-2 py-0.5 rounded-md text-[10px] bg-white border border-[#898B8D] hover:bg-[#F1F3F5] text-[#636E72] font-medium shrink-0"
                    >
                      {t('game.form.yearAgo')}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="game-input-storage-location" className="block text-xs font-bold text-[#1E272E] mb-1">
                    {t('game.form.storage')}
                  </label>
                  <input
                    id="game-input-storage-location"
                    type="text"
                    placeholder={t('game.form.storagePlaceholder')}
                    value={storageLocation}
                    onChange={(e) => setStorageLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#898B8D] rounded-2xl text-xs text-[#1E272E] focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                  <p className="text-[10px] text-[#636E72] mt-1.5">{t('game.form.storageHint')}</p>
                </div>
              </div>

              {/* Genre tag chips */}
              <fieldset className="border-0 p-0 m-0 min-w-0">
                <legend className="block text-xs font-bold text-[#1E272E] mb-1 flex items-center gap-1">
                  <Tag className="w-3 h-3 text-[#636E72]" />
                  <span>{t('game.form.genres')}</span>
                </legend>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 bg-[#F1F3F5] rounded-2xl border border-[#898B8D]">
                  {GENRE_PRESETS.map((g) => {
                    const isSelected = genres.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleGenre(g)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                          isSelected
                            ? 'bg-[#E2B657] text-white shadow-xs'
                            : 'bg-white text-[#636E72] hover:bg-[#E9ECEF] border border-[#898B8D]'
                        }`}
                      >
                        {genreLabel(g)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Players, Time, Weight */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="game-input-min-players" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                    {t('game.form.minPlayers')}
                  </label>
                  <input
                    id="game-input-min-players"
                    type="number"
                    min="1"
                    max="30"
                    value={minPlayers}
                    onChange={(e) => setMinPlayers(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs font-bold text-center focus:bg-white focus:outline-hidden focus:border-[#E2B657]"
                  />
                </div>
                <div>
                  <label htmlFor="game-input-max-players" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                    {t('game.form.maxPlayers')}
                  </label>
                  <input
                    id="game-input-max-players"
                    type="number"
                    min="1"
                    max="30"
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs font-bold text-center focus:bg-white focus:outline-hidden focus:border-[#E2B657]"
                  />
                </div>
                <div>
                  <label htmlFor="game-input-playtime" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                    {t('game.form.playTime')}
                  </label>
                  <input
                    id="game-input-playtime"
                    type="number"
                    step="5"
                    min="5"
                    value={playTime}
                    onChange={(e) => setPlayTime(Number(e.target.value))}
                    className="w-full px-2.5 py-2 bg-[#F1F3F5] border border-[#898B8D] rounded-2xl text-xs font-bold text-center focus:bg-white focus:outline-hidden focus:border-[#E2B657]"
                  />
                </div>
              </div>
            </div>

            {/* Advanced & Price Details Accordion */}
            <div className="border-t border-[#898B8D] pt-3">
              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between py-2 text-xs font-bold text-[#1E272E] hover:text-[#E2B657] transition-colors"
              >
                <span>{t('game.form.advanced')}</span>
                {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showAdvanced && (
                <div className="space-y-4 pt-3 mt-1 bg-[#F8F9FA] p-4 rounded-2xl border border-[#898B8D] text-xs">
                  {/* Difficulty / Weight & Best Players */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="game-input-weight" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                        {t('game.form.weight')}
                      </label>
                      <input
                        id="game-input-weight"
                        type="number"
                        step="0.1"
                        min="1.0"
                        max="5.0"
                        value={weight}
                        onChange={(e) => setWeight(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white border border-[#898B8D] rounded-2xl text-xs text-[#1E272E]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="game-input-best-players"
                        className="block text-[11px] font-bold text-[#1E272E] mb-1"
                      >
                        {t('game.form.bestPlayers')}
                      </label>
                      <input
                        id="game-input-best-players"
                        type="text"
                        placeholder={t('game.form.bestPlayersPlaceholder')}
                        value={bestPlayers}
                        onChange={(e) => setBestPlayers(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-[#898B8D] rounded-2xl text-xs text-[#1E272E]"
                      />
                    </div>
                  </div>

                  {/* Price info (manual entry disclaimer) */}
                  <div className="p-4 bg-white rounded-2xl border border-[#898B8D] space-y-2 shadow-sm">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E272E]">
                      <HelpCircle className="w-3.5 h-3.5 text-[#E2B657]" />
                      <span>{t('game.form.priceHonesty')}</span>
                    </div>
                    <p className="text-[10px] text-[#636E72] leading-relaxed">{t('game.form.priceHonestyBody')}</p>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div>
                        <label
                          htmlFor="game-input-purchase-price"
                          className="block text-[10px] font-bold text-[#1E272E] mb-1"
                        >
                          {t('game.form.purchasePrice')}
                        </label>
                        <input
                          id="game-input-purchase-price"
                          type="number"
                          placeholder="0"
                          value={purchasePrice}
                          onChange={(e) => setPurchasePrice(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 bg-[#F1F3F5] border border-[#898B8D] rounded-xl text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="game-input-original-price"
                          className="block text-[10px] font-bold text-[#1E272E] mb-1"
                        >
                          {t('game.form.listPrice')}
                        </label>
                        <input
                          id="game-input-original-price"
                          type="number"
                          placeholder="0"
                          value={originalPrice}
                          onChange={(e) => setOriginalPrice(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 bg-[#F1F3F5] border border-[#898B8D] rounded-xl text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="game-input-market-price"
                          className="block text-[10px] font-bold text-[#1E272E] mb-1"
                        >
                          {t('game.form.marketPrice')}
                        </label>
                        <input
                          id="game-input-market-price"
                          type="number"
                          placeholder="0"
                          value={marketPrice}
                          onChange={(e) => setMarketPrice(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 bg-[#F1F3F5] border border-[#898B8D] rounded-xl text-xs font-bold"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="game-input-price-source"
                        className="block text-[10px] font-bold text-[#1E272E] mb-1"
                      >
                        {t('game.form.priceSource')}
                      </label>
                      <input
                        id="game-input-price-source"
                        type="text"
                        placeholder={t('game.form.priceSourcePlaceholder')}
                        value={priceSource}
                        onChange={(e) => setPriceSource(e.target.value)}
                        className="w-full px-3 py-1.5 bg-[#F1F3F5] border border-[#898B8D] rounded-xl text-[11px]"
                      />
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label htmlFor="game-input-notes" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                      {t('game.form.notes')}
                    </label>
                    <textarea
                      id="game-input-notes"
                      rows={2}
                      placeholder={t('game.form.notesPlaceholder')}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full p-2.5 bg-white border border-[#898B8D] rounded-2xl text-xs text-[#1E272E]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer CTA */}
          <div className="p-4 border-t border-[#898B8D] bg-white flex items-center justify-end gap-2">
            <button
              id="game-form-cancel-btn"
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-5 py-3 text-xs font-bold text-[#636E72] hover:bg-[#F1F3F5] rounded-full transition-colors disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              id="game-form-save-btn"
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-6 py-3 bg-[#E2B657] hover:bg-[#C9A24A] active:bg-[#C9A24A] text-white text-xs font-bold rounded-full transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? t('game.form.saving')
                  : initialGame
                    ? t('game.form.savedEdit')
                    : t('game.form.addToMine')}
              </span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
