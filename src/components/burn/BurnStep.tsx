'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ButtonState } from '@/components/kiln/BurnButton';
import { Button, buttonClass } from '@/components/ui/Button';
import { Details } from '@/components/ui/Details';
import { Fact } from '@/components/ui/Fact';
import { ShortId } from '@/components/ui/ShortId';
import { linkClass, TextLink } from '@/components/ui/TextLink';
import type { Burn } from '@/lib/hooks/useBurn';
import type { BurnView } from '@/lib/send-burn';
import { buildTeleburnMemo } from '@/lib/teleburn';

export const BUTTON_STATES: Record<BurnView, ButtonState> = {
  waiting: 'wallet',
  sending: 'sent',
  unanswered: 'unanswered',
  confirmed: 'burned',
  failed: 'not-burned',
  'not-sent': 'not-burned',
  'wallet-changed': 'not-burned',
};

export const WALLET_CHANGED = 'The wallet changed, so nothing was signed.';

export function BurnSentence({ burn }: { burn: Burn }) {
  switch (burn.view) {
    case 'waiting':
      return 'Approve the burn in your wallet.';
    case 'sending':
      return 'Sent. Waiting for Solana to confirm.';
    case 'unanswered':
      return burn.asking
        ? 'Sent. Asking Solana whether it went through.'
        : "Sent, but Solana hasn't confirmed it. It may still go through.";
    case 'not-sent':
      return (
        <>
          <span className="sr-only">Not burned. </span>
          {burn.reason}
        </>
      );
    case 'wallet-changed':
      return WALLET_CHANGED;
    case 'failed':
      return 'Solana rejected it. Your NFT was not burned.';
    case 'confirmed':
      return <span className="sr-only">Your NFT is burned.</span>;
  }
}

/** Everything under the button and its sentence. */
export function BurnStep({
  burn,
  onCheckAgain,
  onLeave,
}: {
  burn: Burn;
  onCheckAgain(): void;
  /** Goes where Back goes: to Review, or to an empty Choose after a confirmed burn. */
  onLeave(): void;
}) {
  if (burn.view === 'confirmed') return <TheEnd burn={burn} onRestart={onLeave} />;

  const mayReviewAgain = burn.view === 'not-sent' || burn.view === 'failed' || burn.mayStartOver;
  return (
    <div className="mt-4 flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
        {burn.view === 'unanswered' && (
          <Button onClick={onCheckAgain} missing={burn.asking ? 'One moment.' : undefined}>
            Check again
          </Button>
        )}
        {mayReviewAgain && (
          <button type="button" onClick={onLeave} className={linkClass}>
            Review again
          </button>
        )}
        {burn.signature && <TransactionLink signature={burn.signature} />}
      </div>
      <dl className="flex flex-col gap-4 border-t border-line pt-4">
        <Row name="This NFT">
          <p className="font-bold [overflow-wrap:anywhere]">{burn.name ?? 'Unnamed NFT'}</p>
          <ShortId value={burn.mint} />
        </Row>
        <Row name="This inscription">
          <ShortId value={burn.inscriptionId} />
        </Row>
      </dl>
    </div>
  );
}

function TheEnd({ burn, onRestart }: { burn: Burn; onRestart(): void }) {
  return (
    <>
      <div className="flex max-w-[328px] flex-col items-center gap-2">
        <p className="flex flex-wrap items-center justify-center gap-x-2 text-center">
          From the ashes: <ShortId value={burn.inscriptionId} />
        </p>
        {burn.burnedAway && (
          <>
            <Link href={`/verify?nft=${burn.mint}`} className={buttonClass}>
              See the proof
            </Link>
            <button type="button" onClick={onRestart} className={linkClass}>
              Burn another NFT
            </button>
          </>
        )}
      </div>
      {burn.burnedAway && burn.signature && (
        <div className="mt-8">
          <Details summary="Technical details">
            <dl className="flex flex-col gap-4">
              <Fact name="Memo in the burn">{buildTeleburnMemo(burn.inscriptionId)}</Fact>
              <Fact name="Signature">
                <ShortId value={burn.signature}>
                  <TransactionLink signature={burn.signature} />
                </ShortId>
              </Fact>
            </dl>
          </Details>
        </div>
      )}
    </>
  );
}

function TransactionLink({ signature }: { signature: string }) {
  return (
    <TextLink href={`https://orb.helius.dev/tx/${signature}?tab=instructions`}>
      View transaction
    </TextLink>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-quiet">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
