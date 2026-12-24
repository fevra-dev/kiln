'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Step3Preview } from '@/components/wizard/Step3Preview';
import { Step4Execute } from '@/components/wizard/Step4Execute';
import type { BurnDisclosures } from '@/lib/burn-disclosures';
import type { Choice } from '@/lib/burn-input';
import { type PendingBurn, readPendingBurn } from '@/lib/pending-burn';
import { type BurnView, onBack } from '@/lib/send-burn';
import { ChooseStep } from './ChooseStep';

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
  const [step, setStep] = useState<Step>('choose');
  const [choice, setChoice] = useState(NOTHING_CHOSEN);
  const [accepted, setAccepted] = useState<BurnDisclosures | null>(null);
  const [pending, setPending] = useState<PendingBurn | null>(null);
  const burnView = useRef<BurnView | null>(null);
  const rememberView = useCallback((view: BurnView | null) => {
    burnView.current = view;
  }, []);
  const main = useRef<HTMLElement>(null);
  const focusedStep = useRef(step);

  useEffect(() => {
    const found = readPendingBurn();
    if (found === null) {
      replaceStep('choose');
      return;
    }
    setChoice({ mint: found.mint, inscriptionId: found.inscriptionId });
    setPending(found);
    setStep('burn');
    if (window.history.state?.step !== 'burn') {
      replaceStep('choose');
      pushStep('review');
      pushStep('burn');
    }
  }, []);

  useEffect(() => {
    const travelled = ({ state }: PopStateEvent) => {
      const asked: unknown = state?.step;
      if (asked === undefined) return;

      let next: Step = step === 'choose' || asked === 'choose' ? 'choose' : 'review';
      if (step === 'burn') {
        const answer = burnView.current === null ? 'review' : onBack(burnView.current);
        if (answer === 'stay') {
          pushStep('burn');
          return;
        }
        if (answer === 'restart') {
          setChoice(NOTHING_CHOSEN);
          next = 'choose';
        }
        setAccepted(null);
        setPending(null);
      }
      replaceStep(next);
      setStep(next);
    };
    window.addEventListener('popstate', travelled);
    return () => window.removeEventListener('popstate', travelled);
  }, [step]);

  useEffect(() => {
    if (focusedStep.current === step) return;
    focusedStep.current = step;
    main.current?.querySelector('h1')?.focus();
  }, [step]);

  const moveOn = (next: Step) => {
    pushStep(next);
    setStep(next);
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
          <ChooseStep choice={choice} onChange={setChoice} onReview={() => moveOn('review')} />
        )}
        {step !== 'choose' && (
          <h1 tabIndex={-1} className="outline-none mb-8 text-lg font-bold sm:text-xl">
            {STEP_NAMES[step]}
          </h1>
        )}
        {step === 'review' && (
          <Step3Preview
            formData={choice}
            onBack={goBack}
            onComplete={(disclosures) => {
              setAccepted(disclosures);
              moveOn('burn');
            }}
          />
        )}
        {step === 'burn' && (
          <Step4Execute
            formData={choice}
            accepted={accepted}
            pending={pending}
            onView={rememberView}
            onBack={goBack}
            onComplete={goBack}
          />
        )}
      </main>
    </>
  );
}
