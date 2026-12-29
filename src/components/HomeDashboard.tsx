import type React from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, Plus, ArrowRight, Download, MessageCircle } from 'lucide-react';
import type { UserGame, PlayRecord } from '../types';
import { StableGameCard, StablePlayCard } from './stableCards';
import { LevelTrack } from './LevelTrack';
import { formatDuration } from '../utils/formatters';
import { findRemovableSampleData } from '../services/storage';
import { activitySummary, neglectedGames, recentPlayRail, todaysTreasure } from '../utils/shelf';
import { coverLabels } from '../utils/temporaryCover';
import { CoverImage } from './CoverPlaceholder';
import { CountUpNumber } from './CountUpNumber';

export interface QuestTeaser {
  id: string;
  title: string;
  current: number;
  goal: number;
}

interface HomeDashboardProps {
  games: UserGame[];
  plays: PlayRecord[];
  xp: number;
  questTeaser: QuestTeaser | null;
  onOpenAddPlay: () => void;
  onOpenAddGame: () => void;
  onOpenCatalog?: () => void;
  onOpenKakaoShare?: () => void;
  onOpenLevel: () => void;
  onOpenQuests: () => void;
  onSelectGame: (game: UserGame) => void;
  onSelectPlay: (play: PlayRecord) => void;
  onNavigateTab: (tab: 'games' | 'plays') => void;
  onRemoveSampleData?: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  games,
  plays,
  xp,
  questTeaser,
  onOpenAddPlay,
  onOpenAddGame,
  onOpenCatalog,
  onOpenKakaoShare,
  onOpenLevel,
  onOpenQuests,
  onSelectGame,
  onSelectPlay,
  onNavigateTab,
  onRemoveSampleData
}) => {
  const { t } = useTranslation();
  const sampleLead = t('shell.home.sampleBefore');
  const sampleMark = t('shell.home.sampleEmphasis');
  const sampleTail = t('shell.home.sampleAfter');
  const removableSample = findRemovableSampleData(games, plays);
  const hasSampleData = removableSample.samplePlays.length + removableSample.sampleGames.length > 0;

  const totalGames = games.length;
  const totalPlays = plays.length;
  const totalMinutes = plays.reduce((acc, p) => acc + (p.durationMinutes || 0), 0);
  const winCount = plays.filter((p) => p.myResult === '승리').length;
  const winRate = totalPlays > 0 ? Math.round((winCount / totalPlays) * 100) : 0;

  const recentPlays = plays.slice(0, 3);
  const favoriteGames = [...games].sort((a, b) => (b.playCount || 0) - (a.playCount || 0)).slice(0, 4);
  const treasure = todaysTreasure(games, plays);
  const activity = activitySummary(plays, new Date());
  const recentRail = recentPlayRail(plays);
  const quietRail = neglectedGames(games, plays, new Date());

  return (
    <div className="space-y-3 pb-4">
      <section id="home-treasure" className="home-hero rounded-3xl px-3 py-3">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#E2B657]">{t('shell.home.todaysTreasure')}</p>
            <h2 className="mt-1 text-xl font-medium leading-snug text-[#F6EBD4]">
              {treasure ? treasure.title : t('shell.home.recordToday')}
            </h2>
            <p id="home-activity-14" className="mt-1 text-xs leading-relaxed text-[#E4D3B4]">
              {activity.line}
            </p>
          </div>
          {treasure ? (
            <button
              type="button"
              onClick={() => onSelectGame(treasure)}
              className="shrink-0 rounded-xl"
              aria-label={t('shell.home.openGame', { title: treasure.title })}
            >
              <CoverImage
                title={treasure.title}
                imageUrl={treasure.imageUrl}
                labels={coverLabels(treasure)}
                credit={treasure.imageCredit}
                className="h-[84px] w-[min(28vw,96px)] shrink-0 rounded-xl object-cover"
              />
            </button>
          ) : (
            <img
              className="home-chest"
              src="/hero/chest-320.webp"
              srcSet="/hero/chest-160.webp 160w, /hero/chest-320.webp 320w, /hero/chest-480.webp 480w"
              sizes="96px"
              alt=""
              width={480}
              height={410}
            />
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            id="dashboard-add-play-cta"
            type="button"
            onClick={onOpenAddPlay}
            className="btn-gold inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-center text-sm font-medium"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>{t('shell.home.newPlay')}</span>
          </button>
          <button
            id="dashboard-add-game-cta"
            type="button"
            onClick={onOpenAddGame}
            className="btn-cream inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-center text-sm font-medium"
          >
            <Layers className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>{t('shell.games.add')}</span>
          </button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {onOpenKakaoShare && (
            <button
              id="dashboard-open-kakao-cta"
              type="button"
              onClick={onOpenKakaoShare}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FEE500] px-3 py-2 text-center text-sm font-medium text-[#191919]"
            >
              <MessageCircle className="h-4 w-4 shrink-0 fill-[#191919]" strokeWidth={1.5} />
              <span>{t('shell.home.kakaoList')}</span>
            </button>
          )}
          {onOpenCatalog && (
            <button
              id="dashboard-open-catalog-cta"
              type="button"
              onClick={onOpenCatalog}
              className="btn-quiet inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-center text-sm font-medium"
            >
              <Download className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{t('shell.home.pdfCatalog')}</span>
            </button>
          )}
        </div>
      </section>

      {hasSampleData && onRemoveSampleData && (
        <div className="paper flex items-center gap-3 rounded-2xl px-4 py-3">
          <p className="flex-1 text-xs leading-relaxed text-[#1C160E]">
            {[sampleLead, <strong key="sample">{sampleMark}</strong>, sampleTail]}
          </p>
          <button
            id="dashboard-remove-sample-btn"
            type="button"
            onClick={onRemoveSampleData}
            className="btn-quiet shrink-0 rounded-full px-3 text-xs"
          >
            {t('shell.home.removeSample')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        <div id="home-kpi-games" className="paper rounded-2xl p-2 text-center">
          <span className="mb-1 block whitespace-nowrap text-[12px] text-[#5C4632]">{t('shell.home.ownedGames')}</span>
          <CountUpNumber
            id="home-kpi-games-count"
            value={totalGames}
            className="text-xl font-medium tabular-nums text-[#1C160E]"
          />
          <span className="block text-[12px] text-[#5C4632]">{t('shell.home.gamesUnit', { count: totalGames })}</span>
        </div>
        <div className="paper rounded-2xl p-2 text-center">
          <span className="mb-1 block whitespace-nowrap text-[12px] text-[#5C4632]">{t('shell.home.totalPlays')}</span>
          <CountUpNumber value={totalPlays} className="text-xl font-medium tabular-nums text-[#1C160E]" />
          <span className="block text-[12px] text-[#5C4632]">{t('shell.home.playsUnit', { count: totalPlays })}</span>
        </div>
        <div className="paper rounded-2xl p-2 text-center">
          <span className="mb-1 block whitespace-nowrap text-[12px] text-[#5C4632]">{t('shell.home.winRate')}</span>
          <CountUpNumber
            id="home-kpi-winrate"
            value={winRate}
            suffix="%"
            className="stat-win text-xl font-medium tabular-nums"
          />
          <span className="block text-[12px] text-[#5C4632]">
            {t('shell.home.wins', { count: winCount, n: winCount })}
          </span>
        </div>
        <div className="paper rounded-2xl p-2 text-center">
          <span className="mb-1 block whitespace-nowrap text-[12px] text-[#5C4632]">{t('shell.home.totalTime')}</span>
          <CountUpNumber
            value={totalMinutes}
            format={formatDuration}
            className="mt-1 block text-sm font-medium tabular-nums text-[#1C160E]"
          />
        </div>
      </div>

      {recentRail.length > 0 && (
        <section id="home-rail-recent" aria-label={t('shell.home.recentPlays')}>
          <h3 className="mb-2 text-base font-medium text-[#F6EBD4]">{t('shell.home.recentPlays')}</h3>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {recentRail.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  const game = games.find((entry) => entry.id === item.gameId);
                  if (game) onSelectGame(game);
                  else {
                    const play = plays.find((entry) => entry.gameTitle === item.title);
                    if (play) onSelectPlay(play);
                  }
                }}
                className="w-24 shrink-0 text-left"
              >
                <CoverImage
                  title={item.title}
                  imageUrl={item.imageUrl}
                  labels={coverLabels(
                    games.find((entry) => entry.id === item.gameId) ?? games.find((entry) => entry.title === item.title)
                  )}
                  credit={games.find((entry) => entry.id === item.gameId)?.imageCredit}
                  className="aspect-[3/4] w-full rounded-lg object-cover"
                />
                <span className="mt-1 block text-xs text-[#F6EBD4]">{item.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {quietRail.length > 0 && (
        <section id="home-rail-neglected" aria-label={t('shell.home.neglected')}>
          <h3 className="mb-2 text-base font-medium text-[#F6EBD4]">{t('shell.home.neglected')}</h3>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {quietRail.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame(game)}
                className="w-24 shrink-0 text-left"
              >
                <CoverImage
                  title={game.title}
                  imageUrl={game.imageUrl}
                  labels={coverLabels(game)}
                  credit={game.imageCredit}
                  className="aspect-[3/4] w-full rounded-lg object-cover"
                />
                <span className="mt-1 block text-xs text-[#F6EBD4]">{game.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-medium text-[#F6EBD4]">{t('shell.home.recentRecords')}</h3>
          <button
            type="button"
            onClick={() => onNavigateTab('plays')}
            className="flex items-center gap-1 text-xs text-[#E4D3B4]"
          >
            <span>{t('shell.home.seeAll')}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {recentPlays.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {recentPlays.map((p) => (
              <StablePlayCard key={p.id} play={p} games={games} onClick={() => onSelectPlay(p)} />
            ))}
          </div>
        ) : (
          <div id="home-empty-hint" className="paper rounded-2xl border border-dashed border-[#C6B48A] p-4 text-center">
            <p className="mb-3 text-xs text-[#5C4632]">{t('shell.home.emptyRecords')}</p>
            <button
              id="home-empty-add-play-btn"
              type="button"
              onClick={onOpenAddPlay}
              className="btn-gold inline-flex items-center gap-1.5 rounded-full px-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>{t('shell.plays.first')}</span>
            </button>
          </div>
        )}
      </div>

      <LevelTrack xp={xp} onOpen={onOpenLevel} />

      {questTeaser && (
        <section className="paper rounded-2xl px-3 py-3" aria-label={t('shell.quest.weekly')}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-[#5C4632]">{t('shell.quest.weekly')}</p>
              <p className="mt-1 text-sm font-medium text-[#1C160E]">{t(`quests.${questTeaser.id}.title`)}</p>
              <p className="mt-1 text-xs text-[#1C160E]">
                {Math.min(questTeaser.current, questTeaser.goal)}/{questTeaser.goal}
              </p>
            </div>
            <button
              id="home-open-quests"
              type="button"
              onClick={onOpenQuests}
              className="btn-quiet shrink-0 rounded-full px-3 text-xs"
            >
              {t('shell.home.viewQuest')}
            </button>
          </div>
        </section>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-medium text-[#F6EBD4]">{t('shell.home.mostPlayed')}</h3>
          <button
            type="button"
            onClick={() => onNavigateTab('games')}
            className="flex items-center gap-1 text-xs text-[#E4D3B4]"
          >
            <span>{t('shell.home.allMyGames')}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {favoriteGames.length > 0 ? (
          <div className="game-shelf grid grid-cols-2 gap-4 md:grid-cols-4">
            {favoriteGames.map((g) => (
              <StableGameCard key={g.id} game={g} onClick={() => onSelectGame(g)} />
            ))}
          </div>
        ) : (
          <div className="paper rounded-2xl border border-dashed border-[#C6B48A] p-6 text-center">
            <p className="mb-3 text-xs text-[#5C4632]">{t('shell.home.noGames')}</p>
            <button
              type="button"
              onClick={onOpenAddGame}
              className="btn-cream inline-flex items-center gap-1.5 rounded-full px-4 text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>{t('shell.games.add')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
