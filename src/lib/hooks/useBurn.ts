'use client';

import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BurnDisclosures } from '@/lib/burn-disclosures';
import type { ExpectedBurn } from '@/lib/burn-tx-check';
import { confirmSignature } from '@/lib/confirm-signature';
import { clearPendingBurn, mayStartOver, type PendingBurn } from '@/lib/pending-burn';
import { type BurnView, onBack, once, sendBurn } from '@/lib/send-burn';

const ASK_AGAIN_MS = 10_000;

export interface Burn {
  mint: string;
  inscriptionId: string;
  name: string | null;
  view: BurnView;
  signature: string | null;
  /** Null until the burn is on its way. */
  sentAt: number | null;
  reason: string | null;
  asking: boolean;
  mayStartOver: boolean;
  burnedAway: boolean;
}

const NEW_BURN = {
  view: 'waiting',
  signature: null,
  sentAt: null,
  reason: null,
  asking: false,
  mayStartOver: false,
  burnedAway: false,
} as const;

export const backFrom = (burn: Burn) => (burn.mayStartOver ? 'review' : onBack(burn.view));

/** The one burn that is under way. It cannot be forgotten while the wallet or Solana is being asked. */
export function useBurn() {
  const { wallet, signTransaction } = useWallet();
  const { connection } = useConnection();
  const [burn, setBurn] = useState<Burn | null>(null);
  const [send] = useState(() => once(sendBurn));
  const [ask] = useState(() => once(confirmSignature));
  const isOpen = useRef(false);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const learn = useCallback((news: Partial<Burn>) => {
    setBurn((current) => current && { ...current, ...news });
  }, []);

  const start = (tested: {
    burn: ExpectedBurn;
    name: string | null;
    accepted: BurnDisclosures;
  }): boolean => {
    const outcome = send({
      ...tested,
      currentWallet: () => wallet?.adapter.publicKey?.toBase58() ?? null,
      signTransaction: async (tx) => {
        if (!signTransaction) throw new Error('This wallet cannot sign transactions.');
        return signTransaction(tx);
      },
      isOpen: () => isOpen.current,
      connection,
      onSent: (signature) => learn({ view: 'sending', signature, sentAt: Date.now() }),
    });
    if (outcome === null) return false;

    const { mint, inscriptionId } = tested.burn;
    setBurn({ ...NEW_BURN, mint, inscriptionId, name: tested.name });
    outcome.then(({ status, ...rest }) => learn({ view: status, ...rest }));
    return true;
  };

  const askSolana = async (signature: string, sentAt: number) => {
    const answer = ask(connection, signature, { searchHistory: true, timeoutMs: ASK_AGAIN_MS });
    if (answer === null) return;
    learn({ asking: true, mayStartOver: false });
    const last = await answer;
    if (last === 'confirmed' || last === 'failed') {
      clearPendingBurn(signature);
      learn({ asking: false, view: last });
    } else {
      learn({ asking: false, mayStartOver: mayStartOver(sentAt, Date.now(), last) });
    }
  };

  const resume = ({ sentAt, ...sent }: PendingBurn) => {
    setBurn({ ...NEW_BURN, ...sent, sentAt, view: 'unanswered' });
    askSolana(sent.signature, sentAt);
  };

  const checkAgain = () => {
    if (burn?.signature && burn.sentAt !== null) askSolana(burn.signature, burn.sentAt);
  };

  const signature = burn?.signature ?? null;
  const forget = useCallback(() => {
    clearPendingBurn(signature);
    setBurn(null);
  }, [signature]);

  const finish = useCallback(() => learn({ burnedAway: true }), [learn]);

  return { burn, start, resume, checkAgain, forget, finish };
}
