/**
 * Sliding-window limit held in this process's memory.
 *
 * ponytail: each serverless instance counts separately, so the real ceiling is limit × instances.
 * Move to a shared store or the host's firewall if RPC quota is ever abused.
 */

const hits = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export interface RateLimit {
  maxRequests: number;
  windowMs: number;
}

/** Records a request. Returns 0 if allowed, otherwise the milliseconds until the next one is. */
export function retryAfterMs(key: string, { maxRequests, windowMs }: RateLimit): number {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  const [oldest] = recent;
  if (oldest !== undefined && recent.length >= maxRequests) return oldest + windowMs - now;

  if (!hits.has(key) && hits.size >= MAX_KEYS) hits.clear();
  hits.set(key, [...recent, now]);
  return 0;
}

export function clearRateLimits(): void {
  hits.clear();
}
