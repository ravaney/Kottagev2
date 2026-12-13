import type { EventCategory, EventRecord } from '../hooks/eventHooks';
import { MOCK_ADMIN_UID } from './session';

const categories: {
  category: EventCategory;
  titles: string[];
  image: string;
  summary: string;
}[] = [
  {
    category: 'Music',
    titles: [
      'Reggae by the Harbour',
      'Acoustic Sunset Sessions',
      'Island Soul Sunday',
    ],
    image: '/images/portland.png',
    summary: 'An open-air evening of island rhythms and good company.',
  },
  {
    category: 'Live Music',
    titles: [
      'Jazz in the Courtyard',
      'Live at the Great House',
      'Sunday Steel Pan Sessions',
    ],
    image: '/Geejam1.jpg',
    summary: 'Live bands, intimate sets, and a little room to dance.',
  },
  {
    category: 'Food & Drink',
    titles: [
      'Taste of the Coast',
      'Farmers Market Brunch',
      'Street Food After Dark',
    ],
    image: '/frenchman.jpg',
    summary:
      'Meet local cooks and discover your next favourite island flavour.',
  },
  {
    category: 'Food & Rum',
    titles: [
      'Rum Stories & Small Plates',
      'Island Tasting Table',
      'Sunset Rum Social',
    ],
    image: '/images/portland.png',
    summary: 'A relaxed tasting experience with local food and island stories.',
  },
  {
    category: 'Business',
    titles: [
      'Island Founders Breakfast',
      'Creative Connections',
      'Work from Paradise Meetup',
    ],
    image: '/images/mobay.png',
    summary:
      'Make useful connections with founders, creatives, and remote workers.',
  },
  {
    category: 'Culture',
    titles: [
      'Heritage Courtyard Festival',
      'Art Walk & Makers Market',
      'Stories Under the Stars',
    ],
    image: '/images/portland.png',
    summary:
      'Art, storytelling, and the people keeping island traditions alive.',
  },
  {
    category: 'Wellness',
    titles: [
      'Blue Mountain Sunrise Yoga',
      'Breathe by the Sea',
      'Forest Reset & Sound Bath',
    ],
    image: '/bluemountain.jpg',
    summary:
      'Slow down with guided movement, fresh air, and a moment for yourself.',
  },
  {
    category: 'Nightlife',
    titles: ['Rooftop After Hours', 'Moonlight on the Coast', 'Harbour Nights'],
    image: '/images/mobay.png',
    summary:
      'Sunset views, late-night selections, and a lively island dance floor.',
  },
  {
    category: 'Parties',
    titles: ['Beachside Day Party', 'Golden Hour Social', 'Weekend in Colour'],
    image: '/negril.jpg',
    summary:
      'Bring your crew for an afternoon that rolls into a memorable evening.',
  },
  {
    category: 'Family',
    titles: [
      'Family Picnic & Play',
      'Little Explorers Nature Day',
      'Community Games on the Green',
    ],
    image: '/images/doctors-cave.png',
    summary:
      'An easygoing day of activities and shared moments for the whole family.',
  },
];
const destinations = [
  { city: 'Port Antonio', parish: 'Portland', name: 'Harbour Gardens' },
  { city: 'Montego Bay', parish: 'St James', name: 'Coastal Courtyard' },
  { city: 'Kingston', parish: 'Kingston', name: 'Creative Yard' },
  { city: 'Negril', parish: 'Westmoreland', name: 'Sunset Beach Garden' },
  { city: 'Blue Mountains', parish: 'St Andrew', name: 'Mountain Terrace' },
  { city: 'Ocho Rios', parish: 'St Ann', name: 'Island Market Square' },
];

/** Curated, development-only listings. Every category has public upcoming events. */
export function createDiscoveryEvents(now: number): EventRecord[] {
  const day = 86400000;
  const localDay = Math.floor((now - 5 * 3600000) / day) * day + 5 * 3600000;
  const weekday = new Date(localDay - 5 * 3600000).getUTCDay();
  let friday = localDay + ((5 - weekday + 7) % 7) * day;
  if (weekday === 0) friday -= 2 * day;
  if (weekday === 6) friday -= day;
  return Array.from({ length: 60 }, (_, index) => {
    const group = categories[index % categories.length];
    const round = Math.floor(index / categories.length);
    const venue = destinations[(index + round) % destinations.length];
    let start = friday + round * 7 * day + (index % 3) * day + 15 * 3600000;
    if (start <= now) start = now + ((index % 3) + 1) * 3600000;
    const free = index % 5 === 0 || group.category === 'Family';
    const soldOut = round === 3 && index % 4 === 0;
    const price = free ? 0 : [1800, 2500, 3500, 5000][index % 4];
    return {
      id: `mock-discovery-${String(index + 1).padStart(3, '0')}`,
      title: `${group.titles[round % group.titles.length]} · ${venue.city}`,
      summary: group.summary,
      description: `${group.summary}\n\nThis is a demo event for exploring Blu Kottage. Times, venues, and availability are sample data.`,
      image: group.image,
      images: [group.image],
      category: group.category,
      startDate: new Date(start).toISOString(),
      endDate: new Date(start + 4 * 3600000).toISOString(),
      status: soldOut ? 'sold_out' : 'published',
      hiddenFromGuests: false,
      featured: round === 0,
      organizer: `${venue.city} Demo Collective`,
      venue: { ...venue, address: `${venue.city}, Jamaica` },
      currency: 'JMD',
      ticketTiers: [
        {
          id: free ? 'free-entry' : 'general',
          name: free ? 'Free entry' : 'General admission',
          price,
          remaining: soldOut ? 0 : 25 + index * 3,
          perks: [],
        },
      ],
      tags: [group.category, venue.city, 'Demo event'],
      perks: ['Sample listing for local preview'],
      lineup: [],
      createdAt: new Date(now - 7 * day).toISOString(),
      createdBy: MOCK_ADMIN_UID,
      source: 'database',
    };
  });
}
