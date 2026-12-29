import { useEffect, useRef, useState } from 'react';
import { COUNT_UP_MS, countUpValue, prefersReducedMotion } from '../utils/countUp';

interface CountUpNumberProps {
  value: number;
  className?: string;
  id?: string;
  suffix?: string;
  format?: (value: number) => string;
}

/** Counts a real summary total. The last frame always equals `value`. */
export function CountUpNumber({ value, className, id, suffix = '', format }: CountUpNumberProps) {
  const reduced = prefersReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(value);
      return;
    }
    const from = shownRef.current;
    if (from === value) return;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const next = countUpValue(from, value, now - started, COUNT_UP_MS, false);
      setShown(next);
      if (next !== value) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [value]);

  const text = format ? format(shown) : `${shown}${suffix}`;
  return (
    <span id={id} className={className}>
      {text}
    </span>
  );
}
