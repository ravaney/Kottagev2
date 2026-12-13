import type { User } from 'firebase/auth';
import type { EmployeeClaims } from '../utils/firebaseClaims';
import { PERMISSION_SETS } from '../utils/firebaseClaims';

/** Demo administrator that replaces Firebase auth while the mock API is enabled. */
export const MOCK_ADMIN_UID = 'mock-admin-0001';
export const MOCK_ADMIN_EMAIL = 'mock.admin@bluekottage.dev';

const now = new Date().toISOString();

export const mockAdminClaims: EmployeeClaims = {
  role: 'super_admin',
  userType: 'employee',
  isEmployee: true,
  isActive: true,
  createdAt: '2024-02-01T09:00:00.000Z',
  lastLogin: now,
  employeeId: 'EMP-MOCK-001',
  department: 'management',
  position: 'admin',
  accessLevel: 5,
  assignedRegions: [],
  assignedParishes: [],
  territorialAccess: 'national',
  permissions: PERMISSION_SETS.ADMIN,
  canModerateReviews: true,
  canManageBookings: true,
  canAccessFinancials: true,
  canManageUsers: true,
  canManageProperties: true,
  canAccessAnalytics: true,
  canHandleDisputes: true,
  canProcessPayouts: true,
  canAssignStaff: true,
  canViewReports: true,
};

const tokenResult = {
  token: 'mock-api-token',
  claims: mockAdminClaims,
  authTime: Math.floor(Date.now() / 1000),
  issuedAtTime: Math.floor(Date.now() / 1000),
  expirationTime: Math.floor(Date.now() / 1000) + 86_400,
  signInProvider: 'mock',
  signInSecondFactor: null,
};

/** Minimal `firebase/auth` User surface consumed by this app. */
export const mockAdminUser = {
  uid: MOCK_ADMIN_UID,
  email: MOCK_ADMIN_EMAIL,
  emailVerified: true,
  displayName: 'Mock Administrator',
  isAnonymous: false,
  phoneNumber: null,
  photoURL: null,
  providerId: 'firebase',
  tenantId: null,
  providerData: [],
  metadata: {
    creationTime: '2024-02-01T09:00:00.000Z',
    lastSignInTime: now,
  },
  getIdToken: async () => 'mock-api-token',
  getIdTokenResult: async () => tokenResult,
  reload: async () => undefined,
  delete: async () => undefined,
  toJSON: () => ({ uid: MOCK_ADMIN_UID, email: MOCK_ADMIN_EMAIL, displayName: 'Mock Administrator' }),
} as unknown as User;
