/** POST /api/nft — the name and picture of one NFT, for a pasted address. A convenience, never a check. */

import { type NextRequest, NextResponse } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { lookUpNft } from '@/lib/nft-list';
import { verifyRequestSchema } from '@/lib/request-schemas';
import { serverRpcUrl } from '@/lib/server-rpc';

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 20 });
  if (refusal) return refusal;

  try {
    const { mint } = verifyRequestSchema.parse(await request.json());
    return NextResponse.json({ nft: await lookUpNft(serverRpcUrl(), mint) });
  } catch (error) {
    return errorResponse(error, 'nft');
  }
}
