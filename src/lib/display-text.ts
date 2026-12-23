const MAX_LENGTH = 80;

/** Makes on-chain text safe to show: no control, invisible or direction-changing characters. */
export function displayText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
    .trim()
    .slice(0, MAX_LENGTH);
  return clean || null;
}
