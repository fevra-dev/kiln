/**
 * NFTs that FTX issued: one copy, but no edition account, so FTX could mint more. Old liquidity
 * positions look the same, so the issuer decides. See docs/superpowers/specs/2026-12-23-ftx-nfts-design.md
 */

import {
  TokenStandard,
  burnV1,
  deserializeMetadata,
  findMetadataPda,
} from '@metaplex-foundation/mpl-token-metadata';
import { findAssociatedTokenPda } from '@metaplex-foundation/mpl-toolbox';
import {
  createNoopSigner,
  isSome,
  publicKey,
  sol,
  transactionBuilder,
  type TransactionBuilder,
  type Umi,
} from '@metaplex-foundation/umi';
import type { PublicKey } from '@solana/web3.js';
import { FTX_ISSUER, TOKEN_METADATA_PROGRAM, TOKEN_PROGRAM, metadataAddress } from '../programs';
import { rpcCall } from '../server-rpc';
import {
  AlreadyBurnedError,
  MalformedDasResponseError,
  ManyCopiesError,
  NotAnNftError,
} from './errors';
import { withComputeBudget, withSplMemoString } from './ix-helpers';
import { buildRetireMemo } from './memo';
import type { NftKind } from './types';

const FTX_BURN_COMPUTE_UNITS = 100_000;

interface MintAccount {
  owner: string;
  data: { parsed?: { info: MintInfo } };
}

interface MintInfo {
  supply: string;
  decimals: number;
  mintAuthority: string | null;
}

interface MetadataAccount {
  owner: string;
  data: [string, string];
}

/** Null if FTX did not issue it, or if somebody else can mint it. */
export async function classifyFtx(mint: PublicKey, rpcUrl: string): Promise<NftKind | null> {
  const info = await readFtxMint(mint, rpcUrl);
  if (info?.mintAuthority !== FTX_ISSUER.toBase58()) return null;
  if (info.supply === '0') throw new AlreadyBurnedError();
  if (info.decimals !== 0) throw new NotAnNftError();
  if (info.supply !== '1') throw new ManyCopiesError();
  return { kind: 'ftx', mint };
}

/** Null if FTX did not issue it. Only FTX can verify itself as creator; anyone can name it as mint authority. */
export async function readFtxMint(mint: PublicKey, rpcUrl: string): Promise<MintInfo | null> {
  const { value } = await rpcCall<{ value: [MintAccount | null, MetadataAccount | null] }>(
    rpcUrl,
    'getMultipleAccounts',
    [
      [mint.toBase58(), metadataAddress(mint).toBase58()],
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ],
  );
  const [account, metadata] = value;
  const info = account?.data.parsed?.info;
  if (!info || account.owner !== TOKEN_PROGRAM.toBase58()) return null;
  if (metadata?.owner !== TOKEN_METADATA_PROGRAM.toBase58()) return null;
  const data = Buffer.from(metadata.data[0], 'base64');
  // Other people's metadata is never decoded, so a damaged account of theirs cannot cause an error here.
  if (!data.includes(FTX_ISSUER.toBuffer())) return null;
  return verifiedCreators(mint, data).includes(FTX_ISSUER.toBase58()) ? info : null;
}

function verifiedCreators(mint: PublicKey, data: Uint8Array): string[] {
  try {
    const { creators } = deserializeMetadata({
      publicKey: publicKey(metadataAddress(mint).toBase58()),
      owner: publicKey(TOKEN_METADATA_PROGRAM.toBase58()),
      data,
      lamports: sol(0),
      executable: false,
    });
    const listed = isSome(creators) ? creators.value : [];
    return listed.filter(({ verified }) => verified).map(({ address }) => address.toString());
  } catch {
    throw new MalformedDasResponseError('unreadable Token Metadata account');
  }
}

export function buildFtxBurn(args: {
  umi: Umi;
  kindInfo: Extract<NftKind, { kind: 'ftx' }>;
  inscriptionId: string;
  ownerPubkey: PublicKey;
  priorityMicrolamports: number;
}): TransactionBuilder {
  const mint = publicKey(args.kindInfo.mint.toBase58());
  const owner = publicKey(args.ownerPubkey.toBase58());
  const tb = withComputeBudget(args.umi, transactionBuilder(), {
    cu: FTX_BURN_COMPUTE_UNITS,
    microLamports: args.priorityMicrolamports,
  }).add(
    burnV1(args.umi, {
      mint,
      authority: createNoopSigner(owner),
      token: findAssociatedTokenPda(args.umi, { mint, owner })[0],
      metadata: findMetadataPda(args.umi, { mint })[0],
      tokenStandard: TokenStandard.FungibleAsset,
    }),
  );
  return withSplMemoString(tb, buildRetireMemo({ inscriptionId: args.inscriptionId }));
}
