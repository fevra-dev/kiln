import { hash } from '@metaplex-foundation/mpl-bubblegum';
import bs58 from 'bs58';
import { detectAssetKind } from '@/lib/local-burn/detect';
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

function mockAsset(asset: unknown, accounts: unknown[] = [null, null, MASTER_EDITION]) {
  return mockRpc({ getAsset: asset, getMultipleAccounts: { value: accounts } });
}
const kindOf = async () => (await detectAssetKind('any', RPC_URL)).kind.kind;

describe('detectAssetKind', () => {
  it.each([
    ['regular', 'regular'],
    ['pnft', 'pnft'],
    ['core', 'core'],
    ['cnft-v1', 'cnft'],
    ['cnft-v2', 'cnft-v2'],
  ])('recognizes a real %s asset', async (fixture, kind) => {
    mockAsset(mainnet(`asset-${fixture}`));
    expect(await kindOf()).toBe(kind);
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

  it('refuses a cNFT whose hash is not 32 bytes', async () => {
    const asset = mainnet<DasAsset>('asset-cnft-v1');
    mockAsset({ ...asset, compression: { ...asset.compression, data_hash: 'abc' } });
    await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
  });

  it('refuses a cNFT with missing tree data', async () => {
    mockAsset({ ...mainnet<DasAsset>('asset-cnft-v1'), compression: { compressed: true } });
    await expect(kindOf()).rejects.toBeInstanceOf(MalformedDasResponseError);
  });

  it('tells a numbered print apart from its master', async () => {
    mockAsset(mainnet('asset-print-edition'), [null, null, PRINT_EDITION]);
    expect(await kindOf()).toBe('print-edition');
  });

  it('spots inscribed NFTs that DAS reports as ordinary ones', async () => {
    mockAsset(mainnet('asset-regular'), [MASTER_EDITION, null, MASTER_EDITION]);
    expect(await kindOf()).toBe('mpl-inscription');
    mockAsset(mainnet('asset-regular'), [null, MASTER_EDITION, MASTER_EDITION]);
    expect(await kindOf()).toBe('libreplex-inscription');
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
