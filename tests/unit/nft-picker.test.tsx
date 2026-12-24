/** @jest-environment jsdom */
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { NftPicker } from '@/components/burn/NftPicker';
import type { ListedNft, NftList } from '@/lib/nft-list';
import { httpAnswer } from '../helpers';

const WALLET = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
const OTHER_WALLET = '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR';
const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const COPY = 'JEGrd3hGwAj9tLUjTERphJcRWBYeEvX3Gz4nBzSExib4';
const PICTURE = 'https://cdn.helius-rpc.com/cdn-cgi/image/width=192/https://maker.test/';

const nft = (id: string, name: string | null, picture: string | null = null): ListedNft => ({
  id,
  name,
  picture,
});
const many = (count: number, picture = false) =>
  Array.from({ length: count }, (_, i) =>
    nft(`id-${i}`, `Nice #${i}`, picture ? `${PICTURE}${i}` : null),
  );

let container: HTMLElement;
let root: Root;
let chosen: string;
let asked: Array<{
  url: string;
  mint?: string;
  wallet: string;
  signal: AbortSignal;
  answer(body: object, status?: number): Promise<void>;
}>;
let watched: Array<{
  element: Element;
  see(isIntersecting?: boolean): Promise<void>;
  stopped: boolean;
}>;

function Page({ wallet }: { wallet: string | null }) {
  const [value, setValue] = useState('');
  chosen = value;
  return <NftPicker key={wallet} wallet={wallet} value={value} onChoose={setValue} />;
}

const show = (wallet: string | null = WALLET) =>
  act(async () => root.render(<Page wallet={wallet} />));
const text = () => container.textContent ?? '';
const input = () => container.querySelector<HTMLInputElement>('#mint');
const rows = () => [...container.querySelectorAll<HTMLButtonElement>('li button')];
const images = () => [...container.querySelectorAll('img')];
const button = (name: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === name);

async function press(target: HTMLElement | undefined) {
  if (!target) throw new Error(`nothing to press in: ${text()}`);
  target.focus();
  await act(async () => target.click());
}

async function type(value: string) {
  await act(async () => {
    const field = input();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value);
    field?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const answer = (body: Partial<NftList> & { error?: string }, status?: number) => {
  const last = asked.at(-1);
  if (!last) throw new Error('no list was asked for');
  return last.answer({ complete: true, nfts: [], ...body }, status);
};

async function open(nfts: ListedNft[], complete = true) {
  await show();
  await answer({ nfts, complete });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  asked = [];
  watched = [];
  global.fetch = jest.fn(
    (url: string, init: RequestInit) =>
      new Promise((resolve) => {
        asked.push({
          url,
          ...JSON.parse(String(init.body)),
          signal: init.signal as AbortSignal,
          answer: (body, status) =>
            act(async () => resolve(httpAnswer(JSON.stringify(body), status))),
        });
      }),
  ) as unknown as typeof fetch;
  global.IntersectionObserver = class {
    entry?: (typeof watched)[number];
    constructor(private seen: (entries: Array<{ isIntersecting: boolean }>) => void) {}
    observe(element: Element) {
      this.entry = {
        element,
        stopped: false,
        see: (isIntersecting = true) => act(async () => this.seen([{ isIntersecting }])),
      };
      watched.push(this.entry);
    }
    disconnect() {
      if (this.entry) this.entry.stopped = true;
    }
  } as unknown as typeof IntersectionObserver;
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('the list', () => {
  it('is asked for only once a wallet is connected, and says that it is being read', async () => {
    await show(null);
    expect(asked).toHaveLength(0);
    await show();
    expect(asked.map(({ wallet }) => wallet)).toEqual([WALLET]);
    expect(text()).toContain('Reading the NFTs in your wallet…');
    await answer({ nfts: many(2) });
    expect(text()).not.toContain('Reading the NFTs');
    expect(rows()).toHaveLength(2);
  });

  it('shows six, then 24 more, and moves on to the first new one', async () => {
    await open(many(40));
    expect(rows()).toHaveLength(6);
    expect(text()).toContain('40 NFTs');
    await press(button('Show more'));
    expect(rows()).toHaveLength(30);
    expect(document.activeElement).toBe(rows()[6]);
    await press(button('Show more'));
    expect(rows()).toHaveLength(40);
    expect(button('Show more')).toBeUndefined();
  });

  it('shows the address beside every name, and warns about a repeated name', async () => {
    await open([nft(MINT, 'Utopia #DL7'), nft(COPY, 'utopia #dl7'), nft('third', null)]);
    const [first, second, third] = rows().map((row) => row.textContent);
    expect(first).toContain('98HS6b3L…pi3ScQFg');
    expect(first).toContain('Same name as another NFT here');
    expect(second).toContain('Same name as another NFT here');
    expect(third).toContain('Unnamed NFT');
    expect(third).not.toContain('Same name');
  });

  it('still warns when a search or "Show more" hides the other one', async () => {
    await open([nft(MINT, 'Utopia'), ...many(10), nft(COPY, 'Utopia')]);
    expect(rows()[0]?.textContent).toContain('Same name as another NFT here');
  });

  it('is dropped when it belongs to another wallet', async () => {
    await show();
    const [first] = asked;
    await show(OTHER_WALLET);
    expect(first?.signal.aborted).toBe(true);
    await first?.answer({ nfts: many(3), complete: true });
    expect(rows()).toHaveLength(0);
    await answer({ nfts: many(1) });
    expect(rows()).toHaveLength(1);
  });

  it.each([
    [
      'nothing in it',
      { nfts: [] },
      200,
      'This wallet holds no NFTs that we can list. You can paste an address.',
    ],
    ['a failure', { error: 'down' }, 503, 'The list did not load. You can paste an address.'],
  ])('says so for %s, and pasting still works', async (_label, body, status, sentence) => {
    await show();
    await answer(body, status);
    expect(text()).toContain(sentence);
    await type(MINT);
    expect(chosen).toBe(MINT);
  });

  it('says when it is only the first 1,000', async () => {
    await open(many(1000), false);
    expect(text()).toContain('Showing the first 1,000. Paste an address for the others.');
  });
});

describe('choosing', () => {
  it('searches by name, and starts again at six rows', async () => {
    await open([...many(40), nft(MINT, 'Mad Lads #8825')]);
    await press(button('Show more'));
    await type('mad la');
    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining('Mad Lads #8825'),
    ]);
    expect(text()).toContain('1 of 41 NFTs');
    await type('nice');
    expect(rows()).toHaveLength(6);
    expect(chosen).toBe('');
  });

  it('says when nothing fits', async () => {
    await open(many(3));
    await type('zebra');
    expect(text()).toContain('No NFT here has that name, and it is not a Solana address.');
  });

  it('folds to the chosen NFT, and Change opens the list again', async () => {
    await open([nft(MINT, 'Mad Lads #8825'), ...many(3)]);
    await press(rows()[0]);
    expect(chosen).toBe(MINT);
    expect(rows()).toHaveLength(0);
    expect(input()).toBeNull();
    expect(text()).toContain('Mad Lads #8825');
    expect(text()).toContain('98HS6b3L…pi3ScQFg');
    expect(document.activeElement).toBe(button('Change'));

    await press(button('Change'));
    expect(chosen).toBe('');
    expect(rows()).toHaveLength(4);
    expect(document.activeElement).toBe(input());
  });

  it('takes a pasted address that the list does not have', async () => {
    await open(many(3));
    await type(` ${MINT} `);
    expect(chosen).toBe(MINT);
    expect(input()).toBeNull();
    expect(text()).toContain('98HS6b3L…pi3ScQFg');
    expect(text()).not.toContain('Unnamed NFT');
  });

  it('looks up a pasted address that the list does not have, and shows its name and picture', async () => {
    await open([nft(COPY, 'Another')]);
    await type(MINT);
    expect(asked.at(-1)).toMatchObject({ url: '/api/nft', mint: MINT });
    await asked.at(-1)?.answer({ nft: nft(MINT, 'Mad Lads #8825', `${PICTURE}1`) });
    expect(text()).toContain('Mad Lads #8825');
    await watched.at(-1)?.see();
    expect(images().map(({ src }) => src)).toEqual([`${PICTURE}1`]);
  });

  it('looks nothing up for an address in the list, and still takes one that the look-up fails for', async () => {
    await open([nft(COPY, 'Another')]);
    await type(COPY);
    expect(asked).toHaveLength(1);
    await press(button('Change'));
    await type(MINT);
    await asked.at(-1)?.answer({ error: 'down' }, 503);
    expect(chosen).toBe(MINT);
    expect(images()).toHaveLength(0);
  });

  it('waits for the end of an address typed by hand, whose beginning may be an address too', async () => {
    await open([nft(COPY, 'Lads')]);
    for (let end = 1; end <= COPY.length; end++) await type(COPY.slice(0, end));
    expect(input()?.value).toBe(COPY);
    expect(chosen).toBe(COPY);
    expect(rows()).toHaveLength(1);
    await type(`${COPY}x`);
    expect(chosen).toBe('');
  });
});

describe('pictures', () => {
  const seeAll = async () => {
    for (const { see, stopped } of [...watched]) if (!stopped) await see();
  };
  const finish = (image: HTMLImageElement | undefined, how: 'load' | 'error') =>
    act(async () => void image?.dispatchEvent(new Event(how)));

  it('load only near the screen, four at a time, without telling where from', async () => {
    await open(many(6, true));
    for (const { see } of watched) await see(false);
    expect(images()).toHaveLength(0);
    await seeAll();
    expect(images()).toHaveLength(4);
    const [first] = images();
    expect(first?.getAttribute('src')).toBe(`${PICTURE}0`);
    expect(first?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(first?.getAttribute('alt')).toBe('');
    await finish(first, 'load');
    expect(images()).toHaveLength(5);
  });

  it('leave an empty square after a failure, ask no second time and make room', async () => {
    await open(many(6, true));
    await seeAll();
    await finish(images()[0], 'error');
    expect(images().map((image) => image.getAttribute('src'))).toEqual(
      [1, 2, 3, 4].map((i) => `${PICTURE}${i}`),
    );
    expect(rows()[0]?.textContent).toContain('Nice #0');
  });

  it('give their places back when the rows go away', async () => {
    await open([...many(6, true), nft('z', 'Zebra', `${PICTURE}z`)]);
    await seeAll();
    await type('zebra');
    await seeAll();
    expect(images().map((image) => image.getAttribute('src'))).toEqual([`${PICTURE}z`]);
  });
});
