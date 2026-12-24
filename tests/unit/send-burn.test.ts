import { Connection, SendTransactionError, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import { NextRequest } from 'next/server';
import { POST as rpcRoute } from '@/app/api/rpc/route';
import { buildBurnMemoTransaction } from '@/lib/local-burn/build-burn-memo-tx';
import type { BuiltBurnTx, DasAsset } from '@/lib/local-burn/types';
import { readPendingBurn, savePendingBurn } from '@/lib/pending-burn';
import { onBack, once, sendBurn } from '@/lib/send-burn';
import { INSCRIPTION, mainnet, mockRpc, RPC_URL, stubSessionStorage } from '../helpers';

const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';
const OTHER_WALLET = '4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T';
const OTHER_INSCRIPTION = INSCRIPTION.replace(/i0$/, 'i1');
const SIGNATURE_BYTES = new Uint8Array(64).fill(7);
const SIGNATURE = bs58.encode(SIGNATURE_BYTES);
const ACCEPTED = { solanaInscriptions: [], reprintableNumber: null, reissuableBy: null };
const LANDED = { err: null, confirmationStatus: 'confirmed' };
const REJECTED = { err: { InstructionError: [2, 'Odd'] }, confirmationStatus: 'confirmed' };

const refusal = (transactionMessage: string) =>
  new SendTransactionError({ action: 'send', signature: '', transactionMessage });

/** Builds a real burn with the code that ships, for the NFT and inscription given. */
async function serverBuilds(fixture = 'regular', inscriptionId = INSCRIPTION) {
  const asset = mainnet<DasAsset>(`asset-${fixture}`);
  mockRpc({
    getAsset: asset,
    getMultipleAccounts: { value: [null, null, null, { data: ['Bg==', 'base64'] }] },
    getLatestBlockhash: {
      context: { slot: 1 },
      value: { blockhash: BLOCKHASH, lastValidBlockHeight: 1 },
    },
  });
  const burn = { mint: asset.id, owner: asset.ownership.owner, inscriptionId };
  return { burn, built: await buildBurnMemoTransaction({ ...burn, rpcUrl: RPC_URL }) };
}

const serverAnswers = (body: unknown, status = 200) => {
  global.fetch = jest.fn(async () => new Response(JSON.stringify(body), { status }));
};

async function setUp({ status = LANDED as unknown } = {}) {
  const { burn, built } = await serverBuilds();
  serverAnswers(built);
  const connection = {
    sendRawTransaction: jest.fn(async (): Promise<string> => SIGNATURE),
    getSignatureStatuses: jest.fn(async () => ({ context: { slot: 1 }, value: [status] })),
  };
  const signTransaction = jest.fn(async (tx: VersionedTransaction) => {
    tx.signatures[0] = SIGNATURE_BYTES;
    return tx;
  });
  const args = {
    burn,
    name: 'Mad Lads #1',
    accepted: ACCEPTED,
    currentWallet: jest.fn((): string | null => burn.owner),
    isOpen: jest.fn(() => true),
    signTransaction,
    connection: connection as unknown as Parameters<typeof sendBurn>[0]['connection'],
    onSent: jest.fn(),
  };
  return { args, built, connection, signTransaction };
}

beforeEach(stubSessionStorage);

describe('sendBurn', () => {
  it('signs and sends the burn, then reports what the chain says', async () => {
    const { args, connection, signTransaction } = await setUp();
    expect(await sendBurn(args)).toEqual({ status: 'confirmed', signature: SIGNATURE });
    expect(signTransaction).toHaveBeenCalledTimes(1);
    expect(connection.sendRawTransaction).toHaveBeenCalledTimes(1);
    expect(args.onSent).toHaveBeenCalledWith(SIGNATURE);
    expect(readPendingBurn()).toBeNull();
  });

  describe('never asks the wallet to sign', () => {
    it('a burn of another NFT', async () => {
      const { args, signTransaction } = await setUp();
      const { burn, built } = await serverBuilds('pnft');
      serverAnswers(built);
      args.burn = { ...args.burn, owner: burn.owner };
      args.currentWallet.mockReturnValue(burn.owner);
      expect(await sendBurn(args)).toEqual({
        status: 'not-sent',
        reason: expect.stringContaining('different NFT'),
      });
      expect(signTransaction).not.toHaveBeenCalled();
    });

    it('a burn with another memo', async () => {
      const { args, signTransaction } = await setUp();
      serverAnswers((await serverBuilds('regular', OTHER_INSCRIPTION)).built);
      expect(await sendBurn(args)).toEqual({
        status: 'not-sent',
        reason: expect.stringContaining('memo is different'),
      });
      expect(signTransaction).not.toHaveBeenCalled();
    });

    it('a burn with a warning the user did not accept', async () => {
      const { args, built, signTransaction } = await setUp();
      serverAnswers({ ...built, reissuableBy: OTHER_WALLET } satisfies BuiltBurnTx);
      expect(await sendBurn(args)).toEqual({
        status: 'not-sent',
        reason: expect.stringContaining('changed since the preview'),
      });
      expect(signTransaction).not.toHaveBeenCalled();
    });

    it.each([OTHER_WALLET, null])('when the wallet is already %p', async (wallet) => {
      const { args, signTransaction } = await setUp();
      args.currentWallet.mockReturnValue(wallet);
      expect(await sendBurn(args)).toEqual({ status: 'wallet-changed' });
      expect(global.fetch).not.toHaveBeenCalled();
      expect(signTransaction).not.toHaveBeenCalled();
    });

    it('when the wallet changes while the server builds', async () => {
      const { args, signTransaction } = await setUp();
      args.currentWallet.mockReturnValueOnce(args.burn.owner).mockReturnValue(OTHER_WALLET);
      expect(await sendBurn(args)).toEqual({ status: 'wallet-changed' });
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(signTransaction).not.toHaveBeenCalled();
    });

    it('when the page was left while the server builds', async () => {
      const { args, signTransaction } = await setUp();
      args.isOpen.mockReturnValue(false);
      expect(await sendBurn(args)).toMatchObject({ status: 'not-sent' });
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(signTransaction).not.toHaveBeenCalled();
    });

    it('when the server refuses, and gives its reason', async () => {
      const { args, signTransaction } = await setUp();
      serverAnswers({ error: 'This NFT is frozen.' }, 422);
      expect(await sendBurn(args)).toEqual({ status: 'not-sent', reason: 'This NFT is frozen.' });
      expect(signTransaction).not.toHaveBeenCalled();
    });
  });

  it('sends nothing when the user refuses in the wallet', async () => {
    const { args, connection, signTransaction } = await setUp();
    signTransaction.mockRejectedValue(new Error('User rejected the request.'));
    expect(await sendBurn(args)).toEqual({
      status: 'not-sent',
      reason: 'User rejected the request.',
    });
    expect(connection.sendRawTransaction).not.toHaveBeenCalled();
    expect(args.onSent).not.toHaveBeenCalled();
    expect(readPendingBurn()).toBeNull();
  });

  it('sends nothing when the user approves after leaving the page', async () => {
    const { args, connection, signTransaction } = await setUp();
    signTransaction.mockImplementation(async (tx) => {
      args.isOpen.mockReturnValue(false);
      tx.signatures[0] = SIGNATURE_BYTES;
      return tx;
    });
    expect(await sendBurn(args)).toMatchObject({ status: 'not-sent' });
    expect(connection.sendRawTransaction).not.toHaveBeenCalled();
    expect(readPendingBurn()).toBeNull();
  });

  it('leaves the record of another burn alone', async () => {
    const { args, connection } = await setUp();
    const other = {
      signature: bs58.encode(new Uint8Array(64).fill(8)),
      mint: args.burn.mint,
      inscriptionId: OTHER_INSCRIPTION,
      name: null,
      sentAt: 1,
    };
    connection.getSignatureStatuses.mockImplementation(async () => {
      savePendingBurn(other);
      return { context: { slot: 1 }, value: [LANDED] };
    });
    expect(await sendBurn(args)).toEqual({ status: 'confirmed', signature: SIGNATURE });
    expect(readPendingBurn()).toEqual(other);
  });

  it('has already remembered the burn when it is sent', async () => {
    const { args, connection } = await setUp();
    let remembered: unknown;
    connection.sendRawTransaction.mockImplementation(async () => {
      remembered = readPendingBurn();
      return SIGNATURE;
    });
    await sendBurn(args);
    expect(remembered).toEqual({
      signature: SIGNATURE,
      mint: args.burn.mint,
      inscriptionId: INSCRIPTION,
      name: 'Mad Lads #1',
      sentAt: expect.any(Number),
    });
  });

  it("reports a refusal by Solana as not sent, in Solana's words only", async () => {
    const { args, connection } = await setUp();
    connection.sendRawTransaction.mockRejectedValue(
      refusal('Transaction simulation failed: Blockhash not found'),
    );
    expect(await sendBurn(args)).toEqual({
      status: 'not-sent',
      reason: 'Transaction simulation failed: Blockhash not found',
    });
    expect(connection.getSignatureStatuses).not.toHaveBeenCalled();
    expect(args.onSent).not.toHaveBeenCalled();
    expect(readPendingBurn()).toBeNull();
  });

  it('reports a refusal by Kiln itself as not sent, although web3.js words the error', async () => {
    const { args } = await setUp();
    const address = 'http://localhost/api/rpc';
    args.connection = new Connection(address, {
      fetch: async (_url, init) =>
        rpcRoute(new NextRequest(address, { method: 'POST', body: String(init?.body) })),
    });
    process.env['EMERGENCY_SHUTDOWN'] = 'true';
    try {
      expect(await sendBurn(args)).toEqual({
        status: 'not-sent',
        reason: 'Teleburn is offline for maintenance. Nothing was burned. Please try again later.',
      });
    } finally {
      delete process.env['EMERGENCY_SHUTDOWN'];
    }
    expect(args.onSent).not.toHaveBeenCalled();
    expect(readPendingBurn()).toBeNull();
  });

  it.each([
    [
      'the rate limit',
      new Error(
        '429 Too Many Requests: {"error":"Too many requests. Try again in 9s.","errorCode":"RATE_LIMITED"}',
      ),
      'Too many requests. Try again in 9s.',
    ],
    [
      'a wrong signature',
      refusal('Transaction signature verification failure'),
      'Transaction signature verification failure',
    ],
  ])('reports %s as not sent', async (_label, error, reason) => {
    const { args, connection } = await setUp();
    connection.sendRawTransaction.mockRejectedValue(error);
    expect(await sendBurn(args)).toEqual({ status: 'not-sent', reason });
    expect(readPendingBurn()).toBeNull();
  });

  it.each([
    [
      'a server that could not reach Solana',
      new Error('503 Service Unavailable: {"error":"No answer","errorCode":"RPC_UNAVAILABLE"}'),
    ],
    ['an error page', new Error('502 Bad Gateway: <html>{oops}</html>')],
    [
      'already processed',
      refusal('Transaction simulation failed: This transaction has already been processed'),
    ],
    ['an unclear answer from the server', refusal('Internal error')],
    ['a server that gave up waiting', refusal('Request timed out')],
    ['a lost connection', new TypeError('Failed to fetch')],
  ])('asks the chain after %s, because the burn may have landed', async (_label, error) => {
    const { args, connection } = await setUp();
    connection.sendRawTransaction.mockRejectedValue(error);
    expect(await sendBurn(args)).toEqual({ status: 'confirmed', signature: SIGNATURE });
    expect(args.onSent).toHaveBeenCalledWith(SIGNATURE);
  });

  it('forgets a burn that failed on chain', async () => {
    const { args } = await setUp({ status: REJECTED });
    expect(await sendBurn(args)).toEqual({ status: 'failed', signature: SIGNATURE });
    expect(readPendingBurn()).toBeNull();
  });

  it('keeps remembering a burn that got no answer', async () => {
    const { args } = await setUp({ status: null });
    jest.useFakeTimers();
    try {
      const outcome = sendBurn(args);
      await jest.advanceTimersByTimeAsync(120_000);
      expect(await outcome).toEqual({ status: 'unanswered', signature: SIGNATURE });
    } finally {
      jest.useRealTimers();
    }
    expect(readPendingBurn()).toMatchObject({ signature: SIGNATURE });
  });
});

describe('once', () => {
  it('asks the wallet once, however often Burn is pressed before the answer', async () => {
    const { args, signTransaction } = await setUp();
    const send = once(sendBurn);
    const first = send(args);
    expect(send(args)).toBeNull();
    expect(await first).toEqual({ status: 'confirmed', signature: SIGNATURE });
    expect(send(args)).not.toBeNull();
    expect(signTransaction).toHaveBeenCalledTimes(1);
  });

  it('can be used again after a failure', async () => {
    const fail = once(() => Promise.reject(new Error('no')));
    await expect(fail()).rejects.toThrow('no');
    await expect(fail()).rejects.toThrow('no');
  });
});

it.each([
  ['waiting', 'stay'],
  ['sending', 'stay'],
  ['unanswered', 'stay'],
  ['not-sent', 'review'],
  ['wallet-changed', 'review'],
  ['failed', 'review'],
  ['confirmed', 'restart'],
] as const)('Back while %s: %s', (view, where) => expect(onBack(view)).toBe(where));
