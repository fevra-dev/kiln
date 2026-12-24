/** @jest-environment jsdom */
import { act, type ComponentProps, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BurnButton, type ButtonState } from '@/components/kiln/BurnButton';
import { Working } from '@/components/kiln/Working';

const ADDRESS = '98HSabcdefghijkmnopqrstuvwxyzABCDEFGHJK2cQFg';
const BURN_AWAY_MS = 2000;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  setReducedMotion(false);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function setReducedMotion(matches: boolean) {
  window.matchMedia = ((query: string) => ({ matches, media: query })) as typeof window.matchMedia;
}

const show = (node: ReactNode) => act(() => root.render(node));
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe('BurnButton where the canvas cannot draw', () => {
  const onPress = jest.fn();
  const onBurnedAway = jest.fn();

  beforeEach(() => {
    onPress.mockReset();
    onBurnedAway.mockReset();
  });

  function showButton(props: Partial<ComponentProps<typeof BurnButton>> & { state: ButtonState }) {
    show(<BurnButton address={ADDRESS} onPress={onPress} onBurnedAway={onBurnedAway} {...props} />);
    const button = container.querySelector('button');
    if (!button) throw new Error('no button');
    return button;
  }

  const WORDS: [ButtonState, string][] = [
    ['ready', 'Burn this NFT'],
    ['wallet', '98HSabcd…HJK2cQFg'],
    ['sent', '98HSabcd…HJK2cQFg'],
    ['unanswered', '98HSabcd…HJK2cQFg'],
    ['burned', 'Your NFT is burned.'],
    ['not-burned', 'Not burned'],
  ];

  it.each(WORDS)('in state %s it reads "%s"', (state, words) => {
    expect(showButton({ state }).textContent).toBe(words);
  });

  it('can be pressed when ready', () => {
    const button = showButton({ state: 'ready' });
    act(() => button.click());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
  });

  it.each(WORDS.map(([state]) => state).filter((state) => state !== 'ready'))(
    'cannot be pressed in state %s',
    (state) => {
      const button = showButton({ state });
      act(() => button.click());
      expect(onPress).not.toHaveBeenCalled();
      expect(button.getAttribute('aria-disabled')).toBe('true');
    },
  );

  it('cannot be pressed while something is missing, and says what', () => {
    const button = showButton({ state: 'ready', missing: 'Tick the box first.' });
    act(() => button.click());
    expect(onPress).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const described = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(described?.textContent).toBe('Tick the box first.');
  });

  it('keeps keyboard focus from the press to the end', () => {
    const button = showButton({ state: 'ready' });
    button.focus();
    for (const [state] of WORDS) showButton({ state });
    expect(document.activeElement).toBe(button);
  });

  it('says once that it burned away, after 2 seconds', () => {
    showButton({ state: 'sent' });
    showButton({ state: 'burned' });
    wait(BURN_AWAY_MS - 1);
    expect(onBurnedAway).not.toHaveBeenCalled();
    wait(1);
    expect(onBurnedAway).toHaveBeenCalledTimes(1);
    showButton({ state: 'burned', onBurnedAway: () => onBurnedAway() });
    wait(10 * BURN_AWAY_MS);
    expect(onBurnedAway).toHaveBeenCalledTimes(1);
  });

  it('calls the newest onBurnedAway, and a new one does not start the wait again', () => {
    const newest = jest.fn();
    showButton({ state: 'burned' });
    wait(BURN_AWAY_MS - 1);
    showButton({ state: 'burned', onBurnedAway: newest });
    wait(1);
    expect(newest).toHaveBeenCalledTimes(1);
    expect(onBurnedAway).not.toHaveBeenCalled();
  });

  it('does not make people wait for a motion they turned off', () => {
    setReducedMotion(true);
    showButton({ state: 'burned' });
    wait(0);
    expect(onBurnedAway).toHaveBeenCalledTimes(1);
  });

  it.each(WORDS.map(([state]) => state).filter((state) => state !== 'burned'))(
    'never says it burned away in state %s',
    (state) => {
      showButton({ state });
      wait(10 * BURN_AWAY_MS);
      expect(onBurnedAway).not.toHaveBeenCalled();
    },
  );
});

describe('Working', () => {
  const SENTENCE = 'Testing the burn on Solana…';
  const status = () => container.querySelector('[role="status"]');
  const kiln = () => container.querySelector('canvas');

  it('says at once what is happening', () => {
    show(<Working>{SENTENCE}</Working>);
    expect(status()?.textContent).toBe(SENTENCE);
  });

  it('shows the kiln after 400 ms and not after 399', () => {
    show(<Working>{SENTENCE}</Working>);
    wait(399);
    expect(kiln()).toBeNull();
    wait(1);
    expect(kiln()).not.toBeNull();
    expect(status()?.textContent).toBe(SENTENCE);
  });

  it('says that it is still working after 5 seconds, also when the sentence changed', () => {
    show(<Working>Something else…</Working>);
    wait(4999);
    show(<Working>{SENTENCE}</Working>);
    expect(status()?.textContent).toBe(SENTENCE);
    wait(1);
    expect(status()?.textContent).toBe(`Still working. ${SENTENCE}`);
  });

  it('keeps the space of the kiln free from the start', () => {
    const space = () => container.querySelector<HTMLElement>('[role="status"] > span')?.style;
    show(<Working>{SENTENCE}</Working>);
    expect([space()?.width, space()?.height]).toEqual(['89px', '72px']);
  });
});
