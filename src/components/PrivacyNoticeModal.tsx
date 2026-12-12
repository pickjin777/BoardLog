import { useTranslation } from 'react-i18next';
import { ShieldCheck, X } from 'lucide-react';
import type React from 'react';
import { useRef } from 'react';
import { translate } from '../i18n/translate';
import { isGoogleAnalyticsEnabled } from '../services/analytics';
import { isNativeShell } from '../utils/nativeShell';
import { recordLossSentence, recordStorageSentence, storagePlace, type StoragePlace } from '../utils/storageNotice';
import { useDialogA11y } from './useDialogA11y';

interface PrivacyNoticeModalProps {
  isOpen: boolean;
  mode?: 'privacy' | 'terms';
  onClose: () => void;
}

interface NoticeSection {
  heading: string;
  lines: string[];
}

/**
 * Plain statements of what the app does today (FR-PRIV-01). Update this whenever data starts to
 * leave the browser in a new way (cloud backup, new analytics). Its legal sufficiency is unchecked (TBD-005).
 */
export const buildPrivacySections = (googleAnalytics: boolean, place: StoragePlace): NoticeSection[] => [
  {
    heading: translate('legal.storageHeading'),
    lines: [recordStorageSentence(place), translate('legal.storagePrivate'), recordLossSentence(place)]
  },
  {
    heading: translate('legal.photoHeading'),
    lines: [translate('legal.photoBody'), translate('legal.photoOwn')]
  },
  {
    heading: translate('legal.statsHeading'),
    lines: [
      translate(googleAnalytics ? 'legal.statsOn' : 'legal.statsOff'),
      translate('legal.statsVercel'),
      translate('legal.statsExcluded')
    ]
  },
  {
    heading: translate('legal.shareHeading'),
    lines: [translate('legal.shareBody')]
  },
  {
    heading: translate('legal.deletionHeading'),
    lines: [translate('legal.deletionBody'), translate('legal.support'), translate('legal.draftBanner')]
  }
];

export const buildTermsSections = (): NoticeSection[] => [
  {
    heading: translate('legal.termsTitle'),
    lines: [
      translate('legal.termsIntro'),
      translate('legal.termsDevice'),
      translate('legal.termsPhoto'),
      translate('legal.termsAds'),
      translate('legal.termsSupport'),
      translate('legal.termsLaw')
    ]
  },
  {
    heading: '만 14세 미만',
    lines: [
      '만 14세 미만은 기록을 이 기기에만 남깁니다. 사진 인식과 이용 통계는 켜지지 않고, 그 정보는 서버로 나가지 않습니다.',
      '나이 선택은 이 기기에만 저장됩니다. 만 14세 미만으로 둔 뒤 만 14세 이상으로 바꾸려면 한 번 더 확인합니다.'
    ]
  }
];

export const PrivacyNoticeModal: React.FC<PrivacyNoticeModalProps> = ({ isOpen, mode = 'privacy', onClose }) => {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);
  if (!isOpen) return null;
  const sections =
    mode === 'terms'
      ? buildTermsSections()
      : buildPrivacySections(isGoogleAnalyticsEnabled(), storagePlace(isNativeShell(), navigator.userAgent));

  return (
    <div
      id="privacy-notice-modal"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-notice-title"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
    >
      <div className="w-full max-w-sm max-h-[85vh] overflow-y-auto bg-white rounded-2xl p-6 shadow-2xl border border-[#E9ECEF]">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-[#E2B657]/10 text-[#E2B657] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 id="privacy-notice-title" className="text-base font-black text-[#1E272E]">
              {mode === 'terms' ? t('legal.termsTitle') : t('legal.privacyTitle')}
            </h3>
          </div>
          <button
            id="privacy-notice-close-btn"
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="p-1.5 text-[#636E72] hover:text-[#1E272E] rounded-full hover:bg-[#F1F3F5] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {sections.map((section) => (
            <section key={section.heading} className="space-y-1.5">
              <h4 className="text-xs font-bold text-[#1E272E]">{section.heading}</h4>
              {section.lines.map((line) => (
                <p key={line} className="text-[11px] text-[#636E72] leading-relaxed">
                  {line}
                </p>
              ))}
            </section>
          ))}
          <a
            id="privacy-policy-link"
            href="/privacy.html"
            className="btn-cream flex min-h-12 items-center justify-center px-3 text-xs"
          >
            {t('legal.policyLink')}
          </a>
          <a
            id="terms-link"
            href="/terms.html"
            className="btn-cream flex min-h-12 items-center justify-center px-3 text-xs"
          >
            {t('legal.termsButton')}
          </a>
        </div>
      </div>
    </div>
  );
};
