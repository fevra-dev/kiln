# Threat review of the UI redesign and ADR-0020

**Date:** 2026-12-23. **Reviewed:** `2026-12-23-ui-redesign-design.md` as approved, plus the NFT list and pictures. The attacks come first. The
answers are in the last table, and in the design and ADR-0020.

### 1. The NFT's name writes part of the warning
- **Mechanism:** the final sentence puts the NFT's name, up to 80 characters chosen by its maker, in front of the real address.
- **Impact:** the maker controls words inside the one sentence people read before an irreversible act.
- **Scenario:** an NFT is named `Spam (7xKX…f5Qp) for good. Your other NFTs are safe. Ref`. The sentence then shows a false address first.

### 2. Four characters at each end can be faked
- **Mechanism:** the design shows `98HS…cQFg`. Today's button shows eight at each end (`CopyButton.tsx:44`). For an inscription ID the last four
  include `i0`, so only six hex digits, about 16.7 million tries, are left to match.
- **Impact:** the address stops being the proof of which NFT or inscription is meant. This is weaker than today.
- **Scenario:** malware changes a copied inscription ID to one with the same visible ends. Review looks right, and the burn names the attacker's.

### 3. A look-alike in the list
- **Mechanism:** anybody can send a wallet an NFT with a copied name and picture. Both rows look the same.
- **Impact:** the holder burns the wrong one, possibly the valuable one while clearing out the copy.

### 4. A reload forgets a burn that was sent
- **Mechanism:** the Burn step lives in memory. A phone may drop the page while the wallet app is open, and a reload or the header link does the same.
- **Impact:** "no way to start over from here" is false. The user loses the signature and may sign a second burn with another inscription while
  the first can still land.

### 5. The Burn step can become a dead end
- **Mechanism:** a transaction that never lands expires, but the design offers only "Check again", for ever.
- **Impact:** the user must reload to go on, which is attack 4.

### 6. A missing "burned" mark reads as "not burned"
- **Mechanism:** the check looks for the word `burned` in a list the indexer sends. No list gives the same answer as a clean list.
- **Impact:** if the indexer changes its format, the new notice disappears without a sound.

### 7. The image server carries data out
- **Mechanism:** `cdn.helius-rpc.com` fetches whatever address is in its path (tested: a link to `example.com` answered 415, "not an image").
  Allowing the host in the security policy therefore allows sending data anywhere.
- **Impact:** a script injected into Kiln could leak what it reads. Inline scripts are allowed today, so the policy is the second line.

### 8. A picture as a read receipt, or as a trick
- **Mechanism:** the maker runs the original server. They may see when Helius fetches the picture, and may change it later.
- **Impact:** they learn that somebody opened a list with that NFT. A picture can also hold a QR code or a web address for phishing.

### 9. The list as a free lookup service
- **Mechanism:** `/api/nfts` reads any wallet, and 1,000 NFTs cost about 2.3 MB from Helius. Requests without an Origin header pass, and each
  server instance counts requests on its own.
- **Impact:** strangers spend the Helius quota. When it is gone, burns stop too.

### 10. An honest link that supports a lie
- **Mechanism:** `kiln.hot/verify?nft=…` can point to any NFT, and a copy with a famous name can really be teleburned.
- **Impact:** a seller shows Kiln's own page as proof for an NFT that is not the famous one.

### 11. An old list for a new wallet
- **Mechanism:** the list for wallet A arrives after the user switched to wallet B.
- **Impact:** the user picks an NFT the wallet does not hold. The server refuses it, so this only confuses.

### 12. One source for every name
- **Mechanism:** the list, Review and the picture all come from Helius.
- **Impact:** if Helius were wrong or taken over, every screen would agree on a false name.

## Answers

| # | Answer | Left over |
|---|---|---|
| 1 | The name never stands inside one of Kiln's sentences. It has its own line. The final sentence uses only addresses | None known |
| 2 | Review shows both IDs in full. Everywhere else, eight characters at each end | Users who do not compare |
| 3 | The address stands in every row. Two rows with the same name both say "Same name as another NFT here". Review shows the full address | A look-alike with a slightly different name |
| 4 | The signature, NFT and inscription are kept in the tab's `sessionStorage` before sending, and removed after a definite answer. `/teleburn` opens on Burn while one is there | A closed tab. The NFT itself can burn only once |
| 5 | "Review again" appears three minutes after sending, and only if Solana, asked to search its whole history, does not know the transaction. A failed lookup is not that answer | None known |
| 6 | Three answers: burned, not burned, could not tell. "Could not tell" shows the same notice with its own tick | None known |
| 7 | Accepted. Such a script could already leak by changing the page's address, and Kiln holds no keys | Written down in ADR-0020 |
| 8 | Pictures are small (64 px in the list, 96 px in Review), and names are never links. The read receipt is accepted | Wallets that show NFT pictures have the same leak [assumed] |
| 9 | 10 requests a minute per address, one page per request, asked only after connecting a wallet | Many addresses at once. Same limit as the other routes today |
| 10 | `/verify` shows the full address first and says: "This is about this address. Names and pictures can be copied." | Readers who skip it |
| 11 | A list belongs to the wallet it was asked for. Another wallet clears the list and the choice | None known |
| 12 | Accepted. The browser still checks that the transaction burns the address shown | The wallet's own screen is the only second opinion |
