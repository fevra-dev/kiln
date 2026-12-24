/** Builds, decodes and simulates a burn. Nothing is signed or sent. */

import { VersionedTransaction } from '@solana/web3.js';
import {
  checkBurnTransaction,
  type DescribedInstruction,
  type ExpectedBurn,
} from './burn-tx-check';
import { buildBurnMemoTransaction } from './local-burn/build-burn-memo-tx';
import type { SolanaInscription } from './local-burn/solana-inscriptions';
import type { NftKind } from './local-burn/types';
import { rpcCall } from './server-rpc';

export interface DryRunReport {
  timestamp: string;
  mint: string;
  inscriptionId: string;
  nftKind: NftKind['kind'];
  nftName: string | null;
  nftPicture: string | null;
  solanaInscriptions: SolanaInscription[];
  reprintableNumber: string | null;
  reissuableBy: string | null;
  instructions: DescribedInstruction[];
  feeLamports: number;
  unitsConsumed: number;
  logs: string[];
  /** Why the burn would fail, or null if the simulation succeeded. */
  error: string | null;
}

export async function dryRunBurn(burn: ExpectedBurn, rpcUrl: string): Promise<DryRunReport> {
  const built = await buildBurnMemoTransaction({ ...burn, rpcUrl });
  const tx = VersionedTransaction.deserialize(Buffer.from(built.transaction, 'base64'));
  const message = Buffer.from(tx.message.serialize()).toString('base64');

  const [simulation, fee] = await Promise.all([
    rpcCall<{ value: { err: unknown; logs: string[] | null; unitsConsumed?: number } }>(
      rpcUrl,
      'simulateTransaction',
      [built.transaction, { encoding: 'base64', sigVerify: false, commitment: 'confirmed' }],
    ),
    rpcCall<{ value: number | null }>(rpcUrl, 'getFeeForMessage', [
      message,
      { commitment: 'confirmed' },
    ]),
  ]);

  return {
    timestamp: new Date().toISOString(),
    mint: burn.mint,
    inscriptionId: burn.inscriptionId,
    nftKind: built.nftKind,
    nftName: built.nftName,
    nftPicture: built.nftPicture,
    solanaInscriptions: built.solanaInscriptions,
    reprintableNumber: built.reprintableNumber,
    reissuableBy: built.reissuableBy,
    instructions: checkBurnTransaction(tx, burn),
    feeLamports: fee.value ?? 0,
    unitsConsumed: simulation.value.unitsConsumed ?? 0,
    logs: simulation.value.logs ?? [],
    error: explainFailure(simulation.value.err),
  };
}

const NO_FUNDS = ['AccountNotFound', 'InsufficientFundsForFee', 'InvalidAccountForFee'];
const TOKEN_METADATA_LOCKED_TOKEN = 155;
const COMPRESSION_INVALID_ROOT = 6001;

export function explainFailure(err: unknown): string | null {
  if (err === null) return null;
  if (typeof err === 'string' && NO_FUNDS.includes(err)) {
    return "This wallet doesn't have enough SOL to pay the network fee.";
  }
  const code = (err as { InstructionError?: [number, { Custom?: number }] })?.InstructionError?.[1]
    ?.Custom;
  if (code === TOKEN_METADATA_LOCKED_TOKEN) {
    return 'This NFT is locked, usually because it is staked or listed. Unlock it first.';
  }
  if (code === COMPRESSION_INVALID_ROOT) {
    return "This compressed NFT's tree changed during the check. Run the simulation again.";
  }
  return `Solana rejected the simulated burn: ${JSON.stringify(err)}`;
}
