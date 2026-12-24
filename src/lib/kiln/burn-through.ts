import { clamp, noise } from './noise';

export const BURN_MS = 2_000;
export const CELL_BURNS_MS = 360;
const UNEVENNESS = 0.28;

export type CellState = 'whole' | 'burning' | 'gone';

export interface Plate {
  cols: number;
  rows: number;
}

/** When the fire, which starts at both ends, reaches a cell. */
export function reachedAtMs(x: number, y: number, { cols }: Plate): number {
  const middle = (cols - 1) / 2;
  const fromEnd = clamp(Math.min(x, cols - 1 - x) / middle);
  const order = fromEnd * (1 - UNEVENNESS) + UNEVENNESS * noise(x * 0.4, y * 0.9 + 5);
  return order * (BURN_MS - CELL_BURNS_MS);
}

export function cellAt(x: number, y: number, size: Plate, elapsedMs: number): CellState {
  const burningForMs = elapsedMs - reachedAtMs(x, y, size);
  if (burningForMs <= 0) return 'whole';
  return burningForMs < CELL_BURNS_MS ? 'burning' : 'gone';
}
