# PICKUP

**Updated 2026-12-24.** Read this first, then `CLAUDE.md`.

## Exact next task

The Solana key has worked on kiln.hot since 2026-12-23. The key clean-up is done. The operator does step 5
below: the first real burns. No NFT type is waiting to be built. Claude's next task is a real example of a refused type, if
one turns up, or one of the "Decisions for the operator" once it is answered.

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

**New look, being built:** the operator approved the design, the NFT list, ADR-0020 and the plan on 2026-12-23. Everything is committed on
the local branch `feat/ui-redesign`, which is not pushed. Work inline, one task at a time, with `superpowers:executing-plans`, on Opus at high
effort. Commits on that branch are approved; ask before pushing.

- **Done:** Task 1, the kiln as code (386729d). `KilnCanvas` and `FireStrip` exist, and no page uses them yet. Jest: 451 of 451 passed. Checked in
  Chrome through a temporary page at 390, 1210 and 1920 px. Safari is not tested.
- **Done:** Task 2, the landing page and the shared parts in `src/components/ui/` (f921861). Jest: 461 of 461 passed. The production build passed
  `scripts/ui-audit/sweep-pages.js` in Chromium: 11 window sizes, 3 short ones, reduced motion. Safari and a real phone are not tested.
- **Done:** Task 3, `src/lib/review-gate.ts` (a748751): `reviewGate` and `mayBurn` decide whether Review may burn. No page uses them yet. Jest: 495 of
  495 passed. 24 deliberate breakages: tests caught all 24.
- **Done:** Task 4 (a0c1973): `sendBurn`, the remembered burn in `src/lib/pending-burn.ts`, `postJson`, and `confirmSignature` can answer `absent`.
  No page uses them yet; `Step4Execute.tsx` keeps its own copy until Task 8 deletes it, so a fix before then goes in both. Jest: 537 of 537 passed.
  24 deliberate breakages: tests caught all 24. Not tested in a browser; Task 8 does that.
- **Done:** Task 5 (b561f35): one press connects a wallet, a reload opens none, and a refusal says so. `WalletRow` replaces the old button in the
  wizard and on `/history`. Three packages are gone, and Google's hosts left the security policy. Jest: 557 of 557 passed. 6 deliberate
  breakages: tests caught all 6. `scripts/ui-audit/walk-wallet.js` and `walk-burn.js` passed in Chromium against the production build, with a
  stand-in wallet. `walk-print.js` got the same edit and was not run. Not tested: a real wallet, a real phone, Safari.
- **Done:** Task 6 (76ec1c1): `/teleburn` is `BurnPage` with Choose, Review and Burn; Choose is new, the other two still show the old screens. Back
  keeps both fields and stays on Burn while a burn has no answer. Forward never moves the page on. Jest: 595 of 595 passed. 10 deliberate
  breakages: tests caught all 10. In Chromium against the production build, `sweep-pages.js`, `walk-burn.js`, `walk-print.js` and `walk-wallet.js`
  passed, and so did a remembered burn with Back and reload. Not tested: a real wallet, a real phone, Safari.
- **Done:** Task 6b (5b2fcd7): `BurnButton`, `SmallKiln` and `Working` in `src/components/kiln/`. No page uses them yet. Jest: 635 of 635 passed.
  20 deliberate breakages: tests caught all 20. Checked in Chromium through a temporary page, since deleted: every state at 390 px, before and during
  the burn at 320, 390 and 1210 px, reduced motion, keyboard, and a tab hidden while it burns (simulated). `sweep-pages.js` passed against the
  production build. Not tested: Safari, a real phone.
- **Done:** Task 7 (270bccc): Review is one screen, with the new Burn button. A new test, another wallet or another ID empties every box. Jest: 664 of
  664 passed. 21 deliberate breakages: tests caught 20; the last one removes a second lock on the same rule. In Chromium against the
  production build, with real simulations: a pNFT, the reprintable print, the FTX NFT, a refused Meteora position, an 80-character name at
  320 px, Retry and a changed wallet (`walk-review.js`, new); `walk-burn.js` and `sweep-pages.js` passed too. Not tested: a real wallet, a real
  phone, Safari. `walk-print.js` is gone; `walk-review.js` covers the print.
- **Next:** Task 8, Step 1 of `docs/superpowers/plans/2026-12-23-ui-redesign-plan.md`: Burn, and the end. Read `src/lib/send-burn.ts` first, then
  `src/components/burn/BurnPage.tsx`.
- **For Task 8, from Review:** `BurnPage` calls `useReview` and draws the one `BurnButton`, today only in Review; draw it in Burn at the same place in
  the tree, so it is not rebuilt. Pressing it still opens the old `Step4Execute`, which asks a second time and does not compare the wallet with the
  tested one. `sendBurn` does. The tested wallet and the name are in `review.facts`, but leaving Review clears them, so store them on the press.
- **For browser scripts:** scroll, wait 250 ms, then click. Right after a scroll, Chromium can send the click to the ordinals.com frame's old place:
  6 of 40 clicks were lost in one window and 0 of 40 in another, none after the wait.
- **Blocks the push:** the pre-push gate fails on `scripts/ui-audit/*.js`, as it did before Task 7: Oxlint wants no bare function there, which is what
  the Playwright tool needs, and Biome wants other formatting. Nothing in `src/` or `tests/` fails. Settle it in Task 12.
- **For Task 8, the button:** it needs free space above it, about 120 px while it burns; it reserves none. It shows only the `missing` sentence; the
  others under it are the screen's, in a `role="status"`. Keep it on the page after `onBurnedAway`: ash still falls for about a second. Then show `<SmallKiln size={112} level="full" />` above it; it lights up by itself.
- **For Task 8:** the new screen brings its own `h1` with `tabIndex={-1}`; `BurnPage` moves focus to it. Then delete the `h1` that `BurnPage`
  shows for the old Burn screen. Page Back calls `history.back()`. Burn reports its state through `onView`, and nothing saves a pending burn
  until Task 8 uses `sendBurn`.
- **For Task 8:** `sendBurn` calls `onSent` only once the burn is on its way, so "Approve the burn in your wallet" stays up while it is being sent.
- **Done:** the server forgets "not burned on Bitcoin" after 30 seconds (ac5fe8c); only a burned answer is kept. The new test fails on the old code.
- **Chosen on 2026-12-24:** "Stoke, then burn through" for the Burn button and "Small kiln" for loading. Round 2, with dials for the details:
  `docs/superpowers/specs/2026-12-24-burn-motion-round-2.html` (throwaway; round 1 is `2026-12-24-burn-motion-mockup.html`).
- **Settled by the operator on 2026-12-24:** the motion, now in the spec under "Motion" and in the plan as Task 6b: from both ends, 2.0 s, the
  address on the button, medium flames, a kiln at the end.
- **Settled on 2026-12-24:** the line under "Your NFT is burned." is "From the ashes: 7a414bae…86c2e9i0".
- **Settled on 2026-12-24:** the end's two actions are "See the proof" and "Burn another NFT". Nothing about the motion or the end is open.
- **For the later screens:** import the parts, do not restyle them. `Button` has no `disabled`; pass `missing` with the sentence that says what to
  do. The headline and buttons sit side by side from 960 px, not 900, because they did not fit. The old pages keep their old look on this
  branch until Tasks 6 to 11 replace them. Add each new page to `PAGES` in `sweep-pages.js`.
- **Known before Task 12:** `pnpm lint` fails with 8 older errors, none in the kiln files. Task 12, Step 3 needs it to pass.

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
- `src/lib/event-logger.ts` writes to the browser's local storage and nothing reads it.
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
