/** POST /api/rpc — the browser's only path to Solana. Keeps the RPC key on the server. */

import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { errorResponse, guard } from '@/lib/api-guard';
import { RpcResponseError, rpcCall, serverRpcUrl } from '@/lib/server-rpc';

const MAX_BODY_BYTES = 8_192;

/** Only what the wizard calls. Anything else would lend our quota to strangers. */
const rpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]),
  method: z.enum(['getBalance', 'getSignatureStatuses', 'sendTransaction']),
  params: z.array(z.unknown()).max(2),
});

export async function POST(request: NextRequest) {
  const refusal = guard(request, { perMinute: 90 });
  if (refusal) return refusal;

  let id: string | number | null = null;
  try {
    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }
    const call = rpcRequestSchema.parse(JSON.parse(body));
    id = call.id;
    const result = await rpcCall(serverRpcUrl(), call.method, call.params);
    return NextResponse.json({ jsonrpc: '2.0', id, result });
  } catch (error) {
    if (error instanceof RpcResponseError) {
      const { rpcCode: code, rpcMessage: message } = error;
      return NextResponse.json({ jsonrpc: '2.0', id, error: { code, message } });
    }
    return errorResponse(error, 'rpc');
  }
}
