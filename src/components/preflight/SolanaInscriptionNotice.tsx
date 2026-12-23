'use client';

import { FC } from 'react';
import type { SolanaInscription } from '@/lib/local-burn/solana-inscriptions';
import { BurnNotice } from './BurnNotice';

interface SolanaInscriptionNoticeProps {
  inscriptions: SolanaInscription[];
  onAcknowledgedChange: (acknowledged: boolean) => void;
}

/** Says what a burn leaves behind on Solana, and asks the user to accept it. */
export const SolanaInscriptionNotice: FC<SolanaInscriptionNoticeProps> = ({
  inscriptions,
  onAcknowledgedChange,
}) => (
  <BurnNotice
    label="Solana inscription notice"
    title="SOME DATA WILL STAY ON SOLANA"
    confirmation="I understand that this data stays on Solana after the burn."
    onAcknowledgedChange={onAcknowledgedChange}
  >
    {inscriptions.map(({ standard, locked }) => (
      <p key={standard} className="mb-3">
        This NFT has a {standard} Inscription: data kept in a separate Solana account. The burn
        destroys the NFT but not that data.{' '}
        {locked
          ? 'It is locked, so nobody can change or remove it.'
          : 'It is not locked, so whoever controls it may still change it.'}
      </p>
    ))}
  </BurnNotice>
);
