/**
 * Build burn+memo transaction. Thin dispatcher over per-standard burn builders.
 * See: docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md §3.2, §4.5
 */

import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { publicKey, signerIdentity, createNoopSigner } from '@metaplex-foundation/umi';
import { PublicKey, VersionedTransaction, TransactionMessage } from '@solana/web3.js';
import { toWeb3JsInstruction } from '@metaplex-foundation/umi-web3js-adapters';
import { TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { Buffer } from 'buffer';
import { mplBubblegum } from '@metaplex-foundation/mpl-bubblegum';
import { checkBurnTransaction } from '../burn-tx-check';
import { displayText } from '../display-text';
import { pictureUrl } from '../nft-picture';
import { rpcCall } from '../server-rpc';
import { detectAssetKind } from './detect';
import { buildPnftBurn } from './pnft-burn';
import { buildRegularBurn } from './regular-burn';
import { buildCnftBurn } from './cnft-burn';
import { buildCoreBurn } from './core-burn';
import { buildPrintBurn, findOriginal } from './print-burn';
import { buildFtxBurn } from './ftx-burn';
import { buildToken2022Burn } from './token-2022-burn';
import {
  AlreadyBurnedError,
  NotOwnerError,
  NotYetImplementedError,
  UnsupportedStandardError,
} from './errors';
import type { BuiltBurnTx } from './types';

export interface BuildBurnMemoArgs {
  rpcUrl: string;
  mint: string; // mint OR cNFT assetId OR Core assetId
  owner: string;
  inscriptionId: string;
}

const PRIORITY_MICROLAMPORTS = 2_000;

export async function buildBurnMemoTransaction(args: BuildBurnMemoArgs): Promise<BuiltBurnTx> {
  // 1. Detect asset kind
  const { kind, asset } = await detectAssetKind(args.mint, args.rpcUrl);
  if (asset.burnt) throw new AlreadyBurnedError();
  if (asset.ownership.owner !== args.owner) throw new NotOwnerError();

  // 2. Set up Umi
  const umi = createUmi(args.rpcUrl);
  umi.programs.add({
    name: 'splToken',
    publicKey: publicKey(TOKEN_PROGRAM_ID.toString()),
    getErrorFromCode: () => null,
    getErrorFromName: () => null,
    isOnCluster: () => true,
  } as unknown as Parameters<typeof umi.programs.add>[0]);
  umi.programs.add({
    name: 'splAssociatedToken',
    publicKey: publicKey(ASSOCIATED_TOKEN_PROGRAM_ID.toString()),
    getErrorFromCode: () => null,
    getErrorFromName: () => null,
    isOnCluster: () => true,
  } as unknown as Parameters<typeof umi.programs.add>[0]);
  umi.use(mplBubblegum());

  const ownerPubkey = new PublicKey(args.owner);
  const ownerSigner = createNoopSigner(publicKey(ownerPubkey.toBase58()));
  umi.use(signerIdentity(ownerSigner));

  const common = {
    umi,
    asset,
    inscriptionId: args.inscriptionId,
    ownerPubkey,
    priorityMicrolamports: PRIORITY_MICROLAMPORTS,
    rpcUrl: args.rpcUrl,
  };

  // 3. Dispatch
  let tb;
  let reprintableNumber: string | null = null;
  let reissuableBy: string | null = null;
  switch (kind.kind) {
    case 'pnft':
      tb = await buildPnftBurn({ ...common, kindInfo: kind });
      break;
    case 'regular':
      tb = await buildRegularBurn({ ...common, kindInfo: kind });
      break;
    case 'cnft':
      tb = await buildCnftBurn({ ...common, kindInfo: kind });
      break;
    case 'core':
      tb = await buildCoreBurn({ ...common, kindInfo: kind });
      break;
    case 'token-2022':
      tb = await buildToken2022Burn({ ...common, kindInfo: kind });
      break;
    case 'ftx':
      tb = buildFtxBurn({ ...common, kindInfo: kind });
      reissuableBy = 'FTX';
      break;
    case 'print-edition': {
      if (kind.programmable) throw new NotYetImplementedError();
      const original = await findOriginal(kind, args.rpcUrl);
      tb = buildPrintBurn({ ...common, kindInfo: kind, original });
      if (original.owner === args.owner) reprintableNumber = kind.number.toString();
      break;
    }
    case 'unknown':
      throw new UnsupportedStandardError();
  }

  // 4. Compile + serialize
  const { value: latest } = await rpcCall<{ value: { blockhash: string } }>(
    args.rpcUrl,
    'getLatestBlockhash',
    [{ commitment: 'confirmed' }],
  );

  const umiInstructions = tb.getInstructions();
  const web3JsInstructions = umiInstructions.map((ix) => toWeb3JsInstruction(ix));

  const messageV0 = new TransactionMessage({
    payerKey: ownerPubkey,
    recentBlockhash: latest.blockhash,
    instructions: web3JsInstructions,
  }).compileToV0Message();

  const tx = new VersionedTransaction(messageV0);
  checkBurnTransaction(tx, args);

  return {
    transaction: Buffer.from(tx.serialize()).toString('base64'),
    nftKind: kind.kind,
    nftName: displayText(asset.content?.metadata?.name),
    nftPicture: pictureUrl(asset),
    solanaInscriptions: 'solanaInscriptions' in kind ? kind.solanaInscriptions : [],
    reprintableNumber,
    reissuableBy,
  };
}
