import type { Metadata } from 'next';
import { WalletProviders } from '@/components/wallet/WalletProviders';

export const metadata: Metadata = {
  title: 'Teleburn an NFT | Kiln',
  description:
    'Burn a Solana NFT and record which Bitcoin inscription replaces it, in one transaction that you sign. Nobody can undo it.',
};

export default function TeleburnLayout({ children }: { children: React.ReactNode }) {
  return <WalletProviders>{children}</WalletProviders>;
}
