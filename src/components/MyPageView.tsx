import type React from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Download, LogOut, CheckCircle2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { track } from '../services/analytics';
import { storage, type ImportPlan } from '../services/storage';
import { CONTACT, contactHref } from '../config/contact';
import { parseBackup, MAX_BACKUP_BYTES } from '../utils/backupImport';
import { isNativeShell } from '../utils/nativeShell';
import { storagePlace } from '../utils/storageNotice';
import { ConfirmModal } from './ConfirmModal';
import { LanguagePicker } from './LanguagePicker';
import { PrivacyNoticeModal } from './PrivacyNoticeModal';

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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const place = storagePlace(isNativeShell(), navigator.userAgent);
  const contactLink = contactHref(CONTACT);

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
            <div className="w-13 h-13 rounded-2xl bg-[#3A2C22] text-[#F6EBD4] font-black text-lg flex items-center justify-center">
              {user?.nickname ? user.nickname.slice(0, 1).toUpperCase() : 'B'}
            </div>
            <div className="min-w-0">
              {isEditingNick ? (
                <div className="flex items-center gap-1.5">
                  <input
                    id="mypage-nickname-input"
                    type="text"
                    aria-label={t('mypage.nickname')}
                    value={nickInput}
                    onChange={(e) => setNickInput(e.target.value)}
                    className="min-w-0 px-2.5 py-1 bg-[#F1F3F5] border border-[#E9ECEF] rounded-xl text-xs font-bold text-[#1E272E] focus:outline-hidden focus:border-[#4834D4]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveNickname}
                    className="px-3 py-1 bg-[#4834D4] text-white rounded-xl text-xs font-bold"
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
                    className="text-[10px] text-[#636E72] hover:text-[#4834D4] underline"
                  >
                    {t('common.edit')}
                  </button>
                </div>
              )}
              <p className="text-xs text-[#636E72] mt-0.5">
                {user?.isAnonymous ? t('mypage.guestAccount') : user?.email}
              </p>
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
          <Database className="w-4 h-4 text-[#4834D4]" />
          <span>{t('mypage.storageTitle')}</span>
        </div>
        <p className="text-[11px] text-[#636E72] leading-relaxed">
          {t('mypage.storageBody', {
            place: place === 'device' ? t('mypage.placeOnDevice') : t('mypage.placeInBrowser')
          })}
        </p>
      </div>

      <div
        id="settings-photo-recognition"
        className="space-y-3 rounded-2xl border border-[#E9ECEF] bg-white p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-[#1E272E]">{t('mypage.photoRecognition')}</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#636E72]">{t('mypage.photoRecognitionHelp')}</p>
          </div>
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
      </div>

      <div id="settings-contact-card" className="space-y-2 rounded-2xl border border-[#E9ECEF] bg-white p-4 shadow-sm">
        <h3 className="text-xs font-bold text-[#1E272E]">{t('mypage.contact')}</h3>
        {contactLink ? (
          <a
            id="settings-contact"
            href={contactLink}
            className="flex min-h-12 items-center justify-center rounded-full bg-[#E2B657] text-xs font-bold text-[#1A1408]"
          >
            {t('mypage.contactAction')}
          </a>
        ) : (
          <button
            id="settings-contact"
            type="button"
            disabled
            className="min-h-12 w-full rounded-full bg-[#F1F3F5] text-xs font-bold text-[#636E72]"
          >
            {t('mypage.contact')}
          </button>
        )}
        {!contactLink && <p className="text-[11px] leading-relaxed text-[#636E72]">{t('mypage.contactUnset')}</p>}
      </div>

      {/* Backup / Export Section */}
      <div className="p-4 bg-white rounded-2xl border border-[#E9ECEF] shadow-sm space-y-3">
        <h3 className="text-xs font-bold text-[#1E272E] flex items-center gap-1.5">
          <Download className="w-4 h-4 text-[#4834D4]" />
          <span>{t('mypage.backupAndCatalog')}</span>
        </h3>
        <p className="text-[11px] text-[#636E72] leading-relaxed">{t('mypage.backupHelp')}</p>

        <div className="space-y-2">
          {onOpenCatalog && (
            <button
              id="mypage-open-catalog-btn"
              type="button"
              onClick={onOpenCatalog}
              className="w-full py-2.5 bg-[#4834D4] hover:bg-[#3c2ab9] text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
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
            <Download className="w-4 h-4 text-[#4834D4]" />
            <span>{isExporting ? t('mypage.creatingFile') : t('mypage.jsonBackup')}</span>
          </button>

          <button
            id="import-json-btn"
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-[#4834D4]" />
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
