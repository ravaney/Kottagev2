import type { Employee, EmployeeFilters } from '../hooks/useEmployees';
import type { PropertyInquiryStatus } from '../hooks/useHostInquiries';
import { getMockDataset } from './dataset';
import { buildMockDashboard } from './dashboard';
import { readMockBuzz, writeMockBuzz, readMockBuzzReports } from './islandBuzz';

export { isMockApiEnabled, setMockApiEnabled, MOCK_API_STORAGE_KEY } from './config';
export { mockAdminClaims, mockAdminUser, MOCK_ADMIN_EMAIL, MOCK_ADMIN_UID } from './session';
export type { MockActivity, MockCustomer, MockDataset, MockEventSalesSummary, MockReview } from './dataset';

/** Simulated network latency so loading states behave like the real API. */
const latency = () =>
  new Promise<void>(resolve => {
    setTimeout(resolve, 70 + Math.floor(Math.random() * 110));
  });

const respond = async <T,>(value: T): Promise<T> => {
  await latency();
  return value;
};

export interface MockEmployeeQuery {
  filters?: EmployeeFilters;
  pageSize?: number;
  afterUid?: string | null;
  orderByField?: 'displayName' | 'email' | 'createdAt' | 'lastSignInTime';
  orderDirection?: 'asc' | 'desc';
}

const sortEmployees = (employees: Employee[], field: MockEmployeeQuery['orderByField'], direction: 'asc' | 'desc') => {
  const value = (employee: Employee) => {
    switch (field) {
      case 'email': return employee.email.toLowerCase();
      case 'createdAt': return employee.metadata.creationTime;
      case 'lastSignInTime': return employee.metadata.lastSignInTime ?? '';
      case 'displayName':
      default: return employee.displayName.toLowerCase();
    }
  };
  const sorted = [...employees].sort((left, right) => {
    const a = value(left);
    const b = value(right);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return direction === 'desc' ? sorted.reverse() : sorted;
};

export const mockApi = {
  readIslandBuzz: readMockBuzz,
  writeIslandBuzz: writeMockBuzz,
  listIslandBuzzReports: readMockBuzzReports,
  getDashboard: async (start: number, end: number, now: number) => respond(buildMockDashboard(start, end, now)),
  listProperties: async () => respond([...getMockDataset().properties]),

  getPropertyById: async (propertyId: string) =>
    respond(getMockDataset().properties.find(property => property.id === propertyId) ?? null),

  listMyProperties: async (ownerId: string) =>
    respond(getMockDataset().properties.filter(property => property.ownerId === ownerId)),

  listEvents: async () => respond([...getMockDataset().events]),

  getEventSalesSummary: async () => respond(getMockDataset().eventSales),

  listReservations: async () => respond([...getMockDataset().reservations]),

  listReservationCreatedTimes: async (startMs: number, endMs: number) =>
    respond(
      getMockDataset().reservations
        .map(reservation => Date.parse(reservation.createdAt))
        .filter(timestamp => Number.isFinite(timestamp) && timestamp >= startMs && timestamp < endMs)
    ),

  listUsers: async () => respond([...getMockDataset().users]),

  getUserStats: async () => respond(getMockDataset().userStats),

  listRecentActivities: async () => respond([...getMockDataset().activities]),

  listCustomers: async () => respond([...getMockDataset().customers]),

  listEmployees: async ({ filters = {}, pageSize = 50, afterUid = null,
    orderByField = 'displayName', orderDirection = 'asc' }: MockEmployeeQuery = {}) => {
    const matches = (employee: Employee) => {
      const claims = employee.customClaims;
      const search = filters.searchTerm?.trim().toLowerCase();
      return (!filters.department || claims.department === filters.department)
        && (!filters.role || claims.role === filters.role)
        && (!filters.position || claims.position === filters.position)
        && (!filters.assignedRegion || claims.assignedRegions.includes(filters.assignedRegion))
        && (!filters.assignedParish || claims.assignedParishes.includes(filters.assignedParish))
        && (filters.accessLevel === undefined || claims.accessLevel === filters.accessLevel)
        && (filters.isActive === undefined || (claims.isActive !== false && !employee.disabled) === filters.isActive)
        && (!search || `${employee.displayName} ${employee.email}`.toLowerCase().includes(search));
    };
    const matchesAll = sortEmployees(getMockDataset().employees.filter(matches), orderByField, orderDirection);
    const startIndex = afterUid ? Math.max(0, matchesAll.findIndex(employee => employee.uid === afterUid) + 1) : 0;
    const page = matchesAll.slice(startIndex, startIndex + pageSize);
    await latency();
    return {
      employees: page,
      totalCount: matchesAll.length,
      hasMore: startIndex + page.length < matchesAll.length,
      lastDocId: page[page.length - 1]?.uid,
    };
  },

  listReviews: async () => respond([...getMockDataset().reviews]),

  listInquiries: async (hostId?: string | null) => {
    const inquiries = getMockDataset().inquiries;
    return respond(hostId ? inquiries.filter(inquiry => inquiry.hostId === hostId) : [...inquiries]);
  },

  updateInquiryStatus: async (inquiryId: string, status: PropertyInquiryStatus) => {
    const inquiry = getMockDataset().inquiries.find(item => item.id === inquiryId);
    if (inquiry) inquiry.status = status;
    return respond(undefined);
  },

  getPropertyAnalytics: async (propertyId: string) =>
    respond(getMockDataset().analytics[propertyId] ?? null),

  listPropertyAnalytics: async (propertyIds: string[]) => {
    const analytics = getMockDataset().analytics;
    return respond(propertyIds.map(id => analytics[id]).filter(Boolean));
  },

  getAnalyticsSummary: async () => respond(getMockDataset().analyticsSummary),

  /** Record counts surfaced in the subdomain settings dialog. */
  summary: () => {
    const dataset = getMockDataset();
    return [
      { label: 'Properties', count: dataset.properties.length },
      { label: 'Events', count: dataset.events.length },
      { label: 'Reservations', count: dataset.reservations.length },
      { label: 'Users', count: dataset.users.length },
      { label: 'Employees', count: dataset.employees.length },
      { label: 'Reviews', count: dataset.reviews.length },
      { label: 'Inquiries', count: dataset.inquiries.length },
    ];
  },
};
