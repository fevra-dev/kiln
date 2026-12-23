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
    }
  | { kind: 'cnft-v2'; assetId: PublicKey }
  | { kind: 'print-edition'; mint: PublicKey }
  | { kind: 'core'; assetId: PublicKey }
  | { kind: 'unknown'; daInterface: string; identifier: string };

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
    files?: Array<{ uri: string; mime?: string }>;
    json_uri?: string;
  };
  /** Absent for compressed and Core assets. */
  token_info?: { supply?: number; decimals?: number };
  grouping?: Array<{ group_key: string; group_value: string }>;
  compression?: {
    compressed: boolean;
    tree?: string;
    leaf_id?: number;
    data_hash?: string;
    creator_hash?: string;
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
  /** Data this burn leaves on Solana. The user must accept it before signing. */
  solanaInscriptions: SolanaInscription[];
}
