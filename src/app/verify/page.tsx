'use client';

/** Anyone can check here whether a Solana NFT was teleburned, and follow or share the proof. */

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Working } from '@/components/kiln/Working';
import { Button } from '@/components/ui/Button';
import { Fact } from '@/components/ui/Fact';
import { Field } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { ShortId } from '@/components/ui/ShortId';
import { TextLink } from '@/components/ui/TextLink';
import { displayTime } from '@/lib/display-text';
import { postJson } from '@/lib/post-json';
import { isValidPublicKey } from '@/lib/request-schemas';
import type { VerifyResult } from '@/lib/verify-teleburn';
import { verifyText } from '@/lib/verify-text';

type Check =
  | { state: 'idle' | 'checking' | 'bad-address' }
  | { state: 'failed'; reason: string }
  | { state: 'done'; result: VerifyResult };

export default function VerifyPage() {
  const [address, setAddress] = useState('');
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const running = useRef<AbortController | null>(null);

  const run = useCallback((mint: string): boolean => {
    running.current?.abort();
    if (!isValidPublicKey(mint)) {
      setCheck({ state: 'bad-address' });
      return false;
    }
    const abort = new AbortController();
    running.current = abort;
    const learn = (answer: Check) => {
      if (!abort.signal.aborted) setCheck(answer);
    };
    setCheck({ state: 'checking' });
    postJson<VerifyResult>('/api/verify', { mint }, abort.signal).then(
      (result) => learn({ state: 'done', result }),
      (error: Error) => learn({ state: 'failed', reason: error.message }),
    );
    return true;
  }, []);

  useEffect(() => {
    const linked = new URLSearchParams(window.location.search).get('nft');
    if (linked !== null) {
      setAddress(linked);
      run(linked);
    }
    return () => running.current?.abort();
  }, [run]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (run(address)) window.history.replaceState(null, '', `/verify?nft=${address}`);
  };

  return (
    <>
      <PageHeader />
      <main className="mx-auto w-full max-w-[760px] px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <form onSubmit={submit} className="flex flex-col gap-8">
          <h1 className="text-lg font-bold sm:text-xl">Check an NFT</h1>
          <Field
            id="nft"
            label="The NFT's address on Solana"
            hint="Its mint address. For a compressed NFT, its asset ID."
            error={
              check.state === 'bad-address' ? 'That is not a valid Solana address.' : undefined
            }
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={address}
            onChange={(event) => setAddress(event.target.value.trim())}
          />
          <Button type="submit" missing={address === '' ? "Add the NFT's address" : undefined}>
            Check
          </Button>
        </form>

        <div className="mt-8">
          {check.state === 'checking' && <Working>Reading its history on Solana…</Working>}
          <div role="alert">{check.state === 'failed' && <p>{check.reason}</p>}</div>
          <div role="status">{check.state === 'done' && <Result {...check.result} />}</div>
        </div>

        <section className="mt-16 max-w-[65ch] border-t border-line pt-4 text-quiet">
          <h2 className="font-bold">What counts as proof</h2>
          <p className="mt-2">
            A memo on its own proves nothing, because anyone can write one. Kiln reports a teleburn
            only when a single successful transaction both destroyed this NFT and carried the memo
            that names the inscription.
          </p>
        </section>
      </main>
    </>
  );
}

function Result({ mint, status, teleburn }: VerifyResult) {
  const { title, detail } = verifyText(status);
  return (
    <section aria-labelledby="answer" className="border-t border-line pt-4">
      <ShortId full value={mint} />
      <p className="text-quiet">This is about this address. Names and pictures can be copied.</p>
      <h2 id="answer" className="mt-8 text-lg font-bold">
        {title}
      </h2>
      <p className="mt-2 max-w-[65ch]">{detail}</p>
      {teleburn && (
        <dl className="mt-8 flex flex-col gap-4 [overflow-wrap:anywhere]">
          <Fact name="Inscription on Bitcoin">
            <ShortId full value={teleburn.inscriptionId}>
              <TextLink href={`https://ordinals.com/inscription/${teleburn.inscriptionId}`}>
                View on Bitcoin
              </TextLink>
            </ShortId>
          </Fact>
          <Fact name="Transaction that burned it">
            <ShortId full value={teleburn.signature}>
              <TextLink href={`https://orb.helius.dev/tx/${teleburn.signature}?tab=instructions`}>
                View on Solana
              </TextLink>
            </ShortId>
          </Fact>
          <Fact name="Burned by">
            <ShortId full value={teleburn.burner} />
          </Fact>
          {teleburn.blockTime !== null && (
            <Fact name="Time">{displayTime(teleburn.blockTime)}</Fact>
          )}
          <Fact name="Memo">{teleburn.memo}</Fact>
        </dl>
      )}
    </section>
  );
}
