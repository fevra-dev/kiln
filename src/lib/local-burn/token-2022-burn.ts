/**
 * Token-2022 NFTs. Most tokens that look like one are liquidity positions, so only the Wen New
 * Standard is allowed. See docs/superpowers/specs/2026-12-23-token-2022-wns-design.md
 */

import { transactionBuilder, type TransactionBuilder, type Umi } from '@metaplex-foundation/umi';
import { fromWeb3JsInstruction } from '@metaplex-foundation/umi-web3js-adapters';
import { createBurnCheckedInstruction, createCloseAccountInstruction } from '@solana/spl-token';
import type { PublicKey } from '@solana/web3.js';
import { TOKEN_2022_PROGRAM, WNS_MANAGER, associatedTokenAddress } from '../programs';
import { rpcCall } from '../server-rpc';
import {
  AlreadyBurnedError,
  AssetFrozenError,
  MalformedDasResponseError,
  NotAnNftError,
  NotOwnerError,
  Token2022NotAllowedError,
} from './errors';
import { withComputeBudget, withSplMemoString } from './ix-helpers';
import { buildRetireMemo } from './memo';
import type { NftKind } from './types';

const TOKEN_2022_BURN_COMPUTE_UNITS = 100_000;

interface MintInfo {
  supply: string;
  decimals: number;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  extensions?: Array<{ extension: string }>;
}

interface TokenAccountInfo {
  state: string;
  tokenAmount: { amount: string };
}

/** Null if the mint does not belong to Token-2022. */
export async function classifyToken2022(mint: PublicKey, rpcUrl: string): Promise<NftKind | null> {
  const info = await readToken2022<MintInfo>(mint, rpcUrl);
  if (!info) return null;
  if (info.supply === '0') throw new AlreadyBurnedError();
  if (info.supply !== '1' || info.decimals !== 0) throw new NotAnNftError();

  const manager = WNS_MANAGER.toBase58();
  const nobodyElseCanMint = info.mintAuthority === null || info.mintAuthority === manager;
  if (info.freezeAuthority !== manager || !nobodyElseCanMint) throw new Token2022NotAllowedError();
  if (info.extensions?.some(({ extension }) => extension === 'groupPointer')) {
    throw new NotAnNftError('a Wen New Standard collection');
  }
  return { kind: 'token-2022', mint };
}

export async function buildToken2022Burn(args: {
  umi: Umi;
  kindInfo: Extract<NftKind, { kind: 'token-2022' }>;
  inscriptionId: string;
  ownerPubkey: PublicKey;
  priorityMicrolamports: number;
  rpcUrl: string;
}): Promise<TransactionBuilder> {
  const { mint } = args.kindInfo;
  const owner = args.ownerPubkey;
  const account = associatedTokenAddress(mint, owner, TOKEN_2022_PROGRAM);

  const held = await readToken2022<TokenAccountInfo>(account, args.rpcUrl);
  if (held?.tokenAmount.amount !== '1') throw new NotOwnerError();
  if (held.state !== 'initialized') throw new AssetFrozenError();

  const instructions = [
    createBurnCheckedInstruction(account, mint, owner, 1, 0, [], TOKEN_2022_PROGRAM),
    createCloseAccountInstruction(account, owner, owner, [], TOKEN_2022_PROGRAM),
  ];
  const budget = withComputeBudget(args.umi, transactionBuilder(), {
    cu: TOKEN_2022_BURN_COMPUTE_UNITS,
    microLamports: args.priorityMicrolamports,
  });
  return withSplMemoString(
    budget.add(
      instructions.map((ix) => ({
        instruction: fromWeb3JsInstruction(ix),
        signers: [],
        bytesCreatedOnChain: 0,
      })),
    ),
    buildRetireMemo({ inscriptionId: args.inscriptionId }),
  );
}

async function readToken2022<Info>(address: PublicKey, rpcUrl: string): Promise<Info | null> {
  const { value } = await rpcCall<{
    value: { owner: string; data: { parsed?: { info: Info } } } | null;
  }>(rpcUrl, 'getAccountInfo', [
    address.toBase58(),
    { encoding: 'jsonParsed', commitment: 'confirmed' },
  ]);
  if (value?.owner !== TOKEN_2022_PROGRAM.toBase58()) return null;
  if (!value.data.parsed) throw new MalformedDasResponseError('unreadable Token-2022 account');
  return value.data.parsed.info;
}
