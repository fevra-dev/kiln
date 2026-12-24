import {
  deserializeMetadata,
  getMetadataAccountDataSerializer,
  type Creator,
} from '@metaplex-foundation/mpl-token-metadata';
import { publicKey, sol, some } from '@metaplex-foundation/umi';
import { TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import { extractTeleburn, type RawTransaction } from '@/lib/burn-proof';
import { checkBurnTransaction } from '@/lib/burn-tx-check';
import { buildBurnMemoTransaction } from '@/lib/local-burn/build-burn-memo-tx';
import type { DasAsset } from '@/lib/local-burn/types';
import {
  FTX_ISSUER,
  MEMO_PROGRAM,
  TOKEN_2022_PROGRAM,
  TOKEN_METADATA_PROGRAM,
} from '@/lib/programs';
import { verifyTeleburn } from '@/lib/verify-teleburn';
import { INSCRIPTION, RPC_URL, mainnet, mockRpc } from '../helpers';

const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';
const FTX = FTX_ISSUER.toBase58();
const SOMEBODY = '9SUrE3EPBoXVjNywEDHSJKJdxebs8H8sLgEWdueEvnKX';
const MEMO = `teleburn:${INSCRIPTION}`;

interface MintAccount {
  owner: string;
  data: {
    parsed: {
      type: string;
      info: { supply: string; decimals: number; mintAuthority: string | null };
    };
  };
}
interface MetadataAccount {
  owner: string;
  data: [string, string];
}
type Change = (mint: MintAccount, metadata: MetadataAccount) => void;

function accountsOf(fixture: string, change: Change = () => {}) {
  const accounts = mainnet<Record<string, unknown>>(`accounts-${fixture}`);
  const [mint, metadata] = Object.values(accounts) as [MintAccount, MetadataAccount];
  change(mint, metadata);
  return accounts;
}

async function build(fixture: string, change?: Change, asset: Partial<DasAsset> = {}) {
  const accounts = accountsOf(fixture, change);
  const das = { ...mainnet<DasAsset>(`asset-${fixture}`), ...asset };
  mockRpc({
    getAsset: das,
    getMultipleAccounts: ([addresses]: [string[]]) => ({
      value: addresses.map((address) => accounts[address] ?? null),
    }),
    getLatestBlockhash: { value: { blockhash: BLOCKHASH } },
  });
  const burn = { mint: das.id, owner: das.ownership.owner, inscriptionId: INSCRIPTION };
  const built = await buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL });
  const tx = VersionedTransaction.deserialize(Buffer.from(built.transaction, 'base64'));
  return { burn, built, tx };
}
const outcome = (...args: Parameters<typeof build>) =>
  build(...args).then(
    () => 'built',
    (error: { code?: string }) => error.code,
  );

const withInfo =
  (facts: Partial<MintAccount['data']['parsed']['info']>): Change =>
  (mint) =>
    Object.assign(mint.data.parsed.info, facts);

const withCreators =
  (creators: Creator[]): Change =>
  (_mint, account) => {
    const metadata = deserializeMetadata({
      publicKey: publicKey(SOMEBODY),
      owner: publicKey(account.owner),
      data: Buffer.from(account.data[0], 'base64'),
      lamports: sol(0),
      executable: false,
    });
    const bytes = getMetadataAccountDataSerializer().serialize({
      ...metadata,
      creators: some(creators),
    });
    account.data = [Buffer.from(bytes).toString('base64'), 'base64'];
  };
/** Long enough to name FTX as update authority, too short to decode. */
const cutShort = ({ data }: MetadataAccount) =>
  Buffer.from(data[0], 'base64').subarray(0, 40).toString('base64');
const creator = (address: string, verified: boolean): Creator => ({
  address: publicKey(address),
  verified,
  share: 100,
});

describe('FTX NFTs', () => {
  it('burns a real one and says who could mint it again', async () => {
    const { burn, built, tx } = await build('ftx');
    expect(checkBurnTransaction(tx, burn).map((ix) => ix.instructionName)).toEqual([
      expect.stringMatching(/compute/),
      expect.stringMatching(/Priority fee/),
      'Burn NFT',
      MEMO,
    ]);
    expect(built).toMatchObject({ nftKind: 'ftx', reissuableBy: 'FTX' });
  });

  it('names no edition, because Solana rejects the burn if it does', async () => {
    const { tx } = await build('ftx');
    const burn = TransactionMessage.decompile(tx.message).instructions.find((ix) =>
      ix.programId.equals(TOKEN_METADATA_PROGRAM),
    );
    const EDITION = 3;
    // Token Metadata reads its own address as "none".
    expect(burn?.keys[EDITION]?.pubkey.toBase58()).toBe(TOKEN_METADATA_PROGRAM.toBase58());
  });

  it('refuses a real one-copy token from somebody else', async () => {
    const owner = { ownership: { owner: SOMEBODY, delegate: null, ownership_model: 'token' } };
    expect(await outcome('one-copy-unknown', undefined, owner as Partial<DasAsset>)).toBe(
      'UNSUPPORTED_STANDARD',
    );
  });

  it.each<[string, string, Change]>([
    ['with the creator still verified', 'built', withCreators([creator(FTX, true)])],
    ['whose creator never signed', 'UNSUPPORTED_STANDARD', withCreators([creator(FTX, false)])],
    [
      'verified by somebody else',
      'UNSUPPORTED_STANDARD',
      withCreators([creator(SOMEBODY, true), creator(FTX, false)]),
    ],
    ['somebody else can mint', 'UNSUPPORTED_STANDARD', withInfo({ mintAuthority: SOMEBODY })],
    [
      'on another token program',
      'UNSUPPORTED_STANDARD',
      (mint) => (mint.owner = TOKEN_2022_PROGRAM.toBase58()),
    ],
    [
      'whose metadata another program owns',
      'UNSUPPORTED_STANDARD',
      (_mint, metadata) => (metadata.owner = MEMO_PROGRAM.toBase58()),
    ],
    [
      'whose metadata cannot be read',
      'MALFORMED_DAS_RESPONSE',
      (_mint, metadata) => (metadata.data = [cutShort(metadata), 'base64']),
    ],
    ['minted a second time', 'NOT_AN_NFT', withInfo({ supply: '2' })],
    ['that can be divided', 'NOT_AN_NFT', withInfo({ decimals: 6 })],
    ['already burned', 'ALREADY_BURNED', withInfo({ supply: '0' })],
  ])('judges one %s: %s', async (_label, expected, change) => {
    expect(await outcome('ftx', change)).toBe(expected);
  });
});

it('says why a real token with many copies is refused', async () => {
  mockRpc({ getAsset: mainnet('asset-many-copies') });
  const { id, ownership } = mainnet<DasAsset>('asset-many-copies');
  await expect(
    buildBurnMemoTransaction({
      mint: id,
      owner: ownership.owner,
      inscriptionId: INSCRIPTION,
      rpcUrl: RPC_URL,
    }),
  ).rejects.toThrow(/more than one copy/);
});

describe('verifyTeleburn for an NFT that FTX can mint again', () => {
  const { id: MINT } = mainnet<DasAsset>('asset-ftx');
  const BURNED = mainnet<DasAsset>('asset-pnft-burned').id;

  /** A real burn, with this NFT in place of the one it burned. */
  const burnWithMemo = () => {
    const real = JSON.stringify(mainnet('tx-pnft-burn'));
    const tx = JSON.parse(real.replaceAll(BURNED, MINT)) as RawTransaction;
    const { message } = tx.transaction;
    const loaded = tx.meta?.loadedAddresses;
    const extra = loaded ? loaded.writable.length + loaded.readonly.length : 0;
    (loaded?.readonly ?? message.accountKeys).push(MEMO_PROGRAM.toBase58());
    message.instructions.push({
      programIdIndex: message.accountKeys.length + extra - (loaded ? 0 : 1),
      accounts: [],
      data: bs58.encode(Buffer.from(MEMO)),
    });
    return tx;
  };
  const verify = async (tx: RawTransaction, change: Change = () => {}) => {
    const accounts = accountsOf('ftx', change);
    mockRpc({
      getAsset: mainnet('asset-ftx'),
      getAccountInfo: ([address]: [string]) => ({ value: accounts[address] ?? null }),
      getMultipleAccounts: ([addresses]: [string[]]) => ({
        value: addresses.map((address) => accounts[address] ?? null),
      }),
      getSignaturesForAddress: [{ signature: 's', err: null, memo: MEMO }],
      getTransaction: tx,
    });
    return verifyTeleburn(MINT, RPC_URL);
  };

  it('keeps the proof when a copy exists after the teleburn', async () => {
    expect(extractTeleburn(burnWithMemo())?.asset).toBe(MINT);
    const { status, teleburn } = await verify(burnWithMemo());
    expect(status).toBe('reissued');
    expect(teleburn?.signature).toBe('s');
  });

  it('still keeps it after FTX gives up the right to mint', async () => {
    const { status } = await verify(burnWithMemo(), withInfo({ mintAuthority: null }));
    expect(status).toBe('reissued');
  });

  it('still answers for an NFT of somebody else whose metadata cannot be read', async () => {
    const unreadable: Change = (_mint, metadata) => (metadata.data = ['BA==', 'base64']);
    expect((await verify(burnWithMemo(), unreadable)).status).toBe('active');
  });

  it('is an ordinary teleburn while no copy exists', async () => {
    expect((await verify(burnWithMemo(), withInfo({ supply: '0' }))).status).toBe('teleburned');
  });

  it('is not fooled by a memo that merely names a living one', async () => {
    const tx = burnWithMemo();
    if (tx.meta) tx.meta.postTokenBalances = tx.meta.preTokenBalances ?? [];
    expect((await verify(tx)).status).toBe('active');
  });

  it('does not extend this to a token that only borrows the address of FTX', async () => {
    const borrowed = withCreators([creator(FTX, false)]);
    expect((await verify(burnWithMemo(), borrowed)).status).toBe('active');
  });
});
