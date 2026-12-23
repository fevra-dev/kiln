/** Looks up whether an NFT was teleburned, using only what the chain records. */

import { findTeleburns, readTeleburns, type FoundTeleburn } from './burn-proof';
import { fetchAsset } from './local-burn/detect';
import { AssetNotFoundError, NotAnNftError } from './local-burn/errors';
import { rpcCall } from './server-rpc';

export interface VerifyResult {
  mint: string;
  status: 'teleburned' | 'burned' | 'active' | 'inconclusive';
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
    : verifyMint(mint, rpcUrl);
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

async function verifyMint(mint: string, rpcUrl: string): Promise<VerifyResult> {
  const { value: account } = await rpcCall<{
    value: {
      data: { parsed?: { type?: string; info?: { supply?: string; decimals?: number } } };
    } | null;
  }>(rpcUrl, 'getAccountInfo', [mint, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  const parsed = account?.data.parsed;
  if (parsed?.type !== 'mint' || parsed.info?.supply === undefined) throw new AssetNotFoundError();
  if (parsed.info.decimals) throw new NotAnNftError();

  const { teleburns, complete } = await findTeleburns(rpcUrl, mint);
  const supplyGone = parsed.info.supply === '0';
  // A v1 teleburn destroys the token; only legacy retires left it in the incinerator.
  const teleburn =
    teleburns.find((t) => t.asset === mint && (supplyGone || t.format !== 'v1')) ?? null;

  const status = teleburn
    ? 'teleburned'
    : !complete
      ? 'inconclusive'
      : supplyGone
        ? 'burned'
        : 'active';
  return { mint, compressed: false, teleburn, status };
}
