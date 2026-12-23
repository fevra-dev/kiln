# PICKUP

**Updated 2026-12-23.** Read this first, then `CLAUDE.md`.

## Exact next task

Merge the stacked branches in order, then do the go-live steps below. Nothing here has been pushed.

| Order | Branch | Commits | What |
|---|---|---|---|
| 1 | `chore/prelaunch-deps-ci` | 9fa13e6, 619d0fa, f61ac75, 6dda13c | CI fixes, dependency upgrades, ADR-0018 and ADR-0019 |
| 2 | `fix/prelaunch-safety` | 2a72dda and later | Safe burns, verification and RPC; phone layout; docs |

`fix/ci-pr-base-filter` holds only the first two commits of branch 1, so it needs no PR of its own.

First file to read: `src/lib/local-burn/build-burn-memo-tx.ts`.

## Go-live steps, in this order

The old Helius key is dead and is also inside the JavaScript of the current live site. Production cannot build a
burn today, and that is protecting users: **do not install a working key until the safety branch is deployed.**

1. Merge and deploy both branches.
2. Create a new Helius key. In Vercel, set it as `SOLANA_RPC_URL`. Put the same value in `.env.local`.
3. Delete `NEXT_PUBLIC_SOLANA_RPC` from Vercel and `.env.local`. Revoke the old key in Helius.
4. Redeploy. Check that `/verify` answers for a known NFT.
5. Burn one cheap NFT of each supported type: regular, pNFT, and compressed (V1). Look each up on `/verify`.
   No real burn has been signed with this code. Everything so far is simulation.

If something goes wrong, set `EMERGENCY_SHUTDOWN=true` in Vercel and redeploy. Every API route then answers 503.

## What was verified on 2026-12-23

- Jest: 121 of 121 passed. Type-check and production build passed.
- 13 deliberate breakages of the safety code: tests caught all 13.
- Simulated on mainnet with 2a72dda: 7 of 7 pNFTs and 1 of 1 regular NFT succeeded. 2 of 4 compressed NFTs succeeded;
  the other 2 failed only because their owners hold no SOL.
- Browser walk with a stand-in wallet and Mad Lads #8825: rejection, a tampered transaction, and a confirmed burn
  all behaved correctly. Sending was intercepted.
- One independent review of the safety code. It found one launch blocker: a stranger could make `/verify` call an NFT
  in the incinerator "teleburned". That and two smaller findings are fixed, each with a test. The rest are listed below.
- **Not tested:** a real wallet extension, a phone, Safari, and a real burn.

## Decisions for the operator

1. **Should Kiln burn NFTs that carry a Metaplex Inscription?** Kiln refuses them today. All 100 SMB Gen2 NFTs sampled
   have one, so that collection cannot teleburn. A plain pNFT burn of SMB #2832 simulated successfully, but the
   inscription account would stay on chain. Suggested: allow it, and say so on the preview screen.
2. **Is the `SECURITY-REVIEW:` note in f61ac75 right?** Claude wrote it. ADR-0017 expects a person to stand behind it.
3. **Should the server-only RPC rule and the "memo plus burn" proof rule become an ADR?** Both are enforced by tests
   and described in `CLAUDE.md`, but no ADR records them.
4. **Should the protocol spec change?** `TELEBURN_SPEC_v1.0.md` section 4 only mentions `BurnV1`, so it leaves out
   compressed NFTs, and it does not say the burn must be of the same NFT.

## Known limits

- **Spam can hide a real teleburn.** For very little SOL, someone can send about 41 memo transactions that name an NFT.
  `/verify` then says "could not tell" instead of "teleburned". It never gives a wrong answer. A fix would be to let
  people paste the burn's transaction signature. The review rated this "should fix"; it does not put an NFT at risk.
- The site checks the transaction before the wallet sees it, not after. Some wallets add their own safety
  instructions, so a second check would reject them.
- `/api/rpc` accepts requests with no `Origin` header, so a script can use it within the rate limit.
- The rate limiter counts per server instance. Move it to a shared store or Vercel's firewall if quota is abused.
- `bigint-buffer` has one high advisory with no fixed version. It is accepted in `.trivyignore.yaml` until
  **2027-03-20**. After that date every PR fails until someone reviews the entry again.
- `/verify` does not recognize very old retires that sent the NFT to a derived address.
- ADR-0019's strict mode is not in this repo's gate. The gate template is newer than our copy and needs a hand merge.
- `public/docs/INSCRIPTION_METADATA_IMPLEMENTATION_GUIDE.md` is a build plan for a feature that does not exist, and
  it is public. Consider moving it to `docs/internal/`.
- `src/lib/event-logger.ts` writes to the browser's local storage and nothing reads it.
- `pnpm test:e2e` has no tests behind it.

## After launch

One spec each, in this order: Metaplex Core, print editions, Bubblegum V2, then inscribed NFTs if decision 1 needs
more than a disclosure. Only the shared foundation and compressed NFTs have a spec today
(`docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md`).
