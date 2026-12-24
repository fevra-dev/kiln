# Decisions taken while building the new look

From the working notes of `2026-12-23-ui-redesign-plan.md`, 2026-12-23 and 2026-12-24. Each line: what was decided, why, and what it costs if it was wrong.

## Task 1

- three files the plan does not name (src/lib/kiln/noise.ts, src/components/kiln/canvas.ts, brickwork.ts) — both components share the character sheet and the animation rules, and one file would mix three jobs — cost if wrong: an extra import to follow.
- the draught noise is computed once per column and step, not per cell — it never depended on the row — cost if wrong: none seen; same picture.
- added tests: wordX is a whole number (the sweep missed a removed parity fix), and a strip with strength 1 burns (control for strength 0).

## Task 2

- headline and buttons sit side by side from 960 px, not 900 — the headline is 330 px wide, so at 900 the links ran into the right margin — cost if wrong: a slightly smaller kiln from 900 to 959.
- 1210x400 does not scroll because the whole page fits — scrolling is checked at 1210x320 and 640x360 instead — cost if wrong: none seen.
- the page-wide base styles (red text, wide letters, red cursor and scrollbar, hidden sideways overflow) went now, not in Task 12 — the landing page would inherit them, and hidden overflow hides layout faults — cost if wrong: old pages look slightly different on this branch until replaced.
- Button does not accept disabled; use missing — a disabled button would look pressable and say nothing — cost if wrong: one type to widen.
- dropped og:url and keywords — every page inherited the home address when shared — cost if wrong: one line to add.
- jest compiles JSX (jsx: react-jsx) and the parts are tested in jsdom — the parts carry rules worth a test — cost if wrong: one config line.

## Task 3

- ticks is empty while block is set — a notice about an old or missing report would be about the wrong burn — cost if wrong: Review cannot show notices beside a block.
- "could not tell if burned" is cached 30 s, not forever (index.ts) — otherwise Retry returns the same answer until the server restarts — cost if wrong: a few more indexer calls.
- the old panel says "We could not tell" for null instead of "has been burned" — every sentence must be true — cost if wrong: none, Task 7 deletes it.
- mutations were run twice, with mutate.sh and again on copies with type errors ignored — ts-jest fails on type errors, so the first run could not show that an assertion failed — cost if wrong: none.

## Task 4

- onSent runs after sendRawTransaction returns or fails without a refusal, not when the wallet has signed — "Sent" must be true — cost if wrong: the screen says "Approve the burn in your wallet" for the second or so the send takes (longer on a bad connection).
- a refusal shows only Solana's own message, not web3.js's text, which tells users to call getLogs() — cost if wrong: less detail for a developer.
- postJson uses the plain sentence for a lost connection and for a success that is not an object too — cost if wrong: none seen.
- the name in the remembered burn goes through displayText on read — ADR-0006 — cost if wrong: none.
- Step4Execute keeps its own copy of the logic until Task 8 deletes it, as the plan says — cost if wrong: a fix before Task 8 has to be made twice.
- mutations ran from a script, not mutate.sh, because most replace or move code and mutate.sh only inserts — cost if wrong: none; unchanged code passed 54 of 54 under the same config.

## Task 5

- a Loadable wallet is also select()ed, not only connect()ed — on Android the library otherwise never learns which wallet connected (test: loadable-no-select mutant) — cost if wrong: an iPhone remembers "Phantom" after the redirect; harmless.
- WalletConnectionError with a code other than 4001 says "did not connect", not "refused" — the library wraps every failure in it — cost if wrong: a wallet with its own refusal code gets the vaguer sentence.
- onError counts only between a press and its answer — the library sends refused signatures there too — cost if wrong: an error outside a press is not shown in the row.
- added tests/unit/wallet-row.test.tsx and scripts/ui-audit/walk-wallet.js, which the plan did not name — cost if wrong: two files.

## Task 6

- the Forward button never moves the page on; its entry is rewritten to the step on show — a step may only be entered through its own checks — cost if wrong: Forward does nothing after Back.
- every history entry keeps Next's own state (__NA, tree) — on first load our effect runs before Next wraps pushState, and Next reloads the page on Back when that state is missing — cost if wrong: none, tested in Chromium.
- Step4Execute got `pending` and `onView`, so Back rules and a remembered burn work before Task 8. A remembered burn can be checked, never sent again. Nothing writes a pending burn until Task 8 — cost if wrong: Task 8 deletes it.
- a first load with a pending burn adds Review and Burn entries, so Back has somewhere to go — cost if wrong: two extra Back presses to leave.
- Bitcoin answers use the review-gate threshold (6) and count only for the ID on show; unreachable or unfinished does not stop Review, which asks again — cost if wrong: none seen.
- added tests/unit/burn-page.test.tsx, which the plan did not name — cost if wrong: one file.
- CLAUDE.md's two stale lines (TeleburnForm, three RPC methods) fixed now; README and API_REFERENCE wait for Task 11 as planned — cost if wrong: none.

## Task 6b

- added src/components/kiln/button-scene.ts, which the plan did not name — the drawing and the button are two jobs — cost if wrong: one import to follow.
- the page draws the words, the canvas only fire and the old plate while it burns — the mockup drew the words on the canvas, which leaves nothing where it cannot draw — cost if wrong: none seen; the handover lines up at pixel ratios 1, 1.25 and 2, and within a third of a pixel at 3.
- with reduced motion onBurnedAway comes at once, not after 2 s — there is nothing to wait for — cost if wrong: one number.
- BurnButton shows only the `missing` sentence; the other sentences are Review's and Burn's — the interface has no prop for them — cost if wrong: one prop.
- a fire now starts cold and catches while people watch, except KilnCanvas (startsBurning) — the mockup does so — cost if wrong: one flag.
- brick size and glow are part of the kiln's shape — the landing page's proportions made the small kiln finer and darker than the approved mockup — cost if wrong: none; the landing page keeps its values.

## Task 7

- useReview is called by BurnPage and keeps the ticks inside the test's own state; ReviewStep only shows them — the plan has BurnPage render the button, which needs the ticks, and one state object means a new test cannot keep a tick — cost if wrong: BurnPage has about 40 lines more.
- ReviewStep takes `review`, not onBurn/onBack; pressing Burn stores the accepted report. The name and tested wallet are in review.facts for Task 8 — cost if wrong: Task 8 reads them from there.
- a disconnected wallet hides the button and keeps the ticks for the same address — the spec says the same address coming back is the same wallet — cost if wrong: one condition.
- Retry stands on mempool and few-confirmations too, not only on unreachable — waiting is what those notices advise — cost if wrong: one line in mayChange.
- ContentRenderer: one fixed 256 px picture square, plain sentences, and text/html with a charset counts as a web page — the old check showed an empty box without a reason — cost if wrong: none seen.
- removing the mayBurn check in BurnPage.burn survives the tests, because the button's `missing` comes from the same rule; kept as a second lock — cost if wrong: one line.
- added tests/unit/review-step.test.tsx and scripts/ui-audit/walk-review.js; walk-print.js is gone, walk-review covers the print — cost if wrong: none.

## Task 8

- the burn's state lives in src/lib/hooks/useBurn.ts and BurnPage draws the one button; BurnStep is what stands under it — the plan's BurnStep props would rebuild the button — cost if wrong: BurnPage has one more hook.
- once() answers null for a second call, not the first call's promise — an answer for one NFT must not be shown for another — cost if wrong: none.
- a remembered burn is asked about at once, not only on "Check again" — until then the page does not know what it says — cost if wrong: one call.
- "Check again" asks for 10 seconds, not 75 — people wait for it — cost if wrong: one more press.
- "absent" counts only if Solana says it after three minutes; an earlier one does not — the spec's rule read strictly — cost if wrong: one more press.
- once "Review again" shows, Back leads there too, and leaving forgets the burn — one rule for both — cost if wrong: one line in backFrom.
- the wallet is compared through the adapter's own publicKey, not React's copy — it is newer — cost if wrong: none; tested in the browser.
- the end is centred in the button's own 328 px column, not in the page — the spec says the button stays in place — cost if wrong: one class.
- the heading is "Burn this NFT", and at the end it is there for screen readers only — the button already shows "Your NFT is burned." — cost if wrong: one class.

## Task 9

- listNfts asks searchAssets { ownerAddress, burnt: false, page: 1, limit: 1000 }, not getAssetsByOwner — the planned call spends its 1,000 places on burned NFTs: 2 of 22 recorded owners got 1,000 burned and 0 living. Compared on 18 owners on 2026-12-24: searchAssets missed 0 NFTs the other call had and found 135 more — cost if wrong: one method name. It can be slow (one answer took 10 s).
- pictures use an IntersectionObserver, not loading="lazy" — a lazy picture that the browser holds back would keep its place in the queue — cost if wrong: one attribute.
- a picture gives up its place in the queue after 10 s, but may still arrive — four stuck ones would stop all others — cost if wrong: one number.
- a pasted address folds the list at once; one typed by hand does not, because its first 43 characters can be an address too — cost if wrong: one condition.
- "Choose an NFT" replaces "Add the NFT's address" as the missing sentence, and a search without a match says that the text is no address either — cost if wrong: two sentences.

## Task 10

- /verify has no wallet providers any more — it never uses a wallet — cost if wrong: one layout.
- Fact, downloadJson and displayTime are shared by Burn, Check an NFT and My teleburns — three copies otherwise — cost if wrong: none seen.

## Task 11

- the published protocol spec keeps the word "migration" — it is the published v1.0 text — cost if wrong: a few words.
- a document link that leads nowhere stops the build — cost if wrong: a build error that names the link.

## Task 12

- ESLint ignores archive/ and next-env.d.ts, allows console in scripts/; Biome leaves scripts/ui-audit alone — generated, archived or Playwright-shaped files — cost if wrong: unlinted scripts.
- dead polyfills in tests/setup.ts deleted — Node 20 and later has them all — cost if wrong: a test error.

## After the review

- the server may answer Review from its 30-second memory of the inscription — it is at most 30 s old, 5 s when Bitcoin was unreachable, and a new request each time would let anyone spend the indexers' limits — cost if wrong: one option in preflight().
- a wallet's answer that comes after the page was left is thrown away unsent — nothing shows the burn any more — cost if wrong: the user approves once more.
- **Left as it is:** an unknown network fee shows as 0.000000 SOL (dry-run.ts:60), already on main
- **Left as it is:** no test covers once() inside useBurn, the signTransaction wiring, the /docs?doc= page itself, or the policy's connect-src, script-src and frame-ancestors
- **Left as it is:** a name with 80 stacked combining marks might paint over the address line (not tried)
