/**
 * Decodes a burn transaction and refuses anything that is not exactly the burn the user asked for.
 * Runs in the dry run and again in the browser, immediately before the wallet is asked to sign.
 */

import { VersionedTransaction } from '@solana/web3.js';
import {
  BUBBLEGUM_PROGRAM,
  COMPUTE_BUDGET_PROGRAM,
  MEMO_PROGRAM,
  TOKEN_METADATA_PROGRAM,
  burnedCnft,
} from './programs';
import { buildTeleburnMemo } from './teleburn';

export interface ExpectedBurn {
  /** Mint address, or asset id for a compressed NFT. */
  mint: string;
  owner: string;
  inscriptionId: string;
}

export interface DescribedInstruction {
  programName: string;
  instructionName: string;
}

export class UnexpectedTransactionError extends Error {
  constructor(reason: string) {
    super(`This transaction is not the burn you asked for: ${reason}. Nothing was signed.`);
  }
}

const SET_COMPUTE_UNIT_LIMIT = 2;
const SET_COMPUTE_UNIT_PRICE = 3;
const MAX_COMPUTE_UNIT_PRICE = 1_000_000n;
/** Token Metadata `burnV1`: discriminator 41, version 0, then the amount as a little-endian u64. */
const BURN_ONE_TOKEN = [41, 0, 1, 0, 0, 0, 0, 0, 0, 0].join();
const TOKEN_METADATA_BURN_MINT_ACCOUNT = 4;

export function checkBurnTransaction(
  tx: VersionedTransaction,
  expected: ExpectedBurn,
): DescribedInstruction[] {
  const { message } = tx;
  const refuse = (reason: string): never => {
    throw new UnexpectedTransactionError(reason);
  };

  if (message.addressTableLookups.length > 0) refuse('it uses address lookup tables');
  const keys = message.staticAccountKeys.map((key) => key.toBase58());
  if (keys[0] !== expected.owner) refuse('another wallet pays for it');
  if (message.header.numRequiredSignatures !== 1) refuse('it needs another signature');

  let burns = 0;
  let memos = 0;
  const described = message.compiledInstructions.map((ix): DescribedInstruction => {
    const program = keys[ix.programIdIndex];
    const accounts = ix.accountKeyIndexes.map((index) => keys[index] ?? '');
    const data = Uint8Array.from(ix.data);

    switch (program) {
      case COMPUTE_BUDGET_PROGRAM.toBase58():
        return describeComputeBudget(data, refuse);

      case TOKEN_METADATA_PROGRAM.toBase58():
        if (data.join() !== BURN_ONE_TOKEN) refuse('it does not burn exactly one token');
        if (accounts[TOKEN_METADATA_BURN_MINT_ACCOUNT] !== expected.mint) {
          refuse('it burns a different NFT');
        }
        burns++;
        return { programName: 'Metaplex Token Metadata', instructionName: 'Burn NFT' };

      case BUBBLEGUM_PROGRAM.toBase58():
        if (burnedCnft(data, accounts) !== expected.mint) refuse('it burns a different NFT');
        burns++;
        return { programName: 'Metaplex Bubblegum', instructionName: 'Burn compressed NFT' };

      case MEMO_PROGRAM.toBase58(): {
        const memo = new TextDecoder().decode(data);
        if (memo !== buildTeleburnMemo(expected.inscriptionId)) refuse('its memo is different');
        memos++;
        return { programName: 'SPL Memo', instructionName: memo };
      }

      default:
        return refuse(`it calls an unexpected program (${program})`);
    }
  });

  if (burns !== 1) refuse(`it contains ${burns} burns`);
  if (memos !== 1) refuse(`it contains ${memos} teleburn memos`);
  return described;
}

function describeComputeBudget(
  data: Uint8Array,
  refuse: (reason: string) => never,
): DescribedInstruction {
  const programName = 'Compute Budget';
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data[0] === SET_COMPUTE_UNIT_LIMIT && data.length === 5) {
    const units = view.getUint32(1, true).toLocaleString('en-US');
    return { programName, instructionName: `Limit compute to ${units} units` };
  }
  if (data[0] === SET_COMPUTE_UNIT_PRICE && data.length === 9) {
    const price = view.getBigUint64(1, true);
    if (price > MAX_COMPUTE_UNIT_PRICE) refuse('its priority fee is too high');
    return { programName, instructionName: `Priority fee ${price} micro-lamports per unit` };
  }
  return refuse('it has an unknown compute budget instruction');
}
