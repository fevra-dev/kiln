/** Refusals from asset detection and burn building. Messages are shown to users as written. */

export const ErrorCode = {
  NOT_AN_NFT: 'NOT_AN_NFT',
  NOT_YET_IMPLEMENTED: 'NOT_YET_IMPLEMENTED',
  UNSUPPORTED_STANDARD: 'UNSUPPORTED_STANDARD',
  ASSET_NOT_FOUND: 'ASSET_NOT_FOUND',
  ALREADY_BURNED: 'ALREADY_BURNED',
  NOT_OWNER: 'NOT_OWNER',
  CNFT_TOO_DEEP: 'CNFT_TOO_DEEP',
  CNFT_DELEGATED: 'CNFT_DELEGATED',
  ASSET_FROZEN: 'ASSET_FROZEN',
  ORIGINAL_NOT_FOUND: 'ORIGINAL_NOT_FOUND',
  ASSET_WALLET_NOT_EMPTY: 'ASSET_WALLET_NOT_EMPTY',
  BURN_NEEDS_APPROVAL: 'BURN_NEEDS_APPROVAL',
  TOKEN_2022_NOT_ALLOWED: 'TOKEN_2022_NOT_ALLOWED',
  MALFORMED_DAS_RESPONSE: 'MALFORMED_DAS_RESPONSE',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export abstract class BurnRefusedError extends Error {
  abstract readonly code: ErrorCode;
}

export class NotAnNftError extends BurnRefusedError {
  readonly code = ErrorCode.NOT_AN_NFT;
  constructor(
    actual:
      | 'a fungible token'
      | 'a Metaplex Core collection'
      | 'a Wen New Standard collection' = 'a fungible token',
  ) {
    super(`That address is ${actual}, not an NFT. Kiln only burns NFTs.`);
  }
}

export class ManyCopiesError extends BurnRefusedError {
  readonly code = ErrorCode.NOT_AN_NFT;
  constructor() {
    super("This token has more than one copy, so one inscription can't replace it.");
  }
}

export class NotYetImplementedError extends BurnRefusedError {
  readonly code = ErrorCode.NOT_YET_IMPLEMENTED;
  constructor() {
    super("Programmable print editions can't be teleburned yet. Nothing was burned.");
  }
}

export class UnsupportedStandardError extends BurnRefusedError {
  readonly code = ErrorCode.UNSUPPORTED_STANDARD;
  constructor() {
    super("Kiln doesn't recognize this kind of asset, so it won't build a burn for it.");
  }
}

export class AssetNotFoundError extends BurnRefusedError {
  readonly code = ErrorCode.ASSET_NOT_FOUND;
  constructor() {
    super('No NFT was found at that address. Check it and try again.');
  }
}

export class AlreadyBurnedError extends BurnRefusedError {
  readonly code = ErrorCode.ALREADY_BURNED;
  constructor() {
    super('This NFT has already been burned.');
  }
}

export class NotOwnerError extends BurnRefusedError {
  readonly code = ErrorCode.NOT_OWNER;
  constructor() {
    super(
      "The connected wallet doesn't hold this NFT. It may be in another wallet, listed, or in an unusual token account.",
    );
  }
}

export class CnftTooDeepError extends BurnRefusedError {
  readonly code = ErrorCode.CNFT_TOO_DEEP;
  constructor() {
    super("This compressed NFT's proof is too large to burn in one transaction.");
  }
}

export class CnftDelegatedError extends BurnRefusedError {
  readonly code = ErrorCode.CNFT_DELEGATED;
  constructor() {
    super('This compressed NFT is delegated, usually because it is listed. Remove that first.');
  }
}

export class OriginalNotFoundError extends BurnRefusedError {
  readonly code = ErrorCode.ORIGINAL_NOT_FOUND;
  constructor() {
    super(
      "This is a numbered print, and Kiln couldn't find the original NFT it was printed from. It may have been burned. " +
        "Solana needs the original to burn a print, so Kiln can't build this burn.",
    );
  }
}

export class AssetFrozenError extends BurnRefusedError {
  readonly code = ErrorCode.ASSET_FROZEN;
  constructor() {
    super(
      "This NFT is frozen, so it can't be burned. If it is staked or listed, end that first. " +
        'Some creators freeze an NFT permanently.',
    );
  }
}

export class AssetWalletNotEmptyError extends BurnRefusedError {
  readonly code = ErrorCode.ASSET_WALLET_NOT_EMPTY;
  constructor(wallet: string) {
    super(
      `This NFT has a wallet of its own (${wallet}) and something is still in it. ` +
        'Move it out first, or the burn would lock it away forever.',
    );
  }
}

export class BurnNeedsApprovalError extends BurnRefusedError {
  readonly code = ErrorCode.BURN_NEEDS_APPROVAL;
  constructor() {
    super("This NFT may need another program's approval to burn, which Kiln can't get yet.");
  }
}

export class Token2022NotAllowedError extends BurnRefusedError {
  readonly code = ErrorCode.TOKEN_2022_NOT_ALLOWED;
  constructor() {
    super(
      'Kiln only burns Token-2022 NFTs made with the Wen New Standard. Many others stand for money in a ' +
        'liquidity pool, and burning one would lose that money.',
    );
  }
}

export class MalformedDasResponseError extends BurnRefusedError {
  readonly code = ErrorCode.MALFORMED_DAS_RESPONSE;
  constructor(readonly reason: string) {
    super('Solana returned incomplete data for this NFT. Nothing was burned. Please try again.');
  }
}
