'use client';

import { useEffect, useState } from 'react';
import type { ListedNft } from '@/lib/nft-list';
import { postJson } from '@/lib/post-json';

/** The name and picture of one NFT, or null while they are unknown. */
export function useNft(mint: string | null): ListedNft | null {
  const [nft, setNft] = useState<ListedNft | null>(null);

  useEffect(() => {
    if (mint === null) return;
    const abort = new AbortController();
    postJson<{ nft: ListedNft | null }>('/api/nft', { mint }, abort.signal).then(
      (answer) => !abort.signal.aborted && setNft(answer.nft),
      () => undefined,
    );
    return () => abort.abort();
  }, [mint]);

  return nft?.id === mint ? nft : null;
}
