import type React from 'react';
import { useTranslation } from 'react-i18next';
import { Users, Clock, Flame, CheckSquare, Trash2 } from 'lucide-react';
import type { UserGame } from '../types';
import { ownershipLabel } from '../i18n/labels';
import { formatPlayerLabel } from '../utils/formatters';
import { getOwnershipBadgeColor } from './GameCard';
import { CoverImage } from './CoverPlaceholder';
import { useGameTitle } from './useGameTitle';

interface GameListItemProps {
  game: UserGame;
  onClick: () => void;
  onDelete?: (e: React.MouseEvent) => void;
}

export const GameListItem: React.FC<GameListItemProps> = ({ game, onClick, onDelete }) => {
  const { t } = useTranslation();
  const { primary, secondary } = useGameTitle(game);
  const players =
    game.minPlayers === game.maxPlayers
      ? formatPlayerLabel(`${game.minPlayers}인`)
      : formatPlayerLabel(`${game.minPlayers}-${game.maxPlayers}인`);
  return (
    <div
      id={`game-list-item-${game.id}`}
      className="group relative bg-white rounded-2xl border border-[#E9ECEF] p-4 shadow-sm hover:border-[#4834D4]/30 transition-colors flex items-center gap-4"
    >
      <button
        type="button"
        onClick={onClick}
        aria-label={t('game.open', { title: primary })}
        className="absolute inset-0 z-0 rounded-2xl"
      />
      <div className="relative z-10 flex min-w-0 flex-1 items-center gap-4 pointer-events-none">
        {/* Thumbnail */}
        <div className="relative w-16 h-16 rounded-xl bg-[#F8F9FA] overflow-hidden shrink-0 border border-[#E9ECEF]">
          <CoverImage
            title={primary}
            imageUrl={game.imageUrl}
            credit={game.imageCredit}
            alt={primary}
            className="h-full w-full object-cover"
          />
        </div>

        {/* Center content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold border ${getOwnershipBadgeColor(
                game.ownershipStatus
              )}`}
            >
              {ownershipLabel(game.ownershipStatus)}
            </span>
            <h4 className="text-xs font-black text-[#1E272E] truncate group-hover:text-[#4834D4] transition-colors">
              {primary}
              {secondary ? <span className="truncate text-[10px] font-medium text-[#636E72]">{secondary}</span> : null}
            </h4>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-[#636E72]">
            <span className="flex items-center gap-0.5">
              <Users className="w-3 h-3 text-[#636E72]" />
              {players}
            </span>
            <span>•</span>
            <span className="flex items-center gap-0.5">
              <Clock className="w-3 h-3 text-[#636E72]" />
              {t('duration.minutes_other', { count: game.playTime })}
            </span>
            {game.weight > 0 && (
              <>
                <span>•</span>
                <span className="flex items-center gap-0.5 text-[#4834D4] font-bold">
                  <Flame className="w-3 h-3" />
                  {game.weight.toFixed(1)}
                </span>
              </>
            )}
          </div>

          {game.storageLocation && <p className="mt-1 truncate text-xs text-[#636E72]">{game.storageLocation}</p>}
        </div>

        {/* Right stats & Actions */}
        <div className="text-right shrink-0 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#636E72] bg-[#F1F3F5] px-2.5 py-1 rounded-full border border-[#E9ECEF]">
            <CheckSquare className="w-3 h-3 text-[#4834D4]" />
            {t('game.plays', { count: game.playCount || 0 })}
          </span>

          {onDelete && (
            <button
              type="button"
              aria-label={t('game.delete')}
              title={t('game.delete')}
              onClick={onDelete}
              className="pointer-events-auto relative z-20 w-7 h-7 rounded-full text-[#636E72] hover:text-[#EB4D4B] hover:bg-[#FEEBEC] flex items-center justify-center transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
