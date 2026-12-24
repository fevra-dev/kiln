/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BurnPage } from '@/components/burn/BurnPage';
import { savePendingBurn } from '@/lib/pending-burn';
import type { BurnView } from '@/lib/send-burn';
import { INSCRIPTION } from '../helpers';

const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const ROUTER_STATE = { __NA: true, tree: 'kept' };

let mockSetView: (view: BurnView | null) => void;

jest.mock('@solana/wallet-adapter-react', () => ({ useWallet: () => ({ publicKey: {} }) }));
jest.mock('@/lib/burn-tx-check', () => ({}));
jest.mock('@/components/wallet/WalletRow', () => ({ WalletRow: () => null }));
jest.mock('@/lib/hooks/useInscriptionPreflight', () => ({
  useInscriptionPreflight: () => ({ state: 'loading', result: null }),
}));
jest.mock('@/components/wizard/Step3Preview', () => ({
  Step3Preview: ({ onComplete }: { onComplete: (accepted: object) => void }) => (
    <button onClick={() => onComplete({})}>proceed</button>
  ),
}));
jest.mock('@/components/wizard/Step4Execute', () => ({
  Step4Execute: ({ onView, pending }: { onView: typeof mockSetView; pending: unknown }) => {
    mockSetView = onView;
    return <p id="burning">{pending ? 'pending' : 'new'}</p>;
  },
}));

let container: HTMLElement;
let root: Root;

async function openPage() {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => root.render(<BurnPage />));
}

async function closePage() {
  await act(async () => root.unmount());
  container.remove();
}

const field = (id: string) => container.querySelector<HTMLInputElement>(`#${id}`);
const currentStep = () => container.querySelector('[aria-current="step"]')?.textContent;

async function type(id: string, text: string) {
  await act(async () => {
    const input = field(id);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function press(name: string) {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!button) throw new Error(`no button "${name}"`);
  await act(async () => button.click());
}

async function travel(delta: number) {
  await act(async () => {
    const arrived = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
    window.history.go(delta);
    await arrived;
  });
}

async function goToReview() {
  await type('mint', MINT);
  await type('inscriptionId', INSCRIPTION);
  await press('Review');
}

async function goToBurn(view: BurnView | null) {
  await goToReview();
  await press('proceed');
  mockSetView(view);
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  sessionStorage.clear();
  window.history.pushState(ROUTER_STATE, '', '/teleburn');
  await openPage();
});
afterEach(closePage);

it('opens on an empty Choose, whatever its address says', async () => {
  await closePage();
  window.history.pushState(ROUTER_STATE, '', `/teleburn?mint=${MINT}&inscriptionId=${INSCRIPTION}`);
  await openPage();
  expect(currentStep()).toBe('Choose');
  expect(field('mint')?.value).toBe('');
  expect(field('inscriptionId')?.value).toBe('');
});

it('does not go on while something is missing', async () => {
  await type('mint', MINT);
  await press('Review');
  expect(currentStep()).toBe('Choose');
  expect(container.textContent).toContain('Add the inscription ID');
});

it('keeps both texts and moves focus to the heading on Back', async () => {
  await goToReview();
  expect(currentStep()).toBe('Review');
  expect(document.activeElement?.tagName).toBe('H1');

  await travel(-1);
  expect(currentStep()).toBe('Choose');
  expect(field('mint')?.value).toBe(MINT);
  expect(field('inscriptionId')?.value).toBe(INSCRIPTION);
  expect(document.activeElement?.tagName).toBe('H1');
});

it("keeps the router's own state in every history entry", async () => {
  expect(window.history.state).toEqual({ ...ROUTER_STATE, step: 'choose' });
  await goToReview();
  expect(window.history.state).toEqual({ ...ROUTER_STATE, step: 'review' });
});

it.each(['waiting', 'sending', 'unanswered'] as const)(
  'stays on Burn while the burn is %s, however often Back is pressed',
  async (view) => {
    await goToBurn(view);
    for (let i = 0; i < 4; i++) {
      await travel(-1);
      expect(currentStep()).toBe('Burn');
    }
  },
);

it.each([null, 'not-sent', 'wallet-changed', 'failed'] as const)(
  'goes from Burn (%s) back to Review, then to Choose',
  async (view) => {
    await goToBurn(view);
    await travel(-1);
    expect(currentStep()).toBe('Review');
    await travel(-1);
    expect(currentStep()).toBe('Choose');
    expect(field('mint')?.value).toBe(MINT);
  },
);

it('never opens Burn from the Forward button', async () => {
  await goToBurn('not-sent');
  await travel(-1);
  await travel(1);
  expect(currentStep()).toBe('Review');
});

it('goes from a confirmed burn back to an empty Choose', async () => {
  await goToBurn('confirmed');
  await travel(-1);
  expect(currentStep()).toBe('Choose');
  expect(field('mint')?.value).toBe('');
  expect(field('inscriptionId')?.value).toBe('');
});

it('opens on Burn when a sent burn has no answer yet', async () => {
  await closePage();
  savePendingBurn({
    signature: '1'.repeat(64),
    mint: MINT,
    inscriptionId: INSCRIPTION,
    name: null,
    sentAt: 1,
  });
  await openPage();
  expect(currentStep()).toBe('Burn');
  expect(container.querySelector('#burning')?.textContent).toBe('pending');

  mockSetView('failed');
  await travel(-1);
  expect(currentStep()).toBe('Review');
  await travel(-1);
  expect(field('mint')?.value).toBe(MINT);
});
