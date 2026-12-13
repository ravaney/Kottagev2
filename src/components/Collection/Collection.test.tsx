import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { useCollectionProperties } from '../../hooks/useCollectionProperties';
import { analyticsService } from '../../services/analyticsService';
import CollectionPromoSection from './CollectionPromoSection';
import CollectionProperties from './CollectionProperties';
import type { KottageWithId } from '../../hooks/usePropertySearch';

jest.mock('../../hooks/useCollectionProperties', () => ({ useCollectionProperties: jest.fn() }));
jest.mock('../../services/analyticsService', () => ({ analyticsService: { trackCollectionEntry: jest.fn() } }));

const query = useCollectionProperties as jest.Mock;
const stay = (id: string): KottageWithId => ({ id, key: id, name: `Stay ${id}`, portfolio: 'collection', isListed: true,
  ownerId: 'test-owner', description: 'Test property', phone: '', createdAt: '2026-01-01T00:00:00Z',
  approval: { status: 'approved', requiredDocuments: [], submittedDocuments: [] }, rating: 4.6, amenities: [], images: ['/photo.jpg'],
  address: { address1: 'Test road', city: 'Port Antonio', state: 'Portland', country: 'Jamaica' },
  roomTypes: [{ id: 'room', name: 'Room', description: 'Test room', listStatus: 'listed', pricePerNight: 200, maxOccupancy: 2, quantityAvailable: 1, amenities: [], images: [] }],
});
const wrap = (element: React.ReactNode, dark = false) => render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
  <ThemeProvider theme={createTheme({ palette: { mode: dark ? 'dark' : 'light' } })}>{element}</ThemeProvider>
</MemoryRouter>);

beforeEach(() => { jest.clearAllMocks(); query.mockReturnValue({ data: [], isPending: false, isError: false, refetch: jest.fn() }); });

test.each([false, true])('promo has a canonical link and decorative original artwork (dark=%s)', dark => {
  wrap(<CollectionPromoSection />, dark);
  expect(screen.getByRole('heading', { name: 'Our properties. Your island escape.' })).toBeInTheDocument();
  const link = screen.getByRole('link', { name: 'Discover Collection' });
  expect(link).toHaveAttribute('href', '/collection');
  fireEvent.click(link);
  expect(analyticsService.trackCollectionEntry).toHaveBeenCalledWith('promo');
  const artwork = screen.getByAltText('');
  expect(artwork).toHaveAttribute('src', '/bk_icon_pack/Blu_kottage_collection.png');
  expect(artwork).toHaveAttribute('alt', '');
  expect(artwork).toHaveAttribute('loading', 'lazy');
});

test('homepage omits an empty or failed Collection inventory while landing page offers recovery', () => {
  const { unmount } = wrap(<CollectionProperties featured />);
  expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  unmount();
  wrap(<CollectionProperties />);
  expect(screen.getByText('Our Collection stays are not available to book just yet.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Explore all stays' })).toHaveAttribute('href', '/search');
});

test('failed requests can be retried without rendering property cards', () => {
  const refetch = jest.fn();
  query.mockReturnValue({ data: [], isPending: false, isError: true, refetch });
  wrap(<CollectionProperties />);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('link', { name: /Stay/ })).not.toBeInTheDocument();
});

test('featured inventory uses existing property cards, badges and detail links with a three-card limit', () => {
  query.mockReturnValue({ data: ['a', 'b', 'c', 'd'].map(stay), isPending: false, isError: false });
  wrap(<CollectionProperties featured />);
  expect(screen.getAllByText('Collection')).toHaveLength(3);
  expect(screen.getByRole('link', { name: 'Stay a' })).toHaveAttribute('href', '/Kottages/a');
  expect(screen.queryByText('Stay d')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/collection');
});
