import { hash } from '@metaplex-foundation/mpl-bubblegum';
import bs58 from 'bs58';
import { detectAssetKind, editionAddress } from '@/lib/local-burn/detect';
import {
  AssetNotFoundError,
  MalformedDasResponseError,
  NotAnNftError,
} from '@/lib/local-burn/errors';
import type { DasAsset } from '@/lib/local-burn/types';
import { u64le } from '@/lib/programs';
import { RpcUnavailableError } from '@/lib/server-rpc';
import { RPC_URL, mainnet, mockRpc } from '../helpers';

const MASTER_EDITION = { data: [Buffer.from([6]).toString('base64'), 'base64'] };
const PRINT_EDITION = { data: [Buffer.from([1]).toString('base64'), 'base64'] };

function mockAsset(asset: unknown, accounts: unknown[] = [null, null, null, MASTER_EDITION]) {
  return mockRpc({ getAsset: asset, getMultipleAccounts: { value: accounts } });
}
const kindOf = async () => (await detectAssetKind('any', RPC_URL)).kind.kind;

describe('detectAssetKind', () => {
  it.each([
    ['regular', 'regular'],
    ['pnft', 'pnft'],
    ['core', 'core'],
    ['cnft-v1', 'cnft'],
    ['cnft-v2', 'cnft'],
  ])('recognizes a real %s asset', async (fixture, kind) => {
    mockAsset(mainnet(`asset-${fixture}`));
    expect(await kindOf()).toBe(kind);
  });

  it('refuses a real Core collection: it is a container, not an NFT', async () => {
    mockAsset(mainnet('asset-core-collection'));
    await expect(kindOf()).rejects.toBeInstanceOf(NotAnNftError);
  });

  it('decodes cNFT hashes to the bytes the tree committed to', async () => {
    const asset = mainnet<DasAsset>('asset-cnft-v1');
    mockAsset(asset);
    const { kind } = await detectAssetKind(asset.id, RPC_URL);
    if (kind.kind !== 'cnft') throw new Error('not a cNFT');

    const owner = bs58.decode(asset.ownership.owner);
    const leaf = hash([
      Uint8Array.from([1]),
      kind.assetId.toBytes(),
      owner,
      asset.ownership.delegate ? bs58.decode(asset.ownership.delegate) : owner,
      u64le(BigInt(kind.leafIndex)),
      kind.dataHash,
      kind.creatorHash,
    ]);
    expect(bs58.encode(leaf)).toBe(asset.compression?.asset_hash);
  });

  it('reads everything a V2 leaf commits to', async () => {
    const asset = mainnet<DasAsset>('asset-cnft-v2');
    mockAsset(asset);
    const { kind } = await detectAssetKind(asset.id, RPC_URL);
    if (kind.kind !== 'cnft' || !kind.v2?.collection) throw new Error('not a V2 cNFT');

    const owner = bs58.decode(asset.ownership.owner);
    const leaf = hash([
      Uint8Array.from([2]),
      kind.assetId.toBytes(),
      owner,
      owner,
      u64le(BigInt(kind.leafIndex)),
      kind.dataHash,
      kind.creatorHash,
      hash(kind.v2.collection.toBytes()),
      kind.v2.assetDataHash,
      Uint8Array.from([kind.v2.flags]),
    ]);
    expect(bs58.encode(leaf)).toBe(asset.compression?.asset_hash);
  });

  it.each([{ flags: undefined }, { flags: 8 }, { asset_data_hash: undefined }])(
    'refuses a V2 cNFT it cannot fully read: %o',
    async (unreadable) => {
      const asset = mainnet<DasAsset>('asset-cnft-v2');
      mockAsset({ ...asset, compression: { ...asset.compression, ...unreadable } });
      await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
    },
  );

  it('refuses a cNFT whose hash is not 32 bytes', async () => {
    const asset = mainnet<DasAsset>('asset-cnft-v1');
    mockAsset({ ...asset, compression: { ...asset.compression, data_hash: 'abc' } });
    await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
  });

  it('refuses a cNFT with missing tree data', async () => {
    mockAsset({ ...mainnet<DasAsset>('asset-cnft-v1'), compression: { compressed: true } });
    await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
  });

  it('reads a numbered print and the original it came from', async () => {
    const [account] = Object.values(mainnet('accounts-print-edition'));
    mockAsset(mainnet('asset-print-edition'), [null, null, null, account]);
    const { kind } = await detectAssetKind('any', RPC_URL);
    const original = mainnet<DasAsset>('asset-print-original');
    expect(kind).toMatchObject({
      kind: 'print-edition',
      number: 44n,
      originalEdition: editionAddress(original.id),
      programmable: false,
    });
  });

  it('refuses a print whose account is cut short', async () => {
    mockAsset(mainnet('asset-print-edition'), [null, null, null, PRINT_EDITION]);
    await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
  });

  describe('inscribed NFTs', () => {
    type Account = { owner: string; data: [string, string] };

    /** Answers by address, so looking in the wrong place finds nothing. */
    const detect = async (name: string, change: (accounts: Account[]) => void = () => {}) => {
      const accounts = mainnet<Record<string, Account | null>>(`accounts-${name}`);
      change(Object.values(accounts).filter((account) => account !== null));
      const asset = mainnet<DasAsset>(`asset-${name}`);
      mockRpc({
        getAsset: asset,
        getMultipleAccounts: ([addresses]: [string[]]) => ({
          value: addresses.map((address) => accounts[address] ?? null),
        }),
      });
      const { kind } = await detectAssetKind(asset.id, RPC_URL);
      return 'solanaInscriptions' in kind ? kind.solanaInscriptions : kind.kind;
    };
    const METAPLEX = '1NSCRfGeyo7wPUazGbaPBUsTM49e1k2aXewHGARfzSo';
    const LIBREPLEX = 'inscokhJarcjaEs59QbQ7hYjrKz25LEPRfCbP8EmdUp';
    const edit = (account: Account | undefined, change: (data: Buffer) => Buffer) => {
      if (!account) throw new Error('fixture has no such account');
      account.data[0] = change(Buffer.from(account.data[0], 'base64')).toString('base64');
    };

    it('finds what DAS leaves out, and whether it is locked', async () => {
      expect(await detect('inscribed-metaplex')).toEqual([{ standard: 'Metaplex', locked: true }]);
      expect(await detect('inscribed-libreplex')).toEqual([
        { standard: 'LibrePlex', locked: false },
      ]);
    });

    it('never says locked while someone still has authority', async () => {
      const withAuthority = await detect('inscribed-metaplex', (accounts) =>
        edit(accounts.filter((account) => account.owner === METAPLEX)[1], (data) =>
          Buffer.concat([
            data.subarray(0, 45),
            Buffer.from([1, 0, 0, 0]),
            Buffer.alloc(32, 7),
            data.subarray(49),
          ]),
        ),
      );
      expect(withAuthority).toEqual([{ standard: 'Metaplex', locked: false }]);

      const cutShort = await detect('inscribed-metaplex', (accounts) =>
        edit(accounts.filter((account) => account.owner === METAPLEX)[1], (data) =>
          data.subarray(0, 40),
        ),
      );
      expect(cutShort).toEqual([{ standard: 'Metaplex', locked: false }]);
    });

    it('says locked once LibrePlex hands the authority to the system program', async () => {
      const locked = await detect('inscribed-libreplex', (accounts) =>
        edit(
          accounts.find((account) => account.owner === LIBREPLEX),
          (data) => Buffer.from(data).fill(0, 8, 40),
        ),
      );
      expect(locked).toEqual([{ standard: 'LibrePlex', locked: true }]);
    });

    it('ignores an address that merely received SOL', async () => {
      const funded = await detect('inscribed-metaplex', (accounts) => {
        for (const account of accounts) {
          if (account.owner === METAPLEX) account.owner = '11111111111111111111111111111111';
        }
      });
      expect(funded).toEqual([]);
    });

    it('still finds the inscription when the NFT is a numbered print', async () => {
      const [print] = Object.values(mainnet<Record<string, Account>>('accounts-print-edition'));
      const found = await detect('inscribed-metaplex', (accounts) => {
        const edition = accounts.find((account) => account.owner.startsWith('metaq'));
        edit(edition, () => Buffer.from(print?.data[0] ?? '', 'base64'));
      });
      expect(found).toEqual([{ standard: 'Metaplex', locked: true }]);
    });
  });

  it('refuses when the inscription check returns nothing', async () => {
    mockAsset(mainnet('asset-regular'), []);
    await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
  });

  it('refuses fungible tokens and missing assets', async () => {
    mockAsset(mainnet('asset-fungible'));
    await expect(kindOf()).rejects.toBeInstanceOf(NotAnNftError);
    mockAsset(null);
    await expect(kindOf()).rejects.toBeInstanceOf(AssetNotFoundError);
  });

  it('reports a dead RPC without revealing its key', async () => {
    global.fetch = jest.fn(async () => new Response('no', { status: 401 })) as typeof fetch;
    const error = await detectAssetKind('any', RPC_URL).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RpcUnavailableError);
    expect(String(error)).not.toContain('SECRET');
  });
});
