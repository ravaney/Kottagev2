import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from './Home';
import { usePopularProperties } from '../../hooks/usePropertySearch';
import type { KottageWithId } from '../../hooks/usePropertySearch';

jest.mock('./SearchBar', () => ({ SearchBar: () => <div>Accommodation search</div> }));
jest.mock('../../hooks/usePropertySearch', () => ({ usePopularProperties: jest.fn() }));
jest.mock('../../hooks/useCollectionProperties', () => ({ useCollectionProperties: () => ({ data: [], isPending: false, isError: false }) }));
jest.mock('../../services/analyticsService', () => ({ analyticsService: { trackCollectionEntry: jest.fn() } }));

const popular = usePopularProperties as jest.Mock;
const scrollIntoView = jest.fn();
const property = (key: string): KottageWithId => ({
  key, id: key, ownerId: 'test-owner', name: `Test stay ${key}`, description: '', phone: '',
  createdAt: '2026-01-01T00:00:00Z', isListed: true, rating: 4.6, images: ['/photo.jpg'], amenities: [],
  approval: { status: 'approved', requiredDocuments: [], submittedDocuments: [] },
  address: { address1: '', city: 'Port Antonio', state: 'Portland', country: 'Jamaica' },
  roomTypes: [{ id: 'listed', name: 'Room', description: '', pricePerNight: 200, listStatus: 'listed', quantityAvailable: 1, maxOccupancy: 2, amenities: [], images: [] },
    { id: 'unlisted', name: 'Not available', description: '', pricePerNight: 20, listStatus: 'unlisted', quantityAvailable: 0, maxOccupancy: 2, amenities: [], images: [] }],
});

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
  popular.mockReturnValue({ data: ['a', 'b', 'c'].map(property), isPending: false, isError: false, refetch: jest.fn() });
});

const showHome = (entry = '/') => render(<MemoryRouter initialEntries={[entry]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);

test('section links target real sections and move keyboard focus without skipping Collection', () => {
  showHome();
  const nav = within(screen.getByRole('navigation', { name: 'Homepage sections' }));
  expect(nav.getByRole('link', { name: 'Collection' })).toHaveAttribute('href', '/#collection');
  fireEvent.click(screen.getByRole('button', { name: 'Discover more below' }));
  expect(nav.getByRole('link', { name: 'Collection' })).toHaveAttribute('aria-current', 'location');
  expect(screen.getByRole('region', { name: 'Our properties. Your island escape.' })).toHaveFocus();
  scrollIntoView.mockClear();
  fireEvent.click(nav.getByRole('link', { name: 'Collection' }));
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
  fireEvent.click(nav.getByRole('link', { name: 'Destinations' }));
  expect(screen.getByRole('region', { name: 'Where will Jamaica take you?' })).toHaveFocus();
  fireEvent.click(nav.getByRole('link', { name: 'Plan your stay' }));
  expect(screen.getByRole('region', { name: 'Your next escape, made simple.' })).toHaveFocus();
  fireEvent.click(nav.getByRole('link', { name: 'Back to top' }));
  expect(screen.getByRole('region', { name: 'Find a stay in Jamaica' })).toHaveFocus();
  expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
});

test('direct anchor URLs land on the selected section and quick searches have real destinations', () => {
  showHome('/#content-section');
  expect(screen.getByRole('region', { name: 'Find somewhere you’ll love coming back to.' })).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Beachfront' })).toHaveAttribute('href', '/search?location=beach');
  expect(screen.getByRole('link', { name: 'City Center' })).toHaveAttribute('href', '/search?location=Kingston');
  expect(screen.getByRole('link', { name: /DISCOVER Portland/ })).toHaveAttribute('href', '/search?location=Portland');
});

test('popular cards use listing prices and detail links without assigning Collection ownership', () => {
  showHome();
  const card = within(screen.getByRole('link', { name: /Test stay a/ }));
  expect(card.getByText('$200')).toBeInTheDocument();
  expect(card.queryByText('$20')).not.toBeInTheDocument();
  expect(card.queryByText('Collection')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Test stay a/ })).toHaveAttribute('href', '/Kottages/a');
});

test('empty popular inventory retains navigation and does not render placeholder properties', () => {
  popular.mockReturnValue({ data: [], isPending: false, isError: false, refetch: jest.fn() });
  showHome();
  expect(screen.getByText('More island stays are on the way.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Test stay/ })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Discover Jamaica' })).toHaveAttribute('href', '/explore');
});
