import { createDiscoveryEvents } from './discoveryEvents';
import { enrichMockEvent } from './eventDetails';

test('all discovery categories have coherent event detail data for the new page', () => {
  const events = createDiscoveryEvents(Date.parse('2026-12-10T12:00:00Z')).map(enrichMockEvent);
  expect(new Set(events.map(event => event.category)).size).toBe(10);
  events.forEach(event => {
    expect(event.helpfulDetails?.map(item => item.label)).toEqual(['What to bring', 'Parking', 'Accessibility', 'Host note']);
    expect(event.venue.locationPrecision).toBe('exact');
    expect(event.venue.latitude).toBeGreaterThan(17);
    expect(event.venue.longitude).toBeLessThan(-76);
    expect(event.venue.address).toContain('Jamaica');
    expect(event.included?.length).toBeGreaterThan(0);
    expect(event.perks).not.toContain('Sample listing for local preview');
    expect(event.description).toContain('Demo listing:');
    const times = event.schedule!.map(item => Date.parse(item.startsAt));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBe(Date.parse(event.startDate));
    expect(times[times.length - 1]).toBeLessThan(Date.parse(event.endDate));
  });
  const wellness = events.find(event => event.category === 'Wellness')!;
  expect(wellness.images.length).toBeGreaterThan(1);
  expect(wellness.helpfulDetails?.[0].text).toContain('yoga mat');
});

test('venue names, addresses and coordinates refer to the same real location', () => {
  const events = createDiscoveryEvents(Date.parse('2026-12-10T12:00:00Z')).map(enrichMockEvent);
  const event = events.find(item => item.venue.city === 'Port Antonio')!;
  expect(event.venue).toMatchObject({ name: 'Errol Flynn Marina', address: 'Ken Wright Drive, Port Antonio, Jamaica', latitude: 18.1806, longitude: -76.4532, locationPrecision: 'exact' });
  expect(event.schedule![0].description).toContain('Errol Flynn Marina');
  expect(event.description).toContain('No event booking or affiliation');
});
