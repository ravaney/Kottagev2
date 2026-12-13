import { act, renderHook, waitFor } from '@testing-library/react';
import { get, set, onValue } from 'firebase/database';
import { isMockApiEnabled } from '../mockApi/config';
import { useEventWallet } from './useEventWallet';

jest.mock('../firebase', () => ({ database: {} }));
jest.mock('firebase/database', () => ({
  get: jest.fn(),
  set: jest.fn(),
  ref: jest.fn(() => ({})),
  onValue: jest.fn(),
}));
jest.mock('./useAuth', () => ({
  useAuth: () => ({ uid: 'wallet-user', loading: false }),
}));
jest.mock('../mockApi/config', () => ({ isMockApiEnabled: jest.fn() }));
const demo = isMockApiEnabled as jest.Mock;
const order = {
  confirmation: 'DEMO-ONE',
  eventId: 'show',
  eventTitle: 'Island concert',
  ticketId: 'demo-ticket',
  tierId: 'general',
  tierName: 'General',
  quantity: 1,
  total: 2500,
  guestName: 'Demo guest',
  guestEmail: 'demo@example.com',
  reservedAt: new Date().toISOString(),
};
beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  demo.mockReturnValue(true);
  (get as jest.Mock).mockResolvedValue({ val: () => null });
  (onValue as jest.Mock).mockReturnValue(jest.fn());
});
test('demo reservations synchronize across wallet consumers without cloud writes', async () => {
  const first = renderHook(() => useEventWallet());
  const second = renderHook(() => useEventWallet());
  await act(async () => {
    await first.result.current.saveTicketOrder(order);
  });
  await waitFor(() =>
    expect(second.result.current.ticketOrders).toHaveLength(1)
  );
  expect(second.result.current.ticketOrders[0].confirmation).toBe('DEMO-ONE');
  expect(get).not.toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
});
test('demo reservations stay in the demo wallet and live mode never reads that session data', async () => {
  const demoWallet = renderHook(() => useEventWallet());
  await act(async () => {
    await demoWallet.result.current.saveTicketOrder(order);
  });
  expect(demoWallet.result.current.ticketOrders).toHaveLength(1);
  demoWallet.unmount();
  demo.mockReturnValue(false);
  const liveWallet = renderHook(() => useEventWallet());
  await waitFor(() => expect(liveWallet.result.current.loading).toBe(false));
  expect(liveWallet.result.current.ticketOrders).toHaveLength(0);
  expect(get).toHaveBeenCalled();
  expect(set).not.toHaveBeenCalled();
});
