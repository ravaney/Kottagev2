import { discoveryDateRange, emptyDiscoveryFilters, eventListingPrice, formatEventStart, matchesDiscoveryFilters, matchesQuickFilter, weekendWindow } from './eventBrowse';
import type { EventRecord } from '../../hooks/eventHooks';

const baseEvent: EventRecord = {
  id: 'test-event', title: 'Test event', summary: '', description: '', image: '', images: [],
  startDate: '2026-12-10T20:00:00Z', endDate: '2026-12-12T20:00:00Z', category: 'Live Music',
  status: 'published', featured: false, organizer: 'Test organizer',
  venue: { name: 'Test venue', address: '', city: 'Kingston', parish: 'St Andrew' },
  tags: [], perks: [], lineup: [], ticketTiers: [], createdAt: '2026-01-01T00:00:00Z',
};

test('weekend boundaries use Jamaica time through Sunday night and reset on Monday', () => {
  const sunday = Date.parse('2026-12-14T04:59:59Z');
  expect(weekendWindow(sunday)).toEqual({ start: Date.parse('2026-12-11T05:00:00Z'), end: Date.parse('2026-12-14T05:00:00Z') });
  expect(weekendWindow(sunday + 1000)).toEqual({ start: Date.parse('2026-12-18T05:00:00Z'), end: Date.parse('2026-12-21T05:00:00Z') });
});

test('date presets and inclusive custom dates use Jamaica midnight, including year changes', () => {
  const now = Date.parse('2027-01-01T04:59:59Z');
  expect(discoveryDateRange({ date: 'today', from: '', to: '' }, now)).toEqual({ start: Date.parse('2026-12-31T05:00:00Z'), end: Date.parse('2027-01-01T05:00:00Z') });
  expect(discoveryDateRange({ date: 'tomorrow', from: '', to: '' }, now)).toEqual({ start: Date.parse('2027-01-01T05:00:00Z'), end: Date.parse('2027-01-02T05:00:00Z') });
  expect(discoveryDateRange({ date: 'custom', from: '2026-02-30', to: '2026-03-02' }, now)).toBeUndefined();
  expect(discoveryDateRange({ date: 'custom', from: '2026-12-31', to: '2026-12-31' }, now)).toEqual({ start: Date.parse('2026-12-31T05:00:00Z'), end: Date.parse('2027-01-01T05:00:00Z') });
});

test('listing prices require stored currency and available tiers, preserving free/external/sold-out states', () => {
  const event = { ...baseEvent, currency: 'USD', ticketTiers: [{ id: 'cheap', name: 'Early', price: 10, remaining: 0, perks: [] }, { id: 'available', name: 'General', price: 50, remaining: 4, perks: [] }] };
  expect(eventListingPrice(event)).toMatch(/USD\s*50/);
  expect(eventListingPrice({ ...event, currency: undefined })).toBe('See ticket details');
  expect(eventListingPrice({ ...event, status: 'sold_out' })).toBe('Sold out');
  expect(eventListingPrice({ ...event, ticketTiers: [], ticketUrl: 'https://example.com' })).toBe('Tickets via organizer');
  expect(eventListingPrice({ ...event, ticketTiers: [] })).toBe('Discover this event');
  expect(eventListingPrice({ ...event, ticketTiers: [{ id: 'free', name: 'Free entry', price: 0, remaining: 0, perks: [] }] })).toBe('Free');
});

test('multi-day events overlap a selected day, but events ending at its boundary are excluded', () => {
  const event = { ...baseEvent, startDate: '2026-12-14T20:00:00Z', endDate: '2026-12-16T05:00:00Z' };
  const filters = { ...emptyDiscoveryFilters, date: 'custom', from: '2026-12-15', to: '2026-12-15' };
  expect(matchesDiscoveryFilters(event, filters, Date.now())).toBe(true);
  expect(matchesDiscoveryFilters({ ...event, endDate: '2026-12-15T05:00:00Z' }, filters, Date.now())).toBe(false);
});

test('weekend filtering includes overlapping multi-day events and handles invalid dates', () => {
  const event = baseEvent;
  expect(matchesQuickFilter(event, 'weekend', Date.parse('2026-12-08T17:00:00Z'))).toBe(true);
  expect(matchesQuickFilter(event, 'music', Date.now())).toBe(true);
  expect(matchesQuickFilter(event, 'food', Date.now())).toBe(false);
  expect(formatEventStart('bad date')).toBe('Date to be announced');
});
