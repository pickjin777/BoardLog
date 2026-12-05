import type React from 'react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TreasureChest } from './TreasureChest';

const ENTER_MS = 2200;
const REDUCED_MS = 800;

export type TreasureMoment = 'enter' | 'acquire' | 'level';

/**
 * Lightweight entrance. CSS animates the SVG; nothing is fetched.
 * The veil does not take clicks, so the page underneath stays usable.
 * Escape and the skip button dismiss it. Reduced motion shows the open chest still.
 */
export const TreasureReveal: React.FC<{ kind: TreasureMoment; variant?: string; onDone: () => void }> = ({
  kind,
  variant,
  onDone
}) => {
  const { t } = useTranslation();
  const skipRef = useRef<HTMLButtonElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    skipRef.current?.focus();
    const finish = () => onDoneRef.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(finish, reduced ? REDUCED_MS : ENTER_MS);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [reduced]);

  const message = t(`shell.treasure.${kind}`);

  return (
    <div
      id="treasure-reveal"
      className="treasure-reveal is-open pointer-events-none fixed inset-0 z-[45] no-print"
      data-reduced={reduced ? 'true' : 'false'}
      data-kind={kind}
    >
      <div className="treasure-stage">
        <TreasureChest className="treasure-chest-svg" variant={variant} />
        {/* The picture is decorative. The skip button name carries the moment, because focus moves here. */}
        <p className="treasure-caption" aria-hidden="true">
          {message}
        </p>
        <button
          id="treasure-skip-btn"
          ref={skipRef}
          type="button"
          className="treasure-skip pointer-events-auto"
          aria-label={t('shell.treasure.skipAria', { message })}
          onClick={onDone}
        >
          {t('shell.treasure.skip')}
        </button>
      </div>
    </div>
  );
};
