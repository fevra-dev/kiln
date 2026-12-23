import type { Connection } from '@solana/web3.js';

export type Confirmation = 'confirmed' | 'failed' | 'unknown';

/** Polls for a result. "unknown" means the burn may still land, so callers must not call it failed. */
export async function confirmSignature(
  connection: Pick<Connection, 'getSignatureStatuses'>,
  signature: string,
  { timeoutMs = 75_000, intervalMs = 2_000 } = {},
): Promise<Confirmation> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- polling
      const { value } = await connection.getSignatureStatuses([signature]);
      const [status] = value;
      if (status?.err) return 'failed';
      if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized')
        return 'confirmed';
    } catch {
      // A failed poll says nothing about the burn; keep asking until the deadline.
    }
    // oxlint-disable-next-line no-await-in-loop -- polling
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return 'unknown';
}
