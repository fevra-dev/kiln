import { displayText } from './display-text';
import type { DasAsset } from './local-burn/types';
import { pictureUrl } from './nft-picture';
import { rpcCall } from './server-rpc';

const PAGE_SIZE = 1000;

export interface ListedNft {
  id: string;
  /** Anyone can choose a name: never trust it. */
  name: string | null;
  picture: string | null;
}

export interface NftList {
  nfts: ListedNft[];
  /** False when the wallet may hold more than one page. */
  complete: boolean;
}

/** A convenience, never a check: it may hold things Kiln refuses, and it may miss some. */
export async function listNfts(rpcUrl: string, wallet: string): Promise<NftList> {
  const { items } = await rpcCall<{ items: DasAsset[] }>(rpcUrl, 'searchAssets', {
    ownerAddress: wallet,
    burnt: false,
    page: 1,
    limit: PAGE_SIZE,
  });
  const nfts = items.filter(({ burnt }) => !burnt).map(listed);
  return { nfts, complete: items.length < PAGE_SIZE };
}

export async function lookUpNft(rpcUrl: string, mint: string): Promise<ListedNft | null> {
  const asset = await rpcCall<DasAsset | null>(rpcUrl, 'getAsset', { id: mint });
  return asset && listed(asset);
}

function listed(asset: DasAsset): ListedNft {
  return {
    id: asset.id,
    name: displayText(asset.content?.metadata?.name),
    picture: pictureUrl(asset),
  };
}
