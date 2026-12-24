#!/usr/bin/env node
// Records real mainnet responses into tests/fixtures/mainnet/. Read-only.
// Usage: node scripts/record-fixtures.mjs [name…]   (all of them if no name is given)
import { readFileSync, writeFileSync } from 'node:fs';
import { PublicKey } from '@solana/web3.js';

const RPC = process.env.FIXTURE_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
const OUT = new URL('../tests/fixtures/mainnet/', import.meta.url);

const ASSETS = {
  'cnft-v1': 'JEKNV4n8cUtRG5fS84sVMqYJiuKzbVvnu3pAEWHZusr2',
  'cnft-v2': '3Q7VbBfJigVbrcWB7C3bWg9bXqZpTYmV9pLASKDBZ2GC',
  pnft: '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg',
  regular: 'RY7LfpDp5Q3sLRP4W7NWAq5aM3ApnheXt2sDQ7oYV5h',
  'print-edition': 'NLpiVTL4P9rpf3Z1acPGsfZP5VXU9JL24fh6oRWWYjy',
  'print-reprintable': 'FGpMtNz7YJAvhVqENQ9TE4uKZhn5uAyD7E5PZpR3889J',
  'print-original': 'CCwcDA6p6NcV2CTBfXAfx5w91YXnoKg222kXkRUdA2bj',
  core: 'D3rzCi6bCxJuBFpYmYeZ2QDn1mpDnLDSHpzRdCTrZRxd',
  'core-frozen': '2HF5KcaZUdVoUwn4fYyCFGSXDzeAudjrAd6eauQvafUy',
  'core-collection': 'phygZDQZJZVHvJGYPGoKPYUtXw7mstSYtTtcuh8LJcC',
  'core-soulbound': 'GdK1g89CDCo7jK44JJTSF1wDWxjA8knfZfSMaW29CWhb',
  'core-soulbound-collection': '9BSPDYdLa3qAUEwinRZ2R1psekpP31RqPAScL3n2JVgN',
  'core-burned': 'Fmgu8ixtz1PijtCE2oDWLawVi8YSD8rDRgaVYPtGNBas',
  'core-collected': 'GGcYSMCjRg9BFSYFtziVoHewayA2PqcyngF3EPDKj99Q',
  fungible: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'cnft-burned': 'JEKN8CVP7xLgggqTM6ghiPDutc6EeWcThmDtEPbogaX6',
  'cnft-v2-burned': 'BRS3akBZDXCZwa7xGaMqCik8VRHpkK8Y6EitWrwqdtPD',
  'cnft-v2-collection': '7skF9ipY3X96BpD8mYNvzE59qBQcuj1rPUk6EGWAj3ms',
  wns: 'BtjK95fu66gdjYEbVJKbZkbG8xufYX4fUeLA1FN8NvkH',
  'wns-unindexed': 'BsBhXtJX29QDPypENqkAeY5H9TnWq9XqeKDY2Hu56ogn',
  'position-orca': 'EzqdQyZL2Vys6A12WYW5m3ZHfGPvTbUjuC1Huhoczkn1',
  'position-meteora': 'mkxYSRbRabsZGwpiocQ7E6Zgh6RSetwLinU71shcj6g',
  ftx: 'JEEjxagMHGQ8dpt9Yo9HAuSbBZ4682Ssh7yvCYJRcHD3',
  'one-copy-unknown': 'EvmkmdpW9J2uqJcrx8TdWr6kfS2fQamAhuWh56CDva75',
  'many-copies': 'tiorehR1rLfeATZ96YoByUkvNFsBfUUSQWgSH2mizXL',
  'pnft-burned': 'JEKNNk32A6Vg6wG4q9b3mN5J6W5d9QiXGRYcS1JLTQjN',
};

const CORE_BURN =
  '638BwsFke6cVr1Ge7Qi69kK9RsLyQ82VbqQYGTACEGuP3AscP6Xw7RxGPxdJQVXnXDrkjwhXdZCp6GESP9tiyowi';

/** A burn of another print of `print-original`. */
const PRINT_BURN =
  '2zKQrJ1pPRUyUCZtmw9iiMxJkbTyFKAfzBaWddAd2M9NrhJkyfmvCcAqRRoSLx9L1w9MJ3E5TuwK2jRJYgAxqUwt';

/** An ordinary trade in the transaction format Solana added in 2026. */
const VERSION_1 =
  '5CQo24LVYEv66n7bfg7wB8wcE4iK2jGUbp51hGZt9vNygQwMjBWKFu75rxVZ5rZYYevSQSjVuAjwhL6ZV27YRuTi';

/** Closing a liquidity position, which burns its Token-2022 NFT. */
const TOKEN_2022_BURN =
  '2M1DUoQsnH1gMw1n1H1Y6uZrCdtekzn6YWZbTyDqbs1ofLafq2RzEbem7d1TrQoFTLmayUFKci7mQB3rBqhUCJQC';

const INSCRIBED = {
  'inscribed-metaplex': 'JEGrd3hGwAj9tLUjTERphJcRWBYeEvX3Gz4nBzSExib4',
  'inscribed-libreplex': '2z254qVZKd5fj2g2JqfQVbJiGGhX2Brbj8EpL8FJMygP',
};
const only = process.argv.slice(2);
const wanted = (name) => only.length === 0 || only.includes(name);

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
  rpc('getTransaction', [signature, { encoding: 'json', maxSupportedTransactionVersion: 1 }]);

for (const [name, id] of Object.entries(ASSETS)) {
  if (wanted(name)) save(`asset-${name}`, await rpc('getAsset', { id }));
}

for (const name of ['core', 'core-burned', 'core-collected', 'core-collection']) {
  if (!wanted(`account-${name}`)) continue;
  const { id } = JSON.parse(readFileSync(new URL(`asset-${name}.json`, OUT), 'utf8'));
  save(`account-${name}`, await rpc('getAccountInfo', [id, { encoding: 'jsonParsed' }]));
}
if (wanted('tx-version-1')) save('tx-version-1', await getTx(VERSION_1));
if (wanted('tx-core-burn')) save('tx-core-burn', await getTx(CORE_BURN));

const pda = (program, ...seeds) =>
  PublicKey.findProgramAddressSync(
    seeds.map((s) => (typeof s === 'string' ? Buffer.from(s) : s.toBytes())),
    program,
  )[0];
const METAPLEX = new PublicKey('1NSCRfGeyo7wPUazGbaPBUsTM49e1k2aXewHGARfzSo');
const LIBREPLEX = new PublicKey('inscokhJarcjaEs59QbQ7hYjrKz25LEPRfCbP8EmdUp');
const TOKEN_METADATA = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
for (const name of ['print-edition', 'print-reprintable']) {
  if (!wanted(`accounts-${name}`)) continue;
  const address = pda(
    TOKEN_METADATA,
    'metadata',
    TOKEN_METADATA,
    new PublicKey(ASSETS[name]),
    'edition',
  ).toBase58();
  const { value } = await rpc('getAccountInfo', [address, { encoding: 'base64' }]);
  save(`accounts-${name}`, { [address]: value });
}
for (const name of ['ftx', 'one-copy-unknown']) {
  if (!wanted(`accounts-${name}`)) continue;
  const mint = new PublicKey(ASSETS[name]);
  const addresses = [mint, pda(TOKEN_METADATA, 'metadata', TOKEN_METADATA, mint)].map(String);
  const { value } = await rpc('getMultipleAccounts', [addresses, { encoding: 'jsonParsed' }]);
  save(`accounts-${name}`, Object.fromEntries(addresses.map((a, i) => [a, value[i]])));
}
const TOKEN_2022 = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
const ASSOCIATED_TOKEN = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
for (const name of ['wns', 'wns-unindexed', 'position-orca', 'position-meteora']) {
  if (!wanted(`accounts-${name}`)) continue;
  const { ownership } = await rpc('getAsset', { id: ASSETS[name] });
  const holder = new PublicKey(ownership.owner);
  const account = pda(ASSOCIATED_TOKEN, holder, TOKEN_2022, new PublicKey(ASSETS[name]));
  const addresses = [ASSETS[name], account.toBase58()];
  const { value } = await rpc('getMultipleAccounts', [addresses, { encoding: 'jsonParsed' }]);
  save(`accounts-${name}`, Object.fromEntries(addresses.map((a, i) => [a, value[i]])));
}
if (wanted('tx-token-2022-burn')) save('tx-token-2022-burn', await getTx(TOKEN_2022_BURN));
if (wanted('tx-print-burn')) save('tx-print-burn', await getTx(PRINT_BURN));
if (wanted('history-print-edition')) {
  const history = await rpc('getSignaturesForAddress', [ASSETS['print-edition'], { limit: 1000 }]);
  save('history-print-edition', history);
  save('tx-print-minted', await getTx(history.at(-1).signature));
}
if (wanted('token-accounts-print-original')) {
  const mint = ASSETS['print-original'];
  const { ownership } = await rpc('getAsset', { id: mint });
  save(
    'token-accounts-print-original',
    await rpc('getTokenAccountsByOwner', [ownership.owner, { mint }, { encoding: 'jsonParsed' }]),
  );
}

for (const [name, id] of Object.entries(INSCRIBED)) {
  if (!wanted(name)) continue;
  const mint = new PublicKey(id);
  const metaplex = pda(METAPLEX, 'Inscription', METAPLEX, mint);
  const addresses = [
    metaplex,
    pda(METAPLEX, 'Inscription', METAPLEX, metaplex),
    pda(LIBREPLEX, 'inscription_v3', mint),
    pda(TOKEN_METADATA, 'metadata', TOKEN_METADATA, mint, 'edition'),
  ].map(String);
  const { value } = await rpc('getMultipleAccounts', [addresses, { encoding: 'base64' }]);
  const accounts = Object.fromEntries(addresses.map((address, i) => [address, value[i]]));
  save(`asset-${name}`, await rpc('getAsset', { id }));
  save(`accounts-${name}`, accounts);
}
for (const name of ['cnft-v1', 'cnft-v2']) {
  if (wanted(`proof-${name}`)) {
    save(`proof-${name}`, await rpc('getAssetProof', { id: ASSETS[name] }));
  }
}
for (const name of ['cnft', 'cnft-v2']) {
  if (!wanted(`tx-${name}-burn`)) continue;
  const id = ASSETS[`${name}-burned`];
  const { items } = await rpc('getSignaturesForAsset', { id, page: 1, limit: 50 });
  const [signature] = items.find(([, kind]) => /burn/i.test(kind));
  save(`tx-${name}-burn`, await getTx(signature));
}

if (wanted('tx-pnft-burn')) {
  const [{ signature }] = await rpc('getSignaturesForAddress', [
    ASSETS['pnft-burned'],
    { limit: 1 },
  ]);
  save('tx-pnft-burn', await getTx(signature));
}
