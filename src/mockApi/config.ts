/**
 * Runtime switch for the in-app mock API.
 *
 * Local development defaults to demo data. Explicit choices are saved per origin;
 * production always uses live data.
 */
export const MOCK_API_STORAGE_KEY = 'blu-kottage.mock-api';

const blockedInProduction = process.env.NODE_ENV === 'production';

export const resolveMockApiMode = (choice: string | null, environment: string | undefined, hostname: string): boolean => {
  if (environment === 'production') return false;
  if (choice === 'enabled') return true;
  if (choice === 'disabled') return false;
  return environment === 'development' && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);
};

export const isMockApiEnabled = (): boolean => {
  if (blockedInProduction || typeof window === 'undefined') return false;
  try {
    return resolveMockApiMode(window.localStorage.getItem(MOCK_API_STORAGE_KEY), process.env.NODE_ENV, window.location.hostname);
  } catch {
    return resolveMockApiMode(null, process.env.NODE_ENV, window.location.hostname);
  }
};

/** Persists the choice and reloads so every cached query and session re-initialises. */
export const setMockApiEnabled = (enabled: boolean): void => {
  try {
    if (enabled) {
      window.localStorage.setItem(MOCK_API_STORAGE_KEY, 'enabled');
    } else {
      window.localStorage.setItem(MOCK_API_STORAGE_KEY, 'disabled');
    }
  } catch {
    // Storage can be unavailable (private mode); the reload below still restores real data.
  }
  if (typeof window !== 'undefined') window.location.reload();
};
