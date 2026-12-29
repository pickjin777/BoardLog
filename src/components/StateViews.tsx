import type React from 'react';
import { useTranslation } from 'react-i18next';
import { PackageOpen, SearchX, AlertTriangle, Plus, RefreshCw } from 'lucide-react';
import { TabLoadingSkeleton } from './Skeletons';

interface LoadingStateProps {
  message?: string;
  tab?: 'home' | 'games' | 'plays' | 'mypage';
}

export const LoadingState: React.FC<LoadingStateProps> = ({ tab = 'home' }) => <TabLoadingSkeleton tab={tab} />;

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
    className="paper my-2 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#C6B48A] px-4 py-6 text-center"
  >
    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-[#C6B48A] bg-[#F6EBD4] text-[#5C4632]">
      {icon || <PackageOpen className="h-6 w-6 text-[#6B4423]" />}
    </div>
    <h3 className="mb-1 text-sm font-medium text-[#1C160E]">{title}</h3>
    <p id="empty-state-description" className="mb-3 max-w-xs text-xs leading-relaxed text-[#5C4632]">
      {description}
    </p>
    {actionText && onAction && (
      <button
        id="empty-state-action-btn"
        type="button"
        onClick={onAction}
        className="btn-gold inline-flex items-center gap-2 rounded-full px-5 text-xs"
      >
        <Plus className="h-4 w-4" strokeWidth={1.5} />
        <span>{actionText}</span>
      </button>
    )}
  </div>
);

interface FilterEmptyStateProps {
  id?: string;
  message: string;
  onReset: () => void;
  actionText?: string;
  onAction?: () => void;
}

export const FilterEmptyState: React.FC<FilterEmptyStateProps> = ({ id, message, onReset, actionText, onAction }) => {
  const { t } = useTranslation();
  return (
    <div
      id={id ?? 'filter-empty-view'}
      className="paper my-2 flex flex-col items-center justify-center rounded-2xl border border-[#C6B48A] px-4 py-6 text-center"
    >
      <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F6EBD4] text-[#5C4632]">
        <SearchX className="h-6 w-6" />
      </div>
      <p className="mb-3 max-w-xs text-sm leading-relaxed text-[#1C160E]">{message}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          id="filter-empty-reset-btn"
          type="button"
          onClick={onReset}
          className="btn-cream rounded-full px-4 text-xs"
        >
          {t('shell.state.resetFilters')}
        </button>
        {actionText && onAction && (
          <button
            id="filter-empty-action-btn"
            type="button"
            onClick={onAction}
            className="btn-gold inline-flex items-center gap-1.5 rounded-full px-4 text-xs"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>{actionText}</span>
          </button>
        )}
      </div>
    </div>
  );
};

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
      className="paper my-4 flex flex-col items-center justify-center rounded-2xl border border-[#C6B48A] px-6 py-8 text-center"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBD4] text-[#5C4632]">
        <SearchX className="h-6 w-6" />
      </div>
      <h3 className="mb-1 text-base font-medium text-[#1C160E]">
        {[
          before,
          <span key="query" className="text-[#6B4423]">
            {quoted}
          </span>,
          after
        ]}
      </h3>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {onReset && (
          <button type="button" onClick={onReset} className="btn-cream rounded-full px-4 text-xs">
            {t('shell.state.resetSearch')}
          </button>
        )}
        {onDirectAdd && (
          <button
            id="direct-add-from-search-btn"
            type="button"
            onClick={onDirectAdd}
            className="btn-gold inline-flex items-center gap-1.5 rounded-full px-4 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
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
      className="paper my-4 flex flex-col items-center justify-center rounded-2xl border border-[#C4453C]/40 px-6 py-8 text-center"
      role="alert"
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBD4] text-[#C4453C]">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h3 className="mb-1 text-base font-medium text-[#1C160E]">{t('shell.state.loadFailedTitle')}</h3>
      <p className="mb-5 max-w-xs text-xs leading-relaxed text-[#5C4632]">
        {message ?? t('shell.state.temporaryError')}
      </p>
      {onRetry && (
        <button
          id="error-state-retry-btn"
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#C4453C] px-4 text-xs font-medium text-[#F6EBD4]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t('shell.state.retry')}</span>
        </button>
      )}
    </div>
  );
};
