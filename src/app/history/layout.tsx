import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { WalletProviders } from '@/components/wallet/WalletProviders';

export const metadata: Metadata = {
  title: 'My teleburns | Kiln',
  description: 'The teleburns your wallet has made, each with its proof.',
};

export default function HistoryLayout({ children }: { children: ReactNode }) {
  return <WalletProviders>{children}</WalletProviders>;
}
