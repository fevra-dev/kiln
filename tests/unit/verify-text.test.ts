import { verifyText } from '@/lib/verify-text';

it.each([
  ['teleburned', 'Teleburned to Bitcoin', 'One confirmed transaction burned this NFT'],
  ['reissued', 'Teleburned, but a copy exists', 'At least one other copy exists on Solana now.'],
  ['burned', 'Burned, but not teleburned', 'no teleburn record was found'],
  ['active', 'Not burned', 'If you burned it in the last few minutes, check again shortly.'],
  ['inconclusive', 'Could not tell', 'This is not a "no".'],
] as const)('%s reads "%s"', (status, title, part) => {
  expect(verifyText(status).title).toBe(title);
  expect(verifyText(status).detail).toContain(part);
});
