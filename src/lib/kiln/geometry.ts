import { clamp } from './noise';

const LETTERS = [
  ['##  ##', '## ## ', '####  ', '## ## ', '##  ##'],
  ['##', '##', '##', '##', '##'],
  ['##    ', '##    ', '##    ', '##    ', '######'],
  ['##   ##', '###  ##', '## # ##', '##  ###', '##   ##'],
] as const;

export const WORD: readonly string[] = ([0, 1, 2, 3, 4] as const).map((row) =>
  LETTERS.map((letter) => letter[row]).join('  '),
);
const WORD_WIDTH = 27;
const WORD_HEIGHT = 5;

export const CELL_ASPECT = 1.85;
const BRICK = 2.1;
const PREFERRED_CELL = 9;

/** What the bricks need to know. */
export interface KilnShape {
  cellHeight: number;
  brickHeight: number;
  /** How far the fire lights the bricks around the opening. */
  glow: number;
  opening: { cx: number; floor: number; radius: number; height: number; brick: number };
  dome: { half: number; top: number };
}

export interface KilnLayout extends KilnShape {
  cols: number;
  rows: number;
  cellWidth: number;
  top: number;
  scale: number;
  wordX: number;
  wordY: number;
}

function openingFor(width: number, height: number, cellHeight: number) {
  const brick = BRICK * cellHeight;
  const floor = height - cellHeight;
  const half = Math.min(width / 2 - 2, 1.06 * floor);
  const radius = Math.min(half - 1.5 * brick, 0.72 * floor);
  return { brick, floor, half, radius };
}

export function layoutKiln(width: number, height: number, pixelRatio: number): KilnLayout {
  let cell = PREFERRED_CELL * pixelRatio;
  let scale = 2;
  // The bricks are sized in characters and the characters from the opening, so this settles by repetition.
  for (let round = 0; round < 8; round++) {
    const { floor, radius } = openingFor(width, height, cell * CELL_ASPECT);
    const span = 31 + 4.5 * clamp((radius / floor - 0.5) / 0.2);
    scale = Math.max(2, Math.round((2 * radius) / (PREFERRED_CELL * pixelRatio) / span));
    cell = (2 * radius) / (span * scale);
  }

  let cols = Math.round(width / cell);
  cols += (cols - WORD_WIDTH * scale) & 1;
  const cellWidth = width / cols;
  const cellHeight = cellWidth * CELL_ASPECT;
  const rows = Math.max(3, Math.floor(height / cellHeight));

  const { brick, floor, half, radius } = openingFor(width, height, cellHeight);
  const openingHeight = Math.min(0.8 * floor, 2.3 * radius);
  const openingTop = floor - openingHeight;
  const domeTop = Math.max(
    Math.min(0.13 * floor, openingTop - 1.3 * brick),
    openingTop - 3 * brick,
  );

  return {
    cols,
    rows,
    cellWidth,
    cellHeight,
    top: height - rows * cellHeight,
    brickHeight: brick * 0.52,
    glow: brick * 1.8,
    scale,
    wordX: (cols - WORD_WIDTH * scale) / 2,
    wordY: rows - 1 - WORD_HEIGHT * scale,
    opening: { cx: width / 2, floor, radius, height: openingHeight, brick },
    dome: { half, top: domeTop },
  };
}

export const smallKilnWidth = (size: number) => Math.round(size * 1.24);

/** The same kiln without the word, at a height of `size`. The grid covers the opening only. */
export function layoutSmallKiln(width: number, size: number) {
  const radius = size * 0.25;
  const floor = size * 0.93;
  const height = size * 0.5;
  const cell = size / 15;
  const cols = Math.round((2 * radius) / cell);
  const rows = Math.round(height / (cell * 1.5));
  return {
    cols,
    rows,
    cellWidth: (2 * radius) / cols,
    cellHeight: height / rows,
    top: floor - height,
    brickHeight: size * 0.075,
    glow: size * 0.8,
    opening: { cx: width / 2, floor, radius, height, brick: size * 0.1 },
    dome: { half: width / 2 - 1, top: size * 0.13 },
  };
}

export function isWordCell(layout: KilnLayout, x: number, y: number): boolean {
  const row = WORD[Math.floor((y - layout.wordY) / layout.scale)];
  return row?.[Math.floor((x - layout.wordX) / layout.scale)] === '#';
}
