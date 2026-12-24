'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { WalletRow } from '@/components/wallet/WalletRow';
import { bitcoinAnswer, type Choice, inscriptionIdFrom, whatIsMissing } from '@/lib/burn-input';
import { useInscriptionPreflight } from '@/lib/hooks/useInscriptionPreflight';
import { isValidPublicKey } from '@/lib/request-schemas';
import { isValidInscriptionId } from '@/lib/teleburn';

const PLAIN_INPUT = { autoComplete: 'off', autoCapitalize: 'none', spellCheck: false } as const;

interface ChooseStepProps {
  choice: Choice;
  onChange(choice: Choice): void;
  onReview(): void;
}

export function ChooseStep({ choice, onChange, onReview }: ChooseStepProps) {
  const { publicKey } = useWallet();
  const bitcoin = useInscriptionPreflight(choice.inscriptionId);
  const [mintLeft, setMintLeft] = useState(false);
  const [inscriptionLeft, setInscriptionLeft] = useState(false);

  const { mint, inscriptionId } = choice;
  const wrongMint = mintLeft && mint !== '' && !isValidPublicKey(mint);
  const wrongInscription =
    inscriptionLeft && inscriptionId !== '' && !isValidInscriptionId(inscriptionId);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onReview();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-8">
      <h1 tabIndex={-1} className="outline-none text-lg font-bold sm:text-xl">
        Which NFT are you burning?
      </h1>
      <WalletRow />
      <Field
        {...PLAIN_INPUT}
        id="mint"
        label="The NFT's address"
        hint="Its mint address. For a compressed NFT, its asset ID."
        error={wrongMint ? 'That is not a Solana address.' : undefined}
        value={mint}
        onFocus={() => setMintLeft(false)}
        onBlur={() => setMintLeft(true)}
        onChange={(event) => onChange({ ...choice, mint: event.target.value.trim() })}
      />
      <div>
        <Field
          {...PLAIN_INPUT}
          id="inscriptionId"
          label="Which Bitcoin inscription replaces it?"
          hint="Copy the ID from its page on ordinals.com. It usually ends in i0."
          error={
            wrongInscription
              ? 'That is not an inscription ID. It has 64 characters, then i and a number.'
              : undefined
          }
          value={inscriptionId}
          onFocus={() => setInscriptionLeft(false)}
          onBlur={() => setInscriptionLeft(true)}
          onChange={(event) =>
            onChange({ ...choice, inscriptionId: inscriptionIdFrom(event.target.value) })
          }
        />
        <p role="status" className="mt-2 min-h-[24px]">
          {bitcoinAnswer(inscriptionId, bitcoin)}
        </p>
      </div>
      <Button
        type="submit"
        missing={whatIsMissing({ connected: publicKey !== null, choice, bitcoin })}
      >
        Review
      </Button>
    </form>
  );
}
