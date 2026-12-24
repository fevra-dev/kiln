# PICKUP

**Updated 2026-12-24.** Read this first, then `CLAUDE.md`.

## Exact next task

**The operator:** the new look and both pictures are live on kiln.hot. Do the "By hand" list below: Safari, a real iPhone, a real wallet up to the
signing window, then one cheap real burn. After that, step 5: a real burn of each type. **Claude:** nothing is waiting to be built. After the first real
burn, record it for `walk-proofs.js`.

| Work | Where |
|---|---|
| Pre-launch safety, dependencies, docs | on `main` since 2026-12-23 (PR 3 and PR 4, merge d01c1d1) and deployed to kiln.hot |
| Inscribed NFTs | on `main` since 2026-12-23 (PR 5, merge 8c4222f) |
| Metaplex Core | on `main` since 2026-12-23 (PR 6, merge f4280bd) |
| Print editions | on `main` since 2026-12-23 (PR 7, merge adf5b12) |
| Bubblegum V2 compressed NFTs | on `main` since 2026-12-23 (PR 8, merge 24ed5d6) |
| `/verify` needs the owner's approval for a V1 burn | on `main` since 2026-12-23 (PR 9, merge 3804ab5) |
| Kiln reads version 1 transactions | on `main` since 2026-12-23 (PR 10, merge 6b93469) |
| Token-2022 NFTs (Wen New Standard) | on `main` since 2026-12-23 (PR 11, merge ada675a) |
| FTX NFTs, and a clear refusal for tokens with several copies | on `main` since 2026-12-23 (PR 12, merge 8038652) |
| The new look | on `main` since 2026-12-24 (PR 14, merge 7631974) |
| The inscription's art, and a pasted NFT's picture | on `main` since 2026-12-24 (PR 16, merge 33acf3e) |

## The new look, live since 2026-12-24

Merged as PR 14 (merge 7631974) at the operator's word. Plan: `docs/superpowers/plans/2026-12-23-ui-redesign-plan.md`. Decisions Claude took while
building: `docs/superpowers/plans/2026-12-23-ui-redesign-rulings.md`.

| Part | Commits |
|---|---|
| The kiln, the landing page | 386729d, f921861 |
| Rules for Review, sending, remembering a burn, connecting a wallet | a748751, a0c1973, b561f35 |
| Choose, Review, Burn | 76ec1c1, 5b2fcd7, 270bccc, 8579e12 |
| The NFT list and its pictures (ADR-0020) | ee32d53 |
| `/verify?nft=<address>`, `/history` | 62f4e87 |
| Documents as pages, corrected words | ffe6cf3 |
| Old look removed, `pnpm lint` exits 0 | 7f443d2 |
| Fixes after the fresh review | 492ff44, 8554527, 141b68e |

**Checked on kiln.hot after the merge**, in Chrome at 390 and 1280 px, no wallet: the five main pages load in the new font without console errors, and
the seven documents answer 200. The API lists a wallet's NFTs, simulates a regular NFT, and `/verify` calls it active. Vercel builds with Node 22.

**The typeface is Geist Mono**, for everything (the operator's choice on 2026-12-24, over JetBrains Mono and four others). To change it again, replace
the file in `src/app/fonts` and its licence, edit `src/app/layout.tsx`, then remake `public/share.png` with `scripts/ui-audit/share-image.js`.

**Pictures, live since 2026-12-24.** The operator saw both on kiln.hot in their own browser. ordinals.com refuses to load inside another site, so inscriptions now come from `ord-lb.ordinalswallet.com`
(`contentUrlFor`, and `INSCRIPTIONS` in `next.config.js`). Choose shows the art too. A pasted address that is not in the wallet's list gets its name and
picture from `/api/nft`. Inscriptions that are web pages drawn by scripts stay blank, because Kiln blocks their scripts.

**Checked on 2026-12-24** in Chrome against the production build, with a stand-in wallet and nothing sent: every script in `scripts/ui-audit/walk-*.js`,
and `sweep-pages.js` (12 pages, 11 window sizes). Also 200% zoom, keyboard focus, reduced motion. `pnpm simulate:burns`: the 26 samples answer as
they do on `main`. The full Jest suite, types, lint, build and `.githooks/lint-gate.sh` pass.

**By hand, by the operator. The merge came first, and no result is recorded yet:**

1. Safari on the Mac.
2. A real iPhone, in Safari and in Phantom's own browser.
3. A real wallet, up to the signing window. Then refuse: the page must say "Not burned".
4. One cheap real burn through the new screens.

**Known, and left as it is:**
- Some pictures never load: Helius's host answers 404 or 524 for them. The row then shows an empty square.
- `walk-proofs.js` uses a made-up teleburn, because no real one is recorded. Record one after the first real burn.
- Review may show an answer about the inscription that is up to 30 seconds old, because the server remembers it that long.
- An unknown network fee shows as 0.000000 SOL (`dry-run.ts`). `main` does the same.
- No test covers `once` inside `useBurn`, or the security policy's `connect-src`, `script-src` and `frame-ancestors`.
- Two packages in `package.json` are never imported, on `main` too: `@metaplex-foundation/umi-signer-wallet-adapters` and `@noble/hashes`.

**For browser scripts:** run them one at a time, a minute apart (Kiln allows 10 tests a minute), and not beside `simulate:burns`, because they share the Helius quota and answer 503 when it runs out. Hold
an answer until the page has changed instead of waiting a fixed time. Scroll, wait 250 ms, then click: right after a scroll, Chromium can send
the click to the ordinals.com frame's old place.

First file to read for burn work: `src/lib/local-burn/detect.ts`.

## Go-live steps, in this order

Checked on kiln.hot on 2026-12-23 after the new key: `/verify` answers, and a pNFT, a Wen New Standard NFT and a V2
compressed NFT simulate without error. An Orca position is refused. No Helius address or key is in the browser code.
Checked again after PR 12: an FTX NFT simulates and names FTX as able to reissue it, an Orca position and a token with many
copies are refused, and `/verify` is right for two living NFTs and a burned one.
After the key clean-up, `/verify` on kiln.hot and the key in `.env.local` both work. Still open: no real burn has been signed.

1. Done on 2026-12-23: both branches merged and deployed.
2. Done on 2026-12-23. Create a new Helius key. In Vercel, set it as `SOLANA_RPC_URL`. Put the same value in `.env.local`.
3. Done on 2026-12-23, by the operator. Delete `NEXT_PUBLIC_SOLANA_RPC` from Vercel and `.env.local`. **Revoke every older Helius key**,
   not only the one in use today.
4. Redeploy. Check that `/verify` answers for a known NFT.
5. Burn one cheap NFT of each supported type: regular, pNFT, compressed (V1 and V2), inscribed,
   Metaplex Core, a numbered print, a Wen New Standard one and an FTX one. Look each up on `/verify`.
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

On `feat/ftx-nfts` (spec: `docs/superpowers/specs/2026-12-23-ftx-nfts-design.md`):

- Jest: 235 of 235 passed. 14 deliberate breakages of the new rules: tests caught all 14. Gate and production build passed.
- Simulated on mainnet: 2 of 2 FTX NFTs with the code that ships, and 6 of 6 with the bare burn instruction.
- `/verify` gave the same answers as `main` for 15 of 15 real addresses.
- Browser with a stand-in wallet at 390 and 1280 px: Proceed stays disabled until the FTX box is ticked, then the burn
  reaches the wallet. Nothing was sent.
- One independent review: no way found to burn the wrong thing. It found that `/verify` lost a teleburn if FTX minted a copy
  and then gave up the right to mint. Fixed. A second
  review of the fix found no looser path to a burn, and one untrue sentence on `/verify`. Fixed.
- **Not tested on a real asset:** an NFT that FTX minted again. The Step 3 checkbox has no automated test, like the others.

On `feat/token-2022` (spec: `docs/superpowers/specs/2026-12-23-token-2022-wns-design.md`):

- Jest: 214 of 214 passed. 15 deliberate breakages of the new rules: tests caught all 15. Production build passed.
- One independent review: no way found to burn the wrong thing. It found two rules without a test, and that a Wen New
  Standard collection would have passed as an NFT. All fixed.
- Simulated on mainnet: 4 of 4 Wen New Standard NFTs succeeded. An Orca and a Meteora position were refused.
- **Not tested on a real asset:** a frozen (listed or staked) one and a collection, both tested by editing real data. No
  browser walk was done; the wizard has no new screen for this type.

On `fix/version-1-transactions`:

- Solana now has version 1 transactions: 295 of 521 in one block on 2026-12-23. Kiln's calls allowed version 0 at most,
  so one of them with a teleburn memo that names an NFT made `/verify` fail for it.
- Jest: 186 of 186 passed. Setting the version back to 0 fails both new tests. A live version 1 transaction reads fine.
- Simulated on mainnet: 2 of 2 prints succeeded.

On `fix/v1-owner-approval`:

- Jest: 184 of 184 passed. 6 deliberate breakages of the new rule: tests caught all 6.
- Simulated on mainnet: 2 of 4 V1 NFTs and 1 of 1 V2 NFT succeeded. The other two V1 owners cannot pay the fee.
- One independent review: no way found for anyone but the owner to have a V1 burn counted.
- **Not tested on a real asset:** a V1 burn signed by a delegate. The rule follows the program's source and is tested by
  editing a real burn.

On `feat/cnft-v2`:

- Jest: 181 of 181 passed. 11 deliberate breakages of the V2 code: tests caught all 11.
- Simulated on mainnet with the code that ships: 5 of 5 real V2 NFTs succeeded, and 2 of 3 V1 NFTs. The third owner's
  wallet cannot pay the fee.
- Browser with a stand-in wallet: V1 and V2 burns both reached the wallet. Nothing was sent.
- `/verify` recognizes a real V2 burn from mainnet once a memo is added to it.
- One independent review: no way found to cause harm. It found that the V2 size limit was not really tested. Fixed.
- **Not tested on a real asset:** frozen, soulbound or delegated V2 NFTs. None turned up among 4,562 live NFTs in 25
  collections. The rules follow the program's source and are tested by editing real data.

On `feat/print-editions`:

- Jest: 163 of 163 passed. 17 deliberate breakages of the print code: tests caught all 17.
- Simulated on mainnet: 9 of 9 real prints succeeded. The original was found for 14 of 14 prints tried.
- Browser with a stand-in wallet at 390 and 1280 px: Proceed stays disabled until the reprint box is ticked. A print
  whose original is elsewhere shows no notice. A warning that changed after the preview stopped the burn before the
  wallet was asked. Nothing was sent.
- One independent review: no way found to burn the wrong thing. It found that a stranger could cheaply block every print
  of an original, and that `/verify` would turn vague about an original with over 40 teleburned prints. Both fixed.
- **Not tested on a real asset:** a print numbered 248 or higher (tested by editing real bytes), and a programmable print.

On `feat/core-nfts`:

- Jest: 149 of 149 passed. 22 deliberate breakages of the Core code: tests caught all 22, one of them only after a
  test was added.
- Simulated on mainnet: 5 of 5 burnable Core NFTs succeeded, including a soulbound one. A frozen one, a collection and
  an already burned one were refused.
- Browser with a stand-in wallet at 390 px: the burn reached the wallet. The same burn with another NFT swapped in was
  refused before the wallet was asked. Nothing was sent.
- `/verify` on real data: "burned" for an asset whose fee Metaplex had collected, "active" for a live one.
- One independent review: no way found to burn the wrong thing or fake a proof. It found that fee collection made a
  finished teleburn look like "not found". Fixed.
- **Not tested on a real asset:** an outside approval program, or a Core wallet that holds something. No example turned up.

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

- **`/verify` cannot tell who approved a Core burn.** A collection's permanent burn delegate can burn the NFT with a
  teleburn memo of their own, and `/verify` would call that a teleburn. Core's burn instruction does not name the owner,
  so it would need another source. Every other type is checked for the owner's approval.
- An NFT held by a program (a vault, for example) reads as "burned", not "teleburned", because a program cannot appear
  among the signers. The exception is a compressed NFT without a delegate. Kiln cannot build such burns.
- A Token-2022 NFT burned with the Wen New Standard's own burn instruction reads as "not found": that deletes the mint.
- A creator who holds their own frozen V2 NFT, and has the collection's burn rights, could burn it on Solana. Kiln refuses.

- **A print whose original was burned, or is of a very old type, cannot be burned** by Solana's own program. Kiln refuses,
  or the simulation fails first. Someone could also block one print by sending it 10,000 transactions.

- **A stranger can block a Core burn** by sending any token or NFT to the asset's own wallet. Kiln then refuses, and
  the owner has to move it out with another tool. Nothing is lost. If this happens in practice, consider a notice with
  a checkbox for tokens and NFTs, and keep the refusal for SOL.
- The Core wallet check skips empty token accounts (about 0.002 SOL of rent each), hidden Token-2022 confidential
  balances, and any authority the wallet holds. Those become unreachable after the burn.
- A Core asset added directly to a Core group fails in simulation with a technical message instead of a plain one.

- **A living NFT with 1,000 or more transactions reads as "inconclusive"**, not "active" (Mad Lads #8825 on kiln.hot,
  2026-12-23). `verifyMint` cannot rule out an old retire to the incinerator. Checking who holds the NFT would settle it.
- **Spam can blur a living FTX NFT.** Over 40 teleburn memos that name one make `/verify` say "could not tell" instead of
  "not burned". If FTX withdraws its signature as creator, a teleburned and reissued NFT reads as "not burned".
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
- `pnpm test:e2e` has no tests behind it.

## After launch

**Decided by the operator on 2026-12-23: Kiln should cover every type of NFT on Solana, including inscribed ones.**
Today it refuses the types below. Items 5 and 6 each need a spec before code, because a wrong burn cannot be undone.

1. **NFTs with a Metaplex or LibrePlex Inscription: built** (PR 5). The holder cannot close these
   accounts. All 100 SMB Gen2 NFTs sampled have no authority left, so nobody can. The burn is the normal one, plus a
   notice and a checkbox. Real NFTs of both kinds simulated successfully.
2. **Metaplex Core: built** (PR 6), by hand, with no new dependency. Decided by the operator on 2026-12-23:
   refuse collections, assets that may need another program's approval, and assets whose own wallet is not empty.
3. **Print editions: built** (PR 7). Kiln finds the original by itself. Decided by the operator on
   2026-12-23: show a notice with a checkbox when the number could be printed again, and keep refusing programmable
   prints until a real one can be simulated. None turned up in 35,000 Token Metadata transactions from four periods.
4. **Bubblegum V2 compressed NFTs: built** (PR 8), sharing the V1 path. Decided by the operator on
   2026-12-23: refuse frozen and delegated ones, allow soulbound ones.
5. **Token-2022 NFTs, and NFTs held outside the usual token account: Wen New Standard built** (PR 11). Decided by the operator on 2026-12-23:
   allow only Wen New Standard art and refuse everything else on Token-2022; wait with Metaplex NFTs on Token-2022 and
   unusual token accounts until a real example turns up; count a Token-2022, regular or pNFT burn in `/verify` only if
   the owner signed; close the empty token account in the same transaction.
   - **Many are money, not art.** Of 31 found in 9 recent blocks, 26 were liquidity positions (24 Meteora, 2 Orca) and 5
     were already closed. DAS labels most of them `V1_NFT`, like art. Solana would burn one without complaint [2 Orca positions simulated].
   - Real art: the "Elements" collection on the Wen New Standard, for example
     `BtjK95fu66gdjYEbVJKbZkbG8xufYX4fUeLA1FN8NvkH`. A plain Token-2022 burn plus memo simulated for 4 of 4.
   - Older positions on the classic token program cannot be burned by Kiln: Token Metadata's burn needs a master
     edition, and Raydium's and Orca's programs never create one [read in their source].
   - Token Metadata's `burnV1` also takes Token-2022, and any token account the owner holds [read in its source]. No real
     Metaplex NFT on Token-2022 turned up.
   - 0 of 600 SMB Gen2 and Mad Lads NFTs were wallet-held outside the usual account. No real example yet.
6. **Semi-fungible tokens: decided, FTX NFTs built** (PR 12). Decided by the operator on 2026-12-23: tokens with several
   copies stay refused; NFTs that FTX issued are allowed by issuer key, with a checkbox because FTX can mint them again. Never
   allow every one-copy token without an edition: old Orca and Raydium positions look the same.

Only the shared foundation and compressed NFTs have a spec today
(`docs/superpowers/specs/2026-05-19-cnft-burn-and-asset-foundation-design.md`).
