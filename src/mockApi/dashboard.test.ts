import { buildMockDashboard } from './dashboard';

jest.mock('./dataset', () => ({ getMockDataset: () => ({ users: [{ uid: 'guest' }, { uid: 'host' }],
  activities: [{ id: 'booking-1', type: 'booking', user: 'Demo guest', action: 'made a reservation', time: 'today' }],
}) }));

const start = Date.parse('2026-12-01T00:00:00-05:00');
const now = Date.parse('2026-12-07T12:00:00-05:00');
test('dashboard totals reconcile to charts and sources without including future days', () => {
  const result = buildMockDashboard(start, Date.parse('2027-01-01T00:00:00-05:00'), now);
  expect(result.currency).toBe('USD');
  expect(result.revenueSeries).toHaveLength(7);
  expect(result.revenue).toBe(result.revenueSeries.reduce((sum, point) => sum + point.value, 0));
  expect(result.revenue).toBe(result.sources.reduce((sum, source) => sum + source.amount, 0));
  expect(result.occupancy).toBeGreaterThan(0);
  expect(result.occupancySeries.every(point => point.value >= 0 && point.value <= 100)).toBe(true);
  expect(result.occupancyTrend).toHaveLength(6);
  expect(result.totalUsers).toBe(2);
  expect(result.activities[0].id).toBe('booking-1');
  expect(buildMockDashboard(start, Date.parse('2027-01-01T00:00:00-05:00'), now)).toEqual(result);
});

test('future periods have no revenue or occupancy and period filters change totals', () => {
  const future = buildMockDashboard(now + 86_400_000, now + 3 * 86_400_000, now);
  expect(future.revenue).toBe(0);
  expect(future.occupancy).toBeNull();
  expect(future.revenueSeries).toEqual([]);
  const shorter = buildMockDashboard(start, start + 86_400_000, now);
  expect(shorter.revenueSeries).toHaveLength(1);
  expect(shorter.revenue).toBeLessThan(buildMockDashboard(start, now, now).revenue);
});
