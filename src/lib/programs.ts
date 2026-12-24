import { PublicKey } from '@solana/web3.js';

export const TOKEN_METADATA_PROGRAM = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
export const BUBBLEGUM_PROGRAM = new PublicKey('BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY');
export const MPL_CORE_PROGRAM = new PublicKey('CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d');
export const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
export const TOKEN_2022_PROGRAM = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
export const COMPUTE_BUDGET_PROGRAM = new PublicKey('ComputeBudget111111111111111111111111111111');
export const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
export const MPL_INSCRIPTION_PROGRAM = new PublicKey('1NSCRfGeyo7wPUazGbaPBUsTM49e1k2aXewHGARfzSo');
export const LIBREPLEX_INSCRIPTION_PROGRAM = new PublicKey(
  'inscokhJarcjaEs59QbQ7hYjrKz25LEPRfCbP8EmdUp',
);

/** Signed as creator of the NFTs FTX issued, and kept the right to mint them. */
export const FTX_ISSUER = new PublicKey('7WwfRCyBftGU5gcEfKnLzcnFQvq1CUEZafSDcqcC5PVk');

const ASSOCIATED_TOKEN_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const WNS_PROGRAM = new PublicKey('wns1gDLt8fgLcGhWi5MqAqgXpwEP1JftKE9eZnXS1HM');
/** The Wen New Standard makes this address the freeze and mint authority of every NFT. */
export const WNS_MANAGER = PublicKey.findProgramAddressSync(
  [new TextEncoder().encode('manager')],
  WNS_PROGRAM,
)[0];

export function associatedTokenAddress(
  mint: PublicKey,
  owner: PublicKey,
  tokenProgram: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBytes(), tokenProgram.toBytes(), mint.toBytes()],
    ASSOCIATED_TOKEN_PROGRAM,
  )[0];
}

export function metadataAddress(mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [new TextEncoder().encode('metadata'), TOKEN_METADATA_PROGRAM.toBytes(), mint.toBytes()],
    TOKEN_METADATA_PROGRAM,
  )[0];
}

/** First eight bytes of sha256("global:burn") and sha256("global:burn_v2"). */
const BUBBLEGUM_BURN = [116, 110, 29, 56, 107, 219, 42, 93];
const BUBBLEGUM_BURN_V2 = [115, 210, 34, 240, 232, 143, 183, 16];
const AFTER_THREE_HASHES = 8 + 32 * 3;

/** Core's `BurnV1`: instruction 12, then "no compression proof". */
export const CORE_BURN_DATA = Uint8Array.from([12, 0]);

/** The asset a Core instruction burns, or null if it is not a burn of one asset. */
export function burnedCoreAsset(data: Uint8Array, accounts: string[]): string | null {
  return data[0] === CORE_BURN_DATA[0] ? (accounts[0] ?? null) : null;
}

export function u64le(value: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, value, true);
  return out;
}

export function cnftAssetId(tree: PublicKey, nonce: bigint): PublicKey {
  return PublicKey.findProgramAddressSync(
    [new TextEncoder().encode('asset'), tree.toBytes(), u64le(nonce)],
    BUBBLEGUM_PROGRAM,
  )[0];
}

/**
 * The cNFT a Bubblegum instruction burns, or null if it is not a burn its owner approved. Delegates can
 * burn NFTs that other people own, but only the owner can teleburn. `signers` signed the transaction.
 */
export function burnedCnft(data: Uint8Array, accounts: string[], signers: string[]): string | null {
  const calls = (discriminator: number[]) => discriminator.every((byte, i) => data[i] === byte);
  if (calls(BUBBLEGUM_BURN)) {
    const [, owner = '', delegate, tree] = accounts;
    // Bubblegum requires one of the two to sign, so an owner without a delegate always approved.
    const ownerApproved = owner === delegate || signers.includes(owner);
    return ownerApproved ? cnftAt(tree, data, AFTER_THREE_HASHES) : null;
  }
  if (!calls(BUBBLEGUM_BURN_V2)) return null;

  const [, payer, authority, owner, , tree] = accounts;
  const approver = authority === BUBBLEGUM_PROGRAM.toBase58() ? payer : authority;
  if (approver !== owner) return null;

  const afterOption = (offset: number, size: number) => offset + (data[offset] ? 1 + size : 1);
  const afterAssetDataHash = afterOption(AFTER_THREE_HASHES, 32);
  return cnftAt(tree, data, afterOption(afterAssetDataHash, 1));
}

function cnftAt(tree: string | undefined, data: Uint8Array, nonceOffset: number): string | null {
  if (!tree || data.length < nonceOffset + 8) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return cnftAssetId(new PublicKey(tree), view.getBigUint64(nonceOffset, true)).toBase58();
}
