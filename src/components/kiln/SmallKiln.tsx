'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { createFire } from '@/lib/kiln/fire';
import { layoutSmallKiln, smallKilnWidth } from '@/lib/kiln/geometry';
import { noise } from '@/lib/kiln/noise';
import { drawKiln, traceOpening } from './brickwork';
import { animateCanvas, type CanvasSize, createFlamePainter, type Scene } from './canvas';

const LEVELS = { full: 1, low: 0.5 } as const;
type Level = keyof typeof LEVELS;

function createSmallKilnScene(
  g: CanvasRenderingContext2D,
  size: CanvasSize,
  target: () => number,
): Scene {
  const layout = layoutSmallKiln(size.width, size.height);
  const { cx, radius } = layout.opening;
  let level = 0;
  let time = 0;
  const fire = createFire(layout, { kind: 'hearth', level: () => level });
  const paintFlames = createFlamePainter(g, layout, size.fontFamily);
  const bricks = drawKiln(size, layout);

  return {
    settle() {
      level = target();
    },
    step() {
      time++;
      level += (target() - level) * 0.09;
      fire.step();
    },
    draw() {
      g.clearRect(0, 0, size.width, size.height);
      g.drawImage(bricks.cold, 0, 0);
      g.globalAlpha = level * (0.65 + 0.35 * noise(time * 0.12, 4));
      g.drawImage(bricks.lit, 0, 0);
      g.globalAlpha = 1;

      g.save();
      g.beginPath();
      traceOpening(g, layout);
      g.clip();
      g.translate(cx - radius, 0);
      paintFlames(fire.heat, (heat) => heat * 7);
      g.restore();
    },
  };
}

export function SmallKiln({ size, level }: { size: 72 | 112; level: Level }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef<number>(LEVELS[level]);
  const refresh = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    target.current = LEVELS[level];
    refresh.current();
  }, [level]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const animation = animateCanvas(canvas, (canvasSize) =>
      createSmallKilnScene(g, canvasSize, () => target.current),
    );
    refresh.current = animation.refresh;
    return () => {
      refresh.current = () => {};
      animation.stop();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block flex-none"
      style={{ width: smallKilnWidth(size), height: size }}
    />
  );
}
