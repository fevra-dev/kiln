/** Asks for a burn, checks it, has the wallet sign it, sends it and waits for the chain's answer. */

import { type Connection, SendTransactionError, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import { assertAsAccepted, type BurnDisclosures } from './burn-disclosures';
import { checkBurnTransaction, type ExpectedBurn } from './burn-tx-check';
import { confirmSignature } from './confirm-signature';
import type { BuiltBurnTx } from './local-burn/types';
import { clearPendingBurn, savePendingBurn } from './pending-burn';
import { postJson } from './post-json';

export type BurnOutcome =
  | { status: 'not-sent'; reason: string }
  | { status: 'wallet-changed' }
  /** `unanswered` may still burn the NFT, so it must never be shown as a failure. */
  | { status: 'failed' | 'unanswered' | 'confirmed'; signature: string };

export type BurnView = 'waiting' | 'sending' | BurnOutcome['status'];

export interface SendBurnArgs {
  burn: ExpectedBurn;
  name: string | null;
  accepted: BurnDisclosures;
  currentWallet: () => string | null;
  /** Whether the page that shows this burn is still there. Nothing is signed or sent without it. */
  isOpen: () => boolean;
  signTransaction: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
  connection: Pick<Connection, 'sendRawTransaction' | 'getSignatureStatuses'>;
  /** Called once the burn is on its way, or may be. */
  onSent: (signature: string) => void;
}

export async function sendBurn(args: SendBurnArgs): Promise<BurnOutcome> {
  const { burn, name, accepted, currentWallet, isOpen, signTransaction, connection, onSent } = args;
  const walletChanged = () => currentWallet() !== burn.owner;
  const assertOpen = () => {
    if (!isOpen()) throw new Error('You left the page, so nothing was sent.');
  };

  let signature: string;
  let signedBytes: Uint8Array;
  try {
    if (walletChanged()) return { status: 'wallet-changed' };
    const built = await postJson<BuiltBurnTx>('/api/tx/burn-memo', burn);
    const unsigned = VersionedTransaction.deserialize(
      Uint8Array.from(atob(built.transaction), (char) => char.charCodeAt(0)),
    );
    checkBurnTransaction(unsigned, burn);
    assertAsAccepted(accepted, built);
    if (walletChanged()) return { status: 'wallet-changed' };
    assertOpen();

    const signed = await signTransaction(unsigned);
    assertOpen();
    signature = bs58.encode(signed.signatures[0] ?? new Uint8Array());
    signedBytes = signed.serialize();
  } catch (error) {
    return { status: 'not-sent', reason: reasonOf(error) };
  }

  const { mint, inscriptionId } = burn;
  savePendingBurn({ signature, mint, inscriptionId, name, sentAt: Date.now() });
  try {
    await connection.sendRawTransaction(signedBytes, { preflightCommitment: 'confirmed' });
  } catch (error) {
    if (wasRefused(error)) {
      clearPendingBurn(signature);
      return { status: 'not-sent', reason: reasonOf(error) };
    }
  }
  onSent(signature);

  const answer = await confirmSignature(connection, signature);
  if (answer !== 'confirmed' && answer !== 'failed') return { status: 'unanswered', signature };
  clearPendingBurn(signature);
  return { status: answer, signature };
}

/** Runs one call at a time. A call made before the last one settled does nothing and answers null. */
export function once<Args extends unknown[], Answer>(run: (...args: Args) => Promise<Answer>) {
  let running = false;
  return (...args: Args): Promise<Answer> | null => {
    if (running) return null;
    running = true;
    return run(...args).finally(() => {
      running = false;
    });
  };
}

/** Only a failed test before sending means that nothing was sent. After any other error the burn may have landed. */
function wasRefused(error: unknown): error is SendTransactionError {
  if (!(error instanceof SendTransactionError)) return false;
  const { message } = error.transactionError;
  return (
    /^Transaction simulation failed/i.test(message) && !/already been processed/i.test(message)
  );
}

function reasonOf(error: unknown): string {
  if (error instanceof SendTransactionError) return error.transactionError.message;
  return error instanceof Error && error.message ? error.message : 'The burn could not be sent.';
}

export function onBack(view: BurnView): 'stay' | 'review' | 'restart' {
  switch (view) {
    case 'waiting':
    case 'sending':
    case 'unanswered':
      return 'stay';
    case 'not-sent':
    case 'wallet-changed':
    case 'failed':
      return 'review';
    case 'confirmed':
      return 'restart';
  }
}
