/**
 * Decides whether a confirmed transaction is a teleburn.
 *
 * A memo alone proves nothing: anyone can send a memo that names someone else's mint. It counts
 * only when the same successful transaction also destroyed the asset.
 */

import bs58 from 'bs58';
import {
  BUBBLEGUM_PROGRAM,
  MEMO_PROGRAM,
  MPL_CORE_PROGRAM,
  burnedCnft,
  burnedCoreAsset,
} from './programs';
import { INCINERATOR, parseAnyTeleburnMemo, type MemoParseResult } from './teleburn';
import { rpcCall } from './server-rpc';

interface RawInstruction {
  programIdIndex: number;
  accounts: number[];
  data: string;
}

interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

/** What `fetchTransaction` returns. */
export interface RawTransaction {
  blockTime?: number | null;
  transaction: {
    message: {
      header: { numRequiredSignatures: number };
      accountKeys: string[];
      instructions: RawInstruction[];
    };
  };
  meta: {
    err: unknown;
    innerInstructions?: Array<{ instructions: RawInstruction[] }> | null;
    loadedAddresses?: { writable: string[]; readonly: string[] };
    preTokenBalances?: TokenBalance[] | null;
    postTokenBalances?: TokenBalance[] | null;
  } | null;
}

export interface Teleburn extends MemoParseResult {
  memo: string;
  /** Mint address, or asset id for a compressed or Core NFT. */
  asset: string;
  blockTime: number | null;
  /** The fee payer, who must have signed. */
  burner: string;
}

/** Every account a transaction names, in the order its instructions index them. */
export function accountKeysOf({ transaction, meta }: RawTransaction): string[] {
  const { writable = [], readonly = [] } = meta?.loadedAddresses ?? {};
  return [...transaction.message.accountKeys, ...writable, ...readonly];
}

/** Assets without a mint: the burn instruction itself is the evidence. */
const BURN_READERS: Record<
  string,
  (data: Uint8Array, accounts: string[], signers: string[]) => string | null
> = {
  [BUBBLEGUM_PROGRAM.toBase58()]: burnedCnft,
  [MPL_CORE_PROGRAM.toBase58()]: burnedCoreAsset,
};

export function extractTeleburn(tx: RawTransaction): Teleburn | null {
  if (!tx.meta || tx.meta.err !== null) return null;

  const { message } = tx.transaction;
  const keys = accountKeysOf(tx);
  const signers = keys.slice(0, message.header.numRequiredSignatures);

  const memos = message.instructions
    .filter((ix) => keys[ix.programIdIndex] === MEMO_PROGRAM.toBase58())
    .flatMap((ix) => {
      const memo = new TextDecoder().decode(bs58.decode(ix.data));
      try {
        return [{ ...parseAnyTeleburnMemo(memo), memo }];
      } catch {
        return [];
      }
    });
  const [memo, ...otherMemos] = memos;
  if (!memo || otherMemos.length > 0) return null;

  const inner = (tx.meta.innerInstructions ?? []).flatMap((group) => group.instructions);
  const burnedByInstruction = [...message.instructions, ...inner].flatMap((ix) => {
    const readBurn = BURN_READERS[keys[ix.programIdIndex] ?? ''];
    const accounts = ix.accounts.map((index) => keys[index] ?? '');
    return readBurn?.(bs58.decode(ix.data), accounts, signers) ?? [];
  });

  const burned = [
    ...burnedByInstruction,
    ...burnedMints(
      tx.meta.preTokenBalances,
      tx.meta.postTokenBalances,
      signers,
      memo.format !== 'v1',
    ),
  ];
  const [asset, ...otherAssets] = burned;
  if (!asset || otherAssets.length > 0) return null;

  return { ...memo, asset, blockTime: tx.blockTime ?? null, burner: keys[0] ?? '' };
}

/** Mints whose single token existed before the transaction and nowhere after it, burned by its holder. */
function burnedMints(
  pre: TokenBalance[] | null | undefined,
  post: TokenBalance[] | null | undefined,
  signers: string[],
  incineratorCounts: boolean,
): string[] {
  const total = (balances: TokenBalance[], mint: string) =>
    balances
      .filter((b) => b.mint === mint)
      .reduce((sum, b) => sum + BigInt(b.uiTokenAmount.amount), 0n);

  const held = (balances: TokenBalance[] | null | undefined) =>
    (balances ?? []).filter((b) => !(incineratorCounts && b.owner === INCINERATOR.toBase58()));
  const before = held(pre);
  const after = held(post);
  const nftMints = new Set(before.filter((b) => b.uiTokenAmount.decimals === 0).map((b) => b.mint));
  // A delegate can burn a token that somebody else holds. Only the holder can teleburn.
  const holderSigned = (mint: string) =>
    before.some(
      (b) => b.mint === mint && b.uiTokenAmount.amount === '1' && signers.includes(b.owner ?? ''),
    );
  return [...nftMints].filter(
    (mint) => total(before, mint) === 1n && total(after, mint) === 0n && holderSigned(mint),
  );
}

/** Solana refuses to return a transaction newer than the version named here. */
const NEWEST_READABLE_VERSION = 1;

export function fetchTransaction(
  rpcUrl: string,
  signature: string,
): Promise<RawTransaction | null> {
  return rpcCall(rpcUrl, 'getTransaction', [
    signature,
    {
      encoding: 'json',
      commitment: 'confirmed',
      maxSupportedTransactionVersion: NEWEST_READABLE_VERSION,
    },
  ]);
}

interface SignatureInfo {
  signature: string;
  err: unknown;
  memo?: string | null;
}

export interface FoundTeleburn extends Teleburn {
  signature: string;
}

const MEMO_HINT = /teleburn:|kiln/i;
/** Only these formats ever left the token in existence. */
export const LEGACY_MEMO_HINT = /kiln/i;
const SIGNATURE_LIMIT = 1_000;
const MAX_TRANSACTIONS = 40;
const BATCH = 8;

/** Teleburns among an address's recent signatures, newest first. `complete` is false if some were not read. */
export async function findTeleburns(
  rpcUrl: string,
  address: string,
  maxTransactions = MAX_TRANSACTIONS,
  memoHint = MEMO_HINT,
): Promise<{ teleburns: FoundTeleburn[]; complete: boolean }> {
  const infos = await rpcCall<SignatureInfo[]>(rpcUrl, 'getSignaturesForAddress', [
    address,
    { limit: SIGNATURE_LIMIT },
  ]);
  const candidates = infos
    .filter((info) => info.err === null && memoHint.test(info.memo ?? ''))
    .map((info) => info.signature);
  const teleburns = await readTeleburns(rpcUrl, candidates.slice(0, maxTransactions));
  return {
    teleburns,
    complete: infos.length < SIGNATURE_LIMIT && candidates.length <= maxTransactions,
  };
}

export async function readTeleburns(
  rpcUrl: string,
  signatures: string[],
): Promise<FoundTeleburn[]> {
  const found: FoundTeleburn[] = [];
  for (let i = 0; i < signatures.length; i += BATCH) {
    // oxlint-disable-next-line no-await-in-loop -- batched so one request cannot flood the RPC
    const batch = await Promise.all(
      signatures.slice(i, i + BATCH).map(async (signature) => {
        const tx = await fetchTransaction(rpcUrl, signature);
        const teleburn = tx && extractTeleburn(tx);
        return teleburn ? [{ ...teleburn, signature }] : [];
      }),
    );
    found.push(...batch.flat());
  }
  return found;
}
