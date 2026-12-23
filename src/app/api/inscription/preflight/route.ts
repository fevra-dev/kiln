/** GET /api/inscription/preflight?id=… — checks the inscription exists on Bitcoin. */

import { NextResponse, type NextRequest } from 'next/server';
import { errorResponse, guard } from '@/lib/api-guard';
import { preflight } from '@/lib/inscription-preflight';
import { isValidInscriptionId } from '@/lib/teleburn';

export const maxDuration = 10; // matches Vercel Hobby cap; worst-case cascade is 2+3+3 = 8s
export const runtime = 'nodejs';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const refusal = guard(request, { perMinute: 30 });
  if (refusal) return refusal;

  const id = new URL(request.url).searchParams.get('id')?.toLowerCase() ?? '';
  if (!isValidInscriptionId(id)) {
    return NextResponse.json(
      { error: 'invalid inscription id format' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    return NextResponse.json(await preflight(id), { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error, 'preflight');
  }
}
