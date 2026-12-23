import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { checkBurnTransaction } from '@/lib/burn-tx-check';
import { buildBurnMemoTransaction } from '@/lib/local-burn/build-burn-memo-tx';
import type { DasAsset } from '@/lib/local-burn/types';
import { MEMO_PROGRAM, TOKEN_METADATA_PROGRAM } from '@/lib/programs';
import { INSCRIPTION, RPC_URL, mainnet, mockRpc } from '../helpers';

jest.mock('@/lib/local-burn/cnft-proof', () => ({
  ...jest.requireActual('@/lib/local-burn/cnft-proof'),
  fetchTreeCanopyDepth: async () => 14,
}));

const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';
const OTHER = Keypair.generate().publicKey;

const ordinary = () => [null, null, null, { data: ['Bg==', 'base64'] }];

async function build(fixture: string, accountsAt: (addresses: string[]) => unknown[] = ordinary) {
  const asset = mainnet<DasAsset>(`asset-${fixture}`);
  mockRpc({
    getAsset: asset,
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
  ])('accepts and describes the real %s burn we build', async (fixture, label) => {
    const { tx, burn } = await build(fixture);
    const names = checkBurnTransaction(tx, burn).map((ix) => ix.instructionName);
    expect(names).toContain(label);
    expect(names).toContain(`teleburn:${INSCRIPTION}`);
  });

  it.each(['regular', 'cnft-v1'])('refuses a %s burn of a different NFT', async (fixture) => {
    const { tx, burn } = await build(fixture);
    expect(() => checkBurnTransaction(tx, { ...burn, mint: OTHER.toBase58() })).toThrow(
      /different NFT/,
    );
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

  it('refuses kinds that have no builder yet', async () => {
    for (const fixture of ['core', 'cnft-v2']) {
      const asset = mainnet<DasAsset>(`asset-${fixture}`);
      expect(await buildAs(asset, asset.ownership.owner)).toBe('NOT_YET_IMPLEMENTED');
    }
    const print = mainnet<DasAsset>('asset-print-edition');
    expect(await buildAs(print, print.ownership.owner, 'AQ==')).toBe('NOT_YET_IMPLEMENTED');
  });
});
