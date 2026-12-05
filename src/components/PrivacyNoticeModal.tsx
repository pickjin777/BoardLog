import { ShieldCheck, X } from 'lucide-react';
import type React from 'react';
import { useRef } from 'react';
import { isGoogleAnalyticsEnabled } from '../services/analytics';
import { isNativeShell } from '../utils/nativeShell';
import { recordLossSentence, recordStorageSentence, storagePlace, type StoragePlace } from '../utils/storageNotice';
import { useDialogA11y } from './useDialogA11y';

interface PrivacyNoticeModalProps {
  isOpen: boolean;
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
    heading: '내 기록은 어디에 저장되나요?',
    lines: [
      recordStorageSentence(place),
      '이 정보는 이용자의 기기에만 저장되며, 개발자는 이를 전송받거나 열람할 수 없습니다.',
      recordLossSentence(place)
    ]
  },
  {
    heading: '사진으로 게임 등록',
    lines: [
      '사진 인식은 만 14세 이상으로 고르고, 설정에서 켜져 있고, 안내를 확인한 뒤에만 동작합니다. 그때 고른 사진 1장은 이 기기에서 크기를 줄이고 위치 정보를 뺀 뒤, 서버 인식을 쓸 수 있으면 보드로그 서버를 거쳐 Google의 AI(Gemini)로 갑니다. 서버를 쓸 수 없으면 이 기기에 저장한 본인 키로 Google Gemini에 직접 보냅니다. 그 키는 보드로그 서버와 백업 파일에 들어가지 않습니다. 한 장에 여러 게임이 있으면 모두 읽습니다. 무료 키는 Google이 보낸 내용을 서비스 개선에 쓸 수 있고, Gemini API는 만 18세 이상 이용 조건이 있습니다. 보드로그는 이 사진을 저장하지 않습니다. 설정에서 끄면 사진을 보내지 않습니다.',
      '본인이 찍었거나 쓸 권한이 있는 상자 사진만 올려 주세요. 사람 얼굴, 이름, 주소 같은 개인정보가 나오지 않게 해 주세요.'
    ]
  },
  {
    heading: '이용 통계',
    lines: [
      googleAnalytics
        ? '만 14세 이상으로 고르면, 어떤 기능이 얼마나 쓰이는지 알기 위해 Google Analytics를 사용하며, 이때 쿠키가 사용됩니다. 방문 횟수, 기기·브라우저 종류, 대략적인 지역, 기능 사용 횟수(기록 저장, 공유, 백업 등)가 집계됩니다.'
        : '이 버전에서는 Google Analytics를 사용하지 않습니다.',
      '웹사이트에서 만 14세 이상으로 고르면 방문 추세는 Vercel Web Analytics로 집계하며 쿠키를 사용하지 않습니다. 안드로이드 앱과 만 14세 미만은 이 통계를 보내지 않습니다.',
      '게임 이름, 함께한 사람의 이름, 장소, 점수, 사진, 공유 링크의 내용은 통계로 보내지 않습니다.'
    ]
  },
  {
    heading: '공유 링크',
    lines: [
      '기록 공유 링크 안에는 게임, 날짜, 장소, 함께한 사람의 이름과 점수가 들어 있어요. 링크를 받은 사람은 이 내용을 볼 수 있으니 믿을 수 있는 사람에게만 보내세요.'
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

export const PrivacyNoticeModal: React.FC<PrivacyNoticeModalProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(isOpen, onClose, dialogRef);
  if (!isOpen) return null;
  const sections = buildPrivacySections(isGoogleAnalyticsEnabled(), storagePlace(isNativeShell(), navigator.userAgent));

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
              개인정보·이용 통계 안내
            </h3>
          </div>
          <button
            id="privacy-notice-close-btn"
            type="button"
            aria-label="닫기"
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
            개인정보처리방침
          </a>
          <a
            id="terms-link"
            href="/terms.html"
            className="btn-cream flex min-h-12 items-center justify-center px-3 text-xs"
          >
            이용약관
          </a>
        </div>
      </div>
    </div>
  );
};
