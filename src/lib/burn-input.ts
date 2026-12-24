/** What the user chose, and what still keeps them from Review. */

import type { UsePreflightResult } from './hooks/useInscriptionPreflight';
import { isValidPublicKey } from './request-schemas';
import { SETTLED_CONFIRMATIONS } from './review-gate';
import { isValidInscriptionId } from './teleburn';

export interface Choice {
  mint: string;
  inscriptionId: string;
}

type Bitcoin = Pick<UsePreflightResult, 'state' | 'result'>;

const PASTED_ID =
  /^(?:https:\/\/ordinals\.com\/(?:inscription|content)\/)?([0-9a-f]{64}i\d+)(?:[/?#].*)?$/i;

export function inscriptionIdFrom(text: string): string {
  const typed = text.trim();
  return PASTED_ID.exec(typed)?.[1]?.toLowerCase() ?? typed;
}

/** The check keeps its previous answer while it loads, so an answer counts only for its own ID. */
function answerFor(inscriptionId: string, { state, result }: Bitcoin) {
  return state === 'success' && result?.inscriptionId === inscriptionId ? result : null;
}

export function whatIsMissing(args: {
  connected: boolean;
  choice: Choice;
  bitcoin: Bitcoin;
}): string | undefined {
  const { mint, inscriptionId } = args.choice;
  if (!args.connected) return 'Connect a wallet';
  if (!isValidPublicKey(mint)) return "Add the NFT's address";
  if (!isValidInscriptionId(inscriptionId)) return 'Add the inscription ID';
  const answer = answerFor(inscriptionId, args.bitcoin);
  if (answer?.exists === false && answer.reason === 'not_found') {
    return 'That inscription was not found on Bitcoin';
  }
  return undefined;
}

export function bitcoinAnswer(inscriptionId: string, bitcoin: Bitcoin): string | null {
  if (!isValidInscriptionId(inscriptionId)) return null;
  const answer = answerFor(inscriptionId, bitcoin);
  if (bitcoin.state === 'error' || (answer?.exists === false && answer.reason !== 'not_found')) {
    return 'We could not check it on Bitcoin. Review asks again.';
  }
  if (answer === null) return 'Checking Bitcoin…';
  if (!answer.exists) return 'Not found on Bitcoin. Check the ID for a mistake.';
  if (answer.confirmations >= SETTLED_CONFIRMATIONS) return 'Found. Confirmed on Bitcoin.';
  if (answer.confirmations >= 1) {
    return `Found, with ${answer.confirmations} of ${SETTLED_CONFIRMATIONS} confirmations on Bitcoin.`;
  }
  return 'Found, but not confirmed on Bitcoin yet.';
}
