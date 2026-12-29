import { useTranslation } from 'react-i18next';

function Bone({ className }: { className: string }) {
  return <div className={`skeleton-bone ${className}`} />;
}

export function HomeSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      id="home-skeleton"
      className="space-y-3"
      role="status"
      aria-live="polite"
      aria-label={t('shell.state.loadingBoardlog')}
    >
      <div className="home-hero rounded-3xl px-3 py-3">
        <Bone className="h-4 w-24 rounded" />
        <Bone className="mt-2 h-6 w-48 rounded" />
        <Bone className="mt-2 h-3 w-40 rounded" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Bone className="h-12 rounded-full" />
          <Bone className="h-12 rounded-full" />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {['a', 'b', 'c', 'd'].map((key) => (
          <div key={key} className="paper rounded-2xl p-2">
            <Bone className="mx-auto h-3 w-10 rounded" />
            <Bone className="mx-auto mt-2 h-6 w-8 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Bone className="h-40 rounded-3xl" />
        <Bone className="h-40 rounded-3xl" />
      </div>
    </div>
  );
}

export function ShelfSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      id="shelf-skeleton"
      className="game-shelf grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
      role="status"
      aria-live="polite"
      aria-label={t('shell.state.loading')}
    >
      {['a', 'b', 'c', 'd', 'e', 'f'].map((key) => (
        <div key={key} className="overflow-hidden rounded-2xl">
          <Bone className="aspect-[3/4] w-full rounded-t-2xl" />
          <div className="paper rounded-b-2xl px-2 py-2">
            <Bone className="h-3 w-12 rounded-full" />
            <Bone className="mt-2 h-4 w-full rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PlayListSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      id="plays-skeleton"
      className="space-y-4"
      role="status"
      aria-live="polite"
      aria-label={t('shell.state.loading')}
    >
      <CalendarSkeleton />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Bone className="h-56 rounded-3xl" />
        <Bone className="h-56 rounded-3xl" />
      </div>
    </div>
  );
}

export function CalendarSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      id="calendar-skeleton"
      className="play-calendar logbook rounded-3xl px-1 py-3"
      role="status"
      aria-live="polite"
      aria-label={t('shell.plays.calendarLoading')}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-2">
        <Bone className="h-12 w-16 rounded-full" />
        <Bone className="h-5 w-28 rounded" />
        <Bone className="h-12 w-16 rounded-full" />
      </div>
      <div className="play-calendar-grid">
        {[
          'd01',
          'd02',
          'd03',
          'd04',
          'd05',
          'd06',
          'd07',
          'd08',
          'd09',
          'd10',
          'd11',
          'd12',
          'd13',
          'd14',
          'd15',
          'd16',
          'd17',
          'd18',
          'd19',
          'd20',
          'd21',
          'd22',
          'd23',
          'd24',
          'd25',
          'd26',
          'd27',
          'd28',
          'd29',
          'd30',
          'd31',
          'd32',
          'd33',
          'd34',
          'd35'
        ].map((key) => (
          <Bone key={key} className="calendar-day h-[52px] rounded-md" />
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      id="page-skeleton"
      className="space-y-3"
      role="status"
      aria-live="polite"
      aria-label={t('shell.state.loading')}
    >
      <Bone className="h-24 rounded-3xl" />
      <Bone className="h-40 rounded-3xl" />
      <Bone className="h-32 rounded-3xl" />
    </div>
  );
}

export function TabLoadingSkeleton({ tab }: { tab: 'home' | 'games' | 'plays' | 'mypage' }) {
  if (tab === 'games') return <ShelfSkeleton />;
  if (tab === 'plays') return <PlayListSkeleton />;
  if (tab === 'mypage') return <PageSkeleton />;
  return <HomeSkeleton />;
}
