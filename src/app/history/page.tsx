'use client';

/** The teleburns a connected wallet has made. */

import { useWallet } from '@solana/wallet-adapter-react';
import { useEffect, useState } from 'react';
import { Working } from '@/components/kiln/Working';
import { PageHeader } from '@/components/ui/PageHeader';
import { shorten } from '@/components/ui/ShortId';
import { linkClass, TextLink } from '@/components/ui/TextLink';
import { WalletRow } from '@/components/wallet/WalletRow';
import type { FoundTeleburn } from '@/lib/burn-proof';
import { displayTime } from '@/lib/display-text';
import { downloadJson } from '@/lib/download-json';
import { postJson } from '@/lib/post-json';

interface History {
  teleburns: FoundTeleburn[];
  complete: boolean;
}

export default function HistoryPage() {
  const { publicKey } = useWallet();
  const wallet = publicKey?.toBase58() ?? null;

  return (
    <>
      <PageHeader />
      <main className="mx-auto flex w-full max-w-[760px] flex-col gap-8 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <h1 className="text-lg font-bold sm:text-xl">My teleburns</h1>
        <WalletRow />
        {wallet !== null && <Teleburns key={wallet} wallet={wallet} />}
      </main>
    </>
  );
}

function Teleburns({ wallet }: { wallet: string }) {
  const [history, setHistory] = useState<History | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `asked` asks again
  useEffect(() => {
    const abort = new AbortController();
    setProblem(null);
    postJson<History>('/api/history', { wallet }, abort.signal).then(
      (answer) => !abort.signal.aborted && setHistory(answer),
      (error: Error) => !abort.signal.aborted && setProblem(error.message),
    );
    return () => abort.abort();
  }, [wallet, asked]);

  if (problem !== null) {
    return (
      <div role="alert">
        <p>{problem}</p>
        <button type="button" onClick={() => setAsked(asked + 1)} className={linkClass}>
          Retry
        </button>
      </div>
    );
  }
  if (history === null) return <Working>Reading its history on Solana…</Working>;

  const { teleburns, complete } = history;
  const isEmpty = teleburns.length === 0;

  return (
    <div>
      <div role="status">
        {!isEmpty && (
          <p>
            {teleburns.length} {teleburns.length === 1 ? 'teleburn' : 'teleburns'}
          </p>
        )}
        {isEmpty && complete && <p>No teleburns found for this wallet.</p>}
        {!complete && (
          <p>This wallet has a long history, so older teleburns may be missing from this list.</p>
        )}
      </div>
      {isEmpty ? (
        <TextLink href="/teleburn">Start a teleburn</TextLink>
      ) : (
        <>
          <ul className="mt-4 border-t border-line">
            {teleburns.map((burn) => (
              <li
                key={burn.signature}
                className="flex flex-wrap items-center gap-x-8 border-b border-line py-2"
              >
                <span title={burn.asset}>
                  <span className="text-quiet">NFT </span>
                  {shorten(burn.asset)}
                </span>
                <span>
                  <span className="text-quiet">replaced by </span>
                  <TextLink href={`https://ordinals.com/inscription/${burn.inscriptionId}`}>
                    {shorten(burn.inscriptionId)}
                  </TextLink>
                </span>
                {burn.blockTime !== null && <span>{displayTime(burn.blockTime)}</span>}
                <TextLink href={`/verify?nft=${burn.asset}`}>Proof</TextLink>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => downloadHistory(wallet, teleburns)}
            className={linkClass}
          >
            Download this list
          </button>
        </>
      )}
    </div>
  );
}

function downloadHistory(wallet: string, teleburns: FoundTeleburn[]) {
  downloadJson(`kiln-teleburns-${wallet.slice(0, 8)}-${Date.now()}.json`, {
    wallet,
    exportedAt: new Date().toISOString(),
    count: teleburns.length,
    teleburns: teleburns.map(({ signature, asset, inscriptionId, blockTime, memo }) => ({
      signature,
      mint: asset,
      inscriptionId,
      blockTime,
      date: blockTime === null ? null : new Date(blockTime * 1000).toISOString(),
      memo,
    })),
  });
}
