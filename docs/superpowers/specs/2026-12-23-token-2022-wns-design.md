# Token-2022 NFTs: Wen New Standard only

**Date:** 2026-12-23. **Status:** decided by the operator the same day.

## Problem

Token-2022 is Solana's newer token program. Kiln could not burn NFTs made with it. The danger is in what else looks like
one: of 31 Token-2022 "NFTs" in 9 recent mainnet blocks, 26 were liquidity positions (24 Meteora, 2 Orca). They stand for
money in a pool. DAS labels most of them `V1_NFT`, like art, and a simulated burn of 2 Orca positions succeeded. Only Kiln
can stop that mistake.

## Decisions

1. **Allow-list.** Kiln burns a Token-2022 NFT only if it follows the Wen New Standard (WNS). Everything else is refused.
2. **How a WNS NFT is recognized:** the mint account on chain has supply 1, no decimals, WNS's manager address as freeze
   authority, and that address or nobody as mint authority. WNS's `create_mint_account` sets both. DAS is not asked: it
   returned no token data at all for "Quekz" NFTs.
3. **The burn** is Token-2022's `BurnChecked` for one token, then `CloseAccount` on the emptied account with the rent going to
   the owner, then the memo. WNS's own burn is not used, because it also deletes the mint. `/verify` needs the mint.
4. **Only the usual (associated) token account.** Unusual accounts, and Metaplex NFTs on Token-2022, wait for a real
   example to simulate.
5. **`/verify` counts a token burn only if the holder signed it.** This covers Token-2022, regular NFTs, pNFTs and prints.
   Cost: a burn by a program-owned vault reads as "burned", because a program cannot appear among the signers.

## What could go wrong

| Case | Answer |
|---|---|
| A liquidity position is offered for burning | Its freeze authority is the pool, not WNS. Refused |
| Someone copies WNS's freeze authority onto their own mint | Possible, and it needs no permission. They can only mislead whoever holds that token. A copied mint authority cannot mint again, and any other mint authority is refused |
| A WNS collection is offered for burning | Its program gives collections the same authorities. Refused by their `groupPointer` extension |
| The server returns a different burn | The browser check allows one burn of this mint, by this wallet, and one close of that same account, paid to this wallet |
| The NFT is staked or listed | WNS freezes the token account. Kiln reads its state and refuses |
| A permanent delegate burns somebody's NFT with a memo | The holder did not sign, so `/verify` says "burned" |
| WNS is upgraded so that it can mint again | Not prevented [assumed unlikely]. The program can be changed by its owner |
