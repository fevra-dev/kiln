# PICKUP

**Updated 2026-12-23.** Read this first, then `CLAUDE.md`.

## Exact next task

Finish the go-live steps below, then write the spec for Metaplex Core (see "After launch").

| Work | Where |
|---|---|
| Pre-launch safety, dependencies, docs | on `main` since 2026-12-23 (PR 3 and PR 4, merge d01c1d1) and deployed to kiln.hot |
| Inscribed NFTs | branch `feat/inscribed-nfts` |

First file to read: `src/lib/local-burn/detect.ts`.

## Go-live steps, in this order

The new code is live, but it has no working Solana key yet, so every burn and lookup answers "Kiln can't reach Solana
right now". It is safe to add a key now.

1. Done on 2026-12-23: both branches merged and deployed.
2. Create a new Helius key. In Vercel, set it as `SOLANA_RPC_URL`. Put the same value in `.env.local`.
3. Delete `NEXT_PUBLIC_SOLANA_RPC` from Vercel and `.env.local`. **Revoke every older Helius key**,
   not only the one in use today.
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

On `feat/inscribed-nfts`:

- Jest: 127 of 127 passed. 8 deliberate breakages of the inscription code: tests caught all 8.
- Simulated on mainnet: SMB #2832 (Metaplex), Fearless Bull #3045 (LibrePlex pNFT) and one LibrePlex regular NFT.
- Browser with a stand-in wallet at 390 and 1280 px: Proceed stays disabled until the box is ticked, and an ordinary
  NFT shows no notice.
- LibrePlex's locked state is tested only by editing a real account's bytes. None of the 36 real ones found was locked.

## Decisions for the operator

1. **Turn on private vulnerability reporting on GitHub?** It is off, so `SECURITY.md` gives an email address instead.
2. **Should the server-only RPC rule and the "memo plus burn" proof rule become an ADR?** Both are enforced by tests
   and described in `CLAUDE.md`, but no ADR records them.
3. **Should the protocol spec change?** `TELEBURN_SPEC_v1.0.md` section 4 only mentions `BurnV1`, so it leaves out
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

**Decided by the operator on 2026-12-23: Kiln should cover every type of NFT on Solana, including inscribed ones.**
Today it refuses the types below. Items 2 to 6 each need a spec before code, because a wrong burn cannot be undone.

1. **NFTs with a Metaplex or LibrePlex Inscription: built** on `feat/inscribed-nfts`. The holder cannot close these
   accounts. All 100 SMB Gen2 NFTs sampled have no authority left, so nobody can. The burn is the normal one, plus a
   notice and a checkbox. Real NFTs of both kinds simulated successfully.
2. **Metaplex Core.**
3. **Print editions.**
4. **Bubblegum V2 compressed NFTs.**
5. **Token-2022 NFTs, and NFTs held outside the usual token account.** The review expects these to fail in simulation
   rather than burn wrongly [assumed]. Find real examples first.
6. **Semi-fungible tokens (supply above 1).** Decide whether these count as NFTs. One memo cannot stand for many copies.

Only the shared foundation and compressed NFTs have a spec today
(`docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md`).
