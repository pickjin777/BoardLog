import type React from 'react';
import { useTranslation } from 'react-i18next';
import { PackageOpen, SearchX, AlertTriangle, Loader2, Plus, RefreshCw } from 'lucide-react';

interface LoadingStateProps {
  message?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({ message }) => {
  const { t } = useTranslation();
  return (
    <div id="loading-state-view" className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="relative mb-4">
        <div className="w-12 h-12 rounded-2xl bg-[#E2B657]/10 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-[#E2B657] animate-spin" />
        </div>
      </div>
      <p className="text-sm font-bold text-[#1E272E]">{message ?? t('shell.state.loading')}</p>
      <p className="text-xs text-[#636E72] mt-1">{t('common.loading')}</p>
    </div>
  );
};

interface EmptyStateProps {
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, actionText, onAction, icon }) => (
  <div
    id="empty-state-view"
    className="flex flex-col items-center justify-center py-2 px-4 text-center bg-white rounded-2xl border border-dashed border-[#E9ECEF] my-2 shadow-sm"
  >
    <div className="w-11 h-11 rounded-2xl bg-[#F8F9FA] border border-[#E9ECEF] flex items-center justify-center mb-2 text-[#636E72]">
      {icon || <PackageOpen className="w-6 h-6 text-[#E2B657]" />}
    </div>
    <h3 className="text-sm font-black text-[#1E272E] mb-1">{title}</h3>
    <p id="empty-state-description" className="text-xs text-[#636E72] max-w-xs mb-2 leading-relaxed">
      {description}
    </p>
    {actionText && onAction && (
      <button
        id="empty-state-action-btn"
        type="button"
        onClick={onAction}
        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E2B657] hover:bg-[#C9A24A] text-white rounded-full text-xs font-bold transition-colors"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" />
        <span>{actionText}</span>
      </button>
    )}
  </div>
);

interface NoSearchResultStateProps {
  query: string;
  onDirectAdd?: () => void;
  onReset?: () => void;
}

export const NoSearchResultState: React.FC<NoSearchResultStateProps> = ({ query, onDirectAdd, onReset }) => {
  const { t } = useTranslation();
  const before = t('shell.state.noResultsBefore');
  const quoted = t('shell.state.noResultsQuery', { query });
  const after = t('shell.state.noResultsAfter');
  return (
    <div
      id="no-search-results-view"
      className="flex flex-col items-center justify-center py-12 px-6 text-center bg-white rounded-2xl border border-[#E9ECEF] my-4 shadow-sm"
    >
      <div className="w-12 h-12 rounded-2xl bg-[#F1F3F5] flex items-center justify-center mb-3 text-[#636E72]">
        <SearchX className="w-6 h-6" />
      </div>
      <h3 className="text-base font-black text-[#1E272E] mb-1">
        {[
          before,
          <span key="query" className="text-[#E2B657]">
            {quoted}
          </span>,
          after
        ]}
      </h3>
      <p className="text-xs text-[#636E72] max-w-xs mb-5 leading-relaxed">{t('shell.state.noResultsHint')}</p>
      <div className="flex items-center gap-2">
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="px-4 py-2 bg-[#F1F3F5] hover:bg-[#E9ECEF] text-[#2D3436] rounded-full text-xs font-bold transition-colors"
          >
            {t('shell.state.resetSearch')}
          </button>
        )}
        {onDirectAdd && (
          <button
            id="direct-add-from-search-btn"
            type="button"
            onClick={onDirectAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#E2B657] hover:bg-[#C9A24A] text-white rounded-full text-xs font-bold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('shell.state.directAdd', { query })}</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({ message, onRetry }) => {
  const { t } = useTranslation();
  return (
    <div
      id="error-state-view"
      className="flex flex-col items-center justify-center py-12 px-6 text-center bg-white rounded-2xl border border-[#EB4D4B]/30 my-4 shadow-sm"
    >
      <div className="w-12 h-12 rounded-2xl bg-[#FEEBEC] flex items-center justify-center mb-3 text-[#EB4D4B]">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <h3 className="text-base font-black text-[#1E272E] mb-1">{t('shell.state.loadFailedTitle')}</h3>
      <p className="text-xs text-[#EB4D4B] max-w-xs mb-5 leading-relaxed">
        {message ?? t('shell.state.temporaryError')}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#EB4D4B] hover:bg-[#d63b39] text-white rounded-full text-xs font-bold shadow-xs transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t('shell.state.retry')}</span>
        </button>
      )}
    </div>
  );
};
