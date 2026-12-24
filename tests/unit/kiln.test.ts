import { BURN_MS, cellAt } from '@/lib/kiln/burn-through';
import { createFire } from '@/lib/kiln/fire';
import { type KilnLayout, layoutKiln, WORD } from '@/lib/kiln/geometry';

const WIDTHS = [280, 320, 360, 390, 430, 560, 700, 768, 900, 1024, 1210, 1280, 1440, 1920, 2560];
const HEIGHTS = [220, 300, 380, 460, 560, 700, 900];
const sizes = WIDTHS.flatMap((w) =>
  HEIGHTS.flatMap((h) => [1, 2].map((d) => [w * d, h * d, d] as const)),
);

const shareOfOpening = (k: KilnLayout) => (27 * k.scale * k.cellWidth) / (2 * k.opening.radius);

function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('layoutKiln', () => {
  it('spells KILN in 5 rows of 27 cells', () => {
    expect(WORD.map((row) => row.length)).toEqual([27, 27, 27, 27, 27]);
  });

  it.each(sizes)('keeps KILN inside the opening at %i x %i @%i', (w, h, d) => {
    const k = layoutKiln(w, h, d);
    const { cx, floor, radius, height } = k.opening;
    const spring = floor - height + radius;
    const left = k.wordX * k.cellWidth;
    const right = left + 27 * k.scale * k.cellWidth;
    const topEdge = k.top + k.wordY * k.cellHeight;
    const rise = Math.max(0, spring - topEdge);
    const halfOpeningAtTop = Math.sqrt(Math.max(0, radius ** 2 - rise ** 2));
    expect(Number.isInteger(k.wordX)).toBe(true);
    expect(Math.abs((left + right) / 2 - cx)).toBeLessThanOrEqual(1);
    expect((right - left) / 2).toBeLessThan(halfOpeningAtTop);
    expect(topEdge).toBeGreaterThan(floor - height);
  });

  it('fills about 76% of the opening in the operator’s window', () => {
    const share = shareOfOpening(layoutKiln(1210 * 2, 420 * 2, 2));
    expect(share).toBeGreaterThan(0.7);
    expect(share).toBeLessThan(0.82);
  });

  it('fills about 87% on a phone', () => {
    const share = shareOfOpening(layoutKiln(390 * 2, 420 * 2, 2));
    expect(share).toBeGreaterThan(0.8);
    expect(share).toBeLessThan(0.92);
  });
});

describe('createFire', () => {
  // Two rows of heat stand behind each row of characters.
  function heatOfWordAndAbove(k: KilnLayout) {
    const fire = createFire(k, { kind: 'word', layout: k }, seededRandom(7));
    for (let i = 0; i < 140; i++) fire.step();
    const word: number[] = [];
    const above: number[] = [];
    const openingTop = (k.opening.floor - k.opening.height - k.top) / k.cellHeight;
    for (let y = 0; y < k.rows; y++) {
      for (let x = 0; x < k.cols; x++) {
        const heat = fire.heat[y * 2 * k.cols + x] ?? NaN;
        const row = Math.floor((y - k.wordY) / k.scale);
        const cell = Math.floor((x - k.wordX) / k.scale);
        if (WORD[row]?.[cell] === '#') word.push(heat);
        if (y + 1 < openingTop) above.push(heat);
      }
    }
    return { word, above };
  }

  it('is hot at the word and cold above the opening after 140 steps', () => {
    const { word, above } = heatOfWordAndAbove(layoutKiln(1210 * 2, 420 * 2, 2));
    expect(word.length).toBeGreaterThan(0);
    expect(above.length).toBeGreaterThan(0);
    expect(mean(word)).toBeGreaterThan(0.8);
    expect(mean(above)).toBeLessThan(0.1);
  });

  const hearthHeat = (level: number) => {
    const fire = createFire(
      { cols: 8, rows: 5 },
      { kind: 'hearth', level: () => level },
      seededRandom(7),
    );
    for (let i = 0; i < 140; i++) fire.step();
    return Math.max(...fire.heat);
  };

  it('a hearth at level 0 has no heat after 140 steps', () => {
    expect(hearthHeat(0)).toBe(0);
  });

  it('a hearth at level 1 burns', () => {
    expect(hearthHeat(1)).toBeGreaterThan(0.5);
  });

  const COLS = 41;
  const ROWS_ABOVE = 10;
  const PLATE = { cols: COLS, rows: 4 };

  function buttonHeat(level: number, burningForMs: number | null) {
    const fire = createFire(
      { cols: COLS, rows: ROWS_ABOVE + PLATE.rows },
      { kind: 'button', plate: PLATE, level: () => level, burningForMs: () => burningForMs },
      seededRandom(7),
    );
    for (let i = 0; i < 140; i++) fire.step();
    const plateFrom = ROWS_ABOVE * 2 * COLS;
    const inPlate = (from: number, to: number) => {
      const cells: number[] = [];
      for (let y = 0; y < PLATE.rows * 2; y++) {
        for (let x = from; x < to; x++) cells.push(fire.heat[plateFrom + y * COLS + x] ?? NaN);
      }
      return Math.max(...cells);
    };
    return { above: Math.max(...fire.heat.slice(0, plateFrom)), inPlate };
  }

  it('a button without embers is cold', () => {
    expect(buttonHeat(0, null).above).toBe(0);
  });

  it('a waiting button burns above its edge', () => {
    expect(buttonHeat(1, null).above).toBeGreaterThan(0.5);
  });

  it('a button that burns away is alight at its ends before its middle', () => {
    const { inPlate } = buttonHeat(0, 300);
    expect(inPlate(0, 4)).toBeGreaterThan(0.5);
    expect(inPlate(COLS - 4, COLS)).toBeGreaterThan(0.5);
    expect(inPlate(18, 23)).toBe(0);
  });

  it('a button that burned away is cold', () => {
    const { above, inPlate } = buttonHeat(0, Number.POSITIVE_INFINITY);
    expect(above).toBe(0);
    expect(inPlate(0, COLS)).toBe(0);
  });
});

describe('cellAt', () => {
  const ORDER = ['whole', 'burning', 'gone'];

  describe.each([20, 36, 41])('on a button %i cells wide', (cols) => {
    const size = { cols, rows: 4 };
    const cells = Array.from({ length: cols * size.rows }, (_, i) => ({
      x: i % cols,
      y: Math.floor(i / cols),
    }));
    const goneAfter = (x: number, y: number) => {
      for (let ms = 0; ms <= BURN_MS; ms += 10) {
        if (cellAt(x, y, size, ms) === 'gone') return ms;
      }
      return Number.POSITIVE_INFINITY;
    };

    it('is whole at the start and gone at the end', () => {
      expect(new Set(cells.map(({ x, y }) => cellAt(x, y, size, 0)))).toEqual(new Set(['whole']));
      expect(new Set(cells.map(({ x, y }) => cellAt(x, y, size, BURN_MS)))).toEqual(
        new Set(['gone']),
      );
    });

    it('burns every cell, and no cell goes backwards', () => {
      for (const { x, y } of cells) {
        const seen: number[] = [];
        for (let ms = 0; ms <= BURN_MS; ms += 10) {
          seen.push(ORDER.indexOf(cellAt(x, y, size, ms)));
        }
        expect(seen).toEqual([...seen].sort());
        expect(new Set(seen)).toEqual(new Set([0, 1, 2]));
      }
    });

    it('loses both outer columns before the middle', () => {
      const rows = [0, 1, 2, 3];
      const middle = Math.min(...rows.map((y) => goneAfter(Math.floor(cols / 2), y)));
      for (const x of [0, cols - 1]) {
        expect(Math.max(...rows.map((y) => goneAfter(x, y)))).toBeLessThan(middle);
      }
    });
  });
});
