import { createHash, randomUUID } from 'node:crypto';
import { allocate, captureFlow, journalEntries, mergeFlow, money, refundFlow, zeroFlow } from './financeCore';
import type { Entry, EventIdentity, Flow, Line, Policy } from './financeCore';

export type Ticket = Line & { paymentId?: string; refundedFace?: number; refundedTax?: number; ticketId?: string; checkedInAt?: string };
export type Order = { id: string; event: EventIdentity; currency: 'JMD'; buyer: string; createdAt: string; expiresAt: string; policy: Policy; lines: Ticket[];
  lastFailure?: { reference: string; channel: string; at: string } };
export type Payment = {
  id: string; orderId: string; capturedAt: string; amount: number; lineIds: string[];
  fee?: number; feeKnownAt?: string; feeRevisionAt?: string; allocation?: Record<string, number>; settledAt?: string; channel: string;
};
export type Journal = {
  id: string; kind: 'capture' | 'issue' | 'refund' | 'processor_fee' | 'direct_cost' | 'payout';
  postedAt: string; event: EventIdentity; currency: 'JMD'; sourceId: string;
  flow: Flow; entries: Entry[]; orderId?: string; paymentId?: string; tierId?: string; channel?: string; feePending?: boolean;
};
export type Organizer = { id: string; name: string; verification: 'unverified' | 'verified'; agreement?: string; reserve: number; delayDays: number };
export type Capacity = { organizerId: string; paidCapacity?: number; tiers?: Record<string, number> };
export type Case = {
  id: string; kind: 'refund' | 'dispute'; event: EventIdentity; paymentId: string; orderId: string;
  reason: string; createdAt: string; status: 'requested' | 'approved' | 'processing' | 'completed' | 'failed' | 'open' | 'won' | 'lost';
  face: number; tax: number; ticketIds?: string[]; providerReference?: string;
};
export type Payout = {
  id: string; event: EventIdentity; amount: number; status: 'pending' | 'approved' | 'processing' | 'paid' | 'failed';
  createdAt: string; eligibleAt: string; approvedAt?: string; paidAt?: string; reference?: string; requestedBy: string; approvedBy?: string;
};
export type FinanceState = {
  revision?: string;
  orders?: Record<string, Order>; payments?: Record<string, Payment>; journals?: Record<string, Journal>;
  payouts?: Record<string, Payout>; cases?: Record<string, Case>; policies?: Record<string, Policy>;
  eventConfig?: Record<string, Capacity>; organizers?: Record<string, Organizer>;
  balances?: Record<string, { event: EventIdentity; flow: Flow }>;
  ticketIndex?: Record<string, { orderId: string; lineId: string }>;
  approvalActors?: Record<string, string>;
  deliveries?: Record<string, { at: string; digest: string }>;
  audit?: Record<string, { at: string; actor: string; action: string; sourceId: string; event?: EventIdentity; reason?: string }>;
};

export const key = (value: string) => createHash('sha256').update(value).digest('hex');
export const id = (value: unknown): string => {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_:-]{1,128}$/.test(value) ||
    Object.prototype.hasOwnProperty.call(Object.prototype, value) || value === 'prototype') throw new Error('Invalid identifier.');
  return value;
};
export const text = (value: unknown, max = 200): string => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error('Invalid text.');
  return value.trim();
};
export const iso = (value: unknown) => {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Error('Invalid date.');
  return new Date(value).toISOString();
};
const uniqueIds = (value: unknown): string[] => {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw new Error('Missing or oversized ticket list.');
  const ids = value.map(id);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate ticket identifier.');
  return ids;
};
const deterministicId = (...parts: string[]) => key(parts.join('\0'));
export function addJournal(state: FinanceState, event: EventIdentity, kind: Journal['kind'], postedAt: string, sourceId: string, flow: Flow,
  options: Pick<Journal, 'orderId' | 'paymentId' | 'tierId' | 'channel' | 'feePending'> = {}) {
  const journalId = deterministicId(kind, sourceId, options.tierId || '', event.eventId);
  const journals = state.journals ||= {};
  if (journals[journalId]) return;
  journals[journalId] = { id: journalId, kind, postedAt, sourceId, currency: 'JMD', event, flow, entries: journalEntries(flow), ...options };
  const balances = state.balances ||= {};
  const balance = balances[event.eventId] || { event, flow: zeroFlow() };
  balance.event = event;
  mergeFlow(balance.flow, flow);
  balances[event.eventId] = balance;
}
export const balanceFor = (state: FinanceState, eventId: string) =>
  Object.values(state.journals || {}).filter(row => row.event.eventId === eventId)
    .reduce((sum, row) => sum + row.flow.organizer - row.flow.payouts, 0);

type Payload = Record<string, unknown>;
const record = (value: unknown): Payload => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid payload.');
  return value as Payload;
};

export function applyProviderEvent(state: FinanceState, body: unknown, digest: string): boolean {
  const item = record(body);
  const delivery = deterministicId('delivery', id(item.deliveryId));
  const now = iso(item.postedAt);
  const deliveries = state.deliveries ||= {};
  if (deliveries[delivery]) {
    if (deliveries[delivery].digest !== digest) throw new Error('Delivery identifier conflict.');
    return false;
  }
  if (item.currency !== 'JMD') throw new Error('A configured currency policy is required.');
  const source = id(item.reference);
  const payments = state.payments ||= {};
  const orders = state.orders ||= {};
  const cases = state.cases ||= {};
  const payoutRows = state.payouts ||= {};
  const moneyOrZero = (amount: unknown) => amount == null ? 0 : money(amount);
  const occurred = new Date(now).getTime();
  if (occurred > Date.now() + 5 * 60_000) throw new Error('Future provider posting.');

  if (item.type === 'payment_failed') {
    const order = orders[id(item.orderId)];
    if (!order || now < order.createdAt) throw new Error('Failed payment must reference a known order.');
    if (!order.lastFailure || now > order.lastFailure.at) {
      order.lastFailure = { reference: source, channel: text(item.channel, 40), at: now };
    }
  } else if (item.type === 'captured') {
    const paymentId = deterministicId('payment', source);
    const previous = payments[paymentId];
    const order = orders[id(item.orderId)];
    const lineIds = uniqueIds(item.lineIds);
    if (!order || occurred < Date.parse(order.createdAt) || occurred > Date.parse(order.expiresAt)) throw new Error('Unknown or expired order.');
    const amount = money(item.amount);
    if (previous) {
      if (previous.orderId !== order.id || previous.amount !== amount || previous.lineIds.slice().sort().join() !== lineIds.slice().sort().join()) throw new Error('Payment reference conflict.');
      return false;
    }
    const lines = lineIds.map(lineId => {
      const line = order.lines.find(row => row.id === lineId);
      if (!line || line.paymentId || line.kind !== 'paid') throw new Error('Ticket is not payable.');
      return line;
    });
    if (amount !== lines.reduce((sum, line) => sum + line.face + line.tax, 0)) throw new Error('Amount differs from server quote.');
    const fee = item.fee == null ? undefined : money(item.fee);
    const channel = text(item.channel, 40);
    const allocation = fee === undefined ? {} : allocate(fee, lines.map(line => ({ id: line.id, weight: line.face + line.tax })));
    const payment: Payment = { id: source, orderId: order.id, capturedAt: now, amount, lineIds, channel };
    if (fee !== undefined) Object.assign(payment, { fee, feeKnownAt: now, feeRevisionAt: now, allocation });
    payments[paymentId] = payment;
    const byTier = new Map<string, Ticket[]>();
    lines.forEach(line => {
      line.paymentId = paymentId;
      line.ticketId = randomUUID();
      (state.ticketIndex ||= {})[line.ticketId] = { orderId: order.id, lineId: line.id };
      const tier = byTier.get(line.tierId) || [];
      tier.push(line);
      byTier.set(line.tierId, tier);
    });
    byTier.forEach((tier, tierId) => {
      const flow = captureFlow(tier);
      flow.processing = tier.reduce((sum, line) => sum + (allocation[line.id] || 0), 0);
      flow.organizer -= flow.processing;
      addJournal(state, order.event, 'capture', now, source, flow, { orderId: order.id, paymentId, tierId, channel, feePending: fee === undefined });
    });
  } else if (item.type === 'payout_status') {
    const payout = payoutRows[id(item.payoutId)];
    if (!payout || !payout.approvedAt || occurred < Date.parse(payout.approvedAt) || (payout.reference && payout.reference !== source)) throw new Error('Payout is not approved.');
    if (Object.values(payoutRows).some(row => row.id !== payout.id && row.reference === source)) throw new Error('Payout reference conflict.');
    if (payout.status === 'paid') return false;
    if (payout.status === 'failed') throw new Error('A failed payout requires a new approval.');
    if (item.status === 'paid') {
      if (money(item.amount) !== payout.amount) throw new Error('Payout amount mismatch.');
      addJournal(state, payout.event, 'payout', now, source, { ...zeroFlow(), payouts: payout.amount });
      payout.status = 'paid';
      payout.paidAt = now;
    } else if (item.status === 'failed' || item.status === 'processing') payout.status = item.status;
    else throw new Error('Unsupported payout status.');
    payout.reference = source;
  } else {
    const paymentId = deterministicId('payment', id(item.paymentReference));
    const payment = payments[paymentId];
    const order = payment && orders[payment.orderId];
    if (!payment || !order || occurred < Date.parse(payment.capturedAt)) throw new Error('Payment must be captured first.');
    const context = { orderId: order.id, paymentId, channel: payment.channel };
    if (item.type === 'processor_fee') {
      if (payment.feeRevisionAt && now < payment.feeRevisionAt) throw new Error('Stale fee revision.');
      const fee = money(item.fee);
      const lines = order.lines.filter(line => payment.lineIds.includes(line.id));
      const next = allocate(fee, lines.map(line => ({ id: line.id, weight: line.face + line.tax })));
      const deltas = new Map<string, number>();
      lines.forEach(line => deltas.set(line.tierId, (deltas.get(line.tierId) || 0) + next[line.id] - (payment.allocation?.[line.id] || 0)));
      if (Object.values(state.journals || {}).some(row => row.kind === 'processor_fee' && row.sourceId === source)) return false;
      deltas.forEach((processing, tierId) => addJournal(state, order.event, 'processor_fee', now, source, { ...zeroFlow(), processing, organizer: -processing }, { ...context, tierId }));
      Object.assign(payment, { fee, feeKnownAt: payment.feeKnownAt || now, feeRevisionAt: now, allocation: next });
      if (item.settled === true) payment.settledAt = now;
    } else if (item.type === 'refund_status') {
      const linkedCase = cases[id(item.caseId)];
      if (!linkedCase || linkedCase.kind !== 'refund' || linkedCase.paymentId !== paymentId ||
        !['approved', 'processing'].includes(linkedCase.status)) throw new Error('Refund status requires an approved request.');
      if (item.status !== 'failed' && item.status !== 'processing') throw new Error('Use the refund event to confirm an actual reversal.');
      if (linkedCase.providerReference && linkedCase.providerReference !== source) throw new Error('Refund reference conflict.');
      linkedCase.providerReference = source;
      linkedCase.status = item.status;
    } else if (item.type === 'refund' || item.type === 'dispute_lost') {
      const caseId = deterministicId('reversal', source);
      if (cases[caseId]) return false;
      const disposition = item.type === 'refund' ? 'refund' : 'dispute';
      const linkedCase = item.caseId ? cases[id(item.caseId)] : undefined;
      if (item.caseId && (!linkedCase || linkedCase.paymentId !== paymentId || linkedCase.kind !== disposition ||
          (disposition === 'refund' ? !['approved', 'processing'].includes(linkedCase.status) : linkedCase.status !== 'open'))) {
        throw new Error('Provider event does not match a pending case.');
      }
      if (!Array.isArray(item.lines) || !item.lines.length || item.lines.length > 100) throw new Error('Invalid refund lines.');
      const totals = zeroFlow();
      const byTier = new Map<string, Flow>();
      const seen = new Set<string>();
      for (const raw of item.lines) {
        const refund = record(raw);
        const line = order.lines.find(row => row.id === refund.id && row.paymentId === paymentId);
        if (!line || seen.has(line.id)) throw new Error('Invalid refund ticket.');
        seen.add(line.id);
        const face = money(refund.face);
        const tax = moneyOrZero(refund.tax);
        const flow = refundFlow(line, { face: line.refundedFace || 0, tax: line.refundedTax || 0 }, { face, tax });
        line.refundedFace = (line.refundedFace || 0) + face;
        line.refundedTax = (line.refundedTax || 0) + tax;
        byTier.set(line.tierId, mergeFlow(byTier.get(line.tierId) || zeroFlow(), flow));
        mergeFlow(totals, flow);
      }
      if (linkedCase && (totals.refunds !== linkedCase.face || -totals.tax !== linkedCase.tax ||
        linkedCase.ticketIds?.some(lineId => !seen.has(lineId)))) throw new Error('Provider reversal differs from approval.');
      byTier.forEach((flow, tierId) => addJournal(state, order.event, 'refund', now, source, flow, { ...context, tierId }));
      const completed: Case = { id: caseId, kind: disposition, event: order.event, orderId: order.id, paymentId,
        reason: disposition === 'refund' ? 'Processor refund' : 'Processor-confirmed chargeback', createdAt: now,
        face: totals.refunds, tax: -totals.tax, status: disposition === 'refund' ? 'completed' : 'lost', providerReference: source };
      cases[caseId] = completed;
      if (linkedCase) {
        completed.reason = linkedCase.reason;
        if (linkedCase.providerReference && linkedCase.providerReference !== source) throw new Error('Refund reference conflict.');
        Object.assign(linkedCase, { status: completed.status, providerReference: source });
      }
    } else if (item.type === 'dispute_opened' || item.type === 'dispute_won') {
      const caseId = deterministicId('dispute', source);
      const existing = cases[caseId];
      if (existing && existing.paymentId !== paymentId) throw new Error('Dispute reference conflict.');
      if (item.type === 'dispute_won' && existing?.status !== 'open') throw new Error('Dispute must be pending.');
      if (existing && item.type === 'dispute_won') existing.status = 'won';
      if (!existing) cases[caseId] = { id: caseId, kind: 'dispute', event: order.event, orderId: order.id, paymentId,
        reason: 'Processor dispute', createdAt: now, status: 'open', face: money(item.amount), tax: 0, providerReference: source };
    } else if (item.type === 'direct_cost') {
      addJournal(state, order.event, 'direct_cost', now, source, { ...zeroFlow(), direct: money(item.amount) }, context);
    } else throw new Error('Unsupported provider event.');
  }
  deliveries[delivery] = { at: now, digest };
  return true;
}
