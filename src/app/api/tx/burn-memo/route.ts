/** POST /api/tx/burn-memo — builds the unsigned burn + memo transaction. The wallet signs it. */

import { NextResponse, type NextRequest } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { buildBurnMemoTransaction } from '@/lib/local-burn/build-burn-memo-tx';
import { burnRequestSchema } from '@/lib/request-schemas';
import { serverRpcUrl } from '@/lib/server-rpc';

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 10 });
  if (refusal) return refusal;

  try {
    const burn = burnRequestSchema.parse(await request.json());
    return NextResponse.json(await buildBurnMemoTransaction({ ...burn, rpcUrl: serverRpcUrl() }));
  } catch (error) {
    return errorResponse(error, 'burn-memo');
  }
}
