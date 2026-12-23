/**
 * cNFT burn path. Uses @metaplex-foundation/mpl-bubblegum for the burn
 * instruction and DAS getAssetProof for the Merkle proof.
 * See: docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md §5
 */

import { PublicKey } from '@solana/web3.js';
import { LeafSchemaV2Flags, burn, burnV2 } from '@metaplex-foundation/mpl-bubblegum';
import {
  transactionBuilder,
  publicKey,
  publicKeyBytes,
  createNoopSigner,
  type Umi,
  type TransactionBuilder,
} from '@metaplex-foundation/umi';
import { fetchAsset } from './detect';
import { withComputeBudget, withSplMemoString } from './ix-helpers';
import { buildRetireMemo } from './memo';
import { fetchAssetProof, fetchTreeCanopyDepth, sliceProof } from './cnft-proof';
import { AssetFrozenError, CnftDelegatedError, CnftTooDeepError } from './errors';
import type { DasAsset, NftKind } from './types';

const CNFT_BURN_COMPUTE_UNITS = 300_000;
const FROZEN = LeafSchemaV2Flags.FrozenByOwner | LeafSchemaV2Flags.FrozenByPermDelegate;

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

  const { v2 } = args.kindInfo;
  if (v2 && (v2.flags & FROZEN || (await isCollectionFrozen(v2.collection, args.rpcUrl)))) {
    throw new AssetFrozenError();
  }

  // Fetch fresh proof (network call)
  const proof = await fetchAssetProof(args.kindInfo.assetId, args.rpcUrl);

  // Determine canopy depth and slice the proof
  const canopyDepth = await fetchTreeCanopyDepth(args.kindInfo.tree, args.umi, args.rpcUrl);
  const slicedProof = sliceProof(proof.proof, canopyDepth);

  const leaf = {
    merkleTree: publicKey(args.kindInfo.tree.toBase58()),
    root: publicKeyBytes(proof.root),
    dataHash: args.kindInfo.dataHash,
    creatorHash: args.kindInfo.creatorHash,
    nonce: args.kindInfo.leafIndex,
    index: args.kindInfo.leafIndex,
    proof: slicedProof.map((node) => publicKey(node)),
  };
  const owner = createNoopSigner(publicKey(args.ownerPubkey.toBase58()));
  const burnLeaf = v2
    ? burnV2(args.umi, {
        ...leaf,
        payer: owner,
        leafOwner: owner.publicKey,
        assetDataHash: v2.assetDataHash,
        flags: v2.flags,
        ...(v2.collection && { coreCollection: publicKey(v2.collection.toBase58()) }),
      })
    : burn(args.umi, { ...leaf, leafOwner: owner });

  const tb = withSplMemoString(
    withComputeBudget(args.umi, transactionBuilder(), {
      cu: CNFT_BURN_COMPUTE_UNITS,
      microLamports: args.priorityMicrolamports,
    }).add(burnLeaf),
    buildRetireMemo({ inscriptionId: args.inscriptionId }),
  );
  if (!fitsInOneTransaction(tb, args.umi)) throw new CnftTooDeepError();
  return tb;
}

async function isCollectionFrozen(collection: PublicKey | null, rpcUrl: string): Promise<boolean> {
  if (!collection) return false;
  const { plugins } = await fetchAsset(collection.toBase58(), rpcUrl);
  return plugins?.permanent_freeze_delegate?.data?.frozen === true;
}

/** web3.js throws a RangeError instead of serializing a message larger than a packet. */
function fitsInOneTransaction(tb: TransactionBuilder, umi: Umi): boolean {
  try {
    return tb.fitsInOneTransaction(umi);
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}
