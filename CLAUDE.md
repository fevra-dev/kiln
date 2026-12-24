# kiln — project instructions

**Kiln is a teleburn protocol: it permanently migrates a Solana NFT to a Bitcoin Ordinals
inscription, leaving on-chain proof of the migration.** Burning the Solana asset and writing the
proof memo happen in **one atomic transaction**. There is **no on-chain program** — everything is
client-side transaction building (Next.js API routes + Umi/web3.js) verified against Helius DAS.
The user connects a wallet and signs; Kiln never touches private keys.

## Protocol (v1.0 — canonical)

- **Memo format:** `teleburn:<inscription_id>` — a single SPL-Memo string, ~78 bytes.
  `inscription_id` = 64 hex chars + `i` + index (e.g. `abc…799i0`). Built/parsed in `src/lib/teleburn.ts`.
- **Atomicity:** memo instruction rides in the *same* transaction as the burn, so the tx signature
  *is* the proof and blockTime/slot *is* the timestamp. No separate seal/retire steps.
- **Legacy (parse-only, do not emit):** v0.1.x JSON seal/retire memos and the `kiln:` prefix are
  still *parsed* for back-compat (`parseAnyTeleburnMemo`), but v1.0 only ever *writes* `teleburn:`.
  The old JSON "Standard" (SHA-256 derived off-curve owner, domain-separation salt, temporal
  anchoring) is **removed from the write path** — see the header of `teleburn.ts`.

## Architecture — the burn path

`BurnPage` (`src/components/burn/`) has three steps. **Choose:** `/api/nfts` lists the wallet's NFTs, `/api/nft` names a pasted one. **Review:** `/api/tx/simulate` tests the burn.
**Burn:** `/api/tx/burn-memo` → wallet signs → `/api/rpc` sends.

`src/lib/review-gate.ts` alone decides whether Review may burn, and `src/lib/send-burn.ts` alone signs, sends and confirms. Put a new safeguard there, not in
a screen.

Both tx routes call `buildBurnMemoTransaction` (`src/lib/local-burn/build-burn-memo-tx.ts`):

1. `detectAssetKind` (`detect.ts`) — DAS `getAsset` plus on-chain checks, returns an `NftKind` union.
   **No caching**, because asset state changes. DAS labels are not trusted alone: real USDC is labelled `Custom`,
   and a burned pNFT still says `burnt: false`.
2. An exhaustive `switch` picks one builder per standard. Each returns the whole Umi transaction.
3. `checkBurnTransaction` (`src/lib/burn-tx-check.ts`) allows only compute budget, one burn of the chosen NFT and
   the exact memo. **It runs again in the browser just before signing**, so a bad server cannot swap the transaction.

| kind | status | burn path |
|---|---|---|
| `regular`, `pnft` | ✅ | Token Metadata `burnV1` |
| `cnft` (Bubblegum V1, V2) | ✅ | Bubblegum `burn` or `burnV2` + fresh DAS proof, canopy sliced off, ≤ 1232 B, owner only |
| `core` | ✅ | Core `BurnV1`, built by hand in `core-burn.ts`; owner only |
| `print-edition` | ✅ | Token Metadata `burnV1` that also names the original (`print-burn.ts`); programmable prints are refused |
| `token-2022` (Wen New Standard only) | ✅ | Token-2022 `BurnChecked` + `CloseAccount` (`token-2022-burn.ts`) |
| `ftx` (FTX-issued) | ✅ | Token Metadata `burnV1` as `FungibleAsset` (`ftx-burn.ts`) |
| `unknown` | ⛔ `UnsupportedStandardError` | — |

**Solana inscriptions** (Metaplex, LibrePlex) are not a kind. A `regular` or `pnft` may carry them, and it burns the
normal way. The holder cannot close them, so they stay on chain: `solana-inscriptions.ts` finds them, and Review
will not continue until the user accepts that. It says "locked" only when the account proves nobody has authority.

**Print editions** store only their original's edition address, not its mint. `findOriginal` reads the print's own oldest
transactions, which strangers cannot push out of view, and accepts a mint only if its edition address matches. If one
wallet holds both, the burn frees the print's number, so Review requires a checkbox (`reprintableNumber`).

**Warnings are rechecked at signing.** `sendBurn` compares the built burn with what the user accepted in Review
(`burn-disclosures.ts`). A new warning belongs in `BurnDisclosures` and in `Tick` (`review-gate.ts`).

**The NFT list is a convenience, never a check.** It may show things Kiln refuses and miss some it burns. Names and pictures in it are chosen by strangers, so
the address decides. Pictures come from `cdn.helius-rpc.com` or not at all (ADR-0020), and nothing may depend on one.

**Bubblegum V2** leaves also commit to a collection, flags and an asset-data hash, held in `kind.v2`. A collection can
name somebody who may burn its holders' NFTs, and a V1 owner can name a delegate, so `burnedCnft` counts a burn only if
the leaf owner approved it.

**Token-2022** is an allow-list, and it must stay one. Most Token-2022 "NFTs" are liquidity positions: DAS labels them
`V1_NFT`, and Solana burns them without complaint. `classifyToken2022` reads the mint account itself and accepts only the
Wen New Standard's own authorities. Do not use that standard's burn instruction: it deletes the mint, which `/verify` needs.

**FTX NFTs** have one copy but no edition account, so FTX could mint again. Never widen this to "one copy, no edition": old Orca
and Raydium positions look the same, and the missing edition is all that stops Kiln from burning them. `classifyFtx` requires
FTX as mint authority **and** as verified creator, because anyone can name FTX as mint authority. Review asks the user to
accept `reissuableBy`, and `/verify` answers `reissued` when a copy exists after a teleburn. Tokens with several copies are
refused.

**Metaplex Core** has no mint and no token account. A burned asset leaves one zero byte on chain, and Metaplex's fee
collection later hands that byte to the System Program, so `/verify` accepts both owners. Every asset also owns a
wallet (PDA of `mpl-core-execute` + asset), so `core-burn.ts` refuses while anything is in it. A plugin on the asset
overrides the same plugin on its collection, and DAS's `ownership.frozen` misses permanent and collection freezes.

Refusals are `BurnRefusedError` subclasses (`local-burn/errors.ts`). Their messages are shown to users as written.

## Server boundary

- **`SOLANA_RPC_URL` is the only RPC setting, and it is server-only.** Never add a `NEXT_PUBLIC_` copy or a silent
  fallback. The browser reaches Solana through `/api/rpc`, which allows two methods.
- Every route calls `guard()` first and `errorResponse()` on failure (`src/lib/api-guard.ts`). Input goes through
  `request-schemas.ts`. Callers never choose an RPC URL.
- **A memo alone is not proof.** `burn-proof.ts` requires the burn of that exact NFT and the memo in one successful
  transaction, and the holder's signature: a delegate can burn a token somebody else holds. `verify-teleburn.ts` answers `inconclusive` when it could not read the whole history.
- **Read transactions only through `fetchTransaction`** (`burn-proof.ts`). Solana answers with an error for any
  transaction newer than the version a caller names, and anyone can send one that names an NFT.

## Testing the burn path

- Fixtures in `tests/fixtures/mainnet/` are recorded from mainnet by `scripts/record-fixtures.mjs`. **Do not write
  DAS fixtures by hand.** Invented ones hid a cNFT burn that never worked (`LESSONS.md`).
- `pnpm simulate:burns [assetId…]` builds and simulates real burns with the shipped code. It never signs or sends.
  Run it after any change under `src/lib/local-burn/`.

## Safety invariants (never violate)

- Never handle, store, or log private keys. Never auto-sign — the connecting wallet signs.
- Every burn is **decode → simulate (`/api/tx/simulate`, dry-run) → disclose → confirm** before signature.
- Fail closed on detection/proof ambiguity (ADR-0005). Sanitize untrusted DAS/RPC bytes before use (ADR-0006).

## Stack & conventions

- Next.js 15 (App Router), React 18, TypeScript **strict** (no `any` in exports), Tailwind, Zod for all external input.
- Solana: `@solana/web3.js`, `@metaplex-foundation/umi`, `mpl-token-metadata`, `mpl-bubblegum`,
  `@solana/spl-account-compression` (**patched** via `pnpm.patchedDependencies` — see `patches/`; a
  broken `exports` field is also aliased in `next.config.js`).
- RPC is **Helius** (DAS). A missing or dead key is a visible 503, never a quiet switch to another endpoint.
- **Node is 22**, set in `package.json` only; Vercel and the gate read it there. **The font is a file** in `src/app/fonts`: a build must not need
  the internet beyond the package registry.
- **Package manager is pnpm@8.15.1** — use `pnpm`, never `npm` (npm crashes on the patch protocol).
  Tests: `pnpm test` (Jest). `test:e2e` has no tests behind it. Types: `pnpm type-check`.

## READMEs

`README.md` is authoritative. `public/README.md` is the copy the `/docs` page serves: after editing the first, run
`cp README.md public/README.md`.

## Harness (ADR-governed)

Read `/adr` before writing or modifying code; treat each `NNNN-*.md` as a hard constraint that
overrides defaults. A new architectural/security/dependency decision → a new ADR from
`adr/TEMPLATE.md`, grilled with a threat-model, then enforced.

**Pre-push gate:** `.githooks/lint-gate.sh` — Oxlint → Biome → Trivy → Semgrep → dependency-cruiser
→ Sigma → redact; each stage self-skips if its config/tool is absent. Lint/format tools are pinned
as devDeps (ADR-0001) via `pnpm add -D oxlint @biomejs/biome eslint-plugin-oxlint dependency-cruiser`.
The redact stage (ADR-0011) scrubs agent-written `.audit/` reports of secrets/PII via the global
`~/.claude/scripts/redact.py`; it self-skips when there's no `.audit/`.

Operator profile + global conventions: `~/Apps/WORKFLOW/OPERATOR.md`, `STACK.md`, `HARNESS.md`.
