'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Choice } from '@/lib/burn-input';
import type { DryRunReport } from '@/lib/dry-run';
import { postJson } from '@/lib/post-json';
import type { ReviewFacts, Tick } from '@/lib/review-gate';

export interface Review {
  facts: ReviewFacts;
  /** Changes with every test. */
  run: number;
  accepted: ReadonlySet<Tick>;
  accept(tick: Tick, yes: boolean): void;
  runAgain(): void;
}

/** Everything that belongs to one test, so that a new test cannot keep any of it. */
type Test = Pick<ReviewFacts, 'testedWallet' | 'report' | 'testError' | 'bitcoin'> &
  Pick<Review, 'run' | 'accepted'>;

const newTest = (run: number, testedWallet: string): Test => ({
  run,
  testedWallet,
  report: null,
  testError: null,
  bitcoin: { state: 'loading', result: null },
  accepted: new Set(),
});

/** Tests one burn and asks Bitcoin about its inscription. Without a choice it asks nothing. */
export function useReview(choice: Choice | null, wallet: string | null): Review {
  const [test, setTest] = useState(() => newTest(0, ''));
  const [asked, setAsked] = useState(0);
  const [lastWallet, setLastWallet] = useState(wallet);
  if (wallet !== null && wallet !== lastWallet) setLastWallet(wallet);

  const mint = choice?.mint ?? '';
  const inscriptionId = choice?.inscriptionId ?? '';

  // biome-ignore lint/correctness/useExhaustiveDependencies: `asked` starts a new test
  useEffect(() => {
    setTest(({ run }) => newTest(run + 1, lastWallet ?? ''));
    if (!mint || !inscriptionId || !lastWallet) return;

    const abort = new AbortController();
    const { signal } = abort;
    const learn = (answer: Partial<Test>) => {
      if (!signal.aborted) setTest((current) => ({ ...current, ...answer }));
    };
    const burn = { owner: lastWallet, mint, inscriptionId };
    postJson<{ report: DryRunReport }>('/api/tx/simulate', burn, signal).then(
      ({ report }) => learn({ report }),
      (error: Error) => learn({ testError: error.message }),
    );
    askBitcoin(inscriptionId, signal).then((bitcoin) => learn({ bitcoin }));
    return () => abort.abort();
  }, [mint, inscriptionId, lastWallet, asked]);

  const accept = useCallback((tick: Tick, yes: boolean) => {
    setTest((current) => {
      const accepted = new Set(current.accepted);
      if (yes) accepted.add(tick);
      else accepted.delete(tick);
      return { ...current, accepted };
    });
  }, []);

  const runAgain = useCallback(() => {
    setTest(({ run, testedWallet }) => newTest(run, testedWallet));
    setAsked((count) => count + 1);
  }, []);

  const { run, accepted, ...answers } = test;
  return { facts: { wallet, mint, inscriptionId, ...answers }, run, accepted, accept, runAgain };
}

async function askBitcoin(id: string, signal: AbortSignal): Promise<ReviewFacts['bitcoin']> {
  try {
    const response = await fetch(`/api/inscription/preflight?id=${encodeURIComponent(id)}`, {
      signal,
    });
    if (response.ok) return { state: 'success', result: await response.json() };
  } catch {
    // A lost connection and an unreadable answer both mean that nobody told us.
  }
  return { state: 'error', result: null };
}
