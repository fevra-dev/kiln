/**
 * Asset detection — DAS-driven, returns NftKind discriminated union.
 * See: docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md §4
 */

import { isValidLeafSchemaV2Flags } from '@metaplex-foundation/mpl-bubblegum';
import { PublicKey } from '@solana/web3.js';
import { publicKeyBytes } from '@metaplex-foundation/umi';
import { TOKEN_METADATA_PROGRAM, TOKEN_PROGRAM } from '../programs';
import { RpcResponseError, rpcCall } from '../server-rpc';
import { classifyFtx } from './ftx-burn';
import { classifyToken2022 } from './token-2022-burn';
import type { NftKind, DasAsset } from './types';
import {
  AssetNotFoundError,
  MalformedDasResponseError,
  ManyCopiesError,
  NotAnNftError,
} from './errors';
import {
  INSCRIPTION_BYTES,
  inscriptionAddresses,
  readInscriptions,
  type RawAccount,
} from './solana-inscriptions';

/** Token Metadata's `Key::EditionV1`: the account of a numbered print, not of a master edition. */
const PRINT_EDITION_KEY = 1;
const PRINT_EDITION_BYTES = 1 + 32 + 8;

export async function detectAssetKind(
  mintOrAssetId: string,
  rpcUrl: string,
): Promise<{ kind: NftKind; asset: DasAsset }> {
  const asset = await fetchAsset(mintOrAssetId, rpcUrl);
  return { kind: await classify(asset, rpcUrl), asset };
}

export async function fetchAsset(id: string, rpcUrl: string): Promise<DasAsset> {
  let asset: DasAsset | null;
  try {
    asset = await rpcCall<DasAsset | null>(rpcUrl, 'getAsset', { id });
  } catch (error) {
    if (
      error instanceof RpcResponseError &&
      /recordnotfound|asset not found/i.test(error.rpcMessage)
    ) {
      throw new AssetNotFoundError();
    }
    throw error;
  }
  if (!asset) throw new AssetNotFoundError();
  return asset;
}

async function classify(asset: DasAsset, rpcUrl: string): Promise<NftKind> {
  const iface = typeof asset.interface === 'string' ? asset.interface : '';

  // Compression beats the interface check: a cNFT can report interface 'V1_NFT'.
  if (asset.compression?.compressed === true) {
    return classifyCnft(asset, asset.compression);
  }

  // DAS labels some fungible tokens "Custom" (USDC is one), so the numbers decide, not the label.
  const { supply = 1, decimals = 0 } = asset.token_info ?? {};
  if (decimals > 0) throw new NotAnNftError();
  if (supply > 1) throw new ManyCopiesError();

  // DAS labels Token-2022 tokens like any other NFT, and sometimes returns no token data for them.
  const isCore = iface === 'MplCoreAsset' || iface === 'MplCoreCollection';
  if (!isCore && asset.token_info?.token_program !== TOKEN_PROGRAM.toBase58()) {
    const token2022 = await classifyToken2022(new PublicKey(asset.id), rpcUrl);
    if (token2022) return token2022;
  }

  switch (iface) {
    case 'ProgrammableNFT':
    case 'V1_NFT':
    case 'V1_PRINT':
    case 'V2_NFT':
      return classifyTokenMetadataNft(new PublicKey(asset.id), iface, rpcUrl);
    case 'MplCoreAsset': {
      return {
        kind: 'core',
        assetId: new PublicKey(asset.id),
        collection: collectionOf(asset),
      };
    }
    case 'MplCoreCollection':
      throw new NotAnNftError('a Metaplex Core collection');
    case 'FungibleToken':
    case 'FungibleAsset':
      throw new NotAnNftError();
    default:
      return (
        (await classifyFtx(new PublicKey(asset.id), rpcUrl)) ?? {
          kind: 'unknown',
          daInterface: iface,
          identifier: asset.id,
        }
      );
  }
}

function collectionOf(asset: DasAsset): PublicKey | null {
  const collection = asset.grouping?.find((g) => g.group_key === 'collection')?.group_value;
  return collection ? new PublicKey(collection) : null;
}

function classifyCnft(asset: DasAsset, c: NonNullable<DasAsset['compression']>): NftKind {
  if (!c.tree || c.leaf_id == null) {
    throw new MalformedDasResponseError('compressed asset has no tree or leaf_id');
  }
  return {
    kind: 'cnft',
    assetId: new PublicKey(asset.id),
    tree: new PublicKey(c.tree),
    leafIndex: c.leaf_id,
    dataHash: decodeHash('data_hash', c.data_hash),
    creatorHash: decodeHash('creator_hash', c.creator_hash),
    v2: asset.interface === 'MplBubblegumV2' ? readV2Leaf(asset, c) : null,
  };
}

function readV2Leaf(asset: DasAsset, c: NonNullable<DasAsset['compression']>) {
  const { flags } = c;
  if (flags === undefined || !isValidLeafSchemaV2Flags(flags)) {
    throw new MalformedDasResponseError('compressed asset has unreadable flags');
  }
  return {
    collection: collectionOf(asset),
    assetDataHash: decodeHash('asset_data_hash', c.asset_data_hash),
    flags,
  };
}

function decodeHash(field: string, value: string | undefined): Uint8Array {
  try {
    return publicKeyBytes(value ?? '');
  } catch {
    throw new MalformedDasResponseError(`${field} is not 32 bytes of base58`);
  }
}

/** DAS reports inscribed NFTs and prints as ordinary NFTs, so their accounts are checked directly. */
async function classifyTokenMetadataNft(
  mint: PublicKey,
  iface: string,
  rpcUrl: string,
): Promise<NftKind> {
  const addresses = [...inscriptionAddresses(mint), editionAddress(mint.toBase58())];
  const { value } = await rpcCall<{ value: Array<RawAccount | null> }>(
    rpcUrl,
    'getMultipleAccounts',
    [addresses, { encoding: 'base64', dataSlice: { offset: 0, length: INSCRIPTION_BYTES } }],
  );
  if (value?.length !== addresses.length) {
    throw new MalformedDasResponseError('getMultipleAccounts returned the wrong number of rows');
  }
  const [metaplex, metaplexMetadata, libreplex, edition] = value;

  const solanaInscriptions = readInscriptions(metaplex, metaplexMetadata, libreplex);
  const programmable = iface === 'ProgrammableNFT';

  const editionData = Buffer.from(edition?.data[0] ?? '', 'base64');
  if (editionData[0] === PRINT_EDITION_KEY) {
    return {
      kind: 'print-edition',
      mint,
      solanaInscriptions,
      programmable,
      ...readPrint(editionData),
    };
  }
  return { kind: programmable ? 'pnft' : 'regular', mint, solanaInscriptions };
}

/** After the one-byte key: the original's edition address, then this print's number. */
function readPrint(data: Buffer): { originalEdition: string; number: bigint } {
  if (data.length < PRINT_EDITION_BYTES) {
    throw new MalformedDasResponseError('the print edition account is too short');
  }
  return {
    originalEdition: new PublicKey(data.subarray(1, 33)).toBase58(),
    number: data.readBigUInt64LE(33),
  };
}

export function editionAddress(mint: string): string {
  const seed = (text: string) => new TextEncoder().encode(text);
  return PublicKey.findProgramAddressSync(
    [
      seed('metadata'),
      TOKEN_METADATA_PROGRAM.toBytes(),
      new PublicKey(mint).toBytes(),
      seed('edition'),
    ],
    TOKEN_METADATA_PROGRAM,
  )[0].toBase58();
}
