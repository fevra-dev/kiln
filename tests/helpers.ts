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
    const answer = refusesVersion(method, params, result) ?? { result };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, ...answer }), {
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  return calls;
}

/** Solana's RPC answers with an error when a transaction is newer than the caller says it can read. */
function refusesVersion(method: string, params: unknown, result: unknown) {
  if (method !== 'getTransaction') return null;
  const { version } = (result ?? {}) as { version?: number | 'legacy' };
  const [, { maxSupportedTransactionVersion: newest }] = params as [
    string,
    { maxSupportedTransactionVersion: number },
  ];
  if (typeof version !== 'number' || version <= newest) return null;
  const message = `Transaction version (${version}) is not supported by the requesting client.`;
  return { error: { code: -32015, message } };
}

/** What fetch resolves to, for tests in jsdom, which has no Response. */
export const httpAnswer = (body: string, status = 200) => ({
  ok: status < 400,
  json: async () => JSON.parse(body),
});

/** Gives the test an empty sessionStorage, which Node does not have. */
export function stubSessionStorage(broken: Partial<Storage> = {}): void {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
    ...broken,
  };
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true });
}

export const RPC_URL = 'https://rpc.test/?api-key=SECRET';
export const INSCRIPTION = '6fb976ab49dcec017f1e201e84395983204ae1a7c2abf7ced0a85d692e442799i0';
