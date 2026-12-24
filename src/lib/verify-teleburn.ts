/** Looks up whether an NFT was teleburned, using only what the chain records. */

import { PublicKey, SystemProgram } from '@solana/web3.js';
import { LEGACY_MEMO_HINT, findTeleburns, readTeleburns, type FoundTeleburn } from './burn-proof';
import { fetchAsset } from './local-burn/detect';
import { AssetNotFoundError, NotAnNftError } from './local-burn/errors';
import { readFtxMint } from './local-burn/ftx-burn';
import type { DasAsset } from './local-burn/types';
import { FTX_ISSUER, MPL_CORE_PROGRAM } from './programs';
import { rpcCall } from './server-rpc';

export interface VerifyResult {
  mint: string;
  /** `reissued`: teleburned, but a copy exists on Solana now. */
  status: 'teleburned' | 'reissued' | 'burned' | 'active' | 'inconclusive';
  compressed: boolean;
  teleburn: FoundTeleburn | null;
}

export async function verifyTeleburn(mint: string, rpcUrl: string): Promise<VerifyResult> {
  const asset = await fetchAsset(mint, rpcUrl).catch((error: unknown) => {
    if (error instanceof AssetNotFoundError) return null;
    throw error;
  });
  return asset?.compression?.compressed
    ? verifyCompressed(mint, asset.burnt === true, rpcUrl)
    : verifyMint(mint, asset, rpcUrl);
}

async function verifyCompressed(
  mint: string,
  burnt: boolean,
  rpcUrl: string,
): Promise<VerifyResult> {
  const base = { mint, compressed: true, teleburn: null };
  if (!burnt) return { ...base, status: 'active' };

  const { items } = await rpcCall<{ items: Array<[string, string]> }>(
    rpcUrl,
    'getSignaturesForAsset',
    { id: mint, page: 1, limit: 1_000 },
  );
  const burns = items.filter(([, type]) => /burn/i.test(type)).map(([signature]) => signature);
  if (burns.length === 0) return { ...base, status: 'inconclusive' };

  const found = await readTeleburns(rpcUrl, burns);
  const teleburn = found.find((t) => t.asset === mint) ?? null;
  return { ...base, teleburn, status: teleburn ? 'teleburned' : 'burned' };
}

async function verifyMint(
  mint: string,
  asset: DasAsset | null,
  rpcUrl: string,
): Promise<VerifyResult> {
  const { value: account } = await rpcCall<{ value: OnChainAccount | null }>(
    rpcUrl,
    'getAccountInfo',
    [mint, { encoding: 'jsonParsed', commitment: 'confirmed' }],
  );
  const gone = isGone(account, asset);

  // A v1 teleburn destroys the token; only legacy retires left it in the incinerator. Teleburns of an
  // original's prints name the original too, so a living NFT can collect many v1 memos.
  // The exception is an NFT whose issuer can mint it again: a living one may have been teleburned before.
  const countsV1 = gone || (await canBeReissued(mint, account, rpcUrl));
  const { teleburns, complete } = countsV1
    ? await findTeleburns(rpcUrl, mint)
    : await findTeleburns(rpcUrl, mint, undefined, LEGACY_MEMO_HINT);
  const teleburn =
    teleburns.find((t) => t.asset === mint && (countsV1 || t.format !== 'v1')) ?? null;

  return { mint, compressed: false, teleburn, status: statusOf(teleburn, gone, complete) };
}

function statusOf(
  teleburn: FoundTeleburn | null,
  gone: boolean,
  complete: boolean,
): VerifyResult['status'] {
  if (teleburn) return gone || teleburn.format !== 'v1' ? 'teleburned' : 'reissued';
  if (!complete) return 'inconclusive';
  return gone ? 'burned' : 'active';
}

async function canBeReissued(
  mint: string,
  account: OnChainAccount | null,
  rpcUrl: string,
): Promise<boolean> {
  if (!account || Array.isArray(account.data)) return false;
  if (account.data.parsed?.info?.mintAuthority !== FTX_ISSUER.toBase58()) return false;
  return (await readFtxMint(new PublicKey(mint), rpcUrl)) !== null;
}

interface OnChainAccount {
  owner: string;
  data: [string, string] | { parsed?: { type?: string; info?: MintInfo } };
}

interface MintInfo {
  supply?: string;
  decimals?: number;
  mintAuthority?: string | null;
}

const CORE_ASSET = 1;

/** A burned mint has no supply. A burned Core asset leaves one zero byte behind. */
function isGone(account: OnChainAccount | null, asset: DasAsset | null): boolean {
  if (!account) throw new AssetNotFoundError();
  if (asset?.interface === 'MplCoreCollection')
    throw new NotAnNftError('a Metaplex Core collection');

  if (Array.isArray(account.data)) {
    const data = Buffer.from(account.data[0], 'base64');
    const burned = data.length === 1 && data[0] === 0;
    const ownedByCore = account.owner === MPL_CORE_PROGRAM.toBase58();
    // Metaplex's routine fee collection hands a burned asset's last byte to the System Program.
    const collected =
      account.owner === SystemProgram.programId.toBase58() && asset?.interface === 'MplCoreAsset';
    if (burned && (ownedByCore || collected)) return true;
    if (ownedByCore && data[0] === CORE_ASSET) return false;
    throw new AssetNotFoundError();
  }

  const { type, info } = account.data.parsed ?? {};
  if (type !== 'mint' || info?.supply === undefined) throw new AssetNotFoundError();
  if (info.decimals) throw new NotAnNftError();
  return info.supply === '0';
}
