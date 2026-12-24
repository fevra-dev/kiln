# Lessons

Newest first. Words marked with * are in the glossary at the bottom.

## 2026-12-24 — The new look

### 21. An error we call "expected" is an error we stop seeing

**What happened.** Review shows the Bitcoin inscription inside Kiln. ordinals.com began to refuse that, so people saw a broken-page icon. Our browser
scripts had seen it on every run. They skipped it, because a comment said that ordinals.com refuses automated browsers.

**Why it was dangerous.** The picture is how people see that they chose the right inscription, and a burn is final. All 800 tests passed, and it went live.

**What we do now.** The art comes from a host that answers, and the scripts skip only two errors by name: scripts we block ourselves, and Kiln's own 403.
Before calling an error expected, look at the screen it happens on.

### 20. A build that asks the internet can fail without a change

**What happened.** The first preview of the new look did not build. Next.js downloads the typeface from Google during every
build, and that one time the answer was not in the form it expects. The same code built fine on this Mac.

**Why it was dangerous.** An urgent fix could have been held up by a company that has nothing to do with Kiln.

**What we do now.** The font is a file in the repo, and a lint rule refuses the old way. The Node version is set in one place,
`package.json`: Vercel had moved to 26 by itself, GitHub ran 20 and the tests here ran on 22.

### 19. Leaving a page does not stop what it started

**What happened.** Back was blocked while a burn waited for the wallet, and that was tested. The "Docs" link at the top of
the same page was not. Whoever used it left the burn running with no screen to show it. Coming back, they could start a
second burn of the same NFT with another inscription, and then approve the older one by mistake.

**Why it was dangerous.** A burn is final, and this one could have recorded the wrong inscription. All 787 tests passed. A
reviewer who had not written the code found it by asking for every way off the page, not only the one we had named.

**What we do now.** A burn asks whether its page is still open before the wallet is asked, and again before anything is
sent. An approval that arrives later is thrown away. The rule sits with the burn, so a new link cannot get around it.

### 18. A list can be full and still be empty

**What happened.** Kiln was going to ask Helius for the first 1,000 NFTs of a wallet, as planned. For 2 of 22 real wallets,
all 1,000 were NFTs burned long ago, so somebody with living NFTs would have read that the wallet has none. The test
wallets chosen by hand all worked. It showed only when every wallet in our recorded test data was tried.

**What we do now.** Ask the service to leave burned NFTs out, instead of removing them after they have used up the page.
Try a new request on every real example we have, not on one or two that look typical.

### 17. A test can fail because of the test

**What happened.** While the new screens were compared with the old code, four burns gave different answers. Nothing was
wrong with them: four checks ran at once and Helius refused some requests as too many. Another check counted pictures
before they had time to load and reported most of them missing.

**Why it was dangerous.** Both looked like bugs in Kiln. "Fixing" them would have changed code that worked.

**What we do now.** Before changing the code, repeat a surprising result alone and slowly, and read the actual error.

## 2026-12-23 — Bubblegum V2

### 16. Measure the real thing instead of estimating it

**What happened.** A Solana transaction can hold 1,232 bytes. To spot compressed NFTs whose burn would not fit, Kiln used
a formula with a guessed starting size. The guess was too low, so some burns that were too big passed the check and
would have failed later with a technical error. No NFT was at risk, but the message would have been confusing.

**What we do now.** Build the transaction and measure it. The test tries every size from smallest to largest and checks
that the refusal starts exactly where the limit is.

## 2026-12-23 — Print editions

### 15. "The latest few" is a list strangers can fill

**What happened.** To burn a print, Kiln must find the original NFT. It looked through the 10 newest transactions on the
original's address, and that worked for every print we tried. But anyone can add transactions to any address. For a
fraction of a cent, a stranger could have filled those 10 places and blocked every print of that original.

**What we do now.** Read from the oldest end. Anyone can add to the new end of an address's history, but nobody can add to
the old end. A lookup that works on every honest example can still be easy to block on purpose.

## 2026-12-23 — Metaplex Core

### 14. Check what happens to the evidence afterwards, not only right after the burn

**What happened.** A burned Core NFT leaves one byte on chain, and `/verify` looked for it. Our tests used a real burned
NFT and passed. A reviewer read more of the program and found that Metaplex later collects its fees from burned NFTs,
which changes who owns that byte. `/verify` would then have said "not found" for a real teleburn. On the day we checked,
Metaplex had done this to 46 burned NFTs that morning.

**What we do now.** Before relying on something left on chain, look for every instruction that can change it later.

### 13. When your rule and the real program disagree, find out why

**What happened.** Kiln refused one NFT as frozen, but the same burn had worked in an earlier simulation. The NFT was
frozen forever by its creator, and its owner held a special right to burn it anyway. Our rule did not know that right
existed. It was tempting to call it an odd case and move on.

**What we do now.** Compare every refusal with a raw simulation of the same burn. A wrong refusal is safe, but it is
still wrong, and it tells the user something untrue.

## 2026-12-23 — Inscribed NFTs

### 12. Find out what is possible before designing it

**What happened.** We had planned a separate burn for inscribed NFTs that would also remove the inscription. Reading the
program's source and 100 real accounts took minutes, and showed that the holder can never remove it. For SMB Gen2 nobody
can, because the list of people allowed to do so is empty.

**Why it matters.** The planned feature could not have worked. The right answer was smaller: burn the NFT the normal way
and tell the user plainly what stays behind.

**Also.** Our old check treated any account at the inscription's address as an inscription. Anyone can send a little SOL
to an address, so a stranger could have made Kiln refuse somebody's NFT. We now check which program owns the account.

## 2026-12-23 — The pre-launch review

### 1. Invented test data hid a feature that never worked

**What happened.** Compressed NFT* burns had tests, and the tests passed. Against real NFTs, 0 of 4 worked. We had
written the sample data ourselves and assumed Solana's hashes arrive in hex. They arrive in base58*. The code and the
sample data shared the same wrong guess, so they agreed with each other.

**Why it was dangerous.** It looked finished. The first person to learn otherwise would have been a user.

**What we do now.** Test data is recorded from mainnet by a script, and `pnpm simulate:burns` tries real burns without
signing. When you write both the code and the sample, the test only proves that you agree with yourself.

### 2. A memo is not proof

**What happened.** The verify page looked for a teleburn memo that mentioned the NFT. Anyone can send a transaction
that mentions somebody else's NFT and add any memo to it.

**Why it was dangerous.** A stranger could make a living NFT look teleburned, or point a burned one at the wrong
inscription. The proof is the whole product.

**The first fix had a hole too.** For old-format memos, a token sent to the incinerator* counts as retired. The code
ignored the incinerator after the transaction but still counted it before. A token that had been sitting there for
years therefore looked as if it had just vanished, and anyone could claim it. An independent reviewer found this; our
own tests had not. When you compare before and after, apply the same rule to both sides.

**What we do now.** One successful transaction must both burn that exact NFT and carry the memo. If we could not read
the full history, the page says it could not tell.

### 3. A quiet backup plan hid a dead key

**What happened.** When the main Solana connection failed, the code switched to a public one. The public one could not
answer the question we needed, so every burn failed with a vague error. The real cause, a dead API key, was never shown.

**Why it was dangerous.** The live site was broken for every NFT and nothing said so.

**What we do now.** There is one connection. If it fails, the site says it cannot reach Solana and the log says why.

### 4. `NEXT_PUBLIC_` means public

**What happened.** The API key was in a variable starting with `NEXT_PUBLIC_`. Next.js copies those into the JavaScript
sent to every visitor, and the key was in 7 files on the live site.

**Why it was dangerous.** Anyone could copy the key and spend our quota.

**What we do now.** The key stays on the server, and the browser asks our server for three specific things. A key that
has been published must be replaced. Removing it from the page is not enough.

### 5. Check the transaction where it gets signed

**What happened.** The browser asked the server for a transaction and passed it straight to the wallet.

**Why it was dangerous.** If the server were ever compromised, it could hand users a transaction that takes something
else. The preview would not help, because the same server produced it.

**What we do now.** The browser reads the transaction itself and refuses anything except the burn the user chose.

### 6. Tests that nobody runs go bad

**What happened.** 48 of 269 tests were failing. CI* ran the security checks but never the tests. CI also skipped any
pull request aimed at a branch other than `main`, and that looked the same as passing.

**Why it was dangerous.** A green tick meant less than we thought.

**What we do now.** Type-check and tests run inside the check that `main` requires.

### 7. Accepted risks expire, and then everything stops

**What happened.** Our list of accepted security warnings had end dates, and they passed in October. From then on every
pull request would fail, whatever it changed. Most of the warnings came from packages we never use, which had been
installed automatically as optional partners of other packages.

**What we do now.** We removed those packages and reviewed the list again. Look at the dates before a release.

### 8. A button that moves eats the click

**What happened.** Clicking Continue made the inscription field lose focus. That made a new line appear, which pushed
the button down before the click finished. The first click did nothing.

**What we do now.** The line appears as soon as the ID is valid. Only a test in a real browser could find this.

### 9. An error can restart the thing that failed

**What happened.** The preview ran whenever there was no result yet. After an error there was still no result, so it
ran again, forever.

**Why it was dangerous.** One failed preview could use up the rate limit and our Solana quota.

**What we do now.** An error counts as an answer. The user chooses when to retry.

### 10. A security fix can break something small

**What happened.** The new content security policy* blocked the site's own burn sounds. Tests, types and the build all
passed. The browser console showed it only when a burn completed.

**What we do now.** After changing the policy, walk through the whole flow in a browser and read the console.

### 11. Check the reason you accepted a risk

**What happened.** One package has a known flaw with no fix. We accepted it because the faulty part was "not used": a
build log showed the safe version running. On this Mac the faulty part had been compiled and was in use. The log came
from one machine, and the note claimed it for all of them.

**Why it was dangerous.** An accepted risk is a warning we have agreed to stop seeing. If the reason is wrong, nothing
will ever remind us.

**What we do now.** Packages may no longer run code while they install, so the faulty part is never compiled anywhere.
That also closes a common route for malicious packages. Make the reason true by design instead of by observation.

## Glossary

- **Base58** — A way of writing bytes as text that avoids lookalike characters. Solana addresses use it.
- **CI** — The checks GitHub runs automatically on every pull request.
- **Compressed NFT (cNFT)** — An NFT stored as one entry in a large shared tree instead of in its own account.
- **Content security policy** — A list the site sends to the browser of the places it may load things from.
- **Incinerator** — A Solana address nobody holds the key to. Tokens sent there cannot come back.
- **Memo** — A short text attached to a Solana transaction. Anyone can write one.
- **pNFT** — A programmable NFT. Its token account is locked, so it needs a special burn instruction.
- **RPC** — The service a site uses to read from and send to Solana. Ours is Helius.
- **Simulation** — Asking Solana what a transaction would do, without sending it.
