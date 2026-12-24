import { listNfts } from '@/lib/nft-list';
import { pictureUrl } from '@/lib/nft-picture';
import { repeatedNames, searchNfts } from '@/lib/nft-search';
import { createQueue } from '@/lib/picture-queue';
import { mainnet, mockRpc, RPC_URL } from '../helpers';

const WALLET = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
const A = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const B = 'JEGrd3hGwAj9tLUjTERphJcRWBYeEvX3Gz4nBzSExib4';
const COPY = 'https://cdn.helius-rpc.com/cdn-cgi/image//https://arweave.net/x';
const SMALL_COPY = 'https://cdn.helius-rpc.com/cdn-cgi/image/width=192/https://arweave.net/x';

const withFiles = (...addresses: unknown[]) =>
  ({
    content: {
      metadata: {},
      files: addresses.map((cdn_uri) => ({ uri: 'https://maker.test/x.png', cdn_uri })),
    },
  }) as Parameters<typeof pictureUrl>[0];

describe('pictureUrl', () => {
  it("asks for a small version of Helius's copy", () => {
    expect(pictureUrl(withFiles(COPY))).toBe(SMALL_COPY);
  });

  it.each([
    ['http', COPY.replace('https:', 'http:')],
    ['a user name that looks like the host', 'https://cdn.helius-rpc.com@evil.com/x'],
    ['a user name', 'https://user@cdn.helius-rpc.com/x'],
    ['a password', 'https://:secret@cdn.helius-rpc.com/x'],
    ['a port', 'https://cdn.helius-rpc.com:8443/x'],
    ['a look-alike host', 'https://cdn.helius-rpc.com.evil.com/x'],
    ['another host of the same company', 'https://mainnet.helius-rpc.com/x'],
    ['a script', 'javascript:alert(1)'],
    ['a path without a host', '/cdn-cgi/image//https://arweave.net/x'],
    ['a number', 7],
    ['nothing', undefined],
  ])('refuses %s', (_label, address) => {
    expect(pictureUrl(withFiles(address))).toBeNull();
  });

  it('answers nothing for an NFT without files or content', () => {
    expect(pictureUrl(withFiles())).toBeNull();
    expect(pictureUrl({ content: { metadata: {} } })).toBeNull();
    for (const files of [{}, 'x', [null], [7]]) {
      const damaged = { content: { files } } as unknown as Parameters<typeof pictureUrl>[0];
      expect(pictureUrl(damaged)).toBeNull();
    }
    expect(pictureUrl({} as Parameters<typeof pictureUrl>[0])).toBeNull();
  });

  it('takes the first file that has a copy', () => {
    expect(pictureUrl(withFiles(undefined, 'https://evil.com/x', COPY))).toBe(SMALL_COPY);
  });
});

describe('listNfts', () => {
  const item = (id: string, change: object = {}) => ({
    ...mainnet('asset-regular'),
    id,
    ...change,
  });

  it('asks for the living NFTs of one wallet, one page of 1,000', async () => {
    const calls = mockRpc({ searchAssets: { items: [] } });
    await listNfts(RPC_URL, WALLET);
    expect(calls).toEqual([
      {
        method: 'searchAssets',
        params: { ownerAddress: WALLET, burnt: false, page: 1, limit: 1000 },
      },
    ]);
  });

  it('answers with address, name and picture, and nothing else', async () => {
    const content = { ...withFiles(COPY).content, metadata: { name: ' Mad\u202e Lads ' } };
    mockRpc({ searchAssets: { items: [item(A, { content })] } });
    expect(await listNfts(RPC_URL, WALLET)).toEqual({
      nfts: [{ id: A, name: 'Mad Lads', picture: SMALL_COPY }],
      complete: true,
    });
  });

  it('leaves out a burned NFT, and has no name for one made of invisible characters', async () => {
    const invisible = { metadata: { name: '\u200b\u2060' } };
    mockRpc({
      searchAssets: { items: [item(A, { burnt: true }), item(B, { content: invisible })] },
    });
    expect((await listNfts(RPC_URL, WALLET)).nfts).toEqual([{ id: B, name: null, picture: null }]);
  });

  it.each([
    [999, true],
    [1000, false],
  ])('with %d answers, complete is %s', async (count, complete) => {
    const items = Array.from({ length: count }, (_, i) => item(String(i), { burnt: i === 0 }));
    mockRpc({ searchAssets: { items } });
    expect((await listNfts(RPC_URL, WALLET)).complete).toBe(complete);
  });
});

describe('searchNfts', () => {
  const lads = { id: A, name: 'Mad Lads #8825', picture: null };
  const impostor = { id: B, name: A, picture: null };
  const unnamed = { id: WALLET, name: null, picture: null };
  const nfts = [impostor, lads, unnamed];

  it.each(['mad lads', 'LADS #88', '  mad   lads '])('finds "%s" in a name', (query) => {
    expect(searchNfts(nfts, query)).toEqual({ address: null, matches: [lads] });
  });

  it('shows everything for an empty query', () => {
    expect(searchNfts(nfts, '  ')).toEqual({ address: null, matches: nfts });
  });

  it('takes an address for itself, not for an NFT that has it as a name', () => {
    expect(searchNfts(nfts, ` ${A}\n`)).toEqual({ address: A, matches: [lads] });
    expect(searchNfts([impostor], A)).toEqual({ address: A, matches: [] });
  });
});

describe('repeatedNames', () => {
  it('sees through capitals, spaces and wide letters', () => {
    const named = (id: string, name: string | null) => ({ id, name, picture: null });
    const nfts = [
      named('1', 'Utopia #DL7'),
      named('2', 'utopia  #dl7'),
      named('3', 'Ｕtopia #DL7'),
      named('4', 'Utopia #DL8'),
      named('5', null),
      named('6', null),
    ];
    expect(repeatedNames(nfts)).toEqual(new Set(['1', '2', '3']));
  });
});

describe('createQueue', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('runs four at once, and a finished or failed job makes room for one more', async () => {
    const inQueue = createQueue(4);
    const started: Array<{ done(): void; fail(error: Error): void }> = [];
    const answers = Array.from({ length: 7 }, () =>
      inQueue(() => new Promise<void>((done, fail) => started.push({ done, fail }))).catch(
        (error: Error) => error.message,
      ),
    );
    await settle();
    expect(started).toHaveLength(4);
    started[0]?.done();
    await settle();
    expect(started).toHaveLength(5);
    started[1]?.fail(new Error('refused'));
    await settle();
    expect(started).toHaveLength(6);
    expect(await answers[1]).toBe('refused');

    for (let i = 2; i < 7; i++) {
      started[i]?.done();
      await settle();
    }
    expect(started).toHaveLength(7);
    await Promise.all(answers);

    for (let i = 0; i < 6; i++) {
      void inQueue(() => new Promise<void>((done, fail) => started.push({ done, fail })));
    }
    await settle();
    expect(started).toHaveLength(11);
  });
});
