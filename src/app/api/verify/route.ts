/** POST /api/verify — whether an NFT was teleburned, and the transaction that proves it. */

import { NextResponse, type NextRequest } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { verifyRequestSchema } from '@/lib/request-schemas';
import { serverRpcUrl } from '@/lib/server-rpc';
import { verifyTeleburn } from '@/lib/verify-teleburn';

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 10 });
  if (refusal) return refusal;

  try {
    const { mint } = verifyRequestSchema.parse(await request.json());
    return NextResponse.json(await verifyTeleburn(mint, serverRpcUrl()));
  } catch (error) {
    return errorResponse(error, 'verify');
  }
}
