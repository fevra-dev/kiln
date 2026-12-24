import { clamp } from '@/lib/kiln/noise';

const MAX_PIXEL_RATIO = 2;
const FRAME_MS = 1000 / 22;
const WARM_UP_STEPS = 140;

export const FLAME_COLOURS = [
  '#4a0a04',
  '#7a0f05',
  '#ad1607',
  '#dc200c',
  '#ff3214',
  '#ff5c2e',
  '#ff8a55',
] as const;
const FLAME_CHARACTERS = '.:;!+*#%@';
const FAINTEST_HEAT = 0.1;

export interface CanvasSize {
  width: number;
  height: number;
  pixelRatio: number;
  fontFamily: string;
}

export interface Scene {
  step(): void;
  /** Skips any fading, so that a still picture shows the final state. */
  settle?(): void;
  /** Burns from the first frame. Without it the fire catches while people watch. */
  startsBurning?: true;
  draw(): void;
}

export interface FlameGrid {
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  top: number;
}

export function createSurface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available');
  return { canvas, context };
}

export function createFlamePainter(
  target: CanvasRenderingContext2D,
  grid: FlameGrid,
  fontFamily: string,
) {
  const { cols, rows, cellWidth, cellHeight, top } = grid;
  const width = Math.ceil(cellWidth);
  const height = Math.ceil(cellHeight);
  const sheet = createSurface(width * FLAME_CHARACTERS.length, height * FLAME_COLOURS.length);
  sheet.context.font = `700 ${cellHeight * 0.92}px ${fontFamily}`;
  sheet.context.textAlign = 'center';
  sheet.context.textBaseline = 'middle';
  FLAME_COLOURS.forEach((colour, row) => {
    sheet.context.fillStyle = colour;
    [...FLAME_CHARACTERS].forEach((character, i) => {
      sheet.context.fillText(character, (i + 0.5) * width, (row + 0.55) * height);
    });
  });

  return (heat: Float32Array, colourOf: (heat: number, row: number) => number) => {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const upper = heat[y * 2 * cols + x] ?? 0;
        const lower = heat[(y * 2 + 1) * cols + x] ?? 0;
        const value = (upper + lower) / 2;
        if (value < FAINTEST_HEAT) continue;
        const character = clamp(Math.floor(value * 9), 0, FLAME_CHARACTERS.length - 1);
        const colour = clamp(Math.floor(colourOf(value, y)), 0, FLAME_COLOURS.length - 1);
        target.drawImage(
          sheet.canvas,
          character * width,
          colour * height,
          width,
          height,
          x * cellWidth,
          top + y * cellHeight,
          width,
          height,
        );
      }
    }
  };
}

const STILLNESS = '(prefers-reduced-motion: reduce)';

export const prefersStillness = () => window.matchMedia(STILLNESS).matches;

/** Runs a scene on a canvas for as long as somebody can see it. */
export function animateCanvas(
  canvas: HTMLCanvasElement,
  createScene: (size: CanvasSize) => Scene,
): {
  /** Paints at once, so that a canvas never lags behind the page around it. */
  refresh(): void;
  stop(): void;
} {
  const reducedMotion = window.matchMedia(STILLNESS);
  const nextFont = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-jetbrains-mono')
    .trim();
  const fontFamily = [nextFont, 'Menlo', 'monospace'].filter(Boolean).join(', ');
  let scene: Scene | null = null;
  let onScreen = true;
  let stopped = false;
  let frame = 0;
  let lastFrameAt = 0;

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const elapsed = now - lastFrameAt;
    if (elapsed < FRAME_MS || !scene) return;
    lastFrameAt = now - (elapsed % FRAME_MS);
    scene.step();
    scene.draw();
  };

  const playOrPause = () => {
    cancelAnimationFrame(frame);
    if (stopped || document.hidden || !onScreen || reducedMotion.matches) return;
    frame = requestAnimationFrame(tick);
  };

  const settle = () => {
    if (!scene) return;
    scene.settle?.();
    for (let i = 0; i < WARM_UP_STEPS; i++) scene.step();
    scene.draw();
  };

  const refresh = () => {
    if (reducedMotion.matches) settle();
    else scene?.draw();
  };

  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    canvas.width = Math.round(clientWidth * pixelRatio);
    canvas.height = Math.round(clientHeight * pixelRatio);
    scene = createScene({ width: canvas.width, height: canvas.height, pixelRatio, fontFamily });
    if (scene.startsBurning) settle();
    else refresh();
  });
  const visibility = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
    playOrPause();
  });

  const start = () => {
    if (stopped) return;
    resize.observe(canvas);
    visibility.observe(canvas);
    document.addEventListener('visibilitychange', playOrPause);
    reducedMotion.addEventListener('change', playOrPause);
  };
  document.fonts.load(`700 16px ${fontFamily}`).then(start, start);

  return {
    refresh,
    stop: () => {
      stopped = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', playOrPause);
      reducedMotion.removeEventListener('change', playOrPause);
    },
  };
}
