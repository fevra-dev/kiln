/**
 * Metaplex Core burn. A Core asset is one account with no mint, so it has its own burn instruction.
 * Built by hand: two bytes of data and six accounts do not justify a dependency (ADR-0001).
 */

import type { TransactionBuilder, Umi } from '@metaplex-foundation/umi';
import { createNoopSigner, publicKey, transactionBuilder } from '@metaplex-foundation/umi';
import { PublicKey } from '@solana/web3.js';
import { CORE_BURN_DATA, MPL_CORE_PROGRAM, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '../programs';
import { rpcCall } from '../server-rpc';
import { fetchAsset } from './detect';
import { AssetFrozenError, AssetWalletNotEmptyError, BurnNeedsApprovalError } from './errors';
import { withComputeBudget, withSplMemoString } from './ix-helpers';
import { buildRetireMemo } from './memo';
import type { CoreExternalPlugin, CorePlugins, DasAsset, NftKind } from './types';

const CORE_BURN_COMPUTE_UNITS = 200_000;

export async function buildCoreBurn(args: {
  umi: Umi;
  asset: DasAsset;
  kindInfo: Extract<NftKind, { kind: 'core' }>;
  inscriptionId: string;
  ownerPubkey: PublicKey;
  priorityMicrolamports: number;
  rpcUrl: string;
}): Promise<TransactionBuilder> {
  const { assetId, collection } = args.kindInfo;
  const parent = collection && (await fetchAsset(collection.toBase58(), args.rpcUrl));
  if (isFrozen(args.asset, parent) && !ownerOverridesFreeze(args.asset, parent)) {
    throw new AssetFrozenError();
  }
  if ([args.asset, parent].some((a) => a?.external_plugins?.some(mayBlockBurn))) {
    throw new BurnNeedsApprovalError();
  }
  await assertAssetWalletEmpty(assetId, args.rpcUrl);

  const owner = publicKey(args.ownerPubkey.toBase58());
  const program = publicKey(MPL_CORE_PROGRAM.toBase58());
  // Core reads its own program id as "this optional account is absent".
  const absent = { pubkey: program, isSigner: false, isWritable: false };
  const tb = withComputeBudget(args.umi, transactionBuilder(), {
    cu: CORE_BURN_COMPUTE_UNITS,
    microLamports: args.priorityMicrolamports,
  }).add({
    instruction: {
      programId: program,
      keys: [
        { pubkey: publicKey(assetId.toBase58()), isSigner: false, isWritable: true },
        collection
          ? { pubkey: publicKey(collection.toBase58()), isSigner: false, isWritable: true }
          : absent,
        { pubkey: owner, isSigner: true, isWritable: true },
        absent,
        absent,
        absent,
      ],
      data: CORE_BURN_DATA,
    },
    signers: [createNoopSigner(owner)],
    bytesCreatedOnChain: 0,
  });
  return withSplMemoString(tb, buildRetireMemo({ inscriptionId: args.inscriptionId }));
}

/** A plugin on the asset overrides the same plugin on its collection. */
function pluginOf(asset: DasAsset, parent: DasAsset | null, name: keyof CorePlugins) {
  return asset.plugins?.[name] ?? parent?.plugins?.[name];
}

/** DAS's own `frozen` flag misses a permanent freeze and any freeze set on the collection. */
function isFrozen(asset: DasAsset, parent: DasAsset | null): boolean {
  return (['freeze_delegate', 'permanent_freeze_delegate'] as const).some(
    (name) => pluginOf(asset, parent, name)?.data?.frozen === true,
  );
}

/** Core lets a permanent burn delegate burn even a frozen asset. Soulbound NFTs often name the owner. */
function ownerOverridesFreeze(asset: DasAsset, parent: DasAsset | null): boolean {
  const delegate = pluginOf(asset, parent, 'permanent_burn_delegate')?.authority;
  const { owner } = asset.ownership;
  if (delegate?.type === 'Owner') return true;
  if (delegate?.type === 'UpdateAuthority') return asset.authorities?.[0]?.address === owner;
  return delegate?.address === owner;
}

const NEVER_BLOCKS = ['AppData', 'LinkedAppData', 'DataSection', 'AgentIdentity'];

/** Unknown plugins, and ones whose checks we cannot read, count as blocking (ADR-0005). */
function mayBlockBurn(plugin: CoreExternalPlugin): boolean {
  if (NEVER_BLOCKS.includes(plugin.type ?? '')) return false;
  if (!plugin.lifecycle_checks) return true;
  return (plugin.lifecycle_checks['burn'] ?? []).length > 0;
}

/** Every Core asset controls a wallet of its own. Once the asset is burned, nothing can leave it. */
async function assertAssetWalletEmpty(assetId: PublicKey, rpcUrl: string): Promise<void> {
  const wallet = PublicKey.findProgramAddressSync(
    [new TextEncoder().encode('mpl-core-execute'), assetId.toBytes()],
    MPL_CORE_PROGRAM,
  )[0].toBase58();

  const tokensIn = (program: PublicKey) =>
    rpcCall<{ value: TokenAccount[] }>(rpcUrl, 'getTokenAccountsByOwner', [
      wallet,
      { programId: program.toBase58() },
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ]);
  const [sol, tokens, tokens2022, assets] = await Promise.all([
    rpcCall<{ value: number }>(rpcUrl, 'getBalance', [wallet, { commitment: 'confirmed' }]),
    tokensIn(TOKEN_PROGRAM),
    tokensIn(TOKEN_2022_PROGRAM),
    rpcCall<{ items: unknown[] }>(rpcUrl, 'getAssetsByOwner', {
      ownerAddress: wallet,
      page: 1,
      limit: 1,
    }),
  ]);

  const holdsTokens = [...tokens.value, ...tokens2022.value].some(
    ({ account }) => account.data.parsed.info.tokenAmount.amount !== '0',
  );
  if (sol.value > 0 || holdsTokens || assets.items.length > 0) {
    throw new AssetWalletNotEmptyError(wallet);
  }
}

interface TokenAccount {
  account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } };
}
