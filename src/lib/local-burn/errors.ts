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
  MALFORMED_DAS_RESPONSE: 'MALFORMED_DAS_RESPONSE',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export abstract class BurnRefusedError extends Error {
  abstract readonly code: ErrorCode;
}

export class NotAnNftError extends BurnRefusedError {
  readonly code = ErrorCode.NOT_AN_NFT;
  constructor() {
    super('That address is a fungible token, not an NFT. Kiln only burns NFTs.');
  }
}

export type UnbuiltKind =
  | 'cnft-v2'
  | 'print-edition'
  | 'core'
  | 'mpl-inscription'
  | 'libreplex-inscription';

const UNBUILT_KIND_NAMES: Record<UnbuiltKind, string> = {
  'cnft-v2': 'Bubblegum V2 compressed NFTs',
  'print-edition': 'Numbered print editions',
  core: 'Metaplex Core assets',
  'mpl-inscription': 'NFTs with a Metaplex Inscription',
  'libreplex-inscription': 'NFTs with a LibrePlex Inscription',
};

export class NotYetImplementedError extends BurnRefusedError {
  readonly code = ErrorCode.NOT_YET_IMPLEMENTED;
  constructor(readonly standard: UnbuiltKind) {
    super(`${UNBUILT_KIND_NAMES[standard]} can't be teleburned yet. Nothing was burned.`);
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
    super("The connected wallet doesn't hold this NFT. It may be in another wallet or listed.");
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

export class MalformedDasResponseError extends BurnRefusedError {
  readonly code = ErrorCode.MALFORMED_DAS_RESPONSE;
  constructor(readonly reason: string) {
    super('Solana returned incomplete data for this NFT. Nothing was burned. Please try again.');
  }
}
