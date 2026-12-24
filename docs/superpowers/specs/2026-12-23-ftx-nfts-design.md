# FTX NFTs: one copy, no edition

**Date:** 2026-12-23. **Status:** decided by the operator the same day.

## Problem

Metaplex marks an ordinary NFT with an edition account, which proves that nobody can mint a second copy. FTX issued its
NFTs without one and kept the right to mint. DAS labels them `Custom`, so Kiln answered "doesn't recognize this kind of
asset". They are real art: at least 29,000 sit under one FTX key, `7WwfRCyBftGU5gcEfKnLzcnFQvq1CUEZafSDcqcC5PVk`.

"One copy and no edition" is not a safe rule by itself. Older Orca and Raydium liquidity positions look the same, and the
missing edition is the only thing that stops Kiln from burning them.

## Measured on mainnet, 2026-12-23

- 1,065 of 1,065 NFTs sampled across the key's first 30 pages have the same shape: classic token program, supply 1, no
  decimals, FTX as mint authority, no freeze authority, no edition, and FTX as a verified creator.
- Token Metadata `burnV1` with the `FungibleAsset` standard simulated successfully for 6 of 6 ordinary holders. Supply
  goes to 0, the token account closes, and the mint and its metadata stay.
- None of the key's 30 newest transactions was signed by the key.
- No real token labelled semi-fungible had fewer than billions of copies (8 listed of 19 found in 60 blocks).

## Decisions

1. **Tokens with several copies stay refused.** One memo cannot stand for many copies. The message now says that.
2. **Allow-list of one issuer.** Another issuer needs a real example and its own decision.
3. **How an FTX NFT is recognized:** read from chain, not from DAS. The classic token program owns the mint, FTX is its
   mint authority, and the metadata lists FTX as a **verified** creator. Then supply must be 1 and decimals 0.
4. **The burn** is `burnV1` for one token as `FungibleAsset`, then the memo. `checkBurnTransaction` needs no change.
5. **The user accepts that FTX could mint it again.** Step 3 shows a notice with a checkbox (`reissuableBy`), and Step 4
   compares it with the built burn like the other disclosures.
6. **`/verify` gets a fifth answer, `reissued`:** a transaction teleburned this NFT, and a copy exists on Solana now.

## What could go wrong

| Case | Answer |
|---|---|
| Somebody sets FTX's address as mint authority on their own token or position | Anyone can do that. Only FTX's signature can verify FTX as a creator, so it is refused |
| Somebody lists FTX as an unverified creator | Refused |
| A classic Orca or Raydium position is offered | FTX is neither its mint authority nor its creator. Refused |
| Whoever holds FTX's key mints a copy before the burn | The mint is read again when the burn is built. Supply 2 is refused |
| They mint one after the burn | The user accepted it. `/verify` says `reissued`, also if they then give up the mint authority: it asks only for FTX's verified signature as creator |
| They mint one and withdraw FTX's signature as creator | `/verify` says "not burned". The proof stays on chain. Accepted |
| They mint one between the signature and the burn landing | The burn still happens, and the user had accepted this |
| They mint a copy, and a holder teleburns one of the two | `/verify` says `reissued`. That is why the text says a copy exists, and not that it was made later |
| FTX signed a token that had several copies from the start, and a holder teleburns one with another tool | `/verify` says `reissued`. The text claims only that a copy was burned and another exists. None turned up among 1,065 |
| Somebody spams a living FTX NFT with over 40 teleburn memos | `/verify` says "could not tell" instead of "not burned". The same limit burned NFTs have today. Accepted |
| The metadata account is damaged or hostile | Read only if Token Metadata owns it. If it cannot be decoded, Kiln refuses |
| FTX's key is leaked and used to verify it as creator of something else | Not prevented. A pool program controls its own positions' metadata, so a position still could not qualify [assumed] |
| The NFT also carries a Solana inscription | Not checked. Adding one needs the update authority, which is FTX [assumed] |
