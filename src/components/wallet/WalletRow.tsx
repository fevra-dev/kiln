'use client';

import { WalletReadyState } from '@solana/wallet-adapter-base';
import { useWallet } from '@solana/wallet-adapter-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ShortId } from '@/components/ui/ShortId';
import { linkClass } from '@/components/ui/TextLink';
import { NO_WALLET_FOUND } from '@/lib/wallet-problem';
import { useWalletPress } from './WalletProviders';

/** The library's name for any wallet app on an Android phone tells a user nothing. */
const PLAIN_NAMES: Record<string, string> = {
  'Mobile Wallet Adapter': 'Wallet app on this phone',
};
const plainName = (name: string) => PLAIN_NAMES[name] ?? name;

function useInBrowser(): boolean {
  const [inBrowser, setInBrowser] = useState(false);
  useEffect(() => setInBrowser(true), []);
  return inBrowser;
}

export function WalletRow() {
  const { wallet, wallets, publicKey, disconnect } = useWallet();
  const { problem, waiting, pressWallet } = useWalletPress();
  const inBrowser = useInBrowser();

  if (!inBrowser) return <p>Connect a wallet</p>;

  if (wallet && publicKey) {
    return (
      <div className="flex flex-wrap items-center gap-x-4">
        <span>{plainName(wallet.adapter.name)}</span>
        <ShortId value={publicKey.toBase58()} />
        <button
          type="button"
          onClick={() => disconnect().catch(() => undefined)}
          className={linkClass}
        >
          Disconnect
        </button>
      </div>
    );
  }

  const usable = wallets.filter(
    ({ readyState }) =>
      readyState === WalletReadyState.Installed || readyState === WalletReadyState.Loadable,
  );

  return (
    <div className="flex max-w-[65ch] flex-col gap-4 text-left">
      <p>Connect a wallet</p>
      {!waiting && usable.length > 0 && (
        <div className="flex flex-wrap gap-4">
          {usable.map(({ adapter }) => (
            <Button key={adapter.name} onClick={() => pressWallet(adapter)}>
              {plainName(adapter.name)}
            </Button>
          ))}
        </div>
      )}
      <div role="status">
        {waiting && <p>Waiting for your wallet…</p>}
        {!waiting && problem && <p>{problem}</p>}
        {!waiting && !problem && usable.length === 0 && <p>{NO_WALLET_FOUND}</p>}
      </div>
    </div>
  );
}
