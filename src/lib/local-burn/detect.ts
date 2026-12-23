/**
 * Asset detection — DAS-driven, returns NftKind discriminated union.
 * See: docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md §4
 */

import { PublicKey } from '@solana/web3.js';
import { publicKeyBytes } from '@metaplex-foundation/umi';
import {
  LIBREPLEX_INSCRIPTION_PROGRAM,
  MPL_INSCRIPTION_PROGRAM,
  TOKEN_METADATA_PROGRAM,
} from '../programs';
import { RpcResponseError, rpcCall } from '../server-rpc';
import type { NftKind, DasAsset } from './types';
import { AssetNotFoundError, MalformedDasResponseError, NotAnNftError } from './errors';

/** Token Metadata's `Key::EditionV1`: the account of a numbered print, not of a master edition. */
const PRINT_EDITION_KEY = 1;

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
    return iface === 'MplBubblegumV2'
      ? { kind: 'cnft-v2', assetId: new PublicKey(asset.id) }
      : classifyCnft(asset, asset.compression);
  }

  // DAS labels some fungible tokens "Custom" (USDC is one), so the numbers decide, not the label.
  const { supply = 1, decimals = 0 } = asset.token_info ?? {};
  if (supply > 1 || decimals > 0) throw new NotAnNftError();

  switch (iface) {
    case 'ProgrammableNFT':
    case 'V1_NFT':
    case 'V1_PRINT':
    case 'V2_NFT':
      return classifyTokenMetadataNft(new PublicKey(asset.id), iface, rpcUrl);
    case 'MplCoreAsset':
    case 'MplCoreCollection':
      return { kind: 'core', assetId: new PublicKey(asset.id) };
    case 'FungibleToken':
    case 'FungibleAsset':
      throw new NotAnNftError();
    default:
      return { kind: 'unknown', daInterface: iface, identifier: asset.id };
  }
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
  };
}

function decodeHash(field: string, value: string | undefined): Uint8Array {
  try {
    return publicKeyBytes(value ?? '');
  } catch {
    throw new MalformedDasResponseError(`${field} is not 32 bytes of base58`);
  }
}

/**
 * DAS reports inscribed NFTs and prints as ordinary NFTs, so their accounts are checked directly.
 * Burning an inscribed NFT as an ordinary one leaves its inscription account behind.
 */
async function classifyTokenMetadataNft(
  mint: PublicKey,
  iface: string,
  rpcUrl: string,
): Promise<NftKind> {
  const seed = (text: string) => new TextEncoder().encode(text);
  const pda = (seeds: Uint8Array[], program: PublicKey) =>
    PublicKey.findProgramAddressSync(seeds, program)[0].toBase58();

  const addresses = [
    pda(
      [seed('Inscription'), MPL_INSCRIPTION_PROGRAM.toBytes(), mint.toBytes()],
      MPL_INSCRIPTION_PROGRAM,
    ),
    pda([seed('inscription_v3'), mint.toBytes()], LIBREPLEX_INSCRIPTION_PROGRAM),
    pda(
      [seed('metadata'), TOKEN_METADATA_PROGRAM.toBytes(), mint.toBytes(), seed('edition')],
      TOKEN_METADATA_PROGRAM,
    ),
  ];
  const { value } = await rpcCall<{ value: Array<{ data: [string, string] } | null> }>(
    rpcUrl,
    'getMultipleAccounts',
    [addresses, { encoding: 'base64', dataSlice: { offset: 0, length: 1 } }],
  );
  if (value?.length !== addresses.length) {
    throw new MalformedDasResponseError('getMultipleAccounts returned the wrong number of rows');
  }
  const [mplInscription, libreplexInscription, edition] = value;

  if (mplInscription) return { kind: 'mpl-inscription', mint };
  if (libreplexInscription) return { kind: 'libreplex-inscription', mint };
  if (edition && Buffer.from(edition.data[0], 'base64')[0] === PRINT_EDITION_KEY) {
    return { kind: 'print-edition', mint };
  }
  return { kind: iface === 'ProgrammableNFT' ? 'pnft' : 'regular', mint };
}
