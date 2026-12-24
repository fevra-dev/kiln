/** @jest-environment jsdom */
import bs58 from 'bs58';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BurnPage } from '@/components/burn/BurnPage';
import type { Confirmation } from '@/lib/confirm-signature';
import { readPendingBurn, savePendingBurn } from '@/lib/pending-burn';
import type { BurnOutcome, SendBurnArgs } from '@/lib/send-burn';
import { httpAnswer, INSCRIPTION } from '../helpers';

const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const WALLET = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
const REPORT = {
  mint: MINT,
  inscriptionId: INSCRIPTION,
  nftName: 'Mad Lads #8825',
  solanaInscriptions: [],
  reprintableNumber: null,
  reissuableBy: null,
  instructions: [],
  feeLamports: 5000,
  unitsConsumed: 1,
  logs: [],
  error: null,
};
const FOUND = {
  exists: true,
  inscriptionId: INSCRIPTION,
  confirmations: 6,
  contentType: 'application/zip',
  contentLength: 3,
  contentUrl: `https://ordinals.com/content/${INSCRIPTION}`,
  burned: false,
};
const ROUTER_STATE = { __NA: true, tree: 'kept' };

const SIGNATURE = bs58.encode(new Uint8Array(64).fill(7));
const PENDING = {
  signature: SIGNATURE,
  mint: MINT,
  inscriptionId: INSCRIPTION,
  name: 'Mad Lads #8825',
  sentAt: 1_000,
};

let mockAdapter: { publicKey: { toBase58(): string } | null };
let mockSent: Array<{ args: SendBurnArgs; settle(outcome: BurnOutcome): void }>;
let mockAsked: Array<{ options: unknown; settle(answer: Confirmation): void }>;

jest.mock('@solana/wallet-adapter-react', () => ({
  useWallet: () => ({
    ...mockAdapter,
    wallet: { adapter: mockAdapter },
    signTransaction: jest.fn(),
  }),
  useConnection: () => ({ connection: {} }),
}));
jest.mock('@/lib/burn-tx-check', () => ({}));
jest.mock('@/lib/send-burn', () => ({
  ...jest.requireActual('@/lib/send-burn'),
  sendBurn: (args: SendBurnArgs) =>
    new Promise((settle) => {
      mockSent.push({ args, settle });
    }),
}));
jest.mock('@/lib/confirm-signature', () => ({
  confirmSignature: (_connection: unknown, _signature: string, options: unknown) =>
    new Promise((settle) => {
      mockAsked.push({ options, settle });
    }),
}));
jest.mock('@/components/wallet/WalletRow', () => ({ WalletRow: () => null }));
jest.mock('@/lib/hooks/useInscriptionPreflight', () => ({
  useInscriptionPreflight: () => ({ state: 'loading', result: null }),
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
const chosenNft = () => container.querySelector('main span[title]')?.getAttribute('title') ?? null;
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

async function travelBy(leave: () => Promise<void> | void) {
  const arrived = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  );
  await leave();
  await act(async () => void (await arrived));
}

const travel = (delta: number) => travelBy(() => window.history.go(delta));

async function goToReview() {
  await type('mint', MINT);
  await type('inscriptionId', INSCRIPTION);
  await press('Review');
}

async function goToBurn() {
  await goToReview();
  await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')?.click());
  await press('Burn this NFT');
}

const text = () => container.textContent ?? '';
const status = () => container.querySelector('[role="status"]')?.textContent;
const names = (selector: string) =>
  [...container.querySelectorAll(selector)].map((found) => found.textContent);
const last = <T,>(list: T[]): T => {
  const found = list.at(-1);
  if (!found) throw new Error('nothing was asked');
  return found;
};
const outcomeIs = (outcome: BurnOutcome) => act(async () => last(mockSent).settle(outcome));
const chainSays = (answer: Confirmation) => act(async () => last(mockAsked).settle(answer));
const isSent = () => act(async () => last(mockSent).args.onSent(SIGNATURE));
const answered = {
  notSent: { status: 'not-sent', reason: 'You refused it.' },
  walletChanged: { status: 'wallet-changed' },
  failed: { status: 'failed', signature: SIGNATURE },
  unanswered: { status: 'unanswered', signature: SIGNATURE },
  confirmed: { status: 'confirmed', signature: SIGNATURE },
} as const satisfies Record<string, BurnOutcome>;

function setReducedMotion(matches: boolean) {
  window.matchMedia = ((query: string) => ({ matches, media: query })) as typeof window.matchMedia;
}

async function reopenWithPending(sentAt = PENDING.sentAt) {
  await closePage();
  savePendingBurn({ ...PENDING, sentAt });
  await openPage();
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  global.fetch = jest.fn(async (url: string) => {
    if (url === '/api/nfts') return httpAnswer(JSON.stringify({ nfts: [], complete: true }));
    return httpAnswer(JSON.stringify(url === '/api/tx/simulate' ? { report: REPORT } : FOUND));
  }) as unknown as typeof fetch;
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  setReducedMotion(true);
  mockAdapter = { publicKey: { toBase58: () => WALLET } };
  mockSent = [];
  mockAsked = [];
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
  expect(chosenNft()).toBe(MINT);
  expect(field('inscriptionId')?.value).toBe(INSCRIPTION);
  expect(document.activeElement?.tagName).toBe('H1');
});

describe('the choice belongs to a wallet', () => {
  const OTHER_WALLET = '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR';
  const useWalletNamed = async (address: string | null) => {
    mockAdapter = { publicKey: address === null ? null : { toBase58: () => address } };
    await act(async () => root.render(<BurnPage />));
  };

  it('is cleared by another wallet, but not by the same one coming back', async () => {
    await type('mint', MINT);
    await type('inscriptionId', INSCRIPTION);
    await useWalletNamed(null);
    expect(chosenNft()).toBe(MINT);
    await useWalletNamed(WALLET);
    expect(chosenNft()).toBe(MINT);
    await useWalletNamed(null);
    await useWalletNamed(OTHER_WALLET);
    expect(chosenNft()).toBeNull();
    expect(field('mint')?.value).toBe('');
    expect(field('inscriptionId')?.value).toBe(INSCRIPTION);
  });

  it("shows nothing of one wallet's list while another's is being read", async () => {
    const answers: Record<string, Promise<unknown>> = {
      [WALLET]: Promise.resolve(
        httpAnswer(
          JSON.stringify({ nfts: [{ id: MINT, name: 'Lads', picture: null }], complete: true }),
        ),
      ),
      [OTHER_WALLET]: new Promise(() => undefined),
    };
    global.fetch = jest.fn(
      (_url: string, init: RequestInit) => answers[JSON.parse(String(init.body)).wallet],
    ) as unknown as typeof fetch;
    await closePage();
    await openPage();
    expect(text()).toContain('Lads');
    await useWalletNamed(OTHER_WALLET);
    expect(text()).not.toContain('Lads');
    expect(text()).toContain('Reading the NFTs in your wallet…');
  });

  it('is cleared on Back when the wallet changed on Review', async () => {
    await goToReview();
    await useWalletNamed(OTHER_WALLET);
    expect(currentStep()).toBe('Review');
    expect(container.textContent).toContain(MINT);
    await travel(-1);
    expect(chosenNft()).toBeNull();
  });

  it('is kept when it was pasted before the first wallet connected', async () => {
    await closePage();
    mockAdapter = { publicKey: null };
    await openPage();
    await type('mint', MINT);
    await useWalletNamed(WALLET);
    expect(chosenNft()).toBe(MINT);
  });
});

it("keeps the router's own state in every history entry", async () => {
  expect(window.history.state).toEqual({ ...ROUTER_STATE, step: 'choose' });
  await goToReview();
  expect(window.history.state).toEqual({ ...ROUTER_STATE, step: 'review' });
});

it('sends the burn that was tested, with what was accepted', async () => {
  await goToBurn();
  expect(currentStep()).toBe('Burn');
  expect(document.activeElement?.tagName).toBe('H1');
  expect(mockSent).toHaveLength(1);
  const { args } = last(mockSent);
  expect(args.burn).toEqual({ mint: MINT, inscriptionId: INSCRIPTION, owner: WALLET });
  expect(args.name).toBe('Mad Lads #8825');
  expect(args.accepted).toEqual(REPORT);
  expect(args.currentWallet()).toBe(WALLET);
  mockAdapter.publicKey = null;
  expect(args.currentWallet()).toBeNull();
});

it('keeps the very same button from Review to the end', async () => {
  await goToReview();
  const button = [...container.querySelectorAll('button')].find(
    (b) => b.textContent === 'Burn this NFT',
  );
  await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')?.click());
  await press('Burn this NFT');
  expect(button?.isConnected).toBe(true);
  expect(button?.textContent).toBe('98HS6b3L…pi3ScQFg');
  await outcomeIs(answered.confirmed);
  expect(button?.isConnected).toBe(true);
  expect(button?.textContent).toBe('Your NFT is burned.');
});

it('tells a burn that its page was left', async () => {
  await goToBurn();
  const { isOpen } = last(mockSent).args;
  expect(isOpen()).toBe(true);
  await closePage();
  expect(isOpen()).toBe(false);
  await openPage();
  expect(isOpen()).toBe(false);
});

it('names both IDs above the last tick', async () => {
  await goToReview();
  expect(text()).toMatch(
    /destroys NFT 98HS6b3L…pi3ScQFg for good and records inscription \w{8}…\w{8} in its place/,
  );
});

describe('while there is no answer', () => {
  const states = {
    waiting: async () => undefined,
    sending: isSent,
    unanswered: () => outcomeIs(answered.unanswered),
  };

  it.each(Object.entries(states))(
    'stays on Burn (%s), however often Back is pressed',
    async (_view, reach) => {
      await goToBurn();
      await reach();
      for (let i = 0; i < 4; i++) {
        await travel(-1);
        expect(currentStep()).toBe('Burn');
        expect(window.history.state.step).toBe('burn');
      }
    },
  );

  it('says who has to act, and shows the transaction once there is one', async () => {
    await goToBurn();
    expect(status()).toBe('Approve the burn in your wallet.');
    expect(names('main a')).not.toContain('View transaction');
    await isSent();
    expect(status()).toBe('Sent. Waiting for Solana to confirm.');
    expect(names('main a')).toContain('View transaction');
    await outcomeIs(answered.unanswered);
    expect(status()).toBe("Sent, but Solana hasn't confirmed it. It may still go through.");
    expect(names('main button')).toContain('Check again');
    expect(names('main button')).not.toContain('Review again');
    expect(names('main button')).not.toContain('Not burned');
    expect(names('main button')).not.toContain('Your NFT is burned.');
  });
});

describe('after a definite no', () => {
  it.each([
    ['not sent', answered.notSent, 'Not burned. You refused it.'],
    ['failed', answered.failed, 'Solana rejected it. Your NFT was not burned.'],
  ])('says why (%s), and Back leads to Review, then to Choose', async (_label, outcome, words) => {
    await goToBurn();
    await outcomeIs(outcome);
    expect(status()).toBe(words);
    expect(names('main button')).toContain('Not burned');
    await travel(-1);
    expect(currentStep()).toBe('Review');
    await travel(-1);
    expect(currentStep()).toBe('Choose');
    expect(chosenNft()).toBe(MINT);
  });

  it('"Review again" starts a new test with an empty box and sends nothing', async () => {
    await goToBurn();
    await outcomeIs(answered.notSent);
    await travelBy(() => press('Review again'));
    expect(currentStep()).toBe('Review');
    expect(container.querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(false);
    expect(mockSent).toHaveLength(1);
  });

  it('never opens Burn from the Forward button', async () => {
    await goToBurn();
    await outcomeIs(answered.notSent);
    await travel(-1);
    await travel(1);
    expect(currentStep()).toBe('Review');
  });

  it('returns to Review by itself when the wallet changed, and says so once', async () => {
    const SENTENCE = 'The wallet changed, so nothing was signed.';
    await goToBurn();
    await travelBy(() => outcomeIs(answered.walletChanged));
    expect(currentStep()).toBe('Review');
    expect(text()).toContain(SENTENCE);
    await travel(-1);
    expect(currentStep()).toBe('Choose');
    await press('Review');
    expect(text()).not.toContain(SENTENCE);
  });
});

describe('asking Solana again', () => {
  const now = jest.spyOn(Date, 'now');
  afterEach(() => now.mockReset());
  afterAll(() => now.mockRestore());

  it('opens on Burn after a reload, shows which burn it is, and asks at once', async () => {
    await reopenWithPending();
    expect(currentStep()).toBe('Burn');
    expect(status()).toBe('Sent. Asking Solana whether it went through.');
    expect(text()).toContain('Mad Lads #8825');
    expect(mockAsked).toHaveLength(1);
    expect(last(mockAsked).options).toMatchObject({ searchHistory: true });
    await travel(-1);
    expect(currentStep()).toBe('Burn');
    expect(readPendingBurn()).not.toBeNull();
  });

  it('asks once at a time', async () => {
    await reopenWithPending();
    await press('Check again');
    expect(mockAsked).toHaveLength(1);
    now.mockReturnValue(PENDING.sentAt);
    await chainSays('absent');
    await press('Check again');
    expect(mockAsked).toHaveLength(2);
  });

  it.each([
    [179_999, 'absent'],
    [180_000, 'unknown'],
  ] as const)('after %d ms and "%s" there is no way to start over', async (waited, answer) => {
    await reopenWithPending();
    now.mockReturnValue(PENDING.sentAt + waited);
    await chainSays(answer);
    expect(status()).toBe("Sent, but Solana hasn't confirmed it. It may still go through.");
    expect(names('main button')).not.toContain('Review again');
    await travel(-1);
    expect(currentStep()).toBe('Burn');
  });

  it('after three minutes and "absent" it offers Review again, and then forgets the burn', async () => {
    await reopenWithPending();
    now.mockReturnValue(PENDING.sentAt + 180_000);
    await chainSays('absent');
    await travelBy(() => press('Review again'));
    expect(currentStep()).toBe('Review');
    expect(readPendingBurn()).toBeNull();
    await travel(-1);
    expect(chosenNft()).toBe(MINT);
  });

  it('takes Review again away while it asks', async () => {
    await reopenWithPending();
    now.mockReturnValue(PENDING.sentAt + 180_000);
    await chainSays('absent');
    await press('Check again');
    expect(names('main button')).not.toContain('Review again');
    await travel(-1);
    expect(currentStep()).toBe('Burn');
  });

  it.each([
    ['confirmed', 'Your NFT is burned.'],
    ['failed', 'Solana rejected it. Your NFT was not burned.'],
  ] as const)('believes Solana when it says %s, and forgets the burn', async (answer, words) => {
    await reopenWithPending();
    const checkAgain = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Check again',
    );
    checkAgain?.focus();
    expect(document.activeElement).toBe(checkAgain);
    await chainSays(answer);
    expect(status()).toBe(words);
    expect(readPendingBurn()).toBeNull();
    expect(document.activeElement?.tagName).toBe('H1');
  });
});

describe('the end', () => {
  it('says it at once, and offers the next steps when the button has burned away', async () => {
    setReducedMotion(false);
    await goToBurn();
    jest.useFakeTimers();
    try {
      await outcomeIs(answered.confirmed);
      expect(status()).toBe('Your NFT is burned.');
      expect(text()).toContain('From the ashes: 6fb976ab…442799i0');
      expect(names('main a')).not.toContain('See the proof');
      await act(async () => jest.advanceTimersByTime(2_000));
      expect(names('main a')).toContain('See the proof');
    } finally {
      jest.useRealTimers();
    }
  });

  it('links to the proof and keeps the memo and signature under the details', async () => {
    await goToBurn();
    await outcomeIs(answered.confirmed);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    const proof = [...container.querySelectorAll('main a')].find(
      (link) => link.textContent === 'See the proof',
    );
    expect(proof?.getAttribute('href')).toBe(`/verify?nft=${MINT}`);
    const details = container.querySelector('main details');
    expect(details?.textContent).toContain(`teleburn:${INSCRIPTION}`);
    expect(details?.querySelector(`[title="${SIGNATURE}"]`)).not.toBeNull();
  });

  it.each([
    ['Back', () => travel(-1)],
    ['"Burn another NFT"', () => travelBy(() => press('Burn another NFT'))],
  ])('goes on %s to an empty Choose', async (_label, leave) => {
    await goToBurn();
    await outcomeIs(answered.confirmed);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    await leave();
    expect(currentStep()).toBe('Choose');
    expect(field('mint')?.value).toBe('');
    expect(field('inscriptionId')?.value).toBe('');
  });
});
