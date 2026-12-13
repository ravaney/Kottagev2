import type { EventIdentity, Flow } from './financeCore';
import { mergeFlow, ratio, summarize, zeroFlow } from './financeCore';
import type { FinanceState, Journal, Order } from './financeStore';
import { financeAccess } from './financeAccess';

const day = 86_400_000;
const local = (iso: string) => new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10);
const matches = (value: string, filter: unknown) => !filter || filter === value;
const values = <T>(obj: Record<string, T> | undefined) => Object.values(obj || {});
const mask = (buyer: string) => buyer ? 'Guest • ' + buyer.slice(-4) : 'No guest ID';
function group<T>(rows: T[], field: (row: T) => string | undefined) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const identifier = field(row);
    if (!identifier) continue;
    const bucket = grouped.get(identifier);
    if (bucket) bucket.push(row);
    else grouped.set(identifier, [row]);
  }
  return grouped;
}
export type ReportFilter = {
  from: string; to: string; eventId?: string; eventFrom?: string; eventTo?: string;
  parish?: string; organizer?: string; category?: string; status?: string; channel?: string;
  sort?: string; direction?: string; page?: number; interval?: string; eventSearch?: string;
  eventIds?: string[];
  orderSearch?: string;
  lowSellThrough?: number;
};

export function reportFinance(state: FinanceState, events: EventIdentity[], selected: Journal[], access: ReturnType<typeof financeAccess>, filter: ReportFilter, asOf: string, fullExport = false) {
  const currentEvents = new Map(events.map(event => [event.eventId, event]));
  const requestedIds = filter.eventIds && new Set(filter.eventIds);
  const matchesEvent = (event: EventIdentity) => access.eligible(event)
    && (!currentEvents.has(event.eventId) || access.eligible(currentEvents.get(event.eventId)!))
    && matches(event.eventId, filter.eventId) && matches(event.parish, filter.parish)
    && (!requestedIds || requestedIds.has(event.eventId))
    && matches(event.organizerId, filter.organizer) && matches(event.category, filter.category)
    && (!filter.eventSearch || [event.title, event.organizer, event.parish].some(value => value.toLowerCase().includes(filter.eventSearch!)))
    && matches(event.status, filter.status) && (!filter.eventFrom || event.startDate >= filter.eventFrom)
    && (!filter.eventTo || event.startDate < filter.eventTo);
  const journals = selected.filter(row => matchesEvent(row.event) && matches(row.channel || '', filter.channel));
  const journalsByEvent = group(journals, row => row.event.eventId);
  const journalsByOrder = group(journals, row => row.orderId);
  const periodContains = (value: string) => filter.from <= value && value < filter.to;
  const payments = state.payments || {};
  const authorizedOrders = values(state.orders).filter(order => matchesEvent(order.event));
  const orderIds = new Set(authorizedOrders.map(order => order.id));
  const authorizedPayments = values(payments).filter(payment =>
    orderIds.has(payment.orderId) && matches(payment.channel, filter.channel));
  const paymentsByOrder = group(authorizedPayments, payment => payment.orderId);
  const periodPayments = authorizedPayments.filter(payment => periodContains(payment.capturedAt));
  const pendingIds = (rows: Journal[]) => new Set(rows.filter(row => row.kind === 'capture' &&
    row.feePending && row.paymentId && (!payments[row.paymentId]?.feeKnownAt || payments[row.paymentId].feeKnownAt! >= filter.to))
    .map(row => row.paymentId)).size;
  const rollup = (rows: Journal[]) => summarize(rows.reduce((sum, row) => mergeFlow(sum, row.flow), zeroFlow()), pendingIds(rows));
  const catalog = events.filter(matchesEvent);
  const eventMap = new Map(catalog.map(event => [event.eventId, event]));
  journals.forEach(row => { if (!eventMap.has(row.event.eventId)) eventMap.set(row.event.eventId, row.event); });
  const allPayouts = values(state.payouts).filter(row => matchesEvent(row.event) && !filter.channel);
  const payoutsByEvent = group(allPayouts, payout => payout.event.eventId);
  const allCases = values(state.cases).filter(row => matchesEvent(row.event) &&
    matches(payments[row.paymentId]?.channel || '', filter.channel));
  const paidByEvent: Record<string, number> = {};
  const validCohortByEvent: Record<string, number> = {};
  const periodPaymentIds = new Set(periodPayments.map(payment => payment.id));
  const periodOrderIds = new Set(periodPayments.map(payment => payment.orderId));
  authorizedOrders.forEach(order => {
    for (const line of order.lines) {
      const payment = line.paymentId && payments[line.paymentId];
      if (!payment || line.kind !== 'paid' || (line.refundedFace || 0) >= line.face || !matches(payment.channel, filter.channel)) continue;
      paidByEvent[order.event.eventId] = (paidByEvent[order.event.eventId] || 0) + 1;
      if (periodPaymentIds.has(payment.id)) validCohortByEvent[order.event.eventId] = (validCohortByEvent[order.event.eventId] || 0) + 1;
    }
  });
  const eventRows = [...eventMap.values()].map(event => {
    const rows = journalsByEvent.get(event.eventId) || [];
    const capacity = filter.channel ? null : state.eventConfig?.[event.eventId]?.paidCapacity ?? null;
    const sold = paidByEvent[event.eventId] || 0;
    const account = state.balances?.[event.eventId];
    const balance = !filter.channel && account && matchesEvent(account.event) ? account.flow.organizer - account.flow.payouts : null;
    const organizer = state.organizers?.[event.organizerId];
    const payouts = payoutsByEvent.get(event.eventId) || [];
    const inFlight = payouts.filter(row => ['pending', 'approved', 'processing'].includes(row.status)).reduce((sum, row) => sum + row.amount, 0);
    const latestPayout = payouts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { ...event, totals: { ...rollup(rows), paid: validCohortByEvent[event.eventId] || 0 }, sold, capacity,
      sellThrough: capacity === null ? null : ratio(sold, capacity), balance, inFlight,
      payoutStatus: latestPayout?.status || null, payoutIssuedAt: latestPayout?.createdAt || null,
      verification: organizer?.verification || 'unverified', agreement: organizer?.agreement || null, reserve: organizer?.reserve ?? null,
      ...(filter.eventId ? { tierCapacities: state.eventConfig?.[event.eventId]?.tiers || {} } : {}) };
  });
  const sort = (item: typeof eventRows[number]) =>
    filter.sort === 'gross' || filter.sort === 'sales' ? item.totals.gross : filter.sort === 'profit' ? item.totals.profit :
    filter.sort === 'sold' ? item.sold : filter.sort === 'sellThrough' ? item.sellThrough : item.startDate;
  eventRows.sort((a, b) => {
    const left = sort(a), right = sort(b);
    if (left === null || right === null) return left === right ? a.eventId.localeCompare(b.eventId) : left === null ? 1 : -1;
    const order = left < right ? -1 : left > right ? 1 : a.eventId.localeCompare(b.eventId);
    return (filter.direction === 'asc' ? 1 : -1) * order;
  });
  const coveredUpcoming = eventRows.filter(item => item.startDate >= asOf && item.status !== 'cancelled' && (item.capacity || 0) > 0);
  const now = Date.parse(asOf);
  const elapsed = coveredUpcoming.filter(item => item.sellThrough !== null && item.sellThrough < (filter.lowSellThrough ?? 0.4))
    .map(item => ({ ...item, days: Math.ceil((Date.parse(item.startDate) - now) / day) }))
    .sort((a, b) => a.days - b.days);
  const series = new Map<string, Journal[]>();
  journals.forEach(row => {
    const date = local(row.postedAt);
    const weekday = (new Date(date).getUTCDay() + 6) % 7;
    const bucket = filter.interval === 'month' ? date.slice(0, 7) : filter.interval === 'week'
      ? new Date(Date.parse(date) - weekday * day).toISOString().slice(0, 10) : date;
    const list = series.get(bucket) || [];
    list.push(row);
    series.set(bucket, list);
  });
  const channels = new Map<string, Flow>();
  journals.filter(row => row.channel).forEach(row => channels.set(row.channel!, mergeFlow(channels.get(row.channel!) || zeroFlow(), row.flow)));
  const byOrder = (order: Order) => {
    const ownPayments = paymentsByOrder.get(order.id) || [];
    const rows = journalsByOrder.get(order.id) || [];
    return { id: order.id, eventId: order.event.eventId, event: order.event.title, buyer: mask(order.buyer), createdAt: order.createdAt,
      status: !ownPayments.length ? (order.lines.some(line => line.ticketId) ? 'issued' :
        order.lastFailure ? 'payment failed' : order.expiresAt < asOf ? 'expired' : 'awaiting payment')
        : order.lines.every(line => line.kind !== 'paid' || (line.refundedFace || 0) >= line.face) ? 'refunded'
          : order.lines.some(line => line.kind === 'paid' && !line.paymentId) ? 'partially captured' : 'captured',
      payments: ownPayments.map(payment => {
        const { id, amount, channel, capturedAt, fee, settledAt } = payment;
        return { id, amount, channel, capturedAt, fee: fee ?? null, settledAt: settledAt || null,
          key: order.lines.find(line => line.paymentId && payments[line.paymentId] === payment)?.paymentId || null };
      }),
      totals: rollup(rows), policy: order.policy, failureReference: order.lastFailure?.reference || null,
      tickets: order.lines.filter(line => !filter.channel || (line.paymentId && matches(payments[line.paymentId]?.channel || '', filter.channel)))
        .map(line => ({ id: line.id, tier: line.tier, kind: line.kind, face: line.face, tax: line.tax, commission: line.commission, fixed: line.fixed,
          paymentId: line.paymentId || null, refundedFace: line.refundedFace || 0, refundedTax: line.refundedTax || 0,
          ticketId: filter.eventId ? line.ticketId || null : null, checkedInAt: line.checkedInAt || null,
          valid: !!line.ticketId && currentEvents.get(order.event.eventId)?.status !== 'cancelled' &&
            (line.kind !== 'paid' || (line.refundedFace || 0) < line.face) })),
    };
  };
  const orderRows = authorizedOrders.filter(order => (!filter.orderSearch ||
    [order.id, mask(order.buyer), ...(paymentsByOrder.get(order.id) || []).map(payment => payment.id)]
      .some(value => value.toLowerCase().includes(filter.orderSearch!))) &&
    (periodOrderIds.has(order.id) || journalsByOrder.has(order.id) ||
      (order.lastFailure && periodContains(order.lastFailure.at) && matches(order.lastFailure.channel, filter.channel)) ||
      (!filter.channel && filter.eventId && periodContains(order.createdAt))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ranking = [...eventRows].sort((a, b) => {
    const metric = (item: typeof a) => filter.sort === 'profit' ? item.totals.profit : filter.sort === 'sold' ? item.totals.paid : item.totals.gross;
    return (metric(b) ?? -Infinity) - (metric(a) ?? -Infinity) || a.title.localeCompare(b.title);
  }).slice(0, 5);
  const offset = (filter.page || 0) * 20;
  const paginate = <T>(rows: T[]) => fullExport ? rows : rows.slice(offset, offset + 20);
  const summary = rollup(journals);
  const disputed = new Set(allCases.filter(row => row.kind === 'dispute' && periodPaymentIds.has(payments[row.paymentId]?.id) &&
    periodContains(row.createdAt)).map(row => row.orderId));
  const organizerRows = eventRows.filter(item => item.balance !== null || item.reserve !== null);
  const tiers = new Map<string, Flow>();
  journals.filter(row => row.tierId).forEach(row => tiers.set(row.tierId!, mergeFlow(tiers.get(row.tierId!) || zeroFlow(), row.flow)));
  const inventory = new Map<string, { paid: number; free: number; complimentary: number; reserved: number; attended: number }>();
  let attendeeCount = 0;
  let checkInCount = 0;
  if (filter.eventId) authorizedOrders.forEach(order => {
    const held = order.expiresAt > asOf;
    order.lines.forEach(line => {
      const item = inventory.get(line.tierId) || { paid: 0, free: 0, complimentary: 0, reserved: 0, attended: 0 };
      const valid = line.ticketId && currentEvents.get(order.event.eventId)?.status !== 'cancelled' &&
        (line.kind !== 'paid' || (line.refundedFace || 0) < line.face);
      if (valid) {
        item[line.kind]++;
        attendeeCount++;
        if (line.checkedInAt) { item.attended++; checkInCount++; }
      } else if (!line.paymentId && !line.ticketId && held) item.reserved++;
      inventory.set(line.tierId, item);
    });
  });
  const unmatched = periodPayments.filter(payment => payment.fee === undefined || !payment.settledAt).length;
  return {
    source: 'verified' as const, currency: 'JMD' as const, asOf, from: filter.from, to: filter.to,
    hasRecords: journals.length > 0,
    reconciliation: { captures: periodPayments.length, unmatched, referenceCount: journals.length },
    attendance: { issued: attendeeCount, checkedIn: checkInCount },
    inventory: Array.from(inventory, ([id, counts]) => ({ id, ...counts })),
    permissions: { export: access.export, payout: access.payout, refund: access.refund, configure: access.superAdmin },
    totals: { ...summary, paid: Object.values(validCohortByEvent).reduce((a, b) => a + b, 0), orders: periodOrderIds.size,
      averageOrderValue: ratio(summary.net, periodOrderIds.size), chargebackRate: ratio(disputed.size, periodOrderIds.size),
      sellThrough: ratio(coveredUpcoming.reduce((sum, item) => sum + item.sold, 0), coveredUpcoming.reduce((sum, item) => sum + (item.capacity || 0), 0)),
      capacityCoverage: coveredUpcoming.length,
    },
    series: [...series].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => ({ date, ...rollup(rows) })),
    channels: [...channels].map(([name, flow]) => ({ name, gross: flow.gross, net: flow.gross - flow.refunds, paid: flow.paid })),
    tiers: [...tiers].map(([id, flow]) => ({ id, ...flow })),
    eventRows: paginate(eventRows), totalEvents: eventRows.length, rankings: ranking, lowSellThrough: elapsed.slice(0, 5),
    orders: fullExport ? [] : paginate(orderRows).map(byOrder), totalOrders: orderRows.length,
    ledger: paginate([...journals].sort((a, b) => b.postedAt.localeCompare(a.postedAt) || a.id.localeCompare(b.id))), totalLedger: journals.length,
    payouts: paginate(allPayouts.filter(row => periodContains(row.paidAt || row.createdAt)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    totalPayouts: allPayouts.filter(row => periodContains(row.paidAt || row.createdAt)).length,
    cases: allCases.filter(row => periodContains(row.createdAt)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(offset, offset + 20),
    totalCases: allCases.filter(row => periodContains(row.createdAt)).length,
    organizers: paginate(organizerRows), totalOrganizers: organizerRows.length,
    policies: values(state.policies).sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt)),
    audit: values(state.audit).filter(row => row.event ? matchesEvent(row.event) : access.national)
      .filter(row => periodContains(row.at)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10),
  };
}

export function csvCell(value: string | number) {
  const string = String(value);
  const safe = typeof value === 'string' && /^[\s]*[=+\-@]|^[\t\r\n]/.test(string) ? "'" + string : string;
  return '"' + safe.replace(/"/g, '""') + '"';
}

