/**
 * Numbered print editions. Burning one updates its original's print count, so the transaction must
 * name the original NFT and the token account that holds it, whoever owns it.
 */

import type { TransactionBuilder, Umi } from '@metaplex-foundation/umi';
import { createNoopSigner, publicKey, transactionBuilder } from '@metaplex-foundation/umi';
import {
  TokenStandard,
  burnV1,
  findEditionMarkerFromEditionNumberPda,
  findMasterEditionPda,
  findMetadataPda,
} from '@metaplex-foundation/mpl-token-metadata';
import { findAssociatedTokenPda } from '@metaplex-foundation/mpl-toolbox';
import type { PublicKey } from '@solana/web3.js';
import { accountKeysOf, type RawTransaction } from '../burn-proof';
import { rpcCall } from '../server-rpc';
import { editionAddress, fetchAsset } from './detect';
import { OriginalNotFoundError } from './errors';
import { withComputeBudget, withSplMemoString } from './ix-helpers';
import { buildRetireMemo } from './memo';
import type { NftKind } from './types';

const PRINT_BURN_COMPUTE_UNITS = 400_000;
const HISTORY_PAGE = 1_000;
const MAX_HISTORY_PAGES = 10;
const TRANSACTIONS_TO_READ = 5;

type PrintKind = Extract<NftKind, { kind: 'print-edition' }>;

export interface PrintOriginal {
  mint: string;
  owner: string;
  tokenAccount: string;
}

/** A print stores only its original's edition address. The mint is in the transaction that printed it. */
export async function findOriginal(print: PrintKind, rpcUrl: string): Promise<PrintOriginal> {
  const mint = await findOriginalMint(print, rpcUrl);
  const { owner } = (await fetchAsset(mint, rpcUrl)).ownership;
  const { value } = await rpcCall<{ value: TokenAccount[] }>(rpcUrl, 'getTokenAccountsByOwner', [
    owner,
    { mint },
    { encoding: 'jsonParsed', commitment: 'confirmed' },
  ]);
  const holder = value.find(({ account }) => account.data.parsed.info.tokenAmount.amount === '1');
  if (!holder) throw new OriginalNotFoundError();
  return { mint, owner, tokenAccount: holder.pubkey };
}

async function findOriginalMint(
  { mint: print, originalEdition }: PrintKind,
  rpcUrl: string,
): Promise<string> {
  const history = await firstTransactions(print.toBase58(), rpcUrl);
  for (const signature of history) {
    // oxlint-disable-next-line no-await-in-loop -- the first transaction is almost always enough
    const tx = await rpcCall<RawTransaction | null>(rpcUrl, 'getTransaction', [
      signature,
      { encoding: 'json', commitment: 'confirmed', maxSupportedTransactionVersion: 0 },
    ]);
    if (!tx) continue;
    const heldMints = (tx.meta?.postTokenBalances ?? []).map((balance) => balance.mint);
    const mint = [...heldMints, ...accountKeysOf(tx)].find(
      (key) => editionAddress(key) === originalEdition,
    );
    if (mint) return mint;
  }
  throw new OriginalNotFoundError();
}

/** Oldest first. Anyone can add newer transactions to an address, but nobody can add older ones. */
async function firstTransactions(address: string, rpcUrl: string): Promise<string[]> {
  const newestFirst: Array<{ signature: string; err: unknown }> = [];
  for (let page = 0; page < MAX_HISTORY_PAGES; page++) {
    const before = newestFirst.at(-1)?.signature;
    // oxlint-disable-next-line no-await-in-loop -- each page starts where the last one ended
    const batch = await rpcCall<typeof newestFirst>(rpcUrl, 'getSignaturesForAddress', [
      address,
      { limit: HISTORY_PAGE, ...(before && { before }) },
    ]);
    newestFirst.push(...batch);
    if (batch.length < HISTORY_PAGE) break;
  }
  return newestFirst
    .filter(({ err }) => err === null)
    .slice(-TRANSACTIONS_TO_READ)
    .reverse()
    .map(({ signature }) => signature);
}

export function buildPrintBurn(args: {
  umi: Umi;
  kindInfo: PrintKind;
  original: PrintOriginal;
  inscriptionId: string;
  ownerPubkey: PublicKey;
  priorityMicrolamports: number;
}): TransactionBuilder {
  const mint = publicKey(args.kindInfo.mint.toBase58());
  const owner = publicKey(args.ownerPubkey.toBase58());
  const originalMint = publicKey(args.original.mint);

  const tb = withComputeBudget(args.umi, transactionBuilder(), {
    cu: PRINT_BURN_COMPUTE_UNITS,
    microLamports: args.priorityMicrolamports,
  }).add(
    burnV1(args.umi, {
      mint,
      authority: createNoopSigner(owner),
      token: findAssociatedTokenPda(args.umi, { mint, owner })[0],
      metadata: findMetadataPda(args.umi, { mint })[0],
      edition: findMasterEditionPda(args.umi, { mint })[0],
      masterEdition: publicKey(args.kindInfo.originalEdition),
      masterEditionMint: originalMint,
      masterEditionToken: publicKey(args.original.tokenAccount),
      editionMarker: findEditionMarkerFromEditionNumberPda(args.umi, {
        mint: originalMint,
        editionNumber: args.kindInfo.number,
      })[0],
      tokenStandard: TokenStandard.NonFungibleEdition,
    }),
  );
  return withSplMemoString(tb, buildRetireMemo({ inscriptionId: args.inscriptionId }));
}

interface TokenAccount {
  pubkey: string;
  account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } };
}
