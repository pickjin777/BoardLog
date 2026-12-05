import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Users,
  Clock,
  Flame,
  Tag,
  MapPin,
  CheckSquare,
  Edit,
  Trash2,
  PlusCircle,
  HelpCircle,
  Calendar,
  MessageCircle
} from 'lucide-react';
import type { PlayRecord, UserGame } from '../types';
import { playsForGame } from '../utils/gamePlays';
import { formatDuration, formatLocaleDate, formatPlayerLabel, formatWon } from '../utils/formatters';
import { conditionLabel, genreLabel, ownershipLabel, resultLabelOrRaw } from '../i18n/labels';
import { getOwnershipBadgeColor } from './GameCard';
import { useToast } from '../context/ToastContext';
import { coverLabels } from '../utils/temporaryCover';
import { CoverImage } from './CoverPlaceholder';
import { useGameTitle } from './useGameTitle';
import { useDialogA11y } from './useDialogA11y';
import { cleanMemo } from '../utils/shelf';

interface GameDetailModalProps {
  game: UserGame | null;
  plays?: PlayRecord[];
  games?: Pick<UserGame, 'id' | 'title'>[];
  isOpen: boolean;
  onClose: () => void;
  onEdit: (game: UserGame) => void;
  onDelete: (game: UserGame) => void;
  onStartPlay: (game: UserGame) => void;
  onOpenPlay?: (play: PlayRecord) => void;
  onSaveMemo?: (memo: string) => void;
}

export const GameDetailModal: React.FC<GameDetailModalProps> = ({
  game,
  plays = [],
  games = [],
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onStartPlay,
  onOpenPlay,
  onSaveMemo
}) => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { primary, secondary } = useGameTitle(game ?? { title: '', titleEn: '' });
  const [memo, setMemo] = useState(game?.memo ?? '');
  useEffect(() => {
    const next = game?.memo ?? '';
    setMemo(next);
  }, [game]);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen && !!game, onClose, dialogRef);
  if (!isOpen || !game) return null;

  const gamePlays = playsForGame(game, plays, games);
  const wins = gamePlays.filter((play) => play.myResult === '승리').length;
  const minutes = gamePlays.reduce((sum, play) => sum + (play.durationMinutes || 0), 0);
  const winRate = gamePlays.length > 0 ? Math.round((wins / gamePlays.length) * 100) : 0;
  const photos = gamePlays.flatMap((play) => play.photos.map((photo) => photo.url)).slice(0, 12);

  const handleShareSingleGame = async () => {
    const text = t('game.share.body', {
      title: primary,
      players: formatPlayerLabel(`${game.minPlayers}~${game.maxPlayers}인`),
      best: game.bestPlayers ? t('game.share.best', { players: formatPlayerLabel(game.bestPlayers) }) : '',
      time: t('duration.minutes_other', { count: game.playTime }),
      weight: game.weight?.toFixed(1) || '2.0',
      genres: game.genre.map((tag) => genreLabel(tag)).join(', '),
      notes: game.notes ? t('game.share.notes', { notes: game.notes }) : ''
    });
    if (navigator.share) {
      try {
        await navigator.share({
          title: primary,
          text: text,
          url: window.location.href
        });
        showToast(t('game.share.started'), 'success');
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(text);
    showToast(t('game.share.copied'), 'success');
  };
  const weightBand =
    game.weight <= 1.5
      ? t('game.detail.weightLight')
      : game.weight <= 2.8
        ? t('game.detail.weightMedium')
        : game.weight <= 3.8
          ? t('game.detail.weightHeavy')
          : t('game.detail.weightVeryHeavy');
  const players =
    game.minPlayers === game.maxPlayers
      ? formatPlayerLabel(`${game.minPlayers}인`)
      : formatPlayerLabel(`${game.minPlayers}~${game.maxPlayers}인`);
  const lastPlayed = gamePlays[0]?.date ? formatLocaleDate(gamePlays[0].date) : t('game.none');
  const verifiedPriceDate = game.priceMeta?.verifiedDate || game.purchaseDate;

  return (
    <AnimatePresence>
      <div
        id="game-detail-modal-overlay"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="w-full max-w-lg md:max-w-2xl bg-white rounded-2xl shadow-2xl border border-[#E9ECEF] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        >
          {/* Hero Image & Floating Controls */}
          <div className="relative w-full h-56 sm:h-64 bg-[#F8F9FA] shrink-0">
            <CoverImage
              title={primary}
              imageUrl={game.imageUrl}
              labels={coverLabels(game)}
              credit={game.imageCredit}
              alt={primary}
              className="h-full w-full object-cover"
            />

            {/* Top Close & Actions */}
            <div className="absolute top-4 right-3.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleShareSingleGame}
                className="w-8 h-8 rounded-full bg-[#FEE500] text-[#191919] hover:bg-[#F5DC00] flex items-center justify-center transition-colors shadow-xs"
                aria-label={t('game.detail.shareKakao')}
                title={t('game.detail.shareKakao')}
              >
                <MessageCircle className="w-4 h-4 fill-[#191919]" />
              </button>
              <button
                type="button"
                onClick={() => onEdit(game)}
                className="w-8 h-8 rounded-full bg-black/40 text-white hover:bg-[#E2B657] flex items-center justify-center transition-colors"
                aria-label={t('game.detail.edit')}
                title={t('game.detail.edit')}
              >
                <Edit className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(game)}
                className="w-8 h-8 rounded-full bg-black/40 text-white hover:bg-[#EB4D4B] flex items-center justify-center transition-colors"
                aria-label={t('game.detail.remove')}
                title={t('game.detail.remove')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-black/40 text-white hover:bg-black/60 flex items-center justify-center transition-colors"
                aria-label={t('common.close')}
                title={t('common.close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom Title on Image */}
            <div className="absolute bottom-3.5 left-4.5 right-4.5 text-white">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getOwnershipBadgeColor(
                    game.ownershipStatus
                  )}`}
                >
                  {ownershipLabel(game.ownershipStatus)}
                </span>
                {game.condition && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold">
                    {t('game.conditionLine', { condition: conditionLabel(game.condition) })}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-black text-white leading-tight drop-shadow-sm">{primary}</h2>
              {secondary && <p className="text-xs text-white/80 drop-shadow-xs">{secondary}</p>}
            </div>
          </div>

          {/* Details Scroll Area */}
          <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-black text-[#1E272E] leading-tight">{primary}</h2>
                {secondary && <p className="text-xs text-[#636E72]">{secondary}</p>}
              </div>
              <span className="shrink-0 text-xs font-bold text-[#5C4632]">
                {t('game.plays', { count: game.playCount || 0 })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getOwnershipBadgeColor(
                  game.ownershipStatus
                )}`}
              >
                {ownershipLabel(game.ownershipStatus)}
              </span>
              {game.condition && (
                <span className="px-2 py-0.5 rounded-full bg-[#F1F3F5] text-[#636E72] text-[10px] font-bold">
                  {t('game.conditionLine', { condition: conditionLabel(game.condition) })}
                </span>
              )}
            </div>
            {/* Quick Meta Grid */}
            <div className="grid grid-cols-3 gap-2 p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] text-center">
              <div>
                <div className="flex items-center justify-center gap-1 text-[#636E72] mb-0.5">
                  <Users className="w-3.5 h-3.5" />
                  <span className="text-[10px] font-bold">{t('game.detail.players')}</span>
                </div>
                <p className="text-xs font-black text-[#1E272E]">{players}</p>
                {game.bestPlayers && (
                  <span className="text-[9px] text-[#E2B657] font-bold">
                    {t('game.detail.best', { players: formatPlayerLabel(game.bestPlayers) })}
                  </span>
                )}
              </div>

              <div className="border-x border-[#E9ECEF]">
                <div className="flex items-center justify-center gap-1 text-[#636E72] mb-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span className="text-[10px] font-bold">{t('game.detail.playTime')}</span>
                </div>
                <p className="text-xs font-black text-[#1E272E]">
                  {t('duration.minutes_other', { count: game.playTime })}
                </p>
                <span className="text-[9px] text-[#636E72]">{t('game.detail.age', { age: game.recommendedAge })}</span>
              </div>

              <div>
                <div className="flex items-center justify-center gap-1 text-[#636E72] mb-0.5">
                  <Flame className="w-3.5 h-3.5 text-[#E2B657]" />
                  <span className="text-[10px] font-bold">{t('game.detail.weight')}</span>
                </div>
                <p className="text-xs font-black text-[#1E272E]">{game.weight.toFixed(1)} / 5.0</p>
                <span className="text-[9px] text-[#636E72]">{weightBand}</span>
              </div>
            </div>

            <div id="game-detail-stats" className="grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-2xl bg-[#F8F9FA] px-2 py-2">
                <p className="text-[#636E72]">{t('game.detail.playsLabel')}</p>
                <p className="text-base font-medium text-[#1E272E]">{t('game.plays', { count: gamePlays.length })}</p>
              </div>
              <div className="rounded-2xl bg-[#F8F9FA] px-2 py-2">
                <p className="text-[#636E72]">{t('game.detail.winsLabel')}</p>
                <p className="text-base font-medium text-[#1E272E]">
                  {t('game.detail.winSummary', { wins, rate: winRate })}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8F9FA] px-2 py-2">
                <p className="text-[#636E72]">{t('game.detail.last')}</p>
                <p className="text-base font-medium text-[#1E272E]">{lastPlayed}</p>
              </div>
              <div className="rounded-2xl bg-[#F8F9FA] px-2 py-2">
                <p className="text-[#636E72]">{t('game.detail.totalTime')}</p>
                <p className="text-base font-medium text-[#1E272E]">{formatDuration(minutes)}</p>
              </div>
            </div>

            {photos.length > 0 && (
              <div id="game-detail-photos" className="flex gap-2 overflow-x-auto">
                {photos.map((url) => (
                  <img key={url} src={url} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
                ))}
              </div>
            )}

            {game.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {game.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-[#F1F3F5] px-2 py-1 text-xs text-[#1E272E]">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onSaveMemo?.(cleanMemo(memo));
              }}
            >
              <label className="min-w-0 flex-1">
                <span className="mb-1 block text-xs text-[#636E72]">{t('game.detail.memo')}</span>
                <input
                  id="game-detail-memo"
                  value={memo}
                  maxLength={80}
                  onChange={(event) => setMemo(event.target.value)}
                  placeholder={t('game.detail.memoPlaceholder')}
                  className="w-full rounded-full border border-[#E9ECEF] bg-white px-3 text-sm text-[#1E272E]"
                />
              </label>
              <button id="game-detail-memo-save" type="submit" className="btn-gold shrink-0 rounded-full px-3 text-xs">
                {t('game.detail.saveMemo')}
              </button>
            </form>

            {/* Play Count Banner */}
            <div className="p-4 bg-white rounded-2xl border border-[#E9ECEF] shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#E2B657] text-white flex items-center justify-center">
                  <CheckSquare className="w-4.5 h-4.5" />
                </div>
                <div>
                  <p className="text-xs font-black text-[#1E272E]">
                    {t('game.detail.recordCount', { count: gamePlays.length })}
                  </p>
                  <p className="text-[10px] text-[#636E72]">{t('game.detail.recordHint')}</p>
                </div>
              </div>

              <button
                id="game-detail-record-cta"
                type="button"
                onClick={() => onStartPlay(game)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#E2B657] hover:bg-[#C9A24A] text-white rounded-full text-xs font-bold transition-colors"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>{t('game.detail.addRecord')}</span>
              </button>
            </div>

            <div id="game-detail-play-list" className="space-y-1.5">
              <h4 className="text-[11px] font-bold text-[#636E72]">{t('game.detail.playList')}</h4>
              {gamePlays.length === 0 ? (
                <p id="game-detail-plays-empty" className="text-xs text-[#636E72]">
                  {t('game.detail.playsEmpty')}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {gamePlays.map((play) => (
                    <li key={play.id}>
                      <button
                        type="button"
                        onClick={() => onOpenPlay?.(play)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-[#F8F9FA] border border-[#E9ECEF] flex items-center justify-between gap-2"
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-[#1E272E]">
                            {play.date ? formatLocaleDate(play.date) : ''}
                          </span>
                          <span className="block text-[10px] text-[#636E72] truncate">
                            {play.location || t('game.noPlace')}
                            {play.participants.length > 0
                              ? ` · ${play.participants.map((person) => person.name).join(', ')}`
                              : ''}
                          </span>
                        </span>
                        <span className="shrink-0 text-[10px] font-bold text-[#E2B657]">
                          {resultLabelOrRaw(play.myResult)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Genres */}
            {game.genre && game.genre.length > 0 && (
              <div>
                <h4 className="text-[11px] font-bold text-[#636E72] mb-1.5 flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>{t('game.detail.genres')}</span>
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {game.genre.map((g) => (
                    <span
                      key={g}
                      className="px-2.5 py-0.5 rounded-full bg-[#F1F3F5] text-[#2D3436] text-xs font-medium"
                    >
                      {genreLabel(g)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Storage, Purchase Date & Publisher */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-3 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF]">
                <span className="text-[10px] text-[#636E72] block mb-0.5">{t('game.detail.purchased')}</span>
                <span className="font-bold text-[#1E272E] flex items-center gap-1 text-[11px]">
                  <Calendar className="w-3 h-3 text-[#E2B657] shrink-0" />
                  <span className="truncate">
                    {game.purchaseDate ? formatLocaleDate(game.purchaseDate) : t('game.unspecified')}
                  </span>
                </span>
              </div>
              <div className="p-3 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF]">
                <span className="text-[10px] text-[#636E72] block mb-0.5">{t('game.detail.storage')}</span>
                <span className="font-bold text-[#1E272E] flex items-center gap-1 text-[11px]">
                  <MapPin className="w-3 h-3 text-[#E2B657] shrink-0" />
                  <span className="truncate">{game.storageLocation || t('game.unspecified')}</span>
                </span>
              </div>
              <div className="p-3 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF]">
                <span className="text-[10px] text-[#636E72] block mb-0.5">{t('game.detail.publisher')}</span>
                <span className="font-bold text-[#1E272E] truncate block text-[11px]">
                  {game.publisher || t('game.notEntered')}
                </span>
              </div>
            </div>

            {/* Price Information */}
            {(game.purchasePrice > 0 || game.originalPrice > 0 || game.marketPrice > 0) && (
              <div className="p-4 bg-white rounded-2xl border border-[#E9ECEF] shadow-sm space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#1E272E]">
                  <span>{t('game.detail.price')}</span>
                  <span className="text-[10px] font-bold text-[#E2B657] bg-[#E2B657]/10 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                    <HelpCircle className="w-2.5 h-2.5" />
                    {t('game.detail.manualPrice', {
                      date: verifiedPriceDate ? formatLocaleDate(verifiedPriceDate) : ''
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-1 text-xs">
                  <div className="p-2 bg-[#F8F9FA] rounded-xl border border-[#E9ECEF]">
                    <span className="text-[9px] text-[#636E72] block">{t('game.detail.purchasePrice')}</span>
                    <span className="font-black text-[#1E272E]">{formatWon(game.purchasePrice)}</span>
                  </div>
                  <div className="p-2 bg-[#F8F9FA] rounded-xl border border-[#E9ECEF]">
                    <span className="text-[9px] text-[#636E72] block">{t('game.detail.listPrice')}</span>
                    <span className="font-bold text-[#636E72]">{formatWon(game.originalPrice)}</span>
                  </div>
                  <div className="p-2 bg-[#F8F9FA] rounded-xl border border-[#E9ECEF]">
                    <span className="text-[9px] text-[#636E72] block">{t('game.detail.marketPrice')}</span>
                    <span className="font-bold text-[#636E72]">{formatWon(game.marketPrice)}</span>
                  </div>
                </div>

                {game.priceMeta?.source && (
                  <p className="text-[10px] text-[#636E72]">
                    {t('game.detail.source', { source: game.priceMeta.source })}
                  </p>
                )}
              </div>
            )}

            {/* Notes */}
            {game.notes && (
              <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] text-xs text-[#636E72]">
                <span className="text-[10px] font-bold text-[#636E72] block mb-1">{t('game.detail.notes')}</span>
                <p className="leading-relaxed whitespace-pre-line">{game.notes}</p>
              </div>
            )}
          </div>

          {/* Bottom Action Footer */}
          <div className="p-4 border-t border-[#E9ECEF] bg-white flex items-center gap-2">
            <button
              id="game-detail-delete-btn"
              type="button"
              onClick={() => onDelete(game)}
              className="px-4 py-3 bg-[#FEEBEC] hover:bg-[#FCD7D7] text-[#EB4D4B] text-xs font-bold rounded-full transition-colors flex items-center justify-center gap-1 shrink-0"
              aria-label={t('game.detail.remove')}
              title={t('game.delete')}
            >
              <Trash2 className="w-4 h-4" />
              <span>{t('common.delete')}</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(game)}
              className="flex-1 py-3 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] text-xs font-bold rounded-full transition-colors text-center"
            >
              {t('game.detail.editInfo')}
            </button>
            <button
              id="game-detail-start-play-btn"
              type="button"
              onClick={() => onStartPlay(game)}
              className="flex-2 py-3 bg-[#E2B657] hover:bg-[#C9A24A] active:bg-[#C9A24A] text-white text-xs font-bold rounded-full transition-colors text-center flex items-center justify-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t('game.detail.logPlay')}</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
