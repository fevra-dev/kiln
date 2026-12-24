'use client';

import { type MouseEvent, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { buttonClass, shapeClass, waitingClass } from '@/components/ui/Button';
import { shorten } from '@/components/ui/ShortId';
import { BURN_MS } from '@/lib/kiln/burn-through';
import { createButtonScene, FLAME_ROOM, type Moment, PLATE_HEIGHT } from './button-scene';
import { animateCanvas, prefersStillness } from './canvas';

export type ButtonState = 'ready' | 'wallet' | 'sent' | 'unanswered' | 'burned' | 'not-burned';

const FIRES: Record<ButtonState, Pick<Moment, 'level' | 'motion'>> = {
  ready: { level: 0.4, motion: 'steady' },
  wallet: { level: 0.7, motion: 'catching' },
  sent: { level: 1, motion: 'steady' },
  unanswered: { level: 0.35, motion: 'steady' },
  burned: { level: 0, motion: 'burning-away' },
  'not-burned': { level: 0, motion: 'going-out' },
};

const NO_FIRE = { level: 0, motion: 'steady' } as const;

const LABELS: Partial<Record<ButtonState, string>> = {
  ready: 'Burn this NFT',
  burned: 'Your NFT is burned.',
  'not-burned': 'Not burned',
};

const CLASSES: Partial<Record<ButtonState, string>> = {
  ready: buttonClass,
  burned: `${shapeClass} cursor-default`,
  'not-burned': waitingClass,
};
const underWayClass = `${shapeClass} cursor-default bg-fire text-ground`;

export function BurnButton({
  state,
  address,
  missing,
  onPress,
  onBurnedAway,
}: {
  state: ButtonState;
  address: string;
  /** What the user still has to do. While it is set, the button cannot be pressed. */
  missing?: string;
  onPress(): void;
  onBurnedAway(): void;
}) {
  const missingId = useId();
  const waitsForUser = state === 'ready' && Boolean(missing);
  const pressable = state === 'ready' && !missing;
  const shortAddress = shorten(address);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moment = useRef<Moment>({ ...NO_FIRE, since: 0, pressedAt: 0.5 });
  const refresh = useRef<() => void>(() => {});
  const burnedAway = useRef(onBurnedAway);

  useLayoutEffect(() => {
    const fire = waitsForUser ? NO_FIRE : FIRES[state];
    moment.current = { ...moment.current, ...fire, since: performance.now() };
    refresh.current();
  }, [state, waitsForUser]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const animation = animateCanvas(canvas, (size) =>
      createButtonScene(g, size, shortAddress, () => moment.current),
    );
    refresh.current = animation.refresh;
    return () => {
      refresh.current = () => {};
      animation.stop();
    };
  }, [shortAddress]);

  useEffect(() => {
    burnedAway.current = onBurnedAway;
  }, [onBurnedAway]);

  useEffect(() => {
    if (state !== 'burned') return;
    const timer = setTimeout(() => burnedAway.current(), prefersStillness() ? 0 : BURN_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const press = ({ detail, nativeEvent, currentTarget }: MouseEvent<HTMLButtonElement>) => {
    if (!pressable) return;
    const byPointer = detail > 0;
    moment.current.pressedAt = byPointer ? nativeEvent.offsetX / currentTarget.clientWidth : 0.5;
    onPress();
  };

  return (
    <div className="w-full max-w-[328px]">
      <div className="relative">
        <button
          type="button"
          onClick={press}
          aria-disabled={pressable ? undefined : true}
          aria-describedby={waitsForUser ? missingId : undefined}
          className={`w-full ${waitsForUser ? waitingClass : (CLASSES[state] ?? underWayClass)}`}
        >
          {LABELS[state] ?? shortAddress}
        </button>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 block w-full"
          style={{ height: FLAME_ROOM + PLATE_HEIGHT }}
        />
      </div>
      {waitsForUser && (
        <p id={missingId} className="mt-2 text-quiet">
          {missing}
        </p>
      )}
    </div>
  );
}
