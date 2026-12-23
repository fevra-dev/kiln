import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { BurnRefusedError, MalformedDasResponseError, type ErrorCode } from './local-burn/errors';
import { retryAfterMs } from './rate-limiter';
import { RpcUnavailableError } from './server-rpc';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  NOT_AN_NFT: 400,
  NOT_YET_IMPLEMENTED: 400,
  UNSUPPORTED_STANDARD: 400,
  ASSET_NOT_FOUND: 404,
  ALREADY_BURNED: 409,
  NOT_OWNER: 403,
  CNFT_TOO_DEEP: 400,
  CNFT_DELEGATED: 409,
  ASSET_FROZEN: 409,
  ORIGINAL_NOT_FOUND: 409,
  ASSET_WALLET_NOT_EMPTY: 409,
  BURN_NEEDS_APPROVAL: 400,
  TOKEN_2022_NOT_ALLOWED: 400,
  MALFORMED_DAS_RESPONSE: 502,
};

const WINDOW_MS = 60_000;
const SHUTDOWN_MESSAGE =
  'Teleburn is offline for maintenance. Nothing was burned. Please try again later.';

/** Every API route calls this first. A response means: stop and return it. */
export function guard(
  request: NextRequest,
  { perMinute }: { perMinute: number },
): NextResponse | null {
  if (process.env['EMERGENCY_SHUTDOWN'] === 'true') {
    const error = process.env['EMERGENCY_SHUTDOWN_MESSAGE'] || SHUTDOWN_MESSAGE;
    return NextResponse.json(
      { error, errorCode: 'EMERGENCY_SHUTDOWN' },
      { status: 503, headers: { 'Retry-After': '300' } },
    );
  }

  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'Origin not allowed' }, { status: 403 });
  }

  const key = `${new URL(request.url).pathname}:${clientIp(request)}`;
  const wait = retryAfterMs(key, { maxRequests: perMinute, windowMs: WINDOW_MS });
  if (wait > 0) {
    const seconds = Math.ceil(wait / 1000);
    return NextResponse.json(
      { error: `Too many requests. Try again in ${seconds}s.`, errorCode: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(seconds) } },
    );
  }
  return null;
}

/** Browsers send Origin on every POST, so another site's page is refused. */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

/** Vercel overwrites both headers, so a client cannot choose its own value there. */
function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

/** Responses for failures every route shares. Unknown errors are logged, never echoed. */
export function errorResponse(error: unknown, route: string): NextResponse {
  if (error instanceof ZodError || (error as Error | null)?.name === 'SyntaxError') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (error instanceof RpcUnavailableError) {
    console.error(`[${route}] ${error.message}`);
    return NextResponse.json(
      {
        error: "Kiln can't reach Solana right now. Nothing was burned. Please try again shortly.",
        errorCode: error.code,
      },
      { status: 503 },
    );
  }
  if (error instanceof BurnRefusedError) {
    if (error instanceof MalformedDasResponseError) {
      console.error(`[${route}] malformed DAS response: ${error.reason}`);
    }
    return NextResponse.json(
      { error: error.message, errorCode: error.code },
      { status: STATUS_BY_CODE[error.code] },
    );
  }
  console.error(`[${route}]`, withoutKeys(error instanceof Error ? error.message : String(error)));
  return NextResponse.json({ error: 'Something went wrong on our side.' }, { status: 500 });
}

export function withoutKeys(text: string): string {
  return text.replace(/(api-key=)[^\s&"']+/gi, '$1[redacted]');
}
