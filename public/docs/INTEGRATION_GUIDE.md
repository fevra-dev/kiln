# Integration Guide

How to write and verify teleburns in your own product.

## Write a teleburn

A teleburn is one Solana transaction with two parts:

1. An instruction that burns the NFT.
2. An SPL Memo instruction containing `teleburn:<inscription_id>`.

Both must be in the **same transaction**. That is what ties the burn to the inscription: either both
happen or neither does.

```typescript
const INSCRIPTION_ID = /^[a-f0-9]{64}i[0-9]+$/;

export function teleburnMemo(inscriptionId: string): string {
  if (!INSCRIPTION_ID.test(inscriptionId)) throw new Error('Invalid inscription ID');
  return `teleburn:${inscriptionId}`;
}
```

Use the burn instruction that belongs to the NFT's standard. An SPL Token burn fails on programmable
NFTs, because their token accounts are frozen.

| Standard | Burn instruction | Kiln's implementation |
|---|---|---|
| Regular NFT | Token Metadata `burnV1` | `src/lib/local-burn/regular-burn.ts` |
| Programmable NFT | Token Metadata `burnV1` | `src/lib/local-burn/pnft-burn.ts` |
| Compressed NFT (Bubblegum V1) | Bubblegum `burn` with a fresh Merkle proof | `src/lib/local-burn/cnft-burn.ts` |
| Compressed NFT (Bubblegum V2) | Bubblegum `burnV2` with a fresh Merkle proof | `src/lib/local-burn/cnft-burn.ts` |
| Metaplex Core | Core `BurnV1` | `src/lib/local-burn/core-burn.ts` |
| Token-2022 (Wen New Standard only) | Token-2022 `BurnChecked`, then `CloseAccount` | `src/lib/local-burn/token-2022-burn.ts` |
| Numbered print | Token Metadata `burnV1`, naming the original | `src/lib/local-burn/print-burn.ts` |

Before asking anyone to sign:

- **Simulate** the exact transaction, and show the result.
- **Decode** it and show what it does. If a server built it, check in the browser that it burns the
  chosen NFT, carries the chosen inscription ID, and does nothing else. Kiln does this in
  `src/lib/burn-tx-check.ts`.
- **Look up the inscription** on Bitcoin. The burn cannot be undone if the ID was wrong.

## Verify a teleburn

**A memo by itself proves nothing.** Anyone can send a transaction that mentions someone else's NFT and
contains a teleburn memo. Accept a teleburn only when one transaction meets all of these:

1. The transaction succeeded.
2. It burned **the NFT in question**: a burn instruction for that mint, or a Bubblegum burn whose tree
   and leaf derive to that asset ID. For Bubblegum V2, the NFT's owner must have approved the burn: a
   collection can let somebody else burn its holders' NFTs.
3. The same transaction contains a valid `teleburn:` memo.
4. For NFTs with a mint account, the supply is now 0.

If you could not read the NFT's full history, report that you do not know. Do not report "not
teleburned".

Kiln's version is in `src/lib/burn-proof.ts` and `src/lib/verify-teleburn.ts`.

The memo does not prove that the burner owns the inscription, or that the two artworks match. See
section 6 of the [specification](/docs/TELEBURN_SPEC_v1.0.md).

## Keep your RPC key private

An RPC URL with an API key in it is a secret. In Next.js, any variable starting with `NEXT_PUBLIC_` is
copied into the JavaScript every visitor downloads. Keep the URL on your server and pass through only
the calls your page needs.

## Related

- [API Reference](/docs/API_REFERENCE.md)
- [Protocol Specification](/docs/TELEBURN_SPEC_v1.0.md)
- [Report an issue](https://github.com/fevra-dev/kiln/issues)
