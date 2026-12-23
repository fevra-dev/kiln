#!/usr/bin/env node
// Records real mainnet responses into tests/fixtures/mainnet/. Read-only.
// Usage: node scripts/record-fixtures.mjs
import { writeFileSync } from 'node:fs';

const RPC = process.env.FIXTURE_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
const OUT = new URL('../tests/fixtures/mainnet/', import.meta.url);

const ASSETS = {
  'cnft-v1': 'JEKNV4n8cUtRG5fS84sVMqYJiuKzbVvnu3pAEWHZusr2',
  'cnft-v2': '3Q7VbBfJigVbrcWB7C3bWg9bXqZpTYmV9pLASKDBZ2GC',
  pnft: '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg',
  regular: 'RY7LfpDp5Q3sLRP4W7NWAq5aM3ApnheXt2sDQ7oYV5h',
  'print-edition': 'NLpiVTL4P9rpf3Z1acPGsfZP5VXU9JL24fh6oRWWYjy',
  core: '2HF5KcaZUdVoUwn4fYyCFGSXDzeAudjrAd6eauQvafUy',
  fungible: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'cnft-burned': 'JEKN8CVP7xLgggqTM6ghiPDutc6EeWcThmDtEPbogaX6',
  'pnft-burned': 'JEKNNk32A6Vg6wG4q9b3mN5J6W5d9QiXGRYcS1JLTQjN',
};

async function rpc(method, params) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: '1', method, params }),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2_000));
      continue;
    }
    const body = await res.json();
    if (body.error) throw new Error(`${method}: ${JSON.stringify(body.error)}`);
    return body.result;
  }
  throw new Error(`${method}: rate limited`);
}

const save = (name, data) => {
  writeFileSync(new URL(`${name}.json`, OUT), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`saved ${name}.json`);
};

const getTx = (signature) =>
  rpc('getTransaction', [signature, { encoding: 'json', maxSupportedTransactionVersion: 0 }]);

for (const [name, id] of Object.entries(ASSETS)) {
  save(`asset-${name}`, await rpc('getAsset', { id }));
}
save('proof-cnft-v1', await rpc('getAssetProof', { id: ASSETS['cnft-v1'] }));

const cnftSigs = await rpc('getSignaturesForAsset', {
  id: ASSETS['cnft-burned'],
  page: 1,
  limit: 50,
});
const cnftBurn = cnftSigs.items.find(([, kind]) => /burn/i.test(kind));
save('tx-cnft-burn', await getTx(cnftBurn[0]));

const pnftSigs = await rpc('getSignaturesForAddress', [ASSETS['pnft-burned'], { limit: 1 }]);
save('tx-pnft-burn', await getTx(pnftSigs[0].signature));
