import { createDiscoveryEvents } from './discoveryEvents';
import { DEMO_EVENT_WALLET_KEY, seedDemoEventWallet } from './demoEventWallet';

const now = Date.parse('2026-12-10T12:00:00.000Z');
const readWallet = () =>
  JSON.parse(window.sessionStorage.getItem(DEMO_EVENT_WALLET_KEY) || 'null');

beforeEach(() => window.sessionStorage.clear());

test('seeds two upcoming orders and one attended order once per session', () => {
  seedDemoEventWallet(now);
  const wallet = readWallet();
  expect(wallet.ticketOrders).toHaveLength(3);
  expect(wallet.savedCouponIds).toBeUndefined();

  const events = createDiscoveryEvents(now);
  const upcomingOrders = wallet.ticketOrders.filter(
    (order: { eventId: string; total: number }) => {
      const event = events.find(candidate => candidate.id === order.eventId);
      return event && Date.parse(event.startDate) > now;
    }
  );
  expect(upcomingOrders).toHaveLength(2);
  upcomingOrders.forEach((order: { eventId: string; total: number }) => {
    expect(order.total).toBeGreaterThan(0);
  });

  // Existing wallets are never overwritten, including intentionally empty ones.
  window.sessionStorage.setItem(
    DEMO_EVENT_WALLET_KEY,
    JSON.stringify({ ticketOrders: [] })
  );
  seedDemoEventWallet(now);
  expect(readWallet().ticketOrders).toHaveLength(0);
});

test('drops legacy coupons when upgrading an older demo wallet', () => {
  window.sessionStorage.setItem(
    DEMO_EVENT_WALLET_KEY,
    JSON.stringify({
      savedCouponIds: ['legacy-coupon'],
      ticketOrders: [
        {
          confirmation: 'LEGACY-1',
          eventId: 'mock-discovery-002',
          eventTitle: 'Legacy order',
          tierId: 'general',
          tierName: 'General admission',
          quantity: 1,
          total: 2500,
          guestName: 'Demo Guest',
          guestEmail: 'demo.guest@bluekottage.dev',
          reservedAt: new Date(now - 3_600_000).toISOString(),
        },
      ],
    })
  );
  window.sessionStorage.setItem('blu-kottage.demo-wallet-seed-version', '2');

  seedDemoEventWallet(now);
  const wallet = readWallet();
  expect(wallet.savedCouponIds).toBeUndefined();
  expect(wallet.ticketOrders).toHaveLength(1);
  expect(wallet.ticketOrders[0].confirmation).toBe('LEGACY-1');
});
