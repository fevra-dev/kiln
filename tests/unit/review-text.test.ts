import type { DryRunReport } from '@/lib/dry-run';
import type { PreflightSuccess } from '@/lib/inscription-preflight';
import type { ReviewFacts, Tick } from '@/lib/review-gate';
import { emptyBoxes, tickText } from '@/lib/review-text';

const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const INSCRIPTION = `${'7a41'.repeat(16)}i0`;
const NAME = 'Spam (7xKX) for good';

const report: DryRunReport = {
  timestamp: '2026-12-24T00:00:00.000Z',
  mint: MINT,
  inscriptionId: INSCRIPTION,
  nftKind: 'pnft',
  nftName: NAME,
  nftPicture: null,
  solanaInscriptions: [
    { standard: 'Metaplex', locked: true },
    { standard: 'LibrePlex', locked: false },
  ],
  reprintableNumber: '7',
  reissuableBy: 'FTX',
  instructions: [],
  feeLamports: 6000,
  unitsConsumed: 100_000,
  logs: [],
  error: null,
};

const inscription: PreflightSuccess = {
  exists: true,
  inscriptionId: INSCRIPTION,
  confirmations: 2,
  genesisBlockHeight: 875_432,
  genesisTimestamp: 1_764_732_009,
  contentType: 'image/png',
  contentLength: 3,
  contentSha256: null,
  contentUrl: `https://ordinals.com/content/${INSCRIPTION}`,
  sat: 1,
  satRarity: 'common',
  cursed: false,
  burned: null,
  indexerUsed: 'ordinals.com',
  cached: false,
  checkedAt: 0,
};

const factsWith = (changes: Partial<PreflightSuccess> = {}): ReviewFacts => ({
  wallet: 'w',
  testedWallet: 'w',
  mint: MINT,
  inscriptionId: INSCRIPTION,
  report,
  testError: null,
  bitcoin: { state: 'success', result: { ...inscription, ...changes } },
});

const ALL_TICKS: Record<Tick, true> = {
  'solana-data': true,
  reprint: true,
  reissue: true,
  'few-confirmations': true,
  mempool: true,
  'bitcoin-unreachable': true,
  'inscription-burned': true,
  final: true,
};

describe('tickText', () => {
  it.each(Object.keys(ALL_TICKS) as Tick[])('says %s calmly and without the name', (tick) => {
    const { title, body, confirm } = tickText(tick, factsWith());
    expect(title).not.toBe('');
    expect(confirm).not.toBe('');

    const words = [title, ...body, confirm].join(' ');
    expect(words).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(words).not.toContain(NAME);
    const shouted = words.match(/\b[A-Z]{2,}\b/g) ?? [];
    expect(shouted.filter((word) => !['MEMPOOL', 'FTX', 'NFT'].includes(word))).toEqual([]);
  });

  it('says for each inscription on Solana whether it is locked', () => {
    const { body } = tickText('solana-data', factsWith());
    expect(body).toHaveLength(2);
    expect(body[0]).toMatch(/Metaplex.*It is locked/);
    expect(body[1]).toMatch(/LibrePlex.*It is not locked/);
  });

  it('names the print number, the issuer and the confirmations', () => {
    expect(tickText('reprint', factsWith()).confirm).toContain('#7');
    expect(tickText('reissue', factsWith()).confirm).toContain('FTX');
    expect(tickText('few-confirmations', factsWith()).title).toContain('2 of 6');
  });

  it('does not call an inscription burned when nobody said so', () => {
    const titleFor = (burned: boolean | null) =>
      tickText('inscription-burned', factsWith({ burned })).title;
    expect(titleFor(true)).toBe('This inscription was burned on Bitcoin');
    expect(titleFor(null)).toBe('We could not tell whether this inscription was burned on Bitcoin');
  });

  it('names both IDs a last time', () => {
    expect(tickText('final', factsWith())).toEqual({
      title:
        'This destroys NFT 98HS6b3L…pi3ScQFg for good and records inscription 7a417a41…417a41i0 in its place. Nobody can undo it.',
      body: [],
      confirm: 'I understand',
    });
  });
});

describe('emptyBoxes', () => {
  it('counts what is still open, and says nothing when all is done', () => {
    const ticks: Tick[] = ['mempool', 'inscription-burned', 'final'];
    expect(emptyBoxes(ticks, new Set())).toBe('3 boxes above are still empty.');
    expect(emptyBoxes(ticks, new Set<Tick>(['mempool', 'final']))).toBe(
      '1 box above is still empty.',
    );
    expect(emptyBoxes(ticks, new Set(ticks))).toBeUndefined();
  });
});
