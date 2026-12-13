import type { EventVenue } from '../hooks/eventHooks';

/** Real venue reference locations for fictional demo events. Pins identify the
 * venue grounds, not a confirmed event entrance or an actual booking.
 * Coordinates: OpenStreetMap via Mapcarta/InJamaica; marina: Sailink.
 */
export const mockEventVenues: EventVenue[] = [
  { name: 'Errol Flynn Marina', city: 'Port Antonio', parish: 'Portland', address: 'Ken Wright Drive, Port Antonio, Jamaica', latitude: 18.1806, longitude: -76.4532, locationPrecision: 'exact' },
  { name: 'Montego Bay Cultural Centre', city: 'Montego Bay', parish: 'St James', address: 'Sam Sharpe Square, Montego Bay, Jamaica', latitude: 18.47361, longitude: -77.92314, locationPrecision: 'exact' },
  { name: 'Emancipation Park', city: 'Kingston', parish: 'St Andrew', address: 'Oxford Road and Knutsford Boulevard, New Kingston, Jamaica', latitude: 18.00281, longitude: -76.78976, locationPrecision: 'exact' },
  { name: "Rick's Cafe", city: 'Negril', parish: 'Westmoreland', address: 'West End Road, Negril, Jamaica', latitude: 18.25424, longitude: -78.36347, locationPrecision: 'exact' },
  { name: 'Holywell', city: 'Blue Mountains', parish: 'St Andrew', address: 'Hardwar Gap, Blue Mountains, St Andrew, Jamaica', latitude: 18.0875355, longitude: -76.727394, locationPrecision: 'exact' },
  { name: 'Turtle River Park', city: 'Ocho Rios', parish: 'St Ann', address: 'Main Street, Ocho Rios, Jamaica', latitude: 18.40556, longitude: -77.10669, locationPrecision: 'exact' },
];

export function resolveMockEventVenue(venue: EventVenue, id: string): EventVenue {
  const match = mockEventVenues.find(item => item.city === venue.city)
    || mockEventVenues.find(item => item.parish === venue.parish);
  const index = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % mockEventVenues.length;
  return { ...(match || mockEventVenues[index]) };
}
