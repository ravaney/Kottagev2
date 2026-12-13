import '@testing-library/jest-dom';
import { ThemeProvider, useTheme } from '@mui/material';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useOutletContext } from 'react-router-dom';
import siteTheme from '../../theme';
import { adminTheme } from '../../adminTheme';
import AdminLanding from './AdminLanding';
import AdminThemeBoundary from './AdminThemeBoundary';

jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ appUser: { firstName: 'Console admin' } }) }));
jest.mock('../../hooks/useUserClaims', () => ({ useUserClaims: () => ({ claims: { role: 'admin' } }) }));
jest.mock('../../hooks/useSignOut', () => ({ useSignOut: () => ({ mutateAsync: jest.fn() }) }));

function ThemeProbe({ label }: { label: string }) {
  const theme = useTheme();
  return <output aria-label={label}>{theme.palette.background.default}</output>;
}

function OverviewProbe() {
  const mobileNavigation = useOutletContext<ReactNode>();
  return <header>{mobileNavigation}<h1>Overview</h1></header>;
}

function mountConsole(path: string, desktop: boolean) {
  window.matchMedia = jest.fn().mockImplementation(query => ({
    matches: query.includes('prefers-reduced-motion') || (desktop && query.includes('min-width')),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
  }));

  return render(
    <ThemeProvider theme={siteTheme}>
      <ThemeProbe label="Consumer theme" />
      <AdminThemeBoundary>
        <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route element={<AdminLanding />}>
              <Route path="/dashboard" element={<OverviewProbe />} />
              <Route path="/events" element={<ThemeProbe label="Admin theme" />} />
              <Route path="/bookings" element={<h1>Booking Management</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AdminThemeBoundary>
    </ThemeProvider>
  );
}

const originalMatchMedia = window.matchMedia;
afterEach(() => { window.matchMedia = originalMatchMedia; });

test('desktop keeps the active operations route visible in the sidebar', () => {
  mountConsole('/bookings', true);
  const nav = screen.getByRole('navigation', { name: 'Admin navigation' });
  expect(within(nav).getByRole('link', { name: 'Bookings' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('heading', { name: 'Booking Management' })).toBeVisible();
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
});

test('Overview keeps the account controls in the sidebar and omits the top bar', () => {
  mountConsole('/dashboard', true);
  const nav = screen.getByRole('navigation', { name: 'Admin navigation' });
  expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
  fireEvent.click(within(nav).getByRole('button', { name: 'Admin account' }));
  expect(screen.getByRole('menuitem', { name: 'Sign Out' })).toBeVisible();
});

test('the Events route renders flush without the top bar and keeps account controls in the sidebar', () => {
  mountConsole('/events', true);
  const nav = screen.getByRole('navigation', { name: 'Admin navigation' });
  expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
  expect(within(nav).getByRole('button', { name: 'Admin account' })).toBeVisible();
  fireEvent.click(within(nav).getByRole('button', { name: 'Admin account' }));
  expect(screen.getByRole('menuitem', { name: 'Sign Out' })).toBeVisible();
});

test('mobile navigation opens the selected page and leaves the site theme isolated', async () => {
  mountConsole('/dashboard', false);
  expect(screen.queryByRole('navigation', { name: 'Admin navigation' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open admin navigation' }));
  const nav = await screen.findByRole('navigation', { name: 'Admin navigation' });
  expect(within(nav).getByRole('button', { name: 'Admin account' })).toBeVisible();
  fireEvent.click(within(nav).getByRole('link', { name: 'Events' }));

  expect(await screen.findByLabelText('Admin theme')).toHaveTextContent(adminTheme.palette.background.default);
  expect(screen.getByLabelText('Consumer theme')).toHaveTextContent(siteTheme.palette.background.default);
  expect(adminTheme.palette.primary.main).toBe(siteTheme.palette.primary.main);
  await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Admin navigation' })).toBeNull());
});
