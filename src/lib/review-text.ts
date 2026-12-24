/** What Review says about each thing the user has to accept. */

import { shorten } from '@/components/ui/ShortId';
import { type ReviewFacts, SETTLED_CONFIRMATIONS, type Tick } from './review-gate';

export interface TickText {
  title: string;
  body: string[];
  confirm: string;
}

export function tickText(tick: Tick, facts: ReviewFacts): TickText {
  const { report, mint, inscriptionId } = facts;
  const { result } = facts.bitcoin;
  const inscription = result?.exists ? result : null;

  switch (tick) {
    case 'solana-data':
      return {
        title: 'Some data will stay on Solana',
        body: (report?.solanaInscriptions ?? []).map(
          ({ standard, locked }) =>
            `This NFT has a ${standard} Inscription: data kept in a separate Solana account. The burn destroys the NFT but not that data. ${
              locked
                ? 'It is locked, so nobody can change or remove it.'
                : 'It is not locked, so whoever controls it may still change it.'
            }`,
        ),
        confirm: 'I understand that this data stays on Solana after the burn.',
      };
    case 'reprint': {
      const print = `print #${report?.reprintableNumber}`;
      return {
        title: `P${print.slice(1)} could be made again`,
        body: [
          `This wallet also holds the original this NFT was printed from. The burn destroys this print for good, but it frees its number, so a new ${print} could be made on Solana later. It would be a different NFT, and this teleburn would still be valid.`,
        ],
        confirm: `I understand that a new ${print} could be made on Solana.`,
      };
    }
    case 'reissue': {
      const issuer = report?.reissuableBy;
      return {
        title: `${issuer} could make this NFT again`,
        body: [
          `${issuer} issued this NFT and kept the right to make more copies. The burn destroys the only copy, but whoever controls ${issuer}'s key could make a new one at the same address. Your teleburn would stay on record.`,
        ],
        confirm: `I understand that ${issuer} could make this NFT again on Solana.`,
      };
    }
    case 'few-confirmations':
      return {
        title: `This inscription has ${inscription?.confirmations} of ${SETTLED_CONFIRMATIONS} confirmations on Bitcoin`,
        body: [
          `Bitcoin can still drop its newest blocks. If that happens to this inscription, your NFT is gone and points to nothing. It is safer to wait for ${SETTLED_CONFIRMATIONS}.`,
        ],
        confirm: 'I understand that this inscription could still disappear.',
      };
    case 'mempool':
      return {
        title: 'This inscription is not confirmed on Bitcoin yet',
        body: [
          'It can still be dropped or replaced. If you burn now and that happens, your NFT is gone and points to nothing.',
        ],
        confirm: 'Type MEMPOOL to accept this risk',
      };
    case 'bitcoin-unreachable':
      return {
        title: 'We could not check this inscription on Bitcoin',
        body: [
          'The services we ask did not answer. The inscription may exist, but we cannot tell right now.',
        ],
        confirm: 'I have checked myself that this inscription exists on Bitcoin.',
      };
    case 'inscription-burned':
      return {
        title: inscription?.burned
          ? 'This inscription was burned on Bitcoin'
          : 'We could not tell whether this inscription was burned on Bitcoin',
        body: [],
        confirm: 'I still want my NFT to point to it.',
      };
    case 'final':
      return {
        title: `This destroys NFT ${shorten(mint)} for good and records inscription ${shorten(inscriptionId)} in its place. Nobody can undo it.`,
        body: [],
        confirm: 'I understand',
      };
  }
}

/** What to say while a box is still empty, or undefined when none is. */
export function emptyBoxes(
  ticks: readonly Tick[],
  accepted: ReadonlySet<Tick>,
): string | undefined {
  const empty = ticks.filter((tick) => !accepted.has(tick)).length;
  if (empty === 0) return undefined;
  return empty === 1 ? '1 box above is still empty.' : `${empty} boxes above are still empty.`;
}
