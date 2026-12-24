import { isWordCell, type KilnLayout } from './geometry';
import { noise } from './noise';

export type FireSource =
  | { kind: 'word'; layout: KilnLayout }
  | { kind: 'strip'; strength: () => number };

export interface Fire {
  /** Two rows of heat, 0 to 1, behind each row of characters. */
  heat: Float32Array;
  step(): void;
}

function wordSource(layout: KilnLayout) {
  const { cols, rows, opening } = layout;
  const burning: number[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (isWordCell(layout, x, y)) burning.push(y * 2 * cols + x, (y * 2 + 1) * cols + x);
    }
  }
  const embers: number[] = [];
  const emberRow = (rows * 2 - 2) * cols;
  for (let x = 0; x < cols; x++) {
    if (Math.abs(x + 0.5 - cols / 2) < opening.radius / layout.cellWidth) embers.push(emberRow + x);
  }
  const openingTop = (opening.floor - opening.height - layout.top) / layout.cellHeight;
  return {
    reach: (layout.wordY - openingTop) * 2 + 2,
    feed(heat: Float32Array) {
      for (const i of burning) heat[i] = 1;
      for (const i of embers) heat[i] = Math.max(heat[i] ?? 0, 0.8);
    },
  };
}

function stripSource(cols: number, rows: number, strength: () => number) {
  const lastRow = rows * 2 * cols;
  return {
    reach: rows * 2,
    feed(heat: Float32Array, time: number) {
      const level = strength();
      for (let x = 0; x < cols; x++)
        heat[lastRow + x] = level * (0.55 + 0.45 * noise(x * 0.2, time * 0.07));
    },
  };
}

export function createFire(
  size: { cols: number; rows: number },
  source: FireSource,
  random: () => number = Math.random,
): Fire {
  const { cols, rows } = size;
  const heatRows = rows * 2;
  const heat = new Float32Array(cols * (heatRows + 1));
  const { reach, feed } =
    source.kind === 'word' ? wordSource(source.layout) : stripSource(cols, rows, source.strength);
  const flameHeight = new Float32Array(cols);
  let time = 0;

  return {
    heat,
    step() {
      time++;
      feed(heat, time);
      for (let x = 0; x < cols; x++) {
        const draught =
          noise(x * 0.15 + 3, time * 0.03) * 0.75 + noise(x * 0.4, time * 0.05 + 9) * 0.25;
        flameHeight[x] = reach * (0.12 + 2.1 * draught * draught);
      }
      for (let y = 1; y <= heatRows; y++) {
        const rightToLeft = (y + time) & 1;
        for (let i = 0; i < cols; i++) {
          const x = rightToLeft ? cols - 1 - i : i;
          const roll = random();
          const to = x + (roll < 0.3 ? -1 : roll > 0.7 ? 1 : 0);
          if (to < 0 || to >= cols) continue;
          heat[(y - 1) * cols + to] = Math.max(
            0,
            (heat[y * cols + x] ?? 0) - (random() * 2) / (flameHeight[x] ?? 1),
          );
        }
      }
    },
  };
}
