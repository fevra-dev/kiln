import { BURN_MS, cellAt, reachedAtMs } from '@/lib/kiln/burn-through';
import { createFire } from '@/lib/kiln/fire';
import { clamp, hash } from '@/lib/kiln/noise';
import {
  type CanvasSize,
  createFlamePainter,
  createSurface,
  FLAME_COLOURS,
  type Scene,
} from './canvas';

export const PLATE_HEIGHT = 48;
export const FLAME_ROOM = 120;
const CELL_WIDTH = 8;
const CELL_HEIGHT = 12;
const PLATE_ROWS = PLATE_HEIGHT / CELL_HEIGHT;
const ROWS = (FLAME_ROOM + PLATE_HEIGHT) / CELL_HEIGHT;

const FLARE_COLUMNS = 4;
const SMOKE_MS = 1_200;
const SMOKE_STEPS = 34;
const SMOKE_CHARACTERS = "'`,.~";
const ASH_CHARACTERS = '@%#*+;:.';
const FIRE = '#ff2a1a';
const SMOKE = '#767676';
const COLD_ASH = '#8a7a74';

export interface Moment {
  /** How strongly the edge burns, 0 to 1. */
  level: number;
  motion: 'steady' | 'catching' | 'burning-away' | 'going-out';
  since: number;
  /** Where the button was pressed, from 0 at its left end to 1. */
  pressedAt: number;
}

export function createButtonScene(
  g: CanvasRenderingContext2D,
  size: CanvasSize,
  text: string,
  now: () => Moment,
): Scene {
  const px = size.height / (FLAME_ROOM + PLATE_HEIGHT);
  const plateTop = FLAME_ROOM * px;
  const plateHeight = PLATE_HEIGHT * px;
  const cols = Math.round(size.width / px / CELL_WIDTH);
  const plate = { cols, rows: PLATE_ROWS };
  const cellWidth = size.width / cols;
  const cellHeight = CELL_HEIGHT * px;
  const font = (pixels: number) => `700 ${pixels * px}px ${size.fontFamily}`;

  let level = 0;
  let time = 0;
  let smoke: { x: number; y: number; age: number; character: string }[] = [];
  let settledSince: number | null = null;
  const elapsedMs = () => {
    const { since } = now();
    return since === settledSince ? Number.POSITIVE_INFINITY : performance.now() - since;
  };

  const levelAt = (x: number) => {
    const { motion, pressedAt } = now();
    if (motion !== 'catching') return level;
    const seconds = elapsedMs() / 1000;
    const distance = Math.abs(x - pressedAt * (cols - 1));
    const spread = level * clamp(1.15 - distance / (6 + seconds * 14));
    const flare = clamp(1.4 - seconds) * clamp(1.6 - distance / FLARE_COLUMNS);
    return Math.max(spread, flare);
  };

  const grid = { cols, rows: ROWS, cellWidth, cellHeight, top: 0 };
  const fire = createFire(grid, {
    kind: 'button',
    plate,
    level: levelAt,
    burningForMs: () => (now().motion === 'burning-away' ? elapsedMs() : null),
  });
  const paintFlames = createFlamePainter(g, grid, size.fontFamily);

  const oldPlate = createSurface(size.width, Math.ceil(plateHeight));
  oldPlate.context.fillStyle = FIRE;
  oldPlate.context.fillRect(0, 0, size.width, plateHeight);
  oldPlate.context.font = font(16);
  oldPlate.context.fillStyle = '#000000';
  oldPlate.context.textAlign = 'center';
  oldPlate.context.textBaseline = 'alphabetic';
  const letterWidth = oldPlate.context.measureText('0').width;
  const baseline = Math.ceil(plateHeight / 2 + 5.5 * px);
  oldPlate.context.fillText(text, size.width / 2, baseline);

  const eachPlateCell = (
    elapsed: number,
    state: ReturnType<typeof cellAt>,
    paint: (left: number, top: number, width: number, height: number) => void,
  ) => {
    for (let y = 0; y < PLATE_ROWS; y++) {
      const top = Math.round(y * cellHeight);
      const height = Math.round((y + 1) * cellHeight) - top;
      for (let x = 0; x < cols; x++) {
        if (cellAt(x, y, plate, elapsed) !== state) continue;
        const left = Math.round(x * cellWidth);
        paint(left, top, Math.round((x + 1) * cellWidth) - left, height);
      }
    }
  };

  const drawAsh = (elapsed: number) => {
    const from = (size.width - text.length * letterWidth) / 2;
    g.textAlign = 'left';
    [...text].forEach((letter, i) => {
      const x = from + i * letterWidth;
      const col = Math.floor((x + letterWidth / 2) / cellWidth);
      const seconds = (elapsed - reachedAtMs(col, 1, plate)) / 1000;
      const age = seconds / (0.75 + 0.5 * hash(i, 3));
      if (age <= 0 || age >= 1) return;
      const drift = Math.sin(seconds * 5 + i * 2) * 5 + (hash(i, 5) - 0.5) * 18;
      const flake = age < 0.12 ? letter : ASH_CHARACTERS.charAt(Math.floor(age * 8));
      g.globalAlpha = 1 - age * age;
      g.font = font(16 * (1.5 - age * 0.6));
      g.fillStyle = (age < 0.6 && FLAME_COLOURS[6 - Math.floor(age * 7)]) || COLD_ASH;
      g.fillText(
        flake,
        x + drift * age * px,
        plateTop + baseline - age * (56 + hash(i, 4) * 40) * px,
      );
    });
    g.globalAlpha = 1;
  };

  const drawSmoke = () => {
    g.textAlign = 'left';
    g.font = font(13);
    g.fillStyle = SMOKE;
    for (const { x, y, age, character } of smoke) {
      g.globalAlpha = 1 - age / SMOKE_STEPS;
      g.fillText(character, x * px, y * px);
    }
    g.globalAlpha = 1;
  };

  const stepSmoke = () => {
    if (now().motion === 'going-out' && elapsedMs() < SMOKE_MS && time % 2) {
      smoke.push({
        x: 20 + Math.random() * (size.width / px - 40),
        y: FLAME_ROOM - 4,
        age: 0,
        character: SMOKE_CHARACTERS.charAt(Math.floor(Math.random() * SMOKE_CHARACTERS.length)),
      });
    }
    for (const puff of smoke) {
      puff.y -= 1.6;
      puff.x += Math.sin((puff.y + puff.x) * 0.05) * 0.8;
      puff.age++;
    }
    smoke = smoke.filter(({ age }) => age < SMOKE_STEPS);
  };

  return {
    settle() {
      settledSince = now().since;
      level = now().level;
      smoke = [];
    },
    step() {
      time++;
      const target = now().level;
      level += (target - level) * (target > 0 ? 0.06 : 0.2);
      fire.step();
      stepSmoke();
    },
    draw() {
      g.clearRect(0, 0, size.width, size.height);
      const burnsAway = now().motion === 'burning-away';
      const elapsed = elapsedMs();
      if (burnsAway) {
        g.fillStyle = '#000000';
        eachPlateCell(elapsed, 'burning', (left, top, width, height) =>
          g.fillRect(left, plateTop + top, width, height),
        );
      }
      paintFlames(fire.heat, (heat) => heat * 7);
      if (burnsAway) {
        eachPlateCell(elapsed, 'whole', (left, top, width, height) =>
          g.drawImage(
            oldPlate.canvas,
            left,
            top,
            width,
            height,
            left,
            plateTop + top,
            width,
            height,
          ),
        );
        if (elapsed < 2 * BURN_MS) drawAsh(elapsed);
      } else {
        g.clearRect(0, plateTop, size.width, plateHeight);
      }
      drawSmoke();
    },
  };
}
