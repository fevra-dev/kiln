import type { BuiltBurnTx } from './local-burn/types';

/** What the burn does not undo. The preview shows it and the user accepts it. */
export type BurnDisclosures = Pick<
  BuiltBurnTx,
  'solanaInscriptions' | 'reprintableNumber' | 'reissuableBy'
>;

/** The chain can change between the preview and signing, so the burn is compared with what was accepted. */
export function assertAsAccepted(accepted: BurnDisclosures, built: BurnDisclosures): void {
  const facts = ({ solanaInscriptions, reprintableNumber, reissuableBy }: BurnDisclosures) =>
    JSON.stringify([
      solanaInscriptions.map(({ standard, locked }) => [standard, locked]),
      reprintableNumber,
      reissuableBy,
    ]);
  if (facts(accepted) !== facts(built)) {
    throw new Error(
      'Something about this burn changed since the preview. Go back and preview it again. Nothing was signed.',
    );
  }
}
