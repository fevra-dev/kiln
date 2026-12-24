import { PublicKey } from '@solana/web3.js';
import { z } from 'zod';
import { isValidInscriptionId } from './teleburn';

export function isValidPublicKey(value: string): boolean {
  try {
    return new PublicKey(value).toBase58() === value;
  } catch {
    return false;
  }
}

const address = z.string().max(44).refine(isValidPublicKey);

export const burnRequestSchema = z.object({
  /** Mint address, or asset id for a compressed NFT. */
  mint: address,
  owner: address,
  inscriptionId: z.string().max(80).refine(isValidInscriptionId),
});

export const verifyRequestSchema = z.object({ mint: address });

export const historyRequestSchema = z.object({ wallet: address });

export const nftListRequestSchema = z.object({ wallet: address });
