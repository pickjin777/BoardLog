import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Download, LogOut, CheckCircle2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { track } from '../services/analytics';
import { storage, type ImportPlan } from '../services/storage';
import { clearUserGeminiKey, readUserGeminiKey } from '../services/geminiKeyStore';
import { AgeBandDialog } from './AgeBandDialog';
import { GeminiKeyFaq, GeminiKeyForm } from './GeminiKeyForm';
import { CONTACT, contactHref } from '../config/contact';
import { ageBandLabel } from '../utils/ageGate';
import { parseBackup, MAX_BACKUP_BYTES } from '../utils/backupImport';
import { lastBackupLabel } from '../utils/lastBackup';
import { isNativeShell } from '../utils/nativeShell';
import { applyImageFallback } from '../utils/imageFallback';
import { localStorageNoticeText, storagePlace } from '../utils/storageNotice';
import { ConfirmModal } from './ConfirmModal';
import { LanguagePicker } from './LanguagePicker';
import { PrivacyNoticeModal } from './PrivacyNoticeModal';
import { SupportRequestForm } from './SupportRequestForm';

interface MyPageViewProps {
  onOpenAuth: () => void;
  onOpenCatalog?: () => void;
  onDataImported?: () => void;
}

export const MyPageView: React.FC<MyPageViewProps> = ({ onOpenAuth, onOpenCatalog, onDataImported }) => {
  const { t } = useTranslation();
  const { user, signOut, updateNickname, deleteAccount } = useAuth();
  const { showToast } = useToast();

  const [isEditingNick, setIsEditingNick] = useState(false);
  const [nickInput, setNickInput] = useState(user?.nickname || '');
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<ImportPlan | null>(null);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [legalMode, setLegalMode] = useState<'privacy' | 'terms'>('privacy');
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [scanOn, setScanOn] = useState(() => storage.isPhotoRecognitionEnabled());
  const [scanConsent, setScanConsent] = useState(() => storage.hasPhotoScanConsent());
  const [ageBand, setAgeBand] = useState(() => storage.getAgeBand());
  const [isAgeOpen, setIsAgeOpen] = useState(false);
  const [geminiOn, setGeminiOn] = useState(false);
  const [geminiEditing, setGeminiEditing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const place = storagePlace(isNativeShell(), navigator.userAgent);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const storageNotice = localStorageNoticeText(place);

  useEffect(() => {
    void readUserGeminiKey().then((key) => setGeminiOn(key.length > 0));
  }, []);

  useEffect(() => {
    setLastBackupAt(user ? storage.getLastBackupAt(user.uid) : null);
  }, [user]);
  const contactLink = contactHref(CONTACT);
  const under14 = ageBand === 'under_14';

  const refreshAge = () => {
    setAgeBand(storage.getAgeBand());
    setScanOn(storage.isPhotoRecognitionEnabled());
    setScanConsent(storage.hasPhotoScanConsent());
    setIsAgeOpen(false);
  };

  const handleBackupChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    if (file.size > MAX_BACKUP_BYTES) {
      showToast(t('backup.tooBig'), 'error');
      return;
    }

    setIsImporting(true);
    try {
      const plan = await storage.planImport(user.uid, parseBackup(await file.text()));
      if (plan.newGames.length === 0 && plan.newPlays.length === 0) {
        showToast(t('mypage.nothingToAdd'), 'info');
        return;
      }
      setPendingImport(plan);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('mypage.backupReadFailed'), 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!user || !pendingImport) return;
    const plan = pendingImport;
    setPendingImport(null);
    setIsImporting(true);
    try {
      await storage.commitImport(user.uid, plan);
      track('backup_restored');
      showToast(t('mypage.restored', { games: plan.newGames.length, plays: plan.newPlays.length }), 'success');
      onDataImported?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('mypage.restoreFailed'), 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const importSummary = pendingImport
    ? [
        t('mypage.importAdd', { games: pendingImport.newGames.length, plays: pendingImport.newPlays.length }),
        pendingImport.skippedGames + pendingImport.skippedPlays > 0
          ? t('mypage.importSkip', { games: pendingImport.skippedGames, plays: pendingImport.skippedPlays })
          : '',
        pendingImport.invalidCount > 0 ? t('mypage.importInvalid', { count: pendingImport.invalidCount }) : '',
        t('mypage.importKeep')
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const handleDeleteAccount = async () => {
    if (!user) return;
    setIsDeleting(true);
    try {
      await deleteAccount();
      setIsDeleteOpen(false);
      showToast(t('mypage.accountDeleted'), 'info');
      onDataImported?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('mypage.deleteFailed'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };
  const handleSaveNickname = async () => {
    if (!nickInput.trim()) return;
    try {
      await updateNickname(nickInput.trim());
      setIsEditingNick(false);
      showToast(t('mypage.nicknameUpdated'), 'success');
    } catch {
      showToast(t('mypage.nicknameUpdateFailed'), 'error');
    }
  };

  const handleExportData = async () => {
    if (!user) return;
    setIsExporting(true);
    try {
      const jsonStr = await storage.exportUserDataJson(user.uid);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `boardlog_backup_${user.nickname}_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      track('backup_exported');
      const savedAt = new Date().toISOString();
      try {
        storage.setLastBackupAt(user.uid, savedAt);
        setLastBackupAt(savedAt);
      } catch {
        // The file already downloaded. A full disk must not hide that.
      }
      showToast(t('mypage.backupDownloaded'), 'success');
    } catch {
      showToast(t('mypage.exportFailed'), 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5 pb-20 lg:mx-auto lg:max-w-3xl">
      {/* Profile Card */}
      <div className="p-5 bg-white rounded-2xl border border-[#E9ECEF] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {user?.photoUrl ? (
              <img
                src={user.photoUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={applyImageFallback}
                className="h-13 w-13 rounded-2xl object-cover"
              />
            ) : (
              <div className="w-13 h-13 rounded-2xl bg-[#3A2C22] text-[#F6EBD4] font-black text-lg flex items-center justify-center">
                {user?.nickname ? user.nickname.slice(0, 1).toUpperCase() : 'B'}
              </div>
            )}
            <div className="min-w-0">
              {isEditingNick ? (
                <div className="flex items-center gap-1.5">
                  <input
                    id="mypage-nickname-input"
                    type="text"
                    aria-label={t('mypage.nickname')}
                    value={nickInput}
                    onChange={(e) => setNickInput(e.target.value)}
                    className="min-w-0 px-2.5 py-1 bg-[#F1F3F5] border border-[#E9ECEF] rounded-xl text-xs font-bold text-[#1E272E] focus:outline-hidden focus:border-[#E2B657]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveNickname}
                    className="px-3 py-1 bg-[#E2B657] text-white rounded-xl text-xs font-bold"
                  >
                    {t('common.save')}
                  </button>
                </div>
              ) : (
                <div className="flex min-w-0 items-center gap-1.5">
                  <h2 className="min-w-0 text-base font-black text-[#1E272E]">
                    {user?.nickname || t('mypage.userFallback')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNickInput(user?.nickname || '');
                      setIsEditingNick(true);
                    }}
                    className="text-[10px] text-[#636E72] hover:text-[#E2B657] underline"
                  >
                    {t('common.edit')}
                  </button>
                </div>
              )}
              <p className="text-xs text-[#636E72] mt-0.5">
                {user?.isAnonymous ? t('mypage.guestAccount') : user?.email}
              </p>
              {user?.authProvider === 'google' && (
                <p className="text-[11px] text-[#5C4632]">{t('mypage.googleAccount')}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className="shrink-0 px-4 py-1.5 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] rounded-full text-xs font-bold transition-colors"
          >
            {user?.isAnonymous ? t('mypage.signInOrJoin') : t('mypage.manageAccount')}
          </button>
        </div>

        {/* Status Tag */}
        <div
          id="mypage-storage-status"
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-[#E9ECEF] bg-[#F8F9FA] p-3 text-xs text-[#636E72]"
        >
          <span>{t('mypage.storageLocation')}</span>
          <span className="flex items-center gap-1 font-bold text-[#1B7A43]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{t('mypage.storedOnDevice')}</span>
          </span>
        </div>
      </div>

      {/* External Data Honesty & Database Status Card */}
      <div className="p-4 bg-white rounded-2xl border border-[#E9ECEF] shadow-sm space-y-2 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#1E272E]">
          <Database className="w-4 h-4 text-[#E2B657]" />
          <span>{t('mypage.storageTitle')}</span>
        </div>
        <p className="text-[11px] text-[#636E72] leading-relaxed">
          {t('mypage.storageBody', {
            place: place === 'device' ? t('mypage.placeOnDevice') : t('mypage.placeInBrowser')
          })}
        </p>
      </div>

      <section id="settings-age-card" className="space-y-3 rounded-2xl bg-[#F6EBD4] p-4 text-[#1C160E]">
        <h3 className="text-xs font-semibold">나이</h3>
        <p id="settings-age-status" className="text-sm leading-relaxed">
          {ageBandLabel(ageBand)}. 만 14세 미만은 사진 인식과 이용 통계를 쓰지 않습니다.
        </p>
        <button
          id="settings-age-open"
          type="button"
          onClick={() => setIsAgeOpen(true)}
          className="btn-gold min-h-12 w-full px-3 text-xs"
        >
          {ageBand === 'unset' ? '나이 선택' : '나이 다시 선택'}
        </button>
      </section>
      <AgeBandDialog isOpen={isAgeOpen} onClose={refreshAge} />

      <div
        id="settings-photo-recognition"
        className="space-y-3 rounded-2xl border border-[#E9ECEF] bg-white p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-[#1E272E]">{t('mypage.photoRecognition')}</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#636E72]">
              {under14 ? t('mypage.photoUnder14') : t('mypage.photoHelpByok')}
            </p>
          </div>
          {under14 ? (
            <p id="settings-photo-under14" className="shrink-0 text-xs font-bold text-[#1C160E]">
              {t('mypage.off')}
            </p>
          ) : (
            <button
              id="settings-photo-recognition-toggle"
              type="button"
              role="switch"
              aria-checked={scanOn}
              onClick={() => {
                const next = !scanOn;
                storage.setPhotoRecognitionEnabled(next);
                setScanOn(next);
              }}
              className={`min-h-12 shrink-0 rounded-full px-4 text-xs font-bold ${
                scanOn ? 'bg-[#E2B657] text-[#1A1408]' : 'bg-[#F1F3F5] text-[#1C160E]'
              }`}
            >
              {scanOn ? t('mypage.on') : t('mypage.off')}
            </button>
          )}
        </div>
        {scanConsent ? (
          <button
            id="settings-scan-consent-revoke"
            type="button"
            onClick={() => {
              storage.revokePhotoScanConsent();
              setScanConsent(false);
            }}
            className="min-h-12 w-full rounded-full bg-[#F1F3F5] text-xs font-bold text-[#1C160E]"
          >
            {t('mypage.revokeScanConsent')}
          </button>
        ) : (
          <p className="text-[11px] text-[#636E72]">{t('mypage.scanConsentNext')}</p>
        )}
        {!under14 && (
          <>
            <p id="settings-gemini-key-status" className="text-[11px] text-[#636E72]">
              {geminiOn ? '내 제미나이 키가 이 기기에 연결되어 있습니다.' : '내 제미나이 키가 없습니다.'}
            </p>
            {geminiEditing ? (
              <GeminiKeyForm
                idPrefix="settings-gemini-key"
                doneLabel="확인"
                onSaved={() => {
                  setGeminiOn(true);
                  setGeminiEditing(false);
                }}
              />
            ) : (
              <div className="flex gap-2">
                <button
                  id="settings-gemini-key-edit"
                  type="button"
                  onClick={() => setGeminiEditing(true)}
                  className="btn-gold min-h-12 flex-1 text-xs"
                >
                  {geminiOn ? '키 바꾸기' : '키 연결'}
                </button>
                {geminiOn && (
                  <button
                    id="settings-gemini-key-clear"
                    type="button"
                    onClick={() => {
                      void clearUserGeminiKey().then(() => setGeminiOn(false));
                    }}
                    className="btn-quiet min-h-12 flex-1 text-xs"
                  >
                    키 지우기
                  </button>
                )}
              </div>
            )}
            {!geminiEditing && <GeminiKeyFaq id="settings-gemini-faq" />}
          </>
        )}
      </div>

      <div id="settings-contact-card" className="space-y-3 rounded-2xl bg-[#F6EBD4] p-4 text-[#1C160E]">
        <h3 className="text-xs font-semibold">{t('mypage.contact')}</h3>
        <p className="text-sm leading-relaxed">
          {CONTACT.developerName} ({CONTACT.businessName})
          <br />
          {CONTACT.address}
        </p>
        {contactLink ? (
          <a
            id="settings-contact"
            href={contactLink}
            className="btn-gold flex min-h-12 items-center justify-center px-3 text-xs"
          >
            {CONTACT.email}
          </a>
        ) : (
          <p className="text-[11px] leading-relaxed">{t('mypage.contactUnset')}</p>
        )}
        <a
          id="mypage-privacy-policy-link"
          href="/privacy"
          className="btn-cream flex min-h-12 items-center justify-center px-3 text-xs"
        >
          {t('legal.privacyButton')}
        </a>
        <a
          id="mypage-terms-link"
          href="/terms"
          className="btn-cream flex min-h-12 items-center justify-center px-3 text-xs"
        >
          {t('legal.termsButton')}
        </a>
      </div>

      <SupportRequestForm />

      {/* Backup / Export Section */}
      <div className="p-4 bg-white rounded-2xl border border-[#E9ECEF] shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-[#1E272E] flex items-center gap-1.5">
          <Download className="w-4 h-4 text-[#E2B657]" />
          <span>{t('mypage.backupAndCatalog')}</span>
        </h3>
        <p id="mypage-backup-notice" className="text-[11px] leading-relaxed text-[#636E72]">
          {t('shell.notice.recordsPrefix')}
          <strong>{storageNotice.lead}</strong>
          {storageNotice.rest}
        </p>
        <p id="mypage-last-backup" className="text-[11px] font-medium leading-relaxed text-[#E2B657]">
          {lastBackupLabel(lastBackupAt, new Date())}
        </p>
        <p className="text-[11px] text-[#636E72] leading-relaxed">{t('mypage.backupHelp')}</p>

        <div className="space-y-2">
          {onOpenCatalog && (
            <button
              id="mypage-open-catalog-btn"
              type="button"
              onClick={onOpenCatalog}
              className="w-full py-2.5 bg-[#E2B657] hover:bg-[#C9A24A] text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{t('mypage.pdfCatalog')}</span>
            </button>
          )}

          <button
            id="export-json-btn"
            type="button"
            disabled={isExporting}
            onClick={handleExportData}
            className="w-full py-2.5 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#E2B657]" />
            <span>{isExporting ? t('mypage.creatingFile') : t('mypage.jsonBackup')}</span>
          </button>

          <button
            id="import-json-btn"
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-[#E2B657]" />
            <span>{isImporting ? t('mypage.checkingBackup') : t('mypage.restoreFromFile')}</span>
          </button>
          <input
            ref={fileInputRef}
            id="import-json-input"
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleBackupChosen}
          />
        </div>
      </div>

      <ConfirmModal
        isOpen={!!pendingImport}
        title={t('mypage.restoreTitle')}
        message={importSummary}
        confirmText={t('mypage.restoreConfirm')}
        onConfirm={handleConfirmImport}
        onCancel={() => setPendingImport(null)}
      />
      <ConfirmModal
        isOpen={isDeleteOpen}
        title={t('mypage.deleteAccountTitle')}
        message={t('mypage.deleteAccountMessage')}
        confirmText={isDeleting ? t('mypage.deleting') : t('mypage.deleteConfirm')}
        onConfirm={handleDeleteAccount}
        onCancel={() => {
          if (!isDeleting) setIsDeleteOpen(false);
        }}
      />

      <button
        id="mypage-delete-account-btn"
        type="button"
        onClick={() => setIsDeleteOpen(true)}
        className="w-full py-3 bg-white border border-[#EB4D4B]/40 hover:bg-[#FEEBEC] text-[#EB4D4B] rounded-2xl text-xs font-bold transition-colors shadow-sm"
      >
        {t('mypage.deleteAccountButton')}
      </button>
      <a
        id="mypage-account-deletion-link"
        href="/account-deletion/"
        className="flex min-h-12 items-center justify-center text-center text-[11px] font-bold text-[#636E72] underline underline-offset-2"
      >
        {t('mypage.deletionPage')}
      </a>

      <LanguagePicker />

      <button
        id="mypage-privacy-btn"
        type="button"
        onClick={() => {
          setLegalMode('privacy');
          setIsPrivacyOpen(true);
        }}
        className="w-full py-2 text-[11px] font-bold text-[#636E72] hover:text-[#2D3436] underline underline-offset-2 transition-colors"
      >
        {t('legal.privacyButton')}
      </button>
      <button
        id="mypage-terms-btn"
        type="button"
        onClick={() => {
          setLegalMode('terms');
          setIsPrivacyOpen(true);
        }}
        className="w-full py-2 text-[11px] font-bold text-[#636E72] hover:text-[#2D3436] underline underline-offset-2 transition-colors"
      >
        {t('legal.termsButton')}
      </button>
      <PrivacyNoticeModal isOpen={isPrivacyOpen} mode={legalMode} onClose={() => setIsPrivacyOpen(false)} />

      {/* Sign out */}
      <div className="pt-2">
        <button
          id="mypage-logout-btn"
          type="button"
          onClick={() => {
            signOut();
            showToast(t('mypage.signedOut'), 'info');
          }}
          className="w-full py-3 bg-white border border-[#E9ECEF] hover:bg-[#F8F9FA] text-[#636E72] rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          <LogOut className="w-4 h-4 text-[#636E72]" />
          <span>{t('mypage.signOutToGuest')}</span>
        </button>
      </div>
    </div>
  );
};
