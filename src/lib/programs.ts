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

/** First eight bytes of sha256("global:burn"), Bubblegum's V1 burn. */
export const BUBBLEGUM_BURN_DISCRIMINATOR = Uint8Array.from([116, 110, 29, 56, 107, 219, 42, 93]);
const BURN_NONCE_OFFSET = 8 + 32 * 3;
const BURN_TREE_ACCOUNT = 3;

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

/** The cNFT a Bubblegum instruction burns, or null if it is not a V1 burn. */
export function burnedCnft(data: Uint8Array, accounts: string[]): string | null {
  const tree = accounts[BURN_TREE_ACCOUNT];
  if (data.length < BURN_NONCE_OFFSET + 8 || !tree) return null;
  if (!BUBBLEGUM_BURN_DISCRIMINATOR.every((byte, i) => data[i] === byte)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const nonce = view.getBigUint64(BURN_NONCE_OFFSET, true);
  return cnftAssetId(new PublicKey(tree), nonce).toBase58();
}
