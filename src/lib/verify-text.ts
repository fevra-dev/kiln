import type { VerifyResult } from './verify-teleburn';

const TEXTS: Record<VerifyResult['status'], { title: string; detail: string }> = {
  teleburned: {
    title: 'Teleburned to Bitcoin',
    detail: 'One confirmed transaction burned this NFT and recorded the inscription below.',
  },
  reissued: {
    title: 'Teleburned, but a copy exists',
    detail:
      'One confirmed transaction burned a copy of this NFT and recorded the inscription below. At least one other copy exists on Solana now.',
  },
  burned: {
    title: 'Burned, but not teleburned',
    detail: 'This NFT no longer exists, and no teleburn record was found for it.',
  },
  active: {
    title: 'Not burned',
    detail:
      'This NFT still exists on Solana. If you burned it in the last few minutes, check again shortly.',
  },
  inconclusive: {
    title: 'Could not tell',
    detail: 'The history of this address could not be checked completely. This is not a "no".',
  },
};

export const verifyText = (status: VerifyResult['status']) => TEXTS[status];
