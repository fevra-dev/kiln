/** @jest-environment jsdom */
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import HistoryPage from '@/app/history/page';
import VerifyPage from '@/app/verify/page';
import { httpAnswer, INSCRIPTION } from '../helpers';

const NFT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const OTHER_NFT = 'JEGrd3hGwAj9tLUjTERphJcRWBYeEvX3Gz4nBzSExib4';
const WALLET = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
const TELEBURN = {
  signature: '5'.repeat(88),
  asset: NFT,
  inscriptionId: INSCRIPTION,
  burner: WALLET,
  blockTime: 1_766_000_000,
  memo: `teleburn:${INSCRIPTION}`,
  format: 'v1',
};

let mockWallet: string | null;
jest.mock('@solana/wallet-adapter-react', () => ({
  useWallet: () => ({ publicKey: mockWallet === null ? null : { toBase58: () => mockWallet } }),
}));
jest.mock('@/components/wallet/WalletRow', () => ({ WalletRow: () => <p>wallet row</p> }));

let container: HTMLElement;
let root: Root;
let asked: Array<{
  path: string;
  body: object;
  signal: AbortSignal;
  answer(body: object, status?: number): Promise<void>;
}>;

const show = (page: ReactElement) => act(async () => root.render(page));
const text = () => container.textContent ?? '';
const field = () => container.querySelector<HTMLInputElement>('input');
const links = () => [...container.querySelectorAll('main a')].map((a) => a.getAttribute('href'));
const lastAsked = () => {
  const last = asked.at(-1);
  if (!last) throw new Error('nothing was asked');
  return last;
};

async function press(name: string) {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
  if (!button) throw new Error(`no button "${name}" in: ${text()}`);
  await act(async () => button.click());
}

async function type(value: string) {
  await act(async () => {
    const input = field();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  mockWallet = WALLET;
  asked = [];
  global.fetch = jest.fn(
    (path: string, init: RequestInit) =>
      new Promise((resolve) => {
        asked.push({
          path,
          body: JSON.parse(String(init.body)),
          signal: init.signal as AbortSignal,
          answer: (body, status) =>
            act(async () => resolve(httpAnswer(JSON.stringify(body), status))),
        });
      }),
  ) as unknown as typeof fetch;
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('/verify', () => {
  const open = async (query = '') => {
    window.history.replaceState(null, '', `/verify${query}`);
    await show(<VerifyPage />);
  };
  const result = (change: object = {}) => ({
    mint: NFT,
    status: 'teleburned',
    compressed: false,
    teleburn: TELEBURN,
    ...change,
  });

  it('checks the NFT named in the link, once, and shows the proof', async () => {
    await open(`?nft=${NFT}`);
    expect(field()?.value).toBe(NFT);
    expect(asked.map(({ path, body }) => [path, body])).toEqual([['/api/verify', { mint: NFT }]]);
    expect(text()).toContain('Reading its history on Solana…');

    await lastAsked().answer(result());
    const answer = container.querySelector('[aria-labelledby="answer"]')?.textContent ?? '';
    expect(answer.indexOf(NFT)).toBeGreaterThanOrEqual(0);
    expect(answer.indexOf(NFT)).toBeLessThan(answer.indexOf('Teleburned to Bitcoin'));
    expect(answer).toContain('This is about this address. Names and pictures can be copied.');
    expect(answer).toContain(INSCRIPTION);
    expect(links()).toContain(`https://ordinals.com/inscription/${INSCRIPTION}`);
    expect(links()).toContain(`https://orb.helius.dev/tx/${TELEBURN.signature}?tab=instructions`);
  });

  it.each(['?nft=nonsense', '?nft=%3Cimg%20src%3Dx%3E', `?nft=${NFT}0`])(
    'asks nothing for the bad link %s',
    async (query) => {
      await open(query);
      expect(asked).toHaveLength(0);
      expect(text()).toContain('That is not a valid Solana address.');
      expect(container.querySelector('img')).toBeNull();
    },
  );

  it('asks nothing by itself without a link', async () => {
    await open();
    expect(asked).toHaveLength(0);
    expect(text()).not.toContain('That is not a valid Solana address.');
  });

  it('puts an address checked by hand in the link', async () => {
    await open();
    await type(` ${NFT} `);
    await press('Check');
    expect(window.location.search).toBe(`?nft=${NFT}`);
    expect(lastAsked().body).toEqual({ mint: NFT });
  });

  it('does not put a bad address in the link', async () => {
    await open();
    await type('nonsense');
    await press('Check');
    expect(window.location.search).toBe('');
    expect(asked).toHaveLength(0);
    expect(text()).toContain('That is not a valid Solana address.');
  });

  it('never shows an answer about another address than the last one checked', async () => {
    await open(`?nft=${NFT}`);
    const [first] = asked;
    await type(OTHER_NFT);
    await press('Check');
    expect(first?.signal.aborted).toBe(true);
    await first?.answer(result());
    expect(text()).not.toContain('Teleburned to Bitcoin');
    await lastAsked().answer(result({ mint: OTHER_NFT, status: 'active', teleburn: null }));
    expect(text()).toContain('Not burned');
    expect(text()).toContain(OTHER_NFT);
  });

  it('shows why a check failed, and checks again', async () => {
    await open(`?nft=${NFT}`);
    await lastAsked().answer({ error: 'Too many requests. Try again in 5s.' }, 429);
    expect(text()).toContain('Too many requests. Try again in 5s.');
    await press('Check');
    expect(asked).toHaveLength(2);
    expect(text()).not.toContain('Too many requests');
  });
});

describe('/history', () => {
  it('asks only for a connected wallet, and links each teleburn to its proof', async () => {
    mockWallet = null;
    await show(<HistoryPage />);
    expect(asked).toHaveLength(0);
    mockWallet = WALLET;
    await show(<HistoryPage />);
    expect(lastAsked().body).toEqual({ wallet: WALLET });
    await lastAsked().answer({ teleburns: [TELEBURN], complete: true });
    expect(text()).toContain('1 teleburn');
    expect(text()).toContain('98HS6b3L…pi3ScQFg');
    expect(links()).toContain(`/verify?nft=${NFT}`);
    expect(links()).toContain(`https://ordinals.com/inscription/${INSCRIPTION}`);
    expect(text()).not.toContain('older teleburns may be missing');
  });

  it("never shows one wallet's list under another", async () => {
    await show(<HistoryPage />);
    await lastAsked().answer({ teleburns: [TELEBURN], complete: true });
    expect(text()).toContain('1 teleburn');
    mockWallet = OTHER_NFT;
    await show(<HistoryPage />);
    expect(text()).not.toContain('1 teleburn');
    expect(text()).toContain('Reading its history on Solana…');
  });

  it('says that a long history may hide some, and never says "none" about it', async () => {
    await show(<HistoryPage />);
    await lastAsked().answer({ teleburns: [], complete: false });
    expect(text()).toContain('older teleburns may be missing');
    expect(text()).not.toContain('No teleburns found');
  });

  it('says so when there are none', async () => {
    await show(<HistoryPage />);
    await lastAsked().answer({ teleburns: [], complete: true });
    expect(text()).toContain('No teleburns found for this wallet.');
    expect(links()).toContain('/teleburn');
  });

  it("never shows one wallet's list under another", async () => {
    await show(<HistoryPage />);
    const [first] = asked;
    mockWallet = OTHER_NFT;
    await show(<HistoryPage />);
    expect(first?.signal.aborted).toBe(true);
    await first?.answer({ teleburns: [TELEBURN], complete: true });
    expect(text()).not.toContain('1 teleburn');
  });

  it('shows a failure and tries again', async () => {
    await show(<HistoryPage />);
    await lastAsked().answer({ error: 'down' }, 503);
    expect(text()).toContain('down');
    await press('Retry');
    expect(asked).toHaveLength(2);
    expect(text()).not.toContain('down');
  });
});
