import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, LogOut, ShieldCheck, X } from 'lucide-react';
import { googleWebClientId } from '../config/googleAuth';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { GoogleSignInError } from '../services/googleIdToken';
import { googleMockReady, renderOfficialGoogleButton } from '../services/googleSignIn';
import { isNativeShell } from '../utils/nativeShell';
import { storagePlace } from '../utils/storageNotice';
import { GoogleMark } from './GoogleMark';
import { applyImageFallback } from '../utils/imageFallback';
import { useDialogA11y } from './useDialogA11y';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const { user, signInWithGoogle, acceptGoogleCredential, signOut, signInAnonymously } = useAuth();
  const { showToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const officialRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef(false);
  const onDevice = storagePlace(isNativeShell(), navigator.userAgent) === 'device';
  const clientId = googleWebClientId();
  const mockReady = googleMockReady();
  const liveWeb = Boolean(clientId) && !isNativeShell();
  const buttonReady = Boolean(clientId) || mockReady;
  useDialogA11y(isOpen, onClose, dialogRef);

  useEffect(() => {
    if (!isOpen || !liveWeb) return;
    const parent = officialRef.current;
    if (!parent) return;
    let canceled = false;
    void renderOfficialGoogleButton(parent, (jwt) => {
      if (canceled || submittingRef.current) return;
      submittingRef.current = true;
      setIsSubmitting(true);
      setErrorMessage(null);
      void acceptGoogleCredential(jwt)
        .then(() => {
          showToast(t('mypage.auth.signedInGoogle'), 'success');
          onClose();
        })
        .catch((err: unknown) => {
          setErrorMessage(messageFor(err, t));
        })
        .finally(() => {
          submittingRef.current = false;
          if (!canceled) setIsSubmitting(false);
        });
    }).catch((err: unknown) => {
      if (!canceled) setErrorMessage(messageFor(err, t));
    });
    return () => {
      canceled = true;
    };
  }, [isOpen, liveWeb, acceptGoogleCredential, onClose, showToast, t]);

  if (!isOpen) return null;

  const googleUser = Boolean(user && !user.isAnonymous && user.authProvider === 'google');
  const legacyUser = Boolean(user && !user.isAnonymous && user.authProvider !== 'google');

  const fail = (err: unknown, fallback: string) => {
    setErrorMessage(err instanceof GoogleSignInError ? messageFor(err, t) : fallback);
  };

  const handleGoogle = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
      showToast(t('mypage.auth.signedInGoogle'), 'success');
      onClose();
    } catch (err) {
      fail(err, t('mypage.auth.googleFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestLogin = async () => {
    setIsSubmitting(true);
    try {
      await signInAnonymously();
      showToast(t('mypage.auth.guestStarted'), 'info');
      onClose();
    } catch {
      showToast(t('mypage.auth.guestFailed'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setIsSubmitting(true);
    try {
      await signOut();
      showToast(t('mypage.signedOut'), 'info');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        id="auth-modal-backdrop"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        tabIndex={-1}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="w-full max-w-sm rounded-3xl bg-[#F6EBD4] p-6 text-[#1C160E]"
        >
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0E1628] text-[#E2B657]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 id="auth-modal-title" className="text-base font-black">
                {googleUser || legacyUser ? t('mypage.auth.accountInfo') : t('mypage.auth.signIn')}
              </h2>
            </div>
            <button
              id="auth-modal-close-btn"
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-[#1C160E]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {googleUser && user ? (
            <div className="space-y-4">
              <AccountCard user={user} google />
              <button
                id="auth-signout-btn"
                type="button"
                disabled={isSubmitting}
                onClick={handleSignOut}
                className="btn-cream flex min-h-12 w-full items-center justify-center gap-2 px-3 text-xs"
              >
                <LogOut className="h-4 w-4" />
                <span>{t('mypage.auth.signOutToGuestAccount')}</span>
              </button>
            </div>
          ) : (
            <>
              {user?.isAnonymous && (
                <p className="mb-4 rounded-2xl bg-[#EFE2C8] p-3 text-xs leading-relaxed text-[#5C4632]">
                  {t('mypage.auth.guestNotice', {
                    place: onDevice ? t('mypage.auth.placeDeviceOnly') : t('mypage.auth.placeBrowserOnly')
                  })}
                </p>
              )}
              {legacyUser && (
                <p className="mb-4 rounded-2xl bg-[#EFE2C8] p-3 text-xs leading-relaxed text-[#5C4632]">
                  {t('mypage.auth.legacyHint')}
                </p>
              )}
              {errorMessage && (
                <p role="alert" className="mb-3 rounded-2xl bg-[#F3D6D2] p-3 text-xs font-bold text-[#6E221C]">
                  {errorMessage}
                </p>
              )}
              {liveWeb ? (
                <div ref={officialRef} className="flex min-h-12 w-full justify-center" />
              ) : (
                <button
                  id="auth-google-btn"
                  type="button"
                  className="google-sign-in-btn"
                  disabled={!buttonReady || isSubmitting}
                  aria-describedby="auth-google-note"
                  onClick={handleGoogle}
                >
                  <GoogleMark />
                  <span>{isSubmitting ? t('mypage.auth.working') : t('mypage.auth.continueWithGoogle')}</span>
                </button>
              )}
              <p id="auth-google-note" className="mt-2 text-xs leading-relaxed text-[#5C4632]">
                {clientId ? t('mypage.auth.googleKeepsLocal') : t('mypage.auth.googleUnavailable')}
              </p>
              {legacyUser ? (
                <button
                  id="auth-signout-btn"
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSignOut}
                  className="btn-cream mt-4 flex min-h-12 w-full items-center justify-center gap-2 px-3 text-xs"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t('mypage.auth.signOutToGuestAccount')}</span>
                </button>
              ) : (
                <button
                  id="auth-guest-btn"
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleGuestLogin}
                  className="btn-cream mt-4 min-h-12 w-full px-3 text-xs"
                >
                  {t('mypage.auth.continueAsGuest')}
                </button>
              )}
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

function AccountCard({
  user,
  google
}: {
  user: { nickname: string; email: string; photoUrl?: string | null };
  google: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl bg-[#EFE2C8] p-4">
      <div className="mb-2 flex items-center gap-3">
        {user.photoUrl ? (
          <img
            src={user.photoUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={applyImageFallback}
            className="h-12 w-12 rounded-2xl object-cover"
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0E1628] text-sm font-black text-[#F6EBD4]">
            {user.nickname.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-black">{user.nickname}</p>
          <p className="truncate text-xs text-[#5C4632]">{user.email}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-[#E2D2B4] pt-2 text-[11px] font-bold text-[#1B6B43]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>{google ? t('mypage.googleAccount') : t('mypage.auth.isolated')}</span>
      </div>
    </div>
  );
}

function messageFor(err: unknown, t: (key: string) => string): string {
  if (err instanceof GoogleSignInError) {
    if (err.reason === 'canceled') return t('mypage.auth.googleCanceled');
    if (err.reason === 'off') return t('mypage.auth.googleUnavailable');
    if (err.reason === 'unverified') return t('mypage.auth.googleUnverified');
  }
  return t('mypage.auth.googleFailed');
}
