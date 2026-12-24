import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { accountKeysOf, type RawTransaction } from '@/lib/burn-proof';
import { checkBurnTransaction } from '@/lib/burn-tx-check';
import { dryRunBurn } from '@/lib/dry-run';
import { buildBurnMemoTransaction } from '@/lib/local-burn/build-burn-memo-tx';
import type { DasAsset } from '@/lib/local-burn/types';
import {
  BUBBLEGUM_PROGRAM,
  MEMO_PROGRAM,
  MPL_CORE_PROGRAM,
  TOKEN_METADATA_PROGRAM,
} from '@/lib/programs';
import { INSCRIPTION, RPC_URL, mainnet, mockRpc } from '../helpers';

jest.mock('@/lib/local-burn/cnft-proof', () => ({
  ...jest.requireActual('@/lib/local-burn/cnft-proof'),
  fetchTreeCanopyDepth: async () => mockCanopyDepth,
}));

let mockCanopyDepth = 14;
beforeEach(() => {
  mockCanopyDepth = 14;
});

const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';
const OTHER = Keypair.generate().publicKey;

const ordinary = () => [null, null, null, { data: ['Bg==', 'base64'] }];

interface CoreWallet {
  lamports?: number;
  tokens?: string[];
  assets?: unknown[];
}

/** Answers for the asset, its Core collection, and the wallet a Core asset owns. */
const coreRpc = (
  asset: DasAsset,
  collection = mainnet<DasAsset>('asset-core-collection'),
  { lamports = 0, tokens = [], assets = [] }: CoreWallet = {},
) => ({
  getAsset: ({ id }: { id: string }) => (id === collection.id ? collection : asset),
  getBalance: { value: lamports },
  getTokenAccountsByOwner: {
    value: tokens.map((amount) => ({
      account: { data: { parsed: { info: { tokenAmount: { amount } } } } },
    })),
  },
  getAssetsByOwner: { items: assets },
});

async function build(fixture: string, accountsAt: (addresses: string[]) => unknown[] = ordinary) {
  const asset = mainnet<DasAsset>(`asset-${fixture}`);
  mockRpc({
    ...coreRpc(asset),
    getAssetProof: mainnet('proof-cnft-v1'),
    getMultipleAccounts: ([addresses]: [string[]]) => ({ value: accountsAt(addresses) }),
    getLatestBlockhash: {
      context: { slot: 1 },
      value: { blockhash: BLOCKHASH, lastValidBlockHeight: 1 },
    },
  });
  const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
  const built = await buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL });
  const tx = VersionedTransaction.deserialize(Buffer.from(built.transaction, 'base64'));
  return { burn, built, tx };
}

function rebuild(
  tx: VersionedTransaction,
  change: (instructions: TransactionInstruction[]) => TransactionInstruction[],
) {
  const message = TransactionMessage.decompile(tx.message);
  message.instructions = change(message.instructions);
  return new VersionedTransaction(message.compileToV0Message());
}

const memo = (text: string) =>
  new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from(text) });

describe('checkBurnTransaction', () => {
  it.each([
    ['regular', 'Burn NFT'],
    ['pnft', 'Burn NFT'],
    ['cnft-v1', 'Burn compressed NFT'],
    ['cnft-v2', 'Burn compressed NFT'],
    ['core', 'Burn NFT'],
  ])('accepts and describes the real %s burn we build', async (fixture, label) => {
    const { tx, burn } = await build(fixture);
    const names = checkBurnTransaction(tx, burn).map((ix) => ix.instructionName);
    expect(names).toContain(label);
    expect(names).toContain(`teleburn:${INSCRIPTION}`);
  });

  it.each(['regular', 'cnft-v1', 'cnft-v2', 'core'])(
    'refuses a %s burn of a different NFT',
    async (fixture) => {
      const { tx, burn } = await build(fixture);
      expect(() => checkBurnTransaction(tx, { ...burn, mint: OTHER.toBase58() })).toThrow(
        /different NFT/,
      );
    },
  );

  it('refuses a V1 burn as the delegate of an NFT that somebody else owns', async () => {
    const { tx, burn } = await build('cnft-v1');
    const withOther = (position: number) =>
      rebuild(tx, (ixs) => {
        const account = ixs.find((ix) => ix.programId.equals(BUBBLEGUM_PROGRAM))?.keys[position];
        if (!account) throw new Error('no Bubblegum burn');
        Object.assign(account, { pubkey: OTHER, isSigner: false });
        return ixs;
      });
    const [owner, delegate] = [1, 2];
    expect(() => checkBurnTransaction(withOther(owner), burn)).toThrow(/does not own/);
    expect(() => checkBurnTransaction(withOther(delegate), burn)).not.toThrow();
  });

  it.each([
    ['more than one token', 2, 2],
    ['another kind of burn', 1, 1],
  ])('refuses a burn of %s', async (_label, offset, value) => {
    const { tx, burn } = await build('regular');
    const altered = rebuild(tx, (ixs) =>
      ixs.map((ix) => {
        if (!ix.programId.equals(TOKEN_METADATA_PROGRAM)) return ix;
        const data = Buffer.from(ix.data);
        data[offset] = value;
        return new TransactionInstruction({ programId: ix.programId, keys: ix.keys, data });
      }),
    );
    expect(() => checkBurnTransaction(altered, burn)).toThrow(/exactly one token/);
  });

  it("lists a Core burn's accounts in the program's order", async () => {
    const { tx, burn } = await build('core');
    const call = TransactionMessage.decompile(tx.message).instructions.find((ix) =>
      ix.programId.equals(MPL_CORE_PROGRAM),
    );
    const collection = mainnet<DasAsset>('asset-core-collection').id;
    const absent = MPL_CORE_PROGRAM.toBase58();
    expect(call?.keys.map((key) => key.pubkey.toBase58())).toEqual([
      burn.mint,
      collection,
      burn.owner,
      absent,
      absent,
      absent,
    ]);
  });

  it.each([
    ['another Core instruction', (data: Buffer) => (data[0] = 14), 0],
    ['a compression proof', (data: Buffer) => (data[1] = 1), 0],
    ['extra accounts', () => undefined, 1],
  ])('refuses a Core call with %s', async (_label, change, extraAccounts) => {
    const { tx, burn } = await build('core');
    const altered = rebuild(tx, (ixs) =>
      ixs.map((ix) => {
        if (!ix.programId.equals(MPL_CORE_PROGRAM)) return ix;
        const data = Buffer.from(ix.data);
        change(data);
        const extra = Array.from({ length: extraAccounts }, () => ({
          pubkey: OTHER,
          isSigner: false,
          isWritable: true,
        }));
        return new TransactionInstruction({ ...ix, keys: [...ix.keys, ...extra], data });
      }),
    );
    expect(() => checkBurnTransaction(altered, burn)).toThrow(/without simply burning/);
  });

  it('refuses a different inscription or payer', async () => {
    const { tx, burn } = await build('pnft');
    const otherInscription = INSCRIPTION.replace(/^6/, '7');
    expect(() => checkBurnTransaction(tx, { ...burn, inscriptionId: otherInscription })).toThrow(
      /memo is different/,
    );
    expect(() => checkBurnTransaction(tx, { ...burn, owner: OTHER.toBase58() })).toThrow(
      /another wallet/,
    );
  });

  it('refuses anything smuggled in beside the burn', async () => {
    const { tx, burn } = await build('pnft');
    const owner = new PublicKey(burn.owner);
    const drain = SystemProgram.transfer({ fromPubkey: owner, toPubkey: OTHER, lamports: 1 });
    expect(() =>
      checkBurnTransaction(
        rebuild(tx, (ixs) => [...ixs, drain]),
        burn,
      ),
    ).toThrow(/unexpected program/);

    const greedy = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000_000 });
    expect(() =>
      checkBurnTransaction(
        rebuild(tx, (ixs) => [...ixs, greedy]),
        burn,
      ),
    ).toThrow(/priority fee/);
  });

  it('refuses a missing or repeated burn or memo', async () => {
    const { tx, burn } = await build('pnft');
    const withoutBurn = rebuild(tx, (ixs) => ixs.filter((ix) => ix.keys.length === 0));
    expect(() => checkBurnTransaction(withoutBurn, burn)).toThrow(/0 burns/);
    const twoMemos = rebuild(tx, (ixs) => [...ixs, memo(`teleburn:${INSCRIPTION}`)]);
    expect(() => checkBurnTransaction(twoMemos, burn)).toThrow(/2 teleburn memos/);
  });

  it('refuses a second required signer', async () => {
    const { tx, burn } = await build('pnft');
    const extraSigner = rebuild(tx, (ixs) =>
      ixs.map((ix) =>
        ix.programId.equals(MEMO_PROGRAM)
          ? new TransactionInstruction({
              ...ix,
              keys: [{ pubkey: OTHER, isSigner: true, isWritable: false }],
            })
          : ix,
      ),
    );
    expect(() => checkBurnTransaction(extraSigner, burn)).toThrow(/another signature/);
  });
});

describe('inscribed NFTs', () => {
  it.each(['inscribed-metaplex', 'inscribed-libreplex'])(
    'builds an ordinary burn for a real %s NFT and reports what stays behind',
    async (fixture) => {
      const accounts = mainnet(`accounts-${fixture}`);
      const { tx, burn, built } = await build(fixture, (addresses) =>
        addresses.map((address) => accounts[address] ?? null),
      );
      expect(built.solanaInscriptions).toHaveLength(1);
      const names = checkBurnTransaction(tx, burn).map((ix) => ix.instructionName);
      expect(names).toContain('Burn NFT');
    },
  );
});

it("reports the picture of the NFT that was tested, from Helius's copy", async () => {
  const asset = mainnet<DasAsset>('asset-regular');
  const copy = 'https://cdn.helius-rpc.com/cdn-cgi/image//https://maker.test/1.png';
  asset.content.files = [{ uri: 'https://maker.test/1.png', cdn_uri: copy }];
  mockRpc({
    getAsset: asset,
    getMultipleAccounts: { value: ordinary() },
    getLatestBlockhash: { value: { blockhash: BLOCKHASH } },
    simulateTransaction: { value: { err: null, logs: [] } },
    getFeeForMessage: { value: 5000 },
  });
  const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
  const { nftPicture } = await dryRunBurn(burn, RPC_URL);
  expect(nftPicture).toBe(
    'https://cdn.helius-rpc.com/cdn-cgi/image/width=192/https://maker.test/1.png',
  );
});

describe('buildBurnMemoTransaction refusals', () => {
  const buildAs = async (asset: DasAsset, owner: string, edition = 'Bg==') => {
    mockRpc({
      getAsset: asset,
      getMultipleAccounts: { value: [null, null, null, { data: [edition, 'base64'] }] },
    });
    return buildBurnMemoTransaction({
      mint: asset.id,
      owner,
      inscriptionId: INSCRIPTION,
      rpcUrl: RPC_URL,
    }).catch((error: { code?: string }) => error.code);
  };

  it('refuses a wallet that does not hold the NFT, and an NFT already burned', async () => {
    const asset = mainnet<DasAsset>('asset-pnft');
    expect(await buildAs(asset, OTHER.toBase58())).toBe('NOT_OWNER');
    const burned = mainnet<DasAsset>('asset-cnft-burned');
    expect(await buildAs(burned, burned.ownership.owner)).toBe('ALREADY_BURNED');
  });

  it('refuses kinds it does not know', async () => {
    const asset = { ...mainnet<DasAsset>('asset-regular'), interface: 'SomethingNew' };
    expect(await buildAs(asset, asset.ownership.owner)).toBe('UNSUPPORTED_STANDARD');
  });
});

describe('compressed NFTs', () => {
  const outcome = async (
    version: 'v1' | 'v2',
    change: (asset: DasAsset) => void = () => {},
    proof: unknown = mainnet(`proof-cnft-${version}`),
  ) => {
    const asset = mainnet<DasAsset>(`asset-cnft-${version}`);
    const collection = mainnet<DasAsset>('asset-cnft-v2-collection');
    change(asset);
    mockRpc({
      ...coreRpc(asset, collection),
      getAssetProof: proof,
      getLatestBlockhash: { value: { blockhash: BLOCKHASH } },
    });
    const { id: mint, ownership } = asset;
    const burn = { mint, owner: ownership.owner, inscriptionId: INSCRIPTION, rpcUrl: RPC_URL };
    return buildBurnMemoTransaction(burn).then(
      ({ transaction }) => VersionedTransaction.deserialize(Buffer.from(transaction, 'base64')),
      (error: { code?: string }) => error.code,
    );
  };
  const withFlags = (flags: number) => (asset: DasAsset) => {
    if (asset.compression) asset.compression.flags = flags;
  };

  it('names the same fixed accounts as a real V2 burn', async () => {
    const real = mainnet<RawTransaction>('tx-cnft-v2-burn');
    const keys = accountKeysOf(real);
    const inner = (real.meta?.innerInstructions ?? []).flatMap((group) => group.instructions);
    const realCall = [...real.transaction.message.instructions, ...inner].find(
      (ix) => keys[ix.programIdIndex] === BUBBLEGUM_PROGRAM.toBase58(),
    );
    const tx = await outcome('v2');
    if (!(tx instanceof VersionedTransaction)) throw new Error(`refused: ${tx}`);
    const call = TransactionMessage.decompile(tx.message).instructions.find((ix) =>
      ix.programId.equals(BUBBLEGUM_PROGRAM),
    );
    expect(call?.keys.slice(7, 12).map((key) => key.pubkey.toBase58())).toEqual(
      realCall?.accounts.slice(7, 12).map((index) => keys[index]),
    );
    expect(call?.keys[6]?.pubkey.toBase58()).toBe(mainnet<DasAsset>('asset-cnft-v2-collection').id);
  });

  it.each([1, 2, 5])('refuses a frozen V2 NFT (flags %i)', async (flags) => {
    expect(await outcome('v2', withFlags(flags))).toBe('ASSET_FROZEN');
  });

  it('refuses while the whole collection is frozen', async () => {
    const asset = mainnet<DasAsset>('asset-cnft-v2');
    const collection = {
      ...mainnet<DasAsset>('asset-cnft-v2-collection'),
      plugins: { permanent_freeze_delegate: { data: { frozen: true } } },
    };
    mockRpc(coreRpc(asset, collection));
    const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
    await expect(buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL })).rejects.toMatchObject({
      code: 'ASSET_FROZEN',
    });
  });

  it('builds a burn for a soulbound V2 NFT', async () => {
    expect(await outcome('v2', withFlags(4))).toBeInstanceOf(VersionedTransaction);
  });

  it.each(['v1', 'v2'] as const)('refuses a delegated %s NFT', async (version) => {
    const delegate = (asset: DasAsset) => {
      asset.ownership.delegate = OTHER.toBase58();
    };
    expect(await outcome(version, delegate)).toBe('CNFT_DELEGATED');
  });

  it.each(['v1', 'v2'] as const)('refuses a %s NFT exactly when its burn is too big', async (v) => {
    const deepest = mainnet<{ proof: string[] }>('proof-cnft-v1');
    const results = [];
    for (mockCanopyDepth = deepest.proof.length; mockCanopyDepth >= 0; mockCanopyDepth--) {
      // oxlint-disable-next-line no-await-in-loop -- the mocked depth is shared
      results.push(await outcome(v, undefined, deepest));
    }
    const built = results.filter((result) => result instanceof VersionedTransaction);
    expect(new Set(results.slice(built.length))).toEqual(new Set(['CNFT_TOO_DEEP']));
    const biggest = built.at(-1)?.serialize().length ?? 0;
    expect(biggest).toBeLessThanOrEqual(1232);
    expect(biggest + 32).toBeGreaterThan(1232);
  });
});

describe('Metaplex Core refusals', () => {
  const core = () => mainnet<DasAsset>('asset-core');
  const collection = () => mainnet<DasAsset>('asset-core-collection');
  const frozen = (is: boolean) => ({ freeze_delegate: { data: { frozen: is } } });
  const oracle = (checks: Record<string, string[]> | null) => ({
    external_plugins: [{ type: 'Oracle', lifecycle_checks: checks }],
  });

  const outcome = async (asset: DasAsset, parent = collection(), wallet: CoreWallet = {}) => {
    mockRpc({
      ...coreRpc(asset, parent, wallet),
      getLatestBlockhash: { value: { blockhash: BLOCKHASH, lastValidBlockHeight: 1 } },
    });
    const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
    return buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL }).then(
      () => 'built',
      (error: { code?: string }) => error.code,
    );
  };

  it('refuses a real asset that is frozen although DAS says it is not', async () => {
    const asset = mainnet<DasAsset>('asset-core-frozen');
    expect(asset.ownership).toMatchObject({ frozen: false });
    expect(await outcome(asset)).toBe('ASSET_FROZEN');
  });

  it("reads a freeze from the collection unless the asset's own plugin overrides it", async () => {
    const parent = { ...collection(), plugins: frozen(true) };
    expect(await outcome(core(), parent)).toBe('ASSET_FROZEN');
    expect(await outcome({ ...core(), plugins: frozen(false) }, parent)).toBe('built');
  });

  it('burns a real soulbound asset only when its owner holds the permanent burn right', async () => {
    const asset = mainnet<DasAsset>('asset-core-soulbound');
    const parent = mainnet<DasAsset>('asset-core-soulbound-collection');
    expect(await outcome(asset, parent)).toBe('built');
    const { permanent_burn_delegate: _, ...plugins } = asset.plugins ?? {};
    expect(await outcome({ ...asset, plugins }, parent)).toBe('ASSET_FROZEN');

    const byAuthority = (address: string) => ({
      ...asset,
      authorities: [{ address }],
      plugins: {
        permanent_burn_delegate: { authority: { type: 'UpdateAuthority', address: null } },
      },
    });
    expect(await outcome(byAuthority(asset.ownership.owner), parent)).toBe('built');
    expect(await outcome(byAuthority(OTHER.toBase58()), parent)).toBe('ASSET_FROZEN');
  });

  it('refuses when an outside program may reject the burn', async () => {
    const burn = oracle({ burn: ['CanReject'] });
    expect(await outcome({ ...core(), ...burn })).toBe('BURN_NEEDS_APPROVAL');
    expect(await outcome(core(), { ...collection(), ...burn })).toBe('BURN_NEEDS_APPROVAL');
    expect(await outcome({ ...core(), ...oracle(null) })).toBe('BURN_NEEDS_APPROVAL');
    expect(await outcome({ ...core(), ...oracle({ transfer: ['CanReject'] }) })).toBe('built');
  });

  it.each<[string, CoreWallet]>([
    ['SOL', { lamports: 1 }],
    ['tokens', { tokens: ['0', '5'] }],
    ['an NFT', { assets: [{}] }],
  ])("refuses while the asset's own wallet holds %s", async (_label, wallet) => {
    expect(await outcome(core(), collection(), wallet)).toBe('ASSET_WALLET_NOT_EMPTY');
  });

  it('looks in the wallet DAS names as the asset signer', async () => {
    const asset = mainnet<DasAsset & { asset_signer: string }>('asset-core');
    const getBalance = jest.fn(() => ({ value: 1 }));
    mockRpc({ ...coreRpc(asset), getBalance });
    const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
    await expect(buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL })).rejects.toThrow();
    expect(getBalance).toHaveBeenCalledWith([asset.asset_signer, expect.anything()]);
  });

  it('ignores empty token accounts in that wallet', async () => {
    expect(await outcome(core(), collection(), { tokens: ['0'] })).toBe('built');
  });
});

describe('print editions', () => {
  type Account = { owner: string; data: [string, string] };
  type TokenHolder = {
    account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } };
  };

  const buildPrint = async (name: string, changes: Record<string, unknown> = {}) => {
    const asset = mainnet<DasAsset>(`asset-${name}`);
    const original = mainnet<DasAsset>('asset-print-original');
    const accounts = mainnet<Record<string, Account>>(`accounts-${name}`);
    const calls = mockRpc({
      getAsset: ({ id }: { id: string }) => (id === original.id ? original : asset),
      getMultipleAccounts: ([addresses]: [string[]]) => ({
        value: addresses.map((address) => accounts[address] ?? null),
      }),
      getSignaturesForAddress: mainnet('history-print-edition'),
      getTransaction: mainnet('tx-print-minted'),
      getTokenAccountsByOwner: mainnet('token-accounts-print-original'),
      getLatestBlockhash: { value: { blockhash: BLOCKHASH, lastValidBlockHeight: 1 } },
      ...changes,
    });
    const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
    const built = await buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL });
    const tx = VersionedTransaction.deserialize(Buffer.from(built.transaction, 'base64'));
    return { burn, built, tx, calls };
  };
  const codeOf = (attempt: Promise<unknown>) =>
    attempt.then(
      () => 'built',
      (error: { code?: string }) => error.code,
    );

  it('names the same original accounts as a real print burn', async () => {
    const { tx, burn } = await buildPrint('print-edition');
    expect(checkBurnTransaction(tx, burn).map((ix) => ix.instructionName)).toContain('Burn NFT');

    const real = mainnet<RawTransaction>('tx-print-burn');
    const realKeys = accountKeysOf(real);
    const metadata = TOKEN_METADATA_PROGRAM.toBase58();
    const realBurn = [
      ...real.transaction.message.instructions,
      ...(real.meta?.innerInstructions ?? []).flatMap((group) => group.instructions),
    ].find((ix) => realKeys[ix.programIdIndex] === metadata);
    if (!realBurn) throw new Error('fixture has no burn');
    const ours = TransactionMessage.decompile(tx.message).instructions.find((ix) =>
      ix.programId.equals(TOKEN_METADATA_PROGRAM),
    );
    const originalAccounts = (accounts: Array<string | undefined>) => accounts.slice(6, 10);
    expect(originalAccounts(ours?.keys.map((key) => key.pubkey.toBase58()) ?? [])).toEqual(
      originalAccounts(realBurn.accounts.map((index) => realKeys[index])),
    );
  });

  it('warns only when the same wallet holds the print and its original', async () => {
    expect((await buildPrint('print-edition')).built.reprintableNumber).toBeNull();
    expect((await buildPrint('print-reprintable')).built.reprintableNumber).toBe('91');
  });

  /** Newest first, as Solana answers. */
  const signature = (name: string, err: unknown = null) => ({ signature: name, err });
  const mintedOr =
    (other: string) =>
    ([name]: [string]) =>
      mainnet(name === 'minted' ? 'tx-print-minted' : other);

  it('skips failed and unrelated transactions while looking for the original', async () => {
    const { calls } = await buildPrint('print-edition', {
      getSignaturesForAddress: [signature('minted'), signature('other'), signature('failed', {})],
      getTransaction: mintedOr('tx-pnft-burn'),
    });
    expect(calls.filter((call) => call.method === 'getTransaction')).toHaveLength(2);
  });

  it('finds the original when a version 1 transaction printed it', async () => {
    const { built } = await buildPrint('print-edition', {
      getTransaction: { ...mainnet<RawTransaction>('tx-print-minted'), version: 1 },
    });
    expect(built.nftKind).toBe('print-edition');
  });

  it('finds the original behind any number of newer transactions', async () => {
    const spam = Array.from({ length: 1_000 }, (_, i) => signature(`spam${i}`));
    const { built } = await buildPrint('print-edition', {
      getSignaturesForAddress: ([, { before }]: [string, { before?: string }]) =>
        before === 'spam999' ? [signature('minted')] : spam,
      getTransaction: mintedOr('tx-pnft-burn'),
    });
    expect(built.nftKind).toBe('print-edition');
  });

  it('uses the edition marker that covers the number of the print', async () => {
    const accounts = mainnet<Record<string, Account>>('accounts-print-edition');
    const [address, account] = Object.entries(accounts)[0] ?? [];
    if (!address || !account) throw new Error('fixture has no edition');
    const data = Buffer.from(account.data[0], 'base64');
    data.writeBigUInt64LE(500n, 33);
    const { tx } = await buildPrint('print-edition', {
      getMultipleAccounts: {
        value: [null, null, null, { ...account, data: [data.toString('base64'), 'base64'] }],
      },
    });
    const original = new PublicKey(mainnet<DasAsset>('asset-print-original').id);
    const [thirdMarker] = PublicKey.findProgramAddressSync(
      [
        Buffer.from('metadata'),
        TOKEN_METADATA_PROGRAM.toBytes(),
        original.toBytes(),
        Buffer.from('edition'),
        Buffer.from('2'),
      ],
      TOKEN_METADATA_PROGRAM,
    );
    expect(tx.message.staticAccountKeys.map(String)).toContain(thirdMarker.toBase58());
  });

  it('refuses when it cannot prove the original, or find who holds it', async () => {
    const unrelated = { getTransaction: mainnet('tx-pnft-burn') };
    expect(await codeOf(buildPrint('print-edition', unrelated))).toBe('ORIGINAL_NOT_FOUND');
    const holders = mainnet<{ value: TokenHolder[] }>('token-accounts-print-original');
    for (const holder of holders.value) holder.account.data.parsed.info.tokenAmount.amount = '0';
    const empty = { getTokenAccountsByOwner: holders };
    expect(await codeOf(buildPrint('print-edition', empty))).toBe('ORIGINAL_NOT_FOUND');
  });

  it('refuses programmable prints', async () => {
    const asset = { ...mainnet<DasAsset>('asset-print-edition'), interface: 'ProgrammableNFT' };
    expect(await codeOf(buildPrint('print-edition', { getAsset: asset }))).toBe(
      'NOT_YET_IMPLEMENTED',
    );
  });
});
