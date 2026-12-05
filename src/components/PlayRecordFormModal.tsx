import type React from 'react';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Trash2,
  RotateCw,
  Trophy,
  Users,
  MapPin,
  Calendar,
  Clock,
  Star,
  Camera,
  Save,
  AlertCircle,
  Search,
  ChevronRight,
  Dices
} from 'lucide-react';
import type { PlayRecord, PlayParticipant, PlayPhoto, UserGame, MyGameResult } from '../types';
import { useCatalogGames } from '../data/useCatalogGames';
import { resultLabel } from '../i18n/labels';
import { getLanguage } from '../i18n/language';
import { lookup } from '../i18n/messages';
import { formatDate, formatCurrentTime, calculateDurationMinutes, formatDuration } from '../utils/formatters';
import { matchesAnyTitle } from '../utils/titleMatch';
import { compressImage, rotateDataUrl } from '../utils/imageCompressor';
import { applyImageFallback } from '../utils/imageFallback';
import { coverLabels } from '../utils/temporaryCover';
import { CoverImage } from './CoverPlaceholder';
import { useDialogA11y } from './useDialogA11y';

interface PlayRecordFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (playData: Omit<PlayRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  userGames: UserGame[];
  initialPlay?: PlayRecord | null;
  preselectedGame?: UserGame | null;
  /** Newest first. */
  pastPlays?: PlayRecord[];
}

const MY_RESULT_OPTIONS: MyGameResult[] = ['승리', '패배', '무승부', '참여'];

const NO_PLAYS: PlayRecord[] = [];
const MAX_COMPANION_CHIPS = 8;

function matchesNumberedTemplate(template: string | undefined, name: string): boolean {
  if (!template?.includes('{{n}}')) return false;
  const source = template.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\\\{n\\\}\\\}/g, '\\d+');
  return new RegExp(`^${source}$`).test(name);
}

const isPlaceholderName = (name: string) => {
  const trimmed = name.trim();
  if (!trimmed) return true;
  const templates = [
    lookup('ko', 'play.companionName'),
    lookup(getLanguage(), 'play.companionName'),
    lookup('ko', 'play.playerName'),
    lookup(getLanguage(), 'play.playerName')
  ];
  return templates.some((template) => matchesNumberedTemplate(template, trimmed));
};

const isMe = (p: PlayParticipant) =>
  p.id === 'p_me' || p.name === lookup('ko', 'play.selfName') || p.name === lookup(getLanguage(), 'play.selfName');

// No result is preselected: a default of '승리' got saved unchanged and inflated win rates.
const newPlayParticipants = (selfName: string, companionName: string): PlayParticipant[] => [
  { id: 'p_me', name: selfName, score: null, rank: null, isWinner: false, notes: '' },
  { id: 'p_2', name: companionName, score: null, rank: null, isWinner: false, notes: '' }
];

/** Null when no winner is marked yet, so the user's explicit result choice is kept. */
const deriveMyResult = (participants: PlayParticipant[]): MyGameResult | null => {
  const winners = participants.filter((p) => p.isWinner);
  if (winners.length === 0) return null;
  return winners.some(isMe) ? '승리' : '패배';
};

const LOCATION_IDS = ['cafe', 'home', 'friend', 'club', 'partyRoom', 'hideout'] as const;

export const PlayRecordFormModal: React.FC<PlayRecordFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  userGames,
  initialPlay,
  preselectedGame,
  pastPlays = NO_PLAYS
}) => {
  const { t } = useTranslation();
  const freshParticipants = () => newPlayParticipants(t('play.selfName'), t('play.companionName', { n: 1 }));
  // Game Selection State
  const [gameId, setGameId] = useState<string | null>(null);
  const [gameTitle, setGameTitle] = useState('');
  const [gameTitleEn, setGameTitleEn] = useState('');
  const [gameImageUrl, setGameImageUrl] = useState('');
  const [gameSearchQuery, setGameSearchQuery] = useState('');
  const [isSelectingGame, setIsSelectingGame] = useState(false);
  const [searchCategory, setSearchCategory] = useState<'all' | 'db' | 'owned'>('all');

  // Date, Time & Place
  const [playDate, setPlayDate] = useState(formatDate());
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('20:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [location, setLocation] = useState(() => t('play.locations.cafe'));

  // Participants
  const [participants, setParticipants] = useState<PlayParticipant[]>(freshParticipants);
  const [myResult, setMyResult] = useState<MyGameResult | null>(null);
  const [isTeamPlay, setIsTeamPlay] = useState(false);
  const [hasExpansion, setHasExpansion] = useState(false);
  const [expansionName, setExpansionName] = useState('');

  // Rating & Review
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');

  // Photos (Max 6)
  const [photos, setPhotos] = useState<PlayPhoto[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Auto calculate duration when times change
  useEffect(() => {
    const mins = calculateDurationMinutes(startTime, endTime);
    setDurationMinutes(mins);
  }, [startTime, endTime]);

  // Reset or initialize on open
  // biome-ignore lint/correctness/useExhaustiveDependencies: `isOpen` and `userGames` are triggers (re-initialize when the modal opens or the game list changes); the body does not read them
  useEffect(() => {
    if (initialPlay) {
      setGameId(initialPlay.gameId || null);
      setGameTitle(initialPlay.gameTitle || '');
      setGameTitleEn('');
      setGameImageUrl(initialPlay.gameImageUrl || '');
      setPlayDate(initialPlay.date || formatDate());
      setStartTime(initialPlay.startTime || '19:00');
      setEndTime(initialPlay.endTime || '20:00');
      setDurationMinutes(initialPlay.durationMinutes || 60);
      setLocation(initialPlay.location || t('play.locations.cafe'));
      setParticipants(
        initialPlay.participants && initialPlay.participants.length > 0
          ? initialPlay.participants
          : [{ id: 'p_me', name: t('play.selfName'), score: null, rank: 1, isWinner: true }]
      );
      setMyResult(initialPlay.myResult || null);
      setIsTeamPlay(initialPlay.isTeamPlay || false);
      setHasExpansion(initialPlay.hasExpansion || false);
      setExpansionName(initialPlay.expansionName || '');
      setRating(initialPlay.rating || 5);
      setReview(initialPlay.review || '');
      setPhotos(initialPlay.photos || []);
      setIsSelectingGame(false);
    } else if (preselectedGame) {
      setGameId(preselectedGame.id);
      setGameTitle(preselectedGame.title);
      setGameTitleEn(preselectedGame.titleEn || '');
      setGameImageUrl(preselectedGame.imageUrl);
      setPlayDate(formatDate());
      setStartTime(formatCurrentTime());

      // Auto end time based on game's typical play time
      const now = new Date();
      now.setMinutes(now.getMinutes() + (preselectedGame.playTime || 45));
      const eH = String(now.getHours()).padStart(2, '0');
      const eM = String(now.getMinutes()).padStart(2, '0');
      setEndTime(`${eH}:${eM}`);

      setLocation(preselectedGame.storageLocation ? t('play.locations.home') : t('play.locations.cafe'));
      setParticipants(freshParticipants());
      setMyResult(null);
      setIsTeamPlay(false);
      setHasExpansion(false);
      setExpansionName('');
      setRating(5);
      setReview('');
      setPhotos([]);
      setIsSelectingGame(false);
    } else {
      // Default: Clean start with Search Mode open so user can search cafe games or owned games
      setGameId(null);
      setGameTitle('');
      setGameTitleEn('');
      setGameImageUrl('');
      setPlayDate(formatDate());
      setStartTime(formatCurrentTime());

      const now = new Date();
      now.setMinutes(now.getMinutes() + 60);
      const eH = String(now.getHours()).padStart(2, '0');
      const eM = String(now.getMinutes()).padStart(2, '0');
      setEndTime(`${eH}:${eM}`);

      setLocation(t('play.locations.cafe'));
      setParticipants(freshParticipants());
      setMyResult(null);
      setIsTeamPlay(false);
      setHasExpansion(false);
      setExpansionName('');
      setRating(5);
      setReview('');
      setPhotos([]);
      setIsSelectingGame(true); // Open search directly for easy typing/search!
    }
    setFormError(null);
    setGameSearchQuery('');
  }, [initialPlay, preselectedGame, userGames, isOpen]);

  const catalog = useCatalogGames();
  // Combined Search Catalog (User games + Full DB Seed games)
  const combinedCatalog = useMemo(() => {
    // 1. User owned games
    const ownedItems = userGames.map((ug) => ({
      id: ug.id,
      isOwned: true,
      title: ug.title,
      titleEn: ug.titleEn || '',
      titleDe: ug.titleDe || '',
      titleFr: ug.titleFr || '',
      titleJa: ug.titleJa || '',
      imageUrl: ug.imageUrl,
      genre: ug.genre || [],
      minPlayers: ug.minPlayers,
      maxPlayers: ug.maxPlayers,
      playTime: ug.playTime || 45,
      weight: ug.weight || 2.0,
      aliases: [] as string[],
      publisher: ug.publisher || '',
      storageLocation: ug.storageLocation || ''
    }));

    // 2. Seed Games (marking whether user already owns them)
    const seedItems = catalog
      .filter(
        (sg) =>
          !userGames.some((ug) => {
            const owned = ug.title.toLowerCase();
            return (
              owned === sg.title.toLowerCase() || (sg.aliases ?? []).some((alias) => alias.toLowerCase() === owned)
            );
          })
      )
      .map((sg) => ({
        id: sg.id,
        isOwned: false,
        title: sg.title,
        titleEn: sg.titleEn || '',
        titleDe: sg.titleDe || '',
        titleFr: sg.titleFr || '',
        titleJa: sg.titleJa || '',
        imageUrl: sg.imageUrl,
        genre: sg.genre || [],
        minPlayers: sg.minPlayers,
        maxPlayers: sg.maxPlayers,
        playTime: sg.playTime,
        weight: sg.weight || 2.0,
        aliases: sg.aliases ?? [],
        publisher: sg.publisher || '',
        storageLocation: ''
      }));

    // Recently played games first, so re-logging last week's game needs no typing.
    const recencyRank = new Map<string, number>();
    pastPlays.forEach((play) => {
      const key = play.gameTitle.trim().toLowerCase();
      if (!recencyRank.has(key)) recencyRank.set(key, recencyRank.size);
    });

    return [...ownedItems, ...seedItems]
      .map((item) => ({ ...item, recentRank: recencyRank.get(item.title.toLowerCase()) ?? null }))
      .sort((a, b) => (a.recentRank ?? Number.MAX_SAFE_INTEGER) - (b.recentRank ?? Number.MAX_SAFE_INTEGER));
  }, [userGames, pastPlays, catalog]);

  // Same group plays together repeatedly; offer their names instead of retyping each time.
  const frequentCompanions = useMemo(() => {
    const counts = new Map<string, number>();
    pastPlays.forEach((play) => {
      play.participants.forEach((p) => {
        if (isMe(p) || isPlaceholderName(p.name)) return;
        const name = p.name.trim();
        counts.set(name, (counts.get(name) ?? 0) + 1);
      });
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_COMPANION_CHIPS)
      .map(([name]) => name);
  }, [pastPlays]);

  const companionSuggestions = frequentCompanions.filter((name) => !participants.some((p) => p.name.trim() === name));

  const addCompanion = (name: string) => {
    const slot = participants.findIndex((p) => !isMe(p) && isPlaceholderName(p.name));
    if (slot >= 0) {
      setParticipants(participants.map((p, i) => (i === slot ? { ...p, name } : p)));
      return;
    }
    setParticipants([
      ...participants,
      {
        id: `p_${Math.random().toString(36).substring(2, 7)}`,
        name,
        score: null,
        rank: null,
        isWinner: false,
        notes: ''
      }
    ]);
  };

  // Filtered game suggestions
  const searchResults = useMemo(() => {
    let list = combinedCatalog;

    if (searchCategory === 'owned') {
      list = list.filter((g) => g.isOwned);
    } else if (searchCategory === 'db') {
      list = list.filter((g) => !g.isOwned);
    }

    const query = gameSearchQuery.trim().toLowerCase();
    if (!query) {
      return list.slice(0, 15);
    }

    return list.filter((g) => {
      return (
        matchesAnyTitle(g, query) ||
        g.publisher.toLowerCase().includes(query) ||
        g.genre.some((gr) => gr.toLowerCase().includes(query))
      );
    });
  }, [combinedCatalog, gameSearchQuery, searchCategory]);

  // Select a game from suggestions
  const handleSelectGame = (game: {
    id: string;
    isOwned: boolean;
    title: string;
    titleEn?: string;
    imageUrl: string;
    playTime?: number;
    storageLocation?: string;
  }) => {
    setGameId(game.isOwned ? game.id : null);
    setGameTitle(game.title);
    setGameTitleEn(game.titleEn || '');
    setGameImageUrl(game.imageUrl);

    // Auto calculate end time based on game's playTime
    const typicalTime = game.playTime || 45;
    const [sH, sM] = startTime.split(':').map(Number);
    if (!Number.isNaN(sH) && !Number.isNaN(sM)) {
      const dateObj = new Date();
      dateObj.setHours(sH, sM + typicalTime, 0, 0);
      const eH = String(dateObj.getHours()).padStart(2, '0');
      const eM = String(dateObj.getMinutes()).padStart(2, '0');
      setEndTime(`${eH}:${eM}`);
    }

    const home = lookup('ko', 'play.locations.home');
    if (!game.isOwned && (location === home || location === t('play.locations.home'))) {
      setLocation(t('play.locations.cafe'));
    }

    setIsSelectingGame(false);
    setFormError(null);
  };

  // Select a custom entered title
  const handleSelectCustomTitle = (customName: string) => {
    if (!customName.trim()) return;
    setGameId(null);
    setGameTitle(customName.trim());
    setGameTitleEn('');
    setIsSelectingGame(false);
    setFormError(null);
  };

  // Handle participant updates
  const updateParticipant = (index: number, updates: Partial<PlayParticipant>) => {
    const next = participants.map((p, i) => (i === index ? { ...p, ...updates } : p));
    setParticipants(next);

    if (updates.isWinner !== undefined) {
      const derived = deriveMyResult(next);
      if (derived) setMyResult(derived);
    }
  };

  const addParticipant = () => {
    const nextRank = participants.length + 1;
    setParticipants((prev) => [
      ...prev,
      {
        id: `p_${Math.random().toString(36).substring(2, 7)}`,
        name: t('play.playerName', { n: nextRank }),
        score: null,
        rank: nextRank,
        isWinner: false,
        notes: ''
      }
    ]);
  };

  const removeParticipant = (index: number) => {
    if (participants.length <= 1) {
      setFormError(t('play.errors.minOne'));
      return;
    }
    setParticipants((prev) => prev.filter((_, i) => i !== index));
  };

  // Image Upload handler (with Canvas compressor)
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (photos.length + files.length > 6) {
      setFormError(t('play.errors.photoLimit'));
      e.target.value = '';
      return;
    }

    setIsUploadingPhoto(true);
    setFormError(null);

    try {
      const newPhotos: PlayPhoto[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const res = await compressImage(file);
        newPhotos.push({
          id: `photo_${Math.random().toString(36).substring(2, 8)}${Date.now()}`,
          url: res.dataUrl,
          caption: '',
          rotation: 0
        });
      }
      setPhotos((prev) => [...prev, ...newPhotos]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('play.errors.photoCompress'));
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRotatePhoto = async (index: number) => {
    const target = photos[index];
    if (!target) return;
    try {
      const rotatedUrl = await rotateDataUrl(target.url, 90);
      setPhotos((prev) => {
        const next = [...prev];
        next[index] = {
          ...next[index],
          url: rotatedUrl,
          rotation: (next[index].rotation + 90) % 360
        };
        return next;
      });
    } catch {
      setFormError(t('play.errors.photoRotate'));
    }
  };

  const handleDeletePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateCaption = (index: number, caption: string) => {
    setPhotos((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], caption };
      return next;
    });
  };

  // Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameTitle.trim()) {
      setFormError(t('play.errors.needGame'));
      setIsSelectingGame(true);
      return;
    }
    if (participants.length === 0) {
      setFormError(t('play.errors.needParticipant'));
      return;
    }
    if (!myResult) {
      setFormError(t('play.errors.needResult'));
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    const winnerNames = participants.filter((p) => p.isWinner).map((p) => p.name);

    try {
      await onSave({
        gameId,
        gameTitle: gameTitle.trim(),
        gameImageUrl: gameImageUrl.trim(),
        date: playDate || formatDate(),
        startTime: startTime || '19:00',
        endTime: endTime || '20:00',
        durationMinutes: Number(durationMinutes) || 60,
        location: location.trim() || t('play.locations.cafe'),
        participants,
        winnerNames,
        myResult,
        isTeamPlay,
        hasExpansion,
        expansionName: expansionName.trim(),
        rating,
        review: review.trim(),
        photos
      });

      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('play.errors.save'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="play-record-modal-overlay"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E9ECEF] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[#E9ECEF] flex items-center justify-between bg-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E2B657]/10 text-[#E2B657] flex items-center justify-center font-bold">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-[#1E272E]">
                  {initialPlay ? t('play.editRecord') : t('play.form.newTitle')}
                </h2>
                <p className="text-[11px] text-[#636E72]">{t('play.form.unownedHint')}</p>
              </div>
            </div>
            <button
              id="play-form-close-btn"
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="p-2 text-[#636E72] hover:text-[#1E272E] rounded-full hover:bg-[#F1F3F5] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form Body Scroll Area */}
          <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
            {formError && (
              <div className="p-3 bg-[#EB4D4B]/10 border border-[#EB4D4B]/20 rounded-2xl text-[#EB4D4B] text-xs flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* 1. Game Selection & Search Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="play-game-search-input"
                  className="text-xs font-bold text-[#1E272E] flex items-center gap-1.5"
                >
                  <Dices className="w-3.5 h-3.5 text-[#E2B657]" />
                  <span>{t('play.form.playedGame')}</span>
                  <span className="text-[#EB4D4B]">*</span>
                </label>
                {gameTitle && !isSelectingGame && (
                  <button
                    type="button"
                    onClick={() => setIsSelectingGame(true)}
                    className="text-[11px] font-bold text-[#E2B657] hover:underline flex items-center gap-1"
                  >
                    <Search className="w-3 h-3" />
                    <span>{t('play.form.searchChange')}</span>
                  </button>
                )}
              </div>

              {/* A. Selected Game Card (When a game is picked and search is closed) */}
              {!isSelectingGame && gameTitle ? (
                <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] flex items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <CoverImage
                      title={gameTitle}
                      imageUrl={gameImageUrl}
                      labels={coverLabels(
                        userGames.find((game) => game.id === gameId) ?? catalog.find((game) => game.title === gameTitle)
                      )}
                      alt=""
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#E9ECEF] object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-black text-[#1E272E] truncate">{gameTitle}</h3>
                        {gameId ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E2B657]/10 text-[#E2B657] border border-[#E2B657]/20">
                            {t('play.form.ownedBadge')}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1B7A43]/10 text-[#1B7A43] border border-[#1B7A43]/20">
                            {t('play.form.cafeUnowned')}
                          </span>
                        )}
                      </div>
                      {gameTitleEn && <p className="text-[11px] text-[#636E72] truncate font-medium">{gameTitleEn}</p>}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsSelectingGame(true)}
                    className="px-3 py-1.5 bg-white hover:bg-[#F1F3F5] text-[#1E272E] border border-[#E9ECEF] rounded-xl text-xs font-bold shrink-0 transition-colors"
                  >
                    {t('play.form.change')}
                  </button>
                </div>
              ) : (
                /* B. Search / Autocomplete & Input Box */
                <div className="space-y-2 p-4 bg-[#F8F9FA] rounded-2xl border border-[#E2B657]/20 shadow-xs">
                  {/* Category Filter Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setSearchCategory('all')}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors shrink-0 ${
                        searchCategory === 'all'
                          ? 'bg-[#E2B657] text-white shadow-xs'
                          : 'bg-white text-[#636E72] border border-[#898B8D] hover:bg-[#F1F3F5]'
                      }`}
                    >
                      {t('play.form.allList', { n: combinedCatalog.length })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchCategory('db')}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors shrink-0 ${
                        searchCategory === 'db'
                          ? 'bg-[#1B7A43] text-white shadow-xs'
                          : 'bg-white text-[#636E72] border border-[#898B8D] hover:bg-[#F1F3F5]'
                      }`}
                    >
                      {t('play.form.seedList', { n: catalog.length })}
                    </button>
                    {userGames.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSearchCategory('owned')}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors shrink-0 ${
                          searchCategory === 'owned'
                            ? 'bg-[#E2B657] text-white shadow-xs'
                            : 'bg-white text-[#636E72] border border-[#898B8D] hover:bg-[#F1F3F5]'
                        }`}
                      >
                        {t('play.form.ownedList', { n: userGames.length })}
                      </button>
                    )}
                  </div>

                  {/* Search Input Bar */}
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[#636E72] absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="play-game-search-input"
                      type="text"
                      // biome-ignore lint/a11y/noAutofocus: TBD-018: autofocus is intentional when the game picker opens; keep until focus handling is reviewed
                      autoFocus={isSelectingGame}
                      placeholder={t('play.form.gameNamePlaceholder')}
                      value={gameSearchQuery}
                      onChange={(e) => setGameSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && gameSearchQuery.trim()) {
                          e.preventDefault();
                          // If search result has exact or first match, pick it, else custom
                          if (searchResults.length > 0) {
                            handleSelectGame(searchResults[0]);
                          } else {
                            handleSelectCustomTitle(gameSearchQuery);
                          }
                        }
                      }}
                      className="w-full pl-9 pr-8 py-2.5 bg-white border border-[#898B8D] rounded-2xl text-xs font-bold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657] focus:ring-2 focus:ring-[#E2B657]/10 transition-colors"
                    />
                    {gameSearchQuery && (
                      <button
                        type="button"
                        aria-label={t('play.form.clearSearch')}
                        onClick={() => setGameSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#636E72] hover:text-[#1E272E]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Direct custom name selection banner if user typed text */}
                  {gameSearchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => handleSelectCustomTitle(gameSearchQuery)}
                      className="w-full p-2.5 rounded-xl bg-white hover:bg-[#E2B657]/5 border border-dashed border-[#E2B657]/40 text-left text-xs font-bold text-[#E2B657] flex items-center justify-between transition-colors shadow-2xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate">{t('play.form.recordAsName', { name: gameSearchQuery })}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E2B657]/10 font-bold shrink-0">
                        {t('play.form.pickCustom')}
                      </span>
                    </button>
                  )}

                  {/* Results List */}
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                    {searchResults.length > 0 ? (
                      searchResults.map((game) => (
                        <button
                          key={`${game.isOwned ? 'owned' : 'seed'}-${game.id || game.title}`}
                          type="button"
                          onClick={() => handleSelectGame(game)}
                          className="w-full p-2 rounded-xl bg-white hover:bg-[#F1F3F5] border border-[#898B8D] cursor-pointer flex items-center justify-between gap-2 transition-colors text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CoverImage
                              title={game.title}
                              imageUrl={game.imageUrl}
                              labels={coverLabels(game)}
                              alt=""
                              className="h-9 w-9 shrink-0 rounded-lg border border-[#E9ECEF] object-cover"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-[#1E272E] truncate">{game.title}</span>
                                {game.recentRank !== null && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-700 font-bold shrink-0">
                                    {t('play.form.recent')}
                                  </span>
                                )}
                                {game.isOwned ? (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-[#E2B657]/10 text-[#E2B657] font-bold shrink-0">
                                    {t('play.form.ownedShort')}
                                  </span>
                                ) : (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-[#1B7A43]/10 text-[#1B7A43] font-bold shrink-0">
                                    {t('play.form.catalogShort')}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#636E72] flex items-center gap-1.5 mt-0.5">
                                {game.titleEn && <span className="truncate max-w-[100px]">{game.titleEn}</span>}
                                {game.minPlayers && (
                                  <span>• {t('play.playerRange', { min: game.minPlayers, max: game.maxPlayers })}</span>
                                )}
                                {game.playTime && <span>• {t('play.minutes', { n: game.playTime })}</span>}
                              </div>
                            </div>
                          </div>

                          <ChevronRight className="w-3.5 h-3.5 text-[#636E72] shrink-0" />
                        </button>
                      ))
                    ) : (
                      <div className="p-4 text-center text-xs text-[#636E72] bg-white rounded-xl border border-[#E9ECEF]">
                        <p>{t('play.form.noMatch')}</p>
                        <p className="text-[11px] text-[#636E72] mt-0.5">
                          {t('play.form.noMatchHint', { query: gameSearchQuery })}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Cancel Selecting if already had a title */}
                  {gameTitle && (
                    <button
                      type="button"
                      onClick={() => setIsSelectingGame(false)}
                      className="w-full py-1.5 text-center text-xs text-[#636E72] hover:text-[#1E272E] font-bold"
                    >
                      {t('play.form.closeCurrent', { title: gameTitle })}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 2. Date, Time, Duration & Location */}
            <div className="p-4 sm:p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                <div>
                  <label
                    htmlFor="play-input-date"
                    className="block text-[11px] font-bold text-[#1E272E] mb-1 flex items-center gap-1"
                  >
                    <Calendar className="w-3 h-3 text-[#E2B657]" />
                    <span>{t('play.form.playDate')}</span>
                  </label>
                  <input
                    id="play-input-date"
                    type="text"
                    placeholder="YYYY.MM.DD"
                    value={playDate}
                    onChange={(e) => setPlayDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#898B8D] rounded-xl text-xs font-semibold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="play-input-location"
                    className="block text-[11px] font-bold text-[#1E272E] mb-1 flex items-center gap-1"
                  >
                    <MapPin className="w-3 h-3 text-[#E2B657]" />
                    <span>{t('play.location')}</span>
                  </label>
                  <input
                    id="play-input-location"
                    type="text"
                    placeholder={t('play.location')}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#898B8D] rounded-xl text-xs font-semibold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657] transition-colors"
                  />
                </div>
              </div>

              {/* Quick Location Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] text-[#636E72] font-bold shrink-0">{t('play.form.suggestedPlaces')}</span>
                {LOCATION_IDS.map((id) => {
                  const canonical = lookup('ko', `play.locations.${id}`) ?? '';
                  const label = t(`play.locations.${id}`);
                  const pureName = canonical.replace(/^[^\s]+\s/, '');
                  const isSelected = (pureName.length > 0 && location.includes(pureName)) || location === label;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLocation(label)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 transition-colors border ${
                        isSelected
                          ? 'bg-[#E2B657] text-white border-[#E2B657] shadow-2xs'
                          : 'bg-white text-[#636E72] border-[#898B8D] hover:bg-[#F1F3F5]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Time & Duration Section (Clean, non-overlapping design) */}
              <div className="pt-3 border-t border-[#E9ECEF] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold text-[#1E272E] flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#E2B657]" />
                    <span>{t('play.form.timeRange')}</span>
                  </div>

                  {/* Total Duration Highlight Pill */}
                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#E2B657]/10 border border-[#E2B657]/20 rounded-full text-xs font-black text-[#E2B657]">
                    <span className="text-[10px] font-bold text-[#636E72]">{t('play.form.totalPlay')}</span>
                    <span>
                      {formatDuration(durationMinutes)} {t('play.minutesParen', { n: durationMinutes })}
                    </span>
                  </div>
                </div>

                {/* Time Pickers (Ample room for native pickers) */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white px-3 py-2 rounded-xl border border-[#898B8D] flex flex-col justify-center">
                    <label htmlFor="play-input-start-time" className="text-[9px] text-[#636E72] font-bold block mb-0.5">
                      {t('play.form.start')}
                    </label>
                    <input
                      id="play-input-start-time"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full bg-transparent text-xs font-black text-[#1E272E] focus:outline-hidden"
                    />
                  </div>

                  <div className="bg-white px-3 py-2 rounded-xl border border-[#898B8D] flex flex-col justify-center">
                    <label htmlFor="play-input-end-time" className="text-[9px] text-[#636E72] font-bold block mb-0.5">
                      {t('play.form.end')}
                    </label>
                    <input
                      id="play-input-end-time"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full bg-transparent text-xs font-black text-[#1E272E] focus:outline-hidden"
                    />
                  </div>
                </div>

                {/* Quick duration presets */}
                <div className="flex items-center gap-1 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                  <span className="text-[10px] text-[#636E72] font-bold shrink-0">{t('play.form.quickSet')}</span>
                  {[30, 45, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        const [sh, sm] = startTime.split(':').map(Number);
                        const startTotal = (Number.isNaN(sh) ? 0 : sh) * 60 + (Number.isNaN(sm) ? 0 : sm);
                        const endTotal = (startTotal + mins) % (24 * 60);
                        const eh = Math.floor(endTotal / 60);
                        const em = endTotal % 60;
                        setEndTime(`${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`);
                        setDurationMinutes(mins);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 transition-colors border ${
                        durationMinutes === mins
                          ? 'bg-[#E2B657]/10 text-[#E2B657] border-[#E2B657]/30'
                          : 'bg-white text-[#636E72] border-[#898B8D] hover:bg-[#F1F3F5]'
                      }`}
                    >
                      {mins < 60
                        ? t('play.plusMinutes', { n: mins })
                        : mins % 60 !== 0
                          ? t('play.plusHoursMinutes', { hours: mins / 60, minutes: mins % 60 })
                          : t('play.plusHours', { n: mins / 60 })}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. My Result Selection */}
            <fieldset className="border-0 p-0 m-0 min-w-0">
              <legend className="block text-xs font-bold text-[#1E272E] mb-1.5 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#E2B657]" />
                <span>{t('play.form.myResult')}</span>
                {!myResult && <span className="font-medium text-[#636E72]">{t('play.form.winnerHint')}</span>}
              </legend>
              <div className="grid grid-cols-4 gap-2">
                {MY_RESULT_OPTIONS.map((res) => (
                  <button
                    key={res}
                    type="button"
                    aria-pressed={myResult === res}
                    onClick={() => {
                      setMyResult(res);
                      // sync with participant '나'
                      setParticipants((prev) => prev.map((p) => (isMe(p) ? { ...p, isWinner: res === '승리' } : p)));
                    }}
                    className={`py-2 rounded-full text-xs font-bold border transition-colors text-center ${
                      myResult === res
                        ? res === '승리'
                          ? 'bg-[#E2B657] text-white border-[#E2B657]'
                          : 'bg-[#E2B657] text-[#1A1408] border-[#C9A24A] shadow-xs'
                        : 'bg-[#F8F9FA] text-[#636E72] border-[#898B8D] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    {resultLabel(res)}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* 4. Participants, Scores & Ranks */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#1E272E] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#636E72]" />
                  <span>{t('play.form.participants')}</span>
                </div>
                <button
                  type="button"
                  onClick={addParticipant}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E2B657] bg-[#E2B657]/10 hover:bg-[#E2B657]/20 px-2.5 py-1 rounded-full transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>{t('play.form.addParticipant')}</span>
                </button>
              </div>

              {companionSuggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-[#636E72]">{t('play.form.recentCompanions')}</span>
                  {companionSuggestions.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => addCompanion(name)}
                      className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white border border-[#E9ECEF] text-[#1E272E] hover:border-[#E2B657]/40 hover:text-[#E2B657] transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      {name}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {participants.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className={`p-2.5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center gap-2 text-xs transition-colors ${
                      p.isWinner ? 'bg-[#E2B657]/5 border-[#E2B657]/30' : 'bg-[#F8F9FA] border-[#E9ECEF]'
                    }`}
                  >
                    {/* Name */}
                    <div className="flex items-center gap-2 w-full sm:w-1/3">
                      <button
                        type="button"
                        onClick={() => updateParticipant(idx, { isWinner: !p.isWinner })}
                        title={t('play.form.toggleWinner')}
                        aria-label={t('play.form.toggleWinner')}
                        aria-pressed={p.isWinner}
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                          p.isWinner
                            ? 'bg-[#E2B657] text-white border-[#E2B657] shadow-xs'
                            : 'bg-white text-[#636E72] border-[#898B8D]'
                        }`}
                      >
                        <Trophy className="w-3.5 h-3.5" />
                      </button>
                      <input
                        id={`play-participant-${idx}-name`}
                        type="text"
                        aria-label={t('play.form.participantName', { n: idx + 1 })}
                        placeholder={t('play.form.namePlaceholder')}
                        value={p.name}
                        onChange={(e) => updateParticipant(idx, { name: e.target.value })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#898B8D] rounded-xl text-xs font-bold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657]"
                      />
                    </div>

                    {/* Rank & Score */}
                    <div className="flex items-center gap-2 w-full sm:w-1/2">
                      <div className="flex items-center gap-1 flex-1">
                        <label
                          htmlFor={`play-participant-${idx}-rank`}
                          className="text-[10px] text-[#636E72] shrink-0 font-medium"
                        >
                          {t('play.form.rank')}
                        </label>
                        <input
                          id={`play-participant-${idx}-rank`}
                          type="number"
                          placeholder={t('play.form.rankPlaceholder')}
                          value={p.rank || ''}
                          onChange={(e) =>
                            updateParticipant(idx, {
                              rank: e.target.value === '' ? null : Number(e.target.value)
                            })
                          }
                          className="w-full px-2 py-1.5 bg-white border border-[#898B8D] rounded-xl text-xs text-center font-bold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657]"
                        />
                      </div>
                      <div className="flex items-center gap-1 flex-1">
                        <label
                          htmlFor={`play-participant-${idx}-score`}
                          className="text-[10px] text-[#636E72] shrink-0 font-medium"
                        >
                          {t('play.form.score')}
                        </label>
                        <input
                          id={`play-participant-${idx}-score`}
                          type="number"
                          placeholder={t('play.form.scorePlaceholder')}
                          value={p.score ?? ''}
                          onChange={(e) =>
                            updateParticipant(idx, {
                              score: e.target.value === '' ? null : Number(e.target.value)
                            })
                          }
                          className="w-full px-2 py-1.5 bg-white border border-[#898B8D] rounded-xl text-xs text-center font-bold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657]"
                        />
                      </div>
                    </div>

                    {/* Delete action */}
                    <button
                      type="button"
                      onClick={() => removeParticipant(idx)}
                      className="p-1.5 text-[#636E72] hover:text-[#EB4D4B] rounded-full ml-auto hover:bg-[#F1F3F5] transition-colors"
                      aria-label={t('play.form.deleteParticipant')}
                      title={t('play.form.deleteParticipant')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Photos Upload (Max 6, canvas compressed, rotate, caption, delete) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="play-photo-input"
                  className="text-xs font-bold text-[#1E272E] flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5 text-[#636E72]" />
                  <span>{t('play.form.photos')}</span>
                </label>
                <span className="text-[11px] font-bold text-[#636E72]">
                  {t('play.form.photoCount', { n: photos.length })}
                </span>
              </div>

              <input
                id="play-photo-input"
                type="file"
                ref={fileInputRef}
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handlePhotoUpload}
                className="hidden"
              />

              <div className="grid grid-cols-3 gap-2">
                {photos.map((photo, pIdx) => (
                  <div
                    key={photo.id || pIdx}
                    className="relative group rounded-2xl overflow-hidden border border-[#E9ECEF] bg-[#F1F3F5] aspect-square flex flex-col justify-between shadow-xs"
                  >
                    <img
                      src={photo.url}
                      alt={t('play.form.photoAlt')}
                      referrerPolicy="no-referrer"
                      onError={applyImageFallback}
                      className="w-full h-full object-cover"
                    />

                    {/* Overlay action buttons */}
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-1 bg-black/60 rounded-full p-0.5">
                      <button
                        type="button"
                        onClick={() => handleRotatePhoto(pIdx)}
                        className="p-1 text-white hover:text-[#B8860B] transition-colors"
                        aria-label={t('play.form.rotate')}
                        title={t('play.form.rotate')}
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePhoto(pIdx)}
                        className="p-1 text-white hover:text-[#EB4D4B] transition-colors"
                        aria-label={t('play.form.deletePhoto')}
                        title={t('play.form.deletePhoto')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Caption input on photo */}
                    <div className="absolute bottom-0 inset-x-0 bg-black/60 p-1.5">
                      <input
                        type="text"
                        aria-label={t('play.form.photoCaption', { n: pIdx + 1 })}
                        placeholder={t('play.form.photoCaptionPlaceholder')}
                        value={photo.caption}
                        onChange={(e) => handleUpdateCaption(pIdx, e.target.value)}
                        className="w-full px-1 py-0.5 bg-transparent text-[10px] text-white placeholder-stone-400 focus:outline-hidden"
                      />
                    </div>
                  </div>
                ))}

                {photos.length < 6 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingPhoto}
                    className="flex flex-col items-center justify-center p-3 rounded-2xl border border-dashed border-[#CED6E0] hover:border-[#E2B657] bg-[#F8F9FA] hover:bg-[#E2B657]/5 aspect-square transition-colors text-[#636E72] hover:text-[#E2B657]"
                  >
                    <Camera className="w-5 h-5 mb-1 text-[#636E72]" />
                    <span className="text-[10px] font-bold">
                      {isUploadingPhoto ? t('play.form.compressing') : t('play.form.addPhoto')}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* 6. Rating (Stars) & Review Note */}
            <div className="space-y-3 pt-1">
              <fieldset className="border-0 p-0 m-0 min-w-0">
                <legend className="block text-xs font-bold text-[#1E272E] mb-1.5">{t('play.form.satisfaction')}</legend>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      aria-label={t('play.points', { n: starVal })}
                      aria-pressed={rating === starVal}
                      onClick={() => setRating(starVal)}
                      className="p-1 text-[#636E72] hover:text-[#B8860B] transition-colors"
                    >
                      <Star
                        className={`w-6 h-6 ${starVal <= rating ? 'text-[#B8860B] fill-[#B8860B]' : 'text-[#636E72]'}`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-[#E2B657] ml-2">
                    {t('play.form.ratingOutOf', { rating })}
                  </span>
                </div>
              </fieldset>

              <div>
                <label htmlFor="play-input-review" className="block text-xs font-bold text-[#1E272E] mb-1">
                  {t('play.form.review')}
                </label>
                <textarea
                  id="play-input-review"
                  rows={3}
                  placeholder={t('play.form.reviewPlaceholder')}
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                  className="w-full p-3 bg-[#F8F9FA] border border-[#898B8D] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#E2B657] focus:ring-2 focus:ring-[#E2B657]/10 transition-colors"
                />
              </div>
            </div>
          </form>

          {/* Footer CTA */}
          <div className="p-4 border-t border-[#E9ECEF] bg-white flex items-center justify-end gap-2 shrink-0">
            <button
              id="play-form-cancel-btn"
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-bold text-[#636E72] hover:bg-[#F1F3F5] rounded-full transition-colors disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              id="play-form-save-btn"
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-[#E2B657] hover:bg-[#C9A24A] active:bg-[#A07C32] text-white text-xs font-bold rounded-full transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSubmitting ? t('play.saving') : initialPlay ? t('play.form.editDone') : t('play.form.saveRecord')}
              </span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
