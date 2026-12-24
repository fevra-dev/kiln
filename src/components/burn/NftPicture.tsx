'use client';

import { useEffect, useRef, useState } from 'react';
import { createQueue } from '@/lib/picture-queue';

/** Helius refuses many requests at once. */
const inQueue = createQueue(4);
const KEEPS_ITS_PLACE_MS = 10_000;
const NEAR_THE_SCREEN = '200px';

/** A fixed square, empty without a picture. Nothing may depend on what it shows (ADR-0020). */
export function NftPicture({ src, size }: { src: string | null; size: 64 | 96 }) {
  return (
    <span
      className="block flex-none border border-line"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {src && <QueuedImage key={src} src={src} />}
    </span>
  );
}

function QueuedImage({ src }: { src: string }) {
  const [state, setState] = useState<'waiting' | 'shown' | 'failed'>('waiting');
  const place = useRef<HTMLSpanElement>(null);
  const leaveQueue = useRef(() => {});

  useEffect(() => {
    let gone = false;
    const load = () =>
      new Promise<void>((resolve) => {
        if (gone) {
          resolve();
          return;
        }
        const timer = setTimeout(resolve, KEEPS_ITS_PLACE_MS);
        leaveQueue.current = () => {
          clearTimeout(timer);
          resolve();
        };
        setState('shown');
      });
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        observer.disconnect();
        void inQueue(load);
      },
      { rootMargin: NEAR_THE_SCREEN },
    );
    if (place.current) observer.observe(place.current);
    return () => {
      gone = true;
      observer.disconnect();
      leaveQueue.current();
    };
  }, []);

  return (
    <span ref={place} className="block h-full w-full">
      {state === 'shown' && (
        // eslint-disable-next-line @next/next/no-img-element -- ADR-0020: our server must not decode pictures
        <img
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          className="h-full w-full object-cover"
          onLoad={() => leaveQueue.current()}
          onError={() => {
            leaveQueue.current();
            setState('failed');
          }}
          src={src}
        />
      )}
    </span>
  );
}
