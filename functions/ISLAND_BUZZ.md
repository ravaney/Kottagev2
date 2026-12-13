# Island Buzz

The Events discovery dock and event detail Discussion/Updates use the same canonical posts and replies. Posts may carry an optional `perkId` pointing at a partner offer; the existing ticket, checkout and finance code is unchanged.

## Server interface

- `islandBuzzRead`: guest-readable public feed, contextual eligible-event IDs, event discussion, official updates, or a shared post. Stable `(createdAt, id)` cursors; at most 50 candidate posts per page. Revalidates linked events before returning content. Returns only public names, text, safe event identifiers, aggregate reactions, visible replies, and the caller's attendance choice.
- `islandBuzzWrite`: authenticated text posts, one-level replies, own edits/soft deletes, desired-state reactions, Interested/Going/clear, reporting, owner-only official updates and pinning, active employee administrator moderation.
- `islandBuzzReports`: active employee administrators only; a bounded report queue, also available in Review Moderation.

Actor identity comes from Firebase Authentication, never a caller-supplied author. Disabled, banned, suspended and pending accounts cannot write. Public identity uses `displayName` with a generic fallback, never email. Official update authority requires the event's existing `createdBy` UID. The UI labels these contributions as official updates rather than claiming a verified organizer identity: the existing event model has no organizer login association. Events lacking a creator association cannot publish official updates through this interface. Public organizer onboarding and a verified organizer-to-account association remain separate work.

Data is server-owned under RTDB `/islandBuzz`: canonical `posts`, per-event private `attendance`, per-user `limits`, `reports`, and `moderationHistory`. Client RTDB reads/writes are denied. `posts.createdAt` is indexed. No production seed data or database backfill is needed. The callable functions and updated RTDB rules must be deployed together before live community features become available. This change does not deploy them.

## Concurrency, privacy and bounds

Post and reply IDs include the authenticated UID and request ID. Creation retries keep the original contribution. Reactions use explicit desired state per actor rather than incrementing a count; post transactions retain concurrent actors and replies. RSVP writes replace a single actor/event record, making Interested and Going mutually exclusive. RSVP defaults private; only explicitly opted-in choices count publicly. No attendance identities, saved events, tickets or booking information are published.

Transactions serialize changes to a contribution, including its replies/reactions. Replies are returned with their parent, displayed incrementally, and capped at 100 per contribution. At that limit users can start a new contribution. Global feed reads scan bounded indexed pages; contextual/event views may need additional pages when activity is sparse. A future high-volume release can add transactionally maintained event indexes without changing canonical IDs. Context lists currently accept up to 500 eligible events. No misleading fallback to unrelated activity occurs.

The initial rate limit is 20 authenticated mutations per minute per user. Text is trimmed, nonempty, limited to 1,200 characters, and rendered as text rather than HTML. Uploads and link previews are not accepted. Likes are not public actor lists. Hidden parents and replies are omitted from public responses; soft deletion preserves thread structure. Moderator hide/restore actions are recorded in history. Reports are deduplicated per reporter/contribution and retained for review.

The dock polls every 60 seconds only while open and the document is visible. Incoming posts appear behind an explicit refresh control. Following, notifications, media uploads and attendee avatars remain deferred. Trending is omitted until reliable, deduplicated recent engagement supports a ranking; featured listings are never labeled trending.

## Validation

`npm run test:social` compiles functions and runs authorization, privacy, visibility, retry, concurrency, cursor and rate-limit tests using an in-memory RTDB adapter. Frontend tests cover contextual overrides, guest return navigation, public RSVP opt-in, posting and API failure recovery. These tests do not substitute for a deployment/emulator smoke test with real Firebase credentials.
