import { useQuery } from '@tanstack/react-query';
import { isMockApiEnabled } from '../mockApi/config';
import type { MockEventSalesSummary } from '../mockApi';

export interface EventSalesSummary extends MockEventSalesSummary {
  source: 'mock';
}

/**
 * Event ticket sales reporting is not connected to a production ledger yet, so the query
 * resolves to null outside mock mode and the statistics strip renders `—` for those metrics.
 * Wire this query to the aggregate reporting endpoint once it exists.
 */
export const useEventSalesSummary = () =>
  useQuery<EventSalesSummary | null>({
    queryKey: ['eventSalesSummary'],
    queryFn: async () => {
      if (!isMockApiEnabled()) return null;
      const { mockApi } = await import('../mockApi');
      return { ...(await mockApi.getEventSalesSummary()), source: 'mock' as const };
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
