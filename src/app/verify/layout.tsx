import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Check an NFT | Kiln',
  description: 'See whether a Solana NFT was teleburned, and the transaction that proves it.',
};

export default function VerifyLayout({ children }: { children: ReactNode }) {
  return children;
}
