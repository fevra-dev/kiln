import type { PublicKey } from '@solana/web3.js';
import type { SolanaInscription } from './solana-inscriptions';

/** Every Solana asset standard kiln recognizes, whether or not it can burn it yet. */
export type NftKind =
  | { kind: 'regular'; mint: PublicKey; solanaInscriptions: SolanaInscription[] }
  | { kind: 'pnft'; mint: PublicKey; solanaInscriptions: SolanaInscription[] }
  | {
      kind: 'cnft';
      assetId: PublicKey;
      tree: PublicKey;
      /** Zero-based; Bubblegum's burn takes it as both nonce and index. */
      leafIndex: number;
      /** 32 bytes, already decoded from the base58 that DAS returns. */
      dataHash: Uint8Array;
      creatorHash: Uint8Array;
      /** Present when the NFT is in a Bubblegum V2 tree, whose leaves commit to more. */
      v2: { collection: PublicKey | null; assetDataHash: Uint8Array; flags: number } | null;
    }
  | {
      kind: 'print-edition';
      mint: PublicKey;
      solanaInscriptions: SolanaInscription[];
      programmable: boolean;
      number: bigint;
      /** The edition account of the NFT this was printed from. Not a mint. */
      originalEdition: string;
    }
  | { kind: 'core'; assetId: PublicKey; collection: PublicKey | null }
  | { kind: 'token-2022'; mint: PublicKey }
  | { kind: 'ftx'; mint: PublicKey }
  | { kind: 'unknown'; daInterface: string; identifier: string };

/** A Core plugin that lives outside the Core program. */
export interface CoreExternalPlugin {
  type?: string;
  /** For each event, what the plugin may do to it. */
  lifecycle_checks?: Record<string, string[] | undefined> | null;
}

interface CorePlugin {
  data?: { frozen?: boolean };
  authority?: { type: string; address: string | null };
}

export type CorePlugins = Partial<
  Record<'freeze_delegate' | 'permanent_freeze_delegate' | 'permanent_burn_delegate', CorePlugin>
>;

/** The parts of a DAS `getAsset` response the burn path reads. */
export interface DasAsset {
  id: string;
  interface: string;
  burnt?: boolean;
  ownership: {
    owner: string;
    delegate: string | null;
    ownership_model: 'single' | 'token';
  };
  content: {
    metadata: { name?: string; description?: string };
    files?: Array<{ uri: string; mime?: string /** Helius's copy. */; cdn_uri?: string }>;
    json_uri?: string;
  };
  /** Absent for compressed and Core assets. */
  token_info?: { supply?: number; decimals?: number; token_program?: string };
  /** The update authority, for a Core asset. */
  authorities?: Array<{ address: string }>;
  /** Core assets and collections only. */
  plugins?: CorePlugins;
  external_plugins?: CoreExternalPlugin[];
  grouping?: Array<{ group_key: string; group_value: string }>;
  compression?: {
    compressed: boolean;
    tree?: string;
    leaf_id?: number;
    data_hash?: string;
    creator_hash?: string;
    /** Bubblegum V2 only. */
    asset_data_hash?: string;
    flags?: number;
    asset_hash?: string;
    seq?: number;
  };
}

export interface BuiltBurnTx {
  /** Base64 of an unsigned VersionedTransaction. */
  transaction: string;
  nftKind: NftKind['kind'];
  /** The NFT's on-chain name, cleaned for display. Anyone can choose a name: never trust it. */
  nftName: string | null;
  /** Helius's copy of its picture. Anyone can choose a picture too. */
  nftPicture: string | null;
  /** Data this burn leaves on Solana. The user must accept it before signing. */
  solanaInscriptions: SolanaInscription[];
  /** This print's number, if the burn lets the user print it again. The user must accept that too. */
  reprintableNumber: string | null;
  /** Who could mint this NFT again after the burn. The user must accept that too. */
  reissuableBy: string | null;
}
