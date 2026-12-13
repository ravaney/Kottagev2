import type { FeePolicy, FinanceEvent, FinanceFilters, FinanceReport, FinanceTotals } from '../hooks/useEventFinance';
import { getMockDataset } from './dataset';

const feePolicy: FeePolicy = {
  id: 'mock-jmd-v1', currency: 'JMD', effectiveAt: '2026-12-04T05:00:00.000Z',
  commissionBps: 500, fixedFeeMinor: 10000, platformFeePayer: 'organizer',
  processingCostBearer: 'organizer', refundPolicy: 'proportional-v1',
};
const policies = [feePolicy];
const adjustments: FinanceReport['payouts'] = [];
const refunds: FinanceReport['cases'] = [];
const configured = new Map<string, { organizerId: string; tiers: Record<string, number> }>();
const organizers = new Map<string, { verified: boolean; agreement: string; reserve: number }>();
const rounding = (value: number) => Math.round(value);
const format = (value: unknown) => String(value ?? '');
const maskCsv = (value: unknown) => '"' + (/^\s*[=+\-@]/.test(format(value)) ? "'" : '') + format(value).replace(/"/g, '""') + '"';
function numbers(gross = 0, paid = 0, processing = 0): FinanceTotals {
  const commission = rounding(gross * 0.05);
  const fixed = feePolicy.fixedFeeMinor * paid;
  const platform = commission + fixed;
  const profit = platform;
  return { gross, net: gross, refunds: 0, commission, fixed, platform, processing, profit, paid, free: 0,
    direct: 0, tax: 0, payouts: 0, pendingFees: 0, organizer: gross - platform - processing, payable: gross - platform - processing,
    margin: platform ? profit / platform : null, takeRate: gross ? platform / gross : null, refundRate: gross ? 0 : null };
}
export async function getMockFinance(filters: FinanceFilters): Promise<FinanceReport> {
  const now = new Date();
  const from = filters.from === 'all' ? '1970-01-01T00:00:00.000Z' : filters.from || new Date(now.getTime() - 30 * 86400000).toISOString();
  const to = filters.to || new Date(now.getTime() + 1000).toISOString();
  const locale = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Jamaica', year: 'numeric', month: '2-digit', day: '2-digit' });
  const events = getMockDataset().events.map((event, index) => {
    const postedAt = new Date(now.getTime() - ((index % 28) + 1) * 86400000).toISOString();
    const currencyEvent = event.ticketTiers.some(tier => tier.price > 0);
    const sold = currencyEvent ? (index * 13 + 7) % 68 : 0;
    const config = configured.get(event.id);
    const capacity = currencyEvent ? config ? Object.values(config.tiers).reduce((sum, count) => sum + count, 0) : sold + 90 : null;
    const lifetime = numbers(sold * 500000, sold, sold * 17500);
    const contained = from <= postedAt && postedAt < to && (!filters.channel || filters.channel === 'Mock card');
    const totals = contained ? lifetime : numbers();
    const organizerId = config?.organizerId || 'mock-' + event.id;
    const account = organizers.get(organizerId);
    const eventPayouts = adjustments.filter(payout => payout.event.eventId === event.id && payout.status === 'paid');
    const paidOut = eventPayouts.reduce((sum, payout) => sum + payout.amount, 0);
    totals.payouts = eventPayouts.filter(payout => payout.paidAt && from <= payout.paidAt && payout.paidAt < to).reduce((sum, payout) => sum + payout.amount, 0);
    totals.payable -= totals.payouts;
    const model: FinanceEvent = { eventId: event.id, title: event.title, organizerId,
      organizer: event.organizer, parish: event.venue.parish, category: event.category, status: event.status,
      startDate: event.startDate, endDate: event.endDate, totals, sold, capacity,
      sellThrough: capacity ? sold / capacity : null, balance: lifetime.organizer - paidOut, inFlight: 0,
      payoutStatus: eventPayouts.length ? 'paid' : null,
      payoutIssuedAt: eventPayouts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.createdAt || null,
      verification: account?.verified ? 'verified' : 'unverified', agreement: account?.agreement || null,
      reserve: account?.reserve ?? 0, tierCapacities: config?.tiers };
    return { model, postedAt, tier: event.ticketTiers.find(item => item.price > 0) };
  }).filter(({ model }) => (!filters.eventId || model.eventId === filters.eventId) && (!filters.eventIds || filters.eventIds.includes(model.eventId)) && (!filters.parish || model.parish === filters.parish) &&
    (!filters.status || model.status === filters.status) && (!filters.category || model.category === filters.category) &&
    (!filters.organizer || model.organizerId === filters.organizer) && (!filters.eventFrom || model.startDate >= filters.eventFrom) &&
    (!filters.eventTo || model.startDate < filters.eventTo) && (!filters.eventSearch || [model.title, model.organizer, model.parish].some(value => value.toLowerCase().includes(filters.eventSearch!.toLowerCase()))));
  const rows = events.map(({ model }) => model);
  const sorted = rows.slice().sort((a, b) => {
    const direction = filters.direction === 'asc' ? 1 : -1;
    if (!filters.sort || filters.sort === 'sales' || filters.sort === 'gross') return direction * (a.totals.gross - b.totals.gross);
    if (filters.sort === 'profit') return direction * ((a.totals.profit || 0) - (b.totals.profit || 0));
    if (filters.sort === 'sold') return direction * (a.sold - b.sold);
    if (filters.sort === 'sellThrough') return direction * ((a.sellThrough || 0) - (b.sellThrough || 0));
    return direction * a.startDate.localeCompare(b.startDate);
  });
  const bank = numbers(rows.reduce((sum, row) => sum + row.totals.gross, 0), rows.reduce((sum, row) => sum + row.totals.paid, 0), rows.reduce((sum, row) => sum + row.totals.processing, 0));
  bank.payouts = rows.reduce((sum, row) => sum + row.totals.payouts, 0);
  bank.payable -= bank.payouts;
  const tracked = rows.filter(row => row.capacity && row.startDate > now.toISOString() && row.status !== 'cancelled');
  const capacity = tracked.reduce((a, b) => a + (b.capacity || 0), 0);
  const offset = (filters.page || 0) * 20;
  const allowed = new Set(rows.map(row => row.eventId));
  const payoutRows = adjustments.filter(row => allowed.has(row.event.eventId) && row.createdAt >= from && row.createdAt < to);
  const caseRows = refunds.filter(row => allowed.has(row.event.eventId) && row.createdAt >= from && row.createdAt < to);
  const ledger = events.filter(({ model }) => model.totals.gross > 0).map(({ model, postedAt }) => ({
    id: 'mock-ledger-' + model.eventId, kind: 'capture', event: model, postedAt, sourceId: 'mock-payment-' + model.eventId, currency: 'JMD',
    entries: [{ account: 'processor_cash', debit: model.totals.gross - model.totals.processing, credit: 0 },
      { account: 'organizer_payable', debit: 0, credit: model.totals.organizer },
      { account: 'commission_revenue', debit: 0, credit: model.totals.commission },
      { account: 'service_fee_revenue', debit: 0, credit: model.totals.fixed }],
  }));
  const mockOrders: FinanceReport['orders'] = events.filter(({ model }) => model.totals.gross > 0).map(({ model, postedAt, tier }) => {
    const paymentId = 'mock-payment-' + model.eventId;
    return {
      id: 'sample-order-' + model.eventId, eventId: model.eventId, event: model.title, buyer: 'Sample guest',
      createdAt: postedAt, status: 'captured', totals: model.totals, policy: feePolicy,
      payments: [{ id: paymentId, key: paymentId, amount: model.totals.gross, channel: 'Mock card',
        capturedAt: postedAt, fee: model.totals.processing, settledAt: null }],
      tickets: Array.from({length: model.sold}, (_, index) => ({
        id: paymentId + '-' + index, tier: tier?.name || 'General admission', kind: 'paid', face: 500000, tax: 0,
        commission: 25000, fixed: 10000, paymentId, refundedFace: 0, refundedTax: 0,
        ticketId: 'mock-ticket-' + model.eventId + '-' + index, checkedInAt: null, valid: true,
      })),
    };
  }).filter(order => !filters.orderSearch || [order.id, order.buyer].some(value => value.toLowerCase().includes(filters.orderSearch!.toLowerCase())));
  const points = new Map<string, { gross: number; tickets: number; processing: number }>();
  events.filter(({ model }) => model.totals.gross > 0).forEach(({ model, postedAt }) => {
    const date = locale.format(new Date(postedAt));
    const weekday = (new Date(date).getUTCDay() + 6) % 7;
    const bucket = filters.interval === 'month' ? date.slice(0, 7) : filters.interval === 'week'
      ? new Date(Date.parse(date) - weekday * 86400000).toISOString().slice(0, 10) : date;
    const group = points.get(bucket) || { gross: 0, tickets: 0, processing: 0 };
    group.gross += model.totals.gross;
    group.tickets += model.totals.paid;
    group.processing += model.totals.processing;
    points.set(bucket, group);
  });
  return { source: 'mock', currency: 'JMD', asOf: now.toISOString(), from, to, hasRecords: bank.gross > 0, providerConnected: false,
    permissions: { export: true, payout: true, refund: true, configure: true },
    totals: { ...bank, orders: ledger.length, averageOrderValue: ledger.length ? bank.net / ledger.length : null,
      chargebackRate: null, sellThrough: capacity ? tracked.reduce((a,b) => a + b.sold, 0) / capacity : null, capacityCoverage: tracked.length },
    series: Array.from(points, ([date, totals]) => ({ ...numbers(totals.gross, totals.tickets, totals.processing), date })).sort((a,b) => a.date.localeCompare(b.date)),
    channels: bank.gross ? [{ name: 'Mock card', gross: bank.gross, net: bank.net, paid: bank.paid }] : [],
    tiers: bank.gross && filters.eventId ? [{ id: events[0]?.tier?.id || 'general', gross: bank.gross, refunds: bank.refunds, paid: bank.paid, free: 0 }] : [],
    eventRows: sorted.slice(offset, offset + 20), totalEvents: rows.length, rankings: sorted.slice(0, 5),
    lowSellThrough: tracked.filter(row => (row.sellThrough || 0) < (filters.lowSellThrough ?? 0.4)).slice(0, 5)
      .map(row => ({ ...row, days: Math.ceil((Date.parse(row.startDate) - now.getTime()) / 86400000) })),
    orders: mockOrders.slice(offset,offset+20), totalOrders: mockOrders.length, payouts: payoutRows.slice(offset,offset+20), totalPayouts: payoutRows.length,
    cases: caseRows.slice(offset,offset+20), totalCases: caseRows.length, ledger: ledger.slice(offset,offset+20),
    totalLedger: ledger.length, organizers: sorted.slice(offset,offset+20), totalOrganizers: rows.length,
    policies: [...policies].sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt)) };
}
export async function applyMockFinanceAction(data: Record<string, unknown>) {
  if (data.action === 'mockNetPayout') {
    if (typeof data.requestId !== 'string' || !data.requestId || typeof data.eventId !== 'string') throw new Error('Invalid payout request.');
    const existing = adjustments.find(payout => payout.id === data.requestId);
    if (existing) {
      if (existing.event.eventId !== data.eventId || existing.amount !== data.amount) throw new Error('Payout request conflict.');
      return { recorded: true, source: 'mock' as const };
    }
    const report = await getMockFinance({ eventId: data.eventId, from: 'all' });
    const event = report.eventRows[0];
    // Recheck payouts after the await so concurrent requests cannot spend the same balance.
    const currentPaid = adjustments.filter(payout => payout.event.eventId === data.eventId && payout.status === 'paid').reduce((sum, payout) => sum + payout.amount, 0);
    const available = event?.balance == null ? 0 : Math.max(0, event.balance - (currentPaid - event.totals.payouts) - event.inFlight - (event.reserve ?? 0));
    if (!Number.isSafeInteger(data.amount) || !available || data.amount !== available) throw new Error('The net payout balance changed. Refresh and try again.');
    const now = new Date().toISOString();
    adjustments.push({ id: data.requestId, event, amount: available, status: 'paid', createdAt: now, eligibleAt: now, paidAt: now, reference: 'MOCK-' + data.requestId });
  } else if (data.action === 'configure' && typeof data.eventId === 'string')
    configured.set(data.eventId, { organizerId: format(data.organizerId), tiers: data.tiers as Record<string, number> });
  else if (data.action === 'organizer' && typeof data.organizerId === 'string')
    organizers.set(data.organizerId, { verified: data.verified === true, agreement: format(data.agreement), reserve: Number(data.reserve) || 0 });
  else if (data.action === 'policy' && typeof data.effectiveAt === 'string' && data.effectiveAt > new Date().toISOString())
    policies.push({ ...feePolicy, id: 'mock-' + format(data.requestId), effectiveAt: data.effectiveAt,
      commissionBps: Number(data.commissionBps), fixedFeeMinor: Number(data.fixedFeeMinor) });
  else throw new Error('This action requires verified records or a second reviewer. The demo will not simulate an actual funds movement.');
  return { recorded: true, source: 'mock' as const };
}
export async function exportMockFinance(filters: FinanceFilters, kind: string) {
  const report = await getMockFinance(filters);
  const rows: unknown[][] = [['MOCK DATA', kind, 'JMD minor units', report.from, report.to]];
  const count = kind === 'ledger' ? report.totalLedger : kind === 'payouts' ? report.totalPayouts : report.totalEvents;
  for (let page = 0; page * 20 < count; page++) {
    const source = await getMockFinance({ ...filters, page });
    if (kind === 'ledger') source.ledger.forEach(row => row.entries?.forEach(entry => rows.push([row.id, row.event.title, entry.account, entry.debit, entry.credit])));
    else if (kind === 'payouts') source.payouts.forEach(row => rows.push([row.id, row.amount, row.status]));
    else source.eventRows.forEach(row => rows.push([row.title, row.totals.gross, row.totals.platform, row.totals.profit]));
  }
  return rows.map(row => row.map(maskCsv).join(',')).join('\r\n');
}
