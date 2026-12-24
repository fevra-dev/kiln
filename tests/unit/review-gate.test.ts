import type { DryRunReport } from '@/lib/dry-run';
import type { PreflightNotFound, PreflightSuccess } from '@/lib/inscription-preflight';
import { mayBurn, type ReviewFacts, reviewGate, type Tick } from '@/lib/review-gate';

const WALLET = '5rTgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAm2Wd';
const MINT = '98HSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcQFg';
const INSCRIPTION = `${'7a41'.repeat(16)}i0`;
const OTHER_INSCRIPTION = `${'7a41'.repeat(16)}i1`;

const goodReport: DryRunReport = {
  timestamp: '2026-12-24T00:00:00.000Z',
  mint: MINT,
  inscriptionId: INSCRIPTION,
  nftKind: 'pnft',
  nftName: 'Mad Lads #8825',
  nftPicture: null,
  solanaInscriptions: [],
  reprintableNumber: null,
  reissuableBy: null,
  instructions: [],
  feeLamports: 6000,
  unitsConsumed: 100_000,
  logs: [],
  error: null,
};

const found: PreflightSuccess = {
  exists: true,
  inscriptionId: INSCRIPTION,
  confirmations: 6,
  genesisBlockHeight: 875_432,
  genesisTimestamp: 1_764_732_009,
  contentType: 'image/png',
  contentLength: 3,
  contentSha256: null,
  contentUrl: `https://ordinals.com/content/${INSCRIPTION}`,
  sat: 1,
  satRarity: 'common',
  cursed: false,
  burned: false,
  indexerUsed: 'ordinals.com',
  cached: false,
  checkedAt: 0,
};

const missing = (reason: PreflightNotFound['reason']): PreflightNotFound => ({
  exists: false,
  inscriptionId: INSCRIPTION,
  reason,
  indexersChecked: [],
  cached: false,
  checkedAt: 0,
});

const good: ReviewFacts = {
  wallet: WALLET,
  testedWallet: WALLET,
  mint: MINT,
  inscriptionId: INSCRIPTION,
  report: goodReport,
  testError: null,
  bitcoin: { state: 'success', result: found },
};

const withReport = (change: Partial<DryRunReport>): ReviewFacts => ({
  ...good,
  report: { ...goodReport, ...change },
});
const withInscription = (change: Partial<PreflightSuccess>): ReviewFacts => ({
  ...good,
  bitcoin: { state: 'success', result: { ...found, ...change } },
});
const EVERY_TICK: ReadonlySet<Tick> = new Set<Tick>([
  'solana-data',
  'reprint',
  'reissue',
  'few-confirmations',
  'mempool',
  'bitcoin-unreachable',
  'inscription-burned',
  'final',
]);

describe('a burn with nothing to warn about', () => {
  it('needs the final tick and nothing else', () => {
    expect(reviewGate(good)).toEqual({ block: null, ticks: ['final'] });
    expect(mayBurn(good, new Set<Tick>(['final']))).toBe(true);
    expect(mayBurn(good, new Set())).toBe(false);
  });
});

describe('what blocks a burn, whatever is ticked', () => {
  it.each<[string, ReviewFacts, string]>([
    ['no report yet', { ...good, report: null }, 'testing'],
    ['a test that could not run', { ...good, report: null, testError: 'x' }, 'test-failed'],
    ['a failed test beside an old report', { ...good, testError: 'x' }, 'test-failed'],
    ['a report that says the burn fails', withReport({ error: 'x' }), 'test-failed'],
    ['a report about another NFT', withReport({ mint: WALLET }), 'testing'],
    [
      'a report with another inscription',
      withReport({ inscriptionId: OTHER_INSCRIPTION }),
      'testing',
    ],
    ['no wallet', { ...good, wallet: null }, 'wallet-off'],
    ['another wallet', { ...good, wallet: MINT }, 'wallet-changed'],
    [
      'Bitcoin still loading',
      { ...good, bitcoin: { state: 'loading', result: null } },
      'checking-bitcoin',
    ],
    [
      'Bitcoin loading over an old result',
      { ...good, bitcoin: { state: 'loading', result: found } },
      'checking-bitcoin',
    ],
    [
      'a finished check without a result',
      { ...good, bitcoin: { state: 'success', result: null } },
      'checking-bitcoin',
    ],
    [
      'a result for another inscription',
      withInscription({ inscriptionId: OTHER_INSCRIPTION }),
      'checking-bitcoin',
    ],
    [
      'an inscription that does not exist',
      { ...good, bitcoin: { state: 'success', result: missing('not_found') } },
      'inscription-not-found',
    ],
  ])('%s', (_label, facts, block) => {
    expect(reviewGate(facts).block).toBe(block);
    expect(mayBurn(facts, EVERY_TICK)).toBe(false);
  });
});

describe('what needs its own tick', () => {
  it.each<[string, ReviewFacts, Tick[]]>([
    [
      'data that stays on Solana',
      withReport({ solanaInscriptions: [{ standard: 'Metaplex', locked: true }] }),
      ['solana-data', 'final'],
    ],
    [
      'a print number that becomes free',
      withReport({ reprintableNumber: '91' }),
      ['reprint', 'final'],
    ],
    ['an issuer who can mint it again', withReport({ reissuableBy: 'FTX' }), ['reissue', 'final']],
    ['0 confirmations', withInscription({ confirmations: 0 }), ['mempool', 'final']],
    ['1 confirmation', withInscription({ confirmations: 1 }), ['few-confirmations', 'final']],
    ['5 confirmations', withInscription({ confirmations: 5 }), ['few-confirmations', 'final']],
    [
      'no indexer answering',
      { ...good, bitcoin: { state: 'success', result: missing('all_unreachable') } },
      ['bitcoin-unreachable', 'final'],
    ],
    [
      'a check that failed',
      { ...good, bitcoin: { state: 'error', result: null } },
      ['bitcoin-unreachable', 'final'],
    ],
    [
      'a check that failed over an old good result',
      { ...good, bitcoin: { state: 'error', result: found } },
      ['bitcoin-unreachable', 'final'],
    ],
    [
      'an inscription burned on Bitcoin',
      withInscription({ burned: true }),
      ['inscription-burned', 'final'],
    ],
    [
      'an indexer that does not say',
      withInscription({ burned: null }),
      ['inscription-burned', 'final'],
    ],
  ])('%s', (_label, facts, ticks) => {
    expect(reviewGate(facts)).toEqual({ block: null, ticks });
    expect(mayBurn(facts, new Set<Tick>(['final']))).toBe(false);
    expect(mayBurn(facts, new Set(ticks))).toBe(true);
  });
});

describe('every warning at once', () => {
  const allReportWarnings = withReport({
    solanaInscriptions: [{ standard: 'Metaplex', locked: true }],
    reprintableNumber: '91',
    reissuableBy: 'FTX',
  });
  const reportTicks: Tick[] = ['solana-data', 'reprint', 'reissue'];

  it.each<[string, ReviewFacts['bitcoin'], Tick[]]>([
    [
      'few confirmations',
      { state: 'success', result: { ...found, confirmations: 3, burned: true } },
      [...reportTicks, 'few-confirmations', 'inscription-burned', 'final'],
    ],
    [
      'mempool',
      { state: 'success', result: { ...found, confirmations: 0, burned: null } },
      [...reportTicks, 'mempool', 'inscription-burned', 'final'],
    ],
    [
      'Bitcoin unreachable',
      { state: 'error', result: null },
      [...reportTicks, 'bitcoin-unreachable', 'final'],
    ],
  ])('leaving out any one tick keeps Burn off (%s)', (_label, bitcoin, ticks) => {
    const facts = { ...allReportWarnings, bitcoin };
    expect(reviewGate(facts)).toEqual({ block: null, ticks });
    expect(mayBurn(facts, new Set(ticks))).toBe(true);
    for (const left of ticks) {
      const others = [...EVERY_TICK].filter((tick) => tick !== left);
      expect([left, mayBurn(facts, new Set(others))]).toEqual([left, false]);
    }
  });
});
