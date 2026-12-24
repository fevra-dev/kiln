/** POST /api/nfts — the NFTs a wallet holds, to choose from. A convenience, never a check. */

import { type NextRequest, NextResponse } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { listNfts } from '@/lib/nft-list';
import { nftListRequestSchema } from '@/lib/request-schemas';
import { serverRpcUrl } from '@/lib/server-rpc';

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 10 });
  if (refusal) return refusal;

  try {
    const { wallet } = nftListRequestSchema.parse(await request.json());
    return NextResponse.json(await listNfts(serverRpcUrl(), wallet));
  } catch (error) {
    return errorResponse(error, 'nfts');
  }
}
