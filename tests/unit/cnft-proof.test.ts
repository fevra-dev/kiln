import { hash } from '@metaplex-foundation/mpl-bubblegum';
import { PublicKey } from '@solana/web3.js';
import bs58 from 'bs58';
import { fetchAssetProof, sliceProof, type AssetProof } from '@/lib/local-burn/cnft-proof';
import { MalformedDasResponseError } from '@/lib/local-burn/errors';
import { RPC_URL, mainnet, mockRpc } from '../helpers';

const ASSET_ID = new PublicKey('JEKNV4n8cUtRG5fS84sVMqYJiuKzbVvnu3pAEWHZusr2');

describe('cNFT proof', () => {
  it('recorded fixture is a genuine proof: leaf and nodes hash to the root', () => {
    const proof = mainnet<AssetProof>('proof-cnft-v1');
    let index = proof.node_index - 2 ** proof.proof.length;
    let node = bs58.decode(proof.leaf);
    for (const sibling of proof.proof.map((p) => bs58.decode(p))) {
      node = hash(index % 2 === 0 ? [node, sibling] : [sibling, node]);
      index = Math.floor(index / 2);
    }
    expect(bs58.encode(node)).toBe(proof.root);
  });

  it('returns the proof, and refuses an empty answer', async () => {
    mockRpc({ getAssetProof: mainnet('proof-cnft-v1') });
    expect((await fetchAssetProof(ASSET_ID, RPC_URL)).proof.length).toBeGreaterThan(0);
    mockRpc({ getAssetProof: null });
    await expect(fetchAssetProof(ASSET_ID, RPC_URL)).rejects.toBeInstanceOf(
      MalformedDasResponseError,
    );
  });

  it('drops the nodes the chain already stores, from the end', () => {
    expect(sliceProof(['a', 'b', 'c', 'd'], 1)).toEqual(['a', 'b', 'c']);
    expect(sliceProof(['a', 'b'], 0)).toEqual(['a', 'b']);
    expect(sliceProof(['a', 'b'], 5)).toEqual([]);
  });
});
