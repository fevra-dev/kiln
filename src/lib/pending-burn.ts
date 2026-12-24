/** Remembers a burn that was sent but not yet answered, so that a reload does not forget it. */

import bs58 from 'bs58';
import { z } from 'zod';
import type { Confirmation } from './confirm-signature';
import { displayText } from './display-text';
import { burnRequestSchema } from './request-schemas';

const KEY = 'kiln_pending_burn';
const START_OVER_AFTER_MS = 180_000;

const pendingBurnSchema = burnRequestSchema.pick({ mint: true, inscriptionId: true }).extend({
  signature: z.string().max(88).refine(isSignature),
  name: z.string().nullable().transform(displayText),
  sentAt: z.number().int().nonnegative(),
});

export type PendingBurn = z.infer<typeof pendingBurnSchema>;

function isSignature(value: string): boolean {
  try {
    return bs58.decode(value).length === 64;
  } catch {
    return false;
  }
}

export function savePendingBurn(burn: PendingBurn): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(burn));
  } catch {
    // Without storage a reload forgets the burn. That is no reason to stop it.
  }
}

export function readPendingBurn(): PendingBurn | null {
  try {
    const stored = sessionStorage.getItem(KEY);
    if (stored !== null) return pendingBurnSchema.parse(JSON.parse(stored));
  } catch {
    emptyStorage();
  }
  return null;
}

/** Another burn may have been stored since, and its record stays. */
export function clearPendingBurn(signature: string | null): void {
  if (readPendingBurn()?.signature === signature) emptyStorage();
}

function emptyStorage(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage that cannot be reached holds nothing to clear.
  }
}

/** A burn may be started over only once it is too old to land and Solana says it never did. */
export function mayStartOver(sentAt: number, now: number, last: Confirmation): boolean {
  return now - sentAt >= START_OVER_AFTER_MS && last === 'absent';
}
