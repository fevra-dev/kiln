'use client';

import { type ReactNode, useState } from 'react';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { linkClass } from '@/components/ui/TextLink';
import type { Review } from '@/lib/hooks/useReview';
import type { Tick } from '@/lib/review-gate';
import { tickText } from '@/lib/review-text';

const MEMPOOL = 'MEMPOOL';

export function ReviewNotices({ review, ticks }: { review: Review; ticks: Tick[] }) {
  return ticks
    .filter((tick) => tick !== 'final')
    .map((tick) => {
      const { title, body } = tickText(tick, review.facts);
      return (
        <Notice key={tick} title={title}>
          {body.map((paragraph) => (
            <p key={paragraph} className="mb-2">
              {paragraph}
            </p>
          ))}
          {tick === 'mempool' ? (
            <MempoolField review={review} />
          ) : (
            <TickBox {...{ review, tick }} />
          )}
          {mayChange(tick, review) && (
            <button type="button" onClick={review.runAgain} className={linkClass}>
              Retry
            </button>
          )}
        </Notice>
      );
    });
}

/** True while asking Bitcoin again could make the notice go away. */
function mayChange(tick: Tick, { facts }: Review): boolean {
  const { result } = facts.bitcoin;
  if (tick === 'inscription-burned') return result?.exists === true && result.burned === null;
  return tick === 'bitcoin-unreachable' || tick === 'mempool' || tick === 'few-confirmations';
}

export function TickBox({ review, tick }: { review: Review; tick: Tick }): ReactNode {
  return (
    <label className="flex min-h-[48px] cursor-pointer items-center gap-4">
      <input
        type="checkbox"
        checked={review.accepted.has(tick)}
        onChange={(event) => review.accept(tick, event.target.checked)}
        className="h-6 w-6 flex-none cursor-pointer accent-fire"
      />
      <span>{tickText(tick, review.facts).confirm}</span>
    </label>
  );
}

function MempoolField({ review }: { review: Review }) {
  const [typed, setTyped] = useState(review.accepted.has('mempool') ? MEMPOOL : '');
  return (
    <Field
      id="mempool"
      label={tickText('mempool', review.facts).confirm}
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      value={typed}
      onChange={({ target }) => {
        setTyped(target.value);
        review.accept('mempool', target.value === MEMPOOL);
      }}
    />
  );
}
