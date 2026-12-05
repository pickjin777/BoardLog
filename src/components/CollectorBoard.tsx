import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDialogA11y } from './useDialogA11y';
import { CHEST_VARIANTS } from '../config/collectorXp';
import {
  chestVariantUnlocked,
  levelFromXp,
  questSnapshots,
  totalXp,
  visibleQuestIds,
  type CollectorState,
  type ProgressGame,
  type ProgressPlay,
  type QuestSnapshot
} from '../utils/collectorProgress';
import { LevelPath } from './LevelTrack';

export type CollectorMode = 'badges' | 'track' | 'quests';

interface CollectorBoardProps {
  mode: CollectorMode;
  sheet?: boolean;
  games: ProgressGame[];
  plays: ProgressPlay[];
  state: CollectorState;
  now: Date;
  onClose?: () => void;
  onSelectVariant: (variantId: string) => void;
  showcase?: { mostPlayedTitle: string | null; mostPlayedCount: number; photos: string[] };
  /** Owner preview: every chest skin is selectable. Badges stay as earned. */
  allChests?: boolean;
}

function QuestRow({ quest }: { quest: QuestSnapshot }) {
  const { t } = useTranslation();
  const shown = Math.min(quest.current, quest.goal);
  return (
    <li
      data-quest={quest.id}
      data-quest-state={quest.done ? 'done' : 'open'}
      className="on-navy rounded-2xl bg-[#172033] px-3 py-3 text-[#F6EBD4]"
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium">{t(`quests.${quest.id}.title`)}</p>
        <span className="is-ink shrink-0 rounded-full bg-[#F6EBD4] px-2 py-1 text-xs font-medium text-[#1C160E]">
          {quest.done ? t('shell.collector.done') : t('shell.collector.inProgress')}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-[#E4D3B4]">{t(`quests.${quest.id}.hint`)}</p>
      <p className="mt-2 text-xs text-[#F6EBD4]">
        {shown}/{quest.goal}
        {quest.done ? t('shell.collector.badgeEarned', { badge: t(`quests.${quest.id}.badge`) }) : ''}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0E1628]" aria-hidden="true">
        <div className="h-full rounded-full bg-[#E2B657]" style={{ width: `${(shown / quest.goal) * 100}%` }} />
      </div>
    </li>
  );
}

function BoardBody({
  mode,
  games,
  plays,
  state,
  now,
  onSelectVariant,
  showcase,
  allChests = false
}: Omit<CollectorBoardProps, 'sheet' | 'onClose'>) {
  const { t } = useTranslation();
  const xp = totalXp(state);
  const info = levelFromXp(xp);
  const snapshots = questSnapshots(games, plays, now);
  const visible = new Set(visibleQuestIds(now));
  const weekQuests = snapshots.filter((quest) => visible.has(quest.id));
  const finishedElsewhere = snapshots.filter((quest) => quest.done && !visible.has(quest.id));
  const doneIds = new Set(snapshots.filter((quest) => quest.done).map((quest) => quest.id));
  const chestId = CHEST_VARIANTS.find((item) => item.id === state.chestVariant)?.id ?? 'lock-gold';

  if (mode === 'track') {
    return (
      <section id="level-track-detail" aria-label={t('shell.collector.pathTitle')}>
        <h2 className="text-lg font-medium text-[#1C160E]">{t('shell.collector.pathTitle')}</h2>
        <p className="mt-1 text-sm text-[#5C4632]">
          {t('shell.collector.pathSummary', { level: info.level, xp: info.xp, into: info.into, span: info.span })}
        </p>
        <div className="mt-3">
          <LevelPath level={info.level} count={0} />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#5C4632]">{t('shell.collector.pathHint')}</p>
      </section>
    );
  }

  if (mode === 'quests') {
    return (
      <section id="quest-list" aria-label={t('shell.quest.weekly')}>
        <h2 className="text-lg font-medium text-[#1C160E]">{t('shell.quest.weekly')}</h2>
        <p className="mt-1 text-sm text-[#5C4632]">{t('shell.collector.questsHint')}</p>
        <ul className="mt-3 space-y-2">
          {weekQuests.map((quest) => (
            <QuestRow key={quest.id} quest={quest} />
          ))}
        </ul>
        {finishedElsewhere.length > 0 && (
          <>
            <h3 className="mt-4 text-sm font-medium text-[#1C160E]">{t('shell.collector.solved')}</h3>
            <ul className="mt-2 space-y-2">
              {finishedElsewhere.map((quest) => (
                <QuestRow key={quest.id} quest={quest} />
              ))}
            </ul>
          </>
        )}
      </section>
    );
  }

  const featured = snapshots.find((quest) => quest.done);
  const earned = snapshots.filter((quest) => quest.done).length;

  return (
    <section id="badge-shelf" aria-label={t('shell.collector.badges')}>
      <div id="profile-showcase" className="mb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#5C4632]">{t('shell.collector.name')}</p>
            <p className="text-xl font-medium text-[#1C160E]">Lv.{info.level}</p>
          </div>
          <div className="on-navy rounded-2xl bg-[#172033] px-3 py-2">
            <p className="text-xs text-[#E4D3B4]">{t('shell.collector.featured')}</p>
            <p className="text-sm font-medium text-[#F6EBD4]">
              {featured ? t(`quests.${featured.id}.badge`) : t('shell.collector.noneYet')}
            </p>
          </div>
        </div>
        <h2 className="mt-4 text-lg font-medium text-[#1C160E]">{t('shell.collector.showcase')}</h2>
        <p className="mt-1 text-sm text-[#5C4632]">
          {showcase?.mostPlayedTitle
            ? t(
                showcase.mostPlayedCount === 1 ? 'shell.collector.mostPlayed_one' : 'shell.collector.mostPlayed_other',
                { title: showcase.mostPlayedTitle, n: showcase.mostPlayedCount }
              )
            : t('shell.collector.noMostPlayed')}
        </p>
        <p className="mt-1 text-sm text-[#5C4632]">
          {t('shell.collector.lockLine', { label: t(`chests.${chestId}`) })}
        </p>
        {showcase && showcase.photos.length > 0 && (
          <div id="profile-photo-strip" className="mt-2 flex gap-2 overflow-x-auto">
            {showcase.photos.map((url) => (
              <img key={url} src={url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
            ))}
          </div>
        )}
      </div>
      <h2 className="text-lg font-medium text-[#1C160E]">{t('shell.collector.badges')}</h2>
      <p className="mt-1 text-sm text-[#5C4632]">
        {t('shell.collector.earnedCount', { earned, total: snapshots.length })}
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2">
        {snapshots.map((quest) => (
          <li
            key={quest.id}
            data-badge={quest.id}
            data-badge-state={quest.done ? 'earned' : 'locked'}
            className="on-navy rounded-2xl bg-[#172033] px-3 py-3"
          >
            <p className="text-sm font-medium">{t(`quests.${quest.id}.badge`)}</p>
            <p className="mt-1 text-xs text-[#E4D3B4]">
              {quest.done ? t('shell.collector.earned') : t('shell.collector.notYet')}
            </p>
          </li>
        ))}
      </ul>
      <h3 id="chest-lock-heading" className="mt-4 text-sm font-medium text-[#1C160E]">
        {t('shell.collector.chestLock')}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[#5C4632]">{t('shell.collector.chestHint')}</p>
      <div id="chest-lock-list" className="mt-2 flex flex-col gap-2">
        {CHEST_VARIANTS.map((variant) => {
          const unlocked = chestVariantUnlocked(variant.id, doneIds, { allVariants: allChests });
          const selected = state.chestVariant === variant.id;
          return (
            <button
              key={variant.id}
              type="button"
              disabled={!unlocked}
              aria-pressed={selected}
              onClick={() => onSelectVariant(variant.id)}
              className="on-navy flex items-center justify-between gap-2 rounded-full bg-[#172033] px-4 text-left text-sm disabled:text-[#E4D3B4]"
            >
              <span>{t(`chests.${variant.id}`)}</span>
              <span className="text-xs">
                {t(
                  !unlocked ? 'shell.collector.locked' : selected ? 'shell.collector.inUse' : 'shell.collector.choose'
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function CollectorBoard(props: CollectorBoardProps) {
  const { t } = useTranslation();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(Boolean(props.sheet), () => props.onClose?.(), dialogRef);
  useEffect(() => {
    if (props.sheet) closeRef.current?.focus();
  }, [props.sheet]);

  const body = <BoardBody {...props} />;
  if (!props.sheet) {
    return <div className="paper mb-4 rounded-3xl px-4 py-4">{body}</div>;
  }

  return (
    <div
      id="collector-sheet"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="collector-sheet-title"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
    >
      <div className="paper max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl px-4 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p id="collector-sheet-title" className="text-sm text-[#5C4632]">
            {t('shell.collector.name')}
          </p>
          <button
            id="collector-close"
            ref={closeRef}
            type="button"
            onClick={props.onClose}
            className="btn-quiet rounded-full px-4 text-sm"
          >
            {t('common.close')}
          </button>
        </div>
        {body}
      </div>
    </div>
  );
}
