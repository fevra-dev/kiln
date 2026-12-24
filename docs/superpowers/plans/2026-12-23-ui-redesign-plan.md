# Kiln UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (the operator's rule:
> implement inline, one task at a time). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Kiln the beehive landing page, a three-step burn with an NFT list, and plain pages that work on a phone, without weakening any
safeguard.

**Architecture:** Every rule that protects the user is a pure function in `src/lib/`, tested in Jest without a browser. Screens only show
what those functions answer. The kiln is our own Canvas 2D code, split into geometry (pure), fire (pure) and painting. Screens are replaced
one at a time on one branch, and the old look is deleted before the branch is offered for merge.

**Tech Stack:** Next.js 15 App Router, React 18, TypeScript strict, Tailwind 3, Zod 4, Jest 29 (node environment), Playwright MCP for browser
checks. No new dependency. Three are removed: `@solana/wallet-adapter-react-ui`, `clsx`, `tailwind-merge`.

**Spec:** `docs/superpowers/specs/2026-12-23-ui-redesign-design.md`. Also read `adr/0020-nft-pictures-from-one-host.md`,
`2026-12-23-ui-redesign-threat-review.md`, `2026-12-23-ui-audit.md` and `2026-12-23-ui-mockup.html` in the specs folder.

## Global Constraints

- `pnpm` only. Safari 15 and macOS 13 are the floor: no `color-mix()`; `100vh` before `100svh`.
- Colours: ground `#000000`, text `#ffffff`, quiet `#c4c4c4`, field `#767676`, line `#3c3c3c` (dividers only), link `#ff4a38` (always
  underlined), fire `#ff2a1a` (black text on it).
- Type: JetBrains Mono, sizes 15, 16, 24, 32 px, weights 400 and 700. Inputs at least 16 px. Sentence case. Spacing in multiples of 8 px. Text
  at most 65 characters wide. Anything pressable at least 44 px tall.
- No emoji, brackets, `$` commands, glow, pulsing or sound. State never depends on colour.
- Never say Kiln moves an NFT to Bitcoin. A name from an NFT never stands inside one of Kiln's sentences.
- IDs: in full on Review and `/verify`; eight characters at each end everywhere else.
- Not touched: `checkBurnTransaction`, `assertAsAccepted`, everything in `src/lib/local-burn/` except the picture field in Task 9.
- No `any` in exports. Default to no comments. Delete what a task replaces in the same task.
- Tests never sign or send. Browser scripts answer `/api/rpc` themselves.
- Before each commit: `pnpm type-check && pnpm test` pass. Commit messages end with the `Co-Authored-By` line in force. A commit that changes
  `pnpm-lock.yaml` also needs a `SECURITY-REVIEW:` trailer (`scripts/check-security-paths.sh`).
- Commits stay on `feat/ui-redesign`. Pushing needs the operator's yes.

## Review Focus

1. The user pastes the whole ordinals.com address, or an ID in capitals: the ID is taken from it. (Task 6)
2. A server or proxy answers with an HTML error page: the user reads a plain sentence, not `Unexpected token <`. (Task 4)
3. Burn is pressed twice quickly: the wallet is asked once. (Task 8)
4. An NFT has no name, or one made only of invisible characters: it is "Unnamed NFT" with its address. (Task 9)
5. The user closes the wallet's window or refuses: "Not burned", ticks cleared, nothing sent. (Task 4)

---

### Task 1: The kiln as code

**Files:**
- Create: `src/lib/kiln/geometry.ts`, `src/lib/kiln/fire.ts`, `src/components/kiln/KilnCanvas.tsx`, `src/components/kiln/FireStrip.tsx`
- Test: `tests/unit/kiln.test.ts`

**Interfaces — Produces:**
```ts
// geometry.ts — device pixels in, device pixels out
export const WORD: readonly string[];          // 5 rows of 27 cells, copied from the mockup's GLYPHS
export interface KilnLayout {
  cols: number; rows: number; cellWidth: number; cellHeight: number; top: number;
  scale: number; wordX: number; wordY: number; // cells
  opening: { cx: number; floor: number; radius: number; height: number; brick: number };
  dome: { half: number; top: number };
}
export function layoutKiln(width: number, height: number, pixelRatio: number): KilnLayout;
// fire.ts
export interface Fire { heat: Float32Array; step(): void }
export function createFire(size: { cols: number; rows: number }, source: FireSource, random?: () => number): Fire;
export type FireSource = { kind: 'word'; layout: KilnLayout } | { kind: 'strip'; strength: () => number };
// components
export function KilnCanvas(props: { className?: string }): JSX.Element;   // role="img" aria-label="KILN burning inside a brick kiln"
export function FireStrip(props: { lit: boolean }): JSX.Element;          // aria-hidden
```

- [x] **Step 0: Branch.** `git switch -c feat/ui-redesign`, then commit the UI specs, ADR-0020, this plan, `scripts/ui-audit/` and `PICKUP.md`
  as `docs: design, threat review and plan for the new look`.
- [x] **Step 1: Write the failing tests**

```ts
const WIDTHS = [280, 320, 360, 390, 430, 560, 700, 768, 900, 1024, 1210, 1280, 1440, 1920, 2560];
const HEIGHTS = [220, 300, 380, 460, 560, 700, 900];
const sizes = WIDTHS.flatMap((w) => HEIGHTS.flatMap((h) => [1, 2].map((d) => [w * d, h * d, d] as const)));

it.each(sizes)('keeps KILN inside the opening at %i x %i @%i', (w, h, d) => {
  const k = layoutKiln(w, h, d);
  const { cx, floor, radius, height } = k.opening;
  const spring = floor - height + radius;
  const left = k.wordX * k.cellWidth;
  const right = left + 27 * k.scale * k.cellWidth;
  const topEdge = k.top + k.wordY * k.cellHeight;
  const rise = Math.max(0, spring - topEdge);
  const halfOpeningAtTop = Math.sqrt(Math.max(0, radius ** 2 - rise ** 2));
  expect(Math.abs((left + right) / 2 - cx)).toBeLessThanOrEqual(1);
  expect((right - left) / 2).toBeLessThan(halfOpeningAtTop);
  expect(topEdge).toBeGreaterThan(floor - height);
});
it('fills about 76% of the opening in the operator’s window', () => {/* 1210x420@2: ratio between 0.70 and 0.82 */});
it('fills about 87% on a phone', () => {/* 390x420@2: ratio between 0.80 and 0.92 */});
it('is hot at the word and cold above the opening after 140 steps', () => {/* seeded random */});
it('a strip with strength 0 has no heat after 140 steps', () => {});
```
  `ratio` is word width over `2 * radius`.
- [x] **Step 2:** `pnpm test tests/unit/kiln.test.ts` fails: modules not found.
- [x] **Step 3: Port `layoutKiln`** from the mockup's `size()` and `place()` for `shape: 'dome'` only, with these rules: `T = 2.1 * ch`,
  `ch = 1.85 * cw`, `floor = H - ch`, dome half `min(W/2 - 2, 1.06 * floor)`, radius `min(half - 1.5T, .72 * floor)`, height `min(.8 * floor, 2.3 * radius)`,
  `span = 31 + 4.5 * clamp((r/floor - .5)/.2)`, `scale = max(2, round(2r / (9d) / span))`, `cw = 2r / (span * scale)`, eight rounds, then the parity fix.
  If a size in the sweep fails, change the rule, not the sweep.
- [x] **Step 4: Port `createFire`** from `spread()`; `random` defaults to `Math.random`. Tests pass.
- [x] **Step 5: Write `KilnCanvas`** from `bricks()`, `build()`, `door()`, `outline()`, `draw()`. Decisions: `ResizeObserver` for size; pixel ratio capped
  at 2; 22 frames a second through `requestAnimationFrame`; stops on `visibilitychange` and when an `IntersectionObserver` says it is off
  screen; under `prefers-reduced-motion: reduce` it draws once after 140 steps; the font family is read with
  `getComputedStyle(document.documentElement).getPropertyValue('--font-jetbrains-mono')` and drawing starts after `document.fonts.load(...)`
  settles, whether or not it succeeded; if `getContext('2d')` is null it renders nothing. `FireStrip` shares the character sheet and the
  reduced-motion rule, 24 px high.
- [x] **Step 6:** `pnpm type-check && pnpm test`. Commit `feat(ui): the kiln, drawn in code`.

### Task 2: The system and the landing page

**Files:**
- Create: `src/components/ui/{PageHeader,Button,TextLink,Field,Notice,Details,ShortId}.tsx`, `public/share.png`
- Modify: `tailwind.config.ts`, `src/app/globals.css`, `src/app/layout.tsx`
- Replace: `src/app/page.tsx` (becomes a server component)

**Interfaces — Produces:**
```ts
PageHeader(): JSX.Element
Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { missing?: string })  // missing: outline style, aria-disabled, text beside it
buttonClass: string                                   // for links that look like the main button
TextLink(props: { href: string; children: ReactNode }) // adds rel="noopener noreferrer" target="_blank" for https
Field(props: { id: string; label: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>)
Notice(props: { title: string; children?: ReactNode }) // white-edged box, bold title
Details(props: { summary: string; children: ReactNode })
ShortId(props: { value: string; full?: boolean })      // 8…8, copy button, title= whole value
```
Tailwind colours `ground ink quiet field line link fire` and sizes `sm 15px, base 16px, lg 24px, xl 32px` are added beside the old names, which
Task 12 deletes.

- [ ] **Step 1: Tokens and parts.** `ShortId` replaces `CopyButton` in new code. `:focus-visible` is a 2 px white outline, 2 px away.
- [ ] **Step 2: Landing page.** Exact copy: h1 `Solana → Bitcoin`; `Teleburn your NFT. Permissionless. Permanent.`; button `Start a teleburn` →
  `/teleburn`; links `Check an NFT` → `/verify`, `My teleburns` → `/history`. The kiln takes the free height, at least 200 px. Below 900 px the
  text sits above the buttons. `min-height`, never a fixed height, so it can scroll.
- [ ] **Step 3: Metadata.** Title `Kiln: teleburn a Solana NFT to Bitcoin`. Description `Burn a Solana NFT and record which Bitcoin inscription replaces
  it, in one transaction. You sign it in your own wallet.` Large share card with `/share.png`, 1200 × 630, a screenshot of the kiln and headline.
- [ ] **Step 4: Check in the browser** with a rewritten `scripts/ui-audit/sweep-pages.js` (production build, port 3111). Pass means: no scroll in either
  direction at 320×560, 390×740, 390×844, 768×1024, 1024×768, 1210×612, 1210×709, 1280×720, 1920×1000; every link and button at least 44 px tall;
  at 1210×400 the page scrolls and the button can be reached. Look at each screenshot.
- [ ] **Step 5:** `curl -s localhost:3111 | grep -c 'Start a teleburn'` prints at least 1 (control: `grep -c 'Kiln'`). Reduced motion: two screenshots one
  second apart are identical; without it they differ.
- [ ] **Step 6:** Commit `feat(ui): one landing screen`.

### Task 3: What Review needs before it may burn

**Files:**
- Create: `src/lib/review-gate.ts`
- Modify: `src/lib/inscription-preflight/{types,indexers,index}.ts` (`burned: boolean | null`; null when `charms` is not an array)
- Test: `tests/unit/review-gate.test.ts`, `tests/unit/inscription-preflight-indexers.test.ts`

**Interfaces — Produces:**
```ts
export type Tick = 'solana-data' | 'reprint' | 'reissue' | 'few-confirmations' | 'mempool' | 'bitcoin-unreachable'
  | 'inscription-burned' | 'final';
export type Block = 'testing' | 'test-failed' | 'wallet-off' | 'wallet-changed' | 'checking-bitcoin' | 'inscription-not-found';
export interface ReviewFacts {
  wallet: string | null; testedWallet: string; mint: string; inscriptionId: string;
  report: DryRunReport | null; testError: string | null;
  bitcoin: { state: 'loading' | 'success' | 'error'; result: PreflightResponse | null };
}
export function reviewGate(facts: ReviewFacts): { block: Block | null; ticks: Tick[] };
export function mayBurn(facts: ReviewFacts, accepted: ReadonlySet<Tick>): boolean;
```
`ticks` is in the order above, and `final` is always last. `mempool` counts as accepted only when the user typed `MEMPOOL` exactly.

- [ ] **Step 1: Write the failing tests.** Start from one good set of facts (report without error, 6 confirmations, `burned: false`) and assert
  `ticks` equals `['final']` and `mayBurn` is true with `final`, false with an empty set. Then one test per row, each changing one fact:

| Changed fact | Expected |
|---|---|
| `report: null` / `testError: 'x'` / `report.error: 'x'` | `testing` / `test-failed` / `test-failed` |
| report for another mint, or another inscription | `testing` |
| `wallet: null` / another wallet | `wallet-off` / `wallet-changed` |
| Bitcoin `loading`, also with an old result present | `checking-bitcoin` |
| result for another ID | `checking-bitcoin` |
| `not_found` | `inscription-not-found` |
| `all_unreachable`, and state `error` | tick `bitcoin-unreachable` |
| 0 / 1 / 5 / 6 confirmations | `mempool` / `few-confirmations` / `few-confirmations` / none |
| `burned: true` / `burned: null` | tick `inscription-burned` for both |
| `solanaInscriptions` not empty, `reprintableNumber`, `reissuableBy` | their own tick |

  Then: for facts that need every tick possible together, `mayBurn` is false for each set with one tick left out. And
  `burned` is `null` when an indexer sends no `charms`, `false` for `charms: []`, `true` for `charms: ['burned']`.
- [ ] **Step 2:** Run, see them fail. **Step 3:** Implement. **Step 4:** Run, see them pass. In `InscriptionPanel.tsx` change the old note to
  `result.burned !== false`, so the old screen is right until Task 7 deletes it.
- [ ] **Step 5: Mutation check** (this is a control): with `~/Apps/WORKFLOW/scripts/mutate.sh`, remove each `block` and each `tick` line once. Every removal must
  fail a test.
- [ ] **Step 6:** Commit `feat(burn): one function decides whether Review may burn`.

### Task 4: Sending a burn, and remembering it

**Files:**
- Create: `src/lib/send-burn.ts`, `src/lib/pending-burn.ts`, `src/lib/post-json.ts`
- Modify: `src/lib/confirm-signature.ts`
- Test: `tests/unit/send-burn.test.ts`, `tests/unit/pending-burn.test.ts`, `tests/unit/small-helpers.test.ts`

**Interfaces — Produces:**
```ts
// post-json.ts — throws Error with the server's `error`, or "Kiln's server did not answer properly. Try again."
export function postJson<T>(path: string, body: unknown): Promise<T>;
// confirm-signature.ts — 'absent' only with searchHistory, when the last poll was answered and had no such transaction
export type Confirmation = 'confirmed' | 'failed' | 'unknown' | 'absent';
export function confirmSignature(connection, signature, options?: { timeoutMs?; intervalMs?; searchHistory?: boolean }): Promise<Confirmation>;
// pending-burn.ts — sessionStorage key 'kiln_pending_burn', Zod-checked on read; unreadable or invalid means null and is removed
export interface PendingBurn { signature: string; mint: string; inscriptionId: string; name: string | null; sentAt: number }
export function savePendingBurn(burn: PendingBurn): void;   // never throws
export function readPendingBurn(): PendingBurn | null;
export function clearPendingBurn(): void;
export function mayStartOver(sentAt: number, now: number, last: Confirmation): boolean; // now - sentAt >= 180_000 && last === 'absent'
// send-burn.ts
export type BurnOutcome =
  | { status: 'not-sent'; reason: string } | { status: 'wallet-changed' }
  | { status: 'failed' | 'unanswered' | 'confirmed'; signature: string };
export function sendBurn(args: {
  burn: ExpectedBurn; name: string | null; accepted: BurnDisclosures;
  currentWallet: () => string | null;
  signTransaction: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
  connection: Pick<Connection, 'sendRawTransaction' | 'getSignatureStatuses'>;
  onSent: (signature: string) => void;
}): Promise<BurnOutcome>;
export type BurnView = 'waiting' | 'sending' | BurnOutcome['status'];
export function onBack(view: BurnView): 'stay' | 'review' | 'restart';
```

- [ ] **Step 1: Write the failing tests.** Move the logic of `Step4Execute.tsx:59-125` unchanged where it is right (`wasRefused` included). Assert:
  - A transaction from the server that burns another NFT, or has another memo: `signTransaction` is never called; `not-sent`.
  - Disclosures that differ from `accepted`: never signed; `not-sent`.
  - Wallet differs before the request, and separately after it: never signed; `wallet-changed`.
  - `signTransaction` rejects: `not-sent`, `sendRawTransaction` never called, no pending record.
  - The pending record exists at the moment `sendRawTransaction` is called.
  - A `SendTransactionError` that is a refusal: `not-sent`, record cleared. "already been processed" and a network error: goes on to confirm.
  - Confirmed and failed clear the record. No answer keeps it.
  - `onBack`: `waiting`, `sending`, `unanswered` → `stay`; `not-sent`, `wallet-changed`, `failed` → `review`; `confirmed` → `restart`.
  - `mayStartOver`: false at 179,999 ms with `absent`; true at 180,000 with `absent`; false at 180,000 with `unknown`.
  - `confirmSignature` with `searchHistory` passes `{ searchTransactionHistory: true }`; every poll throwing gives `unknown`, not `absent`.
  - `readPendingBurn` returns null for bad JSON, a bad address, and a bad inscription ID.
  - `postJson` with an HTML 502 gives the plain sentence; with `{ error: 'x' }` and 400 gives `x`.
- [ ] **Step 2:** Run, see them fail. **Step 3:** Implement. **Step 4:** Run, see them pass.
- [ ] **Step 5: Mutation check** on the four "never signed" tests and the record order.
- [ ] **Step 6:** Commit `feat(burn): send a burn in one tested place and survive a reload`.

### Task 5: Connecting a wallet

**Files:**
- Modify: `src/components/wallet/WalletProviders.tsx`, `next.config.js`, `package.json`, and every importer of the old button
  (`rg -l "WalletButton|WalletMultiButton" src`), which shows `WalletRow` until its own task replaces it
- Create: `src/components/wallet/WalletRow.tsx`, `src/lib/wallet-problem.ts`
- Delete: `src/components/wallet/WalletButton.tsx`
- Test: `tests/unit/wallet-problem.test.ts`, `tests/unit/content-security-policy.test.ts`

**Interfaces — Produces:** `WalletRow(): JSX.Element`; `walletProblem(error: unknown): string`; `useWalletProblem(): string | null`. The policy
test calls the `headers()` function that `next.config.js` already exports.

- [ ] **Step 1: Failing tests.** `walletProblem`: refused (`WalletConnectionError`, or code 4001) → `You closed the request or refused it. Nothing happened.`;
  `WalletNotReadyError` → `No wallet found. Install one, or on a phone open kiln.hot in your wallet's browser.`; anything else →
  `The wallet did not connect. Try again.` Policy: `style-src` is exactly `'self' 'unsafe-inline'`, `font-src` exactly `'self'`.
- [ ] **Step 2: Implement the connection.** The library's facts, read in its source: with `autoConnect={true}` a returning visitor's wallet opens
  by itself; `select()` does nothing when the name is already chosen; on an iPhone the redirect must happen inside the press. So:
  - `autoConnect` is one stable function that answers true only after a press on this page (a ref).
  - Pressing a wallet: if it is `Loadable`, call its `adapter.connect()` directly in the press; if it is already the chosen one, call
    `connect()`; else set the ref and `select(name)`.
  - `onError` stores `walletProblem(error)` in a context; the next press clears it. With `onError` set, the library no longer opens a tab.
- [ ] **Step 3: `WalletRow`.** Connected: wallet name, `ShortId`, `Disconnect`. Not connected: `Connect a wallet` and one button per wallet that is
  `Installed` or `Loadable`; none → the "No wallet found" sentence. Connecting: `Waiting for your wallet…`.
- [ ] **Step 4:** `pnpm remove @solana/wallet-adapter-react-ui clsx tailwind-merge`. `rg -n "react-ui|clsx|tailwind-merge" src` finds nothing (control:
  `rg -c "wallet-adapter-react" src` finds some).
- [ ] **Step 5: Browser:** with the fake wallet of `walk-burn.js`: one press connects; a reload opens no wallet; pressing the same wallet after
  the reload connects; a rejecting wallet shows the sentence.
- [ ] **Step 6:** Commit `feat(wallet): one press connects, and failures say so`, with a `SECURITY-REVIEW:` trailer for the lockfile.

### Task 6: The burn page and Choose

**Files:**
- Create: `src/components/burn/{BurnPage,ChooseStep}.tsx`, `src/lib/burn-input.ts`
- Replace: `src/app/teleburn/page.tsx`
- Delete: `src/components/teleburn/TeleburnForm.tsx`, `src/components/wizard/{Step1Connect,WizardLayout}.tsx`, `src/components/preflight/InscriptionStatusRow.tsx`
- Modify: `src/app/api/rpc/route.ts` (drop `getBalance`), `tests/unit/api-routes.test.ts`
- Test: `tests/unit/burn-input.test.ts`

**Interfaces:**
- Consumes: `WalletRow`, `readPendingBurn`, `onBack`, `useInscriptionPreflight`, `Field`, `Button`.
- Produces in `burn-input.ts`: `inscriptionIdFrom(text: string): string`; `interface Choice { mint: string; inscriptionId: string }`. The two old
  steps that stay for now import `Choice` instead of `TeleburnFormData`.
- Produces:
  `ChooseStep(props: { choice: Choice; onChange(c: Choice): void; onReview(): void })`. `BurnPage` holds `choice`, the step and the burn view.

- [ ] **Step 1: Failing tests.** `inscriptionIdFrom`: trims; lowers an ID in capitals; takes the ID out of `https://ordinals.com/inscription/<id>` and
  `https://ordinals.com/content/<id>`; leaves everything else as typed, including the same path on another host. `/api/rpc`: `getBalance` answers
  400 and `getSignatureStatuses` 200.
- [ ] **Step 2: `BurnPage`.** Steps `Choose, Review, Burn` with `aria-current="step"`. Moving on calls `history.pushState({ step })`; `popstate` asks
  `onBack` while the Burn step shows, and pushes the state again for `stay`. A pending burn found on load opens the Burn step. A new step
  moves focus to its `h1` (`tabIndex={-1}`). The page reads nothing from its address. Until Tasks 7 and 8, Review and Burn show the old
  `Step3Preview` and `Step4Execute`.
- [ ] **Step 3: `ChooseStep`** with the wallet row, an address field and the inscription field, copy as in the spec. `Review` says what is missing: `Connect a
  wallet`, `Add the NFT's address`, `Add the inscription ID`, or `That inscription was not found on Bitcoin`. The list comes in Task 9.
- [ ] **Step 4: Browser:** type both, Review, browser Back, page Back: both texts are still there each time. `/teleburn?mint=…&inscriptionId=…` leaves
  both fields empty.
- [ ] **Step 5:** Commit `feat(burn): Choose, and Back that keeps what you typed`.

### Task 6b: The button that burns, and the small kiln

Added on 2026-12-24. Read "Motion" in the spec, then `docs/superpowers/specs/2026-12-24-burn-motion-round-2.html` for the drawing rules.

**Files:**
- Create: `src/lib/kiln/burn-through.ts`, `src/components/kiln/{BurnButton,SmallKiln,Working}.tsx`
- Modify: `src/lib/kiln/fire.ts` (a source for the button and one for the small kiln)
- Delete: `src/components/kiln/FireStrip.tsx` and its `strip` source; no page uses them
- Test: `tests/unit/kiln.test.ts`, `tests/unit/burn-button.test.tsx`

**Interfaces — Produces:**
```ts
// burn-through.ts — pure
export const BURN_MS = 2_000;
export type CellState = 'whole' | 'burning' | 'gone';
export function cellAt(x: number, y: number, size: { cols: number; rows: number }, elapsedMs: number): CellState; // from both ends
// BurnButton.tsx
export type ButtonState = 'ready' | 'wallet' | 'sent' | 'unanswered' | 'burned' | 'not-burned';
export function BurnButton(props: { state: ButtonState; address: string; missing?: string; onPress(): void; onBurnedAway(): void }): JSX.Element;
export function SmallKiln(props: { size: 72 | 112; level: 'full' | 'low' }): JSX.Element; // aria-hidden
export function Working(props: { children: string }): JSX.Element; // role="status"; kiln after 400 ms, "Still working." after 5 s
```

- [ ] **Step 1: Failing tests.** `cellAt`: every cell is `whole` at 0 and `gone` at `BURN_MS`; no cell goes backwards; the outer columns are gone before
  the middle ones. `BurnButton` with a canvas that cannot draw: only `ready` without `missing` calls `onPress`; the DOM button carries the words of each state;
  `onBurnedAway` is called once, only for `burned`, by a timer. `Working`: the sentence is there at once, the kiln after 400 ms and not after 399.
- [ ] **Step 2: Implement.** Reuse `animateCanvas` and `createFlamePainter`. The button is a real `button` under the canvas.
- [ ] **Step 3: Browser,** through a temporary page: every state at 320, 390 and 1210 px, reduced motion, keyboard, a tab hidden while it burns.
- [ ] **Step 4:** Commit `feat(kiln): a button that burns and a small kiln`.

### Task 7: Review

**Files:**
- Create: `src/components/burn/{ReviewStep,ReviewNotices,InscriptionPreview,TechnicalDetails}.tsx`, `src/lib/hooks/useReview.ts`,
  `src/lib/review-text.ts`
- Delete: `src/components/wizard/Step3Preview.tsx`, `src/components/teleburn/`, `src/components/ui/Skeleton.tsx`, and in `src/components/preflight/` all but
  `ContentRenderer.tsx`
- Test: `tests/unit/review-text.test.ts`

**Interfaces:**
- Consumes: `reviewGate`, `mayBurn`, `postJson`, `BurnButton`, `Working`, `ContentRenderer`. `BurnPage` renders the one `BurnButton`, so that it stays
  in place when Review turns into Burn.
- Produces: `useReview(choice: Choice, wallet: string): { facts: Omit<ReviewFacts, 'wallet'>; run: number; runAgain(): void }`;
  `ReviewStep(props: { choice: Choice; onBurn(accepted: BurnDisclosures, name: string | null, testedWallet: string): void; onBack(): void })`;
  `tickText(tick: Tick, facts: ReviewFacts): { title: string; body: string[]; confirm: string }` in `src/lib/review-text.ts`.

- [ ] **Step 1: Failing test:** `tickText` for every `Tick` returns a title and a confirm sentence without emoji or all-capital words other than `MEMPOOL`,
  `FTX` and `NFT`, and never contains `report.nftName`, given a report whose name is `Spam (7xKX) for good`. Texts are today's
  (`ReprintNotice`, `ReissueNotice`, `SolanaInscriptionNotice`, `InscriptionPanel`) in sentence case. New: `inscription-burned` for true: `This inscription was
  burned on Bitcoin`; for null: `We could not tell whether this inscription was burned on Bitcoin`; confirm: `I still want my NFT to point to it.`
  `final`: `I understand`.
- [ ] **Step 2: `useReview`.** One run starts both requests, `/api/tx/simulate` and `/api/inscription/preflight`. A new run, choice or wallet aborts the old
  one. `ReviewStep` keeps its ticks in a component with `key={run}`, so a new run cannot keep one. Retry for Bitcoin is a new run.
- [ ] **Step 3: `ReviewStep`** as sketched in the spec: whole IDs, name on its own line, `Unnamed NFT` without one, fee, notices, then
  `This destroys NFT <8…8> for good and records inscription <8…8> in its place. Nobody can undo it.`, the final tick, `Burn this NFT`, `Back`,
  `Your wallet asks you once more after this.` A block shows its reason in place of the button. `TechnicalDetails` holds instructions, compute
  units, logs, SHA-256 and the receipt download.
- [ ] **Step 4: Browser,** real simulations: an ordinary NFT; the reprintable print; the FTX NFT; a refused position. After "Retry" and after a wallet
  change every box is empty. An 80-character name at 320 px does not push the address away.
- [ ] **Step 5:** Commit `feat(burn): one Review screen`.

### Task 8: Burn, and the end

**Files:**
- Create: `src/components/burn/BurnStep.tsx`
- Delete: `src/components/wizard/`, `src/components/ui/BurnCelebration.tsx`, `src/lib/event-logger.ts`, `public/sfx/`
- Test: `tests/unit/send-burn.test.ts`

**Interfaces — Consumes:** `sendBurn`, `confirmSignature`, `mayStartOver`, `clearPendingBurn`, `BurnButton`, `SmallKiln`.
`BurnStep(props: { start: { burn; name; accepted } | { pending: PendingBurn }; onView(view: BurnView): void; onReviewAgain(): void; onRestart(): void })`.

- [ ] **Step 1: Failing test:** two calls of the exported `once(sendBurn)` wrapper before the first settles call `signTransaction` once.
- [ ] **Step 2: Implement** the six states with the exact sentences and actions of the spec's table. `Check again` polls with `searchHistory: true`;
  `Review again` appears only when `mayStartOver` is true. `wallet-changed` goes to Review with `The wallet changed, so nothing was signed.`
- [ ] **Step 3: The end:** small kiln, `Your NFT is burned.`, `From the ashes:` with the inscription as `ShortId`, `See the proof` →
  `/verify?nft=<mint>`, `Burn another NFT`. Memo and signature under `Technical details`.
- [ ] **Step 4: Browser,** sending intercepted: confirmed; refused signature; tampered transaction (the script changes the memo in the answer of
  `/api/tx/burn-memo`: the wallet is never asked); failed on chain; no answer, then Back, then reload: still the Burn step; clock moved
  forward 3 minutes with `null` status: `Review again` appears; a wallet without SOL is told so in Review.
- [ ] **Step 5:** Commit `feat(burn): Burn, with an honest end`.

### Task 9: The NFT list and its pictures (ADR-0020)

**Files:**
- Create: `src/app/api/nfts/route.ts`, `src/lib/nft-picture.ts`, `src/lib/nft-list.ts`, `src/lib/nft-search.ts`, `src/lib/picture-queue.ts`,
  `src/components/burn/{NftPicker,NftPicture}.tsx`
- Modify: `src/lib/request-schemas.ts` (`nftListRequestSchema = z.object({ wallet: address })`), `src/lib/local-burn/types.ts` (`DasAsset.content.files[].cdn_uri?: string`;
  `BuiltBurnTx.nftPicture: string | null`), `build-burn-memo-tx.ts`, `dry-run.ts` (`nftPicture`), `next.config.js`, `ChooseStep.tsx`, `ReviewStep.tsx`
- Test: `tests/unit/nft-list.test.ts`, `tests/unit/api-routes.test.ts`, `tests/unit/content-security-policy.test.ts`

**Interfaces — Produces:**
```ts
export function pictureUrl(asset: Pick<DasAsset, 'content'>): string | null;
export interface ListedNft { id: string; name: string | null; picture: string | null }
export function listNfts(rpcUrl: string, wallet: string): Promise<{ nfts: ListedNft[]; complete: boolean }>;
export function searchNfts(nfts: ListedNft[], query: string): { address: string | null; matches: ListedNft[] };
export function repeatedNames(nfts: ListedNft[]): ReadonlySet<string>;   // ids
export function createQueue(limit: number): (job: () => Promise<void>) => Promise<void>;
```

- [ ] **Step 1: Failing tests.**
  - `pictureUrl` accepts `https://cdn.helius-rpc.com/cdn-cgi/image//https://arweave.net/x` and returns it with `/cdn-cgi/image/width=192/`. It returns null for:
    `http:`, `https://cdn.helius-rpc.com@evil.com/x`, `https://user@cdn.helius-rpc.com/x`, `https://cdn.helius-rpc.com:8443/x`,
    `https://cdn.helius-rpc.com.evil.com/x`, `javascript:alert(1)`, a number, no files.
  - `listNfts` calls `getAssetsByOwner` with `{ ownerAddress, page: 1, limit: 1000 }`; leaves out `burnt: true`; `complete` is false at exactly 1,000 returned
    items and true at 999; the answer has only `id`, `name`, `picture`; a name of invisible characters is null.
  - `searchNfts`: part of a name in any case; a valid address gives `address` also when the list lacks it; an NFT whose *name* is another NFT's
    address does not win over that address; empty query returns all.
  - `repeatedNames`: `Utopia #DL7` and `utopia  #dl7` count as the same; two unnamed NFTs do not.
  - `createQueue(4)`: never more than 4 at once; a failed job frees its place.
  - Policy: `img-src` is exactly `'self' data: https://ordinals.com https://turbo.ordinalswallet.com https://cdn.helius-rpc.com`.
  - `/api/nfts` joins the shared route tests (shutdown, origin, limit of 10 a minute, malformed body).
- [ ] **Step 2:** Run, see them fail. **Step 3:** Implement. **Step 4:** Run, see them pass. `nftPicture` is not a disclosure and stays out of `assertAsAccepted`.
- [ ] **Step 5: `NftPicker`** replaces the address field. While the list loads: `Working` with `Reading the NFTs in your wallet…`. Label `Search by name, or paste an address`. Six rows, then `Show more` adds 24. A row is a `button`: picture 64 px,
  name, `8…8`, and `Same name as another NFT here`. A choice folds the list to one NFT with `Change`. Texts: `This wallet holds no NFTs that we can
  list. You can paste an address.`, `The list did not load. You can paste an address.`, `Showing the first 1,000. Paste an address for the others.`
  A list for another wallet is dropped. `NftPicture`: `<img>` with fixed size, `alt=""`, `referrerPolicy="no-referrer"`, `loading="lazy"`, the queue of 4, empty square on error,
  no retry.
- [ ] **Step 6: Browser** with the public wallet of the recorded regular NFT (about 248 NFTs): list, search, paste an address that is not listed, choose, Review shows
  the same NFT and picture; image requests go to no other host; server answering 503 still allows pasting.
- [ ] **Step 7:** `pnpm simulate:burns` still succeeds for the same NFTs as on `main`. Commit `feat(burn): choose an NFT from your wallet`.

### Task 10: Check an NFT, and My teleburns

**Files:** Replace `src/app/verify/page.tsx`, `src/app/history/page.tsx`. Create `src/lib/verify-text.ts`. Delete `src/components/ui/CopyButton.tsx`.
Test: `tests/unit/verify-text.test.ts`.

**Interfaces — Produces:** `verifyText(status: VerifyResult['status']): { title: string; detail: string }`.

- [ ] **Step 1: Failing test:** the five titles are `Teleburned to Bitcoin`, `Teleburned, but a copy exists`, `Burned, but not teleburned`, `Not burned`, `Could not tell`; details
  are today's; `active` adds `If you burned it in the last few minutes, check again shortly.`
- [ ] **Step 2: `/verify`.** While it checks: `Working` with `Reading its history on Solana…`. `?nft=` is checked with `isValidPublicKey`, fills the field and checks once; an invalid one shows `That is not a valid Solana
  address.` and sends nothing. A check by hand puts the address in the URL with `replaceState`. The result shows the whole address first, then `This is
  about this address. Names and pictures can be copied.`
- [ ] **Step 3: `/history`.** `WalletRow`, then a list: NFT, inscription, date, `Proof` → `/verify?nft=`. Keep the long-history notice and the download.
- [ ] **Step 4: Browser:** a teleburned, a living and a burned NFT by link; 320 and 390 px. Commit `feat(ui): proofs you can link to`.

### Task 11: Docs as pages, and true words

**Files:** Create `src/lib/docs.ts`, `src/app/docs/[slug]/page.tsx`. Replace `src/app/docs/page.tsx`. Delete `src/components/docs/`. Modify `public/docs/{USER_GUIDE,TELEBURN_SUMMARY,API_REFERENCE}.md`,
`README.md`, `CLAUDE.md`, then `cp README.md public/README.md`. Test: `tests/unit/docs.test.ts`.

**Interfaces — Produces:**
```ts
export interface Doc { slug: string; file: string; title: string; summary: string; group: 'Using Kiln' | 'For developers' }
export const DOCS: readonly Doc[];                       // seven: the metadata implementation guide is left out
export function docForPath(path: string): Doc | null;    // '/docs/USER_GUIDE.md', './USER_GUIDE.md', './public/docs/…', '/README.md'
export function renderDoc(doc: Doc): Promise<string>;    // reads public/, returns HTML
```
Slugs: `user-guide readme teleburn-summary teleburn-spec-v1-0 inscription-metadata-spec api-reference integration-guide`.

- [ ] **Step 1: Failing tests:** `docForPath` for each form above; null for `/docs/../../.env.local`, `https://evil.com`, `''`. For every doc: rendered HTML has
  one `h1`, no `<img`, heading ids that every `#link` in it resolves to, and every other link is a listed slug, `/docs`, a page of the site,
  or `https:`. `./LICENSE` becomes `https://github.com/fevra-dev/kiln/blob/main/LICENSE`.
- [ ] **Step 2: Implement** with `marked` and a renderer of our own for headings, links and images (dropped). `generateStaticParams`, `dynamicParams = false`. The index is a server
  component: `searchParams.doc` → `docForPath` → `redirect('/docs/<slug>')`, else the index. It also links GitHub (`https://github.com/fevra-dev/kiln`) and Twitter.
  Tables and code blocks scroll inside themselves.
- [ ] **Step 3: Words,** as the spec's "Corrected in the same work" lists them. In the user guide add: `Pictures in the NFT list come from Helius, our data provider. It can see your IP address and which pictures you load.`
  In `CLAUDE.md`: the new steps, `review-gate.ts` and `send-burn.ts` as the owners of the safeguards, two RPC methods, ADR-0020. `A new warning belongs in BurnDisclosures` also names `Tick`.
- [ ] **Step 4:** `pnpm build` lists the seven pages as static. `cmp README.md public/README.md` is silent. Browser at 320 and 390 px: no sideways scroll on any page;
  `/docs?doc=/docs/USER_GUIDE.md` lands on `/docs/user-guide`. Commit `feat(docs): ordinary pages`.

### Task 12: Delete the old look, check everything

**Files:** Modify `src/app/globals.css`, `tailwind.config.ts`; delete what nothing uses. Update `scripts/ui-audit/`, `PICKUP.md`, `LESSONS.md`.

- [ ] **Step 1:** Remove every old colour, animation and class (`matrix`, `terminal`, `glow`, `glitch`, `flicker`). `rg -n "matrix-|terminal-|glow|<style jsx" src` finds nothing
  (control: `rg -c "bg-ground" src`). For each file in `src/components` and `src/lib`, `rg` its name in `src` and `scripts`; delete what has no importer.
- [ ] **Step 2: Full walk** on the production build: every burn state, every page, at 320, 390, 768, 1024, 1210×612, 1280×720, 1920. No sideways scroll, no control under 44 px, no
  console error, no request to a host outside the policy. Then keyboard only, 200% zoom, reduced motion. Look at every screenshot.
- [ ] **Step 3: Gate:** `pnpm type-check > /tmp/t.log 2>&1; echo $?`, the same for `pnpm test`, `pnpm lint`, `pnpm build` and `bash .githooks/lint-gate.sh`. All print 0.
- [ ] **Step 4:** `LESSONS.md`: test data recorded from another provider hid a fact about this one (the picture count). `PICKUP.md`: state, and the operator's list below. Commit
  `chore(ui): remove the old look`.

### Task 13: Fresh reviewer, then merge

- [ ] **Step 1:** One fresh `reviewer` agent gets the branch as a proposal, the spec's safeguard table and the threat review's answers. It must try to reach the wallet with each
  safeguard unmet, and name a control for each claim.
- [ ] **Step 2:** `/code-review` on the branch, then `/attack` on `/api/nfts`, `/verify?nft=`, the pending burn and Review. Fix, and test what was fixed.
- [ ] **Step 3: Operator, on a preview build:** Safari on the Mac, a real iPhone in Safari and in Phantom's browser, a real wallet up to the signing window, then refuse.
- [ ] **Step 4:** Ask the operator before pushing and opening the PR. After it is live: check `kiln.hot`, then one cheap real burn through the new screens.
