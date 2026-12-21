import type React from 'react';
import { useTranslation } from 'react-i18next';
import type { SharedPlayPayload } from '../utils/sharePayload';
import { formatDuration, formatLocaleDate } from '../utils/formatters';

interface ShareRecordViewProps {
  play: SharedPlayPayload;
}

export const ShareRecordView: React.FC<ShareRecordViewProps> = ({ play }) => {
  const { t } = useTranslation();
  const winners = play.participants.filter((p) => p.isWinner).map((p) => p.name);
  const losers = play.participants.filter((p) => !p.isWinner).map((p) => p.name);

  return (
    <section id="share-record-card" className="paper rounded-3xl p-5 text-[#1C160E]">
      <p className="text-sm text-[#5C4632]">
        {play.sharedBy ? t('sharePage.by', { name: play.sharedBy }) : t('sharePage.received')}
      </p>
      <h1 className="mt-1 text-xl font-semibold text-[#1C160E]">{play.gameTitle}</h1>
      <p className="mt-1 text-sm text-[#5C4632]">
        {[
          formatLocaleDate(play.date),
          play.location,
          play.durationMinutes > 0 ? formatDuration(play.durationMinutes) : ''
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {play.expansionName ? <p className="mt-1 text-sm text-[#5C4632]">{play.expansionName}</p> : null}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-[#E2B657]/20 px-3 py-2">
          <p className="text-xs font-medium text-[#6B4423]">{t('sharePage.winners')}</p>
          <p className="mt-0.5 text-sm font-semibold">
            {winners.length > 0 ? winners.join(', ') : t('sharePage.noWinner')}
          </p>
        </div>
        <div className="on-navy rounded-2xl bg-[#172033] px-3 py-2 text-[#F6EBD4]">
          <p className="text-xs font-medium text-[#E4D3B4]">{t('sharePage.others')}</p>
          <p className="mt-0.5 text-sm font-semibold">
            {losers.length > 0 ? losers.join(', ') : t('sharePage.noLoser')}
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-2">
        {play.participants.map((person, index) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: shared rows have no stable id
            key={`${person.name}-${index}`}
            className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 ${
              person.isWinner
                ? 'border-[#E2B657] bg-[#E2B657]/10'
                : 'on-navy border-[#2C3C56] bg-[#172033] text-[#F6EBD4]'
            }`}
          >
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                person.isWinner ? 'bg-[#E2B657] text-[#1A1408]' : 'on-navy bg-[#172033] text-[#F6EBD4]'
              }`}
            >
              {person.isWinner ? t('sharePage.win') : t('sharePage.lose')}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{person.name}</span>
            {person.rank !== null ? (
              <span className={`text-xs ${person.isWinner ? 'text-[#5C4632]' : 'text-[#E4D3B4]'}`}>
                {t('sharePage.rank', { n: person.rank })}
              </span>
            ) : null}
            {person.score !== null ? (
              <span className={`text-xs ${person.isWinner ? 'text-[#5C4632]' : 'text-[#E4D3B4]'}`}>
                {t('play.points', { n: person.score })}
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {play.notes ? (
        <div className="mt-4 rounded-2xl border border-[#C6B48A] bg-[#E7D7B8] px-3 py-3">
          <p className="text-xs font-medium text-[#5C4632]">{t('sharePage.notes')}</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{play.notes}</p>
        </div>
      ) : null}
    </section>
  );
};
