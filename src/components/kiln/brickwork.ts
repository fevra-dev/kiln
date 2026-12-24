import type { KilnLayout } from '@/lib/kiln/geometry';
import { hash } from '@/lib/kiln/noise';
import { createSurface } from './canvas';

type Colour = readonly [number, number, number];
type Surface = CanvasRenderingContext2D;

const COLD = { ring: [58, 42, 37], body: [40, 30, 26] } as const;
const LIT = { ring: [196, 64, 30], body: [150, 44, 20] } as const;
const GLOW_LAYERS = 48;

function shade(colour: Colour, x: number, y: number): string {
  const brightness = 0.78 + 0.44 * hash(x, y);
  return `rgb(${colour.map((c) => Math.min(255, Math.floor(c * brightness))).join(',')})`;
}

export function traceOpening(g: Surface, { opening }: KilnLayout, margin = 0): void {
  const { cx, floor, height } = opening;
  const radius = opening.radius + margin;
  const spring = floor - height + opening.radius;
  g.moveTo(cx - radius, floor);
  g.lineTo(cx - radius, spring);
  g.arc(cx, spring, radius, Math.PI, 0);
  g.lineTo(cx + radius, floor);
  g.closePath();
}

function traceDome(g: Surface, { opening, dome }: KilnLayout): void {
  const { cx, floor, brick } = opening;
  const { half, top } = dome;
  const neck = half * 0.13;
  const lip = Math.max(2, top - brick * 1.7);
  const side = (from: number, to: number) => {
    for (let i = from; i <= to; i++) {
      const angle = Math.PI * (1 - i / 60);
      const x = Math.cos(angle) * half;
      if (Math.abs(x) < neck) continue;
      g.lineTo(cx + x, floor - Math.sin(angle) ** 0.82 * (floor - top));
    }
  };
  g.moveTo(cx - half, floor);
  side(0, 30);
  g.lineTo(cx - neck, top);
  g.lineTo(cx - neck, lip);
  g.lineTo(cx + neck, lip);
  g.lineTo(cx + neck, top);
  side(31, 60);
  g.lineTo(cx + half, floor);
  g.closePath();
}

function drawBody(g: Surface, layout: KilnLayout, colour: Colour, gap: number): void {
  const { width, height } = g.canvas;
  const { cx, floor, brick } = layout.opening;
  g.save();
  g.beginPath();
  traceDome(g, layout);
  traceOpening(g, layout, brick * 1.6);
  g.clip();
  g.beginPath();
  g.rect(0, 0, width, height);
  traceOpening(g, layout, brick + gap * 1.4);
  g.clip('evenodd');
  const brickHeight = brick * 0.52;
  const brickWidth = brickHeight * 2.5;
  for (let row = 0, y = floor - brickHeight; y > -brickHeight; row++, y -= brickHeight) {
    const shift = ((row & 1) * brickWidth) / 2 + (cx % brickWidth);
    for (let i = -1; i < width / brickWidth + 1; i++) {
      g.fillStyle = shade(colour, i, row + 50);
      g.fillRect(i * brickWidth + shift, y, brickWidth - gap, brickHeight - gap);
    }
  }
  g.restore();
}

function drawRingAndFloor(g: Surface, layout: KilnLayout, colour: Colour, gap: number): void {
  const { cx, floor, radius, height, brick } = layout.opening;
  const spring = floor - height + radius;
  const outer = radius + brick;

  const archLength = Math.PI * (radius + brick / 2);
  const stones = Math.max(9, Math.round(archLength / (brick * 0.72) / 2) * 2 + 1);
  const angle = Math.PI / stones;
  for (let i = 0; i < stones; i++) {
    const from = Math.PI + i * angle;
    const innerGap = gap / 2 / radius;
    const outerGap = gap / 2 / outer;
    g.fillStyle = shade(colour, i, 3);
    g.beginPath();
    g.arc(cx, spring, outer, from + outerGap, from + angle - outerGap);
    g.arc(cx, spring, radius, from + angle - innerGap, from + innerGap, true);
    g.closePath();
    g.fill();
  }

  const legs = Math.max(1, Math.round((floor - spring) / (brick * 0.72)));
  const legHeight = (floor - spring) / legs;
  for (let j = 0; j < legs; j++) {
    const y = spring + j * legHeight + gap / 2;
    g.fillStyle = shade(colour, j + 20, 0);
    g.fillRect(cx - outer, y, brick, legHeight - gap);
    g.fillStyle = shade(colour, j + 20, 1);
    g.fillRect(cx + radius, y, brick, legHeight - gap);
  }

  const { half } = layout.dome;
  const tiles = Math.max(5, Math.round((half * 2) / (brick * 1.35)));
  const tileWidth = (half * 2) / tiles;
  for (let i = 0; i < tiles; i++) {
    g.fillStyle = shade(colour, i, 40);
    g.fillRect(
      cx - half + i * tileWidth + gap / 2,
      floor + gap,
      tileWidth - gap,
      g.canvas.height - floor - gap,
    );
  }
}

function drawBricks(
  size: { width: number; height: number },
  layout: KilnLayout,
  colours: { ring: Colour; body: Colour },
) {
  const surface = createSurface(size.width, size.height);
  const gap = Math.max(1.5, layout.cellHeight * 0.13);
  drawBody(surface.context, layout, colours.body, gap);
  drawRingAndFloor(surface.context, layout, colours.ring, gap);
  return surface;
}

export function drawKiln(size: { width: number; height: number }, layout: KilnLayout) {
  const cold = drawBricks(size, layout, COLD);
  const lit = drawBricks(size, layout, LIT);
  const glow = createSurface(size.width, size.height);
  glow.context.strokeStyle = 'rgba(0,0,0,.034)';
  for (let k = 1; k <= GLOW_LAYERS; k++) {
    glow.context.lineWidth = layout.opening.brick * 3.6 * (k / GLOW_LAYERS) ** 1.4;
    glow.context.beginPath();
    traceOpening(glow.context, layout);
    glow.context.stroke();
  }
  lit.context.globalCompositeOperation = 'destination-in';
  lit.context.drawImage(glow.canvas, 0, 0);
  return { cold: cold.canvas, lit: lit.canvas };
}
