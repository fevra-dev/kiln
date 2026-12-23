/**
 * cNFT burn path. Uses @metaplex-foundation/mpl-bubblegum for the burn
 * instruction and DAS getAssetProof for the Merkle proof.
 * See: docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md §5
 */

import { PublicKey } from '@solana/web3.js';
import { burn as bubblegumBurn } from '@metaplex-foundation/mpl-bubblegum';
import { setComputeUnitLimit, setComputeUnitPrice } from '@metaplex-foundation/mpl-toolbox';
import {
  transactionBuilder,
  publicKey,
  publicKeyBytes,
  createNoopSigner,
  type Umi,
  type TransactionBuilder,
} from '@metaplex-foundation/umi';
import { withSplMemoString } from './ix-helpers';
import { buildRetireMemo } from './memo';
import { fetchAssetProof, fetchTreeCanopyDepth, sliceProof } from './cnft-proof';
import { CnftDelegatedError, CnftTooDeepError } from './errors';
import type { DasAsset, NftKind } from './types';

const CNFT_BURN_COMPUTE_UNITS = 300_000;
const MAX_TX_SIZE = 1232;
const BASE_TX_BYTES = 280;
const PER_PROOF_NODE_BYTES = 32;

export function estimateCnftBurnSize(slicedProofLength: number): number {
  return BASE_TX_BYTES + slicedProofLength * PER_PROOF_NODE_BYTES;
}

export async function buildCnftBurn(args: {
  umi: Umi;
  asset: DasAsset;
  kindInfo: Extract<NftKind, { kind: 'cnft' }>;
  inscriptionId: string;
  ownerPubkey: PublicKey;
  priorityMicrolamports: number;
  rpcUrl: string;
}): Promise<TransactionBuilder> {
  // Pre-flight: delegate (only block if delegate is set AND different from owner)
  if (
    args.asset.ownership.delegate !== null &&
    args.asset.ownership.delegate !== args.asset.ownership.owner
  ) {
    throw new CnftDelegatedError();
  }

  // Fetch fresh proof (network call)
  const proof = await fetchAssetProof(args.kindInfo.assetId, args.rpcUrl);

  // Determine canopy depth and slice the proof
  const canopyDepth = await fetchTreeCanopyDepth(args.kindInfo.tree, args.umi, args.rpcUrl);
  const slicedProof = sliceProof(proof.proof, canopyDepth);

  // Pre-flight: tx size check
  if (estimateCnftBurnSize(slicedProof.length) > MAX_TX_SIZE) throw new CnftTooDeepError();

  const rootBytes = publicKeyBytes(proof.root);
  const proofPubkeys = slicedProof.map((p) => publicKey(p));

  // Build transaction
  let tb = transactionBuilder();
  tb = tb.add(setComputeUnitLimit(args.umi, { units: CNFT_BURN_COMPUTE_UNITS }));
  tb = tb.add(setComputeUnitPrice(args.umi, { microLamports: args.priorityMicrolamports }));

  const ownerSigner = createNoopSigner(publicKey(args.ownerPubkey.toBase58()));

  tb = tb.add(
    bubblegumBurn(args.umi, {
      leafOwner: ownerSigner,
      merkleTree: publicKey(args.kindInfo.tree.toBase58()),
      root: rootBytes,
      dataHash: args.kindInfo.dataHash,
      creatorHash: args.kindInfo.creatorHash,
      nonce: args.kindInfo.leafIndex,
      index: args.kindInfo.leafIndex,
      proof: proofPubkeys,
    }),
  );

  // Attach teleburn memo (v1.0 format: teleburn:<inscriptionId>)
  const memo = buildRetireMemo({ inscriptionId: args.inscriptionId });
  tb = withSplMemoString(tb, memo);

  return tb;
}
