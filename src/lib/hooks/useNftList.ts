'use client';

import { useEffect, useState } from 'react';
import type { NftList } from '@/lib/nft-list';
import { postJson } from '@/lib/post-json';

type Answer = 'loading' | 'failed' | NftList;

/** The NFTs of one wallet. The caller starts afresh for another wallet, with `key`. */
export function useNftList(wallet: string | null): Answer | null {
  const [answer, setAnswer] = useState<Answer>('loading');

  useEffect(() => {
    if (wallet === null) return;
    const abort = new AbortController();
    const learn = (learned: Answer) => {
      if (!abort.signal.aborted) setAnswer(learned);
    };
    postJson<NftList>('/api/nfts', { wallet }, abort.signal).then(learn, () => learn('failed'));
    return () => abort.abort();
  }, [wallet]);

  return wallet === null ? null : answer;
}
