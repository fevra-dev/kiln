import type { DryRunReport } from './dry-run';
import type { PreflightResponse } from './inscription-preflight';

export type Tick =
  | 'solana-data'
  | 'reprint'
  | 'reissue'
  | 'few-confirmations'
  | 'mempool'
  | 'bitcoin-unreachable'
  | 'inscription-burned'
  | 'final';

export type Block =
  | 'testing'
  | 'test-failed'
  | 'wallet-off'
  | 'wallet-changed'
  | 'checking-bitcoin'
  | 'inscription-not-found';

export interface ReviewFacts {
  wallet: string | null;
  testedWallet: string;
  mint: string;
  inscriptionId: string;
  report: DryRunReport | null;
  testError: string | null;
  bitcoin: { state: 'loading' | 'success' | 'error'; result: PreflightResponse | null };
}

export const SETTLED_CONFIRMATIONS = 6;

/** What stands between the user and the Burn button. `ticks` is empty while `block` is set. */
export function reviewGate(facts: ReviewFacts): { block: Block | null; ticks: Tick[] } {
  const wallet = walletBlock(facts);
  if (wallet !== null) return blocked(wallet);
  const test = reportNeeds(facts);
  if (typeof test === 'string') return blocked(test);
  const bitcoin = bitcoinNeeds(facts);
  if (typeof bitcoin === 'string') return blocked(bitcoin);
  return { block: null, ticks: [...test, ...bitcoin, 'final'] };
}

export function mayBurn(facts: ReviewFacts, accepted: ReadonlySet<Tick>): boolean {
  const { block, ticks } = reviewGate(facts);
  return block === null && ticks.every((tick) => accepted.has(tick));
}

const blocked = (block: Block) => ({ block, ticks: [] });

function walletBlock({ wallet, testedWallet }: ReviewFacts): Block | null {
  if (wallet === null) return 'wallet-off';
  if (wallet !== testedWallet) return 'wallet-changed';
  return null;
}

function reportNeeds({ report, testError, mint, inscriptionId }: ReviewFacts): Block | Tick[] {
  if (testError !== null) return 'test-failed';
  if (report === null) return 'testing';
  if (report.mint !== mint) return 'testing';
  if (report.inscriptionId !== inscriptionId) return 'testing';
  if (report.error !== null) return 'test-failed';

  const ticks: Tick[] = [];
  if (report.solanaInscriptions.length > 0) ticks.push('solana-data');
  if (report.reprintableNumber !== null) ticks.push('reprint');
  if (report.reissuableBy !== null) ticks.push('reissue');
  return ticks;
}

function bitcoinNeeds({ bitcoin, inscriptionId }: ReviewFacts): Block | Tick[] {
  const { state, result } = bitcoin;
  if (state === 'error') return ['bitcoin-unreachable'];
  if (state !== 'success') return 'checking-bitcoin';
  if (result === null) return 'checking-bitcoin';
  if (result.inscriptionId !== inscriptionId) return 'checking-bitcoin';
  if (!result.exists) {
    return result.reason === 'all_unreachable' ? ['bitcoin-unreachable'] : 'inscription-not-found';
  }

  const ticks: Tick[] = [];
  if (!(result.confirmations >= 1)) ticks.push('mempool');
  else if (result.confirmations < SETTLED_CONFIRMATIONS) ticks.push('few-confirmations');
  if (result.burned !== false) ticks.push('inscription-burned');
  return ticks;
}
