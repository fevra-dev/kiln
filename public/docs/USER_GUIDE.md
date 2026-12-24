# Kiln User Guide

**How to burn a Solana NFT and record the Bitcoin inscription that replaces it**

---

## What is Teleburn?

A teleburn destroys your Solana NFT and records, in the same transaction, which Bitcoin inscription replaces it. The inscription must already exist: Kiln does not create it. After a teleburn:
- Your Solana NFT is **permanently destroyed** (burned)
- The transaction that burned it names your inscription
- Anyone can check that, for good

**This is irreversible!** Make sure you want to do this before proceeding.

---

## Before You Start

You'll need:
1. A **Solana wallet** (like Phantom) with your NFT
2. A small amount of **SOL** for transaction fees (about 0.00001 SOL)
3. Your **Bitcoin Ordinals inscription ID** (looks like: `abc123...i0`)

### How to Find Your Inscription ID

1. Go to [ordinals.com](https://ordinals.com)
2. Find your inscription
3. Copy the full inscription ID from the URL (e.g., `7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0`)

---

## Don't Have an Inscription Yet?

If you haven't inscribed your art on Bitcoin Ordinals yet, we recommend using a self-custodial inscribing tool.

### Recommended: inscribe.dev by The Wizards of Ord

[**inscribe.dev**](https://inscribe.dev/) is a self-custodial inscription tool built by [The Wizards of Ord](https://wizards.art/) team. It's one of the most feature-rich and reliable tools available.

**Key Features:**
- **Self-custodial** - Your keys, your inscriptions
- **Batch inscriptions** - Inscribe multiple files at once
- **Metadata & traits** - Add on-chain attributes
- **Parent/child inscriptions** - Collection provenance
- **Rare sat support** - Inscribe on specific sats
- **Reinscriptions** - Update existing inscriptions

### Pro Tip: Use KILN Inscription Metadata Format

When inscribing on Bitcoin, we **highly recommend** using the KILN metadata format. This creates a **two-way on-chain link** between both blockchains:

**KILN Metadata Format (Standard):**
```json
{
  "p": "kiln",
  "op": "teleburn",
  "v": 1,
  "mint": "A4go8JM9uuy6vzbRzPwg8F5ZkCkgqct1htscMpSECMhw",
  "name": "Your NFT Name",
  "collection": "Your Collection"
}
```

**Why this matters:**
- Creates verifiable connection from **Bitcoin → Solana**
- Combined with Kiln teleburn memo, creates connection from **Solana → Bitcoin**
- **Two-way cryptographic proof** on both blockchains
- Anyone can verify the relationship from either chain
- Follows BRC-20 conventions for easy indexing

See the [Inscription Metadata Specification](/docs/INSCRIPTION_METADATA_SPEC.md) for complete details.

---

## The three steps

Go to [kiln.hot/teleburn](https://kiln.hot/teleburn). The browser's Back button takes you to the step before, and what you entered stays.

### 1. Choose

1. Connect your wallet. Kiln then lists the NFTs in it.
2. Pick the NFT. You can search by name, or paste an address. For most NFTs that is the mint address. For a compressed NFT it is the asset ID.
3. Enter the ID of the Bitcoin inscription that replaces it, including the `i0` at the end. Kiln looks it up on Bitcoin.

**Compare the address, not only the name and picture.** Anybody can send you an NFT with a copied name and picture. The list marks NFTs that share a name.

The list can miss some NFTs, and it can show some that Kiln refuses. You can always paste an address.

Pictures in the NFT list come from Helius, our data provider. It can see your IP address and which pictures you load.
The art of a Bitcoin inscription comes from Ordinals Wallet, which can see the same.

### 2. Review

Kiln builds the burn and tests it on Solana. Nothing is signed. You see:

- the full address of the NFT and the full ID of the inscription
- the network fee
- anything the burn cannot undo or that looks unusual, each with a box of its own to tick

The Burn button works once every box is ticked. If your wallet or your choice changes, Kiln tests again and the boxes are empty again.

### 3. Burn

1. Press **Burn this NFT**.
2. Your wallet opens and shows the transaction. Approve it there. **This is the last moment to stop.**
3. Kiln sends it and waits for Solana to confirm.

When Solana has confirmed it, Kiln says "Your NFT is burned." and links to the proof.

If Solana does not answer in time, Kiln says so and lets you check again. It does not offer a new burn until it is certain that the first one can no longer go through.

---

## How to check a teleburn

Anyone can check an NFT, without a wallet:

1. Go to [kiln.hot/verify](https://kiln.hot/verify).
2. Enter the NFT's address and press **Check**.

You can share the address of the result page. It opens with the same check.

| Answer | What it means |
|---|---|
| Teleburned to Bitcoin | One transaction burned the NFT and recorded the inscription |
| Teleburned, but a copy exists | As above, but at least one other copy exists on Solana now |
| Burned, but not teleburned | The NFT is gone, and no teleburn record was found |
| Not burned | The NFT still exists. If you burned it in the last few minutes, check again shortly |
| Could not tell | Kiln could not read the whole history. This is not a "no" |

For a teleburned NFT you also see the inscription, the transaction, the wallet that burned it, the time and the memo.

The answer is about that one address. Names and pictures can be copied, so compare the address.

---

## Frequently Asked Questions

### Is teleburn reversible?
**No.** Once your NFT is burned, it cannot be recovered. The Solana token is permanently destroyed.

### Do I need to own the Bitcoin inscription?
The teleburn protocol doesn't verify ownership of the Bitcoin inscription. However, for authenticity, you should only teleburn to inscriptions you own.

### How much does it cost?
Teleburn only costs Solana transaction fees, typically ~0.00001 SOL (less than $0.01).

### How long does it take?
Usually seconds. When Solana is busy it can take longer.

### What if my transaction fails?
If the transaction fails, your NFT is NOT burned. You can try again. Common issues:
- Insufficient SOL for fees
- Network congestion (try again in a few minutes)
- Invalid inscription ID

### Can I teleburn any NFT?
Kiln supports:
- Regular Solana NFTs
- Programmable NFTs (pNFTs)
- Compressed NFTs (Bubblegum V1 and V2). Frozen, listed and delegated ones are refused
- Numbered print editions. If your wallet also holds the original, a new print with the same number could be made later. Kiln shows this and asks you to confirm it
- Token-2022 NFTs made with the Wen New Standard
- NFTs issued by FTX. FTX kept the right to make more copies, so it could make the NFT again after the burn. Kiln shows this and asks you to confirm it
- Metaplex Core NFTs. Each one has a wallet of its own. If anything is in it, Kiln asks you to move it out first, because the burn would lock it away forever
- NFTs with a Metaplex or LibrePlex Inscription, such as SMB Gen2. The burn destroys the NFT, but the inscription data stays on Solana. Kiln shows this and asks you to confirm it

Kiln does NOT support:
- Fungible tokens (like USDC, SOL)
- Other Token-2022 NFTs. Many stand for money in a liquidity pool, and burning one would lose it
- Semi-fungible tokens (more than one copy). One inscription can't replace many copies
- Metaplex Core collections, and Core NFTs that are frozen or may need another program's approval to burn
- Programmable print editions (planned)

Kiln tells you before you sign anything.

### Where is the proof stored?
The teleburn proof (memo: `teleburn:<inscription_id>`) is stored **on the Solana blockchain** in the same transaction as the burn. It's permanent and publicly verifiable. The memo is ~78 bytes and uses a simple string format for easy parsing and indexing.

---

## Need Help?

- **Twitter**: [@fevra_](https://twitter.com/fevra_)
- **GitHub Issues**: [Report a bug](https://github.com/fevra-dev/kiln/issues)

---

*Last updated: December 24, 2026*  
*Protocol Version: 1.0*

