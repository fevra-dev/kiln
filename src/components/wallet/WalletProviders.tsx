'use client';

/**
 * Wallet Providers Component
 *
 * Sets up Solana wallet adapter context for the entire app.
 * Supports multiple wallet types (Phantom, Solflare, etc.)
 *
 * @description Wraps app with wallet adapter providers
 * @version 0.1.1
 */

import { FC, ReactNode, useMemo } from 'react';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui';

// Import wallet adapter CSS (red matrix themed)
import '@solana/wallet-adapter-react-ui/styles.css';

interface WalletProvidersProps {
  children: ReactNode;
}

/** The server forwards these calls, so the RPC key never reaches the browser. */
const RPC_PATH = '/api/rpc';

export const WalletProviders: FC<WalletProvidersProps> = ({ children }) => {
  const endpoint = new URL(
    RPC_PATH,
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
  ).href;

  // Configure wallet adapters
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};
