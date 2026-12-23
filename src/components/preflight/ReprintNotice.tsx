'use client';

import type { FC } from 'react';
import { BurnNotice } from './BurnNotice';

interface ReprintNoticeProps {
  editionNumber: string;
  onAcknowledgedChange: (acknowledged: boolean) => void;
}

/** Shown when one wallet holds both the print and its original: the burn frees the print's number. */
export const ReprintNotice: FC<ReprintNoticeProps> = ({ editionNumber, onAcknowledgedChange }) => (
  <BurnNotice
    label="Reprint notice"
    title={`PRINT #${editionNumber} COULD BE MADE AGAIN`}
    confirmation={`I understand that a new print #${editionNumber} could be made on Solana.`}
    onAcknowledgedChange={onAcknowledgedChange}
  >
    <p className="mb-3">
      This wallet also holds the original this NFT was printed from. The burn destroys this print
      for good, but it frees its number, so a new print #{editionNumber} could be made on Solana
      later. It would be a different NFT, and this teleburn would still be valid.
    </p>
  </BurnNotice>
);
