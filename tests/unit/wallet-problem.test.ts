import {
  WalletAccountError,
  WalletConnectionError,
  WalletNotReadyError,
} from '@solana/wallet-adapter-base';
import { walletProblem } from '@/lib/wallet-problem';

const REFUSED = 'You closed the request or refused it. Nothing happened.';
const NOT_FOUND =
  "No wallet found. Install one, or on a phone open kiln.hot in your wallet's browser.";
const FAILED = 'The wallet did not connect. Try again.';

describe('walletProblem', () => {
  it.each([
    [
      'a refusal from the library',
      new WalletConnectionError('User rejected the request.'),
      REFUSED,
    ],
    ['a refusal by code', { code: 4001 }, REFUSED],
    [
      'a refusal by code inside the library error',
      new WalletConnectionError('x', { code: 4001 }),
      REFUSED,
    ],
    ['a wallet that broke by itself', new WalletConnectionError('x', { code: -32603 }), FAILED],
    ['no wallet', new WalletNotReadyError(), NOT_FOUND],
    ['another library error', new WalletAccountError(), FAILED],
    ['an ordinary error', new Error('boom'), FAILED],
    ['nothing at all', undefined, FAILED],
    ['null', null, FAILED],
  ])('%s', (_name, error, sentence) => {
    expect(walletProblem(error)).toBe(sentence);
  });
});
