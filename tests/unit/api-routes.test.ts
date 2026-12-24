import { NextRequest } from 'next/server';
import { POST as history } from '@/app/api/history/route';
import { POST as nft } from '@/app/api/nft/route';
import { POST as nfts } from '@/app/api/nfts/route';
import { POST as rpc } from '@/app/api/rpc/route';
import { POST as burnMemo } from '@/app/api/tx/burn-memo/route';
import { POST as simulate } from '@/app/api/tx/simulate/route';
import { POST as verify } from '@/app/api/verify/route';
import { clearRateLimits } from '@/lib/rate-limiter';
import { INSCRIPTION, mainnet, mockRpc, RPC_URL } from '../helpers';

const MINT = 'JEGrd3hGwAj9tLUjTERphJcRWBYeEvX3Gz4nBzSExib4';
const BURN = { mint: MINT, owner: MINT, inscriptionId: INSCRIPTION };
const ROUTES = {
  history,
  nft,
  nfts,
  rpc,
  'tx/burn-memo': burnMemo,
  'tx/simulate': simulate,
  verify,
};
type RouteName = keyof typeof ROUTES;

function call(route: RouteName, body: unknown, headers: Record<string, string> = {}) {
  return ROUTES[route](
    new NextRequest(`https://kiln.hot/api/${route}`, {
      method: 'POST',
      headers: { host: 'kiln.hot', 'x-real-ip': '1.1.1.1', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}
const rpcBody = (method: string, params: unknown[] = []) => ({
  jsonrpc: '2.0',
  id: 7,
  method,
  params,
});

describe('API routes', () => {
  const env = process.env;
  let errorLog: jest.SpyInstance;

  beforeEach(() => {
    process.env = { ...env, SOLANA_RPC_URL: RPC_URL };
    clearRateLimits();
    mockRpc({});
    errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    process.env = env;
    errorLog.mockRestore();
  });

  describe.each(Object.keys(ROUTES) as RouteName[])('%s', (route) => {
    it('stops during an emergency shutdown', async () => {
      process.env['EMERGENCY_SHUTDOWN'] = 'true';
      expect((await call(route, {})).status).toBe(503);
    });

    it("refuses another site's page", async () => {
      expect((await call(route, {}, { origin: 'https://evil.test' })).status).toBe(403);
      expect((await call(route, {}, { origin: 'https://kiln.hot' })).status).toBe(400);
    });

    it('limits by IP, whatever user agent is claimed', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 91; i++) {
        statuses.push((await call(route, {}, { 'user-agent': `bot-${i}` })).status);
      }
      expect(statuses[0]).toBe(400);
      expect(statuses.at(-1)).toBe(429);
      expect((await call(route, {}, { 'x-real-ip': '2.2.2.2' })).status).toBe(400);
    });

    it('rejects a malformed body', async () => {
      expect((await call(route, 'not json')).status).toBe(400);
    });
  });

  it('never calls an RPC the client names', async () => {
    mockRpc({ getAsset: null });
    await call('tx/simulate', { ...BURN, rpcUrl: 'http://127.0.0.1:3999' });
    await call('verify', { mint: MINT, rpcUrl: 'http://127.0.0.1:3999' }).catch(() => undefined);
    const urls = (global.fetch as jest.Mock).mock.calls.map(([url]) => url);
    expect(urls.length).toBeGreaterThan(0);
    expect(new Set(urls)).toEqual(new Set([RPC_URL]));
  });

  it('lists the NFTs of a valid wallet address, ten times a minute', async () => {
    mockRpc({ searchAssets: { items: [] } });
    expect((await call('nfts', { wallet: 'nonsense' })).status).toBe(400);
    const answer = await call('nfts', { wallet: MINT });
    expect(await answer.json()).toEqual({ nfts: [], complete: true });
    for (let i = 0; i < 8; i++) expect((await call('nfts', { wallet: MINT })).status).toBe(200);
    expect((await call('nfts', { wallet: MINT })).status).toBe(429);
  });

  it('names one NFT by its address', async () => {
    mockRpc({ getAsset: mainnet('asset-regular') });
    expect((await call('nft', { mint: 'nonsense' })).status).toBe(400);
    const { nft } = await (await call('nft', { mint: MINT })).json();
    expect(Object.keys(nft)).toEqual(['id', 'name', 'picture']);
    expect(nft.name).toBe(
      mainnet<{ content: { metadata: { name: string } } }>('asset-regular').content.metadata.name,
    );
  });

  it('forwards only the methods the burn page needs', async () => {
    mockRpc({ getSignatureStatuses: { value: [null] }, getBalance: { value: 5 } });
    const allowed = await call('rpc', rpcBody('getSignatureStatuses', [[]]));
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toEqual({ jsonrpc: '2.0', id: 7, result: { value: [null] } });
    expect((await call('rpc', rpcBody('getBalance', [MINT]))).status).toBe(400);
    expect((await call('rpc', [rpcBody('getSignatureStatuses')])).status).toBe(400);
    expect((await call('rpc', 'x'.repeat(9_000))).status).toBe(413);
  });

  it('says the RPC is down, loudly, without the key', async () => {
    global.fetch = jest.fn(async () => new Response('', { status: 401 })) as typeof fetch;
    const response = await call('tx/burn-memo', BURN);
    expect(response.status).toBe(503);
    expect((await response.json()).errorCode).toBe('RPC_UNAVAILABLE');
    expect(errorLog).toHaveBeenCalled();
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('SECRET');
  });

  it('refuses to run without a configured RPC', async () => {
    delete process.env['SOLANA_RPC_URL'];
    expect((await call('verify', { mint: MINT })).status).toBe(503);
  });

  it('explains a refusal in plain words', async () => {
    const asset = mainnet<{ id: string; ownership: { owner: string } }>('asset-regular');
    mockRpc({
      getAsset: { ...asset, interface: 'SomethingNew' },
      getMultipleAccounts: { value: [null, null] },
    });
    const response = await call('tx/burn-memo', {
      ...BURN,
      mint: asset.id,
      owner: asset.ownership.owner,
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/doesn't recognize this kind of asset/);
  });
});
