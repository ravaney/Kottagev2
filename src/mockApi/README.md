# Mock API

A generated in-app backend used to explore the admin portal without Firebase data. Enable it from the **Subdomain Simulator** dialog (dev-only settings button, bottom right) with **Use mock API data**.

- The switch is stored in `localStorage` under `blu-kottage.mock-api` and reloads the app so every query refetches.
- Mock mode also signs you in as a mock super admin (`Mock Administrator`), so protected admin routes render without a Firebase account. Signing out while mock mode is active turns it back off.
- Production builds ignore the flag: `isMockApiEnabled()` always returns `false` when `NODE_ENV === 'production'`.
- A `MOCK API` badge sits next to the settings button while the mode is on.

## Dataset

`dataset.ts` builds a deterministic dataset once per page load (dates are anchored to today):

| Collection             | Records                                                                          |
| ---------------------- | -------------------------------------------------------------------------------- |
| Properties             | 180 across all 14 parishes, with rooms, pricing, approval states and coordinates |
| Events                 | 150 published/draft/sold-out/cancelled listings with ticket tiers                |
| Reservations           | 900 spread over the past 14 months for the dashboard charts                      |
| Users / guests / hosts | 280                                                                              |
| Employees              | 64 with full `EmployeeClaims`                                                    |
| Reviews                | 340 pending/flagged/approved/removed                                             |
| Property inquiries     | 120 per host inbox                                                               |

Analytics snapshots per property and a platform summary are derived from the same data.

### Demo event wallet

On first load in mock mode, `seedDemoEventWallet()` writes three ticket reservations (two upcoming, one attended) into `sessionStorage` under `blu-kottage.demo-event-wallet`, so the Tickets & Perks page has sample data. Existing wallets are left alone; a version bump only backfills orders when the wallet has none.

## Partner perks

`partnerOffers.ts` owns the third-party perk catalogue. Perks are claimed from an Island Buzz post (`perkId` on the post), land in the wallet's Perks tab as a QR code, and are only consumed when a vendor scans that code. Validity is expressed relative to "now" so the catalogue always contains healthy offers, one closing within a week, and one already closed. `seedDemoPerks()` puts one claim in every lifecycle state into `blu-kottage.demo-perks` for previews.

Redemption is mocked: the wallet exposes a "Simulate vendor scan" action that calls `redeemMockPerk()`, enforcing single use and refusing expired perks. Scanning a wallet QR resolves to `/redeem/<token>`, where a signed-in partner confirms the redemption. In mock mode the signed-in demo account stands in for the venue; no vendor accounts exist yet.

## Wiring

Hooks check `isMockApiEnabled()` and dynamically import `mockApi` only when the switch is on, so the generator is a separate chunk and never runs in production:

```ts
const snapshot = isMockApiEnabled()
  ? await (await import('../mockApi')).mockApi.listProperties()
  : await get(ref(database, 'properties'));
```

Wired hooks: `useAllProperties`, `useMyProperties`, `useGetPropertyById`, `useEvents`, `useEventById`, `useGetAllReservations`, `useGetReservationsWithFraudAnalysis`, `useOverviewReservations`, `useGetAllUsers`, `useGetUserStats`, `useGetRecentUserActivities`, `useGetCustomers`, `useEmployees`, `useHostInquiries`, `useModerationReviews`, `usePropertyAnalytics`, `useMultiplePropertyAnalytics`, `useAnalyticsSummary`, plus the mock session in `useUserClaims`, `useFirebaseUser` and `useGetAdditionalUserData`.

Mutations against Firebase (approvals, edits, deletes) are not intercepted; they will fail or write to the real project as they normally would.

### Demo event venue references

All generated events resolve to a real venue in `eventVenues.ts`. Pins identify venue grounds, not event entrances. The events and operational details are fictional; no booking or venue affiliation is implied.

- Errol Flynn Marina: https://sailink.org/marinas/errol-flynn-marina
- Montego Bay Cultural Centre: https://montegobayculturalcentre.org/contact-us/ and https://mapcarta.com/N7081425174
- Emancipation Park: https://ksamc.gov.jm/attractions/emancipation-park and https://mapcarta.com/29457126
- Rick's Cafe: https://new.rickscafejamaica.com/assets/RicksCafeMenu.pdf and https://mapcarta.com/27599674
- Holywell: https://www.injamaica.com/blogs/view/4946/ (Hardwar Gap)
- Turtle River Park: https://www.mypacer.com/parks/266316/turtle-river-park-ocho-rios and https://mapcarta.com/W369125334
