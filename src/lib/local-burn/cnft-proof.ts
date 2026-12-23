/**
 * cNFT proof fetching + canopy depth + slicing.
 * See: docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md §5.3-§5.4
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { ConcurrentMerkleTreeAccount } from '@solana/spl-account-compression';
import type { Umi } from '@metaplex-foundation/umi';
import { rpcCall } from '../server-rpc';
import { MalformedDasResponseError } from './errors';

export interface AssetProof {
  root: string;
  proof: string[];
  node_index: number;
  leaf: string;
  tree_id: string;
}

export async function fetchAssetProof(assetId: PublicKey, rpcUrl: string): Promise<AssetProof> {
  const proof = await rpcCall<AssetProof | null>(rpcUrl, 'getAssetProof', {
    id: assetId.toBase58(),
  });
  if (!proof?.root || !Array.isArray(proof.proof)) {
    throw new MalformedDasResponseError(`no usable proof for ${assetId.toBase58()}`);
  }
  return proof;
}

export async function fetchTreeCanopyDepth(
  treePubkey: PublicKey,
  _umi: Umi,
  rpcUrl: string,
): Promise<number> {
  // _umi is part of the uniform signature but we use a raw web3 Connection
  // here because @solana/spl-account-compression's parser takes a Connection.
  const conn = new Connection(rpcUrl, 'confirmed');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const account = await ConcurrentMerkleTreeAccount.fromAccountAddress(conn as any, treePubkey);
  return account.getCanopyDepth();
}

/**
 * Slice off canopy nodes from the end of the proof.
 * Bubblegum's burn instruction only needs the proof nodes NOT covered
 * by the on-chain canopy.
 */
export function sliceProof(proof: string[], canopyDepth: number): string[] {
  if (canopyDepth <= 0) return [...proof];
  if (canopyDepth >= proof.length) return [];
  return proof.slice(0, proof.length - canopyDepth);
}
