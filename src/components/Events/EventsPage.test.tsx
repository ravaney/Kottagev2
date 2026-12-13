import '@testing-library/jest-dom';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useEvents } from '../../hooks/eventHooks';
import type { EventRecord } from '../../hooks/eventHooks';
import EventsPage from './EventsPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
jest.mock('./EventDetailPage', () => ({
  __esModule: true,
  default: ({
    embeddedEventId,
    onBack,
  }: {
    embeddedEventId: string;
    onBack: () => void;
  }) => (
    <div>
      <h2>Rendered event {embeddedEventId}</h2>
      <button onClick={onBack}>Back to Events</button>
    </div>
  ),
}));

jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ uid: null }) }));
jest.mock('../../firebase', () => ({ functions: {} }));
jest.mock('firebase/functions', () => ({
  httpsCallable: () => async () => ({
    data: { posts: [], cursor: null, attendance: null },
  }),
}));

jest.mock('../../hooks/eventHooks', () => ({
  useEvents: jest.fn(),
  isEventClosedForGuestActions: () => false,
  isEventPublic: (event: EventRecord) =>
    !event.hiddenFromGuests && ['published', 'sold_out'].includes(event.status),
  getEventPrimaryImage: (event: EventRecord) => event.image,
  getEventLocationLabel: (event: EventRecord) => event.venue.parish,
}));

const event = (
  id: string,
  startDate: string,
  patch: Partial<EventRecord> = {}
): EventRecord => ({
  id,
  title: `Event ${id}`,
  summary: 'An island event',
  description: '',
  image: '/photo.jpg',
  images: ['/photo.jpg'],
  currency: 'USD',
  startDate,
  endDate: new Date(Date.parse(startDate) + 3 * 3_600_000).toISOString(),
  category: 'Music',
  status: 'published',
  featured: false,
  organizer: 'Organizer',
  venue: {
    name: 'Venue',
    city: 'Port Antonio',
    parish: 'Portland',
    address: '',
  },
  tags: [],
  perks: [],
  lineup: ['Test artist'],
  ticketTiers: [
    { id: 'general', name: 'General', price: 100, remaining: 5, perks: [] },
  ],
  createdAt: '2026-01-01T00:00:00Z',
  ...patch,
});
const items = [
  event('music', '2026-12-12T20:00:00Z', { featured: true }),
  event('food', '2026-12-15T20:00:00Z', {
    category: 'Food & Drink',
    image: '',
    venue: {
      name: 'Food hall',
      city: 'Kingston',
      parish: 'Kingston',
      address: '',
    },
    ticketTiers: [
      { id: 'free', name: 'Free entry', price: 0, remaining: 50, perks: [] },
    ],
  }),
  event('nightlife', '2026-12-20T20:00:00Z', {
    category: 'Nightlife',
    status: 'sold_out',
  }),
  event('past', '2025-01-01T20:00:00Z'),
  event('hidden', '2026-12-18T20:00:00Z', { hiddenFromGuests: true }),
  event('draft', '2026-12-18T20:00:00Z', { status: 'draft' }),
  event('cancelled', '2026-12-18T20:00:00Z', { status: 'cancelled' }),
];
const query = useEvents as jest.Mock;
const scrollIntoView = jest.fn();
function CurrentURL() {
  const location = useLocation();
  return (
    <output aria-label="Current URL">
      {location.pathname}
      {location.search}
    </output>
  );
}
const show = (path = '/Events') =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter
        initialEntries={[path]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <EventsPage />
        <CurrentURL />
      </MemoryRouter>
    </QueryClientProvider>
  );
const results = () =>
  within(screen.getByRole('region', { name: 'Upcoming events' }));
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-08T17:00:00Z'));
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    value: jest.fn(),
  });
  query.mockReturnValue({
    data: items,
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});
afterEach(() => jest.restoreAllMocks());

test('discovery sections retain public upcoming and sold-out records, with genuine weekend picks', () => {
  show();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    'Discover the Best Events Across Jamaica.'
  );
  expect(results().getAllByRole('article')).toHaveLength(3);
  expect(
    within(
      screen.getByRole('region', { name: 'Happening this weekend' })
    ).getAllByRole('article')
  ).toHaveLength(1);
  expect(results().getByRole('link', { name: 'Event music' })).toHaveAttribute(
    'href',
    '/Events/music'
  );
  for (const id of ['past', 'hidden', 'draft', 'cancelled'])
    expect(screen.queryByText(`Event ${id}`)).not.toBeInTheDocument();
  expect(results().getByText('Free')).toBeInTheDocument();
  expect(
    results().getByText('Sold out', { selector: 'strong' })
  ).toBeInTheDocument();
});

test('hero search, category tiles, destination tiles and URL state stay synchronized', () => {
  show();
  fireEvent.click(
    within(
      screen.getByRole('group', { name: 'Browse event categories' })
    ).getByRole('button', { name: 'Food & Drink' })
  );
  expect(results().getAllByRole('article')).toHaveLength(1);
  expect(screen.getByLabelText('Current URL')).toHaveTextContent(
    'category=food'
  );
  fireEvent.click(results().getByRole('button', { name: 'Clear filters' }));
  fireEvent.click(screen.getByRole('button', { name: 'Portland' }));
  expect(results().getAllByRole('article')).toHaveLength(2);
  expect(screen.getByLabelText('Current URL')).toHaveTextContent(
    'location=Portland'
  );
  fireEvent.click(results().getByRole('button', { name: 'Clear filters' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Search events' }), {
    target: { value: 'Food hall' },
  });
  fireEvent.submit(
    screen.getByRole('form', { name: 'Event discovery search' })
  );
  expect(results().getAllByRole('article')).toHaveLength(1);
  expect(scrollIntoView).toHaveBeenCalled();
});

test('shared URLs restore date/category/free filters and explicit weekend discovery updates results', () => {
  show('/Events?date=custom&from=2026-12-15&to=2026-12-15&price=free');
  expect(results().getAllByRole('article')).toHaveLength(1);
  expect(
    results().getByRole('link', { name: 'Event food' })
  ).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Discover' })[0]);
  fireEvent.click(
    screen.getByRole('button', { name: 'View all weekend events' })
  );
  expect(results().getAllByRole('article')).toHaveLength(1);
  expect(
    results().getByRole('link', { name: 'Event music' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL')).toHaveTextContent(
    'date=weekend'
  );
});

test('load more uses cached inventory and changing filters resets the visible page', () => {
  query.mockReturnValue({
    data: Array.from({ length: 19 }, (_, i) =>
      event(`record-${i}`, '2026-12-15T20:00:00Z')
    ),
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
  show();
  expect(results().getAllByRole('article')).toHaveLength(8);
  fireEvent.click(results().getByRole('button', { name: 'Load more events' }));
  expect(results().getAllByRole('article')).toHaveLength(16);
  fireEvent.change(screen.getByRole('textbox', { name: 'Search events' }), {
    target: { value: 'record' },
  });
  expect(results().getAllByRole('article')).toHaveLength(8);
});

test('failed feeds can be retried without rendering fictional events', () => {
  const refetch = jest.fn();
  query.mockReturnValue({
    data: [],
    isLoading: false,
    error: new Error('Offline'),
    refetch,
  });
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});

test('opens event details in the discovery column without changing route and restores filtered results', () => {
  show('/Events?category=music');
  fireEvent.click(results().getByRole('link', { name: 'Event music' }));
  expect(
    screen.getByRole('heading', { name: 'Rendered event music' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL')).toHaveTextContent(
    '/Events?category=music'
  );
  expect(
    screen.queryByRole('region', { name: 'Upcoming events' })
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('region', { name: 'Event details' })
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Back to Events' }));
  expect(
    results().getByRole('link', { name: 'Event music' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL')).toHaveTextContent(
    '/Events?category=music'
  );
});

test('left navigation switches between discovery, full inventory and category filters', () => {
  show();
  const rail = within(
    screen.getByRole('navigation', { name: 'Event discovery navigation' })
  );
  fireEvent.click(rail.getByRole('button', { name: 'All Events' }));
  expect(screen.getByLabelText('Current URL')).toHaveTextContent('view=all');
  expect(
    screen.queryByRole('region', { name: 'Featured event carousel' })
  ).not.toBeInTheDocument();
  fireEvent.click(rail.getByRole('button', { name: 'By Vibe' }));
  fireEvent.click(rail.getByRole('button', { name: 'Music' }));
  expect(screen.getByLabelText('Current URL')).toHaveTextContent(
    'category=music'
  );
  expect(results().getAllByRole('article')).toHaveLength(1);
  fireEvent.click(rail.getByRole('button', { name: 'Discover' }));
  expect(
    screen.getByRole('region', { name: 'Featured event carousel' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL').textContent).toBe('/Events');
});

test('featured carousel is manually navigable and opens events in the center', () => {
  query.mockReturnValue({
    data: items.map(item => ({
      ...item,
      featured: ['music', 'food'].includes(item.id),
    })),
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
  show();
  const carousel = within(
    screen.getByRole('region', { name: 'Featured event carousel' })
  );
  expect(
    carousel.getByRole('heading', { name: 'Event music' })
  ).toBeInTheDocument();
  fireEvent.click(
    carousel.getByRole('button', { name: 'Next featured event' })
  );
  expect(
    carousel.getByRole('heading', { name: 'Event food' })
  ).toBeInTheDocument();
  fireEvent.keyDown(
    carousel.getByRole('button', { name: 'Previous featured event' }),
    { key: 'ArrowLeft' }
  );
  fireEvent.click(carousel.getByRole('button', { name: 'Get Tickets' }));
  expect(
    screen.getByRole('heading', { name: 'Rendered event music' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL').textContent).toBe('/Events');
});

test('featured spotlight shows the event summary and saves events locally', () => {
  window.localStorage.clear();
  show();
  const carousel = within(
    screen.getByRole('region', { name: 'Featured event carousel' })
  );
  expect(carousel.getByText('An island event')).toBeInTheDocument();
  fireEvent.click(carousel.getByRole('button', { name: 'Save Event music' }));
  expect(
    carousel.getByRole('button', {
      name: 'Remove Event music from saved events',
    })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    JSON.parse(window.localStorage.getItem('bk-saved-events') || '[]')
  ).toContain('music');
});

test('in-place detail navigation restores the center column scroll position', async () => {
  show('/Events?view=all');
  const center = screen.getByRole('main');
  center.scrollTop = 430;
  fireEvent.click(results().getByRole('link', { name: 'Event music' }));
  await waitFor(() => expect(center.scrollTop).toBe(0));
  fireEvent.click(screen.getByRole('button', { name: 'Back to Events' }));
  await waitFor(() => expect(center.scrollTop).toBe(430));
});

test('direct event links render inside the workspace and return to discovery', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter
        initialEntries={['/Events/music']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/Events/:eventId" element={<EventsPage />} />
          <Route path="/Events" element={<EventsPage />} />
        </Routes>
        <CurrentURL />
      </MemoryRouter>
    </QueryClientProvider>
  );
  expect(
    screen.getByRole('heading', { name: 'Rendered event music' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('navigation', { name: 'Event discovery navigation' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL').textContent).toBe(
    '/Events/music'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Back to Events' }));
  expect(
    screen.getByRole('region', { name: 'Upcoming events' })
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL').textContent).toBe('/Events');
});
