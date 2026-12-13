# Event finance integration

Event Management links to Financial Statistics at /events/financial-statistics.
Event-specific operations and finance are available at /events/:eventId/details.
The finance workspace uses the existing admin authentication and navigation.

## Database migration

The Realtime Database rules add the private eventFinance/v1 namespace and indexes.
The versioned data initializes on the first authorized mutation or verified provider event.
There is no backfill. Legacy wallet reservations do not demonstrate a captured payment
and continue to be validated by the existing ticket endpoint. The indexed finance ticket
path supports validation and records check-in separately for finance-issued tickets.

The finance store holds fee-policy snapshots, quotes and line items, organizer records,
provider payments, refund and dispute cases, payout approvals, immutable balanced postings,
per-event balance snapshots, provider deliveries and administrative audit records.
All amounts are integer JMD minor units. Filtering and exports use Jamaica reporting dates.
Current capacity and organizer balances are snapshots even when viewing a historical period.
Each captured ticket retains its sale-time price, taxes, commission and fixed fee.

## Operations

Use Commission & Fees to review or schedule a future policy. Register and verify the
organizer, record an agreement, then configure ticket-tier capacity in Event Details.
The legacy listing quantity is displayed independently of this capacity. Checkout quotes
hold configured capacity for 15 minutes. Complimentary issuance consumes capacity.
Treat commissioning and payout changes as controlled, audited changes.

Refund and payout actions create internal requests. A second authorized administrator
approves the request. An approved request is still awaiting provider action. Payout
eligibility requires event completion, settled payments with recorded fees, an
agreement, configured delay and reserve, and no blocking open reversals or disputes.
Signed confirmations control settled amounts and terminal states. Existing requests
and provider deliveries use identifiers for idempotency.

Finance viewing and report exports are separately authorized. Payout and refund
permissions apply independently. Regional reports require matching parishes,
an unambiguous existing region, or an explicitly assigned organizer account.
National and super admin access follow verified employee claims.

## Provider boundary

A payment provider has not been selected or connected. Keep EVENT_FINANCE_LIVE_ADAPTER
disabled until a verified provider implementation exists. Configure a shared secret
of at least 32 characters through the deployment environment's secret mechanism.
With the adapter enabled, the first-party server bridge posts canonical JMD events to
eventFinanceProviderWebhook. The bridge must verify the actual provider callback or
statement against provider credentials before normalizing it. The request carries
X-BK-Timestamp (Unix seconds) and X-BK-Signature (hex HMAC-SHA256 over the timestamp,
a period, and the exact request body). Delivery IDs remain stable across redelivery.

Canonical postings carry a type, unique deliveryId, reference, currency, and postedAt.
Captures include the quote order ID, paid line IDs, amount and channel. Fee postings
refer to the payment and supply authoritative expense and settlement state. Refunds
and dispute losses include each reversed line and amounts. Direct expenses reference
the original payment. Payout status references an approved payout and validates the
amount on completion. The handlers reject unexpected currency, mismatched captures,
invalid references and stale signatures. No handler performs an outbound transfer.

No live checkout credentials, merchant agreement, provider fee schedule, payout or refund
submission endpoint, bank feed or tax configuration was available. Guest checkout
remains the existing reservation flow. Discount policies and taxes are
supported in the calculation model. Consumer quoting should wire authoritative
discount and tax rules when those policies and the provider are available. Per the
specification's initial refund model, partial refunds return proportional commission,
the fixed platform fee reverses on a full ticket refund. BK profit is commission
plus fixed platform fees; card processing charges are borne by the organizer and
reduce organizer payable, not BK profit. Processing charges remain recorded until
an actual provider fee credit arrives; revisions adjust organizer payable by the
fee difference. Unknown processing fees do not prevent reporting BK profit, but
still require reconciliation before payout. Other direct costs are tracked
separately from the platform fee profit metric.

Existing posted journals are not rewritten by this change. Any production records
previously charging processing to BK require reviewed adjusting entries before
organizer balances can be relied on under the corrected policy.

Development sample finance uses the existing Mock API toggle and is labelled in the
admin. It cannot write provider postings. Reports fail explicitly if a read exceeds
the current per-collection limit of 8,000 records. A production installation with
higher volume needs indexed settlement/report projections and statement ingestion.
Verify the rules and Functions in the Firebase emulator and with the selected
provider's sandbox before enabling production payments.

## Local verification

Run npm --prefix functions run test:finance for the pricing, journal, reversal,
idempotency, permission and adapter assertions. Run npm test -- --watchAll=false
for the frontend suite and npm run build for the production build.
