'use client';

import { FC } from 'react';
import type { SolanaInscription } from '@/lib/local-burn/solana-inscriptions';
import { OverrideControls } from './OverrideControls';

interface SolanaInscriptionNoticeProps {
  inscriptions: SolanaInscription[];
  onAcknowledgedChange: (acknowledged: boolean) => void;
}

/** Says what a burn leaves behind on Solana, and asks the user to accept it. */
export const SolanaInscriptionNotice: FC<SolanaInscriptionNoticeProps> = ({
  inscriptions,
  onAcknowledgedChange,
}) => (
  <section
    aria-label="Solana inscription notice"
    className="p-4 text-sm"
    style={{ border: '1px solid #ff8c42', borderRadius: 4 }}
  >
    <div className="font-bold mb-2" style={{ color: '#ff8c42' }}>
      ⚠ SOME DATA WILL STAY ON SOLANA
    </div>
    {inscriptions.map(({ standard, locked }) => (
      <p key={standard} className="mb-3">
        This NFT has a {standard} Inscription: data kept in a separate Solana account. The burn
        destroys the NFT but not that data.{' '}
        {locked
          ? 'It is locked, so nobody can change or remove it.'
          : 'It is not locked, so whoever controls it may still change it.'}
      </p>
    ))}
    <OverrideControls
      kind="checkbox"
      label="I understand that this data stays on Solana after the burn."
      onAcknowledgedChange={onAcknowledgedChange}
    />
  </section>
);
