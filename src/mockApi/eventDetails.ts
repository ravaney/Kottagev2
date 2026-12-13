import { resolveMockEventVenue } from './eventVenues';
import type { EventRecord } from '../hooks/eventHooks';

const profiles: Record<string, { highlights: string[]; session: string; included: string[]; bring: string }> = {
  Wellness: { highlights: ['Guided movement', 'Time in nature', 'Mindful breathing', 'Community connection'], session: 'Guided wellness session', included: ['Facilitated movement and breathing session', 'Closing reflection circle'], bring: 'Bring a yoga mat, water bottle, comfortable clothing and a light layer.' },
  Business: { highlights: ['Local connections', 'Small-group conversations', 'Ideas exchange'], session: 'Hosted conversations and networking', included: ['Hosted introductions', 'Group discussion session'], bring: 'Bring your notebook and a short introduction to your work.' },
  Family: { highlights: ['Group games', 'Creative activities', 'Family time'], session: 'Games and creative activities', included: ['Facilitated group activities', 'Creative activity materials'], bring: 'Bring water, sun protection and comfortable shoes. Children must stay with their accompanying adult.' },
  Culture: { highlights: ['Island stories', 'Local makers', 'Creative exchange'], session: 'Stories and maker demonstrations', included: ['Hosted storytelling', 'Maker demonstrations'], bring: 'Bring comfortable shoes and water. Purchases from makers are separate.' },
  food: { highlights: ['Local flavours', 'Hosted tasting', 'Meet the makers'], session: 'Tasting and food stories', included: ['Sample tasting portions', 'Hosted conversation with the makers'], bring: 'Tell the host about dietary requirements before attending. Extra food and drinks are purchased separately.' },
  music: { highlights: ['Live performances', 'Island rhythms', 'Shared moments'], session: 'Main performances', included: ['Admission to the scheduled performances'], bring: 'Bring your booking confirmation and comfortable shoes. Food and drinks are sold separately.' },
  social: { highlights: ['Music selections', 'Social atmosphere', 'Island energy'], session: 'Music and social session', included: ['Admission to the event', 'Hosted music selections'], bring: 'Bring your booking confirmation. Food and drinks are sold separately.' },
};

/** Fictional operational details for local previews only; never enrich live records. */
export function enrichMockEvent(event: EventRecord): EventRecord {
  const originalVenue = event.venue;
  const venue = resolveMockEventVenue(originalVenue, event.id);
  event = { ...event, venue,
    title: event.title.replace(/\s+\u00b7.*$/, ` \u00b7 ${venue.city}`),
    summary: event.summary.replace(originalVenue.parish, venue.parish).replace(originalVenue.city, venue.city),
    tags: event.tags.map(tag => tag === originalVenue.city ? venue.city : tag),
  };
  const profile = profiles[event.category] || profiles[event.category.startsWith('Food') ? 'food' : /Music/.test(event.category) ? 'music' : 'social'];
  const start = Date.parse(event.startDate); const end = Date.parse(event.endDate);
  const duration = end - start;
  const schedule = [
    { startsAt: new Date(start).toISOString(), title: 'Arrival and welcome', description: `Check in with the demo event team at ${event.venue.name}.` },
    { startsAt: new Date(start + Math.min(30 * 60000, duration / 4)).toISOString(), title: profile.session, description: 'Join the main experience with the event host.' },
    { startsAt: new Date(end - Math.min(30 * 60000, duration / 4)).toISOString(), title: 'Closing and connection', description: 'A little time to connect before the event ends.' },
  ];
  return { ...event,
    description: `${event.summary}\n\nJoin ${event.organizer} at ${event.venue.name} in ${event.venue.city}. ${profile.highlights.join(', ')} shape this shared island experience.\n\nDemo listing: this fictional event uses a real venue location for map testing. No event booking or affiliation with the venue is implied. Amenities, schedules and availability are sample data.`,
    perks: profile.highlights, schedule, included: profile.included,
    helpfulDetails: [
      { label: 'What to bring', text: profile.bring },
      { label: 'Parking', text: 'Demo arrangement: limited parking at the venue; arrive early or share a ride.' },
      { label: 'Accessibility', text: 'Demo venue includes outdoor paths and uneven surfaces. Contact the event team to discuss access needs before booking.' },
      { label: 'Host note', text: 'Arrive at the listed start time to check in and meet the group. Plans and RSVP responses are separate from tickets.' },
    ],
    images: Array.from(new Set([...event.images, event.image, ...(event.category === 'Wellness' ? ['/bluemountain.jpg', '/images/portland.png', '/frenchman.jpg'] : [])])).filter(Boolean),
  };
}
