'use client';

import type { FC } from 'react';
import { BurnNotice } from './BurnNotice';

interface ReissueNoticeProps {
  issuer: string;
  onAcknowledgedChange: (acknowledged: boolean) => void;
}

/** Shown when the issuer kept the right to mint: the burn cannot take that away. */
export const ReissueNotice: FC<ReissueNoticeProps> = ({ issuer, onAcknowledgedChange }) => (
  <BurnNotice
    label="Reissue notice"
    title={`${issuer} COULD MAKE THIS NFT AGAIN`}
    confirmation={`I understand that ${issuer} could make this NFT again on Solana.`}
    onAcknowledgedChange={onAcknowledgedChange}
  >
    <p className="mb-3">
      {issuer} issued this NFT and kept the right to make more copies. The burn destroys the only
      copy, but whoever controls {issuer}&apos;s key could make a new one at the same address. Your
      teleburn would stay on record, and Kiln would show both facts.
    </p>
  </BurnNotice>
);
