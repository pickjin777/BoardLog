import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  Printer,
  BookOpen,
  LayoutGrid,
  List,
  MapPin,
  Dices,
  Copy,
  Info,
  Download,
  Search,
  Loader2
} from 'lucide-react';
import type { UserGame, GameOwnershipStatus } from '../types';
import { genreLabel, ownershipLabel } from '../i18n/labels';
import { formatLocaleDate, formatPlayerLabel } from '../utils/formatters';
import { matchesAnyTitle } from '../utils/titleMatch';
import { coverLabels } from '../utils/temporaryCover';
import { CoverImage } from './CoverPlaceholder';
import { useDialogA11y } from './useDialogA11y';
import { getGameIndexKey, KOREAN_INDEX_KEYS } from '../utils/koreanIndex';
import { useToast } from '../context/ToastContext';
import { track } from '../services/analytics';

interface GameCatalogModalProps {
  isOpen: boolean;
  games: UserGame[];
  ownerName: string;
  onClose: () => void;
}

type CatalogViewMode = 'table' | 'cards' | 'index';
type SortOption = 'title' | 'location' | 'playCount' | 'weight' | 'recent';

export const GameCatalogModal: React.FC<GameCatalogModalProps> = ({ isOpen, games, ownerName, onClose }) => {
  const { t } = useTranslation();
  const { showToast } = useToast();

  // Settings
  const [viewMode, setViewMode] = useState<CatalogViewMode>('table');
  const [sortOption, setSortOption] = useState<SortOption>('title');
  const [statusFilter, setStatusFilter] = useState<GameOwnershipStatus | '전체'>('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Toggles for print elements
  const [showImages, setShowImages] = useState(true);
  const [showLocations, setShowLocations] = useState(true);
  const [showNotes] = useState(true);
  const [showStatsCover, setShowStatsCover] = useState(true);
  const [optionsOpen, setOptionsOpen] = useState(false);

  // Filter and sort games
  const processedGames = useMemo(() => {
    let list = games.filter((g) => {
      const matchesStatus = statusFilter === '전체' || g.ownershipStatus === statusFilter;
      const matchesQuery =
        !searchQuery.trim() ||
        matchesAnyTitle(g, searchQuery) ||
        g.storageLocation.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.genre.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesStatus && matchesQuery;
    });

    list = [...list].sort((a, b) => {
      switch (sortOption) {
        case 'title':
          return a.title.localeCompare(b.title, 'ko');
        case 'location':
          return (a.storageLocation || 'ZZZ').localeCompare(b.storageLocation || 'ZZZ', 'ko');
        case 'playCount':
          return (b.playCount || 0) - (a.playCount || 0);
        case 'weight':
          return (b.weight || 0) - (a.weight || 0);
        default:
          return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
    });

    return list;
  }, [games, statusFilter, searchQuery, sortOption]);

  // Group by Korean / Alphabet index for 'index' view
  const groupedByIndex = useMemo(() => {
    const map = new Map<string, UserGame[]>();
    processedGames.forEach((game) => {
      const key = getGameIndexKey(game.title);
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(game);
      } else {
        map.set(key, [game]);
      }
    });
    return map;
  }, [processedGames]);

  // Statistics calculation for cover summary
  const stats = useMemo(() => {
    const total = processedGames.length;
    const totalPlays = processedGames.reduce((acc, g) => acc + (g.playCount || 0), 0);
    const locations = Array.from(new Set(processedGames.map((g) => g.storageLocation).filter(Boolean)));
    const genreMap: Record<string, number> = {};
    processedGames.forEach((g) => {
      g.genre.forEach((gen) => {
        genreMap[gen] = (genreMap[gen] || 0) + 1;
      });
    });
    const topGenres = Object.entries(genreMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return { total, totalPlays, locationCount: locations.length, topGenres };
  }, [processedGames]);

  // Real PDF file generation and direct download
  const handleSavePdf = async () => {
    const targetElement = document.getElementById('printable-catalog-document');
    if (!targetElement) {
      window.print();
      return;
    }

    setIsGeneratingPdf(true);
    showToast(t('game.catalog.generating'), 'info');

    try {
      // Loaded here so the PDF libraries stay out of the first screen.
      // Vite may hand back either the module or the default export itself.
      const [jspdfLoaded, html2canvasLoaded] = await Promise.all([import('jspdf'), import('html2canvas')]);
      const jsPDF = jspdfLoaded.default ?? jspdfLoaded;
      const html2canvas = html2canvasLoaded.default ?? html2canvasLoaded;
      const canvas = await html2canvas(targetElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1024
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth(); // 210mm
      const pdfHeight = pdf.internal.pageSize.getHeight(); // 297mm

      const imgWidth = pdfWidth;
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      // Add first page
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pdfHeight;

      // Add subsequent pages if document is longer than one page
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pdfHeight;
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      const fileName = t('game.catalog.fileName', {
        name: ownerName || t('game.catalog.fallbackName'),
        date: dateStr
      });
      pdf.save(fileName);
      track('catalog_exported');

      showToast(t('game.catalog.pdfDone', { fileName }), 'success');
    } catch (error) {
      console.error('PDF Generation Error:', error);
      showToast(t('game.catalog.pdfFailed'), 'info');
      window.print();
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Browser print fallback handler
  const printTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (printTimer.current != null) window.clearTimeout(printTimer.current);
    },
    []
  );

  const handlePrint = () => {
    showToast(t('game.catalog.printHint'), 'info');
    if (printTimer.current != null) window.clearTimeout(printTimer.current);
    printTimer.current = window.setTimeout(() => {
      window.print();
    }, 250);
  };

  // Copy as Text / TSV table for spreadsheet
  const handleCopyText = () => {
    const headers = [
      t('game.catalog.colIndex'),
      t('game.catalog.colTitle'),
      t('game.catalog.colTitleEn'),
      t('game.catalog.colPlayers'),
      t('game.catalog.colMinutes'),
      t('game.catalog.colWeight'),
      t('game.catalog.colGenre'),
      t('game.catalog.colLocation'),
      t('game.catalog.colStatus'),
      t('game.catalog.colPlays')
    ];
    const rows = processedGames.map((g, idx) => [
      `#${String(idx + 1).padStart(3, '0')}`,
      g.title,
      g.titleEn || '-',
      t('game.catalog.playersNamed', { min: g.minPlayers, max: g.maxPlayers }),
      t('duration.minutes_other', { count: g.playTime }),
      `${g.weight.toFixed(1)}/5.0`,
      g.genre.map((tag) => genreLabel(tag)).join(', '),
      g.storageLocation || t('game.unspecified'),
      ownershipLabel(g.ownershipStatus),
      t('game.plays', { count: g.playCount || 0 })
    ]);

    const tsvContent = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');
    navigator.clipboard.writeText(tsvContent);
    track('catalog_exported');
    showToast(t('game.catalog.copyDone'), 'success');
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  const sortOptions: { id: SortOption; label: string }[] = [
    { id: 'title', label: t('game.catalog.sortTitle') },
    { id: 'location', label: t('game.catalog.sortLocation') },
    { id: 'playCount', label: t('game.catalog.sortPlays') },
    { id: 'weight', label: t('game.catalog.sortWeight') },
    { id: 'recent', label: t('game.catalog.sortRecent') }
  ];
  const sortLabel = sortOptions.find((opt) => opt.id === sortOption)?.label ?? '';
  const playerChip = (game: UserGame) =>
    game.minPlayers === game.maxPlayers
      ? formatPlayerLabel(`${game.minPlayers}인`)
      : formatPlayerLabel(`${game.minPlayers}~${game.maxPlayers}인`);
  const minutes = (count: number) => t('duration.minutes_other', { count });

  return (
    <AnimatePresence>
      <div
        id="game-catalog-modal-overlay"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-stretch justify-center overflow-hidden bg-black/50 sm:items-center"
        style={{
          paddingTop: 'max(8px, var(--safe-area-inset-top, env(safe-area-inset-top, 0px)))',
          paddingRight: 'max(8px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px)))',
          paddingBottom: 'max(8px, var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))',
          paddingLeft: 'max(8px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)))'
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="printable-catalog-root my-auto flex h-full max-h-full min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E9ECEF] bg-white shadow-2xl"
        >
          <div
            id="catalog-sheet-scroll"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: axe requires a keyboard stop so this scroll region can move
            tabIndex={0}
            className="printable-catalog-content min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
          >
            <div className="no-print border-b border-[#E9ECEF] bg-white">
              <div className="flex items-center gap-2 px-3 py-1.5">
                <BookOpen className="h-4 w-4 shrink-0 text-[#E2B657]" aria-hidden="true" />
                <h2 className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="shrink-0 text-base font-medium leading-5 text-[#F6EBD4]">
                    {t('game.catalog.title')}
                  </span>
                  <span className="shrink-0 text-xs text-[#E4D3B4]">
                    {t('game.catalog.kinds', { count: processedGames.length })}
                  </span>
                  <span className="truncate text-[11px] text-[#636E72]">{t('game.catalog.subtitle')}</span>
                </h2>
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#F1F3F5] px-3 text-xs font-bold text-[#1E272E] hover:bg-[#E9ECEF] sm:inline-flex"
                  title={t('game.catalog.copyTitle')}
                >
                  <Copy className="h-3.5 w-3.5 text-[#636E72]" />
                  <span>{t('game.catalog.copy')}</span>
                </button>
              </div>

              <div className="space-y-2 bg-[#F8F9FA] px-3 py-2 text-xs">
                <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-[#E9ECEF] bg-white p-1">
                  {(
                    [
                      ['table', t('game.catalog.viewTable'), List],
                      ['cards', t('game.catalog.viewCards'), LayoutGrid],
                      ['index', t('game.catalog.viewIndex'), BookOpen]
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={viewMode === id}
                      onClick={() => setViewMode(id)}
                      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1.5 font-bold transition-colors ${
                        viewMode === id ? 'bg-[#E2B657] text-white shadow-xs' : 'text-[#636E72] hover:text-[#1E272E]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex min-w-0 items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <label htmlFor="catalog-search-input" className="sr-only">
                      {t('game.catalog.searchLabel')}
                    </label>
                    <Search
                      className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#636E72]"
                      aria-hidden="true"
                    />
                    <input
                      id="catalog-search-input"
                      type="text"
                      placeholder={t('common.search')}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-full border border-[#E9ECEF] bg-white py-1.5 pr-3 pl-8 text-xs text-[#1E272E] focus:border-[#E2B657] focus:outline-hidden"
                    />
                  </div>

                  <label htmlFor="catalog-status-filter" className="sr-only">
                    {t('game.catalog.statusLabel')}
                  </label>
                  <select
                    id="catalog-status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as GameOwnershipStatus | '전체')}
                    className="max-w-[42%] shrink rounded-full border border-[#E9ECEF] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1E272E] focus:border-[#E2B657] focus:outline-hidden"
                  >
                    <option value="전체">{t('game.catalog.statusAll')}</option>
                    <option value="보유중">{t('game.catalog.ownedOnly')}</option>
                    <option value="빌려줌">{ownershipLabel('빌려줌')}</option>
                    <option value="빌림">{ownershipLabel('빌림')}</option>
                    <option value="판매예정">{ownershipLabel('판매예정')}</option>
                    <option value="판매완료">{ownershipLabel('판매완료')}</option>
                  </select>

                  <button
                    type="button"
                    aria-pressed={optionsOpen}
                    aria-expanded={optionsOpen}
                    aria-controls="catalog-options-panel"
                    onClick={() => setOptionsOpen((open) => !open)}
                    className={`shrink-0 rounded-full px-3 text-xs font-bold ${
                      optionsOpen
                        ? 'bg-[#E2B657] text-[#1A1408] shadow-xs'
                        : 'border border-[#E9ECEF] bg-white text-[#636E72] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    {t('game.catalog.options')}
                  </button>
                </div>

                <div
                  id="catalog-options-panel"
                  hidden={!optionsOpen}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#636E72]"
                >
                  <label className="flex min-h-12 cursor-pointer items-center gap-1.5 select-none">
                    <input
                      type="checkbox"
                      checked={showImages}
                      onChange={(e) => setShowImages(e.target.checked)}
                      className="rounded text-[#E2B657]"
                    />
                    <span>{t('game.catalog.showPhotos')}</span>
                  </label>
                  <label className="flex min-h-12 cursor-pointer items-center gap-1.5 select-none">
                    <input
                      type="checkbox"
                      checked={showLocations}
                      onChange={(e) => setShowLocations(e.target.checked)}
                      className="rounded text-[#E2B657]"
                    />
                    <span>{t('game.catalog.emphasizeLocation')}</span>
                  </label>
                  <label className="flex min-h-12 cursor-pointer items-center gap-1.5 select-none">
                    <input
                      type="checkbox"
                      checked={showStatsCover}
                      onChange={(e) => setShowStatsCover(e.target.checked)}
                      className="rounded text-[#E2B657]"
                    />
                    <span>{t('game.catalog.includeCover')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F3F5] px-3 text-xs font-bold text-[#1E272E] hover:bg-[#E9ECEF] sm:hidden"
                    title={t('game.catalog.copyTitle')}
                  >
                    <Copy className="h-3.5 w-3.5 text-[#636E72]" />
                    <span>{t('game.catalog.copy')}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <span className="sr-only">{t('game.catalog.sortBy')}</span>
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={sortOption === opt.id}
                      onClick={() => setSortOption(opt.id)}
                      className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                        sortOption === opt.id
                          ? 'bg-[#E2B657] text-[#1A1408] shadow-xs'
                          : 'border border-[#E9ECEF] bg-white text-[#636E72] hover:bg-[#F1F3F5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <section
              id="printable-catalog-document"
              aria-label={t('game.catalog.previewLabel')}
              className="printable-catalog-content min-w-0 space-y-6 bg-white p-5 sm:p-8"
            >
              {/* Document Cover / Header Section */}
              {showStatsCover && (
                <div className="print-avoid-break p-6 sm:p-7 rounded-3xl bg-[#F8F9FA] border-2 border-[#1E272E]/10 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#1E272E]/10 pb-4">
                    <div>
                      <h1 className="text-2xl font-medium text-[#1E272E] sm:text-3xl">
                        {t('game.catalog.coverTitle', { name: ownerName })}
                      </h1>
                      <p className="text-xs text-[#636E72] mt-0.5 font-medium">{t('game.catalog.printList')}</p>
                    </div>

                    <div className="text-right text-xs text-[#636E72] shrink-0">
                      <p className="font-bold text-[#1E272E]">
                        {t('game.catalog.published', { date: formatLocaleDate() })}
                      </p>
                      <p className="text-[11px] text-[#636E72]">
                        {t('game.catalog.sortBy')} {sortLabel}
                      </p>
                    </div>
                  </div>

                  {/* KPI Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-white rounded-2xl border border-[#E9ECEF] text-center">
                      <span className="text-[10px] text-[#636E72] font-bold block">{t('game.catalog.statGames')}</span>
                      <span className="text-xl font-black text-[#1E272E]">{stats.total}</span>
                      <span className="text-[10px] text-[#636E72] font-semibold"> {t('game.catalog.unitKind')}</span>
                    </div>
                    <div className="p-3 bg-white rounded-2xl border border-[#E9ECEF] text-center">
                      <span className="text-[10px] text-[#636E72] font-bold block">{t('game.catalog.statPlays')}</span>
                      <span className="text-xl font-black text-[#E2B657]">{stats.totalPlays}</span>
                      <span className="text-[10px] text-[#636E72] font-semibold"> {t('game.catalog.unitPlays')}</span>
                    </div>
                    <div className="p-3 bg-white rounded-2xl border border-[#E9ECEF] text-center">
                      <span className="text-[10px] text-[#636E72] font-bold block">{t('game.catalog.statPlaces')}</span>
                      <span className="text-xl font-black text-[#1E272E]">{stats.locationCount}</span>
                      <span className="text-[10px] text-[#636E72] font-semibold"> {t('game.catalog.unitPlaces')}</span>
                    </div>
                    <div className="p-3 bg-white rounded-2xl border border-[#E9ECEF] text-center">
                      <span className="text-[10px] text-[#636E72] font-bold block">{t('game.catalog.statGenres')}</span>
                      <div className="text-[11px] font-black text-[#1E272E] truncate mt-1">
                        {stats.topGenres.map(([tag]) => genreLabel(tag)).join(', ') || t('game.catalog.variousGenres')}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Empty list alert */}
              {processedGames.length === 0 ? (
                <div className="p-12 text-center text-[#636E72] space-y-2 border-2 border-dashed border-[#E9ECEF] rounded-3xl">
                  <Dices className="w-8 h-8 mx-auto text-[#636E72]" />
                  <p className="font-bold text-sm text-[#1E272E]">{t('game.catalog.empty')}</p>
                  <p className="text-xs">{t('game.catalog.emptyHint')}</p>
                </div>
              ) : null}

              {/* 1. LIBRARY INDEX TABLE VIEW */}
              {viewMode === 'table' && processedGames.length > 0 && (
                <div className="space-y-3">
                  <section
                    // biome-ignore lint/a11y/noNoninteractiveTabindex: the wide table scrolls sideways and needs a keyboard stop
                    tabIndex={0}
                    aria-label={t('game.catalog.tableLabel')}
                    className="max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-[#E9ECEF]"
                  >
                    <table className="print-table w-max min-w-full border-collapse text-left text-xs text-[#1E272E]">
                      <thead>
                        <tr className="bg-[#F8F9FA] border-b border-[#E9ECEF] text-[11px] font-black text-[#636E72]">
                          <th className="p-2.5 text-center w-12">No.</th>
                          {showImages && <th className="p-2.5 w-12 text-center">{t('game.catalog.colCover')}</th>}
                          <th className="p-2.5 min-w-[140px]">{t('game.catalog.colTitleOriginal')}</th>
                          <th className="p-2.5 text-center w-20">{t('game.catalog.colPlayers')}</th>
                          <th className="p-2.5 text-center w-16">{t('game.catalog.colTime')}</th>
                          <th className="p-2.5 text-center w-16">{t('game.catalog.colWeight')}</th>
                          <th className="p-2.5 min-w-[100px]">{t('game.catalog.colGenre')}</th>
                          {showLocations && <th className="p-2.5 min-w-[110px]">{t('game.catalog.colStorage')}</th>}
                          <th className="p-2.5 text-center w-16">{t('game.catalog.colPlay')}</th>
                          <th className="p-2.5 text-center w-16">{t('game.catalog.colStatus')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E9ECEF]">
                        {processedGames.map((game, idx) => (
                          <tr key={game.id} className="print-avoid-break hover:bg-[#F8F9FA] transition-colors">
                            <td className="p-2.5 text-center font-bold text-[#636E72] text-[11px]">
                              {String(idx + 1).padStart(2, '0')}
                            </td>

                            {showImages && (
                              <td className="p-2 text-center">
                                <CoverImage
                                  title={game.title}
                                  imageUrl={game.imageUrl}
                                  labels={coverLabels(game)}
                                  credit={game.imageCredit}
                                  className="mx-auto h-9 w-9 rounded-lg border border-[#E9ECEF] object-cover"
                                />
                              </td>
                            )}

                            <td className="p-2.5">
                              <div className="font-black text-[#1E272E] text-xs">{game.title}</div>
                              {game.titleEn && (
                                <div className="text-[10px] text-[#636E72] font-medium">{game.titleEn}</div>
                              )}
                            </td>

                            <td className="p-2.5 text-center font-semibold text-[11px]">{playerChip(game)}</td>

                            <td className="p-2.5 text-center font-semibold text-[11px]">{minutes(game.playTime)}</td>

                            <td className="p-2.5 text-center">
                              <span className="inline-block px-1.5 py-0.5 rounded-md bg-[#F1F3F5] font-black text-[10px] text-[#1E272E]">
                                {game.weight.toFixed(1)}
                              </span>
                            </td>

                            <td className="p-2.5">
                              <div className="flex flex-wrap gap-1">
                                {game.genre.map((gen, gIdx) => (
                                  <span
                                    // biome-ignore lint/suspicious/noArrayIndexKey: static, never reordered list; no stable id exists
                                    key={gIdx}
                                    className="text-[9px] px-1.5 py-0.5 rounded-md bg-[#F1F3F5] text-[#636E72] font-semibold"
                                  >
                                    {genreLabel(gen)}
                                  </span>
                                ))}
                              </div>
                            </td>

                            {showLocations && (
                              <td className="p-2.5">
                                {game.storageLocation ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E2B657] bg-[#E2B657]/10 px-2 py-0.5 rounded-md">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    <span>{game.storageLocation}</span>
                                  </span>
                                ) : (
                                  <span className="text-[#636E72] text-[11px]">-</span>
                                )}
                              </td>
                            )}

                            <td className="p-2.5 text-center font-bold text-[#1E272E] text-[11px]">
                              {t('game.plays', { count: game.playCount || 0 })}
                            </td>

                            <td className="p-2.5 text-center">
                              <span
                                className={`inline-block text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                  game.ownershipStatus === '보유중'
                                    ? 'bg-[#1B7A43]/10 text-[#1B7A43]'
                                    : game.ownershipStatus === '빌려줌'
                                      ? 'bg-[#E67E22]/10 text-[#E67E22]'
                                      : 'bg-[#F1F3F5] text-[#636E72]'
                                }`}
                              >
                                {ownershipLabel(game.ownershipStatus)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                </div>
              )}

              {/* 2. ILLUSTRATED BOOK CATALOGUE CARDS VIEW */}
              {viewMode === 'cards' && processedGames.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {processedGames.map((game, idx) => (
                    <div
                      key={game.id}
                      className="print-avoid-break p-4 bg-white rounded-2xl border-2 border-[#E9ECEF] flex gap-4 items-start relative"
                    >
                      {/* Index call number badge */}
                      <div className="absolute top-3 right-3 text-[10px] font-black text-[#636E72] bg-[#F1F3F5] px-2 py-0.5 rounded-full">
                        #{String(idx + 1).padStart(3, '0')}
                      </div>

                      {showImages && (
                        <CoverImage
                          title={game.title}
                          imageUrl={game.imageUrl}
                          labels={coverLabels(game)}
                          credit={game.imageCredit}
                          className="h-20 w-20 shrink-0 rounded-xl border border-[#E9ECEF] object-cover shadow-xs sm:h-24 sm:w-24"
                        />
                      )}

                      <div className="flex-1 min-w-0 pr-12">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span
                            className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${
                              game.ownershipStatus === '보유중'
                                ? 'bg-[#1B7A43]/10 text-[#1B7A43]'
                                : 'bg-[#F1F3F5] text-[#636E72]'
                            }`}
                          >
                            {ownershipLabel(game.ownershipStatus)}
                          </span>
                          {game.storageLocation && showLocations && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-[#E2B657] bg-[#E2B657]/10 px-2 py-0.5 rounded-full">
                              <MapPin className="w-2.5 h-2.5" />
                              <span>{game.storageLocation}</span>
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-black text-[#1E272E] leading-snug">{game.title}</h3>
                        {game.titleEn && (
                          <p className="text-[10px] text-[#636E72] font-medium truncate mb-2">{game.titleEn}</p>
                        )}

                        {/* Specs */}
                        <div className="grid grid-cols-3 gap-1 py-1.5 my-1.5 border-y border-[#E9ECEF] text-[10px] text-center">
                          <div>
                            <span className="text-[#636E72] block text-[9px]">{t('game.catalog.colPlayers')}</span>
                            <span className="font-bold text-[#1E272E]">{playerChip(game)}</span>
                          </div>
                          <div>
                            <span className="text-[#636E72] block text-[9px]">{t('game.catalog.colTime')}</span>
                            <span className="font-bold text-[#1E272E]">{minutes(game.playTime)}</span>
                          </div>
                          <div>
                            <span className="text-[#636E72] block text-[9px]">{t('game.catalog.colWeight')}</span>
                            <span className="font-bold text-[#E2B657]">{game.weight.toFixed(1)}</span>
                          </div>
                        </div>

                        {/* Genres */}
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {game.genre.map((gen, gIdx) => (
                            <span
                              // biome-ignore lint/suspicious/noArrayIndexKey: static, never reordered list; no stable id exists
                              key={gIdx}
                              className="text-[9px] px-1.5 py-0.5 rounded-md bg-[#F1F3F5] text-[#636E72] font-semibold"
                            >
                              {genreLabel(gen)}
                            </span>
                          ))}
                        </div>

                        {/* Notes / Rules summary */}
                        {showNotes && game.notes && (
                          <p className="text-[10px] text-[#636E72] mt-2 line-clamp-2 bg-[#F8F9FA] p-2 rounded-xl border border-[#E9ECEF]">
                            {game.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 3. KOREAN / ALPHABET SYLLABARY INDEX VIEW (가나다 목차형) */}
              {viewMode === 'index' && processedGames.length > 0 && (
                <div className="space-y-6">
                  {KOREAN_INDEX_KEYS.map((key) => {
                    const items = groupedByIndex.get(key);
                    if (!items || items.length === 0) return null;

                    return (
                      <div key={key} className="print-avoid-break space-y-2">
                        <div className="flex items-center gap-2 pb-1.5 border-b-2 border-[#1E272E]">
                          <span className="w-8 h-8 rounded-xl bg-[#E2B657] text-[#1A1408] flex items-center justify-center font-black text-sm">
                            {key}
                          </span>
                          <h4 className="text-sm font-black text-[#1E272E]">
                            {t('game.catalog.indexSection', { key, count: items.length })}
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {items.map((game) => (
                            <div
                              key={game.id}
                              className="p-3 bg-[#F8F9FA] rounded-xl border border-[#E9ECEF] flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-[#1E272E] truncate">{game.title}</div>
                                <div className="text-[10px] text-[#636E72] flex items-center gap-2 mt-0.5">
                                  <span>{formatPlayerLabel(`${game.minPlayers}~${game.maxPlayers}인`)}</span>
                                  <span>•</span>
                                  <span>{minutes(game.playTime)}</span>
                                  {game.storageLocation && (
                                    <>
                                      <span>•</span>
                                      <span className="text-[#E2B657] font-bold">{game.storageLocation}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <span className="text-[10px] font-black text-[#E2B657] px-2 py-0.5 rounded-md bg-white border border-[#E9ECEF] shrink-0">
                                {game.weight.toFixed(1)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Document Bottom Footer */}
              <div className="print-avoid-break pt-6 border-t border-[#E9ECEF] flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#636E72]">
                <div>{t('game.catalog.footerIndex', { name: ownerName })}</div>
                <div className="mt-1 sm:mt-0 font-medium">
                  {t('game.catalog.printedAt', { date: formatLocaleDate(), count: processedGames.length })}
                </div>
              </div>
            </section>
          </div>

          <div
            id="catalog-sheet-actions"
            className="no-print flex shrink-0 flex-col gap-1 border-t border-[#E9ECEF] bg-[#F8F9FA] px-3 py-2"
          >
            <p id="catalog-export-hint" className="flex items-center gap-1.5 text-[11px] leading-4 text-[#636E72]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#E2B657]" aria-hidden="true" />
              <span className="line-clamp-1">
                {[
                  <strong key="save">{t('game.catalog.savePdfQuoted')}</strong>,
                  t('game.catalog.hintAfterSave'),
                  <strong key="print">{t('game.catalog.printQuoted')}</strong>,
                  t('game.catalog.hintAfterPrint')
                ]}
              </span>
            </p>

            <div className="flex w-full items-center justify-end gap-1.5">
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={onClose}
                className="rounded-full px-4 py-2 text-xs font-bold text-[#636E72] transition-colors hover:bg-[#E9ECEF]"
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                aria-describedby="catalog-export-hint"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E9ECEF] bg-white px-3 py-2.5 text-xs font-bold text-[#1E272E] transition-colors hover:bg-[#F1F3F5]"
              >
                <Printer className="h-3.5 w-3.5 text-[#636E72]" />
                <span>{t('game.catalog.printDialog')}</span>
              </button>
              <button
                id="catalog-print-btn"
                type="button"
                aria-describedby="catalog-export-hint"
                disabled={isGeneratingPdf}
                onClick={handleSavePdf}
                className="inline-flex items-center gap-2 rounded-full bg-[#E2B657] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#C9A24A] disabled:opacity-60"
              >
                {isGeneratingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{isGeneratingPdf ? t('game.catalog.savingPdf') : t('game.catalog.savePdf')}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
