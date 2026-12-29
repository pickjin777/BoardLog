import type React from 'react';
import { lazy, Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Plus, LayoutGrid, List, Download, MessageCircle } from 'lucide-react';
import type { UserGame, PlayRecord, GameOwnershipStatus, MyGameResult, TabType } from './types';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { track } from './services/analytics';
import { backAction, topOverlay, type OverlayName } from './utils/overlayHistory';
import { isNativeShell } from './utils/nativeShell';
import { storage } from './services/storage';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { HomeDashboard } from './components/HomeDashboard';
import { StableGameCard, StableGameListItem, StablePlayCard } from './components/stableCards';
import { MountAfterOpen } from './components/MountAfterOpen';
import { type SharedPlay, decodeSharedPlay, sharedHashPresent, toRecipientRecord } from './utils/sharedPlay';
import { normalizePlay } from './utils/backupImport';
import {
  gameMatchesFilters,
  playMatchesFilters,
  uniqueGameGenres,
  uniqueGameLocations,
  uniqueGameTags,
  uniquePlayLocations,
  type GamePlayerFilter,
  type PlayPlayerFilter
} from './utils/collectionQuery';
import { FilterBottomSheet } from './components/FilterBottomSheet';
import { listViewKind } from './utils/listViewState';
import { TermsChangeNotice } from './components/TermsChangeNotice';
import { EmptyState, ErrorState, FilterEmptyState } from './components/StateViews';
import { CalendarSkeleton, PageSkeleton, TabLoadingSkeleton } from './components/Skeletons';
import { CountUpNumber } from './components/CountUpNumber';
import { TreasureReveal, type TreasureMoment } from './components/TreasureReveal';
import { genreLabel, ownershipLabel, resultLabel } from './i18n/labels';
import { formatLocaleDate } from './utils/formatters';
import { dayHeading } from './utils/memoryCard';
import { matchingCoverAttribution } from './utils/coverAttribution';
import { labelsForGameTitle } from './utils/temporaryCover';
import { useGameTitle } from './components/useGameTitle';
import { isOwnerAccount } from './utils/ownerAccount';
import { supabaseConfigured } from './config/supabasePublic';
import { HomeNotice } from './components/HomeNotice';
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

const GameDetailModal = lazy(() =>
  import('./components/GameDetailModal').then((mod) => ({ default: mod.GameDetailModal }))
);
const GameFormModal = lazy(() => import('./components/GameFormModal').then((mod) => ({ default: mod.GameFormModal })));
const GameScanModal = lazy(() => import('./components/GameScanModal').then((mod) => ({ default: mod.GameScanModal })));
const GameCatalogModal = lazy(() =>
  import('./components/GameCatalogModal').then((mod) => ({ default: mod.GameCatalogModal }))
);
const KakaoShareModal = lazy(() =>
  import('./components/KakaoShareModal').then((mod) => ({ default: mod.KakaoShareModal }))
);
const PlayRecordFormModal = lazy(() =>
  import('./components/PlayRecordFormModal').then((mod) => ({ default: mod.PlayRecordFormModal }))
);
const PlayDetailModal = lazy(() =>
  import('./components/PlayDetailModal').then((mod) => ({ default: mod.PlayDetailModal }))
);
const MyPageView = lazy(() => import('./components/MyPageView').then((mod) => ({ default: mod.MyPageView })));
const AuthModal = lazy(() => import('./components/AuthModal').then((mod) => ({ default: mod.AuthModal })));
const PlayShareSheet = lazy(() =>
  import('./components/PlayShareSheet').then((mod) => ({ default: mod.PlayShareSheet }))
);
const SharedPlayModal = lazy(() =>
  import('./components/SharedPlayModal').then((mod) => ({ default: mod.SharedPlayModal }))
);
const ConfirmModal = lazy(() => import('./components/ConfirmModal').then((mod) => ({ default: mod.ConfirmModal })));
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
  const { user, isLoading: authLoading, signInAnonymously } = useAuth();
  const { showToast } = useToast();

  // Navigation Tab
  const [activeTab, setActiveTab] = useState<TabType>('home');

  // Main Data States
  const [games, setGames] = useState<UserGame[]>([]);
  const [plays, setPlays] = useState<PlayRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigured() || !user || user.isAnonymous || user.authProvider !== 'google') return;
    if (!storage.allowsOffDeviceCollection()) {
      void import('./services/cloud/session').then((mod) => mod.closeAdminSession());
      return;
    }
    const playCount = plays.length;
    const collectionCount = games.length;
    const handle = window.setTimeout(() => {
      void import('./services/cloud/publicCloud').then((mod) => mod.recordUsage(playCount, collectionCount));
    }, 1500);
    return () => window.clearTimeout(handle);
  }, [user, plays.length, games.length]);

  // Search & Filter States for Games tab
  const [gameSearch, setGameSearch] = useState('');
  const [selectedOwnership, setSelectedOwnership] = useState<GameOwnershipStatus | '전체'>('전체');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [selectedGamePlayers, setSelectedGamePlayers] = useState<GamePlayerFilter>('all');
  const [selectedGameLocation, setSelectedGameLocation] = useState<string | null>(null);
  const [gameFiltersOpen, setGameFiltersOpen] = useState(false);
  const [gameViewMode, setGameViewMode] = useState<'grid' | 'list'>('grid');

  // Search & Filter States for Plays tab
  const [playSearch, setPlaySearch] = useState('');
  const [selectedPlayResult, setSelectedPlayResult] = useState<MyGameResult | '전체'>('전체');
  const [selectedPlayDate, setSelectedPlayDate] = useState<string | null>(null);
  const [selectedPlayLocation, setSelectedPlayLocation] = useState<string | null>(null);
  const [selectedPlayPlayers, setSelectedPlayPlayers] = useState<PlayPlayerFilter>('all');
  const [playFiltersOpen, setPlayFiltersOpen] = useState(false);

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
  const deletingGameNames = useGameTitle(deletingGame ?? { title: '' });

  const overlay = topOverlay({
    treasure: treasure !== null,
    auth: isAuthOpen,
    catalog: isCatalogModalOpen,
    kakao: isKakaoShareOpen,
    incoming: incomingShare !== null,
    share: sharingPlay !== null,
    collector: collectorSheet !== null,
    gameFilters: gameFiltersOpen,
    playFilters: playFiltersOpen,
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
    else if (name === 'gameFilters') setGameFiltersOpen(false);
    else if (name === 'playFilters') setPlayFiltersOpen(false);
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

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // Android back: without a listener the activity finishes and the app closes
  // even when a sheet is open. Close the sheet, then go home, then leave.
  useEffect(() => {
    if (!isNativeShell()) return;
    let removed = false;
    let remove: (() => void) | undefined;
    void import('@capacitor/app').then(({ App: NativeApp }) =>
      NativeApp.addListener('backButton', () => {
        const action = backAction(overlayRef.current, activeTabRef.current === 'home');
        if (action === 'closeOverlay') {
          const current = overlayRef.current;
          if (pushedOverlay.current) history.back();
          else if (current) closeOverlay(current);
        } else if (action === 'homeTab') {
          setActiveTab('home');
        } else {
          void NativeApp.minimizeApp();
        }
      }).then((handle) => {
        if (removed) void handle.remove();
        else remove = () => void handle.remove();
      })
    );
    return () => {
      removed = true;
      remove?.();
    };
  }, [closeOverlay]);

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
        nowIso: now.toISOString(),
        keepAllChests: isOwnerAccount(user)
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
    if (authLoading) return;
    if (!user) {
      setIsLoading(false);
      setLoadError('이 기기에서 계정을 열지 못했습니다. 다시 시도해 주세요.');
      return;
    }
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
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t('shell.toast.loadDataError'));
      showToast(t('shell.toast.loadDataFailed'), 'error');
    } finally {
      setIsLoading(false);
    }
  }, [user, authLoading, showToast, syncProgress, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // The add and edit screens stay out of the first file. Fetch them while the device is still
  // online so a later offline visit can still type a game or a play. The service worker stores
  // the files the next time this page is the active shell.
  useEffect(() => {
    void import('./components/GameFormModal');
    void import('./components/PlayRecordFormModal');
    void import('./components/ConfirmModal');
  }, []);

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
    if (!user) throw new Error('로그인이 필요합니다.');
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
        showToast(t('shell.toast.gameDeleted', { title: deletingGameNames.primary }), 'info');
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

  const filteredGames = useMemo(
    () =>
      games.filter((game) =>
        gameMatchesFilters(game, {
          query: gameSearch,
          ownership: selectedOwnership,
          tag: selectedTag,
          genre: selectedGenre,
          players: selectedGamePlayers,
          location: selectedGameLocation
        })
      ),
    [games, gameSearch, selectedOwnership, selectedTag, selectedGenre, selectedGamePlayers, selectedGameLocation]
  );

  const filteredPlays = useMemo(
    () =>
      plays.filter((play) =>
        playMatchesFilters(play, {
          query: playSearch,
          result: selectedPlayResult,
          date: selectedPlayDate,
          location: selectedPlayLocation,
          players: selectedPlayPlayers
        })
      ),
    [plays, playSearch, selectedPlayResult, selectedPlayDate, selectedPlayLocation, selectedPlayPlayers]
  );

  const gameGenres = useMemo(() => uniqueGameGenres(games), [games]);
  const gameLocations = useMemo(() => uniqueGameLocations(games), [games]);
  const gameTags = useMemo(() => uniqueGameTags(games), [games]);
  const playLocations = useMemo(() => uniquePlayLocations(plays), [plays]);

  const resetGameFilters = () => {
    setGameSearch('');
    setSelectedOwnership('전체');
    setSelectedTag(null);
    setSelectedGenre(null);
    setSelectedGamePlayers('all');
    setSelectedGameLocation(null);
  };

  const resetPlayFilters = () => {
    setPlaySearch('');
    setSelectedPlayResult('전체');
    setSelectedPlayDate(null);
    setSelectedPlayLocation(null);
    setSelectedPlayPlayers('all');
  };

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
    const next = selectChestVariant(progress, variantId, done, { allVariants: isOwnerAccount(user) });
    try {
      storage.saveCollectorProgress(user.uid, next);
    } catch {
      // The choice stays on screen. The next reconcile keeps it when the badge still holds.
    }
    setProgress(next);
  };

  return (
    <div className="treasure-shell min-h-screen bg-[#F1F3F5] text-[#2D3436] flex flex-col font-sans selection:bg-[#E2B657]/20 selection:text-[#E2B657] lg:pl-60">
      <TermsChangeNotice />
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
        {isLoading ? (
          <TabLoadingSkeleton tab={activeTab} />
        ) : loadError ? (
          <ErrorState
            message={loadError}
            onRetry={() => {
              if (!user) {
                void signInAnonymously();
                return;
              }
              void loadData();
            }}
          />
        ) : (
          <>
            {/* 1. HOME TAB */}
            {activeTab === 'home' && (
              <>
                <HomeNotice />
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
              </>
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
                      <CountUpNumber value={games.length} format={(n) => t('shell.games.total', { count: n, n })} />
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pb-1 [&>button]:shrink-0">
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
                      <Download className="w-3.5 h-3.5 text-[#E2B657]" />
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
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E9ECEF] rounded-full text-xs text-[#1E272E] focus:outline-hidden focus:ring-2 focus:ring-[#E2B657]/20 focus:border-[#E2B657] shadow-sm transition-colors"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <div
                    id="games-ownership-filters"
                    className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto overflow-y-hidden pb-1 scrollbar-none text-xs"
                  >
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
                  <button
                    id="games-open-filters-btn"
                    type="button"
                    onClick={() => setGameFiltersOpen(true)}
                    className="btn-quiet shrink-0 rounded-full px-3 text-xs"
                  >
                    {t('shell.filters.open')}
                  </button>
                </div>

                {gameGenres.length > 0 && (
                  <div id="games-genre-filters" className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                    <button
                      type="button"
                      aria-pressed={selectedGenre === null}
                      onClick={() => setSelectedGenre(null)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-4 ${selectedGenre === null ? 'chip-on' : 'chip-off'}`}
                    >
                      {t('shell.filters.allGenres')}
                    </button>
                    {gameGenres.map((genre) => (
                      <button
                        key={genre}
                        type="button"
                        aria-pressed={selectedGenre === genre}
                        onClick={() => setSelectedGenre(genre)}
                        className={`shrink-0 whitespace-nowrap rounded-full px-4 ${selectedGenre === genre ? 'chip-on' : 'chip-off'}`}
                      >
                        {genreLabel(genre)}
                      </button>
                    ))}
                  </div>
                )}

                {gameTags.length > 0 && (
                  <div id="games-tag-filters" className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
                    <button
                      type="button"
                      aria-pressed={selectedTag === null}
                      onClick={() => setSelectedTag(null)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-4 ${selectedTag === null ? 'chip-on' : 'chip-off'}`}
                    >
                      {t('shell.games.allTags')}
                    </button>
                    {gameTags.map((tag) => (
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
                )}

                {/* Game List / Grid */}
                {listViewKind({
                  loading: false,
                  error: null,
                  total: games.length,
                  visible: filteredGames.length
                }) === 'ready' ? (
                  gameViewMode === 'grid' ? (
                    <div className="game-shelf grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                      {filteredGames.map((game) => (
                        <StableGameCard key={game.id} dense game={game} onClick={() => setViewingGame(game)} />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredGames.map((game) => (
                        <StableGameListItem key={game.id} game={game} onClick={() => setViewingGame(game)} />
                      ))}
                    </div>
                  )
                ) : listViewKind({
                    loading: false,
                    error: null,
                    total: games.length,
                    visible: filteredGames.length
                  }) === 'empty' ? (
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
                  <FilterEmptyState
                    id="games-filter-empty"
                    message={t('shell.games.noMatch', { query: gameSearch || t('common.all') })}
                    onReset={resetGameFilters}
                    actionText={gameSearch ? t('shell.state.directAdd', { query: gameSearch }) : undefined}
                    onAction={
                      gameSearch
                        ? () => {
                            setEditingGame(null);
                            setIsGameFormOpen(true);
                          }
                        : undefined
                    }
                  />
                )}
              </div>
            )}

            {/* 3. PLAYS TAB (플레이 기록) */}
            {activeTab === 'plays' && (
              <div className="space-y-4 pb-20">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 id="plays-tab-title" className="text-xl font-black text-[#1E272E]">
                      {t('shell.nav.plays')}
                    </h2>
                    <p className="text-xs text-[#636E72]">
                      <CountUpNumber value={plays.length} format={(n) => t('shell.plays.total', { count: n, n })} />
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
                  <Suspense fallback={<CalendarSkeleton />}>
                    <PlayCalendar
                      plays={plays}
                      games={games}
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
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E9ECEF] rounded-full text-xs text-[#1E272E] focus:outline-hidden focus:ring-2 focus:ring-[#E2B657]/20 focus:border-[#E2B657] shadow-sm transition-colors"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <div
                    id="plays-result-filters"
                    className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto overflow-y-hidden pb-1 scrollbar-none text-xs"
                  >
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
                  <button
                    id="plays-open-filters-btn"
                    type="button"
                    onClick={() => setPlayFiltersOpen(true)}
                    className="btn-quiet shrink-0 rounded-full px-3 text-xs"
                  >
                    {t('shell.filters.open')}
                  </button>
                </div>

                {playLocations.length > 0 && (
                  <div id="plays-location-filters" className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                    <button
                      type="button"
                      aria-pressed={selectedPlayLocation === null}
                      onClick={() => setSelectedPlayLocation(null)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-4 ${
                        selectedPlayLocation === null ? 'chip-on' : 'chip-off'
                      }`}
                    >
                      {t('shell.filters.allPlaces')}
                    </button>
                    {playLocations.map((place) => (
                      <button
                        key={place}
                        type="button"
                        aria-pressed={selectedPlayLocation === place}
                        onClick={() => setSelectedPlayLocation(place)}
                        className={`shrink-0 whitespace-nowrap rounded-full px-4 ${
                          selectedPlayLocation === place ? 'chip-on' : 'chip-off'
                        }`}
                      >
                        {place}
                      </button>
                    ))}
                  </div>
                )}

                {/* Plays List */}
                {listViewKind({
                  loading: false,
                  error: null,
                  total: plays.length,
                  visible: filteredPlays.length
                }) === 'ready' ? (
                  <div id="memory-card-list" className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredPlays.map((play) => (
                      <div key={play.id} className="relative">
                        <StablePlayCard play={play} games={games} onClick={() => setViewingPlay(play)} />
                        <button
                          id={`play-share-btn-${play.id}`}
                          type="button"
                          onClick={() => {
                            track('share_sheet_opened');
                            setSharingPlay(play);
                          }}
                          className="absolute right-3 top-3 rounded-full bg-[#0E1628]/80 px-3 py-1.5 text-xs font-semibold text-[#F6EBD4]"
                        >
                          {t('play.share.listShare')}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : listViewKind({
                    loading: false,
                    error: null,
                    total: plays.length,
                    visible: filteredPlays.length
                  }) === 'empty' ? (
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
                  <FilterEmptyState
                    id="plays-filter-empty"
                    message={
                      selectedPlayDate
                        ? t('shell.plays.noDayMatch', { day: dayHeading(selectedPlayDate) })
                        : t('shell.plays.noSearchMatch', { query: playSearch || t('common.all') })
                    }
                    onReset={resetPlayFilters}
                    actionText={t('shell.plays.first')}
                    onAction={() => {
                      setEditingPlay(null);
                      setPreselectedGameForPlay(null);
                      setIsPlayFormOpen(true);
                    }}
                  />
                )}
              </div>
            )}

            {/* 4. MY PAGE TAB */}
            {activeTab === 'mypage' && progress && (
              <Suspense fallback={<PageSkeleton />}>
                <CollectorBoard
                  mode="badges"
                  games={sourceGames}
                  plays={sourcePlays}
                  state={progress}
                  now={now}
                  allChests={isOwnerAccount(user)}
                  onSelectVariant={chooseVariant}
                  showcase={{
                    mostPlayedTitle: mostPlayed(games, plays)?.title ?? null,
                    mostPlayedCount: (() => {
                      const favorite = mostPlayed(games, plays);
                      if (!favorite) return 0;
                      const linked = plays.filter((play) => play.gameId === favorite.id).length;
                      return linked || favorite.playCount || 0;
                    })(),
                    photos: plays.flatMap((play) => (play.photos ?? []).map((photo) => photo.url)).slice(0, 8)
                  }}
                />
              </Suspense>
            )}
            {activeTab === 'mypage' && (
              <Suspense fallback={<PageSkeleton />}>
                <MyPageView
                  onOpenAuth={() => setIsAuthOpen(true)}
                  onOpenCatalog={() => setIsCatalogModalOpen(true)}
                  onDataImported={loadData}
                />
              </Suspense>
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

      <MountAfterOpen open={isKakaoShareOpen}>
        <KakaoShareModal
          isOpen={isKakaoShareOpen}
          games={games}
          ownerName={user?.nickname || t('shell.me')}
          onClose={() => setIsKakaoShareOpen(false)}
        />
      </MountAfterOpen>

      <MountAfterOpen open={isCatalogModalOpen}>
        <GameCatalogModal
          isOpen={isCatalogModalOpen}
          games={games}
          ownerName={user?.nickname || t('shell.me')}
          onClose={() => setIsCatalogModalOpen(false)}
        />
      </MountAfterOpen>

      <MountAfterOpen open={isGameFormOpen}>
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
      </MountAfterOpen>

      <MountAfterOpen open={isScanOpen}>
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
      </MountAfterOpen>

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

      <MountAfterOpen open={isPlayFormOpen}>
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
      </MountAfterOpen>

      <MountAfterOpen open={viewingPlay !== null}>
        <PlayDetailModal
          isOpen={!!viewingPlay}
          play={viewingPlay}
          labels={viewingPlay ? labelsForGameTitle(viewingPlay.gameTitle, viewingPlay.gameId, games) : undefined}
          {...matchingCoverAttribution(viewingPlay, games)}
          onClose={() => setViewingPlay(null)}
          onEdit={(play) => {
            setViewingPlay(null);
            setEditingPlay(play);
            setIsPlayFormOpen(true);
          }}
          onDelete={(play) => {
            setDeletingPlay(play);
          }}
          onShare={(play) => {
            setViewingPlay(null);
            track('share_sheet_opened');
            setSharingPlay(play);
          }}
        />
      </MountAfterOpen>

      <MountAfterOpen open={sharingPlay !== null}>
        <PlayShareSheet
          play={sharingPlay}
          games={games}
          onClose={() => setSharingPlay(null)}
          onShared={(playId) =>
            syncProgress(games, plays, (state) => ({
              ...state,
              sharedPlayIds: state.sharedPlayIds.includes(playId)
                ? state.sharedPlayIds
                : [...state.sharedPlayIds, playId]
            }))
          }
        />
      </MountAfterOpen>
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
            allChests={isOwnerAccount(user)}
            onSelectVariant={chooseVariant}
          />
        </Suspense>
      )}
      <MountAfterOpen open={incomingShare !== null}>
        <SharedPlayModal shared={incomingShare} onClose={() => setIncomingShare(null)} onAdd={handleAddSharedPlay} />
      </MountAfterOpen>

      <FilterBottomSheet
        open={gameFiltersOpen}
        title={t('shell.filters.titleGames')}
        groups={[
          {
            id: 'ownership',
            label: t('shell.filters.ownership'),
            value: selectedOwnership,
            choices: OWNERSHIP_TABS.map((tab) => ({
              id: tab,
              label: tab === '전체' ? t('common.all') : ownershipLabel(tab)
            }))
          },
          {
            id: 'genre',
            label: t('shell.filters.genre'),
            value: selectedGenre ?? 'all',
            choices: [
              { id: 'all', label: t('shell.filters.allGenres') },
              ...gameGenres.map((genre) => ({ id: genre, label: genreLabel(genre) }))
            ]
          },
          {
            id: 'players',
            label: t('shell.filters.players'),
            value: selectedGamePlayers,
            choices: [
              { id: 'all', label: t('shell.filters.playersAll') },
              { id: 'under4', label: t('play.kakao.under4') },
              { id: 'twoPlayers', label: t('play.kakao.two') },
              { id: 'party5Plus', label: t('play.kakao.fivePlus') }
            ]
          },
          {
            id: 'location',
            label: t('shell.filters.place'),
            value: selectedGameLocation ?? 'all',
            choices: [
              { id: 'all', label: t('shell.filters.allPlaces') },
              ...gameLocations.map((place) => ({ id: place, label: place }))
            ]
          },
          {
            id: 'tag',
            label: t('shell.filters.tags'),
            value: selectedTag ?? 'all',
            choices: [
              { id: 'all', label: t('shell.games.allTags') },
              ...gameTags.map((tag) => ({ id: tag, label: tag }))
            ]
          }
        ]}
        onClose={() => setGameFiltersOpen(false)}
        onReset={resetGameFilters}
        onApply={(draft) => {
          setSelectedOwnership((draft.ownership as GameOwnershipStatus | '전체') ?? '전체');
          setSelectedGenre(!draft.genre || draft.genre === 'all' ? null : draft.genre);
          setSelectedGamePlayers((draft.players as GamePlayerFilter) ?? 'all');
          setSelectedGameLocation(!draft.location || draft.location === 'all' ? null : draft.location);
          setSelectedTag(!draft.tag || draft.tag === 'all' ? null : draft.tag);
        }}
      />

      <FilterBottomSheet
        open={playFiltersOpen}
        title={t('shell.filters.titlePlays')}
        groups={[
          {
            id: 'result',
            label: t('shell.filters.result'),
            value: selectedPlayResult,
            choices: PLAY_RESULT_TABS.map((tab) => ({
              id: tab,
              label: tab === '전체' ? t('common.all') : resultLabel(tab)
            }))
          },
          {
            id: 'players',
            label: t('shell.filters.players'),
            value: selectedPlayPlayers,
            choices: [
              { id: 'all', label: t('shell.filters.playersAll') },
              { id: 'solo', label: t('shell.filters.solo') },
              { id: 'two', label: t('shell.filters.two') },
              { id: 'group', label: t('shell.filters.group') },
              { id: 'party', label: t('shell.filters.party') }
            ]
          },
          {
            id: 'location',
            label: t('shell.filters.place'),
            value: selectedPlayLocation ?? 'all',
            choices: [
              { id: 'all', label: t('shell.filters.allPlaces') },
              ...playLocations.map((place) => ({ id: place, label: place }))
            ]
          }
        ]}
        onClose={() => setPlayFiltersOpen(false)}
        onReset={resetPlayFilters}
        onApply={(draft) => {
          setSelectedPlayResult((draft.result as MyGameResult | '전체') ?? '전체');
          setSelectedPlayPlayers((draft.players as PlayPlayerFilter) ?? 'all');
          setSelectedPlayLocation(!draft.location || draft.location === 'all' ? null : draft.location);
        }}
      />

      <MountAfterOpen open={isAuthOpen}>
        <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      </MountAfterOpen>

      <MountAfterOpen open={deletingGame !== null}>
        <ConfirmModal
          isOpen={!!deletingGame}
          title={t('shell.games.deleteTitle')}
          message={t('shell.games.deleteMessage', { title: deletingGameNames.primary })}
          confirmText={t('shell.confirm.delete')}
          isDestructive
          onConfirm={handleConfirmDeleteGame}
          onCancel={() => setDeletingGame(null)}
        />
      </MountAfterOpen>

      <MountAfterOpen open={deletingPlay !== null}>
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
      </MountAfterOpen>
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
