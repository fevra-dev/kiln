/** Server-only access to the Solana RPC. The URL carries an API key: never send it to a client or log it. */

const RPC_TIMEOUT_MS = 10_000;

export class RpcUnavailableError extends Error {
  readonly code = 'RPC_UNAVAILABLE';
}

export class RpcResponseError extends Error {
  constructor(
    method: string,
    readonly rpcCode: number,
    readonly rpcMessage: string,
  ) {
    super(`${method} RPC error ${rpcCode}: ${rpcMessage}`);
  }
}

export function serverRpcUrl(): string {
  const url = process.env['SOLANA_RPC_URL'];
  if (!url) throw new RpcUnavailableError('SOLANA_RPC_URL is not set');
  return url;
}

export async function rpcCall<T>(rpcUrl: string, method: string, params: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: '1', method, params }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    });
  } catch (cause) {
    const timedOut = cause instanceof Error && cause.name === 'TimeoutError';
    throw new RpcUnavailableError(`${method} ${timedOut ? 'timed out' : 'request failed'}`, {
      cause,
    });
  }

  if (!res.ok) throw new RpcUnavailableError(`${method} HTTP ${res.status}`);

  const envelope = (await res.json().catch(() => {
    throw new RpcUnavailableError(`${method} returned something other than JSON`);
  })) as { result?: T; error?: { code: number; message: string } };
  if (envelope.error) {
    throw new RpcResponseError(method, envelope.error.code, envelope.error.message);
  }
  return envelope.result as T;
}
