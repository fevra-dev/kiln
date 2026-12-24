/** @jest-environment jsdom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BurnPage } from '@/components/burn/BurnPage';
import type { BurnDisclosures } from '@/lib/burn-disclosures';
import type { SendBurnArgs } from '@/lib/send-burn';
import { httpAnswer, INSCRIPTION } from '../helpers';

const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const WALLET = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
const OTHER_WALLET = '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR';

let mockWallet: string | null;
let mockAccepted: BurnDisclosures[];
jest.mock('@solana/wallet-adapter-react', () => ({
  useWallet: () => ({ publicKey: mockWallet === null ? null : { toBase58: () => mockWallet } }),
  useConnection: () => ({ connection: {} }),
}));
jest.mock('@/lib/burn-tx-check', () => ({}));
jest.mock('@/components/wallet/WalletRow', () => ({ WalletRow: () => <p>wallet row</p> }));
jest.mock('@/lib/hooks/useInscriptionPreflight', () => ({
  useInscriptionPreflight: () => ({ state: 'loading', result: null }),
}));
jest.mock('@/lib/send-burn', () => ({
  ...jest.requireActual('@/lib/send-burn'),
  sendBurn: ({ accepted }: SendBurnArgs) => {
    mockAccepted.push(accepted);
    return new Promise(() => undefined);
  },
}));

const PICTURE = 'https://cdn.helius-rpc.com/cdn-cgi/image/width=192/https://maker.test/1.png';

const goodReport = {
  timestamp: '2026-12-24T00:00:00.000Z',
  mint: MINT,
  inscriptionId: INSCRIPTION,
  nftKind: 'pnft',
  nftName: 'Mad Lads #8825',
  nftPicture: PICTURE,
  solanaInscriptions: [],
  reprintableNumber: null,
  reissuableBy: 'FTX',
  instructions: [{ programName: 'Token Metadata', instructionName: 'Burn' }],
  feeLamports: 6000,
  unitsConsumed: 100_000,
  logs: ['a log line'],
  error: null,
};

const found = {
  exists: true,
  inscriptionId: INSCRIPTION,
  confirmations: 6,
  contentType: 'application/zip',
  contentLength: 3,
  contentSha256: 'ab12',
  contentUrl: `https://ordinals.com/content/${INSCRIPTION}`,
  cursed: false,
  burned: false,
};

const unreachable = { exists: false, inscriptionId: INSCRIPTION, reason: 'all_unreachable' };

let report: object;
let bitcoin: object;
let tests: Array<{ owner: string; signal: AbortSignal; answer(): Promise<void> }>;
let container: HTMLElement;
let root: Root;

const json = (body: object) => httpAnswer(JSON.stringify(body));

const render = () => act(async () => root.render(<BurnPage />));
const text = () => container.textContent ?? '';
const boxes = () => [...container.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
const button = (name: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === name);
const currentStep = () => container.querySelector('[aria-current="step"]')?.textContent;

async function press(name: string) {
  const found = button(name);
  if (!found) throw new Error(`no button "${name}" in: ${text()}`);
  await act(async () => found.click());
}

async function type(selector: string, value: string) {
  await act(async () => {
    const input = container.querySelector<HTMLInputElement>(selector);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function tickAll() {
  for (const box of boxes()) if (!box.checked) await act(async () => box.click());
}

const lastTest = () => {
  const test = tests.at(-1);
  if (!test) throw new Error('nothing was tested');
  return test;
};

async function openReview() {
  await render();
  await type('#mint', MINT);
  await type('#inscriptionId', INSCRIPTION);
  await press('Review');
}

async function useWalletNamed(address: string | null) {
  mockWallet = address;
  await render();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  sessionStorage.clear();
  window.history.replaceState({}, '', '/teleburn');
  mockWallet = WALLET;
  mockAccepted = [];
  report = goodReport;
  bitcoin = found;
  tests = [];
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    if (url.startsWith('/api/inscription/preflight')) return json(bitcoin);
    if (url === '/api/nfts') return json({ nfts: [], complete: true });
    if (url === '/api/nft') return json({ nft: null });
    return new Promise((resolve) => {
      tests.push({
        owner: JSON.parse(String(init.body)).owner,
        signal: init.signal as AbortSignal,
        answer: () => act(async () => resolve(json({ report }))),
      });
    });
  }) as unknown as typeof fetch;
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  global.IntersectionObserver = class {
    constructor(private seen: (entries: Array<{ isIntersecting: boolean }>) => void) {}
    observe() {
      this.seen([{ isIntersecting: true }]);
    }
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it('offers no button before the test has answered, then burns only with every box ticked', async () => {
  await openReview();
  expect(button('Burn this NFT')).toBeUndefined();
  expect(boxes()).toHaveLength(0);

  await lastTest().answer();
  expect(boxes()).toHaveLength(2);
  await press('Burn this NFT');
  expect(currentStep()).toBe('Review');

  await act(async () => boxes()[1]?.click());
  expect(text()).toContain('1 box above is still empty.');
  await press('Burn this NFT');
  expect(currentStep()).toBe('Review');

  await tickAll();
  await act(async () => boxes()[0]?.click());
  await press('Burn this NFT');
  expect(currentStep()).toBe('Review');

  await tickAll();
  expect(text()).toContain('Your wallet asks you once more after this.');
  await press('Burn this NFT');
  expect(currentStep()).toBe('Burn');
  expect(mockAccepted).toEqual([report]);
});

it('shows both whole IDs, and the name on a line of its own', async () => {
  await openReview();
  await lastTest().answer();
  const lines = [...container.querySelectorAll('span, p')].map((line) => line.textContent);
  expect(lines).toContain(MINT);
  expect(lines).toContain(INSCRIPTION);
  expect(lines).toContain('Mad Lads #8825');
});

it('shows the picture of the NFT that was tested, once it is tested', async () => {
  const pictures = () => [...container.querySelectorAll('img')].map((image) => image.src);
  await openReview();
  expect(pictures()).toEqual([]);
  await lastTest().answer();
  expect(pictures()).toEqual([PICTURE]);
});

it('calls an NFT without a name an unnamed NFT', async () => {
  report = { ...goodReport, nftName: null };
  await openReview();
  expect(text()).not.toContain('Unnamed NFT');
  await lastTest().answer();
  expect(text()).toContain('Unnamed NFT');
});

it('empties every box, MEMPOOL included, on a retry', async () => {
  bitcoin = { ...found, confirmations: 0, burned: null };
  await openReview();
  await lastTest().answer();
  await type('#mempool', 'mempool');
  await tickAll();
  expect(text()).toContain('1 box above is still empty.');
  await type('#mempool', 'MEMPOOL');
  expect(text()).toContain('Your wallet asks you once more after this.');

  await press('Retry');
  expect(tests).toHaveLength(2);
  await lastTest().answer();
  expect(container.querySelector<HTMLInputElement>('#mempool')?.value).toBe('');
  expect(boxes().map((box) => box.checked)).toEqual([false, false, false]);
});

it('tests again with empty boxes for another wallet, and drops the old answer', async () => {
  await openReview();
  await lastTest().answer();
  await tickAll();

  await useWalletNamed(OTHER_WALLET);
  expect(tests.map(({ owner }) => owner)).toEqual([WALLET, OTHER_WALLET]);
  expect(button('Burn this NFT')).toBeUndefined();

  await useWalletNamed(WALLET);
  const [, abandoned, current] = tests;
  expect(abandoned?.signal.aborted).toBe(true);
  report = { ...goodReport, nftName: 'From the other wallet' };
  await abandoned?.answer();
  expect(text()).not.toContain('From the other wallet');
  expect(button('Burn this NFT')).toBeUndefined();

  report = goodReport;
  await current?.answer();
  expect(boxes().map((box) => box.checked)).toEqual([false, false]);
});

it('takes the button away while no wallet is connected, and gives it back to the same one', async () => {
  await openReview();
  await lastTest().answer();
  await tickAll();

  await useWalletNamed(null);
  expect(button('Burn this NFT')).toBeUndefined();
  expect(text()).toContain('wallet row');

  await useWalletNamed(WALLET);
  expect(tests).toHaveLength(1);
  expect(boxes().map((box) => box.checked)).toEqual([true, true]);
  expect(button('Burn this NFT')).toBeDefined();
});

it('gives the reason in place of the button when the burn would fail', async () => {
  report = { ...goodReport, error: 'This NFT is locked.' };
  await openReview();
  await lastTest().answer();
  expect(text()).toContain('This NFT is locked.');
  expect(button('Burn this NFT')).toBeUndefined();
  expect(button('Back')).toBeDefined();

  report = goodReport;
  await press('Retry');
  await lastTest().answer();
  expect(button('Burn this NFT')).toBeDefined();
});

it("shows the server's own reason when it refuses the NFT", async () => {
  const askBitcoin = global.fetch;
  global.fetch = jest.fn((url: string, init: RequestInit) =>
    url.startsWith('/api/tx/simulate')
      ? Promise.resolve(httpAnswer('{"error":"This is a liquidity position."}', 422))
      : askBitcoin(url, init),
  ) as unknown as typeof fetch;
  await openReview();
  expect(text()).toContain('This is a liquidity position.');
  expect(button('Burn this NFT')).toBeUndefined();
});

it('has no way forward for an inscription that does not exist', async () => {
  bitcoin = { ...unreachable, reason: 'not_found' };
  await openReview();
  await lastTest().answer();
  expect(text()).toContain('This inscription was not found on Bitcoin');
  expect(button('Burn this NFT')).toBeUndefined();
});

it.each([
  ['an indexer that is down', () => json(unreachable)],
  ['a refusal in JSON', () => httpAnswer('{"error":"Too many requests"}', 429)],
  ['an HTML error page', () => httpAnswer('<html>', 502)],
  ['an HTML page that claims success', () => httpAnswer('<html>')],
])('asks for a tick after %s', async (_label, answer) => {
  const testBurn = global.fetch;
  global.fetch = jest.fn((url: string, init: RequestInit) =>
    url.startsWith('/api/inscription') ? Promise.resolve(answer()) : testBurn(url, init),
  ) as unknown as typeof fetch;
  await openReview();
  await lastTest().answer();
  expect(text()).toContain('We could not check this inscription on Bitcoin');
  expect(boxes()).toHaveLength(3);
});

it('says why an inscription that is a web page may look empty', async () => {
  bitcoin = { ...found, contentType: 'text/html;charset=utf-8' };
  await openReview();
  await lastTest().answer();
  expect(container.querySelector('iframe')?.getAttribute('sandbox')).toBe('');
  expect(text()).toContain('Its scripts are off here');
});

it('says that an inscription is cursed', async () => {
  await openReview();
  await lastTest().answer();
  expect(text()).not.toMatch(/cursed/i);

  bitcoin = { ...found, cursed: true };
  await press('Back');
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await press('Review');
  await lastTest().answer();
  expect(text()).toMatch(/cursed/i);
});

it('starts empty again after leaving Review', async () => {
  await openReview();
  await lastTest().answer();
  await tickAll();
  await press('Back');
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(currentStep()).toBe('Choose');
  await press('Review');
  expect(button('Burn this NFT')).toBeUndefined();
  await lastTest().answer();
  expect(boxes().map((box) => box.checked)).toEqual([false, false]);
});
