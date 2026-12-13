const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { pricing, priceTicket, captureFlow, refundFlow, journalEntries, summarize, mergeFlow, zeroFlow, allocate, ratio } = require('../lib/financeCore');
const { applyProviderEvent, balanceFor, key } = require('../lib/financeStore');
const { signedProviderAdapter } = require('../lib/financeProvider');
const { financeAccess } = require('../lib/financeAccess');
const { reportFinance, csvCell } = require('../lib/financeReporting');

const jmd = amount => amount * 100;
const event = { eventId: 'event1', organizerId: 'org1', title: 'Show', organizer: 'Organizer', parish: 'Kingston',
  category: 'Music', status: 'published', startDate: '2030-01-01T05:00:00.000Z', endDate: '2030-01-02T05:00:00.000Z' };
const line = (face = 5000, kind = 'paid', id = 'ticket1') =>
  priceTicket({ id, tierId: 'standard', tier: 'Standard', kind, face: jmd(face), tax: 0 }, pricing);
const balance = entries => entries.reduce((total, entry) => total + entry.debit - entry.credit, 0);

test('worked examples use per-ticket platform fees, actual per-order cost, and versioned pricing', () => {
  for (const [tickets, processorFee, fee, profit, proceeds] of [
    [[line()], 175, 350, 350, 4475],
    [[line(), line(5000, 'paid', 'ticket2')], 400, 700, 700, 8900],
    [[line(4000)], 140, 300, 300, 3560],
  ]) {
    const flow = { ...captureFlow(tickets), processing: jmd(processorFee) };
    flow.organizer -= flow.processing;
    const result = summarize(flow, 0);
    assert.equal(result.platform, jmd(fee));
    assert.equal(result.profit, jmd(profit));
    assert.equal(result.organizer, jmd(proceeds));
    assert.equal(result.margin, profit / fee);
    assert.equal(balance(journalEntries(flow)), 0);
  }
  const snapshot = line();
  assert.equal(priceTicket(snapshot, { ...pricing, commissionBps: 1000 }).commission, jmd(500));
  assert.equal(snapshot.commission, jmd(250));
  assert.deepEqual(allocate(101, [{ id: 'b', weight: 1 }, { id: 'a', weight: 1 }]), { a: 51, b: 50 });
});

test('free tickets, partial and full refunds, taxes, and unknown fees are distinct', () => {
  const free = captureFlow([line(0, 'free'), line(0, 'complimentary', 'other')]);
  assert.deepEqual(free, { ...zeroFlow(), free: 2 });
  const ticket = { ...line(), tax: jmd(500) };
  const flow = { ...captureFlow([ticket]), processing: jmd(175) };
  flow.organizer -= flow.processing;
  assert.equal(summarize(flow, 1).profit, jmd(350));
  const part = refundFlow(ticket, { face: 0, tax: 0 }, { face: jmd(2000), tax: jmd(200) });
  assert.equal(part.commission, -jmd(100));
  assert.equal(part.fixed, 0);
  assert.equal(part.paid, 0);
  const full = refundFlow(ticket, { face: jmd(2000), tax: jmd(200) }, { face: jmd(3000), tax: jmd(300) });
  assert.equal(full.paid, -1);
  assert.equal(full.fixed, -jmd(100));
  assert.equal(balance(journalEntries(full)), 0);
  const final = summarize(mergeFlow(mergeFlow(flow, part), full), 0);
  assert.equal(final.profit, 0);
  assert.equal(final.platform, 0);
  assert.equal(final.organizer, -jmd(175));
  assert.equal(final.net, 0);
  assert.equal(final.tax, 0);
  assert.equal(final.margin, null);
  assert.equal(ratio(1000, 1250), 0.8);
  assert.equal(ratio(0, 0), null);
  assert.throws(() => refundFlow(ticket, { face: ticket.face, tax: 0 }, { face: 1, tax: 0 }));
});

function fixture() {
  const here = '2026-04-02T15:00:00.000Z';
  const state = { eventConfig: { event1: { organizerId: 'org1', paidCapacity: 4 } },
    orders: { order1: { id: 'order1', event, currency: 'JMD', buyer: 'private-buyer', createdAt: here,
      expiresAt: '2026-04-02T15:15:00.000Z', policy: pricing, lines: [line(), line(5000, 'paid', 'ticket2')] } } };
  const capture = { type: 'captured', deliveryId: 'capture-webhook', reference: 'processor1', currency: 'JMD',
    orderId: 'order1', lineIds: ['ticket1', 'ticket2'], channel: 'card', postedAt: here, amount: jmd(10000) };
  return { state, capture };
}
const superAdmin = financeAccess({ isEmployee: true, role: 'super_admin' });
const april = { from: '2026-04-01T05:00:00.000Z', to: '2026-05-01T05:00:00.000Z' };
const asOf = '2026-04-30T12:00:00.000Z';
const report = (state, access = superAdmin, filter = april) =>
  reportFinance(state, [event], Object.values(state.journals || {}), access, filter, asOf);

test('captures and gateway costs post once, balance to the organizer, and keep reconciliation history', () => {
  const { state, capture } = fixture();
  assert.throws(() => applyProviderEvent(structuredClone(state), { ...capture, currency: 'USD' }, 'bad'));
  assert.throws(() => applyProviderEvent(structuredClone(state), { ...capture, amount: 1 }, 'bad'));
  assert.equal(applyProviderEvent(state, capture, 'same'), true);
  assert.equal(applyProviderEvent(state, capture, 'same'), false);
  assert.equal(applyProviderEvent(state, { ...capture, deliveryId: 'duplicate' }, 'another'), false);
  assert.throws(() => applyProviderEvent(state, capture, 'conflicting-digest'));
  assert.equal(Object.keys(state.ticketIndex).length, 2);
  assert.equal(report(state).totals.profit, jmd(700));
  assert.equal(report(state).totals.sellThrough, 0.5);
  assert.equal(balanceFor(state, 'event1'), jmd(9300));
  const processorFee = { ...capture, type: 'processor_fee', deliveryId: 'settlement-webhook', reference: 'settlement1',
    paymentReference: 'processor1', postedAt: '2026-04-03T05:00:00.000Z', fee: jmd(400), settled: true };
  applyProviderEvent(state, processorFee, 'fee');
  assert.equal(report(state).totals.processing, jmd(400));
  assert.equal(balanceFor(state, 'event1'), jmd(8900));
  assert.ok(Object.values(state.journals).every(row => row.entries.every(entry => entry.account !== 'processing_expense')));
  assert.equal(report(state).totals.profit, jmd(700));
  const previous = { ...april, to: processorFee.postedAt };
  assert.equal(reportFinance(state, [event], Object.values(state.journals).filter(row => row.postedAt < previous.to),
    superAdmin, previous, asOf).totals.profit, jmd(700));
  assert.equal(state.payments[Object.keys(state.payments)[0]].settledAt, processorFee.postedAt);
  Object.values(state.journals).forEach(row => assert.equal(balance(row.entries), 0));
  const refund = { ...processorFee, type: 'refund', deliveryId: 'refund-webhook', reference: 'refund1', lines: [{ id: 'ticket1', face: jmd(5000) }] };
  assert.equal(applyProviderEvent(state, refund, 'refund'), true);
  assert.equal(applyProviderEvent(state, refund, 'refund'), false);
  assert.equal(report(state).totals.profit, jmd(350));
  assert.equal(report(state).totals.sellThrough, 0.25);
  assert.equal(balanceFor(state, 'event1'), jmd(4250));
});

test('reporting respects territory, export permission, date and event filters', () => {
  const { state, capture } = fixture();
  applyProviderEvent(state, capture, key('capture'));
  const admin = financeAccess({ isEmployee: true, role: 'admin', permissions: ['read_financials'],
    assignedParishes: ['Kingston'] });
  const outsider = financeAccess({ isEmployee: true, role: 'admin', permissions: ['read_financials', 'generate_reports'],
    assignedParishes: ['St James'] });
  const outsiderReport = report(state, outsider);
  assert.equal(outsiderReport.totalEvents, 0);
  assert.equal(outsiderReport.totals.gross, 0);
  assert.equal(outsiderReport.totalOrders, 0);
  assert.equal(admin.view, true);
  assert.equal(admin.export, false);
  assert.equal(admin.payout, false);
  assert.equal(admin.refund, false);
  assert.equal(report(state, admin).totals.gross, jmd(10000));
  assert.equal(report(state, admin, { ...april, eventSearch: 'other' }).totalEvents, 0);
  assert.equal(report(state, admin, { ...april, eventIds: ['event1'], eventSearch: 'sho' }).totalEvents, 1);
  assert.equal(report(state, admin, { ...april, channel: 'unavailable' }).totals.gross, 0);
  assert.equal(financeAccess({ isEmployee: true, isActive: false, role: 'super_admin' }).view, false);
  assert.equal(csvCell('=command'), '"\'=command"');
});

test('a verified declined attempt is searchable without creating revenue or tickets', () => {
  const { state, capture } = fixture();
  applyProviderEvent(state, { ...capture, type: 'payment_failed', reference: 'declined1' }, 'decline');
  const result = report(state);
  assert.equal(result.orders[0].status, 'payment failed');
  assert.equal(result.orders[0].failureReference, 'declined1');
  assert.equal(result.totals.gross, 0);
  assert.equal(result.totalLedger, 0);
  assert.equal(state.ticketIndex, undefined);
});

test('weighted capacity, fee credits, direct costs and confirmed payouts reconcile independently', () => {
  const { state, capture } = fixture();
  const another = { ...event, eventId: 'event2' };
  const noPaidCapacity = { ...event, eventId: 'event3' };
  state.eventConfig.event2 = { organizerId: 'org1', paidCapacity: 12 };
  const post = (data, reference, postedAt) => applyProviderEvent(state, {
    currency: 'JMD', deliveryId: reference, reference, postedAt, paymentReference: capture.reference, ...data,
  }, reference);
  applyProviderEvent(state, { ...capture, fee: jmd(400) }, 'capture-with-fee');
  post({ type: 'processor_fee', fee: jmd(375), settled: true }, 'fee-credit', '2026-04-03T05:00:00.000Z');
  post({ type: 'direct_cost', amount: jmd(20) }, 'direct-cost', '2026-04-03T06:00:00.000Z');
  state.payouts = { payout1: {
    id: 'payout1', event, status: 'approved', amount: jmd(100), requestedBy: 'admin1', approvedBy: 'admin2',
    createdAt: '2026-04-04T05:00:00.000Z', eligibleAt: '2026-04-04T05:00:00.000Z', approvedAt: '2026-04-04T06:00:00.000Z',
  } };
  const payout = { type: 'payout_status', payoutId: 'payout1', status: 'paid', amount: jmd(100) };
  assert.throws(() => post({ ...payout, amount: jmd(101) }, 'bad-payout', '2026-04-04T07:00:00.000Z'));
  assert.equal(post(payout, 'settled-payout', '2026-04-04T07:00:00.000Z'), true);
  assert.equal(post(payout, 'settled-payout', '2026-04-04T07:00:00.000Z'), false);
  const result = reportFinance(state, [event, another, noPaidCapacity], Object.values(state.journals), superAdmin, april, asOf);
  assert.equal(result.totals.profit, jmd(700));
  assert.equal(result.totals.processing, jmd(375));
  assert.equal(result.totals.payouts, jmd(100));
  assert.equal(result.totals.sellThrough, 2 / 16);
  assert.equal(result.totals.capacityCoverage, 2);
  assert.equal(balanceFor(state, 'event1'), jmd(8825));
  assert.equal(result.reconciliation.unmatched, 0);
});

test('adapter rejects modified bodies, stale timestamps and weak secrets', () => {
  const secret = 'local-integration-test-secret-only-12345678';
  const body = Buffer.from('{"event":"test"}');
  const now = Date.now();
  const timestamp = String(Math.floor(now / 1000));
  const signature = createHmac('sha256', secret).update(timestamp + '.').update(body).digest('hex');
  const adapter = signedProviderAdapter(secret);
  assert.equal(adapter.verify(body, timestamp, signature, now), true);
  assert.equal(adapter.verify(Buffer.from('other'), timestamp, signature, now), false);
  assert.equal(adapter.verify(body, timestamp, signature, now + 360000), false);
  assert.equal(signedProviderAdapter('short').verify(body, timestamp, signature, now), false);
});
