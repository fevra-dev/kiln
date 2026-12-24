'use client';

import { type Adapter, WalletReadyState } from '@solana/wallet-adapter-base';
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom';
import { ConnectionProvider, useWallet, WalletProvider } from '@solana/wallet-adapter-react';
import {
  createContext,
  type MutableRefObject,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { walletProblem } from '@/lib/wallet-problem';

/** The server forwards these calls, so the RPC key never reaches the browser. */
const RPC_PATH = '/api/rpc';

interface WalletPress {
  problem: string | null;
  waiting: boolean;
  pressWallet: (adapter: Adapter) => Promise<void>;
}

const WalletPressContext = createContext<WalletPress | null>(null);

export function useWalletPress(): WalletPress {
  const press = useContext(WalletPressContext);
  if (!press) throw new Error('useWalletPress needs WalletProviders above it');
  return press;
}

export function useWalletProblem(): string | null {
  return useWalletPress().problem;
}

interface WalletPressProviderProps {
  problem: string | null;
  onProblem: (problem: string | null) => void;
  connectOnceChosen: MutableRefObject<boolean>;
  children: ReactNode;
}

function WalletPressProvider({
  problem,
  onProblem,
  connectOnceChosen,
  children,
}: WalletPressProviderProps) {
  const { wallet, select, connect, connected, connecting } = useWallet();
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (connected) connectOnceChosen.current = false;
  }, [connected, connectOnceChosen]);

  const pressWallet = async (adapter: Adapter) => {
    const showProblem = (error: unknown) => onProblem(walletProblem(error));
    onProblem(null);

    if (adapter.readyState === WalletReadyState.Loadable) {
      select(adapter.name);
      setOpening(true);
      await adapter.connect().catch(showProblem);
      setOpening(false);
    } else if (wallet?.adapter.name === adapter.name) {
      await connect().catch(showProblem);
    } else {
      connectOnceChosen.current = true;
      select(adapter.name);
    }
  };

  return (
    <WalletPressContext.Provider value={{ problem, waiting: connecting || opening, pressWallet }}>
      {children}
    </WalletPressContext.Provider>
  );
}

export function WalletProviders({ children }: { children: ReactNode }) {
  const endpoint = new URL(
    RPC_PATH,
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
  ).href;
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);
  const [problem, setProblem] = useState<string | null>(null);
  const connectOnceChosen = useRef(false);

  const autoConnect = useCallback(async () => connectOnceChosen.current, []);
  const onError = useCallback((error: unknown) => {
    if (!connectOnceChosen.current) return;
    connectOnceChosen.current = false;
    setProblem(walletProblem(error));
  }, []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect={autoConnect} onError={onError}>
        <WalletPressProvider
          problem={problem}
          onProblem={setProblem}
          connectOnceChosen={connectOnceChosen}
        >
          {children}
        </WalletPressProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
