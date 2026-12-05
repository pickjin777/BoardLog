import type React from 'react';
import { useTranslation } from 'react-i18next';
import { Users, Clock, Flame, MapPin, CheckSquare, Trash2 } from 'lucide-react';
import type { UserGame, GameOwnershipStatus } from '../types';
import { conditionLabel, genreLabel, ownershipLabel } from '../i18n/labels';
import { formatPlayerLabel } from '../utils/formatters';
import { CoverImage } from './CoverPlaceholder';
import { useGameTitle } from './useGameTitle';

export const getOwnershipBadgeColor = (status: GameOwnershipStatus): string => {
  switch (status) {
    case '보유중':
      return 'bg-[#EBFAEF] text-[#1B7A43] border-[#1B7A43]/30';
    case '빌려줌':
      return 'bg-amber-50 text-amber-800 border-amber-300';
    case '빌림':
      return 'bg-sky-50 text-sky-800 border-sky-300';
    case '하고 싶음':
      return 'bg-[#FBF3E2] text-[#8A6516] border-amber-300';
    case '판매예정':
      return 'bg-[#FBF3E2] text-[#8A6516] border-amber-300';
    case '판매완료':
      return 'bg-[#F1F3F5] text-[#636E72] border-[#E9ECEF] line-through';
    case '분실':
    case '처분':
      return 'bg-[#FEEBEC] text-[#EB4D4B] border-[#EB4D4B]/30';
    default:
      return 'bg-[#F1F3F5] text-[#636E72] border-[#E9ECEF]';
  }
};

interface GameCardProps {
  game: UserGame;
  onClick: () => void;
  onEdit?: (e: React.MouseEvent) => void;
  onDelete?: (e: React.MouseEvent) => void;
  onQuickRecord?: (e: React.MouseEvent) => void;
  dense?: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({ game, onClick, onDelete, dense = false }) => {
  const { t } = useTranslation();
  const { primary, secondary } = useGameTitle(game);
  const players =
    game.minPlayers === game.maxPlayers
      ? formatPlayerLabel(`${game.minPlayers}인`)
      : formatPlayerLabel(`${game.minPlayers}~${game.maxPlayers}인`);
  return (
    <div id={`game-card-${game.id}`} className="game-box group relative flex flex-col rounded-2xl">
      <button
        type="button"
        onClick={onClick}
        aria-label={t('game.open', { title: game.title })}
        className="absolute inset-0 z-0 rounded-2xl"
      />
      <div className="relative z-10 flex flex-1 flex-col pointer-events-none">
        {/* Top Image & Floating Badges */}
        <div
          className={`relative w-full overflow-hidden rounded-t-2xl bg-[#F8F9FA] ${dense ? 'aspect-[3/4]' : 'aspect-4/3'}`}
        >
          <CoverImage
            title={primary}
            imageUrl={game.imageUrl}
            credit={game.imageCredit}
            alt={primary}
            className="h-full w-full object-cover"
          />

          {/* Ownership Status Pill */}
          <div className="absolute top-2.5 left-2.5">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border shadow-xs ${getOwnershipBadgeColor(
                game.ownershipStatus
              )}`}
            >
              {ownershipLabel(game.ownershipStatus)}
            </span>
          </div>

          {/* Play count badge & Action overlay */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
            <div className="bg-black/60 text-white px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1">
              <CheckSquare className="h-4 w-4" strokeWidth={1.5} />
              <span>{t('game.plays', { count: game.playCount || 0 })}</span>
            </div>

            {onDelete && (
              <button
                type="button"
                aria-label={t('game.delete')}
                title={t('game.delete')}
                onClick={onDelete}
                className="pointer-events-auto relative z-20 w-6 h-6 rounded-full bg-black/60 hover:bg-[#EB4D4B] text-white flex items-center justify-center transition-colors shadow-xs"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Condition pill */}
          {game.condition && (
            <div className="absolute bottom-2.5 left-2.5 bg-white/90 text-[#2D3436] px-2 py-0.5 rounded-full text-[9px] font-bold border border-[#E9ECEF]">
              {t('game.conditionLine', { condition: conditionLabel(game.condition) })}
            </div>
          )}
        </div>

        {/* Info Container */}
        <div className={`paper flex flex-1 flex-col justify-between rounded-b-2xl ${dense ? 'px-2 py-1.5' : 'p-3'}`}>
          <div>
            <div className="flex items-baseline gap-1.5 mb-1">
              <h3 className="text-sm font-black text-[#1E272E] line-clamp-1 group-hover:text-[#4834D4] transition-colors">
                {primary}
              </h3>
              {secondary && <span className="text-[10px] text-[#636E72] line-clamp-1 truncate">{secondary}</span>}
            </div>

            {!dense && game.genre && game.genre.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-2.5">
                {game.genre.slice(0, 2).map((g) => (
                  <span key={g} className="px-2 py-0.5 bg-[#F1F3F5] text-[#636E72] rounded-full text-[9px] font-medium">
                    {genreLabel(g)}
                  </span>
                ))}
                {game.genre.length > 2 && (
                  <span className="text-[9px] text-[#636E72] self-center">+{game.genre.length - 2}</span>
                )}
              </div>
            )}
          </div>

          {!dense && (
            <>
              <div className="pt-2 border-t border-[#E9ECEF] flex items-center justify-between text-[11px] text-[#636E72]">
                <div className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#636E72]" />
                  <span>{players}</span>
                </div>

                <div className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#636E72]" />
                  <span>{t('duration.minutes_other', { count: game.playTime })}</span>
                </div>

                {game.weight > 0 && (
                  <div className="flex items-center gap-1 text-[#636E72]">
                    <Flame className="h-4 w-4" strokeWidth={1.5} />
                    <span className="tabular-nums">{game.weight.toFixed(1)}</span>
                  </div>
                )}
              </div>

              {game.storageLocation && (
                <div className="mt-2 text-[10px] text-[#636E72] flex items-center gap-1 truncate">
                  <MapPin className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  <span className="truncate">{game.storageLocation}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
