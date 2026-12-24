import { SystemProgram } from '@solana/web3.js';
import bs58 from 'bs58';
import {
  accountKeysOf,
  extractTeleburn,
  findTeleburns,
  type RawTransaction,
} from '@/lib/burn-proof';
import { BUBBLEGUM_PROGRAM, MEMO_PROGRAM, MPL_CORE_PROGRAM } from '@/lib/programs';
import { INCINERATOR } from '@/lib/teleburn';
import { verifyTeleburn } from '@/lib/verify-teleburn';
import { INSCRIPTION, RPC_URL, mainnet, mockRpc } from '../helpers';

const PNFT = 'JEKNNk32A6Vg6wG4q9b3mN5J6W5d9QiXGRYcS1JLTQjN';
const CNFT = 'JEKN8CVP7xLgggqTM6ghiPDutc6EeWcThmDtEPbogaX6';
/** Its original is in the same transaction and must not count as burned. */
const PRINT = 'FfNPAYnQsFBJnBfekuX54rEuBQBPgGUxJ4GMPKFaLcPA';
const CNFT_V2 = 'BRS3akBZDXCZwa7xGaMqCik8VRHpkK8Y6EitWrwqdtPD';
const CORE = 'Fmgu8ixtz1PijtCE2oDWLawVi8YSD8rDRgaVYPtGNBas';
const MEMO = `teleburn:${INSCRIPTION}`;

/** A real burn from mainnet with memo instructions added. */
type BurnFixture =
  | 'tx-print-burn'
  | 'tx-pnft-burn'
  | 'tx-cnft-burn'
  | 'tx-cnft-v2-burn'
  | 'tx-core-burn';
function burnWithMemo(fixture: BurnFixture, ...memos: string[]) {
  const tx = mainnet<RawTransaction>(fixture);
  const { message } = tx.transaction;
  const loaded = tx.meta?.loadedAddresses;
  // Appended after the loaded addresses' slots so existing account indexes keep their meaning.
  if (loaded) loaded.readonly.push(MEMO_PROGRAM.toBase58());
  else message.accountKeys.push(MEMO_PROGRAM.toBase58());
  const programIdIndex =
    message.accountKeys.length + (loaded ? loaded.writable.length + loaded.readonly.length : 0) - 1;
  for (const memo of memos) {
    message.instructions.push({
      programIdIndex,
      accounts: [],
      data: bs58.encode(Buffer.from(memo)),
    });
  }
  return tx;
}
const meta = (tx: RawTransaction) => {
  if (!tx.meta) throw new Error('fixture has no meta');
  return tx.meta;
};
const bubblegumCall = (tx: RawTransaction) => {
  const keys = accountKeysOf(tx);
  const inner = (meta(tx).innerInstructions ?? []).flatMap((group) => group.instructions);
  const call = [...tx.transaction.message.instructions, ...inner].find(
    (ix) => keys[ix.programIdIndex] === BUBBLEGUM_PROGRAM.toBase58(),
  );
  if (!call) throw new Error('fixture has no Bubblegum call');
  return call;
};

describe('extractTeleburn', () => {
  it.each([
    ['tx-pnft-burn', PNFT],
    ['tx-cnft-burn', CNFT],
    ['tx-cnft-v2-burn', CNFT_V2],
    ['tx-core-burn', CORE],
    ['tx-print-burn', PRINT],
  ] as const)('accepts a real %s that carries a memo', (fixture, asset) => {
    expect(extractTeleburn(burnWithMemo(fixture, MEMO))).toMatchObject({
      asset,
      inscriptionId: INSCRIPTION,
      format: 'v1',
    });
  });

  it('rejects a burn without a memo, or with two', () => {
    expect(extractTeleburn(burnWithMemo('tx-pnft-burn'))).toBeNull();
    expect(extractTeleburn(burnWithMemo('tx-pnft-burn', MEMO, MEMO))).toBeNull();
  });

  it('rejects a memo whose transaction burned nothing', () => {
    const tx = burnWithMemo('tx-pnft-burn', MEMO);
    meta(tx).postTokenBalances = meta(tx).preTokenBalances;
    expect(extractTeleburn(tx)).toBeNull();
  });

  it('counts a V1 burn only if the owner approved it', () => {
    const tx = burnWithMemo('tx-cnft-burn', MEMO);
    const call = bubblegumCall(tx);
    const [treeConfig = 0, signer = 0, , tree = 0, ...rest] = call.accounts;
    const somebodyElse = rest[0] ?? 0;
    const burnedWith = (owner: number, delegate: number) => {
      call.accounts = [treeConfig, owner, delegate, tree, ...rest];
      return extractTeleburn(tx)?.asset;
    };

    expect(burnedWith(signer, signer)).toBe(CNFT);
    expect(burnedWith(signer, somebodyElse)).toBe(CNFT);
    expect(burnedWith(somebodyElse, signer)).toBeUndefined();
  });

  it('counts a V1 burn by an undelegated owner that is not among the signers, as a program-owned vault is not', () => {
    const tx = burnWithMemo('tx-cnft-burn', MEMO);
    const call = bubblegumCall(tx);
    const [treeConfig = 0, , , tree = 0, vault = 0, ...rest] = call.accounts;
    call.accounts = [treeConfig, vault, vault, tree, vault, ...rest];
    expect(extractTeleburn(tx)?.asset).toBe(CNFT);
  });

  it('does not count a V2 burn that somebody other than the owner approved', () => {
    const tx = burnWithMemo('tx-cnft-v2-burn', MEMO);
    const call = bubblegumCall(tx);
    const program = call.programIdIndex;
    const somebodyElse = call.accounts[5] ?? 0;
    const [tree, payer = 0, , ...rest] = call.accounts;

    call.accounts = [tree ?? 0, payer, program, ...rest];
    expect(extractTeleburn(tx)?.asset).toBe(CNFT_V2);
    call.accounts = [tree ?? 0, payer, somebodyElse, ...rest];
    expect(extractTeleburn(tx)).toBeNull();
    call.accounts = [tree ?? 0, somebodyElse, program, ...rest];
    expect(extractTeleburn(tx)).toBeNull();
  });

  it('does not count a Core transfer as a burn', () => {
    const tx = burnWithMemo('tx-core-burn', MEMO);
    const { accountKeys, instructions } = tx.transaction.message;
    const core = accountKeys.indexOf(MPL_CORE_PROGRAM.toBase58());
    const call = instructions.find((ix) => ix.programIdIndex === core);
    if (!call) throw new Error('fixture has no Core call');
    call.data = bs58.encode(Uint8Array.from([14, 0]));
    expect(extractTeleburn(tx)).toBeNull();
  });

  it('rejects a failed transaction', () => {
    const tx = burnWithMemo('tx-pnft-burn', MEMO);
    meta(tx).err = { InstructionError: [0, { Custom: 1 }] };
    expect(extractTeleburn(tx)).toBeNull();
  });

  it('counts the incinerator for legacy retires but not for v1', () => {
    const toIncinerator = (memo: string) => {
      const tx = burnWithMemo('tx-pnft-burn', memo);
      meta(tx).postTokenBalances = (meta(tx).preTokenBalances ?? []).map((balance) => ({
        ...balance,
        owner: INCINERATOR.toBase58(),
      }));
      return extractTeleburn(tx);
    };
    expect(toIncinerator(`kiln:${INSCRIPTION}`)?.asset).toBe(PNFT);
    expect(toIncinerator(MEMO)).toBeNull();
  });

  it('is not fooled by a memo that merely names an NFT already in the incinerator', () => {
    const tx = burnWithMemo('tx-pnft-burn', `kiln:${INSCRIPTION}`);
    const parked = (meta(tx).preTokenBalances ?? []).map((balance) => ({
      ...balance,
      owner: INCINERATOR.toBase58(),
    }));
    Object.assign(meta(tx), { preTokenBalances: parked, postTokenBalances: parked });
    expect(extractTeleburn(tx)).toBeNull();
  });
});

describe('findTeleburns', () => {
  const info = (signature: string, memo: string | null, err: unknown = null) => ({
    signature,
    memo,
    err,
  });

  it('reads only successful transactions whose memo could be a teleburn', async () => {
    const calls = mockRpc({
      getSignaturesForAddress: [
        info('spam', '[5] hello'),
        info('failed', `[77] ${MEMO}`, {}),
        info('burn', `[77] ${MEMO}`),
      ],
      getTransaction: burnWithMemo('tx-pnft-burn', MEMO),
    });
    const { teleburns, complete } = await findTeleburns(RPC_URL, PNFT);
    expect(teleburns.map((t) => t.signature)).toEqual(['burn']);
    expect(complete).toBe(true);
    expect(calls.filter((call) => call.method === 'getTransaction')).toHaveLength(1);
  });

  it('says so when it stopped early', async () => {
    mockRpc({
      getSignaturesForAddress: Array.from({ length: 3 }, (_, i) => info(`s${i}`, MEMO)),
      getTransaction: null,
    });
    expect((await findTeleburns(RPC_URL, PNFT, 2)).complete).toBe(false);
  });
});

describe('verifyTeleburn', () => {
  const verifyMint = async (supply: string, tx: RawTransaction, count = 1) => {
    mockRpc({
      getAsset: mainnet('asset-pnft-burned'),
      getAccountInfo: { value: { data: { parsed: { type: 'mint', info: { supply } } } } },
      getMultipleAccounts: { value: [null, null] },
      getSignaturesForAddress: Array.from({ length: count }, () => ({
        signature: 's',
        err: null,
        memo: MEMO,
      })),
      getTransaction: tx,
    });
    return (await verifyTeleburn(PNFT, RPC_URL)).status;
  };
  const spoof = () => {
    const tx = burnWithMemo('tx-pnft-burn', MEMO);
    meta(tx).postTokenBalances = meta(tx).preTokenBalances;
    return tx;
  };

  it('is not fooled by a memo that merely names a living NFT', async () => {
    expect(await verifyMint('1', spoof())).toBe('active');
  });

  it('is not fooled when that NFT is later burned some other way', async () => {
    expect(await verifyMint('0', spoof())).toBe('burned');
  });

  it('confirms a real burn that carries the memo', async () => {
    expect(await verifyMint('0', burnWithMemo('tx-pnft-burn', MEMO))).toBe('teleburned');
  });

  it('reads version 1 transactions, whether they are the burn or spam', async () => {
    expect(await verifyMint('0', mainnet('tx-version-1'))).toBe('burned');
    const burn = Object.assign(burnWithMemo('tx-pnft-burn', MEMO), { version: 1 });
    expect(await verifyMint('0', burn)).toBe('teleburned');
  });

  it('does not call one burned copy a teleburn while others exist', async () => {
    expect(await verifyMint('9', burnWithMemo('tx-pnft-burn', MEMO))).toBe('active');
  });

  it('is not confused by many teleburns of its prints', async () => {
    expect(await verifyMint('1', burnWithMemo('tx-print-burn', MEMO), 41)).toBe('active');
  });

  it('admits it cannot tell when spam hides the answer', async () => {
    expect(await verifyMint('0', spoof(), 41)).toBe('inconclusive');
  });

  describe('Metaplex Core', () => {
    const verifyCore = (fixture: string, tx: RawTransaction, account = fixture) => {
      mockRpc({
        getAsset: mainnet(`asset-${fixture}`),
        getAccountInfo: mainnet(`account-${account}`),
        getSignaturesForAddress: [{ signature: 's', err: null, memo: MEMO }],
        getTransaction: tx,
      });
      const { id } = mainnet<{ id: string }>(`asset-${fixture}`);
      return verifyTeleburn(id, RPC_URL).then(
        ({ status }) => status,
        (error: { code?: string }) => error.code,
      );
    };

    it('confirms a real burn that carries the memo', async () => {
      const burn = burnWithMemo('tx-core-burn', MEMO);
      expect(await verifyCore('core-burned', burn)).toBe('teleburned');
    });

    it('is not fooled by a memo beside something other than the burn', async () => {
      const otherBurn = burnWithMemo('tx-pnft-burn', MEMO);
      expect(await verifyCore('core-burned', otherBurn)).toBe('burned');
      expect(await verifyCore('core', otherBurn)).toBe('active');
    });

    it('still sees the burn after Metaplex collects its fee from what is left', async () => {
      const { value } = mainnet<{ value: { owner: string } }>('account-core-collected');
      expect(value.owner).toBe(SystemProgram.programId.toBase58());
      expect(await verifyCore('core-collected', burnWithMemo('tx-pnft-burn', MEMO))).toBe('burned');
    });

    it('does not treat a collection as an NFT, even once it is burned', async () => {
      const burn = burnWithMemo('tx-core-burn', MEMO);
      expect(await verifyCore('core-collection', burn)).toBe('NOT_AN_NFT');
      expect(await verifyCore('core-collection', burn, 'core-burned')).toBe('NOT_AN_NFT');
    });
  });

  it('verifies compressed NFTs', async () => {
    const mockCnft = (tx: RawTransaction) =>
      mockRpc({
        getAsset: mainnet('asset-cnft-burned'),
        getSignaturesForAsset: {
          items: [
            ['mint', 'MintToCollectionV1'],
            ['burn', 'Burn'],
          ],
        },
        getTransaction: tx,
      });
    mockCnft(burnWithMemo('tx-cnft-burn', MEMO));
    expect((await verifyTeleburn(CNFT, RPC_URL)).status).toBe('teleburned');
    mockCnft(burnWithMemo('tx-cnft-burn'));
    expect((await verifyTeleburn(CNFT, RPC_URL)).status).toBe('burned');

    mockRpc({
      getAsset: mainnet('asset-cnft-v2-burned'),
      getSignaturesForAsset: { items: [['burn', 'BurnV2']] },
      getTransaction: burnWithMemo('tx-cnft-v2-burn', MEMO),
    });
    expect((await verifyTeleburn(CNFT_V2, RPC_URL)).status).toBe('teleburned');

    mockRpc({ getAsset: mainnet('asset-cnft-v1') });
    expect((await verifyTeleburn('any', RPC_URL)).status).toBe('active');
  });
});
