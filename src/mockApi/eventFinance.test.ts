import { applyMockFinanceAction, getMockFinance } from './eventFinance';

jest.mock('./dataset', () => ({ getMockDataset: () => ({ events: [{
  id: 'payout-demo', title: 'Demo event', organizer: 'Demo organizer',
  venue: { parish: 'Kingston' }, category: 'Music', status: 'published',
  startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-01-02T00:00:00.000Z',
  ticketTiers: [{ id: 'paid', name: 'General', price: 5000 }],
}] }) }));

test('mock net payout respects reserve, records history, prevents double spending and permits safe retries', async () => {
  await applyMockFinanceAction({ action: 'organizer', organizerId: 'mock-payout-demo', reserve: 10000 });
  const filters = { eventId: 'payout-demo', from: 'all' };
  const before = await getMockFinance(filters);
  const amount = before.eventRows[0].balance! - 10000;
  const request = { action: 'mockNetPayout', eventId: 'payout-demo', amount, requestId: 'first' };
  const results = await Promise.allSettled([
    applyMockFinanceAction(request),
    applyMockFinanceAction({ ...request, requestId: 'second' }),
  ]);
  expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected']);
  await expect(applyMockFinanceAction(request)).resolves.toMatchObject({ recorded: true, source: 'mock' });
  const after = await getMockFinance(filters);
  expect(after.eventRows[0].balance).toBe(10000);
  expect(after.payouts).toHaveLength(1);
  expect(after.payouts[0]).toMatchObject({ amount, status: 'paid', reference: 'MOCK-first' });
  expect(after.totals.payouts).toBe(amount);
  expect(after.totals.profit).toBe(before.totals.profit);
});
