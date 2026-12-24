const MAX_LENGTH = 80;

/** Makes on-chain text safe to show: no control, invisible or direction-changing characters. U+2800 is a blank Braille cell. */
export function displayText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value
    .replace(/[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/gu, '')
    .trim()
    .slice(0, MAX_LENGTH);
  return clean || null;
}

/** Solana gives its times in seconds. */
export function displayTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
