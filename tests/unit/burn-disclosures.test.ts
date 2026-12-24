import { type BurnDisclosures, assertAsAccepted } from '@/lib/burn-disclosures';

const none: BurnDisclosures = {
  solanaInscriptions: [],
  reprintableNumber: null,
  reissuableBy: null,
};
const inscribed = (locked: boolean): BurnDisclosures => ({
  ...none,
  solanaInscriptions: [{ standard: 'Metaplex', locked }],
});

describe('assertAsAccepted', () => {
  it('passes when the burn is what the user accepted', () => {
    expect(() => assertAsAccepted(none, none)).not.toThrow();
    expect(() => assertAsAccepted(inscribed(true), inscribed(true))).not.toThrow();
  });

  it.each([
    ['a print number became free', none, { ...none, reprintableNumber: '91' }],
    ['somebody can mint it again', none, { ...none, reissuableBy: 'FTX' }],
    ['an inscription appeared', none, inscribed(true)],
    ['an inscription is no longer locked', inscribed(true), inscribed(false)],
  ])('refuses when %s after the preview', (_label, accepted, built) => {
    expect(() => assertAsAccepted(accepted, built)).toThrow(/preview it again/);
  });
});
