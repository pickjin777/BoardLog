import type React from 'react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Lock, User, LogIn, UserPlus, LogOut, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isNativeShell } from '../utils/nativeShell';
import { storagePlace } from '../utils/storageNotice';
import { useDialogA11y } from './useDialogA11y';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const { user, signIn, signUp, signOut, signInAnonymously } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onDevice = storagePlace(isNativeShell(), navigator.userAgent) === 'device';
  useDialogA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password.trim()) {
      setErrorMessage(t('mypage.auth.emailPasswordRequired'));
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      setErrorMessage(t('mypage.auth.passwordMin'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        showToast(t('mypage.auth.signedIn'), 'success');
      } else {
        await signUp(email, password, nickname);
        showToast(t('mypage.auth.signedUp'), 'success');
      }
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('mypage.auth.authFailed'));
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
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          exit={{ opacity: 0, y: 8 }}
          className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-[#E9ECEF]"
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#4834D4]/10 text-[#4834D4] flex items-center justify-center">
                <ShieldCheck className="w-4.5 h-4.5" />
              </div>
              <h2 id="auth-modal-title" className="text-base font-black text-[#1E272E]">
                {user && !user.isAnonymous
                  ? t('mypage.auth.accountInfo')
                  : mode === 'login'
                    ? t('mypage.auth.signIn')
                    : t('mypage.auth.signUp')}
              </h2>
            </div>
            <button
              id="auth-modal-close-btn"
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="p-1.5 text-[#636E72] hover:text-[#1E272E] rounded-full hover:bg-[#F1F3F5] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* If already logged in with permanent account */}
          {user && !user.isAnonymous ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F8F9FA] border border-[#E9ECEF]">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 rounded-full bg-[#4834D4] text-white font-black flex items-center justify-center text-sm">
                    {user.nickname.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-black text-[#1E272E]">{user.nickname}</p>
                    <p className="text-xs text-[#636E72]">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#1B7A43] pt-2 border-t border-[#E9ECEF] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('mypage.auth.isolated')}</span>
                </div>
              </div>

              <button
                id="auth-signout-btn"
                type="button"
                disabled={isSubmitting}
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#636E72] rounded-full text-xs font-bold transition-colors disabled:opacity-50"
              >
                <LogOut className="w-4 h-4 text-[#636E72]" />
                <span>{t('mypage.auth.signOutToGuestAccount')}</span>
              </button>
            </div>
          ) : (
            <>
              {user?.isAnonymous && (
                <p className="mb-4 rounded-2xl border border-[#E9ECEF] bg-[#F8F9FA] p-3 text-xs leading-relaxed text-[#F6EBD4]">
                  {t('mypage.auth.guestNotice', {
                    place: onDevice ? t('mypage.auth.placeDeviceOnly') : t('mypage.auth.placeBrowserOnly')
                  })}
                </p>
              )}

              {/* Mode Toggle Tabs */}
              <div className="flex p-1 bg-[#F1F3F5] rounded-full mb-4 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMessage(null);
                  }}
                  className={`flex-1 py-1.5 rounded-full transition-colors ${
                    mode === 'login' ? 'bg-white text-[#1E272E] shadow-sm' : 'text-[#636E72]'
                  }`}
                >
                  {t('mypage.auth.signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMessage(null);
                  }}
                  className={`flex-1 py-1.5 rounded-full transition-colors ${
                    mode === 'signup' ? 'bg-white text-[#1E272E] shadow-sm' : 'text-[#636E72]'
                  }`}
                >
                  {t('mypage.auth.signUp')}
                </button>
              </div>

              {/* Error box */}
              {errorMessage && (
                <div className="mb-3.5 p-2.5 rounded-2xl bg-[#FEEBEC] border border-[#EB4D4B]/30 text-[#EB4D4B] text-xs font-bold">
                  {errorMessage}
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-input-nickname" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                      {t('mypage.nickname')}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#636E72]" />
                      <input
                        id="auth-input-nickname"
                        type="text"
                        placeholder={t('mypage.auth.nicknamePlaceholder')}
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-[#F1F3F5] border border-[#E9ECEF] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#4834D4] transition-colors font-medium"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-input-email" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                    {t('mypage.auth.email')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#636E72]" />
                    <input
                      id="auth-input-email"
                      type="email"
                      required
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[#F1F3F5] border border-[#E9ECEF] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#4834D4] transition-colors font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-input-password" className="block text-[11px] font-bold text-[#1E272E] mb-1">
                    {t('mypage.auth.password')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#636E72]" />
                    <input
                      id="auth-input-password"
                      type="password"
                      required
                      placeholder={t('mypage.auth.passwordPlaceholder')}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[#F1F3F5] border border-[#E9ECEF] rounded-2xl text-xs text-[#1E272E] focus:bg-white focus:outline-hidden focus:border-[#4834D4] transition-colors font-medium"
                    />
                  </div>
                </div>

                <button
                  id="auth-submit-btn"
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full mt-2 py-2.5 bg-[#4834D4] hover:bg-[#3c2ab9] text-white rounded-full text-xs font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>
                    {isSubmitting
                      ? t('mypage.auth.working')
                      : mode === 'login'
                        ? t('mypage.auth.signInAction')
                        : t('mypage.auth.signUpDone')}
                  </span>
                </button>
              </form>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#E9ECEF]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-2 text-[#636E72] font-bold">{t('mypage.auth.or')}</span>
                </div>
              </div>

              <button
                id="auth-guest-btn"
                type="button"
                disabled={isSubmitting}
                onClick={handleGuestLogin}
                className="w-full py-2.5 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] rounded-full text-xs font-bold transition-colors disabled:opacity-50"
              >
                {t('mypage.auth.continueAsGuest')}
              </button>
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
