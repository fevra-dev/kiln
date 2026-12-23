import {
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type AccountMeta,
} from '@solana/web3.js';
import bs58 from 'bs58';
import { extractTeleburn, type RawTransaction } from '@/lib/burn-proof';
import { checkBurnTransaction } from '@/lib/burn-tx-check';
import { buildBurnMemoTransaction } from '@/lib/local-burn/build-burn-memo-tx';
import type { DasAsset } from '@/lib/local-burn/types';
import { MEMO_PROGRAM, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from '@/lib/programs';
import { detectAssetKind } from '@/lib/local-burn/detect';
import { verifyTeleburn } from '@/lib/verify-teleburn';
import { INSCRIPTION, RPC_URL, mainnet, mockRpc } from '../helpers';

const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';
const OTHER = new PublicKey('9SUrE3EPBoXVjNywEDHSJKJdxebs8H8sLgEWdueEvnKX');
const MEMO = `teleburn:${INSCRIPTION}`;

interface Info {
  supply?: string;
  decimals?: number;
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  state?: string;
  extensions?: Array<{ extension: string }>;
  tokenAmount?: { amount: string };
}
interface Account {
  owner: string;
  data: { parsed: { type: string; info: Info } };
}

async function build(fixture: string, change: (mint: Info, token: Info) => void = () => {}) {
  const asset = mainnet<DasAsset>(`asset-${fixture}`);
  const accounts = mainnet<Record<string, Account>>(`accounts-${fixture}`);
  const [mint, token] = Object.values(accounts).map((account) => account.data.parsed.info);
  if (!mint || !token) throw new Error('fixture is incomplete');
  change(mint, token);
  mockRpc({
    getAsset: asset,
    getAccountInfo: ([address]: [string]) => ({ value: accounts[address] ?? null }),
    getLatestBlockhash: { value: { blockhash: BLOCKHASH } },
  });
  const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId: INSCRIPTION };
  const built = await buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL });
  return { burn, tx: VersionedTransaction.deserialize(Buffer.from(built.transaction, 'base64')) };
}
const outcome = (...args: Parameters<typeof build>) =>
  build(...args).then(
    () => 'built',
    (error: { code?: string }) => error.code,
  );

describe('Token-2022 NFTs', () => {
  it.each(['wns', 'wns-unindexed'])('burns a real %s NFT and closes its account', async (name) => {
    const { tx, burn } = await build(name);
    expect(checkBurnTransaction(tx, burn).map((ix) => ix.instructionName)).toEqual([
      expect.stringMatching(/compute/),
      expect.stringMatching(/Priority fee/),
      'Burn NFT',
      'Close the empty token account and return its rent',
      MEMO,
    ]);
  });

  it.each(['position-orca', 'position-meteora'])('refuses a real %s', async (name) => {
    expect(await outcome(name)).toBe('TOKEN_2022_NOT_ALLOWED');
  });

  it('refuses a mint that somebody outside the standard could mint again', async () => {
    const mintAuthority = (address: string | null) => (mint: Info) => {
      mint.mintAuthority = address;
    };
    expect(await outcome('wns', mintAuthority(null))).toBe('built');
    expect(await outcome('wns', mintAuthority(MEMO_PROGRAM.toBase58()))).toBe(
      'TOKEN_2022_NOT_ALLOWED',
    );
  });

  it.each([
    ['more than one token', { supply: '2' }, 'NOT_AN_NFT'],
    ['a divisible token', { decimals: 6 }, 'NOT_AN_NFT'],
    ['one already burned', { supply: '0' }, 'ALREADY_BURNED'],
  ])('refuses %s, whatever DAS says', async (_label, facts, code) => {
    expect(await outcome('wns-unindexed', (mint) => Object.assign(mint, facts))).toBe(code);
  });

  it('refuses a collection of the same standard', async () => {
    const asCollection = (mint: Info) => {
      mint.extensions = [{ extension: 'groupPointer' }];
    };
    expect(await outcome('wns', asCollection)).toBe('NOT_AN_NFT');
  });

  const kindWithAccount = (fixture: string, account: unknown) => {
    const { token_info: _, ...asset } = mainnet<DasAsset>(`asset-${fixture}`);
    mockRpc({
      getAsset: asset,
      getAccountInfo: { value: account },
      getMultipleAccounts: { value: [null, null, null, null] },
    });
    return detectAssetKind(asset.id, RPC_URL).then(
      ({ kind }) => kind.kind,
      (error: { code?: string }) => error.code,
    );
  };

  it('leaves an NFT on the older token program alone when DAS does not name its program', async () => {
    const account = {
      owner: TOKEN_PROGRAM.toBase58(),
      data: { parsed: { info: { supply: '1' } } },
    };
    expect(await kindWithAccount('regular', account)).toBe('regular');
  });

  it('refuses a Token-2022 mint that the RPC could not read', async () => {
    const account = { owner: TOKEN_2022_PROGRAM.toBase58(), data: ['', 'base64'] };
    expect(await kindWithAccount('wns', account)).toBe('MALFORMED_DAS_RESPONSE');
  });

  it('refuses while the token account is frozen or empty', async () => {
    const token = (facts: Info) => (_mint: Info, account: Info) => Object.assign(account, facts);
    expect(await outcome('wns', token({ state: 'frozen' }))).toBe('ASSET_FROZEN');
    expect(await outcome('wns', token({ tokenAmount: { amount: '0' } }))).toBe('NOT_OWNER');
  });
});

describe('checkBurnTransaction with Token-2022', () => {
  type Change = (burn: TransactionInstruction, close: TransactionInstruction) => void;
  const checkAltered = async (change: Change) => {
    const { tx, burn } = await build('wns');
    const message = TransactionMessage.decompile(tx.message);
    const [burnIx, closeIx] = message.instructions.filter((ix) =>
      ix.programId.equals(TOKEN_2022_PROGRAM),
    );
    if (!burnIx || !closeIx) throw new Error('no Token-2022 instructions');
    change(burnIx, closeIx);
    const altered = new VersionedTransaction(message.compileToV0Message());
    return () => checkBurnTransaction(altered, burn);
  };
  const replace = (ix: TransactionInstruction, position: number) => {
    const key = ix.keys[position] as AccountMeta;
    ix.keys[position] = { ...key, pubkey: OTHER, isSigner: false };
  };

  it('refuses a second close', async () => {
    const { tx, burn } = await build('wns');
    const message = TransactionMessage.decompile(tx.message);
    const close = message.instructions.filter((ix) => ix.programId.equals(TOKEN_2022_PROGRAM))[1];
    if (!close) throw new Error('no close');
    message.instructions.push(close);
    const twice = new VersionedTransaction(message.compileToV0Message());
    expect(() => checkBurnTransaction(twice, burn)).toThrow(/closes/);
  });

  it.each<[string, Change, RegExp]>([
    ['nothing changed', () => {}, /^$/],
    ['another mint', (burn) => replace(burn, 1), /different NFT/],
    ['another owner', (burn) => replace(burn, 2), /does not own/],
    ['more tokens', (burn) => (burn.data[1] = 2), /exactly one token/],
    ['a transfer', (burn) => (burn.data[0] = 12), /exactly one token/],
    ['an extra signer account', (burn) => burn.keys.push(burn.keys[2] as AccountMeta), /exactly/],
    ['another account closed', (_burn, close) => replace(close, 0), /closes/],
    ['the rent sent elsewhere', (_burn, close) => replace(close, 1), /closes/],
    ['another close authority', (_burn, close) => replace(close, 2), /closes/],
  ])('judges a burn with %s', async (_label, change, reason) => {
    const check = await checkAltered(change);
    if (reason.source === '^$') expect(check).not.toThrow();
    else expect(check).toThrow(reason);
  });
});

describe('extractTeleburn for tokens', () => {
  const POSITION = '7cRa1aKvhfiyayQzpq4PW4AgCnJutrLkzfA1kk9LXLc';
  const withMemo = (fixture: string) => {
    const tx = mainnet<RawTransaction>(fixture);
    const { message } = tx.transaction;
    const loaded = tx.meta?.loadedAddresses;
    if (!loaded) throw new Error('fixture has no loaded addresses');
    loaded.readonly.push(MEMO_PROGRAM.toBase58());
    message.instructions.push({
      programIdIndex:
        message.accountKeys.length + loaded.writable.length + loaded.readonly.length - 1,
      accounts: [],
      data: bs58.encode(Buffer.from(MEMO)),
    });
    return tx;
  };

  it('sees a real Token-2022 burn', () => {
    expect(extractTeleburn(withMemo('tx-token-2022-burn'))?.asset).toBe(POSITION);
  });

  it('is not fooled by a delegate who holds an empty account for the same token', () => {
    const tx = withMemo('tx-token-2022-burn');
    const balances = tx.meta?.preTokenBalances ?? [];
    const held = balances.find((balance) => balance.mint === POSITION);
    if (!held) throw new Error('fixture has no holder');
    const empty = { ...held, uiTokenAmount: { ...held.uiTokenAmount, amount: '0' } };
    held.owner = OTHER.toBase58();
    balances.push(empty);
    expect(extractTeleburn(tx)).toBeNull();
  });

  it('is reported by /verify while the mint, now without supply, still exists', async () => {
    const mint = { type: 'mint', info: { supply: '0', decimals: 0 } };
    mockRpc({
      getAsset: mainnet('asset-wns'),
      getAccountInfo: {
        value: { owner: TOKEN_2022_PROGRAM.toBase58(), data: { parsed: mint } },
      },
      getSignaturesForAddress: [{ signature: 's', err: null, memo: MEMO }],
      getTransaction: withMemo('tx-token-2022-burn'),
    });
    expect((await verifyTeleburn(POSITION, RPC_URL)).status).toBe('teleburned');
  });

  it.each(['tx-token-2022-burn', 'tx-pnft-burn', 'tx-print-burn'])(
    'does not count %s when the holder did not sign it',
    (fixture) => {
      const tx = withMemo(fixture);
      expect(extractTeleburn(tx)).not.toBeNull();
      for (const balance of tx.meta?.preTokenBalances ?? []) balance.owner = OTHER.toBase58();
      expect(extractTeleburn(tx)).toBeNull();
      for (const balance of tx.meta?.preTokenBalances ?? []) delete balance.owner;
      expect(extractTeleburn(tx)).toBeNull();
    },
  );
});
