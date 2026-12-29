import type React from 'react';
import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import './toast.css';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, number>());

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer != null) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, message, type }]);
      const timer = window.setTimeout(() => removeToast(id), 3500);
      timers.current.set(id, timer);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        id="toast-container"
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(5.75rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] left-1/2 z-[70] flex w-[90%] max-w-sm -translate-x-1/2 flex-col gap-2 lg:bottom-5"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`boardlog-toast-in pointer-events-auto flex items-start justify-between gap-3 rounded-xl border border-[#5C4C38] bg-[#1C1812] p-4 text-sm ${
              toast.type === 'success' ? 'text-[#9BE7B8]' : toast.type === 'error' ? 'text-[#FFC2BC]' : 'text-[#F6EBD4]'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />}
              {toast.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />}
              {toast.type === 'info' && <Info className="h-4 w-4 shrink-0" strokeWidth={1.5} />}
              <span className="min-w-0 break-words">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="p-1 hover:opacity-70 transition-opacity ml-2"
              aria-label={t('common.close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
};
