import { bitcoinAnswer, inscriptionIdFrom, whatIsMissing } from '@/lib/burn-input';
import type { PreflightResponse } from '@/lib/inscription-preflight';
import { INSCRIPTION } from '../helpers';

const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
const OTHER = `${'b'.repeat(64)}i0`;
const choice = { mint: MINT, inscriptionId: INSCRIPTION };

const found = (confirmations: number, inscriptionId = INSCRIPTION) => ({
  state: 'success' as const,
  result: { exists: true, inscriptionId, confirmations } as PreflightResponse,
});
const missing = (reason: 'not_found' | 'all_unreachable', inscriptionId = INSCRIPTION) => ({
  state: 'success' as const,
  result: { exists: false, inscriptionId, reason } as PreflightResponse,
});

describe('inscriptionIdFrom', () => {
  it.each([
    ['spaces around it', `  ${INSCRIPTION}\n`],
    ['capitals', INSCRIPTION.toUpperCase()],
    ['its page', `https://ordinals.com/inscription/${INSCRIPTION}`],
    ['its content', `https://ordinals.com/content/${INSCRIPTION}`],
    ['its page with a query', `https://ordinals.com/inscription/${INSCRIPTION}?a=1#b`],
  ])('takes the ID out of %s', (_, text) => {
    expect(inscriptionIdFrom(text)).toBe(INSCRIPTION);
  });

  it.each([
    'Not An ID',
    INSCRIPTION.slice(0, 40).toUpperCase(),
    `https://ordinals.com.evil.test/inscription/${INSCRIPTION}`,
    `https://evil.test/inscription/${INSCRIPTION}`,
    `https://evil.test/?u=https://ordinals.com/inscription/${INSCRIPTION}`,
    `https://ordinals.com/block/${INSCRIPTION}`,
    `https://ordinals.com/inscription/${INSCRIPTION}0x`,
  ])('leaves %s as typed', (text) => {
    expect(inscriptionIdFrom(text)).toBe(text);
  });
});

describe('whatIsMissing', () => {
  const ask = (change: Partial<Parameters<typeof whatIsMissing>[0]>) =>
    whatIsMissing({ connected: true, choice, bitcoin: found(6), ...change });

  it('names the first thing the user still has to do', () => {
    const empty = { mint: '', inscriptionId: '' };
    expect(ask({ connected: false, choice: empty })).toBe('Connect a wallet');
    expect(ask({ choice: empty })).toBe("Add the NFT's address");
    expect(ask({ choice: { ...choice, mint: 'nonsense' } })).toBe("Add the NFT's address");
    expect(ask({ choice: { ...choice, inscriptionId: 'abc' } })).toBe('Add the inscription ID');
    expect(ask({ bitcoin: missing('not_found') })).toBe(
      'That inscription was not found on Bitcoin',
    );
  });

  it('lets the user go on when only the check is unfinished, because Review asks again', () => {
    expect(ask({})).toBeUndefined();
    expect(ask({ bitcoin: { state: 'loading', result: null } })).toBeUndefined();
    expect(ask({ bitcoin: { state: 'error', result: null } })).toBeUndefined();
    expect(ask({ bitcoin: missing('all_unreachable') })).toBeUndefined();
  });

  it('does not hold an earlier answer against another inscription', () => {
    expect(ask({ bitcoin: missing('not_found', OTHER) })).toBeUndefined();
  });
});

describe('bitcoinAnswer', () => {
  const UNREACHABLE = 'We could not check it on Bitcoin. Review asks again.';

  it.each([
    [found(6), 'Found. Confirmed on Bitcoin.'],
    [found(5), 'Found, with 5 of 6 confirmations on Bitcoin.'],
    [found(0), 'Found, but not confirmed on Bitcoin yet.'],
    [missing('not_found'), 'Not found on Bitcoin. Check the ID for a mistake.'],
    [missing('all_unreachable'), UNREACHABLE],
    [{ state: 'error' as const, result: null }, UNREACHABLE],
    [{ state: 'loading' as const, result: null }, 'Checking Bitcoin…'],
    [found(6, OTHER), 'Checking Bitcoin…'],
  ])('%j reads %s', (bitcoin, sentence) => {
    expect(bitcoinAnswer(INSCRIPTION, bitcoin)).toBe(sentence);
  });

  it('says nothing about an ID that is not finished', () => {
    expect(bitcoinAnswer('7a41', found(6))).toBeNull();
  });
});
