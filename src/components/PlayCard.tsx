import type React from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayRecord, UserGame } from '../types';
import { applyImageFallback } from '../utils/imageFallback';
import { memoryFace } from '../utils/memoryCard';
import { labelsForGameTitle } from '../utils/temporaryCover';
import { CoverImage, CoverPlaceholder } from './CoverPlaceholder';
import { playStatusMarks } from '../utils/playStatusMarks';
import { genreLabel, resultLabelOrRaw } from '../i18n/labels';

interface PlayCardProps {
  play: PlayRecord;
  games?: readonly Pick<UserGame, 'id' | 'title' | 'genre' | 'tags'>[];
  onClick?: () => void;
  variant?: 'list' | 'sheet';
}

function MemoryPhoto({
  url,
  title,
  labels,
  kind,
  thumbWidth
}: {
  url: string | null;
  title: string;
  labels: readonly string[];
  kind: 'photo' | 'game' | 'none';
  thumbWidth?: number;
}) {
  if (!url || kind === 'none') {
    return <CoverPlaceholder title={title} labels={labels} className="h-full w-full" />;
  }
  // A play photo is the table that day, so it stays full-bleed. Game art uses the chest window.
  if (kind === 'game') {
    return (
      <CoverImage
        title={title}
        imageUrl={url}
        labels={labels}
        alt=""
        thumbWidth={thumbWidth}
        className="h-full w-full object-cover"
      />
    );
  }
  return (
    <img
      src={url}
      alt=""
      className="h-full w-full object-cover"
      referrerPolicy="no-referrer"
      onError={applyImageFallback}
    />
  );
}

export const PlayCard: React.FC<PlayCardProps> = ({ play, games = [], onClick, variant = 'list' }) => {
  const { t } = useTranslation();
  const face = memoryFace(play);
  const labels = labelsForGameTitle(play.gameTitle, play.gameId, games);
  const game = games.find((entry) => entry.id === play.gameId) ?? games.find((entry) => entry.title === play.gameTitle);
  const marks = playStatusMarks({
    myResult: play.myResult,
    participantCount: play.participants?.length ?? 0,
    genres: game?.genre,
    isTeamPlay: play.isTeamPlay
  });
  const body = (
    <>
      <div
        className={
          variant === 'sheet'
            ? 'h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-[#172033]'
            : 'h-40 w-full overflow-hidden rounded-lg bg-[#172033]'
        }
      >
        <MemoryPhoto
          url={face.imageUrl}
          title={play.gameTitle}
          labels={labels}
          kind={face.imageKind}
          thumbWidth={variant === 'sheet' ? 160 : 640}
        />
      </div>
      <div className={variant === 'sheet' ? 'min-w-0 flex-1 space-y-1' : 'mt-3 min-w-0 space-y-1.5'}>
        <p className="text-xs font-medium text-[#1C160E]">{t('play.memoryCard')}</p>
        <p className="text-sm text-[#1C160E]">{face.dateLabel}</p>
        <p className="break-words text-base font-medium text-[#1C160E]">{play.gameTitle}</p>
        <div className="flex flex-wrap gap-1">
          <span className="rounded-full border border-[#C6B48A] bg-[#F6EBD4] px-2 py-0.5 text-xs font-medium text-[#1C160E]">
            {resultLabelOrRaw(marks.result)}
          </span>
          {marks.solo && (
            <span className="rounded-full border border-[#C6B48A] bg-[#F6EBD4] px-2 py-0.5 text-xs font-medium text-[#1C160E]">
              {t('shell.filters.solo')}
            </span>
          )}
          {marks.coop && (
            <span className="rounded-full border border-[#C6B48A] bg-[#F6EBD4] px-2 py-0.5 text-xs font-medium text-[#1C160E]">
              {genreLabel('협력')}
            </span>
          )}
        </div>
        <p className="break-words text-sm text-[#5C4632]">{face.playerLabel}</p>
        <p className="break-words text-sm font-medium text-[#1C160E]">{face.winnerLabel}</p>
      </div>
    </>
  );

  if (variant === 'sheet') {
    return (
      <article
        id="saved-memory-card"
        data-image-kind={face.imageKind}
        className="memory-card paper mb-4 flex gap-4 rounded-3xl p-4"
      >
        {body}
      </article>
    );
  }

  return (
    <button
      id={`play-card-${play.id}`}
      type="button"
      onClick={onClick}
      data-image-kind={face.imageKind}
      className="memory-card paper w-full min-w-0 rounded-3xl p-4 text-left"
    >
      {body}
    </button>
  );
};
