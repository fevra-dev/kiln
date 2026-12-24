import { WalletConnectionError, WalletNotReadyError } from '@solana/wallet-adapter-base';

export const NO_WALLET_FOUND =
  "No wallet found. Install one, or on a phone open kiln.hot in your wallet's browser.";

const REFUSED_CODE = 4001;

function codeOf(error: unknown): unknown {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error) return error.code;
  return 'error' in error ? codeOf(error.error) : undefined;
}

export function walletProblem(error: unknown): string {
  const code = codeOf(error);
  const refused =
    code === REFUSED_CODE || (error instanceof WalletConnectionError && code === undefined);

  if (refused) return 'You closed the request or refused it. Nothing happened.';
  if (error instanceof WalletNotReadyError) return NO_WALLET_FOUND;
  return 'The wallet did not connect. Try again.';
}
