'use client';

import { Working } from '@/components/kiln/Working';
import { Notice } from '@/components/ui/Notice';
import { ShortId } from '@/components/ui/ShortId';
import { linkClass, TextLink } from '@/components/ui/TextLink';
import { WalletRow } from '@/components/wallet/WalletRow';
import type { Review } from '@/lib/hooks/useReview';
import { type Block, reviewGate } from '@/lib/review-gate';
import { tickText } from '@/lib/review-text';
import { InscriptionPreview } from './InscriptionPreview';
import { NftPicture } from './NftPicture';
import { ReviewNotices, TickBox } from './ReviewNotices';

const LAMPORTS_PER_SOL = 1e9;

/** Everything above the Burn button. A block stands where the button would be. */
export function ReviewStep({ review }: { review: Review }) {
  const { facts, run } = review;
  const { report, mint, inscriptionId } = facts;
  const { block, ticks } = reviewGate(facts);

  return (
    <div className="flex flex-col gap-8">
      <h1 tabIndex={-1} className="outline-none text-lg font-bold sm:text-xl">
        Check this before you burn
      </h1>

      <section aria-labelledby="this-nft">
        <h2 id="this-nft" className="text-quiet">
          This NFT
        </h2>
        <div className="mt-2 flex items-start gap-4">
          <NftPicture src={report?.nftPicture ?? null} size={96} />
          <div className="min-w-0">
            {report && (
              <p className="font-bold [overflow-wrap:anywhere]">
                {report.nftName ?? 'Unnamed NFT'}
              </p>
            )}
            <ShortId full value={mint}>
              <TextLink href={`https://orb.helius.dev/address/${mint}`}>View on Solana</TextLink>
            </ShortId>
          </div>
        </div>
      </section>

      <section aria-labelledby="this-inscription">
        <h2 id="this-inscription" className="text-quiet">
          <span aria-hidden="true">↓ </span>
          is replaced by this inscription
        </h2>
        <ShortId full value={inscriptionId}>
          <TextLink href={`https://ordinals.com/inscription/${inscriptionId}`}>
            View on Bitcoin
          </TextLink>
        </ShortId>
        <InscriptionPreview {...facts} />
      </section>

      {block !== null && <Blocked block={block} review={review} />}
      {block === null && report && (
        <div key={run} className="flex flex-col gap-8">
          <ReviewNotices review={review} ticks={ticks} />
          <dl className="flex flex-wrap gap-x-8 border-t border-line pt-4">
            <dt className="text-quiet">Network fee</dt>
            <dd>{(report.feeLamports / LAMPORTS_PER_SOL).toFixed(6)} SOL</dd>
          </dl>
          <div className="max-w-[65ch]">
            <p className="[overflow-wrap:anywhere]">{tickText('final', facts).title}</p>
            <TickBox review={review} tick="final" />
          </div>
        </div>
      )}
    </div>
  );
}

function Blocked({ block, review }: { block: Block; review: Review }) {
  switch (block) {
    case 'testing':
    case 'wallet-changed':
      return <Working>Testing this burn on Solana. Nothing is signed.</Working>;
    case 'checking-bitcoin':
      return <Working>Checking the inscription on Bitcoin.</Working>;
    case 'wallet-off':
      return (
        <div>
          <p className="mb-2 font-bold">Your wallet is not connected, so nothing can be burned.</p>
          <WalletRow />
        </div>
      );
    case 'test-failed':
      return (
        <Refusal title="Kiln cannot burn this NFT now" review={review}>
          {review.facts.testError ?? review.facts.report?.error ?? ''}
        </Refusal>
      );
    case 'inscription-not-found':
      return (
        <Refusal title="This inscription was not found on Bitcoin" review={review}>
          Go back and check the ID for a mistake. It usually ends in i0.
        </Refusal>
      );
  }
}

function Refusal({ title, review, children }: { title: string; review: Review; children: string }) {
  return (
    <div role="alert">
      <Notice title={title}>
        <p>{children}</p>
        <button type="button" onClick={review.runAgain} className={linkClass}>
          Retry
        </button>
      </Notice>
    </div>
  );
}
