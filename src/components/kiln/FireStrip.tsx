'use client';

import { useEffect, useRef } from 'react';
import { createFire } from '@/lib/kiln/fire';
import { CELL_ASPECT } from '@/lib/kiln/geometry';
import { animateCanvas, type CanvasSize, createFlamePainter, type Scene } from './canvas';

const ROWS = 3;
const FADE = 0.08;

function createStripScene(
  g: CanvasRenderingContext2D,
  size: CanvasSize,
  isLit: () => boolean,
): Scene {
  const cellHeight = size.height / ROWS;
  const cols = Math.max(1, Math.round((size.width / cellHeight) * CELL_ASPECT));
  const grid = { cols, rows: ROWS, cellWidth: size.width / cols, cellHeight, top: 0 };
  let strength = 0;
  const fire = createFire(grid, { kind: 'strip', strength: () => strength });
  const paintFlames = createFlamePainter(g, grid, size.fontFamily);

  return {
    settle() {
      strength = isLit() ? 1 : 0;
    },
    step() {
      strength += ((isLit() ? 1 : 0) - strength) * FADE;
      fire.step();
    },
    draw() {
      g.clearRect(0, 0, size.width, size.height);
      paintFlames(fire.heat, (heat) => heat * 7);
    },
  };
}

export function FireStrip({ lit }: { lit: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const isLit = useRef(lit);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const animation = animateCanvas(canvas, (size) =>
      createStripScene(g, size, () => isLit.current),
    );
    refresh.current = animation.refresh;
    return animation.stop;
  }, []);

  useEffect(() => {
    isLit.current = lit;
    refresh.current();
  }, [lit]);

  return (
    <div aria-hidden="true" className="relative h-6">
      <canvas ref={ref} className="absolute inset-0 block h-full w-full" />
    </div>
  );
}
