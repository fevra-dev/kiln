'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { linkClass } from './TextLink';

const SHOWN_AT_EACH_END = 8;
const ANSWER_MS = 2000;

const COPY_LABEL = { idle: 'Copy', copied: 'Copied', refused: 'Could not copy' } as const;

export function shorten(value: string): string {
  if (value.length <= 2 * SHOWN_AT_EACH_END + 1) return value;
  return `${value.slice(0, SHOWN_AT_EACH_END)}…${value.slice(-SHOWN_AT_EACH_END)}`;
}

export function ShortId({
  value,
  full = false,
  children,
}: {
  value: string;
  full?: boolean;
  /** Stands beside Copy. */
  children?: ReactNode;
}) {
  const [answer, setAnswer] = useState<keyof typeof COPY_LABEL>('idle');

  useEffect(() => {
    if (answer === 'idle') return;
    const timer = setTimeout(() => setAnswer('idle'), ANSWER_MS);
    return () => clearTimeout(timer);
  }, [answer]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setAnswer('copied');
    } catch {
      setAnswer('refused');
    }
  };

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-4">
      <span title={value} className="min-w-0 break-all">
        {full ? value : shorten(value)}
      </span>
      <button type="button" onClick={copy} aria-live="polite" className={linkClass}>
        {COPY_LABEL[answer]}
      </button>
      {children}
    </span>
  );
}
