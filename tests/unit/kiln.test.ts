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

  const stripHeat = (strength: number) => {
    const fire = createFire(
      { cols: 80, rows: 3 },
      { kind: 'strip', strength: () => strength },
      seededRandom(7),
    );
    for (let i = 0; i < 140; i++) fire.step();
    return Math.max(...fire.heat);
  };

  it('a strip with strength 0 has no heat after 140 steps', () => {
    expect(stripHeat(0)).toBe(0);
  });

  it('a strip with strength 1 burns', () => {
    expect(stripHeat(1)).toBeGreaterThan(0.5);
  });
});
