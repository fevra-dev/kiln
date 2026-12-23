import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A real mainnet response saved by scripts/record-fixtures.mjs. */
export function mainnet<T = Record<string, unknown>>(name: string): T {
  return JSON.parse(readFileSync(join(__dirname, 'fixtures/mainnet', `${name}.json`), 'utf8'));
}

type Handler = unknown | ((params: never) => unknown);

/** Answers JSON-RPC calls by method. An unlisted method fails the test. Returns the calls made. */
export function mockRpc(handlers: Record<string, Handler>): Array<{ method: string }> {
  const calls: Array<{ method: string; params: unknown }> = [];
  global.fetch = jest.fn(async (_url: unknown, init?: { body?: unknown }) => {
    const { id, method, params } = JSON.parse(String(init?.body));
    calls.push({ method, params });
    if (!(method in handlers)) throw new Error(`unexpected RPC call: ${method}`);
    const handler = handlers[method];
    const result = typeof handler === 'function' ? handler(params) : handler;
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), {
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  return calls;
}

export const RPC_URL = 'https://rpc.test/?api-key=SECRET';
export const INSCRIPTION = '6fb976ab49dcec017f1e201e84395983204ae1a7c2abf7ced0a85d692e442799i0';
