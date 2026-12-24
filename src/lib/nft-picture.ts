import type { DasAsset } from './local-burn/types';

const IMAGE_SERVER = 'cdn.helius-rpc.com';
const FULL_SIZE = '/cdn-cgi/image//';
const SMALL = '/cdn-cgi/image/width=192/';

/** The address of Helius's copy of an NFT's picture, or null. No other host is ever answered (ADR-0020). */
export function pictureUrl(asset: Pick<DasAsset, 'content'>): string | null {
  for (const { cdn_uri } of asset.content?.files ?? []) {
    const allowed = onImageServer(cdn_uri);
    if (allowed !== null) return allowed.replace(FULL_SIZE, SMALL);
  }
  return null;
}

function onImageServer(address: unknown): string | null {
  if (typeof address !== 'string') return null;
  try {
    const { protocol, host, username, password, href } = new URL(address);
    const isAllowed =
      protocol === 'https:' && host === IMAGE_SERVER && username === '' && password === '';
    return isAllowed ? href : null;
  } catch {
    return null;
  }
}
