import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { translate } from '../i18n/translate';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

export function ErrorFallback({ onReload }: { onReload: () => void }) {
  // The fallback unit test renders this without main.tsx, which is what normally starts i18n.
  translate('common.loading');
  const { t } = useTranslation();
  useEffect(() => {
    try {
      sessionStorage.removeItem('boardlog-preview-error');
    } catch {
      // The recovery screen must still render when storage is blocked.
    }
  }, []);
  return (
    <div id="app-error-screen" className="flex min-h-screen items-center justify-center bg-[#0E1628] p-6">
      <div className="w-full max-w-sm rounded-3xl bg-[#F6EBD4] p-6 text-[#1C160E]">
        <h1 className="text-xl font-medium">{t('shell.error.title')}</h1>
        <p className="mt-3 text-sm leading-relaxed">{t('shell.error.body')}</p>
        <button
          id="app-error-reload"
          type="button"
          onClick={onReload}
          className="btn-gold mt-5 w-full rounded-full px-4 text-sm font-medium"
        >
          {t('shell.error.reload')}
        </button>
      </div>
    </div>
  );
}

/** Catches a render crash. The screen never includes the exception text or a stack. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('boardlog render error', error.name, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <ErrorFallback onReload={() => window.location.reload()} />;
  }
}

export function PreviewCrash(): null {
  try {
    if (sessionStorage.getItem('boardlog-preview-error') === '1') {
      throw new Error('preview');
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'preview') throw err;
  }
  return null;
}
