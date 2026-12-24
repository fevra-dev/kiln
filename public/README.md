# Kiln ঌ Teleburn Protocol

**Burn a Solana NFT, and record on Solana which Bitcoin inscription replaces it**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-black)](https://nextjs.org/)
[![License](https://img.shields.io/badge/License-MIT-green)](./LICENSE)

## What is Kiln?

Kiln is a **teleburn protocol** for Solana NFTs and Bitcoin Ordinals. The inscription must already exist. When you teleburn an NFT:

1. **Your Solana NFT is burned** (supply = 0)
2. **The same transaction names your Bitcoin inscription**, so the burn itself is the proof
3. **Nobody can undo it**

### Key Features

- **Single Transaction Burn** - Burn + memo in one atomic transaction
- **On-Chain Proof** - Simple `teleburn:<inscription_id>` memo format
- **Minimal Protocol** - ~78 bytes on-chain (vs 250+ bytes for JSON)
- **Multi-Standard Support** - Regular and programmable NFTs, numbered prints, compressed NFTs (cNFT) and Metaplex Core
- **Public Verification** - Anyone can verify a teleburn at `/verify`
- **Bidirectional Linkage** - Solana memo ↔ Bitcoin metadata

## Quick Start

### Live Site

Visit **[kiln.hot](https://kiln.hot)** to use the teleburn protocol.

### Local Development

```bash
# Clone repository
git clone <repo-url>
cd kiln

# Install dependencies
pnpm install

# Configure environment
cp .env.example .env.local
# Set SOLANA_RPC_URL to your Helius URL

# Run development server
pnpm dev
```

Visit `http://localhost:3000`

## How It Works

### The Teleburn Flow

1. **Choose** - Connect a wallet, pick the NFT, and enter the Bitcoin inscription ID
2. **Review** - Kiln builds the burn and tests it on Solana. You accept each thing it cannot undo
3. **Burn** - Your wallet signs, and Kiln waits until Solana confirms

### Kiln Memo Format (v1.0)

Every teleburn records a simple on-chain memo:

```
teleburn:6fb976ab49dcec017f1e201e84395983204ae1a7c2abf7ced0a85d692e442799i0
```

**Size:** ~78 bytes (vs ~250+ bytes for JSON format)

The Bitcoin inscription includes metadata linking back:

```json
{
  "p": "kiln",
  "op": "teleburn",
  "v": 1,
  "mint": "6ivMgojHapfvDKS7pFSwgCPzPvPPCT2y8Pv1zHfLqTBL"
}
```

### Verification

Anyone can verify a teleburn at `/verify`:

- Checks that the NFT is gone
- Finds the transaction that burned it **and** carried the teleburn memo (a memo alone is not proof)
- Links to the Bitcoin inscription

### Supported NFT Standards

Kiln detects the asset standard automatically (via Helius DAS) and routes to the correct burn path.
All standards produce the **same** `teleburn:` memo and are verified identically.

| Standard | Status | Burn mechanism |
|----------|--------|----------------|
| Regular NFT | Supported | Metaplex Token Metadata `burnV1` |
| Programmable NFT (pNFT) | Supported | Metaplex Token Metadata `burnV1` |
| NFT with a Metaplex or LibrePlex Inscription | Supported | Token Metadata `burnV1`. The inscription data stays on Solana, and you confirm that first |
| Compressed NFT (Bubblegum V1) | Supported | Bubblegum `burn` + Merkle proof (owner-only) |
| Compressed NFT (Bubblegum V2) | Supported | Bubblegum `burnV2` + Merkle proof (owner-only) |
| Numbered print edition | Supported | Token Metadata `burnV1`. If you also hold the original, the print's number could be used again, and you confirm that first |
| Metaplex Core | Supported | Core `BurnV1` (owner-only, see below) |
| Token-2022 NFT made with the Wen New Standard | Supported | Token-2022 `BurnChecked`, then `CloseAccount` (the rent goes back to you) |
| NFT issued by FTX | Supported | Token Metadata `burnV1`. FTX kept the right to mint, so it could make the NFT again, and you confirm that first |
| Any other Token-2022 NFT | Refused | Many stand for money in a liquidity pool, and burning one would lose it |
| Programmable print editions | Planned | — |

Kiln refuses the planned types with a clear message before anything is signed.

It also refuses a Metaplex Core asset that:

- is frozen, unless its owner holds the permanent burn right
- may need another program's approval to burn
- still has SOL, tokens or NFTs in the asset's own wallet, because the burn would lock them away forever

## Project Structure

```
/src
  /app
    /api
      /tx/simulate           # Build, decode and simulate a burn
      /tx/burn-memo          # Build the unsigned burn + memo transaction
      /verify                # Teleburn lookup for one NFT
      /history               # Teleburns made by one wallet
      /nfts                  # The NFTs a wallet holds, to choose from
      /rpc                   # The browser's only path to Solana (two methods)
      /inscription/preflight # Bitcoin inscription lookup
    /teleburn /verify /history /docs

  /components                # The three steps, the kiln, wallet and shared parts

  /lib
    /local-burn              # Asset detection and one burn builder per standard
    /inscription-preflight   # Bitcoin indexers
    teleburn.ts              # Memo build/parse
    review-gate.ts           # What must be true before Review may burn
    send-burn.ts             # Sign, send and confirm one burn
    burn-tx-check.ts         # What a burn transaction may contain; run again in the browser
    burn-proof.ts            # What counts as proof of a teleburn
    api-guard.ts             # Origin check, rate limit, shutdown switch, error responses
    server-rpc.ts            # Server-only RPC access
```

## Security

### Safety Philosophy

- **Decode** - Show human-readable transaction details
- **Simulate** - Test on-chain before broadcasting
- **Disclose** - Full transparency before signature
- **Confirm** - Explicit user consent required

### What We NEVER Do

- Store or handle private keys
- Auto-sign transactions
- Skip verification steps
- Hide transaction details

## Tech Stack

**Frontend:**
- Next.js 15 (App Router)
- React 18 + TypeScript
- Tailwind CSS
- @solana/wallet-adapter-react

**Backend:**
- Next.js API Routes
- @solana/web3.js
- @metaplex-foundation/umi
- @metaplex-foundation/mpl-token-metadata
- @metaplex-foundation/mpl-bubblegum (compressed NFTs)

## Documentation

- [Teleburn Protocol Spec v1.0](./public/docs/TELEBURN_SPEC_v1.0.md) - Technical specification
- [API Reference](./public/docs/API_REFERENCE.md) - API endpoints
- [Integration Guide](./public/docs/INTEGRATION_GUIDE.md) - Developer integration

## Environment Variables

```bash
# Required. Server only: a NEXT_PUBLIC_ variable is sent to every visitor.
SOLANA_RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY

# Optional. "true" takes every API route offline.
EMERGENCY_SHUTDOWN=false
```

## Security

### Reporting Vulnerabilities

If you discover a security vulnerability, please email: **fev.dev@proton.me**

**DO NOT** open a public GitHub issue.

## Support

- **Documentation**: [/docs](./docs)
- **Issues**: [GitHub Issues](https://github.com/fevra-dev/kiln/issues)
- **Twitter**: [@fevra_](https://twitter.com/fevra_)

## License

MIT License - See [LICENSE](./LICENSE)

---

**Built for the Solana and Bitcoin communities**

*Last updated: December 24, 2026*  
*Version: 1.0*
