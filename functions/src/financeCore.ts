/** Integer JMD minor units. Pricing is calculated per ticket, then summed. */
export const pricing = {
  id: 'jmd-v1', effectiveAt: '2026-12-04T05:00:00.000Z', currency: 'JMD',
  commissionBps: 500, fixedFeeMinor: 10_000, platformFeePayer: 'organizer',
  processingCostBearer: 'organizer', refundPolicy: 'proportional-v1',
} as const;

export type Policy = Omit<typeof pricing, 'id' | 'effectiveAt' | 'commissionBps' | 'fixedFeeMinor'> & {
  id: string; effectiveAt: string; commissionBps: number; fixedFeeMinor: number; updatedBy?: string;
};
export type Line = {
  id: string; tierId: string; tier: string; face: number; tax: number;
  commission: number; fixed: number; kind: 'paid' | 'free' | 'complimentary';
};
export type EventIdentity = {
  eventId: string; title: string; organizerId: string; organizer: string;
  parish: string; category: string; status: string; startDate: string; endDate: string;
};

export type Flow = {
  gross: number; refunds: number; commission: number; fixed: number;
  processing: number; direct: number; paid: number; free: number; organizer: number;
  tax: number; payouts: number;
};
export const zeroFlow = (): Flow => ({
  gross: 0, refunds: 0, commission: 0, fixed: 0, processing: 0,
  direct: 0, paid: 0, free: 0, organizer: 0, tax: 0, payouts: 0,
});

export const money = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid integer minor-unit amount.');
  return value;
};

export function halfUp(value: number, multiplier: number, divisor: number): number {
  money(value); money(multiplier); money(divisor);
  if (!divisor) throw new Error('Invalid rounding denominator.');
  const d = BigInt(divisor);
  const result = Number((BigInt(value) * BigInt(multiplier) * BigInt(2) + d) / (d * BigInt(2)));
  return money(result);
}

export function priceTicket(line: Pick<Line, 'id' | 'tierId' | 'tier' | 'face' | 'tax' | 'kind'>, policy: Policy): Line {
  const face = money(line.face);
  money(line.tax);
  if (line.kind === 'paid' && face === 0) throw new Error('Paid tickets require a positive price.');
  if (line.kind !== 'paid' && (face || line.tax)) throw new Error('Free and complimentary tickets must have a zero price.');
  return {
    ...line,
    commission: line.kind === 'paid' ? halfUp(face, policy.commissionBps, 10_000) : 0,
    fixed: line.kind === 'paid' ? money(policy.fixedFeeMinor) : 0,
  };
}

/** Largest remainder allocation with stable ID tie-breaking. */
export function allocate(total: number, lines: { id: string; weight: number }[]): Record<string, number> {
  money(total);
  const sum = lines.reduce((result, line) => money(result + money(line.weight)), 0);
  if (total && !sum) throw new Error('Cannot allocate an expense to zero captured value.');
  if (!sum) return Object.fromEntries(lines.map(line => [line.id, 0]));
  const denominator = BigInt(sum);
  const shares = lines.map(({ id, weight }) => {
    const numerator = BigInt(total) * BigInt(weight);
    return { id, amount: Number(numerator / denominator), remainder: numerator % denominator };
  }).sort((a, b) => a.remainder === b.remainder ? a.id.localeCompare(b.id, 'en') : a.remainder > b.remainder ? -1 : 1);
  const remainder = total - shares.reduce((sum, share) => sum + share.amount, 0);
  return Object.fromEntries(shares.map((share, index) => [share.id, share.amount + (index < remainder ? 1 : 0)]));
}

export function captureFlow(lines: Line[]): Flow {
  return lines.reduce((flow, line) => {
    flow.gross += line.face;
    flow.commission += line.commission;
    flow.fixed += line.fixed;
    flow.tax += line.tax;
    flow.organizer += line.face - line.commission - line.fixed;
    if (line.kind === 'paid') flow.paid++;
    else flow.free++;
    return flow;
  }, zeroFlow());
}

export function refundFlow(line: Line, before: { face: number; tax: number }, requested: { face: number; tax: number }): Flow {
  const face = money(before.face + money(requested.face));
  const tax = money(before.tax + money(requested.tax));
  if (line.kind !== 'paid' || face > line.face || tax > line.tax || !(requested.face || requested.tax)) throw new Error('Invalid or excessive refund.');
  const commission = halfUp(line.commission, face, line.face) - halfUp(line.commission, before.face, line.face);
  const full = face === line.face && before.face < line.face;
  const fixed = full ? line.fixed : 0;
  return { ...zeroFlow(), refunds: requested.face, tax: 0 - requested.tax, commission: 0 - commission,
    fixed: 0 - fixed, organizer: commission + fixed - requested.face, paid: full ? -1 : 0 };
}

export type Account = 'processor_cash' | 'organizer_payable' | 'tax_payable' | 'commission_revenue' | 'service_fee_revenue' | 'processing_expense' | 'direct_expense';
export type Entry = { account: Account; debit: number; credit: number };

/** Balance the cash account against the liabilities, revenue and expense accounts. */
export function journalEntries(flow: Flow): Entry[] {
  const signed: [Account, number][] = [
    ['organizer_payable', -flow.organizer + flow.payouts], ['tax_payable', -flow.tax],
    ['commission_revenue', -flow.commission], ['service_fee_revenue', -flow.fixed],
    ['direct_expense', flow.direct],
  ];
  signed.unshift(['processor_cash', -signed.reduce((sum, [, value]) => sum + value, 0)]);
  return signed.filter(([, value]) => value !== 0).map(([account, value]) => ({
    account, debit: money(Math.max(value, 0)), credit: money(Math.max(-value, 0)),
  }));
}

export const mergeFlow = (target: Flow, source: Flow) => {
  (Object.keys(target) as (keyof Flow)[]).forEach(key => { target[key] += source[key]; });
  return target;
};
export const ratio = (numerator: number, denominator: number) => denominator > 0 ? numerator / denominator : null;
export function summarize(flow: Flow, pendingFees: number) {
  const net = flow.gross - flow.refunds;
  const platform = flow.commission + flow.fixed;
  // BK earns the selling fees. Organizer-borne processing is not a BK expense.
  const profit = platform;
  return { ...flow, net, platform, profit, pendingFees, payable: flow.organizer - flow.payouts,
    margin: profit === null ? null : ratio(profit, platform), takeRate: ratio(platform, net),
    refundRate: ratio(flow.refunds, flow.gross) };
}
