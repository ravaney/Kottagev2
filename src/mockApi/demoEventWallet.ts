import type { StoredEventTicketOrder } from '../utils/eventWalletStorage';
import { getMockDataset } from './dataset';
import { createDiscoveryEvents } from './discoveryEvents';

/** Mirrors the demo wallet keys owned by useEventWallet. */
export const DEMO_EVENT_WALLET_KEY = 'blu-kottage.demo-event-wallet';
export const DEMO_EVENT_WALLET_EVENT = 'blu-kottage-demo-wallet-changed';
/** Bump to re-apply the seed to wallets created by an older demo version. */
export const DEMO_EVENT_WALLET_SEED_VERSION = '4';
const DEMO_EVENT_WALLET_VERSION_KEY = 'blu-kottage.demo-wallet-seed-version';

type StoredDemoWallet = {
  ticketOrders?: unknown;
};

/**
 * Seeds a demo event wallet once per browser session so the My Tickets page has
 * upcoming reservations to preview in mock mode. Existing wallets keep their
 * orders; older demo wallets are left untouched apart from a version bump.
 */
export function seedDemoEventWallet(now = Date.now()): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const upcoming = createDiscoveryEvents(now).filter(
      event => event.status === 'published' && Date.parse(event.startDate) > now
    );
    const ticketed = upcoming
      .filter(event =>
        event.ticketTiers.some(tier => tier.remaining > 0 && tier.price > 0)
      )
      .slice(0, 2);

    const ticketOrders: StoredEventTicketOrder[] = ticketed.map(
      (event, index) => {
        const tier =
          event.ticketTiers.find(
            candidate => candidate.remaining > 0 && candidate.price > 0
          ) ?? event.ticketTiers[0];
        const quantity = index === 0 ? 2 : 1;
        return {
          confirmation: `DEMO-${String(index + 1).padStart(2, '0')}${Math.floor(now / 86400000) % 1000}`,
          eventId: event.id,
          eventTitle: event.title,
          ticketId: `${event.id}-${tier.id}`,
          tierId: tier.id,
          tierName: tier.name,
          quantity,
          total: tier.price * quantity,
          guestName: 'Demo Guest',
          guestEmail: 'demo.guest@bluekottage.dev',
          reservedAt: new Date(now - (index + 1) * 2 * 3_600_000).toISOString(),
        };
      }
    );

    /**
     * One attended order so the wallet's past section has real content. Uses a
     * generated catalogue event that already ended and is still publicly
     * listed, so the wallet can resolve its dates instead of guessing.
     */
    const catalogue = getMockDataset().events.filter(
      event =>
        !event.hiddenFromGuests &&
        (event.status === 'published' || event.status === 'sold_out')
    );
    const lastAttended = catalogue
      .filter(event => Date.parse(event.endDate) < now)
      .sort(
        (left, right) => Date.parse(right.endDate) - Date.parse(left.endDate)
      )[0];

    if (lastAttended) {
      const tier =
        lastAttended.ticketTiers.find(candidate => candidate.price > 0) ??
        lastAttended.ticketTiers[0];
      ticketOrders.push({
        confirmation: `DEMO-PAST${Math.floor(now / 86400000) % 1000}`,
        eventId: lastAttended.id,
        eventTitle: lastAttended.title,
        ticketId: `${lastAttended.id}-${tier.id}`,
        tierId: tier.id,
        tierName: tier.name,
        quantity: 1,
        total: tier.price,
        guestName: 'Demo Guest',
        guestEmail: 'demo.guest@bluekottage.dev',
        reservedAt: new Date(
          Date.parse(lastAttended.endDate) - 3 * 86_400_000
        ).toISOString(),
      });
    }

    const stored = window.sessionStorage.getItem(DEMO_EVENT_WALLET_KEY);
    const seededVersion = window.sessionStorage.getItem(
      DEMO_EVENT_WALLET_VERSION_KEY
    );

    if (!stored) {
      window.sessionStorage.setItem(
        DEMO_EVENT_WALLET_KEY,
        JSON.stringify({ ticketOrders })
      );
    } else if (seededVersion !== DEMO_EVENT_WALLET_SEED_VERSION) {
      const wallet = JSON.parse(stored) as StoredDemoWallet;
      /**
       * Older seeds could point at events that are hidden or no longer listed,
       * which leaves the wallet unable to resolve their dates. Keep only orders
       * whose event is still reachable from the public catalogue.
       */
      const reachable = Array.isArray(wallet.ticketOrders)
        ? (wallet.ticketOrders as StoredEventTicketOrder[]).filter(
            order =>
              order &&
              typeof order === 'object' &&
              catalogue.some(event => event.id === order.eventId)
          )
        : ticketOrders;
      window.sessionStorage.setItem(
        DEMO_EVENT_WALLET_KEY,
        JSON.stringify({ ticketOrders: reachable })
      );
    }

    window.sessionStorage.setItem(
      DEMO_EVENT_WALLET_VERSION_KEY,
      DEMO_EVENT_WALLET_SEED_VERSION
    );
    window.dispatchEvent(new Event(DEMO_EVENT_WALLET_EVENT));
  } catch {
    // Session storage can be unavailable (private mode); mock previews simply stay empty.
  }
}
