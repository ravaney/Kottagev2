import '@testing-library/jest-dom';
import { act, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { useAuth } from '../../hooks/useAuth';
import { BuzzFeed, EventParticipation, IslandBuzzDock } from './IslandBuzz';

jest.mock('../../firebase', () => ({ functions: {} }));
jest.mock('uuid', () => ({ v4: () => 'test-request' }));
jest.mock('firebase/functions', () => ({ httpsCallable: jest.fn() }));
jest.mock('../../hooks/useAuth', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/eventHooks', () => ({ isEventClosedForGuestActions: (event: { status: string }) => ['sold_out', 'cancelled'].includes(event.status) }));
const call = httpsCallable as jest.Mock;
const auth = useAuth as jest.Mock;
const read = jest.fn(); const write = jest.fn();
const page = { posts: [], cursor: null, attendance: null, canOrganize: false, canModerate: false };
function URL() { const location = useLocation(); return <output aria-label="Route">{location.pathname}{location.search}{JSON.stringify(location.state)}</output>; }
function show(element: React.ReactNode, path = '/Events?location=Portland') { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{element}<URL /></MemoryRouter></QueryClientProvider>); }
beforeEach(() => { jest.clearAllMocks(); auth.mockReturnValue({ uid: null }); read.mockResolvedValue({ data: page }); write.mockResolvedValue({ data: { success: true } }); call.mockImplementation((_functions, name) => name === 'islandBuzzRead' ? read : write); Object.defineProperty(window, 'matchMedia', { writable: true, value: (query: string) => ({ matches: query.includes('1200'), media: query, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn(), dispatchEvent: jest.fn() }) }); });

test('guests read genuine empty states and sign in with the complete return context', async () => {
  show(<BuzzFeed />);
  expect(await screen.findByText('Be the first voice on the island')).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in to join' }));
  expect(screen.getByLabelText('Route')).toHaveTextContent('/login');
  expect(screen.getByLabelText('Route')).toHaveTextContent('/Events?location=Portland');
});
test('contextual scope can be deliberately overridden and restored without changing event filters', async () => {
  show(<IslandBuzzDock events={[]} matchedIds={['show']} contextual scopeLabel="Portland" eventId="" setEventId={jest.fn()} expanded setExpanded={jest.fn()} />);
  await waitFor(() => expect(read).toHaveBeenCalledWith(expect.objectContaining({ eventIds: ['show'] })));
  fireEvent.click(screen.getByRole('button', { name: 'All Jamaica' }));
  await waitFor(() => expect(read).toHaveBeenLastCalledWith(expect.not.objectContaining({ eventIds: expect.anything() })));
  expect(screen.getByLabelText('Route')).toHaveTextContent('location=Portland');
  fireEvent.click(screen.getByRole('button', { name: 'Follow discovery filters' }));
  expect(await screen.findByText('It is quiet in this corner of the island')).toBeInTheDocument();
});

test('workspace feed starts island-wide and follows discovery only after explicit selection', async () => {
  show(<IslandBuzzDock events={[]} matchedIds={['show']} contextual defaultIslandWide scopeLabel="Portland" eventId="" setEventId={jest.fn()} expanded setExpanded={jest.fn()} />);
  await waitFor(() => expect(read).toHaveBeenCalledWith(expect.not.objectContaining({ eventIds: expect.anything() })));
  fireEvent.click(screen.getByRole('button', { name: 'Follow discovery filters' }));
  await waitFor(() => expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ eventIds: ['show'] })));
});

test('event detail scope defaults to its canonical thread and permits an explicit island-wide override', async () => {
  show(<IslandBuzzDock detailEventId="show" events={[]} matchedIds={[]} contextual={false} scopeLabel="" eventId="" setEventId={jest.fn()} expanded setExpanded={jest.fn()} />);
  await waitFor(() => expect(read).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'show' })));
  expect(screen.getByRole('button', { name: 'This event' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'All Jamaica' }));
  await waitFor(() => expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ eventId: '' })));
  expect(screen.getByRole('button', { name: 'All Jamaica' })).toHaveAttribute('aria-pressed', 'true');
});

test('participation and event discussion share one query and keep attendance private by default', async () => {
  auth.mockReturnValue({ uid: 'alice' });
  read.mockResolvedValue({ data: { ...page, attendance: { interested: 2, going: 3, mine: '', public: false } } });
  show(<><EventParticipation eventId="show" /><BuzzFeed eventId="show" showAttendance={false} /></>);
  expect(screen.queryByRole('checkbox', { name: 'Include my plans in public counts' })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Attendance privacy settings' }));
  expect(await screen.findByText('Plans are not tickets. Private by default.')).toBeInTheDocument();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Attendance privacy' }), { key: 'Escape', code: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Attendance privacy' })).not.toBeInTheDocument());
  expect(read).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Going' }));
  await waitFor(() => expect(write).toHaveBeenCalledWith(expect.objectContaining({ action: 'rsvp', eventId: 'show', status: 'going', public: false })));
});
test('attendance is explicitly self-declared, mutually exclusive and private by default', async () => {
  auth.mockReturnValue({ uid: 'alice' });
  read.mockResolvedValue({ data: { ...page, attendance: { interested: 2, going: 3, mine: '', public: false } } });
  show(<BuzzFeed eventId="show" />);
  expect(await screen.findByText('Self-declared plans. This is not a ticket.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Going' }));
  await waitFor(() => expect(write).toHaveBeenCalledWith(expect.objectContaining({ action: 'rsvp', status: 'going', public: false, eventId: 'show' })));
  expect(screen.getByRole('checkbox', { name: 'Include my plans in public counts' })).not.toBeChecked();
});
test('failed social API gives a retry action and no fictional conversations', async () => {
  read.mockRejectedValue({ code: 'functions/unavailable' });
  show(<BuzzFeed />);
  expect(await screen.findByText('Island Buzz is temporarily unavailable. Event discovery is still available.')).toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  read.mockResolvedValue({ data: page }); fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Be the first voice on the island')).toBeInTheDocument();
});
test('posting validates text, prevents duplicate submit and uses the canonical event thread', async () => {
  auth.mockReturnValue({ uid: 'alice' });
  show(<BuzzFeed eventId="show" />);
  const submit = screen.getByRole('button', { name: 'Post' });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox', { name: 'What is happening on the island?' }), { target: { value: 'Is there a shuttle?' } });
  fireEvent.click(submit);
  await waitFor(() => expect(write).toHaveBeenCalledWith(expect.objectContaining({ action: 'create', eventId: 'show', text: 'Is there a shuttle?' })));
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'What is happening on the island?' })).toHaveValue(''));
  expect(write).toHaveBeenCalledTimes(1);
});

test('collapse keeps an accessible rail and restores the shared dock', async () => {
  function Dock() { const [expanded, setExpanded] = useState(true); return <IslandBuzzDock events={[]} matchedIds={[]} contextual={false} scopeLabel="" eventId="" setEventId={jest.fn()} expanded={expanded} setExpanded={setExpanded} />; }
  show(<Dock />);
  await screen.findByText('Be the first voice on the island');
  fireEvent.click(screen.getByRole('button', { name: 'Collapse Island Buzz' }));
  expect(screen.getByRole('button', { name: 'Expand Island Buzz' })).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(screen.getByRole('button', { name: 'Expand Island Buzz' }));
  expect(screen.getByRole('button', { name: 'Collapse Island Buzz' })).toBeInTheDocument();
});

const contribution = { id: 'post-one', author: { uid: 'bob', name: 'Bob' }, text: 'Who is heading to the coast?', eventId: '', createdAt: Date.now(), deleted: false, official: false, pinned: false, mine: false, liked: false, likeCount: 2, replies: [] };
test('public comments remain readable to guests and unsupported menu actions stay hidden', async () => {
  read.mockResolvedValue({ data: { ...page, posts: [{ ...contribution, replies: [{ ...contribution, id: 'reply-one', text: 'We are going on Saturday.' }] }] } });
  show(<BuzzFeed />);
  fireEvent.click(await screen.findByRole('button', { name: 'Comments, 1 replies' }));
  expect(screen.getByText('We are going on Saturday.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign in to reply' })).toBeInTheDocument();
  expect(screen.queryByText('Edit contribution')).not.toBeInTheDocument();
});
test('optimistic reactions roll back on failure', async () => {
  auth.mockReturnValue({ uid: 'alice' });
  read.mockResolvedValue({ data: { ...page, posts: [contribution] } });
  let rejectWrite!: (error: Error) => void;
  write.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectWrite = reject; }));
  show(<BuzzFeed />);
  fireEvent.click(await screen.findByRole('button', { name: 'Like contribution, 2 reactions' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Unlike contribution, 3 reactions' })).toHaveAttribute('aria-pressed', 'true'));
  await act(async () => rejectWrite(new Error('Unable to save reaction')));
  expect(await screen.findByRole('button', { name: 'Like contribution, 2 reactions' })).toHaveAttribute('aria-pressed', 'false');
});
test('composer retains an unsent draft after a failed submission', async () => {
  auth.mockReturnValue({ uid: 'alice' }); write.mockRejectedValueOnce(new Error('Try again later'));
  show(<BuzzFeed eventId="show" />);
  fireEvent.change(screen.getByRole('textbox', { name: 'What is happening on the island?' }), { target: { value: 'Will there be transport?' } });
  fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Post' })).not.toBeDisabled());
  expect(screen.getByRole('textbox', { name: 'What is happening on the island?' })).toHaveValue('Will there be transport?');
});
