/** POST /api/tx/simulate — builds, decodes and simulates a burn. Nothing is signed or sent. */

import { NextResponse, type NextRequest } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { dryRunBurn } from '@/lib/dry-run';
import { burnRequestSchema } from '@/lib/request-schemas';
import { serverRpcUrl } from '@/lib/server-rpc';

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 10 });
  if (refusal) return refusal;

  try {
    const burn = burnRequestSchema.parse(await request.json());
    return NextResponse.json({ report: await dryRunBurn(burn, serverRpcUrl()) });
  } catch (error) {
    return errorResponse(error, 'simulate');
  }
}
