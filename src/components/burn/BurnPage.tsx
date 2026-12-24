'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useEffect, useRef, useState } from 'react';
import { BurnButton } from '@/components/kiln/BurnButton';
import { SmallKiln } from '@/components/kiln/SmallKiln';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { linkClass } from '@/components/ui/TextLink';
import type { Choice } from '@/lib/burn-input';
import { backFrom, useBurn } from '@/lib/hooks/useBurn';
import { useReview } from '@/lib/hooks/useReview';
import { readPendingBurn } from '@/lib/pending-burn';
import { mayBurn, reviewGate } from '@/lib/review-gate';
import { emptyBoxes } from '@/lib/review-text';
import { BUTTON_STATES, BurnSentence, BurnStep, WALLET_CHANGED } from './BurnStep';
import { ChooseStep } from './ChooseStep';
import { ReviewStep } from './ReviewStep';
import { TechnicalDetails } from './TechnicalDetails';

const STEP_NAMES = { choose: 'Choose', review: 'Review', burn: 'Burn' } as const;
type Step = keyof typeof STEP_NAMES;
const STEPS = Object.keys(STEP_NAMES) as Step[];

const NOTHING_CHOSEN: Choice = { mint: '', inscriptionId: '' };

/** Next reloads the page on Back when an entry lacks its own state, so every entry keeps it. */
const entryFor = (step: Step) => ({ ...window.history.state, step });
const pushStep = (step: Step) => window.history.pushState(entryFor(step), '');
const replaceStep = (step: Step) => window.history.replaceState(entryFor(step), '');
const goBack = () => window.history.back();

export function BurnPage() {
  const [page, setPage] = useState<Exclude<Step, 'burn'>>('choose');
  const [choice, setChoice] = useState(NOTHING_CHOSEN);
  const [walletChanged, setWalletChanged] = useState(false);
  const { burn, start, resume, checkAgain, forget, finish } = useBurn();
  const step: Step = burn === null ? page : 'burn';
  const { publicKey } = useWallet();
  const wallet = publicKey?.toBase58() ?? null;
  const [choosingWallet, setChoosingWallet] = useState(wallet);
  const review = useReview(step === 'review' ? choice : null, wallet);
  const { report, bitcoin, testedWallet } = review.facts;
  const { block, ticks } = reviewGate(review.facts);
  const missing = emptyBoxes(ticks, review.accepted);
  const main = useRef<HTMLElement>(null);
  const focusedStep = useRef(step);

  if (step === 'choose' && wallet !== null && wallet !== choosingWallet) {
    setChoosingWallet(wallet);
    if (choosingWallet !== null) setChoice({ ...choice, mint: '' });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: a remembered burn is read once, on opening
  useEffect(() => {
    const found = readPendingBurn();
    if (found === null) {
      replaceStep('choose');
      return;
    }
    setChoice({ mint: found.mint, inscriptionId: found.inscriptionId });
    setPage('review');
    resume(found);
    if (window.history.state?.step !== 'burn') {
      replaceStep('choose');
      pushStep('review');
      pushStep('burn');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const travelled = ({ state }: PopStateEvent) => {
      const asked: unknown = state?.step;
      if (asked === undefined) return;

      let next =
        page === 'choose' || asked === 'choose' ? ('choose' as const) : ('review' as const);
      if (burn !== null) {
        const answer = backFrom(burn);
        if (answer === 'stay') {
          pushStep('burn');
          return;
        }
        if (answer === 'restart') {
          setChoice(NOTHING_CHOSEN);
          next = 'choose';
        }
        forget();
      }
      setWalletChanged(burn?.view === 'wallet-changed');
      replaceStep(next);
      setPage(next);
    };
    window.addEventListener('popstate', travelled);
    return () => window.removeEventListener('popstate', travelled);
  }, [page, burn, forget]);

  useEffect(() => {
    if (burn?.view === 'wallet-changed') goBack();
  }, [burn?.view]);

  useEffect(() => {
    const lostFocus = burn?.view !== undefined && document.activeElement === document.body;
    if (focusedStep.current === step && !lostFocus) return;
    focusedStep.current = step;
    main.current?.querySelector('h1')?.focus();
  }, [step, burn?.view]);

  const goToReview = () => {
    pushStep('review');
    setPage('review');
  };

  const press = () => {
    if (report === null || !mayBurn(review.facts, review.accepted)) return;
    const tested = { ...choice, owner: testedWallet };
    if (start({ burn: tested, name: report.nftName, accepted: report })) pushStep('burn');
  };

  return (
    <>
      <PageHeader />
      <main ref={main} className="mx-auto w-full max-w-[760px] px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <ol aria-label="Steps" className="mb-8 flex gap-6">
          {STEPS.map((name) => (
            <li
              key={name}
              aria-current={name === step ? 'step' : undefined}
              className={
                name === step ? 'border-b-2 border-fire pb-2 font-bold' : 'pb-2 text-quiet'
              }
            >
              {STEP_NAMES[name]}
            </li>
          ))}
        </ol>

        {step === 'choose' && (
          <ChooseStep choice={choice} onChange={setChoice} onReview={goToReview} />
        )}
        {step === 'review' && walletChanged && (
          <div role="alert" className="mb-8">
            <Notice title={WALLET_CHANGED} />
          </div>
        )}
        {step === 'review' && <ReviewStep review={review} />}
        {burn && (
          <h1
            tabIndex={-1}
            className={`outline-none text-lg font-bold sm:text-xl ${burn.view === 'confirmed' ? 'opacity-0' : ''}`}
          >
            {burn.view === 'confirmed' ? 'Your NFT is burned.' : 'Burn this NFT'}
          </h1>
        )}
        {step !== 'choose' && (
          <div className={`flex flex-wrap items-start gap-x-8 gap-y-2 ${burn ? '' : 'my-8'}`}>
            {(burn || block === null) && (
              <div className={`relative w-full max-w-[328px] ${burn ? 'pt-[120px]' : ''}`}>
                {burn?.burnedAway && (
                  <div className="absolute inset-x-0 top-0 flex justify-center">
                    <SmallKiln size={112} level="full" />
                  </div>
                )}
                <BurnButton
                  state={burn ? BUTTON_STATES[burn.view] : 'ready'}
                  address={choice.mint}
                  missing={burn ? undefined : missing}
                  onPress={press}
                  onBurnedAway={finish}
                />
                <p role="status" className="mt-2 [overflow-wrap:anywhere]">
                  {burn && <BurnSentence burn={burn} />}
                  {!burn && missing === undefined && 'Your wallet asks you once more after this.'}
                </p>
              </div>
            )}
            {step === 'review' && (
              <button type="button" onClick={goBack} className={linkClass}>
                Back
              </button>
            )}
          </div>
        )}
        {burn && <BurnStep burn={burn} onCheckAgain={checkAgain} onLeave={goBack} />}
        {step === 'review' && report && (
          <TechnicalDetails
            report={report}
            contentSha256={bitcoin.result?.exists ? bitcoin.result.contentSha256 : null}
          />
        )}
      </main>
    </>
  );
}
