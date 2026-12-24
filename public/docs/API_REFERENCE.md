# API Reference

HTTP endpoints served by [kiln.hot](https://kiln.hot), and the memo helpers in this repository.

The endpoints exist for the Kiln site. They refuse requests sent from another site's page and are
rate limited per IP address. To build teleburns into your own product, use the
[Integration Guide](/docs/INTEGRATION_GUIDE.md) and your own Solana RPC.

## Endpoints

All endpoints are `POST` with a JSON body, except the inscription lookup. Failures return
`{ "error": string, "errorCode"?: string }`.

| Endpoint | Per minute | What it does |
|---|---|---|
| `/api/tx/simulate` | 10 | Builds, decodes and simulates a burn. Nothing is signed or sent. |
| `/api/tx/burn-memo` | 10 | Builds the unsigned burn and memo transaction. |
| `/api/verify` | 10 | Reports whether an NFT was teleburned, and the transaction that proves it. |
| `/api/history` | 10 | Lists a wallet's teleburns. |
| `/api/nfts` | 10 | Lists up to 1,000 NFTs a wallet holds: address, name and picture. |
| `/api/rpc` | 90 | Passes `getSignatureStatuses` and `sendTransaction` to Solana. |
| `GET /api/inscription/preflight?id=` | 30 | Looks up a Bitcoin inscription. |

### `/api/tx/simulate` and `/api/tx/burn-memo`

Both take the same body. `mint` is the mint address, or the asset ID of a compressed or Metaplex Core NFT.

```json
{
  "mint": "98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg",
  "owner": "<wallet that holds the NFT>",
  "inscriptionId": "6fb976ab49dcec017f1e201e84395983204ae1a7c2abf7ced0a85d692e442799i0"
}
```

`/api/tx/burn-memo` returns:

```json
{ "transaction": "<base64 unsigned VersionedTransaction>", "nftKind": "pnft", "nftName": "Mad Lads #8825", "nftPicture": null, "solanaInscriptions": [], "reprintableNumber": null, "reissuableBy": null }
```

`solanaInscriptions` lists data the burn leaves on Solana, as `{ "standard": "Metaplex" | "LibrePlex",
"locked": boolean }`. If it is not empty, tell the user before they sign.

`reprintableNumber` is a print's number, as a string, when the same wallet also holds the original. The burn then frees
that number, so a new print could reuse it. If it is not `null`, tell the user before they sign.

`reissuableBy` names who could mint this NFT again after the burn, which today is `FTX` or `null`. Tell the user this too.

`/api/tx/simulate` returns `{ "report": … }` with the decoded `instructions`, `feeLamports`,
`unitsConsumed`, `nftPicture`, `solanaInscriptions`, `reprintableNumber`, `reissuableBy`, `logs`, and `error`. `error` is `null` when the simulated burn succeeded.

### `/api/verify`

```json
{ "mint": "98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg" }
```

Returns `mint`, `compressed`, `teleburn` (the proof, or `null`) and `status`:

| Status | Meaning |
|---|---|
| `teleburned` | A transaction burned this NFT and carried a teleburn memo. |
| `reissued` | As above, but at least one copy exists on Solana now. |
| `burned` | The NFT is gone, and no teleburn was found. |
| `active` | The NFT still exists. |
| `inconclusive` | The full history could not be read, so Kiln will not guess. |

A memo alone never counts. Anyone can write a memo that mentions someone else's NFT.

### Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `NOT_AN_NFT` | 400 | The address is a fungible token or a Metaplex Core collection. |
| `NOT_YET_IMPLEMENTED` | 400 | Kiln recognizes this standard and cannot burn it yet. |
| `UNSUPPORTED_STANDARD` | 400 | Kiln does not recognize this asset. |
| `CNFT_TOO_DEEP` | 400 | The Merkle proof does not fit in one transaction. |
| `NOT_OWNER` | 403 | The wallet does not hold the NFT. |
| `ASSET_NOT_FOUND` | 404 | No NFT at that address. |
| `ALREADY_BURNED` | 409 | The NFT was already burned. |
| `ORIGINAL_NOT_FOUND` | 409 | A numbered print's original NFT, which the burn has to name, could not be found. |
| `ASSET_FROZEN` | 409 | The Metaplex Core or Bubblegum V2 NFT, or its collection, is frozen. |
| `ASSET_WALLET_NOT_EMPTY` | 409 | The Core NFT's own wallet still holds something. The message names the wallet. |
| `BURN_NEEDS_APPROVAL` | 400 | Another program may have to approve the burn, which Kiln doesn't support. |
| `CNFT_DELEGATED` | 409 | The compressed NFT is delegated, usually because it is listed. |
| `RATE_LIMITED` | 429 | Wait for the number of seconds in `Retry-After`. |
| `MALFORMED_DAS_RESPONSE` | 502 | Solana returned incomplete data. |
| `RPC_UNAVAILABLE`, `EMERGENCY_SHUTDOWN` | 503 | Try again later. |

## Memo helpers

Exported from `src/lib/teleburn.ts`.

| Function | Returns |
|---|---|
| `buildTeleburnMemo(inscriptionId)` | `teleburn:<inscription_id>`. Throws on an invalid ID. |
| `parseTeleburnMemo(memo)` | The inscription ID from a v1.0 memo. Throws if it is not one. |
| `parseAnyTeleburnMemo(memo)` | `{ inscriptionId, format }`, where `format` is `v1`, `legacy-prefix` or `legacy-json`. |
| `isTeleburnMemo(memo)` | Whether the text is a teleburn memo. |
| `isValidInscriptionId(id)` | Whether the ID is 64 lowercase hex characters, `i`, and an index. |
| `parseInscriptionId(id)` | `{ txid, index }`. |

## Related

- [Protocol Specification](/docs/TELEBURN_SPEC_v1.0.md)
- [Integration Guide](/docs/INTEGRATION_GUIDE.md)
- [User Guide](/docs/USER_GUIDE.md)
