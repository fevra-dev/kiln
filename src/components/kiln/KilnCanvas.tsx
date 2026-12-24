'use client';

import { useEffect, useRef, useState } from 'react';
import { createFire } from '@/lib/kiln/fire';
import { isWordCell, layoutKiln } from '@/lib/kiln/geometry';
import { noise } from '@/lib/kiln/noise';
import { drawKiln, traceOpening } from './brickwork';
import { animateCanvas, type CanvasSize, createFlamePainter, type Scene } from './canvas';

const WORD_COLOUR = '#ff2a1a';

function createKilnScene(g: CanvasRenderingContext2D, size: CanvasSize): Scene {
  const layout = layoutKiln(size.width, size.height, size.pixelRatio);
  const { cols, rows, cellWidth, cellHeight, top, wordY } = layout;
  const fire = createFire(layout, { kind: 'word', layout });
  const paintFlames = createFlamePainter(g, layout, size.fontFamily);
  const bricks = drawKiln(size, layout);
  let time = 0;

  return {
    startsBurning: true,
    step() {
      time++;
      fire.step();
    },
    draw() {
      g.clearRect(0, 0, size.width, size.height);
      g.drawImage(bricks.cold, 0, 0);
      g.globalAlpha = 0.5 + 0.5 * noise(time * 0.11, 4);
      g.drawImage(bricks.lit, 0, 0);
      g.globalAlpha = 1;

      g.save();
      g.beginPath();
      traceOpening(g, layout);
      g.clip();
      paintFlames(fire.heat, (heat, row) => (row >= wordY ? Math.min(1, heat * 2.4) : heat * 7));
      g.restore();

      g.fillStyle = WORD_COLOUR;
      for (let y = wordY; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (!isWordCell(layout, x, y)) continue;
          g.fillRect(
            Math.floor(x * cellWidth),
            Math.floor(top + y * cellHeight),
            Math.ceil(cellWidth) + 1,
            Math.ceil(cellHeight) + 1,
          );
        }
      }
    },
  };
}

export function KilnCanvas({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [canDraw, setCanDraw] = useState(true);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) {
      setCanDraw(false);
      return;
    }
    return animateCanvas(canvas, (size) => createKilnScene(g, size)).stop;
  }, []);

  if (!canDraw) return null;
  return (
    <div className={`relative ${className}`}>
      <canvas
        ref={ref}
        role="img"
        aria-label="KILN burning inside a brick kiln"
        className="absolute inset-0 block h-full w-full"
      />
    </div>
  );
}
