import { randomUUID } from 'node:crypto';
import * as admin from 'firebase-admin';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { financeAccess } from './financeAccess';
import { captureFlow, money, priceTicket, pricing, refundFlow } from './financeCore';
import type { EventIdentity, Flow, Policy } from './financeCore';
import { csvCell, reportFinance } from './financeReporting';
import type { ReportFilter } from './financeReporting';
import { signedProviderAdapter } from './financeProvider';
import { addJournal, applyProviderEvent, id, iso, key, text } from './financeStore';
import type { Case, FinanceState, Journal, Order, Payout, Ticket } from './financeStore';

if (!admin.apps.length) admin.initializeApp();
const region = 'us-central1';
const root = () => admin.database().ref('eventFinance/v1');
const database = () => admin.database().ref('events');
const storageLimit = 8000;
const day = 86_400_000;
const toString = (value: unknown) => typeof value === 'string' ? value : '';
type Data = Record<string, unknown>;
type RawEvent = { title?: string; organizer?: string; venue?: { parish?: string }; status?: string; hiddenFromGuests?: boolean;
  category?: string; startDate?: string; endDate?: string; ticketTiers?: Record<string, { id: string; name: string; price: number }> };
const identity = (eventId: string, raw: RawEvent, organizerId?: string): EventIdentity => ({
  eventId, organizerId: organizerId || 'unconfigured:' + eventId, title: raw.title || 'Untitled event', organizer: raw.organizer || 'Unassigned',
  parish: raw.venue?.parish || '', category: raw.category || '', status: raw.status || 'draft',
  startDate: raw.startDate || '', endDate: raw.endDate || '',
});
const activePolicy = (state: FinanceState, at: string): Policy =>
  Object.values(state.policies || {}).filter(policy => policy.effectiveAt <= at)
    .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt))[0] || pricing;
const invalid = (error: unknown): never => {
  if (error instanceof HttpsError) throw error;
  throw new HttpsError('failed-precondition', error instanceof Error ? error.message : 'Finance operation could not be completed.');
};
async function limited<T>(query: admin.database.Query): Promise<Record<string, T>> {
  const result = await query.limitToFirst(storageLimit + 1).get();
  if (result.numChildren() > storageLimit) throw new HttpsError('resource-exhausted', 'The finance dataset exceeds this reporting window. Narrow the range or use a configured reporting replica.');
  const data: Record<string, T> = {};
  result.forEach(child => { if (child.key) data[child.key] = child.val() as T; });
  return data;
}
function filters(data: Data, now: string): ReportFilter {
  const from = data.from === 'all' ? '1970-01-01T00:00:00.000Z' : data.from ? iso(data.from) : new Date(Date.parse(now) - 30 * day).toISOString();
  const to = data.to ? iso(data.to) : new Date(Date.parse(now) + 1).toISOString();
  if (from >= to || (data.currency && data.currency !== 'JMD')) throw new Error('Select a valid range and JMD currency.');
  const eventFrom = data.eventFrom ? iso(toString(data.eventFrom) + 'T00:00:00-05:00') : undefined;
  const eventTo = data.eventTo ? new Date(Date.parse(iso(toString(data.eventTo) + 'T00:00:00-05:00')) + day).toISOString() : undefined;
  if (eventFrom && eventTo && eventFrom >= eventTo) throw new Error('Select a valid event-date range.');
  return { from, to, eventFrom, eventTo, eventId: data.eventId ? id(data.eventId) : undefined,
    parish: toString(data.parish), organizer: toString(data.organizer), category: toString(data.category), status: toString(data.status),
    channel: toString(data.channel), sort: toString(data.sort) || 'gross', direction: toString(data.direction), interval: toString(data.interval),
    eventSearch: toString(data.eventSearch).slice(0, 120).trim().toLowerCase(),
    orderSearch: toString(data.orderSearch).slice(0, 120).trim().toLowerCase(),
    lowSellThrough: typeof data.lowSellThrough === 'number' && data.lowSellThrough >= 0 && data.lowSellThrough <= 1 ? data.lowSellThrough : undefined,
    eventIds: Array.isArray(data.eventIds) ? data.eventIds.slice(0, storageLimit).map(id) : undefined,
    page: Math.min(400, money(data.page ?? 0)) };
}

async function readFinance(filter: ReportFilter, attempts = 2): Promise<{ state: FinanceState; events: EventIdentity[]; journals: Journal[] }> {
  const ref = root();
  const revisionBefore = (await ref.child('revision').get()).val();
  const state: FinanceState = {};
  const groups = ['orders', 'payments', 'payouts', 'cases', 'audit', 'balances', 'eventConfig', 'organizers', 'policies'] as const;
  const parallel = await Promise.all([
    limited<RawEvent>(database().orderByKey()),
    limited<Journal>(ref.child('journals').orderByChild('postedAt').startAt(filter.from).endBefore(filter.to)),
    ...groups.map(group => limited(ref.child(group).orderByKey())),
  ]);
  const [raw, journals, ...collections] = parallel;
  const revisionAfter = (await ref.child('revision').get()).val();
  if (revisionBefore !== revisionAfter) {
    if (attempts > 1) return readFinance(filter, attempts - 1);
    throw new HttpsError('unavailable', 'Finance records changed during the report. Retry to get a consistent snapshot.');
  }
  groups.forEach((group, index) => Object.assign(state, { [group]: collections[index] }));
  state.policies = { [pricing.id]: pricing, ...state.policies };
  const events = Object.entries(raw as Record<string, RawEvent>).map(([eventId, item]) => identity(eventId, item, state.eventConfig?.[eventId]?.organizerId));
  return { state, events, journals: Object.values(journals) as Journal[] };
}

export const eventFinanceReport = onCall({ region }, async request => {
  const access = financeAccess(request.auth?.token || {});
  if (!request.auth || !access.view) throw new HttpsError('permission-denied', 'Finance viewing permission is required.');
  const data = (request.data || {}) as Data;
  try {
    const now = new Date().toISOString();
    const filter = filters(data, now);
    const loaded = await readFinance(filter);
    if (filter.eventId) {
      const event = loaded.events.find(item => item.eventId === filter.eventId) ||
        loaded.journals.find(item => item.event.eventId === filter.eventId)?.event;
      if (!event || !access.eligible(event)) throw new HttpsError('permission-denied', 'This event is outside your finance scope.');
    }
    if (data.export && !access.export) throw new HttpsError('permission-denied', 'Financial export permission is required.');
    const report = reportFinance(loaded.state, loaded.events, loaded.journals, access, filter, now, !!data.export);
    if (!data.export) return { ...report, providerConnected: process.env.EVENT_FINANCE_LIVE_ADAPTER === 'true' &&
      (process.env.EVENT_FINANCE_WEBHOOK_SECRET?.length || 0) >= 32 };
    const rows: (string | number)[][] = [
      ['Blue Kottage', 'JMD minor units', 'Jamaica time', 'From inclusive', filter.from, 'To exclusive', filter.to],
      ['GMV excludes taxes and fees', 'Contribution profit deducts actual processing and direct costs', 'Blank cost or profit = reconciliation pending'],
    ];
    if (data.export === 'ledger') {
      rows.push(['Posted at', 'Journal', 'Event', 'Source', 'Account', 'Debit minor', 'Credit minor', 'Currency']);
        report.ledger.forEach(row => row.entries?.forEach(entry => rows.push([
          row.postedAt, row.id, row.event.title, row.sourceId, entry.account, entry.debit, entry.credit, row.currency,
        ])));
    } else if (data.export === 'payouts') {
      rows.push(['Event', 'Organizer', 'Created', 'Paid', 'Status', 'Amount minor', 'Provider reference']);
      report.payouts.forEach(row => rows.push([
        row.event.title, row.event.organizer, row.createdAt, row.paidAt || '', row.status, row.amount, row.reference || '',
      ]));
    } else if (data.export === 'sales') {
      rows.push(['Event', 'Organizer', 'GMV minor', 'Refunds minor', 'Net sales minor', 'Commission minor', 'Fixed fees minor',
        'Processing posted minor', 'Direct costs minor', 'Contribution profit minor', 'Pending fees', 'Organizer payable minor']);
      report.eventRows.forEach(row => rows.push([
        row.title, row.organizer, row.totals.gross, row.totals.refunds, row.totals.net, row.totals.commission, row.totals.fixed,
        row.totals.pendingFees ? '' : row.totals.processing, row.totals.direct, row.totals.profit ?? '', row.totals.pendingFees, row.balance ?? '',
      ]));
    } else throw new Error('Unsupported report export.');
    return { csv: rows.map(row => row.map(csvCell).join(',')).join('\r\n') };
  } catch (error) { return invalid(error); }
});

export const eventFinanceProviderWebhook = onRequest({ region }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).send('POST required.'); return; }
  const secret = process.env.EVENT_FINANCE_WEBHOOK_SECRET;
  if (!secret || process.env.EVENT_FINANCE_LIVE_ADAPTER !== 'true') { res.status(503).send('Provider adapter unavailable.'); return; }
  if (req.rawBody.length > 256_000 || !signedProviderAdapter(secret).verify(req.rawBody, req.get('X-BK-Timestamp') || '',
    req.get('X-BK-Signature') || '', Date.now())) { res.status(401).send('Invalid provider signature.'); return; }
  try {
    const body: unknown = JSON.parse(req.rawBody.toString('utf8'));
    await root().transaction((value: FinanceState | null) => {
      const state = value || {};
      if (!applyProviderEvent(state, body, key(req.rawBody.toString('utf8')))) return undefined;
      state.revision = randomUUID();
      return state;
    });
    res.status(200).json({ accepted: true });
  } catch { res.status(409).json({ accepted: false, retryAfterPrerequisite: true }); }
});

const validateAvailability = (state: FinanceState, eventId: string, lines: Ticket[], at: string) => {
  const tiers = state.eventConfig?.[eventId]?.tiers;
  if (!tiers) throw new Error('Ticket capacity is not configured.');
  const reserved: Record<string, number> = {};
  Object.values(state.orders || {}).filter(order => order.event.eventId === eventId).forEach(order => {
    order.lines.forEach(line => {
      const validIssued = line.ticketId && (line.kind !== 'paid' || (line.refundedFace || 0) < line.face);
      const held = !line.ticketId && line.kind === 'paid' && order.expiresAt > at;
      if (validIssued || held) reserved[line.tierId] = (reserved[line.tierId] || 0) + 1;
    });
  });
  lines.forEach(line => {
    reserved[line.tierId] = (reserved[line.tierId] || 0) + 1;
    if (tiers[line.tierId] === undefined || reserved[line.tierId] > tiers[line.tierId]) throw new Error('Not enough ticket capacity in this tier.');
  });
};
function buildTickets(raw: RawEvent, selection: unknown, policy: Policy, complimentary = false): Ticket[] {
  if (!Array.isArray(selection) || !selection.length || selection.length > 15) throw new Error('Select at least one ticket tier.');
  const tiers = Object.values(raw.ticketTiers || {});
  let count = 0;
  return selection.flatMap((item: Data) => {
    const tierId = id(item.tierId);
    const tier = tiers.find(entry => entry.id === tierId);
    const quantity = money(item.quantity);
    count += quantity;
    if (!tier || !quantity || count > 50) throw new Error('The selected ticket quantity or tier is invalid.');
    const face = complimentary ? 0 : money(Math.round(tier.price * 100));
    return Array.from({ length: quantity }, () => priceTicket({
      id: randomUUID(), tierId, tier: tier.name || tierId, face, tax: 0,
      kind: complimentary ? 'complimentary' : face ? 'paid' : 'free',
    }, policy));
  });
}

export const eventFinanceQuote = onCall({ region }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to continue.');
  if (process.env.EVENT_FINANCE_LIVE_ADAPTER !== 'true') throw new HttpsError('unavailable', 'Paid checkout is not connected.');
  try {
    const data = (request.data || {}) as Data;
    const eventId = id(data.eventId);
    const raw = (await database().child(eventId).get()).val() as RawEvent | null;
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    if (!raw || raw.status !== 'published' || raw.hiddenFromGuests || (raw.endDate || '') <= createdAt) throw new Error('Event is unavailable.');
    const orderId = key(request.auth.uid + ':' + id(data.requestId));
    const buyer = request.auth.uid;
    await root().transaction((value: FinanceState | null) => {
      const state = value || {};
      const orders = state.orders ||= {};
      if (orders[orderId]) {
        if (orders[orderId].event.eventId !== eventId) throw new Error('Order request conflicts with the existing quote.');
        return;
      }
      const organizerId = state.eventConfig?.[eventId]?.organizerId;
      if (!organizerId || state.organizers?.[organizerId]?.verification !== 'verified') throw new Error('Organizer verification is required for checkout.');
      const policy = activePolicy(state, createdAt);
      const lines = buildTickets(raw, data.lines, policy);
      if (lines.some(line => line.kind !== 'paid')) throw new Error('Use the free-ticket workflow for no-charge tickets.');
      validateAvailability(state, eventId, lines, createdAt);
      orders[orderId] = { id: orderId, event: identity(eventId, raw, organizerId), currency: 'JMD', buyer, createdAt, expiresAt, lines, policy };
      state.revision = randomUUID();
      return state;
    });
    const order = (await root().child('orders').child(orderId).get()).val() as Order;
    return { orderId, currency: 'JMD', expiresAt: order.expiresAt,
      amount: order.lines.reduce((sum, line) => sum + line.face + line.tax, 0),
      lines: order.lines.map(line => ({ id: line.id, face: line.face, tax: line.tax })) };
  } catch (error) { return invalid(error); }
});

export const eventFinanceAction = onCall({ region }, async request => {
  const access = financeAccess(request.auth?.token || {});
  if (!request.auth || !access.operational) throw new HttpsError('permission-denied', 'Event administration permission is required.');
  const actor = request.auth.uid;
  try {
    const data = (request.data || {}) as Data;
    const action = id(data.action);
    const requestId = key(actor + ':' + id(data.requestId));
    const eventId = data.eventId ? id(data.eventId) : '';
    const raw = eventId ? (await database().child(eventId).get()).val() as RawEvent | null : null;
    const now = new Date().toISOString();
    const reason = text(data.reason, 240);
    if (['policy', 'organizer', 'configure'].includes(action) && !access.superAdmin) throw new HttpsError('permission-denied', 'Pricing and settlement configuration requires super admin.');
    if (['requestPayout', 'approvePayout'].includes(action) && !access.payout) throw new HttpsError('permission-denied', 'Payout permission is required.');
    if (['requestRefund', 'approveRefund'].includes(action) && !access.refund) throw new HttpsError('permission-denied', 'Refund permission is required.');
    await root().transaction((value: FinanceState | null) => {
      const state = value || {};
      const audit = state.audit ||= {};
      if (audit[requestId]) {
        if (audit[requestId].action !== action) throw new Error('Request identifier conflicts with a previous action.');
        return;
      }
      const orders = state.orders ||= {};
      const payouts = state.payouts ||= {};
      const cases = state.cases ||= {};
      let event = raw ? identity(eventId, raw, state.eventConfig?.[eventId]?.organizerId) : undefined;
      if (event && !access.eligible(event)) throw new HttpsError('permission-denied', 'Event is outside your scope.');
      let sourceId = requestId;
      if (action === 'organizer') {
        const organizerId = id(data.organizerId);
        const delayDays = money(data.delayDays);
        if (delayDays > 365) throw new Error('Settlement delay cannot exceed 365 days.');
        const agreement = text(data.agreement, 160);
        (state.organizers ||= {})[organizerId] = { id: organizerId, name: text(data.name), agreement,
          verification: data.verified === true ? 'verified' : 'unverified', reserve: money(data.reserve), delayDays };
        sourceId = organizerId;
      } else if (action === 'configure') {
        if (!event || !raw) throw new Error('Event not found.');
        const organizerId = id(data.organizerId);
        if (!state.organizers?.[organizerId]) throw new Error('Register the organizer first.');
        if (state.balances?.[event.eventId] && event.organizerId !== organizerId) throw new Error('An event with posted entries cannot change organizer.');
        const tiers: Record<string, number> = {};
        const inputs = data.tiers as Data;
        if (!inputs || typeof inputs !== 'object') throw new Error('Enter capacity for the event tiers.');
        const paidIds = new Set(Object.values(raw.ticketTiers || {}).filter(line => line.price > 0).map(line => line.id));
        Object.values(raw.ticketTiers || {}).forEach(line => { tiers[id(line.id)] = money(inputs[line.id]); });
        (state.eventConfig ||= {})[event.eventId] = { organizerId, tiers,
          paidCapacity: Object.entries(tiers).reduce((sum, [tierId, capacity]) => sum + (paidIds.has(tierId) ? capacity : 0), 0) };
        sourceId = event.eventId;
      } else if (action === 'policy') {
        const commissionBps = money(data.commissionBps);
        const fixedFeeMinor = money(data.fixedFeeMinor);
        const effectiveAt = iso(data.effectiveAt);
        if (commissionBps > 10_000 || fixedFeeMinor > 1_000_000 || effectiveAt < now) throw new Error('Policy limits exceeded or effective date is in the past.');
        const policies = state.policies ||= {};
        if (Object.values(policies).some(policy => policy.effectiveAt === effectiveAt)) throw new Error('A policy already starts at this time.');
        policies[requestId] = { ...pricing, id: requestId, commissionBps, fixedFeeMinor, effectiveAt, updatedBy: actor };
      } else if (action === 'issue') {
        if (!event || !raw || event.status === 'cancelled') throw new Error('Event is unavailable.');
        const policy = activePolicy(state, now);
        const lines = buildTickets(raw, data.lines, policy, data.complimentary === true);
        if (lines.some(line => line.kind === 'paid')) throw new Error('Paid tickets require captured payments.');
        validateAvailability(state, event.eventId, lines, now);
        const index = state.ticketIndex ||= {};
        lines.forEach(line => {
          line.ticketId = randomUUID();
          index[line.ticketId] = { orderId: requestId, lineId: line.id };
        });
        orders[requestId] = { id: requestId, event, currency: 'JMD', buyer: '', createdAt: now, expiresAt: now, policy, lines };
        const byTier = new Map<string, Flow>();
        lines.forEach(line => {
          const flow = byTier.get(line.tierId) || captureFlow([]);
          flow.free += 1;
          byTier.set(line.tierId, flow);
        });
        byTier.forEach((flow, tierId) => addJournal(state, event!, 'issue', now, requestId, flow, { orderId: requestId, tierId }));
      } else if (action === 'checkIn') {
        const token = id(data.ticketId);
        const item = state.ticketIndex?.[token];
        const order = item && orders[item.orderId];
        const line = order?.lines.find(child => child.id === item?.lineId);
        if (!order || !line || (line.kind === 'paid' && (line.refundedFace || 0) >= line.face)) throw new Error('Ticket is no longer valid.');
        event = order.event;
        if (!access.eligible(event) || state.eventConfig?.[event.eventId]?.organizerId !== event.organizerId || raw?.status === 'cancelled' || eventId !== event.eventId) throw new Error('Ticket is outside your active event scope.');
        line.checkedInAt ||= now;
        sourceId = token;
      } else if (action === 'requestPayout') {
        if (!event || !raw || !event.endDate || event.endDate > now) throw new Error('Payouts are eligible after the event ends.');
        const organizer = state.organizers?.[event.organizerId];
        const relevantOrders = Object.values(orders).filter(order => order.event.eventId === event!.eventId);
        const relevantPayments = Object.values(state.payments || {}).filter(payment => relevantOrders.some(order => order.id === payment.orderId));
        if (organizer?.verification !== 'verified' || !organizer.agreement || !relevantPayments.length ||
          relevantPayments.some(payment => !payment.settledAt || payment.fee === undefined)) throw new Error('Verified organizer, accounting agreement and reconciled settlements are required.');
        if (Object.values(cases).some(row => row.event.eventId === event!.eventId && ['requested','approved','processing','open'].includes(row.status))) throw new Error('Resolve outstanding refund requests and disputes first.');
        const eligibleAt = new Date(Math.max(Date.parse(event.endDate), ...relevantPayments.map(payment => Date.parse(payment.settledAt!))) + organizer.delayDays * day).toISOString();
        if (eligibleAt > now) throw new Error('The settlement eligibility date has not arrived.');
        const balance = state.balances?.[event.eventId]?.flow;
        const held = Object.values(payouts).filter(row => row.event.eventId === event!.eventId &&
          ['pending', 'approved', 'processing'].includes(row.status)).reduce((sum, row) => sum + row.amount, 0);
        const amount = money(data.amount);
        if (!amount || !balance || amount > balance.organizer - balance.payouts - organizer.reserve - held) throw new Error('Amount exceeds the eligible organizer balance.');
        const payout: Payout = { id: requestId, event, amount, status: 'pending', createdAt: now, eligibleAt, requestedBy: actor };
        payouts[requestId] = payout;
      } else if (action === 'approvePayout') {
        const payout = payouts[id(data.id)];
        if (!payout || !access.eligible(payout.event) || payout.status !== 'pending' || payout.requestedBy === actor) throw new Error('Payout approval requires a different authorized reviewer.');
        payout.status = 'approved';
        payout.approvedAt = now;
        payout.approvedBy = actor;
        event = payout.event;
        sourceId = payout.id;
      } else if (action === 'requestRefund') {
        const paymentId = id(data.paymentId);
        const payment = state.payments?.[paymentId];
        const order = payment && orders[payment.orderId];
        const line = order?.lines.find(ticket => ticket.id === data.lineId && ticket.paymentId === paymentId);
        if (!order || !line || !access.eligible(order.event)) throw new Error('Payment is outside your scope.');
        if (Object.values(cases).some(row => row.paymentId === paymentId && ['requested','approved','processing','open'].includes(row.status))) throw new Error('A reversal for this payment is already in progress.');
        const face = money(data.face), tax = money(data.tax ?? 0);
        refundFlow(line, { face: line.refundedFace || 0, tax: line.refundedTax || 0 }, { face, tax });
        event = order.event;
        const refund: Case = { id: requestId, kind: 'refund', event, paymentId, orderId: order.id, reason, createdAt: now,
          status: 'requested', face, tax, ticketIds: [line.id] };
        cases[requestId] = refund;
        (state.approvalActors ||= {})[requestId] = actor;
      } else if (action === 'approveRefund') {
        const refund = cases[id(data.id)];
        if (!refund || !access.eligible(refund.event) || refund.status !== 'requested' || state.approvalActors?.[refund.id] === actor) throw new Error('Refund approval requires a different authorized reviewer.');
        refund.status = 'approved';
        event = refund.event;
        sourceId = refund.id;
      } else throw new Error('Unsupported finance action.');
      audit[requestId] = { at: now, actor, action, sourceId, reason, ...(event ? { event } : {}) };
      state.revision = randomUUID();
      return state;
    });
    return { id: requestId, recorded: true };
  } catch (error) { return invalid(error); }
});
