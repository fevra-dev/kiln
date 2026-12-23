/**
 * Solana inscriptions: data that Metaplex or LibrePlex stored in separate accounts for an NFT.
 * Burning the NFT does not remove them, so the user has to be told.
 */

import { PublicKey } from '@solana/web3.js';
import { LIBREPLEX_INSCRIPTION_PROGRAM, MPL_INSCRIPTION_PROGRAM } from '../programs';

export interface SolanaInscription {
  standard: 'Metaplex' | 'LibrePlex';
  /** True only when the account proves that no authority can change or remove the data. */
  locked: boolean;
}

export interface RawAccount {
  owner: string;
  data: [string, string];
}

/** Enough of each account to reach its authority. */
export const INSCRIPTION_BYTES = 72;

const pda = (seeds: Array<string | PublicKey>, program: PublicKey) =>
  PublicKey.findProgramAddressSync(
    seeds.map((seed) => (typeof seed === 'string' ? Buffer.from(seed) : seed.toBytes())),
    program,
  )[0];

export function inscriptionAddresses(mint: PublicKey): [string, string, string] {
  const metaplex = pda(['Inscription', MPL_INSCRIPTION_PROGRAM, mint], MPL_INSCRIPTION_PROGRAM);
  return [
    metaplex.toBase58(),
    pda(['Inscription', MPL_INSCRIPTION_PROGRAM, metaplex], MPL_INSCRIPTION_PROGRAM).toBase58(),
    pda(['inscription_v3', mint], LIBREPLEX_INSCRIPTION_PROGRAM).toBase58(),
  ];
}

/** Takes the accounts at `inscriptionAddresses`, in the same order. */
export function readInscriptions(
  metaplex: RawAccount | null | undefined,
  metaplexMetadata: RawAccount | null | undefined,
  libreplex: RawAccount | null | undefined,
): SolanaInscription[] {
  const found: SolanaInscription[] = [];
  // Anyone can send SOL to these addresses, so an account counts only if its program owns it.
  if (metaplex?.owner === MPL_INSCRIPTION_PROGRAM.toBase58()) {
    found.push({ standard: 'Metaplex', locked: hasNoMetaplexAuthority(metaplexMetadata) });
  }
  if (libreplex?.owner === LIBREPLEX_INSCRIPTION_PROGRAM.toBase58()) {
    found.push({ standard: 'LibrePlex', locked: hasNoLibreplexAuthority(libreplex) });
  }
  return found;
}

const METAPLEX_RANK_END = 1 + 32 + 1 + 1 + 8;

/** `update_authorities` follows an optional one-byte bump. */
function hasNoMetaplexAuthority(account: RawAccount | null | undefined): boolean {
  if (account?.owner !== MPL_INSCRIPTION_PROGRAM.toBase58()) return false;
  const data = Buffer.from(account.data[0], 'base64');
  const count = METAPLEX_RANK_END + (data[METAPLEX_RANK_END] === 1 ? 2 : 1);
  return data.length >= count + 4 && data.readUInt32LE(count) === 0;
}

/** LibrePlex locks an inscription by giving it to the system program, whose address is all zeros. */
function hasNoLibreplexAuthority(account: RawAccount): boolean {
  const authority = Buffer.from(account.data[0], 'base64').subarray(8, 40);
  return authority.length === 32 && authority.every((byte) => byte === 0);
}
