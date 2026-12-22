import type React from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Trophy,
  Clock,
  Calendar,
  MapPin,
  Users,
  Star,
  Edit,
  Trash2,
  Share2,
  Image as ImageIcon
} from 'lucide-react';
import { resultLabel } from '../i18n/labels';
import { lookup } from '../i18n/messages';
import type { PlayPhoto, PlayRecord } from '../types';
import { formatDuration, formatLocaleDate } from '../utils/formatters';
import { applyImageFallback } from '../utils/imageFallback';
import { CoverAttribution } from './CoverAttribution';
import { CoverImage } from './CoverPlaceholder';
import { useDialogA11y } from './useDialogA11y';

function photoOpenName(photo: PlayPhoto, index: number, t: TFunction): string {
  const base = t('play.detail.photoBase', { n: index + 1 });
  return photo.caption
    ? t('play.detail.photoOpenCaption', { base, caption: photo.caption })
    : t('play.detail.photoOpen', { base });
}

interface PlayDetailModalProps {
  play: PlayRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (play: PlayRecord) => void;
  onDelete: (play: PlayRecord) => void;
  onShare: (play: PlayRecord) => void;
  labels?: readonly string[];
  /** Set when this play shows the same Commons cover as the game in the shelf. */
  imageCredit?: string;
  imageLicense?: string;
  imageSource?: string;
}

export const PlayDetailModal: React.FC<PlayDetailModalProps> = ({
  play,
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onShare,
  labels,
  imageCredit,
  imageLicense,
  imageSource
}) => {
  const { t } = useTranslation();
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const photoButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const lightboxCloseRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusIndex = useRef<number | null>(null);

  const playId = play?.id ?? null;
  const [openPlayId, setOpenPlayId] = useState<string | null>(null);
  if (!isOpen && openPlayId !== null) {
    setOpenPlayId(null);
    setSelectedPhotoIndex(null);
    returnFocusIndex.current = null;
  } else if (isOpen && playId !== openPlayId) {
    setOpenPlayId(playId);
    setSelectedPhotoIndex(null);
    returnFocusIndex.current = null;
  }

  const openPhoto = (index: number) => {
    returnFocusIndex.current = index;
    setSelectedPhotoIndex(index);
  };

  const closePhoto = () => setSelectedPhotoIndex(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen && !!play, onClose, detailRef);
  useDialogA11y(isOpen && selectedPhotoIndex !== null, closePhoto, lightboxRef);

  if (!isOpen || !play) return null;

  return (
    <AnimatePresence>
      <div
        id="play-detail-modal-overlay"
        ref={detailRef}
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
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[#E9ECEF] bg-white">
            <div className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5">
              <CoverImage
                title={play.gameTitle}
                imageUrl={play.gameImageUrl}
                labels={labels}
                alt=""
                className="row-span-2 h-12 w-12 rounded-2xl object-cover border border-[#E9ECEF] shadow-sm"
              />
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="max-w-full truncate text-base font-black text-[#1E272E]">{play.gameTitle}</h2>
                <span
                  className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    play.myResult === '승리'
                      ? 'bg-[#E2B657]/10 text-[#E2B657] border-[#E2B657]/20'
                      : 'bg-[#F1F3F5] text-[#636E72] border-[#E9ECEF]'
                  }`}
                >
                  {play.myResult === '승리' ? t('play.myWin') : resultLabel(play.myResult)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  id="play-detail-share-btn"
                  type="button"
                  onClick={() => onShare(play)}
                  className="p-2 text-[#636E72] hover:text-[#E2B657] rounded-full hover:bg-[#F1F3F5] transition-colors"
                  aria-label={t('play.share.listShare')}
                  title={t('play.share.listShare')}
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(play)}
                  className="p-2 text-[#636E72] hover:text-[#E2B657] rounded-full hover:bg-[#F1F3F5] transition-colors"
                  aria-label={t('play.editRecord')}
                  title={t('play.editRecord')}
                >
                  <Edit className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(play)}
                  className="p-2 text-[#636E72] hover:text-[#EB4D4B] rounded-full hover:bg-[#F1F3F5] transition-colors"
                  aria-label={t('play.deleteRecord')}
                  title={t('play.deleteRecord')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 text-[#636E72] hover:text-[#1E272E] rounded-full hover:bg-[#F1F3F5] transition-colors"
                  aria-label={t('common.close')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p
                id="play-detail-when"
                className="col-start-2 col-span-2 text-xs text-[#636E72] flex flex-wrap items-center gap-x-1 gap-y-0.5 font-medium"
              >
                <Calendar className="w-3 h-3 shrink-0 text-[#636E72]" />
                <span>{formatLocaleDate(play.date)}</span>
                <span>•</span>
                <Clock className="w-3 h-3 shrink-0 text-[#636E72]" />
                <span>{formatDuration(play.durationMinutes)}</span>
              </p>
            </div>
            <CoverAttribution credit={imageCredit} license={imageLicense} source={imageSource} className="mt-2" />
          </div>

          {/* Body Scroll Area */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
            {/* Meta bar */}
            <div className="grid grid-cols-3 gap-2 p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] text-center text-xs">
              <div>
                <span className="text-[10px] text-[#636E72] block mb-0.5 font-bold">{t('play.location')}</span>
                <span className="font-bold text-[#1E272E] flex items-center justify-center gap-1">
                  <MapPin className="w-3 h-3 text-[#E2B657]" />
                  {play.location || t('play.detail.noLocation')}
                </span>
              </div>
              <div className="border-x border-[#E9ECEF]">
                <span className="text-[10px] text-[#636E72] block mb-0.5 font-bold">{t('play.detail.timeWindow')}</span>
                <span className="font-bold text-[#1E272E]">
                  {play.startTime} ~ {play.endTime}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#636E72] block mb-0.5 font-bold">
                  {t('play.detail.satisfaction')}
                </span>
                <div
                  className="flex items-center justify-center gap-0.5"
                  role="img"
                  aria-label={t('play.detail.ratingAria', { rating: play.rating })}
                >
                  {[...Array(5)].map((_, i) => (
                    <Star
                      // biome-ignore lint/suspicious/noArrayIndexKey: static, never reordered list; no stable id exists
                      key={i}
                      aria-hidden="true"
                      className={`w-3 h-3 ${i < play.rating ? 'text-[#B8860B] fill-[#B8860B]' : 'text-[#636E72]'}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Participants Leaderboard */}
            <div>
              <h3 className="text-xs font-bold text-[#1E272E] mb-2 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#636E72]" />
                <span>{t('play.detail.leaderboard')}</span>
              </h3>

              <div className="bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] overflow-hidden divide-y divide-[#E9ECEF]">
                {play.participants.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className={`p-4 flex items-center justify-between text-xs ${
                      p.isWinner ? 'bg-[#E2B657]/5 font-bold' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                          p.rank === 1 || p.isWinner
                            ? 'bg-[#E2B657] text-white shadow-xs'
                            : p.rank === 2
                              ? 'bg-[#636E72] text-white'
                              : 'bg-[#E9ECEF] text-[#636E72]'
                        }`}
                      >
                        {p.rank || idx + 1}
                      </span>
                      <span className="text-[#1E272E] flex items-center gap-1">
                        {p.name}
                        {(p.name === lookup('ko', 'play.selfName') || p.name === t('play.selfName')) && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-[#E2B657]/10 text-[#E2B657] rounded-full font-bold">
                            {t('play.selfBadge')}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {p.score !== null && (
                        <span className="font-black text-[#1E272E] text-sm">{t('play.points', { n: p.score })}</span>
                      )}
                      {p.isWinner && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E2B657] bg-[#E2B657]/10 px-2.5 py-0.5 rounded-full">
                          <Trophy className="w-3 h-3" />
                          <span>{resultLabel('승리')}</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Photos Gallery */}
            {play.photos && play.photos.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-[#1E272E] mb-2 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#636E72]" />
                  <span>{t('play.detail.photos', { n: play.photos.length })}</span>
                </h3>

                <div className="grid grid-cols-3 gap-2">
                  {play.photos.map((photo, pIdx) => (
                    <button
                      key={photo.id || pIdx}
                      type="button"
                      ref={(node) => {
                        photoButtons.current[pIdx] = node;
                      }}
                      onClick={() => openPhoto(pIdx)}
                      aria-label={photoOpenName(photo, pIdx, t)}
                      className="group relative block w-full min-w-0 p-0 text-left rounded-2xl overflow-hidden border border-[#E9ECEF] bg-[#F1F3F5] aspect-square cursor-pointer shadow-xs"
                    >
                      <img
                        src={photo.url}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={applyImageFallback}
                        className="w-full h-full object-cover transition-transform"
                      />
                      {photo.caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-black/60 p-1.5 text-[9px] text-white truncate">
                          {photo.caption}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Review Note */}
            {play.review && (
              <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#E9ECEF] text-xs text-[#1E272E] space-y-1">
                <span className="text-[10px] font-bold text-[#636E72] block">{t('play.detail.review')}</span>
                <p className="leading-relaxed whitespace-pre-line text-[#636E72]">{play.review}</p>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-4 border-t border-[#E9ECEF] bg-white flex items-center justify-between">
            <span className="text-[11px] text-[#636E72] font-medium">
              {t('play.detail.writtenOn', { date: formatLocaleDate(play.createdAt || play.date) })}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-[#E2B657] hover:bg-[#C9A24A] text-white text-xs font-bold rounded-full transition-colors"
            >
              {t('common.confirm')}
            </button>
          </div>
        </motion.div>

        {/* Photo Lightbox Popup */}
        {selectedPhotoIndex !== null && play.photos[selectedPhotoIndex] && (
          <div
            id="photo-lightbox-modal"
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('play.detail.lightbox')}
            tabIndex={-1}
            className="fixed inset-0 z-60 bg-black/90 flex flex-col items-center justify-center p-4"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label={t('play.detail.lightboxBackdrop')}
              className="absolute inset-0 cursor-default"
              onClick={closePhoto}
            />
            <div className="relative z-10 max-w-lg w-full max-h-[85vh] flex flex-col items-center">
              <img
                src={play.photos[selectedPhotoIndex].url}
                alt={play.photos[selectedPhotoIndex].caption || t('play.detail.lightbox')}
                referrerPolicy="no-referrer"
                onError={applyImageFallback}
                className="max-w-full max-h-[75vh] object-contain rounded-2xl shadow-2xl"
              />
              {play.photos[selectedPhotoIndex].caption && (
                <p className="text-xs text-stone-200 mt-2 text-center bg-black/50 px-3 py-1 rounded-full">
                  {play.photos[selectedPhotoIndex].caption}
                </p>
              )}
              <button
                id="photo-lightbox-close-btn"
                ref={lightboxCloseRef}
                type="button"
                aria-label={t('play.detail.lightboxClose')}
                onClick={closePhoto}
                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};
