import '@testing-library/jest-dom';
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAllProperties } from '../hooks/propertyHooks';
import { useUserClaims } from '../hooks/useUserClaims';
import { isMockApiEnabled, MOCK_API_STORAGE_KEY, setMockApiEnabled } from './config';
import { getMockDataset } from './dataset';
import { MOCK_ADMIN_EMAIL } from './session';

jest.mock('../firebase', () => ({
  auth: { currentUser: null, onAuthStateChanged: () => () => undefined },
  database: {},
  storage: {},
  functions: {},
  firestore: {},
}));

// jsdom lacks the fetch/undici globals the Firebase node builds expect.
jest.mock('firebase/database', () => ({
  get: jest.fn(), push: jest.fn(), ref: jest.fn(), set: jest.fn(), update: jest.fn(),
  query: jest.fn(), orderByChild: jest.fn(), startAt: jest.fn(), endBefore: jest.fn(), limitToFirst: jest.fn(),
}));
jest.mock('firebase/storage', () => ({
  getStorage: jest.fn(), ref: jest.fn(), uploadBytesResumable: jest.fn(), getDownloadURL: jest.fn(),
}));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));

const originalLocation = window.location;

const createWrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

beforeAll(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...originalLocation, reload: jest.fn() },
  });
});

afterAll(() => {
  Object.defineProperty(window, 'location', { configurable: true, writable: true, value: originalLocation });
});

beforeEach(() => window.localStorage.clear());

describe('mock api switch', () => {
  test('is off until the stored flag is enabled', () => {
    expect(isMockApiEnabled()).toBe(false);
    window.localStorage.setItem(MOCK_API_STORAGE_KEY, 'enabled');
    expect(isMockApiEnabled()).toBe(true);
    window.localStorage.removeItem(MOCK_API_STORAGE_KEY);
    expect(isMockApiEnabled()).toBe(false);
  });

  test('persists the switch and reloads the app', () => {
    setMockApiEnabled(true);
    expect(window.localStorage.getItem(MOCK_API_STORAGE_KEY)).toBe('enabled');
    expect(window.location.reload).toHaveBeenCalled();
    setMockApiEnabled(false);
    expect(window.localStorage.getItem(MOCK_API_STORAGE_KEY)).toBeNull();
  });

  test('serves the mock dataset through the property queries', async () => {
    window.localStorage.setItem(MOCK_API_STORAGE_KEY, 'enabled');
    const { result } = renderHook(() => useAllProperties(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(getMockDataset().properties.length);
    expect(result.current.data?.[0].approval).toBeDefined();
  });

  test('signs in as a mock super admin so protected admin routes render', () => {
    window.localStorage.setItem(MOCK_API_STORAGE_KEY, 'enabled');
    const { result } = renderHook(() => useUserClaims());
    expect(result.current.loading).toBe(false);
    expect(result.current.user?.email).toBe(MOCK_ADMIN_EMAIL);
    expect(result.current.claims?.role).toBe('super_admin');
    expect(result.current.claims?.permissions).toContain('manage_staff');
  });

  test('leaves the real session alone when the switch is off', () => {
    const { result } = renderHook(() => useUserClaims());
    expect(result.current.user).toBeNull();
    expect(result.current.claims).toBeNull();
  });
});
