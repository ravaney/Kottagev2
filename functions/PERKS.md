# Partner perks — live backend

The mock wallet (`src/mockApi/partnerOffers.ts`) and demo mode are untouched by
this. Everything below only applies when the mock API is switched off.

## Why claims are server-owned

A perk is a promise a venue will give away something for free. If the client
could write its own claim, anyone could invent a valid perk and a valid QR.
So both state transitions are Cloud Functions and the client never writes
`perkClaims` directly:

```
Buzz claim button ──▶ claimPerk  ──▶ users/{uid}/perkClaims/{claimId}
                                        + perkTokens/{token}
Vendor scans QR  ──▶ redeemPerk ──▶ claim.redeemedAt/redeemedBy
```

`database.rules.json` enforces this:

| Path                    | Rule                                                  |
| ----------------------- | ----------------------------------------------------- |
| `partnerOffers`         | public read, admin write                              |
| `perkTokens`            | no client read, no client write                       |
| `users/$uid/perkClaims` | `.write: false` — overrides the owner-writable parent |

The last one matters: `users/$uid` is owner-writable, so without the nested rule
a user could write their own claim. The child `.write: false` wins.

## Node shapes

```jsonc
// partnerOffers/{offerId}
{
  "partnerId": "coral-cay-coffee", // must match the vendor's vendorId claim
  "partnerName": "Coral Cay Coffee",
  "partnerCategory": "Café",
  "city": "Montego Bay",
  "parish": "St James",
  "title": "Free medium coffee",
  "description": "…",
  "terms": ["Dine-in only"],
  "image": "/images/mobay.png",
  "validFrom": 1796083200000, // epoch ms, 2026-12-01
  "validTo": 1830211200000, // epoch ms, 2027-12-31
  "claimLimit": 120, // 0 = unlimited
  "claimsUsed": 0, // maintained by claimPerk
  "active": true,
}
```

`validFrom`/`validTo` must be **numbers**. A string date is treated as invalid
and the offer is ignored rather than accidentally made claimable.

## Seeding offers

```bash
firebase database:set /partnerOffers functions/perkSeed.json
```

Offers are also editable from the Firebase console. `claimsUsed` should not be
edited by hand — `claimPerk` reserves capacity with a transaction.

## Giving a venue access

Vendor identity is a **custom claim** on the partner's account, mirroring the
existing `role` / `isEmployee` convention:

```ts
await admin.auth().setCustomUserClaims(vendorUid, {
  vendorId: 'coral-cay-coffee',
  vendorName: 'Coral Cay Coffee',
});
```

The user must sign in again (or the token refreshed) before the claim applies.
`redeemPerk` reads `vendorId` from the verified token only — never from the
request payload — and refuses the scan unless it matches the offer's
`partnerId`.

## Callable contracts

`claimPerk({ offerId, sourcePostId? })`

- requires a signed-in, non-banned account
- 404 if the offer is missing or malformed
- `failed-precondition` if closed (inactive, outside its window, fully claimed)
- `already-exists` if the caller already holds a live claim for that offer
- reserves one funded slot transactionally, then writes the claim plus the
  `perkTokens` pointer

`redeemPerk({ token })`

- requires a signed-in account carrying a matching `vendorId`
- `not-found` for an unknown or malformed token
- `failed-precondition` when the perk expired between claim and scan
- `already-exists` on a second scan
- flips the claim in a transaction, so a double scan cannot consume it twice

## Testing

```bash
cd functions
npm run build && node --test test/perks.test.cjs
```

The tests stub `firebase-admin` and exercise the real callables, so the
single-use, capacity, expiry and vendor-match rules are verified without an
emulator.
