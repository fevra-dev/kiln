import type { Connection } from '@solana/web3.js';

export type Confirmation = 'confirmed' | 'failed' | 'unknown' | 'absent';

/**
 * Polls for a result. "unknown" means the burn may still land, so callers must not call it failed.
 * "absent" means Solana searched its whole history and does not know the transaction. Without
 * `searchHistory` it looks only at recent ones, so silence stays "unknown".
 */
export async function confirmSignature(
  connection: Pick<Connection, 'getSignatureStatuses'>,
  signature: string,
  {
    timeoutMs = 75_000,
    intervalMs = 2_000,
    searchHistory = false,
  }: { timeoutMs?: number; intervalMs?: number; searchHistory?: boolean } = {},
): Promise<Confirmation> {
  const deadline = Date.now() + timeoutMs;
  let silence: 'unknown' | 'absent' = 'unknown';
  while (Date.now() < deadline) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- polling
      const { value } = await connection.getSignatureStatuses([signature], {
        searchTransactionHistory: searchHistory,
      });
      const [status] = value;
      if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized')
        return status.err ? 'failed' : 'confirmed';
      silence = searchHistory && status === null ? 'absent' : 'unknown';
    } catch {
      silence = 'unknown';
      // A failed poll says nothing about the burn; keep asking until the deadline.
    }
    // oxlint-disable-next-line no-await-in-loop -- polling
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return silence;
}
