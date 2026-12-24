# ADR-0020 — NFT Pictures Come From Helius's Image Server or Not at All

**Status:** Accepted · **Date:** 2026-12-23
**Supersedes:** — · **Superseded-by:** —

## Context
People choose an NFT to burn from a list, and a picture helps them recognize it. An NFT's maker chooses where its picture is stored: five real
wallets used dozens of servers. The page's security policy blocks all of them today. Helius keeps copies on one host. Asked through
Helius on 2026-12-23, 775 of 778 pictures in five wallets had such a copy.

## Decision
1. The page MUST load NFT pictures only from `https://cdn.helius-rpc.com`. That is the only host this decision adds to `img-src`.
2. The server MUST return a picture address only if it parses as `https`, its host is exactly `cdn.helius-rpc.com`, and it has no user name,
   password or port. Otherwise it returns none.
3. The original picture address MUST NOT reach the browser as a field of its own, and Kiln's server MUST NOT fetch pictures.
4. Pictures MUST be shown with `<img>` in a fixed box, loaded near the screen only, without a referrer.
5. No text, warning or check may depend on a picture.

## Considered Options
- **Helius's copies only (chosen)** — one host, already our provider, and no code of ours reads a stranger's bytes.
- **No pictures** — rejected: names repeat and can be copied, and a list without pictures is hard to use.
- **Allow every host** — rejected: each maker's server would see the visitor.
- **Our own server as a go-between** — rejected: it would fetch addresses that strangers choose, and pay for it.

## Consequences
Helius's image server sees a visitor's IP address and the NFTs they look at. Until now only our server talked to Helius. The privacy cost
belongs in the user guide. Many requests at once are refused (21 of 40 at ten at a time), so some rows show no picture.

## Security Considerations & Mitigations
From `docs/superpowers/specs/2026-12-23-ui-redesign-threat-review.md`:
- **Data sent out through the image server** — it fetches any address in its path, so an injected script could use it. Accepted: such a script
  can already leave by changing the page's address, and Kiln holds no keys.
- **Read receipt** — a maker may see when Helius fetches their picture. Accepted.
- **QR codes and web addresses in pictures** — shown at 64 or 96 px, never as a link.
- **A picture that changes or lies** — the address beside it decides, shown in full in Review.
- **A strange picture file** — `<img>` runs no scripts, and Next.js's image optimizer stays off, so our server decodes nothing.

## Enforcement
Unit tests in the required `lint-gate` job: `img-src` in `next.config.js` equals the exact expected list, and the server's picture filter refuses
other hosts, `http`, `user@host`, ports, look-alike hosts and non-strings.

## Output Schema Impact
**Schema Change Type:** none
