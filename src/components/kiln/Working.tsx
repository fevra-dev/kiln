'use client';

import { useEffect, useState } from 'react';
import { smallKilnWidth } from '@/lib/kiln/geometry';
import { SmallKiln } from './SmallKiln';

const KILN_AFTER_MS = 400;
const LONG_AFTER_MS = 5_000;
const KILN_SIZE = 72;

export function Working({ children }: { children: string }) {
  const [wait, setWait] = useState<'short' | 'noticeable' | 'long'>('short');

  useEffect(() => {
    const timers = [
      setTimeout(() => setWait('noticeable'), KILN_AFTER_MS),
      setTimeout(() => setWait('long'), LONG_AFTER_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div role="status" className="flex items-center gap-4">
      <span
        className="block flex-none"
        style={{ width: smallKilnWidth(KILN_SIZE), height: KILN_SIZE }}
      >
        {wait !== 'short' && (
          <SmallKiln size={KILN_SIZE} level={wait === 'long' ? 'low' : 'full'} />
        )}
      </span>
      <span className="min-w-0">
        {wait === 'long' && 'Still working. '}
        {children}
      </span>
    </div>
  );
}
