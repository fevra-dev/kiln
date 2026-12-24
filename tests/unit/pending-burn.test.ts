import bs58 from 'bs58';
import {
  clearPendingBurn,
  mayStartOver,
  readPendingBurn,
  savePendingBurn,
} from '@/lib/pending-burn';
import { INSCRIPTION, stubSessionStorage } from '../helpers';

const KEY = 'kiln_pending_burn';
const BURN = {
  signature: bs58.encode(new Uint8Array(64).fill(7)),
  mint: '4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T',
  inscriptionId: INSCRIPTION,
  name: 'Mad Lads #1',
  sentAt: 1_000,
};

describe('the remembered burn', () => {
  beforeEach(stubSessionStorage);

  it('survives until it is cleared', () => {
    expect(readPendingBurn()).toBeNull();
    savePendingBurn(BURN);
    expect(readPendingBurn()).toEqual(BURN);
    clearPendingBurn(null);
    clearPendingBurn('another');
    expect(readPendingBurn()).toEqual(BURN);
    clearPendingBurn(BURN.signature);
    expect(readPendingBurn()).toBeNull();
  });

  it('may have no name, and a stored name is made safe to show', () => {
    savePendingBurn({ ...BURN, name: null });
    expect(readPendingBurn()).toEqual({ ...BURN, name: null });
    savePendingBurn({ ...BURN, name: 'Mad\u202E Lads' });
    expect(readPendingBurn()).toMatchObject({ name: 'Mad Lads' });
  });

  it.each([
    ['bad JSON', '{'],
    ['a bad address', JSON.stringify({ ...BURN, mint: 'nope' })],
    ['a bad inscription ID', JSON.stringify({ ...BURN, inscriptionId: 'nope' })],
    ['a bad signature', JSON.stringify({ ...BURN, signature: BURN.mint })],
    ['a bad time', JSON.stringify({ ...BURN, sentAt: 'now' })],
  ])('is dropped when it holds %s', (_label, stored) => {
    sessionStorage.setItem(KEY, stored);
    expect(readPendingBurn()).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });
});

it('a browser that blocks storage never stops a burn', () => {
  const blocked = () => {
    throw new Error('blocked');
  };
  stubSessionStorage({ getItem: blocked, setItem: blocked, removeItem: blocked });
  expect(() => savePendingBurn(BURN)).not.toThrow();
  expect(() => clearPendingBurn(BURN.signature)).not.toThrow();
  expect(readPendingBurn()).toBeNull();
});

it.each([
  [179_999, 'absent', false],
  [180_000, 'absent', true],
  [180_000, 'unknown', false],
] as const)('after %d ms and "%s", starting over is allowed: %p', (waited, last, allowed) =>
  expect(mayStartOver(BURN.sentAt, BURN.sentAt + waited, last)).toBe(allowed),
);
