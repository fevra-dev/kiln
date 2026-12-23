import bs58 from 'bs58';
import { extractTeleburn, findTeleburns, type RawTransaction } from '@/lib/burn-proof';
import { MEMO_PROGRAM } from '@/lib/programs';
import { INCINERATOR } from '@/lib/teleburn';
import { verifyTeleburn } from '@/lib/verify-teleburn';
import { INSCRIPTION, RPC_URL, mainnet, mockRpc } from '../helpers';

const PNFT = 'JEKNNk32A6Vg6wG4q9b3mN5J6W5d9QiXGRYcS1JLTQjN';
const CNFT = 'JEKN8CVP7xLgggqTM6ghiPDutc6EeWcThmDtEPbogaX6';
const MEMO = `teleburn:${INSCRIPTION}`;

/** A real burn from mainnet with memo instructions added. */
function burnWithMemo(fixture: 'tx-pnft-burn' | 'tx-cnft-burn', ...memos: string[]) {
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

describe('extractTeleburn', () => {
  it.each([
    ['tx-pnft-burn', PNFT],
    ['tx-cnft-burn', CNFT],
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

  it('does not call one burned copy a teleburn while others exist', async () => {
    expect(await verifyMint('9', burnWithMemo('tx-pnft-burn', MEMO))).toBe('active');
  });

  it('admits it cannot tell when spam hides the answer', async () => {
    expect(await verifyMint('0', spoof(), 41)).toBe('inconclusive');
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

    mockRpc({ getAsset: mainnet('asset-cnft-v1') });
    expect((await verifyTeleburn('any', RPC_URL)).status).toBe('active');
  });
});
