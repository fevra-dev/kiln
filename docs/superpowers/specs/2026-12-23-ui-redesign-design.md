# Kiln's new look and a shorter burn

**Date:** 2026-12-23. **Status:** approved by the operator on 2026-12-23, who then asked for an NFT list with search.
The list and the pictures (ADR-0020) were approved the same day. Nothing is built.

**Goes with:** `2026-12-23-ui-audit.md` (what is wrong today, with line numbers) and `2026-12-23-ui-mockup.html` (the look; open it
and choose "Beehive kiln"). The mockup is throwaway code. Take its drawing rules, not its structure.

## Why

Kiln burns NFTs for good, so people must understand each step. Today they wait 8 s for a fake start-up screen, scroll past cards
that repeat each other, and read `$ configure_teleburn_parameters`. On a phone the docs run off the screen. Pressing Back loses
what they typed. Everything is red, so red warns of nothing.

The operator wants the fiery, red kiln feeling kept, in the strict spirit of Dieter Rams: less, but better.

## Goals

1. Somebody new can say what Kiln does after five seconds on the landing page.
2. A burn takes three steps, and nobody loses what they typed.
3. Every sentence on screen is true at that moment.
4. Every page works at 320 px wide, by touch, by keyboard, and with reduced motion.

**Not in this work:** new NFT types, changes to how a burn is built or checked, changing the link inside an NFT (see "Left out").

**It has failed if** any warning, check or refusal that exists today is weaker afterwards, even if the site looks better.

## Decided by the operator

- The beehive kiln with KILN burning inside. Bricks are solid shapes; only fire is made of characters.
- Black ground, white text, a red logo mark. Red is for the fire and for what can be pressed.
- "Solana → Bitcoin", and under it "Teleburn your NFT. Permissionless. Permanent."
- KILN is large, but its corners stay clear of the bricks.

## How to build the fire

| Way | For | Against |
|---|---|---|
| **A. Own Canvas 2D code (chosen)** | sharp at every size, no new dependency, already proven in the mockup | about 250 lines to own |
| B. A recorded video or animated image | almost no code | one shape for all screens, blurry when scaled, a large download |
| C. Text in the page, rewritten every frame | selectable, real ASCII | the browser lays out thousands of characters 20 times a second, and the bricks cannot be drawn |

A is my pick, because the kiln must be redrawn for each window shape. An ASCII library would be a second dependency for something we
have already written.

## One system

| Token | Value | Use | Contrast on black |
|---|---|---|---|
| ground | `#000000` | every page | |
| text | `#ffffff` | what people read | 21:1 |
| quiet | `#c4c4c4` | secondary text | 12:1 |
| field | `#767676` | borders of inputs and checkboxes | 4.6:1 |
| line | `#3c3c3c` | dividers only, never the edge of a control | 1.9:1 |
| link | `#ff4a38` | links, always underlined | 6.3:1 |
| fire | `#ff2a1a` | main button (black text on it: 5.6:1), logo mark, KILN | |

- **Type:** Geist Mono, a file in the repo (JetBrains Mono until 2026-12-24). Four sizes (15, 16, 24, 32 px) and two weights (400, 700). Inputs use 16 px or more,
  so an iPhone does not zoom in. Sentence case, normal letter-spacing.
- **Spacing:** multiples of 8 px. Text columns at most 65 characters wide. Anything you press is at least 44 px tall.
- **Parts:** one each of page header, button, link, field, notice and "details" section. Pages use these and carry no styles of their own.
- **State never depends on colour.** A notice is a white-edged box with a bold sentence that says what happened. A button that cannot be
  pressed yet is an outline, and the text next to it says what is missing.
- **Gone:** glow, pulsing, grid pattern, window dots, `$` commands, brackets, emoji, uppercase labels, sound.

Header on every page: the logo mark and "Kiln" (to `/`), and "Docs".

## Landing

```
ঌ Kiln                                                        Docs

                        [ beehive kiln,
                       KILN burning inside ]

Solana → Bitcoin
Teleburn your NFT. Permissionless. Permanent.
                   [ Start a teleburn ]  Check an NFT  My teleburns
```

- It fits the window without scrolling from 320 × 560 upwards. In a shorter window, or at 200% zoom, it scrolls; it is never cut off or
  locked.
- Below 900 px wide the text sits above the buttons. (At 768 px the mockup squeezes it beside them. That is a known fault of the mockup.)
- The server sends the words and links in the HTML. Only the kiln needs JavaScript. If it cannot draw, the page is still complete.
- The start-up screen, status boxes, feature cards and footer go. GitHub and Twitter links move to the docs index.
- Kiln never claims to be "online" with fixed text.

**The kiln**

- The character size comes from the width of the opening, so KILN always fills it: about 76% of the opening in wide windows, 87% on
  phones, where the opening is taller. The mockup's first version grew the word in whole steps and halved it at 1210 × 612.
- Bricks are drawn once, cold and lit. The lit copy fades in near the fire and flickers.
- About 22 frames a second. It stops when the tab is hidden or the kiln is off screen. With reduced motion it is one still picture.
- It is one image to a screen reader, named "KILN burning inside a brick kiln".
- The canvas must use the font name that `next/font` generates and wait until that font has loaded. Otherwise it draws in Menlo.
- Floor: Safari 15. `100svh` needs 15.4, so `100vh` comes first.

## The burn: three steps

`/teleburn` shows **Choose, Review, Burn**. All three live on one page. The browser's own Back button moves between them like the
page's Back does, and both fields keep their text. Each step moves keyboard focus to its heading.

**Once "Burn this NFT" is pressed, Back stops working until there is an answer.** A page cannot switch off the browser's button, so
Kiln keeps showing the Burn step while it waits for the wallet, sends, confirms, or has no answer yet. After a definite "not burned",
Back opens Review with a new test. After a confirmed burn, it opens an empty Choose.

### 1. Choose

```
Which NFT are you burning?

Wallet             Phantom, 5rTgxxxx…xxxxm2Wd   Disconnect

[ Search by name, or paste an address      ]
[pic] Mad Lads #8825        98HSxxxx…xxxxcQFg
[pic] Utopia #DL7           4kTzxxxx…xxxx9wPa    Same name as another NFT here
[pic] Utopia #DL7           Bq2Nxxxx…xxxxx7Lm    Same name as another NFT here
      248 NFTs

Which Bitcoin inscription replaces it?
[                                          ]
Copy the ID from its page on ordinals.com. It usually ends in i0.
Found. Confirmed on Bitcoin.

[ Review ]
```

- **One field does both jobs.** Text filters the list by name. A valid Solana address selects that NFT, also when the list does not have
  it. For a compressed NFT the address is the asset ID. After a choice the list folds to that one NFT, with "Change".
- **The list is a convenience, never a check.** It may hold things Kiln refuses, such as liquidity positions, and it may miss some. Review still
  decides, from the chain. Nothing in the list says "can be burned".
- Every row shows the address beside the name. Anybody can send somebody an NFT with a copied name and picture.
- The list belongs to the wallet it was asked for. Another wallet clears the list and the choice.
- If the list fails, or the wallet holds none, pasting an address still works, and the page says so.
- The wallet comes first. On an iPhone, connecting opens the page again inside Phantom's own browser, so anything typed before that
  would be lost.
- **Picking a wallet connects it.** Today it needs a second press. Opening a page must never open a wallet: the library's plain
  `autoConnect` setting can do that for a returning visitor, so it is not enough by itself.
- A failed or refused connection says so next to the button. "No wallet found" says how to continue: install one, or on a phone open
  kiln.hot in the wallet's browser.
- The inscription check runs while they type, as now. "Not found" still blocks Review.
- The balance and the "about 0.01 SOL" line go. The test run already reports a wallet that cannot pay. `getBalance` then has no user in the
  browser, so it leaves the `/api/rpc` allow-list: three methods become two. `tests/unit/api-routes.test.ts` uses it as its example of an
  allowed call and needs another one.
- **No link can fill in this form.** Somebody could send a victim a link with the attacker's own inscription in it.

### 2. Review

```
Check this before you burn

This NFT       [picture] Mad Lads #8825
                         (the whole address)   copy   view on Solana
            ↓
This inscription         [picture] (the whole ID)   copy   view on Bitcoin
                         Confirmed on Bitcoin

[ any notices, each with its own box to tick ]

Network fee              0.000006 SOL

This destroys NFT 98HSxxxx…xxxxcQFg for good and records
inscription 7a41xxxx…xxxxxxi0 in its place. Nobody can undo it.
[ ] I understand

[ Burn this NFT ]        Back
Your wallet asks you once more after this.

+ Technical details      (what you will sign, compute units, logs, SHA-256, download)
```

This one screen replaces the preview, the warning on the last step, and the dialog. **What must not change:**

| Safeguard today | In the new Review |
|---|---|
| Decode and simulate first | Same `/api/tx/simulate` call. No report, or a report with an error: there is no Burn button |
| Solana inscription, reprint and reissue notices | Each stays, with its own tick |
| Inscription with 1 to 5 confirmations | Its own tick |
| Inscription only in the mempool | Type MEMPOOL |
| Bitcoin could not be checked | Its own tick, and Retry |
| Inscription not found | No way forward |
| Note that the inscription itself was burned on Bitcoin | Stronger: a notice with its own tick, also when the indexer does not say. Today it is one line in a list, and silence counts as "not burned" |
| Note that the inscription is "cursed" | A line beside the inscription, not under "Technical details" |
| The dialog shows both IDs a last time | The sentence above the last tick names both |
| Final "I understand" | Always there, after every other notice |
| `checkBurnTransaction` and `assertAsAccepted` in the browser, just before signing | Not touched |

Burn stays off until **all** of them are met. Three rules are new:

1. Ticks belong to one test run. A new run, another wallet or another ID clears every tick, the inscription's and MEMPOOL included.
   Today a new run clears three of them and leaves the inscription's.
2. The burn is tied to the wallet address that was tested. Kiln compares it when Burn is pressed, and again just before it asks the
   wallet to sign. If it differs, Kiln returns to Review and signs nothing. Disconnecting turns Burn off; the same address coming back
   is the same wallet. If the account changes while the wallet is asking, the transaction still names the tested address as signer, so
   another account cannot sign it validly [assumed; test it].
3. Review asks Bitcoin again when it opens, as Step 3 does today, and never reuses the answer from Choose. A result counts only if its
   ID is the one being reviewed: the checking code keeps the previous result while it loads.

Names come from the NFT, so anybody can choose them. **A name never stands inside one of Kiln's own sentences.** It has its own line, goes
through `displayText` as now, and wraps without pushing the address off screen. Review shows both IDs in full. Everywhere else, IDs show
eight characters at each end, as today: four can be faked.

When every tick is set, a low line of fire lights up along the Burn button. It says "armed". It does not hide or move anything. What the button does
after that is under "Motion".

### 3. Burn

Pressing "Burn this NFT" goes straight to the wallet.

| State | What it says | What they can do |
|---|---|---|
| waiting for the wallet | Approve the burn in your wallet. | nothing; Kiln cannot cancel a wallet request |
| sending, confirming | Sent. Waiting for Solana to confirm. | view transaction, once there is one |
| not sent, or refused | Not burned. (the reason) | Review again |
| failed on chain | Solana rejected it. Your NFT was not burned. | Review again, view transaction |
| no answer yet | Sent, but Solana hasn't confirmed it. It may still go through. | Check again, view transaction. "Review again" appears after three minutes, and only if Solana, asked with `searchTransactionHistory`, answered that it does not know the transaction |
| confirmed | see below | |

"Review again" runs a new test and clears the ticks. It never signs again by itself.

Without `searchTransactionHistory`, Solana looks only at recent transactions, so a burn that landed could look unknown. If one did land
anyway, the new test refuses, because the NFT is gone.

**A reload does not forget a burn.** Just before sending, Kiln keeps the signature, NFT and inscription in the tab's `sessionStorage`, and removes
them after a definite answer. While they are there, `/teleburn` opens on this step. What it reads back is validated like any other input.

**The end.** The small kiln burns above this, centred:

> **Your NFT is burned.**
> From the ashes: 7a41xxxx…xxxxxxi0
>
> [ See the proof ]   Burn another NFT

"See the proof" opens `/verify` for this NFT. The memo and the signature sit under "Technical details". The particles, the 40 px text and
the two sound files go.

## Motion

Decided by the operator on 2026-12-24 with the mockup `2026-12-24-burn-motion-round-2.html` (throwaway: take its rules, not its structure).

**The button that burns.** The same button stays in place when Review turns into Burn.

| State | The button | The sentence under it |
|---|---|---|
| ticks missing | outline | what is missing |
| ready | red, "Burn this NFT", low embers on top | Your wallet asks you once more after this. |
| wallet open | red, the NFT's address (`8…8`); a flare where it was pressed, then medium flames | Approve the burn in your wallet. |
| sent | the same, full flames | Sent. Waiting for Solana to confirm. |
| no answer yet | the same, low flames | as in the table above |
| confirmed | burns away from both ends in 2.0 seconds, the address breaks into ash, and "Your NFT is burned." is uncovered; then the kiln lights up | From the ashes: `8…8` of the inscription |
| not burned | the fire goes out with a little grey smoke; outline, "Not burned" | the reason |

- **It burns only on `confirmed`.** Until then the button is whole, however long Solana takes. Motion never says more than Kiln knows.
- The motion never holds back the truth: the sentence for screen readers changes at once, and the end's buttons appear by a timer, so a hidden
  tab or a canvas that cannot draw still gets them.
- With reduced motion each state is one still picture.

**Loading.** The small kiln, the beehive with bricks at 72 px, stands beside the sentence that says what is happening: the test in Review, Check an
NFT, and the NFT list. The Bitcoin check in Choose keeps its sentence only.

- It appears after 0.4 seconds. On 2026-12-24 every wait measured on a Mac against the production build took 0.06 to 0.85 seconds, so
  most answers come without it. Its space is kept from the start, so nothing jumps.
- After 5 seconds the fire burns lower and the sentence starts with "Still working." When it fails, the kiln goes and a sentence says what to do.

## The other pages

- **Check an NFT** (`/verify`): one field, one button, one result, with the same five answers in sentence case. `/verify?nft=<address>`
  fills the field and checks at once, so proofs can be shared. The address is validated like typed input. The result shows the
  full address first and says: "This is about this address. Names and pictures can be copied." "Not burned" adds: "If you burned it in the
  last few minutes, check again shortly." An indexer can lag behind the chain.
- **My teleburns** (`/history`): connect, then a plain list: NFT, inscription, date, proof. The notice about long histories and
  the download stay.
- **Docs:** an index and one ordinary page per document, at `/docs/user-guide` and so on, rendered on the server. Links between documents
  must work. Wide tables and code scroll inside themselves. The window manager goes.
  - One list in the code holds each document's file, title and address. The address is the file name in lower case with dashes. Links
    between documents and old `/docs?doc=…` links are looked up in that list. An unknown `?doc=` opens the index, and its value is never
    used as a file path or a redirect target.
  - Only files from this repo are turned into HTML, and that happens at build time. Nothing a visitor sends is.
  - The raw `.md` files keep their public addresses, because others may link to them.

## Words

The audit's table is the base, with "Move a Solana NFT to Bitcoin" replaced. Rules: say "you"; say what happens; explain a term the
first time or do not use it. **Never say that Kiln moves an NFT to Bitcoin.** The inscription must already exist; Kiln burns the NFT and
records which inscription replaces it.

Corrected in the same work:

- `USER_GUIDE.md`: the three steps, no animation or sound, Wen New Standard added.
- `TELEBURN_SUMMARY.md`: it says frozen pNFTs can be burned. The code reports a locked one as a failure and says to unlock it first.
- `CLAUDE.md`, `README.md` and its copy, `API_REFERENCE.md`: step names, and the two RPC methods.
- `INSCRIPTION_METADATA_IMPLEMENTATION_GUIDE.md` leaves the docs index. It calls itself a guide "for AI Coders" to a feature that was
  never built. The file stays in the repo until the operator says otherwise.

## The NFT list and its pictures

**How it works.** `POST /api/nfts` takes a wallet address and returns up to 1,000 NFTs: address, name, picture address or nothing, and whether
the list is complete. It uses `guard()`, a schema in `request-schemas.ts`, and Helius's `getAssetsByOwner`. Names go through `displayText`.
The server drops everything else in the answer. Above 1,000 the page says: "Showing the first 1,000. Paste an address for the others."

**Measured through Helius on 2026-12-23**

| Question | Result |
|---|---|
| Does the owner lookup return each type? | Yes, for all ten recorded NFTs still held in wallets we could read whole or up to 1,000: regular, pNFT, cNFT V1 and V2, print, inscribed, both Wen New Standard ones, FTX, Core (2 other examples) |
| Is one call always complete? | Do not assume so. Two kinds of lookup counted 22 and 41 NFTs for the same wallet |
| Do pictures have a copy on Helius's image server? | 775 of 778 pictures in five wallets, all on `cdn.helius-rpc.com` |
| Do the copies load? | 16 of the 19 that were not rate limited. **21 of 40 were refused with 429** at ten requests at a time |
| How big are they? | Median 346 KB, largest 8 MB. Asking for `width=160` made some small and left one at 881 KB |

**Correction.** An earlier draft said only 1 of 28 NFTs has such a copy. That counted our recorded test data, which comes from the public
Solana endpoint. That endpoint does not add Helius's copies.

**Rules for pictures (ADR-0020)**

1. Only `https://cdn.helius-rpc.com` is allowed, checked on the server and by the page's security policy. An NFT without a copy there shows no
   picture. Never the original address, never our own server as a go-between.
2. Pictures load only when their row is near the screen, a few at a time, without a referrer. A failed one leaves an empty square, no retry.
3. A picture is always an `<img>` in a fixed square. It carries no information the text does not: the row works without it.
4. The cost: Helius's image server sees a visitor's IP address and which NFTs they look at. Today only our server talks to Helius.

Review shows the same picture, taken from the asset that was tested and not from the list.

## Left out: changing the link inside the NFT

The operator asked whether the NFT's link could be changed from Arweave to the inscription. **It cannot help, so it is not in this work.**

- **The burn deletes the record that holds the link.** In the recorded pNFT burn, the metadata account goes from 5,115,600 lamports to 0
  (`tests/fixtures/mainnet/tx-pnft-burn.json`). A regular NFT burns through the same instruction. Changing the link first would only change
  something that is destroyed a moment later.
- **The holder may not change it.** Only the NFT's update authority may, normally its creator. Of the recorded NFTs that Kiln burns, the
  holder is that authority for one, a print, and its record is locked.
- The two types that keep their record after a burn, Wen New Standard and FTX, belong to their issuers in this respect.
- Kiln had this feature until 2026-12-23 (`2e8d2df`, removed in `2a72dda`). It ran after the burn.

What does the job instead: the burn itself names the inscription for good, and `/verify?nft=…` shows both sides at an address people can share.

## Order of work

0. Done on 2026-12-23: `grill-with-threat-model`, in `2026-12-23-ui-redesign-threat-review.md`. Its answers are in this design.
1. The system, the header and the landing page. No burn code is touched.
2. The burn: Choose with the address field, Review, Burn. Then the list and pictures, as their own task on top.
3. `/verify`, `/history`, docs, and the corrected words.
4. A fresh reviewer for step 2 against the safeguard table, then `/code-review`.

**Steps 1 to 3 reach `main` together,** so kiln.hot never shows two looks. Each step deletes what it replaces, including the old
styles, colours and animations.

The operator's first real burns (PICKUP, step 5) test the burn transactions, which this does not change. They need not wait. After this
goes live, burn one more cheap NFT through the new screens.

## How we will know it works

- **Unit tests:** Burn stays off for each missing condition, one test per row of the safeguard table; ticks clear for each cause in rule 1; the
  wallet rule; the stale-result rule; the picture filter and the exact picture hosts (ADR-0020); the kiln's layout keeps KILN inside the opening across a sweep of window sizes.
- **Real NFTs in a browser,** with sending intercepted, using updated `scripts/ui-audit/` scripts: an ordinary NFT, a print with a warning,
  a refusal, a rejected signature, a tampered transaction, no answer, a wallet without SOL, a changed wallet, a reload after sending, a
  failed NFT list, and Back from every step and every Burn state.
- **Sizes:** 320, 390, 768, 1024, 1210 × 612, 1280 × 720 and 1920 wide. No sideways scrolling. Every control is at least 44 px tall.
- **Also:** keyboard only, reduced motion, 200% zoom, landing HTML with JavaScript off, and the production build.
- **By hand, by the operator, before launch:** Safari, a real iPhone, a real wallet. None of these has been tested yet.

## Left to the builder

File and component names, how steps are kept in browser history, how the five or so states of the wallet row are laid out, and the exact
drawing code, as long as the kiln matches the mockup.

## Calls I made, to check while reading

1. Pictures come from Helius's image server only, or not at all.
2. One final tick instead of a warning, a dialog and a tick. Special warnings keep their own.
3. The wallet comes first, and one field both searches and takes an address.
4. The fire line on the Burn button, and the kiln again at the end.
5. No sound at all.
6. The metadata guide leaves the docs index.
7. If the inscription itself was burned on Bitcoin, the user must tick a box to go on. That is stricter than today.
8. Back does nothing while a burn is waiting for an answer.
