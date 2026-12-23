/** POST /api/history — teleburns paid for by a wallet, newest first. */

import { NextResponse, type NextRequest } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { findTeleburns } from '@/lib/burn-proof';
import { historyRequestSchema } from '@/lib/request-schemas';
import { serverRpcUrl } from '@/lib/server-rpc';

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 10 });
  if (refusal) return refusal;

  try {
    const { wallet } = historyRequestSchema.parse(await request.json());
    const { teleburns, complete } = await findTeleburns(serverRpcUrl(), wallet);
    return NextResponse.json({
      teleburns: teleburns.filter((teleburn) => teleburn.burner === wallet),
      complete,
    });
  } catch (error) {
    return errorResponse(error, 'history');
  }
}
