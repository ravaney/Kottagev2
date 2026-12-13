import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { EventRecord } from '../../hooks/eventHooks';
import { isMockApiEnabled } from '../../mockApi/config';
import { useEventWallet } from '../../hooks';
import BuyTicketsDialog from './BuyTicketsDialog';

jest.mock('../../mockApi/config', () => ({ isMockApiEnabled: jest.fn() }));
jest.mock('../../hooks', () => ({ useAuth: () => ({ firebaseUser: { displayName: 'Demo guest', email: 'demo@example.com' }, appUser: null }), useEventWallet: jest.fn() }));
jest.mock('../../hooks/eventHooks', () => ({ getEventPrimaryImage: () => '', getEventClosedActionMessage: () => 'Closed', isEventClosedForGuestActions: () => false }));
const event: EventRecord = { id: 'show', title: 'Island concert', description: 'Demo event', summary: 'An island evening', image: '', images: [], category: 'Music', status: 'published', featured: false, organizer: 'Demo organizer', startDate: '2030-01-12T22:00:00Z', endDate: '2030-01-13T02:00:00Z', venue: { name: 'Garden', city: 'Kingston', parish: 'Kingston', address: '' }, tags: [], lineup: [], perks: [], currency: 'JMD', ticketTiers: [{ id: 'general', name: 'General', price: 2500, remaining: 10, perks: [] }], createdAt: '' };
const save = jest.fn();
beforeEach(() => { jest.clearAllMocks(); (useEventWallet as jest.Mock).mockReturnValue({ saveTicketOrder: save }); save.mockResolvedValue([]); });
const show = () => render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><BuyTicketsDialog event={event} open onClose={jest.fn()} /></MemoryRouter>);
test('demo reservation uses actual currency and prevents duplicate submissions', async () => {
  (isMockApiEnabled as jest.Mock).mockReturnValue(true); show();
  expect(screen.getAllByText(/JMD/).length).toBeGreaterThan(0);
  expect(screen.getByText(/not a valid admission ticket/)).toBeInTheDocument();
  const button = screen.getByRole('button', { name: 'Reserve demo ticket' });
  await waitFor(() => expect(button).not.toBeDisabled());
  fireEvent.click(button); fireEvent.click(button);
  await screen.findByRole('button', { name: 'Demo reservation saved' });
  expect(save).toHaveBeenCalledTimes(1);
});
test('production does not create a client-generated demo ticket confirmation', () => {
  (isMockApiEnabled as jest.Mock).mockReturnValue(false); show();
  const button = screen.getByRole('button', { name: 'Online reservations unavailable' });
  expect(button).toBeDisabled(); fireEvent.click(button);
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByText(/Online booking is not available here yet/)).toBeInTheDocument();
});
