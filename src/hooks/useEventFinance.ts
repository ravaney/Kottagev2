import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../firebase';
import { isMockApiEnabled } from '../mockApi/config';

export interface FinanceTotals {
  gross: number; refunds: number; net: number; commission: number; fixed: number; platform: number;
  processing: number; direct: number; profit: number | null; organizer: number; payable: number;
  paid: number; free: number; tax: number; payouts: number; pendingFees: number; margin: number | null;
  takeRate: number | null; refundRate: number | null;
}
export interface FinanceEvent {
  eventId: string; title: string; organizerId: string; organizer: string; parish: string; category: string;
  status: string; startDate: string; endDate: string; totals: FinanceTotals; sold: number; capacity: number | null;
  sellThrough: number | null; balance: number | null; inFlight: number; payoutStatus: string | null;
  payoutIssuedAt?: string | null;
  verification: string; agreement: string | null; reserve: number | null;
  tierCapacities?: Record<string, number>;
}
export interface FinanceTicket {
  id: string; tier: string; kind: string; face: number; tax: number; commission: number; fixed: number;
  paymentId: string | null; refundedFace: number; refundedTax: number; ticketId: string | null; checkedInAt: string | null; valid: boolean;
}
export interface FeePolicy {
  id: string; currency: 'JMD'; effectiveAt: string; commissionBps: number; fixedFeeMinor: number; platformFeePayer: string;
  processingCostBearer: string; refundPolicy: string; updatedBy?: string;
}
export interface FinanceOrder {
  id: string; eventId: string; event: string; buyer: string; createdAt: string; status: string; totals: FinanceTotals;
  failureReference?: string | null;
  payments: { id: string; key: string | null; amount: number; channel: string; capturedAt: string; fee: number | null; settledAt: string | null }[];
  tickets: FinanceTicket[]; policy: FeePolicy;
}
export interface FinancePayout { id: string; event: FinanceEvent; amount: number; status: string; createdAt: string; eligibleAt: string; paidAt?: string; reference?: string }
export interface FinanceCase { id: string; event: FinanceEvent; kind: string; status: string; reason: string; paymentId: string; orderId: string; face: number; tax: number; createdAt: string }
export interface FinanceJournal {
  id: string; kind: string; event: FinanceEvent; postedAt: string; sourceId: string;
  currency: string; entries?: { account: string; debit: number; credit: number }[]; feePending?: boolean;
}
export interface FinanceReport {
  source: 'verified' | 'mock'; currency: 'JMD'; asOf: string; from: string; to: string;
  hasRecords: boolean; providerConnected: boolean;
  permissions: { export: boolean; payout: boolean; refund: boolean; configure: boolean };
  totals: FinanceTotals & { orders: number; averageOrderValue: number | null; chargebackRate: number | null; sellThrough: number | null; capacityCoverage: number };
  series: (FinanceTotals & { date: string })[]; channels: { name: string; gross: number; net: number; paid: number }[];
  tiers: { id: string; gross: number; refunds: number; paid: number; free: number }[];
  eventRows: FinanceEvent[]; totalEvents: number; rankings: FinanceEvent[]; lowSellThrough: (FinanceEvent & { days: number })[];
  orders: FinanceOrder[]; totalOrders: number; payouts: FinancePayout[]; totalPayouts: number;
  cases: FinanceCase[]; totalCases: number; ledger: FinanceJournal[]; totalLedger: number; organizers: FinanceEvent[]; totalOrganizers: number; policies: FeePolicy[];
  audit?: { at: string; actor: string; action: string; sourceId: string; reason?: string }[];
  attendance?: { issued: number; checkedIn: number };
  inventory?: { id: string; paid: number; free: number; complimentary: number; reserved: number; attended: number }[];
  reconciliation?: { captures: number; unmatched: number; referenceCount: number };
}
export interface FinanceFilters {
  from?: string; to?: string; eventId?: string; parish?: string; category?: string; organizer?: string; status?: string;
  channel?: string; eventFrom?: string; eventTo?: string; sort?: string; page?: number; direction?: 'asc' | 'desc';
  interval?: 'day' | 'week' | 'month'; currency?: 'JMD'; eventSearch?: string;
  eventIds?: string[];
  orderSearch?: string;
  lowSellThrough?: number;
}
export const mayViewFinance = (claims: Record<string, unknown> | null | undefined) =>
  claims?.isEmployee === true && claims.isActive !== false && (claims.role === 'super_admin' ||
    (claims.role === 'admin' && (claims.canAccessFinancials === true ||
      (Array.isArray(claims.permissions) && claims.permissions.includes('read_financials')))));

const reportCall = () => httpsCallable<FinanceFilters & { export?: 'sales' | 'ledger' | 'payouts' }, FinanceReport>(functions, 'eventFinanceReport');

export const useEventFinance = (filters: FinanceFilters, enabled: boolean) => useQuery({
  queryKey: ['event-finance', isMockApiEnabled() ? 'development-mock' : auth?.currentUser?.uid, filters],
  enabled,
  retry: false,
  staleTime: 30_000,
  queryFn: async () => {
    if (isMockApiEnabled()) {
      const { getMockFinance } = await import('../mockApi/eventFinance');
      return getMockFinance(filters);
    }
    return (await reportCall()(filters)).data;
  },
});
export function useFinanceAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (request: Record<string, unknown>) => {
      if (isMockApiEnabled()) {
        const { applyMockFinanceAction } = await import('../mockApi/eventFinance');
        return applyMockFinanceAction(request);
      }
      return (await httpsCallable(functions, 'eventFinanceAction')(request)).data;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['event-finance'] }),
  });
}
export async function downloadFinanceReport(filters: FinanceFilters, kind: 'sales' | 'ledger' | 'payouts') {
  let csv: string;
  if (isMockApiEnabled()) {
    const { exportMockFinance } = await import('../mockApi/eventFinance');
    csv = await exportMockFinance(filters, kind);
  } else {
    const call = httpsCallable<FinanceFilters & { export: string }, { csv: string }>(functions, 'eventFinanceReport');
    csv = (await call({ ...filters, page: 0, export: kind })).data.csv;
  }
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'blue-kottage-' + kind + '-JMD.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const currency = new Intl.NumberFormat('en-JM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatJmd = (value: number | null | undefined) =>
  value == null ? '—' : (value < 0 ? '−' : '') + 'J$' + currency.format(Math.abs(value) / 100);
const compact = new Intl.NumberFormat('en-JM', { notation: 'compact', maximumFractionDigits: 2 });
export const compactJmd = (value: number | null | undefined) =>
  value != null && Math.abs(value) >= 100_000 ? (value < 0 ? '−' : '') + 'J$' + compact.format(Math.abs(value) / 100) : formatJmd(value);
export const percent = (value: number | null | undefined) =>
  value == null ? '—' : new Intl.NumberFormat('en-JM', { style: 'percent', maximumFractionDigits: 1 }).format(value);
