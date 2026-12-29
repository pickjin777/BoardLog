import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useDialogA11y } from './useDialogA11y';

export interface FilterChoice {
  id: string;
  label: string;
}

export interface FilterGroup {
  id: string;
  label: string;
  value: string;
  choices: FilterChoice[];
}

interface FilterBottomSheetProps {
  open: boolean;
  title: string;
  groups: FilterGroup[];
  onClose: () => void;
  onApply: (next: Record<string, string>) => void;
  onReset: () => void;
}

export function FilterBottomSheet({ open, title, groups, onClose, onApply, onReset }: FilterBottomSheetProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const [draft, setDraft] = useState<Record<string, string>>({});
  useDialogA11y(open, onClose, dialogRef);

  useEffect(() => {
    if (!open) return;
    setDraft(Object.fromEntries(groupsRef.current.map((group) => [group.id, group.value])));
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-[#0E1628]/70"
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        id="filter-bottom-sheet"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-bottom-sheet-title"
        className="relative z-10 flex max-h-[min(85vh,640px)] w-full max-w-xl flex-col rounded-t-3xl bg-[#172033] text-[#F6EBD4] shadow-lg"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#2C3C56] px-4 py-3">
          <h2 id="filter-bottom-sheet-title" className="min-w-0 text-base font-medium">
            {title}
          </h2>
          <button
            id="filter-sheet-close-btn"
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-full p-2"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
          {groups.map((group) => (
            <fieldset key={group.id} className="min-w-0">
              <legend className="mb-2 text-xs text-[#E4D3B4]">{group.label}</legend>
              <div className="flex flex-wrap gap-1.5">
                {group.choices.map((choice) => {
                  const selected = (draft[group.id] ?? group.value) === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setDraft((current) => ({ ...current, [group.id]: choice.id }))}
                      className={`max-w-full shrink rounded-full px-4 text-xs ${selected ? 'chip-on' : 'chip-off'}`}
                    >
                      <span className="block truncate">{choice.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex gap-2 border-t border-[#2C3C56] px-4 py-3 pb-[calc(0.75rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]">
          <button
            id="filter-sheet-reset-btn"
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="btn-cream min-w-0 flex-1 rounded-full px-3 text-sm"
          >
            {t('shell.filters.reset')}
          </button>
          <button
            id="filter-sheet-apply-btn"
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="btn-gold min-w-0 flex-1 rounded-full px-3 text-sm"
          >
            {t('shell.filters.apply')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function QuickFilterRow({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <div id={id} className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
      {children}
    </div>
  );
}
