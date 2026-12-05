import type React from 'react';
import { lazy, Suspense, useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Plus, LayoutGrid, List, Download, MessageCircle } from 'lucide-react';
import type { UserGame, PlayRecord, GameOwnershipStatus, MyGameResult, TabType } from './types';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { track } from './services/analytics';
import { topOverlay, type OverlayName } from './utils/overlayHistory';
import { storage } from './services/storage';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { HomeDashboard } from './components/HomeDashboard';
import { GameCard } from './components/GameCard';
import { GameListItem } from './components/GameListItem';
import { GameFormModal } from './components/GameFormModal';
import { GameScanModal } from './components/GameScanModal';
const GameDetailModal = lazy(() =>
  import('./components/GameDetailModal').then((mod) => ({ default: mod.GameDetailModal }))
);
import { GameCatalogModal } from './components/GameCatalogModal';
import { KakaoShareModal } from './components/KakaoShareModal';
import { PlayCard } from './components/PlayCard';
import { PlayRecordFormModal } from './components/PlayRecordFormModal';
import { PlayDetailModal } from './components/PlayDetailModal';
import { MyPageView } from './components/MyPageView';
import { AuthModal } from './components/AuthModal';
import { PlayShareSheet } from './components/PlayShareSheet';
import { SharedPlayModal } from './components/SharedPlayModal';
import { type SharedPlay, decodeSharedPlay, sharedHashPresent, toRecipientRecord } from './utils/sharedPlay';
import { normalizePlay } from './utils/backupImport';
import { ConfirmModal } from './components/ConfirmModal';
import { LocalStorageNotice } from './components/LocalStorageNotice';
import { LoadingState, EmptyState, ErrorState } from './components/StateViews';
import { TreasureReveal, type TreasureMoment } from './components/TreasureReveal';
import { ownershipLabel, resultLabel } from './i18n/labels';
import { formatLocaleDate } from './utils/formatters';
import { dayHeading } from './utils/memoryCard';
import { matchesAnyTitle } from './utils/titleMatch';
import { cleanMemo, mostPlayed } from './utils/shelf';
import {
  didLevelUp,
  emptyCollectorState,
  levelFromXp,
  progressGames,
  progressPlays,
  questSnapshots,
  reconcileCollector,
  selectChestVariant,
  totalXp,
  visibleQuestIds,
  type CollectorState
} from './utils/collectorProgress';
import type { CollectorMode } from './components/CollectorBoard';

const PlayCalendar = lazy(() => import('./components/PlayCalendar').then((mod) => ({ default: mod.PlayCalendar })));
const CollectorBoard = lazy(() =>
  import('./components/CollectorBoard').then((mod) => ({ default: mod.CollectorBoard }))
);

const OWNERSHIP_TABS: (GameOwnershipStatus | '전체')[] = [
  '전체',
  '보유중',
  '하고 싶음',
  '빌려줌',
  '빌림',
  '판매예정',
  '판매완료',
  '분실',
  '처분'
];

const PLAY_RESULT_TABS: (MyGameResult | '전체')[] = ['전체', '승리', '패배', '무승부'];

const MainApp: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();

  // Navigation Tab
  const [activeTab, setActiveTab] = useState<TabType>('home');

  // Main Data States
  const [games, setGames] = useState<UserGame[]>([]);
  const [plays, setPlays] = useState<PlayRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Search & Filter States for Games tab
  const [gameSearch, setGameSearch] = useState('');
  const [selectedOwnership, setSelectedOwnership] = useState<GameOwnershipStatus | '전체'>('전체');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [gameViewMode, setGameViewMode] = useState<'grid' | 'list'>('grid');

  // Search & Filter States for Plays tab
  const [playSearch, setPlaySearch] = useState('');
  const [selectedPlayResult, setSelectedPlayResult] = useState<MyGameResult | '전체'>('전체');
  const [selectedPlayDate, setSelectedPlayDate] = useState<string | null>(null);

  // Modals Management
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [isKakaoShareOpen, setIsKakaoShareOpen] = useState(false);
  const [isGameFormOpen, setIsGameFormOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [scanAllowsRecognition, setScanAllowsRecognition] = useState(true);
  const [editingGame, setEditingGame] = useState<UserGame | null>(null);
  const [viewingGame, setViewingGame] = useState<UserGame | null>(null);

  const [isPlayFormOpen, setIsPlayFormOpen] = useState(false);
  const [editingPlay, setEditingPlay] = useState<PlayRecord | null>(null);
  const [sharingPlay, setSharingPlay] = useState<PlayRecord | null>(null);
  const [incomingShare, setIncomingShare] = useState<SharedPlay | null>(null);
  const [viewingPlay, setViewingPlay] = useState<PlayRecord | null>(null);
  const [preselectedGameForPlay, setPreselectedGameForPlay] = useState<UserGame | null>(null);

  // Confirm delete modals
  const [deletingGame, setDeletingGame] = useState<UserGame | null>(null);
  const [deletingPlay, setDeletingPlay] = useState<PlayRecord | null>(null);
  const [treasure, setTreasure] = useState<TreasureMoment | null>('enter');
  const [progress, setProgress] = useState<CollectorState | null>(null);
  const [collectorSheet, setCollectorSheet] = useState<Exclude<CollectorMode, 'badges'> | null>(null);

  const overlay = topOverlay({
    treasure: treasure !== null,
    auth: isAuthOpen,
    catalog: isCatalogModalOpen,
    kakao: isKakaoShareOpen,
    incoming: incomingShare !== null,
    share: sharingPlay !== null,
    collector: collectorSheet !== null,
    game: viewingGame !== null,
    play: viewingPlay !== null,
    playForm: isPlayFormOpen,
    gameForm: isGameFormOpen,
    scan: isScanOpen,
    deleteGame: deletingGame !== null,
    deletePlay: deletingPlay !== null
  });
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const pushedOverlay = useRef(false);

  const closeOverlay = useCallback((name: OverlayName) => {
    if (name === 'treasure') setTreasure(null);
    else if (name === 'auth') setIsAuthOpen(false);
    else if (name === 'catalog') setIsCatalogModalOpen(false);
    else if (name === 'kakao') setIsKakaoShareOpen(false);
    else if (name === 'incoming') setIncomingShare(null);
    else if (name === 'share') setSharingPlay(null);
    else if (name === 'collector') setCollectorSheet(null);
    else if (name === 'game') setViewingGame(null);
    else if (name === 'play') setViewingPlay(null);
    else if (name === 'playForm') {
      setIsPlayFormOpen(false);
      setEditingPlay(null);
    } else if (name === 'gameForm') {
      setIsGameFormOpen(false);
      setEditingGame(null);
    } else if (name === 'scan') setIsScanOpen(false);
    else if (name === 'deleteGame') setDeletingGame(null);
    else setDeletingPlay(null);
  }, []);

  useEffect(() => {
    if (!overlay) {
      if (pushedOverlay.current) {
        pushedOverlay.current = false;
        history.back();
      }
      return;
    }
    if (!pushedOverlay.current) {
      history.pushState({ boardlogOverlay: overlay }, '');
      pushedOverlay.current = true;
    }
    const onPop = () => {
      pushedOverlay.current = false;
      const current = overlayRef.current;
      if (current) closeOverlay(current);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [overlay, closeOverlay]);

  const syncProgress = useCallback(
    (nextGames: UserGame[], nextPlays: PlayRecord[], patch?: (state: CollectorState) => CollectorState) => {
      if (!user) return false;
      const previous = storage.getCollectorProgress(user.uid);
      const base = patch ? patch(previous ?? emptyCollectorState()) : previous;
      const now = new Date();
      const reconciled = reconcileCollector({
        previous: base,
        games: progressGames(nextGames),
        plays: progressPlays(nextPlays),
        now,
        nowIso: now.toISOString()
      });
      const xp = totalXp(reconciled);
      const level = levelFromXp(xp).level;
      let acknowledged = reconciled.acknowledgedLevel;
      let leveled = false;
      if (acknowledged == null) acknowledged = level;
      else if (didLevelUp(acknowledged, xp)) {
        acknowledged = level;
        leveled = true;
        setTreasure('level');
      }
      const stored = { ...reconciled, acknowledgedLevel: acknowledged };
      try {
        storage.saveCollectorProgress(user.uid, stored);
      } catch {
        // The games and plays are already stored. Opening the app again derives this key.
      }
      setProgress(stored);
      return leveled;
    },
    [user]
  );

  // Fetch all user data
  const loadData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [fetchedGames, fetchedPlays] = await Promise.all([
        storage.getUserGames(user.uid),
        storage.getPlayRecords(user.uid)
      ]);
      setGames(fetchedGames);
      setPlays(fetchedPlays);
      syncProgress(fetchedGames, fetchedPlays);
    } catch {
      setLoadError(t('shell.toast.loadDataError'));
      showToast(t('shell.toast.loadDataFailed'), 'error');
    } finally {
      setIsLoading(false);
    }
  }, [user, showToast, syncProgress, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // --- Handlers: Game CRUD ---
  const handleSaveGame = async (
    gameData: Omit<UserGame, 'id' | 'createdAt' | 'updatedAt'>,
    source: { fromSeed: boolean }
  ) => {
    if (!user) return;
    if (editingGame) {
      // Update
      const updated = await storage.updateUserGame(user.uid, editingGame.id, gameData);
      if (updated) {
        const nextGames = games.map((g) => (g.id === updated.id ? updated : g));
        setGames(nextGames);
        syncProgress(nextGames, plays);
        if (viewingGame?.id === updated.id) {
          setViewingGame(updated);
        }
        showToast(t('shell.toast.gameUpdated', { title: updated.title }), 'success');
      }
    } else {
      // Create
      const newGame = await storage.addUserGame(user.uid, gameData);
      track('game_added', { method: source.fromSeed ? 'seed' : 'manual' });
      const nextGames = [newGame, ...games];
      setGames(nextGames);
      if (!syncProgress(nextGames, plays)) setTreasure('acquire');
      showToast(t('shell.toast.gameAdded', { title: newGame.title }), 'success');
    }
    setEditingGame(null);
    setIsGameFormOpen(false);
  };

  const handleSaveMemo = async (memo: string) => {
    if (!user || !viewingGame) return;
    const updated = await storage.updateUserGame(user.uid, viewingGame.id, { memo: cleanMemo(memo) });
    setGames((current) => current.map((game) => (game.id === updated.id ? updated : game)));
    setViewingGame(updated);
    showToast(t('shell.toast.memoSaved'), 'success');
  };

  const handleRegisterScannedGames = async (scanned: Omit<UserGame, 'id' | 'createdAt' | 'updatedAt'>[]) => {
    if (!user) return;
    const created: UserGame[] = [];
    try {
      for (const game of scanned) {
        created.push(await storage.addUserGame(user.uid, game));
        track('game_added', { method: 'scan' });
      }
    } finally {
      // Whatever was written before a failure is already saved, so reflect it either way.
      if (created.length > 0) {
        const nextGames = [...[...created].reverse(), ...games];
        setGames(nextGames);
        if (!syncProgress(nextGames, plays)) setTreasure('acquire');
      }
    }
    showToast(t('shell.toast.gamesRegistered', { count: created.length, n: created.length }), 'success');
  };

  const handleConfirmDeleteGame = async () => {
    if (!user || !deletingGame) return;
    try {
      const ok = await storage.deleteUserGame(user.uid, deletingGame.id);
      if (ok) {
        const nextGames = games.filter((g) => g.id !== deletingGame.id);
        setGames(nextGames);
        syncProgress(nextGames, plays);
        if (viewingGame?.id === deletingGame.id) {
          setViewingGame(null);
        }
        showToast(t('shell.toast.gameDeleted', { title: deletingGame.title }), 'info');
      }
    } catch {
      showToast(t('shell.toast.deleteError'), 'error');
    } finally {
      setDeletingGame(null);
    }
  };

  // A shared play arrives in the URL hash. Clear it right away so a reload does not reopen it
  // and the friends' names do not linger in the address bar or history.
  // Also on hashchange: opening a second link while the app is already open only changes the
  // fragment, which does not reload the page.
  useEffect(() => {
    const readSharedHash = () => {
      const { hash, pathname, search } = window.location;
      if (!sharedHashPresent(hash)) return;
      window.history.replaceState(null, '', pathname + search);
      const shared = decodeSharedPlay(hash);
      if (shared) {
        track('share_link_opened');
        setIncomingShare(shared);
      } else {
        showToast(t('shell.toast.shareDamaged'), 'error');
      }
    };
    readSharedHash();
    window.addEventListener('hashchange', readSharedHash);
    return () => window.removeEventListener('hashchange', readSharedHash);
  }, [showToast, t]);

  const handleAddSharedPlay = async (myIndex: number) => {
    if (!user || !incomingShare) return;
    const imported = normalizePlay(toRecipientRecord(incomingShare, myIndex));
    if (!imported) {
      showToast(t('shell.toast.shareUnreadable'), 'error');
      return;
    }
    try {
      // Same path as backup restore: fresh id, whitelisted fields, duplicate check, ownership.
      const plan = await storage.planImport(user.uid, {
        games: [],
        plays: [imported],
        invalidCount: 0,
        progress: null
      });
      if (plan.newPlays.length === 0) {
        showToast(t('shell.toast.shareDuplicate'), 'info');
      } else {
        await storage.commitImport(user.uid, plan);
        track('share_link_added');
        await loadData();
        showToast(t('shell.toast.shareAdded'), 'success');
      }
      setIncomingShare(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('shell.toast.shareAddFailed'), 'error');
    }
  };

  const handleRemoveSampleData = async () => {
    if (!user) return;
    try {
      const removed = await storage.removeSampleData(user.uid);
      await loadData();
      showToast(t('shell.toast.sampleRemoved', { plays: removed.plays, games: removed.games }), 'success');
    } catch {
      showToast(t('shell.toast.sampleRemoveFailed'), 'error');
    }
  };

  // --- Handlers: Play Record CRUD ---
  const handleSavePlay = async (playData: Omit<PlayRecord, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!user) return;
    setSelectedPlayDate(null);
    if (editingPlay) {
      // Update
      const updated = await storage.updatePlayRecord(user.uid, editingPlay.id, playData);
      if (updated) {
        const nextPlays = plays.map((p) => (p.id === updated.id ? updated : p));
        setPlays(nextPlays);
        if (viewingPlay?.id === updated.id) {
          setViewingPlay(updated);
        }
        // Refresh games play counts
        const updatedGames = await storage.getUserGames(user.uid);
        setGames(updatedGames);
        syncProgress(updatedGames, nextPlays);
        showToast(t('shell.toast.playUpdated'), 'success');
      }
    } else {
      // Create
      const newPlay = await storage.addPlayRecord(user.uid, playData);
      track('play_saved');
      if (playData.photos.length > 0) track('play_photo_added', { count: playData.photos.length });
      const nextPlays = [newPlay, ...plays];
      setPlays(nextPlays);
      // Refresh games to update playCount
      const updatedGames = await storage.getUserGames(user.uid);
      setGames(updatedGames);
      syncProgress(updatedGames, nextPlays);
      showToast(t('shell.toast.playSaved'), 'success');
      track('share_sheet_opened');
      setSharingPlay(newPlay);
    }
    setEditingPlay(null);
    setIsPlayFormOpen(false);
    setPreselectedGameForPlay(null);
  };

  const handleConfirmDeletePlay = async () => {
    if (!user || !deletingPlay) return;
    try {
      const ok = await storage.deletePlayRecord(user.uid, deletingPlay.id);
      if (ok) {
        const nextPlays = plays.filter((p) => p.id !== deletingPlay.id);
        setPlays(nextPlays);
        if (viewingPlay?.id === deletingPlay.id) {
          setViewingPlay(null);
        }
        const updatedGames = await storage.getUserGames(user.uid);
        setGames(updatedGames);
        syncProgress(updatedGames, nextPlays);
        showToast(t('shell.toast.playDeleted'), 'info');
      }
    } catch {
      showToast(t('shell.toast.playDeleteError'), 'error');
    } finally {
      setDeletingPlay(null);
    }
  };

  // Quick Action from Game Card/Detail
  const handleStartPlayForGame = (game: UserGame) => {
    setPreselectedGameForPlay(game);
    setEditingPlay(null);
    setViewingGame(null);
    setIsPlayFormOpen(true);
  };

  // Filtered Games
  const filteredGames = games.filter((g) => {
    const matchesSearch =
      !gameSearch.trim() ||
      matchesAnyTitle(g, gameSearch) ||
      g.publisher.toLowerCase().includes(gameSearch.toLowerCase()) ||
      g.genre.some((tag) => tag.toLowerCase().includes(gameSearch.toLowerCase())) ||
      g.storageLocation.toLowerCase().includes(gameSearch.toLowerCase());

    const matchesOwnership = selectedOwnership === '전체' || g.ownershipStatus === selectedOwnership;
    const matchesTag = selectedTag === null || (g.tags ?? []).includes(selectedTag);

    return matchesSearch && matchesOwnership && matchesTag;
  });

  // Filtered Plays
  const filteredPlays = plays.filter((p) => {
    const matchesSearch =
      !playSearch.trim() ||
      p.gameTitle.toLowerCase().includes(playSearch.toLowerCase()) ||
      p.location.toLowerCase().includes(playSearch.toLowerCase()) ||
      p.participants.some((part) => part.name.toLowerCase().includes(playSearch.toLowerCase()));

    const matchesResult = selectedPlayResult === '전체' || p.myResult === selectedPlayResult;
    const matchesDate = selectedPlayDate === null || p.date === selectedPlayDate;

    return matchesSearch && matchesResult && matchesDate;
  });

  const now = new Date();
  const sourceGames = progressGames(games);
  const sourcePlays = progressPlays(plays);
  const weekIds = new Set(visibleQuestIds(now));
  const weekQuests = questSnapshots(sourceGames, sourcePlays, now).filter((quest) => weekIds.has(quest.id));
  const questTeaser = weekQuests.find((quest) => !quest.done) ?? weekQuests[0] ?? null;
  const xp = progress ? totalXp(progress) : 0;
  const chooseVariant = (variantId: string) => {
    if (!user || !progress) return;
    const done = new Set(
      questSnapshots(sourceGames, sourcePlays, now)
        .filter((quest) => quest.done)
        .map((quest) => quest.id)
    );
    const next = selectChestVariant(progress, variantId, done);
    try {
      storage.saveCollectorProgress(user.uid, next);
    } catch {
      // The choice stays on screen. The next reconcile keeps it when the badge still holds.
    }
    setProgress(next);
  };

  return (
    <div className="treasure-shell min-h-screen bg-[#F1F3F5] text-[#2D3436] flex flex-col font-sans selection:bg-[#4834D4]/20 selection:text-[#4834D4] lg:pl-60">
      {treasure && !sharingPlay && (
        <TreasureReveal kind={treasure} variant={progress?.chestVariant} onDone={() => setTreasure(null)} />
      )}
      {/* Top Fixed Header */}
      <Navbar onOpenAuth={() => setIsAuthOpen(true)} chestVariant={progress?.chestVariant} />

      {/* Phone stays a single column. Tablet and desktop use the extra width. */}
      <main
        id="app-shell-main"
        className="flex-1 w-full min-w-0 max-w-xl md:max-w-3xl lg:max-w-6xl mx-auto px-4 md:px-6 pt-4 lg:pb-12"
      >
        <LocalStorageNotice
          onBackup={() => {
            setActiveTab('mypage');
            window.setTimeout(() => {
              document.getElementById('export-json-btn')?.scrollIntoView({ block: 'center' });
            }, 50);
          }}
        />
        {isLoading ? (
          <LoadingState message={t('shell.state.loadingBoardlog')} />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={loadData} />
        ) : (
          <>
            {/* 1. HOME TAB */}
            {activeTab === 'home' && (
              <HomeDashboard
                games={games}
                plays={plays}
                xp={xp}
                questTeaser={questTeaser}
                onOpenLevel={() => setCollectorSheet('track')}
                onOpenQuests={() => setCollectorSheet('quests')}
                onRemoveSampleData={handleRemoveSampleData}
                onOpenAddPlay={() => {
                  setEditingPlay(null);
                  setPreselectedGameForPlay(null);
                  setIsPlayFormOpen(true);
                }}
                onOpenAddGame={() => {
                  setEditingGame(null);
                  setIsGameFormOpen(true);
                }}
                onOpenCatalog={() => setIsCatalogModalOpen(true)}
                onOpenKakaoShare={() => setIsKakaoShareOpen(true)}
                onSelectGame={(game) => setViewingGame(game)}
                onSelectPlay={(play) => setViewingPlay(play)}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {/* 2. GAMES TAB (내 보드게임) */}
            {activeTab === 'games' && (
              <div className="space-y-4 pb-6">
                {/* Title stays full width. At 320px a side-by-side row wrapped the heading mid-word. */}
                <div className="space-y-3">
                  <div>
                    <h2 id="games-tab-title" className="text-xl font-black text-[#1E272E]">
                      {t('shell.games.collection')}
                    </h2>
                    <p className="text-xs text-[#636E72]">
                      {t('shell.games.total', { count: games.length, n: games.length })}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [&>button]:shrink-0">
                    {/* Add Game Button */}
                    <button
                      id="games-add-game-btn"
                      type="button"
                      onClick={() => {
                        setEditingGame(null);
                        setIsGameFormOpen(true);
                      }}
                      className="btn-gold inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-medium"
                      title={t('shell.games.add')}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('shell.games.add')}</span>
                    </button>

                    {/* KakaoTalk Share Button */}
                    <button
                      id="games-kakao-share-btn"
                      type="button"
                      onClick={() => setIsKakaoShareOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FEE500] hover:bg-[#F5DC00] active:bg-[#E8CE00] text-[#191919] rounded-2xl text-xs font-black shadow-xs transition-colors border border-[#F5DC00]"
                      title={t('shell.games.kakaoTitle')}
                    >
                      <MessageCircle className="w-3.5 h-3.5 fill-[#191919]" />
                      <span className="hidden sm:inline">{t('shell.games.kakaoShare')}</span>
                      <span className="sm:hidden">{t('shell.games.kakaoShareShort')}</span>
                    </button>

                    {/* Catalog Print & PDF Export Button */}
                    <button
                      id="games-print-catalog-btn"
                      type="button"
                      onClick={() => setIsCatalogModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-[#F8F9FA] text-[#1E272E] rounded-2xl text-xs font-bold border border-[#E9ECEF] shadow-sm transition-colors"
                      title={t('shell.games.catalogTitle')}
                    >
                      <Download className="w-3.5 h-3.5 text-[#4834D4]" />
                      <span className="hidden sm:inline">{t('shell.games.catalog')}</span>
                      <span className="sm:hidden">PDF</span>
                    </button>

                    <div className="flex items-center gap-1 bg-white p-1 rounded-2xl border border-[#E9ECEF] shadow-sm">
                      <button
                        type="button"
                        onClick={() => setGameViewMode('grid')}
                        className={`rounded-xl ${gameViewMode === 'grid' ? 'chip-on' : 'chip-off'}`}
                        aria-label={t('shell.games.grid')}
                        aria-pressed={gameViewMode === 'grid'}
                        title={t('shell.games.grid')}
                      >
                        <LayoutGrid className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGameViewMode('list')}
                        className={`rounded-xl ${gameViewMode === 'list' ? 'chip-on' : 'chip-off'}`}
                        aria-label={t('shell.games.list')}
                        aria-pressed={gameViewMode === 'list'}
                        title={t('shell.games.list')}
                      >
                        <List className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search
                    className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#636E72]"
                    aria-hidden="true"
                  />
                  <input
                    id="games-search-input"
                    type="text"
                    aria-label={t('shell.games.searchLabel')}
                    placeholder={t('shell.games.searchPlaceholder')}
                    value={gameSearch}
                    onChange={(e) => setGameSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E9ECEF] rounded-full text-xs text-[#1E272E] focus:outline-hidden focus:ring-2 focus:ring-[#4834D4]/20 focus:border-[#4834D4] shadow-sm transition-colors"
                  />
                </div>

                {/* Ownership Filter Pills */}
                <div id="games-ownership-filters" className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                  {OWNERSHIP_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSelectedOwnership(tab)}
                      aria-pressed={selectedOwnership === tab}
                      className={`shrink-0 whitespace-nowrap rounded-full px-4 ${
                        selectedOwnership === tab ? 'chip-on' : 'chip-off'
                      }`}
                    >
                      {tab === '전체' ? t('common.all') : ownershipLabel(tab)}
                    </button>
                  ))}
                </div>

                {(() => {
                  const tags = [...new Set(games.flatMap((game) => game.tags ?? []))].sort((a, b) =>
                    a.localeCompare(b, 'ko')
                  );
                  if (tags.length === 0) return null;
                  return (
                    <div id="games-tag-filters" className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
                      <button
                        type="button"
                        aria-pressed={selectedTag === null}
                        onClick={() => setSelectedTag(null)}
                        className={`shrink-0 whitespace-nowrap rounded-full px-4 ${selectedTag === null ? 'chip-on' : 'chip-off'}`}
                      >
                        {t('shell.games.allTags')}
                      </button>
                      {tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={selectedTag === tag}
                          onClick={() => setSelectedTag(tag)}
                          className={`shrink-0 whitespace-nowrap rounded-full px-4 ${selectedTag === tag ? 'chip-on' : 'chip-off'}`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  );
                })()}

                {/* Game List / Grid */}
                {filteredGames.length > 0 ? (
                  gameViewMode === 'grid' ? (
                    <div className="game-shelf grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                      {filteredGames.map((game) => (
                        <GameCard
                          key={game.id}
                          dense
                          game={game}
                          onClick={() => setViewingGame(game)}
                          onDelete={(e) => {
                            e.stopPropagation();
                            setDeletingGame(game);
                          }}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredGames.map((game) => (
                        <GameListItem
                          key={game.id}
                          game={game}
                          onClick={() => setViewingGame(game)}
                          onDelete={(e) => {
                            e.stopPropagation();
                            setDeletingGame(game);
                          }}
                        />
                      ))}
                    </div>
                  )
                ) : games.length === 0 ? (
                  <EmptyState
                    title={t('shell.games.emptyTitle')}
                    description={t('shell.games.emptyDescription')}
                    actionText={t('shell.games.add')}
                    onAction={() => {
                      setEditingGame(null);
                      setIsGameFormOpen(true);
                    }}
                  />
                ) : (
                  <div className="p-8 bg-white rounded-2xl border border-[#E9ECEF] text-center space-y-3 shadow-sm">
                    <p className="text-xs text-[#636E72]">{t('shell.games.noMatch', { query: gameSearch })}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGame(null);
                        setIsGameFormOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4834D4] hover:bg-[#3c2ab9] text-white text-xs font-bold rounded-full transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('shell.state.directAdd', { query: gameSearch })}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 3. PLAYS TAB (플레이 기록) */}
            {activeTab === 'plays' && (
              <div className="space-y-4 pb-20">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xl font-black text-[#1E272E]">{t('shell.nav.plays')}</h2>
                    <p className="text-xs text-[#636E72]">
                      {t('shell.plays.total', { count: plays.length, n: plays.length })}
                    </p>
                  </div>

                  <button
                    id="plays-tab-add-btn"
                    type="button"
                    onClick={() => {
                      setEditingPlay(null);
                      setPreselectedGameForPlay(null);
                      setIsPlayFormOpen(true);
                    }}
                    className="btn-gold inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('shell.plays.new')}</span>
                  </button>
                </div>

                {plays.length > 0 && (
                  <Suspense
                    fallback={
                      <div role="status" className="paper rounded-3xl px-4 py-6 text-sm text-[#1C160E]">
                        {t('shell.plays.calendarLoading')}
                      </div>
                    }
                  >
                    <PlayCalendar
                      plays={plays}
                      selectedDate={selectedPlayDate}
                      onSelectDate={(dateKey) =>
                        setSelectedPlayDate((current) => (current === dateKey ? null : dateKey))
                      }
                    />
                  </Suspense>
                )}

                {selectedPlayDate && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#F6EBD4]">
                      {t('shell.plays.memoryCards', { day: dayHeading(selectedPlayDate) })}
                    </p>
                    <button
                      id="plays-show-all-btn"
                      type="button"
                      onClick={() => setSelectedPlayDate(null)}
                      className="btn-cream rounded-full px-4 text-sm"
                    >
                      {t('shell.plays.all')}
                    </button>
                  </div>
                )}

                {/* Search Bar */}
                <div className="relative">
                  <Search
                    className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#636E72]"
                    aria-hidden="true"
                  />
                  <input
                    id="plays-search-input"
                    type="text"
                    aria-label={t('shell.plays.searchLabel')}
                    placeholder={t('shell.plays.searchPlaceholder')}
                    value={playSearch}
                    onChange={(e) => setPlaySearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E9ECEF] rounded-full text-xs text-[#1E272E] focus:outline-hidden focus:ring-2 focus:ring-[#4834D4]/20 focus:border-[#4834D4] shadow-sm transition-colors"
                  />
                </div>

                {/* Result Filter Tabs */}
                <div id="plays-result-filters" className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                  {PLAY_RESULT_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSelectedPlayResult(tab)}
                      aria-pressed={selectedPlayResult === tab}
                      className={`shrink-0 whitespace-nowrap rounded-full px-4 ${
                        selectedPlayResult === tab ? 'chip-on' : 'chip-off'
                      }`}
                    >
                      {tab === '전체' ? t('common.all') : resultLabel(tab)}
                    </button>
                  ))}
                </div>

                {/* Plays List */}
                {filteredPlays.length > 0 ? (
                  <div id="memory-card-list" className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredPlays.map((play) => (
                      <PlayCard key={play.id} play={play} onClick={() => setViewingPlay(play)} />
                    ))}
                  </div>
                ) : plays.length === 0 ? (
                  <EmptyState
                    title={t('shell.plays.emptyTitle')}
                    description={t('shell.plays.emptyDescription')}
                    actionText={t('shell.plays.first')}
                    onAction={() => {
                      setEditingPlay(null);
                      setPreselectedGameForPlay(null);
                      setIsPlayFormOpen(true);
                    }}
                  />
                ) : (
                  <div
                    id="plays-filter-empty"
                    className="p-8 bg-white rounded-2xl border border-[#E9ECEF] text-center text-sm text-[#F6EBD4] shadow-sm"
                  >
                    {selectedPlayDate
                      ? t('shell.plays.noDayMatch', { day: dayHeading(selectedPlayDate) })
                      : t('shell.plays.noSearchMatch', { query: playSearch })}
                  </div>
                )}
              </div>
            )}

            {/* 4. MY PAGE TAB */}
            {activeTab === 'mypage' && progress && (
              <Suspense
                fallback={
                  <p role="status" className="paper mb-4 rounded-3xl px-4 py-4 text-sm text-[#1C160E]">
                    {t('shell.plays.badgesLoading')}
                  </p>
                }
              >
                <CollectorBoard
                  mode="badges"
                  games={sourceGames}
                  plays={sourcePlays}
                  state={progress}
                  now={now}
                  onSelectVariant={chooseVariant}
                  showcase={{
                    mostPlayedTitle: mostPlayed(games, plays)?.title ?? null,
                    mostPlayedCount: (() => {
                      const favorite = mostPlayed(games, plays);
                      if (!favorite) return 0;
                      const linked = plays.filter((play) => play.gameId === favorite.id).length;
                      return linked || favorite.playCount || 0;
                    })(),
                    photos: plays.flatMap((play) => play.photos.map((photo) => photo.url)).slice(0, 8)
                  }}
                />
              </Suspense>
            )}
            {activeTab === 'mypage' && (
              <MyPageView
                onOpenAuth={() => setIsAuthOpen(true)}
                onOpenCatalog={() => setIsCatalogModalOpen(true)}
                onDataImported={loadData}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom Navigation & Big Central FAB */}
      <BottomNav
        currentTab={activeTab}
        onTabChange={setActiveTab}
        onQuickAddPlay={() => {
          setEditingPlay(null);
          setPreselectedGameForPlay(null);
          setIsPlayFormOpen(true);
        }}
      />

      {/* --- ALL MODALS --- */}
      {/* KakaoTalk Share Modal */}
      <KakaoShareModal
        isOpen={isKakaoShareOpen}
        games={games}
        ownerName={user?.nickname || t('shell.me')}
        onClose={() => setIsKakaoShareOpen(false)}
      />

      {/* Game Catalog & PDF Print Modal */}
      <GameCatalogModal
        isOpen={isCatalogModalOpen}
        games={games}
        ownerName={user?.nickname || t('shell.me')}
        onClose={() => setIsCatalogModalOpen(false)}
      />

      {/* Game Add/Edit Modal */}
      <GameFormModal
        isOpen={isGameFormOpen}
        initialGame={editingGame}
        defaultSearchQuery={gameSearch}
        onClose={() => {
          setIsGameFormOpen(false);
          setEditingGame(null);
        }}
        onSave={handleSaveGame}
        onOpenScan={() => {
          setScanAllowsRecognition(true);
          setIsGameFormOpen(false);
          setEditingGame(null);
          setIsScanOpen(true);
        }}
        onPickPhoto={() => {
          setScanAllowsRecognition(false);
          setIsGameFormOpen(false);
          setEditingGame(null);
          setIsScanOpen(true);
        }}
      />

      {/* Bulk Registration from Photos */}
      <GameScanModal
        isOpen={isScanOpen}
        allowRecognition={scanAllowsRecognition}
        onClose={() => setIsScanOpen(false)}
        onManualEntry={() => {
          setIsScanOpen(false);
          setEditingGame(null);
          setIsGameFormOpen(true);
        }}
        existingGames={games}
        onRegister={handleRegisterScannedGames}
      />

      {viewingGame && (
        <Suspense fallback={<p role="status">{t('shell.games.opening')}</p>}>
          <GameDetailModal
            isOpen
            game={viewingGame}
            plays={plays}
            games={games}
            onOpenPlay={(play) => {
              setViewingGame(null);
              setViewingPlay(play);
            }}
            onClose={() => setViewingGame(null)}
            onEdit={(game) => {
              setViewingGame(null);
              setEditingGame(game);
              setIsGameFormOpen(true);
            }}
            onDelete={(game) => {
              setDeletingGame(game);
            }}
            onStartPlay={handleStartPlayForGame}
            onSaveMemo={(memo) => {
              void handleSaveMemo(memo);
            }}
          />
        </Suspense>
      )}

      {/* Play Add/Edit Modal */}
      <PlayRecordFormModal
        isOpen={isPlayFormOpen}
        initialPlay={editingPlay}
        preselectedGame={preselectedGameForPlay}
        userGames={games}
        pastPlays={plays}
        onClose={() => {
          setIsPlayFormOpen(false);
          setEditingPlay(null);
          setPreselectedGameForPlay(null);
        }}
        onSave={handleSavePlay}
      />

      {/* Play Details Modal */}
      <PlayDetailModal
        isOpen={!!viewingPlay}
        play={viewingPlay}
        onClose={() => setViewingPlay(null)}
        onEdit={(play) => {
          setViewingPlay(null);
          setEditingPlay(play);
          setIsPlayFormOpen(true);
        }}
        onDelete={(play) => {
          setDeletingPlay(play);
        }}
      />

      <PlayShareSheet
        play={sharingPlay}
        onClose={() => setSharingPlay(null)}
        onShared={(playId) =>
          syncProgress(games, plays, (state) => ({
            ...state,
            sharedPlayIds: state.sharedPlayIds.includes(playId) ? state.sharedPlayIds : [...state.sharedPlayIds, playId]
          }))
        }
      />
      {collectorSheet && progress && (
        <Suspense fallback={null}>
          <CollectorBoard
            mode={collectorSheet}
            sheet
            games={sourceGames}
            plays={sourcePlays}
            state={progress}
            now={now}
            onClose={() => setCollectorSheet(null)}
            onSelectVariant={chooseVariant}
          />
        </Suspense>
      )}
      <SharedPlayModal shared={incomingShare} onClose={() => setIncomingShare(null)} onAdd={handleAddSharedPlay} />

      {/* Auth Modal */}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />

      {/* Delete Game Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deletingGame}
        title={t('shell.games.deleteTitle')}
        message={t('shell.games.deleteMessage', { title: deletingGame?.title ?? '' })}
        confirmText={t('shell.confirm.delete')}
        isDestructive
        onConfirm={handleConfirmDeleteGame}
        onCancel={() => setDeletingGame(null)}
      />

      {/* Delete Play Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deletingPlay}
        title={t('shell.plays.deleteTitle')}
        message={t('shell.plays.deleteMessage', {
          title: deletingPlay?.gameTitle ?? '',
          date: deletingPlay?.date ? formatLocaleDate(deletingPlay.date) : ''
        })}
        confirmText={t('shell.confirm.delete')}
        isDestructive
        onConfirm={handleConfirmDeletePlay}
        onCancel={() => setDeletingPlay(null)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <MainApp />
      </AuthProvider>
    </ToastProvider>
  );
}
