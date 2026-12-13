import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { get, update } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useEventById, useEvents } from '../../hooks/eventHooks';
import EventManagement from './EventManagement';
import { useUserClaims } from '../../hooks/useUserClaims';

jest.mock('../../firebase', () => ({ database: {} }));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('../../hooks/useUserClaims', () => ({ useUserClaims: jest.fn() }));
jest.mock('firebase/storage', () => ({}));
jest.mock('firebase/database', () => ({
  get: jest.fn(),
  ref: (_database: unknown, path: string) => path,
  update: jest.fn(),
}));

const getSnapshot = get as jest.Mock;
const updateEvent = update as jest.Mock;

function GuestEvents() {
  const { data: events = [] } = useEvents({ upcomingOnly: false });
  const { data: detail } = useEventById('weekend');
  return (
    <>
      <div data-testid="guest-list">{events.map(event => event.id).join(',')}</div>
      <div data-testid="guest-detail">{detail?.id}</div>
    </>
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  (useUserClaims as jest.Mock).mockReturnValue({ claims: null });
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-03T17:00:00Z'));
});

afterEach(() => jest.restoreAllMocks());

function renderDashboard(withGuestViews = false, route = '/events') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <EventManagement />
      </MemoryRouter>
      {withGuestViews && <GuestEvents />}
    </QueryClientProvider>
  );
}

test('imminent events use Jamaica dates and unpublishing keeps a sold-out listing sold out', async () => {
  const events = {
    weekend: {
      title: 'Weekend concert',
      status: 'sold_out',
      startDate: '2026-12-05T05:00:00Z',
      endDate: '2026-12-05T08:00:00Z',
      hiddenFromGuests: false,
    },
    friday: {
      title: 'Friday concert',
      status: 'published',
      startDate: '2026-12-10T05:00:00Z',
      endDate: '2026-12-10T06:00:00Z',
    },
  };
  getSnapshot.mockResolvedValue({ exists: () => true, val: () => events });
  updateEvent.mockImplementation(async (_path, updates) => {
    Object.assign(events.weekend, updates);
  });
  renderDashboard(true);

  fireEvent.click(await screen.findByRole('button', { name: 'Next 7 days 1' }));
  const library = within(screen.getByRole('region', { name: 'Event library' }));
  expect(library.queryByText('Friday concert')).toBeNull();
  await waitFor(() => expect(screen.getByTestId('guest-detail')).toHaveTextContent('weekend'));
  fireEvent.click(screen.getByRole('button', { name: 'Listing actions for Weekend concert' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Unpublish' }));

  await screen.findByText('"Weekend concert" was unpublished.');
  expect(events.weekend.status).toBe('sold_out');
  await waitFor(() => expect(screen.getByTestId('guest-list')).toHaveTextContent(/^friday$/));
  await waitFor(() => expect(screen.getByTestId('guest-detail')).toBeEmptyDOMElement());

  fireEvent.click(screen.getByRole('button', { name: 'View attention queue' }));
  fireEvent.click(screen.getByRole('button', { name: 'Board' }));
  expect(library.getByRole('heading', { name: /sold out/i })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Listing actions for Weekend concert' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Publish' }));
  await screen.findByText('"Weekend concert" was published.');
  expect(events.weekend.status).toBe('sold_out');
  await waitFor(() => expect(screen.getByTestId('guest-detail')).toHaveTextContent('weekend'));
});

test('a failed feed shows a retry instead of zero dashboard statistics', async () => {
  getSnapshot.mockRejectedValueOnce(new Error('Feed unavailable'));
  getSnapshot.mockResolvedValue({ exists: () => false });
  renderDashboard();

  expect(await screen.findByRole('alert')).toHaveTextContent('Events could not be loaded');
  const metrics = within(screen.getByRole('group', { name: 'Event statistics' }));
  expect(metrics.queryByRole('button', { name: 'Upcoming 0' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => {
    expect(metrics.getByRole('button', { name: 'Upcoming 0' })).toBeVisible();
  });
});

test('Manage tickets opens the editor at ticket settings', async () => {
  getSnapshot.mockResolvedValue({
    exists: () => true,
    val: () => ({
      concert: {
        title: 'Kingston concert',
        status: 'published',
        startDate: '2026-12-05T05:00:00Z',
        endDate: '2026-12-05T08:00:00Z',
      },
    }),
  });
  renderDashboard();

  fireEvent.click(await screen.findByRole('button', { name: 'Manage tickets' }));
  const ticketHeading = await screen.findByRole('heading', { name: 'Tickets and pricing' });
  await waitFor(() => expect(ticketHeading).toHaveFocus());
});

test('the overview create link opens the existing event editor', async () => {
  getSnapshot.mockResolvedValue({ exists: () => false });
  renderDashboard(false, '/events?create=1');
  expect(await screen.findByRole('dialog', { name: 'Create event' })).toBeVisible();
});

test('renders the full-bleed event hero with export and create actions', async () => {
  getSnapshot.mockResolvedValue({ exists: () => false });
  renderDashboard();
  expect(await screen.findByRole('heading', { level: 1, name: 'Event Management' })).toBeVisible();
  expect(screen.queryByRole('link', { name: 'Financial Statistics' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Create Event' })).toBeEnabled();
  expect(await screen.findByRole('region', { name: 'Event library' })).toBeVisible();
  expect(screen.getByRole('complementary', { name: 'Event operations' })).toBeVisible();
});

test('a finance administrator can open the finance workspace and individual event details from the library', async () => {
  (useUserClaims as jest.Mock).mockReturnValue({ claims: { isEmployee: true, role: 'super_admin' } });
  (httpsCallable as jest.Mock).mockReturnValue(async () => ({
    data: { source: 'verified', hasRecords: false, providerConnected: false, eventRows: [], totals: { sellThrough: null } },
  }));
  getSnapshot.mockResolvedValue({ exists: () => true, val: () => ({
    concert: { title: 'Kingston concert', status: 'published', startDate: '2026-12-05T05:00:00Z', endDate: '2026-12-05T08:00:00Z' },
  }) });
  renderDashboard();
  expect(screen.getByRole('link', { name: 'Financial Statistics' })).toHaveAttribute('href', '/events/financial-statistics');
  expect(await screen.findByRole('link', { name: 'View details' })).toHaveAttribute('href', '/events/concert/details');
});
