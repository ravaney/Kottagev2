import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { EventRecord } from '../../hooks/eventHooks';
import { useEventById } from '../../hooks/eventHooks';
import EventDetailPage from './EventDetailPage';

jest.mock('../../hooks/eventHooks', () => ({
  useEventById: jest.fn(), useEvents: () => ({ data: [] }), isEventPublic: () => true, getEventImageUrls: (event: EventRecord) => event.images,
  getEventPrimaryImage: (event: EventRecord) => event.image, getEventLocationLabel: (event: EventRecord) => event.venue.parish,
  getEventStatusLabel: (status: string) => status === 'sold_out' ? 'Sold out' : status,
  isEventClosedForGuestActions: (event: EventRecord) => event.status === 'sold_out',
  getEventClosedActionMessage: () => 'This event is sold out.',
}));
jest.mock('./EventVenueMap', () => ({ __esModule: true, default: () => <div>Venue map</div> }));
jest.mock('./EventActionBar', () => ({ __esModule: true, default: ({ event }: { event: EventRecord }) => <button>Tickets for {event.id}</button> }));
jest.mock('./IslandBuzz', () => ({ EventParticipation: () => <div>Shared event participation</div>, EventCommunity: ({ updates }: { updates: boolean }) => <div>{updates ? 'Official updates panel' : 'Canonical discussion panel'}</div> }));
const fixture: EventRecord = {
  id: 'sunset', title: 'Sunset Sessions', summary: 'An evening by the sea.', description: 'Live performances and island food.', image: '/sunset.jpg', images: ['/sunset.jpg', '/venue.jpg'],
  category: 'Music', status: 'published', featured: true, organizer: 'Island Collective', startDate: '2030-01-12T23:00:00Z', endDate: '2030-01-13T02:00:00Z',
  venue: { name: 'Harbour Garden', city: 'Port Antonio', parish: 'Portland', address: '12 Harbour Road' }, currency: 'JMD',
  tags: ['Live music'], perks: ['Local food'], lineup: ['Island Quartet'], ticketTiers: [{ id: 'general', name: 'General admission', price: 2500, remaining: 30, perks: [] }], createdAt: '',
};
function Route() { return <output aria-label="Route">{useLocation().pathname}{useLocation().search}</output>; }
function show() { return render(<MemoryRouter initialEntries={['/Events?category=music']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><EventDetailPage embeddedEventId="sunset" onBack={back} /><Route /></MemoryRouter>); }
const query = useEventById as jest.Mock; const back = jest.fn();
beforeEach(() => { jest.clearAllMocks(); query.mockReturnValue({ data: fixture, isLoading: false }); });
test('redesigned view retains event facts, actual currency and existing booking actions', () => {
  show(); expect(query).toHaveBeenCalledWith('sunset');
  expect(screen.getByRole('heading', { level: 1, name: 'Sunset Sessions' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Tickets and booking' })).toHaveTextContent(/JMD.*2,500/);
  expect(screen.getByText('Shared event participation')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tickets for sunset' })).toBeInTheDocument();
  expect(screen.getByText(/Jamaica time/)).toBeInTheDocument();
});
test('gallery and community tabs work without changing the Events route', async () => {
  show(); fireEvent.click(screen.getByRole('tab', { name: 'Photos' }));
  fireEvent.click(screen.getByRole('button', { name: 'View photo 2' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Sunset Sessions' })).toHaveAttribute('src', '/venue.jpg');
  fireEvent.click(screen.getByRole('button', { name: 'Close artwork viewer' }));
  expect(screen.queryByRole('tab', { name: 'Discussion' })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('tab', { name: 'Updates' })); expect(screen.getByText('Official updates panel')).toBeInTheDocument();
  expect(screen.getByLabelText('Route')).toHaveTextContent('/Events?category=music');
  fireEvent.click(screen.getByRole('link', { name: 'Back to Events' })); expect(back).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Route')).toHaveTextContent('/Events?category=music');
});
test('unavailable artwork and sold-out events have honest fallbacks', () => {
  query.mockReturnValue({ data: { ...fixture, status: 'sold_out' }, isLoading: false }); show();
  fireEvent.error(screen.getByRole('img', { name: 'Sunset Sessions' }));
  expect(screen.getByText('Your next island moment')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('This event is sold out.');
});

test('one purchase ribbon remains outside scrolling tab content across tab changes', () => {
  show();
  const ribbon = screen.getByRole('region', { name: 'Tickets and booking' });
  expect(ribbon.closest('.ev-detail-scroll')).toBeNull();
  expect(screen.getAllByRole('button', { name: 'Tickets for sunset' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('tab', { name: 'Updates' }));
  expect(screen.getByRole('region', { name: 'Tickets and booking' })).toBe(ribbon);
  expect(screen.getAllByRole('button', { name: 'Tickets for sunset' })).toHaveLength(1);
});

test('renders optional event schedule, inclusions and helpful details from the API', () => {
  query.mockReturnValue({ data: { ...fixture, schedule: [{ startsAt: fixture.startDate, title: 'Welcome circle', description: 'Meet your host' }], included: ['Guided session'], helpfulDetails: [{ label: 'What to bring', text: 'Bring water' }] }, isLoading: false });
  show();
  expect(screen.getByText('Welcome circle')).toBeInTheDocument();
  expect(screen.getByText('Guided session')).toBeInTheDocument();
  expect(screen.getByText('Bring water')).toBeInTheDocument();
});

test('ticket details opens from the ribbon with actual tier data', () => {
  show();
  fireEvent.click(screen.getByRole('button', { name: 'See ticket details' }));
  expect(screen.getByRole('dialog', { name: 'Ticket details' })).toBeInTheDocument();
  expect(screen.getByText('General admission')).toBeInTheDocument();
  expect(screen.getByText('30 available')).toBeInTheDocument();
});
