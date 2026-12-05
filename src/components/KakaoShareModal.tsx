import type React from 'react';
import { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { Copy, Check, Users, Search, X, MessageCircle, Tag, Dices, Image as ImageIcon } from 'lucide-react';
import type { UserGame } from '../types';
import { useToast } from '../context/ToastContext';
import { track } from '../services/analytics';
import { KAKAO_APP_KEY, kakaoSharerUrl } from '../config/kakao';
import { coverLabels } from '../utils/temporaryCover';
import { CoverImage } from './CoverPlaceholder';
import { useDialogA11y } from './useDialogA11y';
import { safePageLocation } from '../utils/analyticsEvents';
import { lookup } from '../i18n/messages';
import { gameMatchesShareFilter, type SharePlayerPreset, type ShareWeightPreset } from '../utils/shareGameFilter';

const ALL_GENRE = lookup('ko', 'common.all') ?? '';
const STRATEGY_GENRE = lookup('ko', 'game.genres.strategy') ?? '';
const PARTY_GENRE = lookup('ko', 'game.genres.party') ?? '';

interface KakaoShareModalProps {
  isOpen: boolean;
  games: UserGame[];
  ownerName: string;
  onClose: () => void;
}

type PlayerPreset = SharePlayerPreset;
type WeightPreset = ShareWeightPreset;

export const KakaoShareModal: React.FC<KakaoShareModalProps> = ({ isOpen, games, ownerName, onClose }) => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const cardRef = useRef<HTMLDivElement>(null);

  // Sharing Mode: 'all' | 'selective'
  const [shareMode, setShareMode] = useState<'all' | 'selective'>('selective');

  // Filter Presets
  const [playerPreset, setPlayerPreset] = useState<PlayerPreset>('under4');
  const [selectedGenre, setSelectedGenre] = useState<string>(ALL_GENRE);
  const [weightPreset, setWeightPreset] = useState<WeightPreset>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected game IDs (for selective sharing)
  const [selectedGameIds, setSelectedGameIds] = useState<Set<string>>(() => {
    // Initial: games that support 4 or fewer players
    const initialSet = new Set<string>();
    games.forEach((g) => {
      if (g.minPlayers <= 4 && (g.maxPlayers <= 4 || g.minPlayers <= 4)) {
        initialSet.add(g.id);
      }
    });
    // fallback if empty
    if (initialSet.size === 0) {
      games.slice(0, 8).forEach((g) => {
        initialSet.add(g.id);
      });
    }
    return initialSet;
  });

  // Custom sharing message / header
  const [customMessage, setCustomMessage] = useState(() => t('play.kakao.defaultMessage'));
  const [includePlaytime, setIncludePlaytime] = useState(true);
  const [includePlayers, setIncludePlayers] = useState(true);
  const [includeGenre, setIncludeGenre] = useState(true);
  const [includeWeight, setIncludeWeight] = useState(true);

  // States
  const [isCopied, setIsCopied] = useState(false);
  const copiedTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
    },
    []
  );
  const [isExportingImage, setIsExportingImage] = useState(false);
  const [activeTab, setActiveTab] = useState<'settings' | 'preview'>('settings');

  // Extract all genres from user's games
  const allGenres = useMemo(() => {
    const set = new Set<string>();
    games.forEach((g) => {
      g.genre.forEach((gr) => {
        set.add(gr.trim());
      });
    });
    return Array.from(set).filter(Boolean);
  }, [games]);

  // Filtered games based on preset filters (used for quick bulk selection)
  const filteredPresetGames = useMemo(() => {
    return games.filter((g) =>
      gameMatchesShareFilter(g, {
        player: playerPreset,
        genre: selectedGenre,
        weight: weightPreset,
        search: searchQuery
      })
    );
  }, [games, playerPreset, selectedGenre, weightPreset, searchQuery]);

  // Games that are actually included in the share output
  const gamesToShare = useMemo(() => {
    if (shareMode === 'all') {
      return games;
    }
    return games.filter((g) => selectedGameIds.has(g.id));
  }, [games, shareMode, selectedGameIds]);

  // Toggle individual game
  const toggleGameSelection = (id: string) => {
    setSelectedGameIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Quick Preset Click Handler
  const applyPresetFilter = (type: PlayerPreset, genre?: string) => {
    setShareMode('selective');
    const nextGenre = genre !== undefined ? genre : selectedGenre;
    if (type) setPlayerPreset(type);
    if (genre !== undefined) setSelectedGenre(genre);

    // Same rule as the checklist, including the weight and search already on screen.
    const matching = games.filter((g) =>
      gameMatchesShareFilter(g, {
        player: type,
        genre: nextGenre,
        weight: weightPreset,
        search: searchQuery
      })
    );

    const newSet = new Set<string>();
    matching.forEach((g) => {
      newSet.add(g.id);
    });
    setSelectedGameIds(newSet);

    showToast(t('play.kakao.selectedToast', { n: matching.length }), 'success');
  };

  // Select / Deselect All
  const handleSelectAll = () => {
    const allSet = new Set<string>(games.map((g) => g.id));
    setSelectedGameIds(allSet);
  };

  const handleDeselectAll = () => {
    setSelectedGameIds(new Set());
  };

  const handleSelectFilteredOnly = () => {
    const set = new Set<string>();
    filteredPresetGames.forEach((g) => {
      set.add(g.id);
    });
    setSelectedGameIds(set);
    showToast(t('play.kakao.filteredToast', { n: filteredPresetGames.length }), 'success');
  };

  // Generate KakaoTalk Formatted Text
  const kakaoFormattedText = useMemo(() => {
    const owner = ownerName || t('play.kakao.ownerFallback');
    const titleHeader = t('play.kakao.collectionTitle', { name: owner });
    const subDesc =
      shareMode === 'all'
        ? t('play.kakao.allKinds', { n: gamesToShare.length })
        : t('play.kakao.pickedKinds', { n: gamesToShare.length });

    const lines = [titleHeader, subDesc, customMessage ? customMessage : '', '──────────────────'].filter(Boolean);

    if (gamesToShare.length === 0) {
      lines.push(t('play.kakao.noneParen'));
    } else {
      gamesToShare.forEach((g, idx) => {
        const line = `${idx + 1}. ${g.title}`;
        const metaParts: string[] = [];

        if (includePlayers) {
          metaParts.push(t('play.playerRange', { min: g.minPlayers, max: g.maxPlayers }));
        }
        if (includePlaytime && g.playTime) {
          metaParts.push(t('play.minutes', { n: g.playTime }));
        }
        if (includeWeight && g.weight) {
          metaParts.push(t('play.kakao.weightOutOf', { weight: g.weight.toFixed(1) }));
        }
        if (includeGenre && g.genre && g.genre.length > 0) {
          metaParts.push(`${g.genre.slice(0, 2).join(', ')}`);
        }

        lines.push(line);
        if (metaParts.length > 0) {
          lines.push(`   └ ${metaParts.join(' | ')}`);
        }
      });
    }

    lines.push('──────────────────');
    lines.push(t('play.kakao.brandLine', { origin: window.location.origin }));

    return lines.join('\n');
  }, [
    ownerName,
    gamesToShare,
    shareMode,
    customMessage,
    includePlayers,
    includePlaytime,
    includeWeight,
    includeGenre,
    t
  ]);

  // Copy to Clipboard
  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(kakaoFormattedText);
      track('kakao_list_shared');
      setIsCopied(true);
      showToast(t('play.kakao.copied'), 'success');
      if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setIsCopied(false), 2500);
    } catch {
      showToast(t('play.kakao.copyFailed'), 'error');
    }
  };

  // Direct Kakao Share / Web Share API
  const handleNativeOrKakaoShare = async () => {
    const shareTitle = t('play.kakao.shareTitle', {
      name: ownerName || t('play.kakao.ownerFallback'),
      n: gamesToShare.length
    });
    // A shared play sits in the hash and includes friends' names. The collection share must not carry it.
    const pageUrl = safePageLocation(window.location.href);

    // 1. Try Web Share API (Natively opens KakaoTalk app on mobile/desktop!)
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: kakaoFormattedText,
          url: pageUrl
        });
        track('kakao_list_shared');
        showToast(t('play.kakao.shareStarted'), 'success');
        return;
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // If canceled, do nothing. Otherwise fallback to clipboard
          handleCopyText();
        }
        return;
      }
    }

    await handleCopyText();
    const sharer = kakaoSharerUrl(pageUrl, KAKAO_APP_KEY);
    if (!sharer) return;
    window.open(sharer, '_blank', 'width=450,height=600');
  };

  // Export as Image Card
  const handleExportImageCard = async () => {
    if (!cardRef.current) return;
    setIsExportingImage(true);
    try {
      // Loaded here so the image capture library stays out of the first screen.
      // Vite may hand back either the module or the default export itself.
      const html2canvasLoaded = await import('html2canvas');
      const html2canvas = html2canvasLoaded.default ?? html2canvasLoaded;
      const canvas = await html2canvas(cardRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#FFFFFF',
        logging: false
      });

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `boardgames_${ownerName || 'collection'}_${Date.now()}.png`;
      link.click();

      track('kakao_list_shared');
      showToast(t('play.kakao.imageSaved'), 'success');
    } catch {
      showToast(t('play.kakao.imageFailed'), 'error');
    } finally {
      setIsExportingImage(false);
    }
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        id="kakao-share-modal-overlay"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-[#E9ECEF] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[#E9ECEF] flex items-center justify-between bg-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FEE500] text-[#191919] flex items-center justify-center font-black shadow-xs">
                <MessageCircle className="w-5 h-5 fill-[#191919]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black text-[#1E272E]">{t('play.kakao.title')}</h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#FEE500] text-[#191919] text-[10px] font-black">
                    KakaoTalk
                  </span>
                </div>
                <p className="text-[11px] text-[#636E72]">{t('play.kakao.hint')}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="p-2 rounded-full hover:bg-[#F1F3F5] text-[#636E72] hover:text-[#1E272E] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs (Settings vs Live Preview) */}
          <div className="px-4 pt-3 pb-2 bg-[#F8F9FA] border-b border-[#E9ECEF] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-[#E2B657] text-[#1A1408] shadow-xs'
                    : 'bg-white text-[#636E72] hover:bg-[#E9ECEF] border border-[#E9ECEF]'
                }`}
              >
                {t('play.kakao.tabSelect', { n: gamesToShare.length })}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 ${
                  activeTab === 'preview'
                    ? 'bg-[#FEE500] text-[#191919] shadow-xs'
                    : 'bg-white text-[#636E72] hover:bg-[#E9ECEF] border border-[#E9ECEF]'
                }`}
              >
                <span>{t('play.kakao.tabPreview')}</span>
                <span className="w-2 h-2 rounded-full bg-[#EB4D4B]"></span>
              </button>
            </div>

            <div className="text-xs font-bold text-[#E2B657]">
              {t('play.kakao.selection', { selected: gamesToShare.length, total: games.length })}
            </div>
          </div>

          {/* Body Content */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
            {activeTab === 'settings' ? (
              <>
                {/* 1. Mode Select: All vs Selective */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={shareMode === 'all'}
                    onClick={() => setShareMode('all')}
                    className={`p-3 rounded-2xl border text-left transition-colors ${
                      shareMode === 'all'
                        ? 'border-[#E2B657] bg-[#E2B657]/5 text-[#E2B657] ring-2 ring-[#E2B657]/20'
                        : 'border-[#E9ECEF] bg-[#F8F9FA] text-[#636E72] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold">{t('play.kakao.allOwned')}</span>
                      {shareMode === 'all' && <Check className="w-4 h-4 text-[#E2B657]" />}
                    </div>
                    <p className="text-[11px] text-[#636E72]">{t('play.kakao.allOwnedHelp', { n: games.length })}</p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={shareMode === 'selective'}
                    onClick={() => setShareMode('selective')}
                    className={`p-3 rounded-2xl border text-left transition-colors ${
                      shareMode === 'selective'
                        ? 'border-[#E2B657] bg-[#E2B657]/5 text-[#E2B657] ring-2 ring-[#E2B657]/20'
                        : 'border-[#E9ECEF] bg-[#F8F9FA] text-[#636E72] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold">{t('play.kakao.pickedOnly')}</span>
                      {shareMode === 'selective' && <Check className="w-4 h-4 text-[#E2B657]" />}
                    </div>
                    <p className="text-[11px] text-[#636E72]">{t('play.kakao.pickedOnlyHelp')}</p>
                  </button>
                </div>

                {/* 2. Quick Presets Section (Active when in Selective mode) */}
                {shareMode === 'selective' && (
                  <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] space-y-3">
                    <p className="text-xs font-medium text-[#F6EBD4]">{t('play.kakao.filter')}</p>

                    {/* Presets Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyPresetFilter('under4')}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1 ${
                          playerPreset === 'under4'
                            ? 'bg-[#E2B657] text-white shadow-xs'
                            : 'bg-white text-[#2D3436] border border-[#E9ECEF] hover:bg-[#F1F3F5]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>{t('play.kakao.under4')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyPresetFilter('twoPlayers')}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1 ${
                          playerPreset === 'twoPlayers'
                            ? 'bg-[#E2B657] text-white shadow-xs'
                            : 'bg-white text-[#2D3436] border border-[#E9ECEF] hover:bg-[#F1F3F5]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>{t('play.kakao.two')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyPresetFilter('party5Plus')}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1 ${
                          playerPreset === 'party5Plus'
                            ? 'bg-[#E2B657] text-white shadow-xs'
                            : 'bg-white text-[#2D3436] border border-[#E9ECEF] hover:bg-[#F1F3F5]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>{t('play.kakao.fivePlus')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyPresetFilter('all', STRATEGY_GENRE)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1 ${
                          selectedGenre === STRATEGY_GENRE
                            ? 'bg-[#E2B657] text-white'
                            : 'bg-white text-[#2D3436] border border-[#E9ECEF] hover:bg-[#F1F3F5]'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{t('game.genres.strategy')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyPresetFilter('all', PARTY_GENRE)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors flex items-center gap-1 ${
                          selectedGenre === PARTY_GENRE
                            ? 'bg-[#E67E22] text-[#1A1408] shadow-xs'
                            : 'bg-white text-[#2D3436] border border-[#E9ECEF] hover:bg-[#F1F3F5]'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{t('game.genres.party')}</span>
                      </button>
                    </div>

                    {/* Detailed Filters Dropdown/Bar */}
                    <div className="pt-2 border-t border-[#E9ECEF] grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      {/* Genre Select */}
                      <div>
                        <label htmlFor="kakao-filter-genre" className="block text-[10px] font-bold text-[#636E72] mb-1">
                          {t('play.kakao.genreSelect')}
                        </label>
                        <select
                          id="kakao-filter-genre"
                          value={selectedGenre}
                          onChange={(e) => {
                            setSelectedGenre(e.target.value);
                            applyPresetFilter(playerPreset, e.target.value);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-[#E9ECEF] rounded-xl text-xs font-bold text-[#1E272E] focus:outline-hidden"
                        >
                          <option value={ALL_GENRE}>{t('play.kakao.genreAll')}</option>
                          {allGenres.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Weight Select */}
                      <div>
                        <label
                          htmlFor="kakao-filter-weight"
                          className="block text-[10px] font-bold text-[#636E72] mb-1"
                        >
                          {t('play.kakao.weightLabel')}
                        </label>
                        <select
                          id="kakao-filter-weight"
                          value={weightPreset}
                          onChange={(e) => setWeightPreset(e.target.value as WeightPreset)}
                          className="w-full px-2.5 py-1.5 bg-white border border-[#E9ECEF] rounded-xl text-xs font-bold text-[#1E272E] focus:outline-hidden"
                        >
                          <option value="all">{t('play.kakao.weightAll')}</option>
                          <option value="easy">{t('play.kakao.weightEasy')}</option>
                          <option value="medium">{t('play.kakao.weightMedium')}</option>
                          <option value="heavy">{t('play.kakao.weightHeavy')}</option>
                        </select>
                      </div>

                      {/* Search Bar */}
                      <div className="col-span-2 sm:col-span-1">
                        <label
                          htmlFor="kakao-filter-search"
                          className="block text-[10px] font-bold text-[#636E72] mb-1"
                        >
                          {t('play.kakao.directSearch')}
                        </label>
                        <div className="relative">
                          <Search
                            className="w-3.5 h-3.5 text-[#636E72] absolute left-2.5 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                          />
                          <input
                            id="kakao-filter-search"
                            type="text"
                            placeholder={t('common.search')}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-7 pr-2.5 py-1.5 bg-white border border-[#E9ECEF] rounded-xl text-xs text-[#1E272E] focus:outline-hidden"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Selective Checklist Table */}
                {shareMode === 'selective' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#1E272E]">
                          {t('play.kakao.individual', { selected: selectedGameIds.size, total: games.length })}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={handleSelectFilteredOnly}
                          className="px-2.5 py-1 bg-[#E2B657]/10 hover:bg-[#E2B657]/20 text-[#E2B657] rounded-lg text-[11px] font-bold transition-colors"
                        >
                          {t('play.kakao.selectFiltered')}
                        </button>
                        <button
                          type="button"
                          onClick={handleSelectAll}
                          className="px-2.5 py-1 bg-white hover:bg-[#F1F3F5] text-[#636E72] border border-[#E9ECEF] rounded-lg text-[11px] font-bold transition-colors"
                        >
                          {t('play.kakao.selectAll')}
                        </button>
                        <button
                          type="button"
                          onClick={handleDeselectAll}
                          className="px-2.5 py-1 bg-white hover:bg-[#F1F3F5] text-[#636E72] border border-[#E9ECEF] rounded-lg text-[11px] font-bold transition-colors"
                        >
                          {t('play.kakao.clearSelection')}
                        </button>
                      </div>
                    </div>

                    {/* Game Items List */}
                    <div className="max-h-56 overflow-y-auto space-y-1.5 p-1 rounded-2xl border border-[#E9ECEF] bg-[#F8F9FA]">
                      {filteredPresetGames.length > 0 ? (
                        filteredPresetGames.map((game) => {
                          const isSelected = selectedGameIds.has(game.id);
                          return (
                            <button
                              key={game.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => toggleGameSelection(game.id)}
                              className={`w-full p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors text-left ${
                                isSelected
                                  ? 'bg-white border border-[#E2B657]/30 shadow-2xs'
                                  : 'bg-white/60 hover:bg-white border border-transparent text-[#636E72]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected
                                      ? 'bg-[#E2B657] text-white'
                                      : 'border border-[#CBD5E1] bg-white text-transparent'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </span>

                                <CoverImage
                                  title={game.title}
                                  imageUrl={game.imageUrl}
                                  labels={coverLabels(game)}
                                  credit={game.imageCredit}
                                  alt=""
                                  className="h-10 w-10 shrink-0 rounded-lg border border-[#E9ECEF] object-cover"
                                />

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`text-xs font-bold truncate ${
                                        isSelected ? 'text-[#1E272E]' : 'text-[#636E72]'
                                      }`}
                                    >
                                      {game.title}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-[#636E72] flex items-center gap-1.5 mt-0.5 flex-wrap">
                                    <span>{t('play.playerRange', { min: game.minPlayers, max: game.maxPlayers })}</span>
                                    {game.playTime && <span>• {t('play.minutes', { n: game.playTime })}</span>}
                                    {game.weight && (
                                      <span>• {t('play.kakao.weightShort', { weight: game.weight.toFixed(1) })}</span>
                                    )}
                                    {game.genre && game.genre.length > 0 && (
                                      <span className="text-[#E2B657]">• {game.genre.slice(0, 2).join(', ')}</span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <span className="text-[11px] font-bold shrink-0 text-[#636E72]">
                                {isSelected ? t('play.kakao.included') : t('play.kakao.excluded')}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center text-xs text-[#636E72]">{t('play.kakao.noFiltered')}</div>
                      )}
                    </div>
                  </div>
                )}

                {/* 4. Message Options & Greetings */}
                <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] space-y-2">
                  <label htmlFor="kakao-custom-message" className="block text-xs font-bold text-[#1E272E]">
                    {t('play.kakao.headerMessage')}
                  </label>
                  <input
                    id="kakao-custom-message"
                    type="text"
                    placeholder={t('play.kakao.headerPlaceholder')}
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#E9ECEF] rounded-xl text-xs font-medium text-[#1E272E] focus:outline-hidden focus:border-[#E2B657]"
                  />

                  {/* Metadata Toggles */}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                    <label className="flex min-h-12 items-center gap-2 cursor-pointer font-medium text-[#636E72]">
                      <input
                        type="checkbox"
                        checked={includePlayers}
                        onChange={(e) => setIncludePlayers(e.target.checked)}
                        className="h-6 w-6 shrink-0 rounded accent-[#E2B657]"
                      />
                      <span>{t('play.kakao.showPlayers')}</span>
                    </label>

                    <label className="flex min-h-12 items-center gap-2 cursor-pointer font-medium text-[#636E72]">
                      <input
                        type="checkbox"
                        checked={includePlaytime}
                        onChange={(e) => setIncludePlaytime(e.target.checked)}
                        className="h-6 w-6 shrink-0 rounded accent-[#E2B657]"
                      />
                      <span>{t('play.kakao.showTime')}</span>
                    </label>

                    <label className="flex min-h-12 items-center gap-2 cursor-pointer font-medium text-[#636E72]">
                      <input
                        type="checkbox"
                        checked={includeWeight}
                        onChange={(e) => setIncludeWeight(e.target.checked)}
                        className="h-6 w-6 shrink-0 rounded accent-[#E2B657]"
                      />
                      <span>{t('play.kakao.showWeight')}</span>
                    </label>

                    <label className="flex min-h-12 items-center gap-2 cursor-pointer font-medium text-[#636E72]">
                      <input
                        type="checkbox"
                        checked={includeGenre}
                        onChange={(e) => setIncludeGenre(e.target.checked)}
                        className="h-6 w-6 shrink-0 rounded accent-[#E2B657]"
                      />
                      <span>{t('play.kakao.showGenre')}</span>
                    </label>
                  </div>
                </div>
              </>
            ) : (
              /* TAB 2: LIVE PREVIEW */
              <div className="space-y-4">
                <div className="p-3 bg-[#FFF3CD] border border-[#FFEBAA] rounded-2xl text-xs text-[#856404] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span>{t('play.kakao.previewLooks')}</span>
                  </div>
                  <span className="font-bold">{t('play.kakao.totalGames', { n: gamesToShare.length })}</span>
                </div>

                {/* Simulated KakaoTalk Chat Room Background */}
                <div className="p-4 sm:p-5 rounded-3xl bg-[#B2C7D9] border border-[#9FB7CC] shadow-inner space-y-3">
                  <div className="text-center">
                    <span className="px-3 py-1 bg-[#1C2830] rounded-full text-[10px] text-[#F6EBD4] font-medium">
                      {t('play.kakao.chatRoom')}
                    </span>
                  </div>

                  {/* Kakao Talk Yellow Message Bubble */}
                  <div className="flex items-start justify-end gap-2">
                    <div
                      ref={cardRef}
                      className="max-w-md w-full bg-[#FEE500] text-[#191919] p-4 rounded-2xl rounded-tr-none shadow-md border border-[#F5DC00] space-y-2"
                    >
                      {/* Bubble Header */}
                      <div className="flex items-center justify-between border-b border-black/10 pb-2">
                        <div className="flex items-center gap-1.5 font-black text-xs">
                          <Dices className="w-4 h-4" />
                          <span>
                            {t('play.kakao.bubbleTitle', { name: ownerName || t('play.kakao.ownerFallback') })}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-black/10">
                          {t('play.kakao.count', { n: gamesToShare.length })}
                        </span>
                      </div>

                      {/* Custom User Greeting Message */}
                      {customMessage && (
                        <p className="text-xs font-semibold text-[#191919] bg-[#FFFBEA] p-2 rounded-xl border border-black/5">
                          "{customMessage}"
                        </p>
                      )}

                      {/* Game Items List Preview */}
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {gamesToShare.length > 0 ? (
                          gamesToShare.map((g, idx) => (
                            <div
                              key={g.id}
                              className="p-2 bg-[#FFFBEA] rounded-xl flex items-center gap-2 border border-black/5"
                            >
                              <span className="w-5 h-5 rounded-full bg-[#191919] text-[#FEE500] text-[10px] font-black flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <CoverImage
                                title={g.title}
                                imageUrl={g.imageUrl}
                                labels={coverLabels(g)}
                                credit={g.imageCredit}
                                alt=""
                                className="h-8 w-8 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-black text-[#191919] truncate">{g.title}</div>
                                <div className="text-[10px] text-[#555] flex items-center gap-1 flex-wrap">
                                  {includePlayers && (
                                    <span>{t('play.playerRange', { min: g.minPlayers, max: g.maxPlayers })}</span>
                                  )}
                                  {includePlaytime && g.playTime && (
                                    <span>• {t('play.minutes', { n: g.playTime })}</span>
                                  )}
                                  {includeWeight && g.weight && (
                                    <span>• {t('play.kakao.weightShort', { weight: g.weight.toFixed(1) })}</span>
                                  )}
                                  {includeGenre && g.genre.length > 0 && <span>• {g.genre[0]}</span>}
                                </div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="p-3 text-center text-xs text-[#3A3A3A]">{t('play.kakao.none')}</div>
                        )}
                      </div>

                      {/* Bubble Footer */}
                      <div className="pt-1.5 border-t border-black/10 flex items-center justify-between text-[10px] text-[#555]">
                        <span>{t('play.kakao.brand')}</span>
                        <span className="font-bold">{t('play.kakao.brandLong')}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Plain Text View Box */}
                <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#1E272E]">
                    <span>{t('play.kakao.textPreview')}</span>
                    <button
                      type="button"
                      onClick={handleCopyText}
                      className="text-[#E2B657] hover:underline flex items-center gap-1 font-bold text-[11px]"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{t('play.copy')}</span>
                    </button>
                  </div>
                  <pre className="p-2.5 bg-white rounded-xl border border-[#E9ECEF] text-[11px] font-mono text-[#2D3436] whitespace-pre-wrap max-h-36 overflow-y-auto">
                    {kakaoFormattedText}
                  </pre>
                </div>
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="p-4 border-t border-[#E9ECEF] bg-white flex items-center justify-between gap-2 shrink-0 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportImageCard}
                disabled={isExportingImage || gamesToShare.length === 0}
                className="px-3 py-2.5 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#1E272E] text-xs font-bold rounded-2xl transition-colors flex items-center gap-1.5 disabled:opacity-50"
                title={t('play.kakao.saveImage')}
              >
                <ImageIcon className="w-4 h-4 text-[#636E72]" />
                <span className="hidden sm:inline">{t('play.kakao.saveImage')}</span>
                <span className="sm:hidden">{t('play.kakao.imageShort')}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyText}
                disabled={gamesToShare.length === 0}
                className="px-4 py-2.5 bg-white hover:bg-[#F8F9FA] text-[#1E272E] border border-[#E9ECEF] text-xs font-bold rounded-2xl transition-colors flex items-center gap-1.5 disabled:opacity-50"
                title={t('play.kakao.copyTitle')}
              >
                {isCopied ? (
                  <>
                    <Check className="w-4 h-4 text-[#1B7A43]" />
                    <span className="text-[#1B7A43]">{t('play.kakao.copiedDone')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#636E72]" />
                    <span>{t('play.copyPhrase')}</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2.5 text-xs text-[#636E72] hover:text-[#1E272E] font-bold"
              >
                {t('common.close')}
              </button>

              <button
                id="kakao-share-execute-btn"
                type="button"
                onClick={handleNativeOrKakaoShare}
                disabled={gamesToShare.length === 0}
                className="px-5 py-2.5 bg-[#FEE500] hover:bg-[#F5DC00] active:bg-[#E8CE00] text-[#191919] text-xs font-black rounded-2xl transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <MessageCircle className="w-4 h-4 fill-[#191919]" />
                <span>{t('play.kakao.shareButton')}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
