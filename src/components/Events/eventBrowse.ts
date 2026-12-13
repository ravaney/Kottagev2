import type { EventRecord } from '../../hooks/eventHooks';

export type EventQuickFilter =
  | 'all'
  | 'weekend'
  | 'music'
  | 'food'
  | 'nightlife';
const day = 86_400_000;
const offset = 5 * 3_600_000;
const dates = new Intl.DateTimeFormat('en-JM', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'America/Jamaica',
});
const times = new Intl.DateTimeFormat('en-JM', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Jamaica',
});

export function formatEventStart(value: string) {
  const time = Date.parse(value);
  return Number.isFinite(time)
    ? `${dates.format(time)} · ${times.format(time)}`
    : 'Date to be announced';
}

export function formatEventDay(value: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? dates.format(time) : 'Date to be announced';
}

export function formatEventRange(startValue: string, endValue: string) {
  const start = Date.parse(startValue);
  if (!Number.isFinite(start)) return 'Date to be announced';
  const startDay = dates.format(start);
  const end = Date.parse(endValue);
  return Number.isFinite(end) && dates.format(end) !== startDay
    ? `${startDay} – ${dates.format(end)}`
    : startDay;
}

export function weekendWindow(now: number) {
  const today = Math.floor((now - offset) / day) * day + offset;
  const weekday = new Date(today - offset).getUTCDay();
  const friday =
    today +
    (weekday === 0 ? -2 : weekday === 6 ? -1 : (5 - weekday + 7) % 7) * day;
  return { start: friday, end: friday + 3 * day };
}

export function matchesQuickFilter(
  event: EventRecord,
  filter: EventQuickFilter,
  now: number
) {
  if (filter === 'weekend') {
    const range = weekendWindow(now);
    return (
      Date.parse(event.startDate) < range.end &&
      Date.parse(event.endDate) >= range.start
    );
  }
  if (filter === 'music') return /music/i.test(event.category);
  if (filter === 'food') return /food|dining|rum/i.test(event.category);
  if (filter === 'nightlife') return /nightlife|parties/i.test(event.category);
  return true;
}

export const discoveryCategories = [
  { key: 'all', label: 'All events', matches: /.*/ },
  { key: 'music', label: 'Music', matches: /music/i },
  {
    key: 'nightlife',
    label: 'Parties & Nightlife',
    matches: /parties|nightlife/i,
  },
  { key: 'food', label: 'Food & Drink', matches: /food|rum/i },
  { key: 'culture', label: 'Culture & Festivals', matches: /culture/i },
  { key: 'wellness', label: 'Wellness', matches: /wellness/i },
  { key: 'family', label: 'Family & Community', matches: /family/i },
  { key: 'business', label: 'Business & Networking', matches: /business/i },
] as const;
export const datePresets = [
  { key: 'any', label: 'Any date' },
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'weekend', label: 'This weekend' },
  { key: 'month', label: 'This month' },
  { key: 'custom', label: 'Custom dates' },
] as const;
export type DiscoveryFilters = {
  q: string;
  location: string;
  category: string;
  date: string;
  from: string;
  to: string;
  price: string;
  sort: string;
};
export const emptyDiscoveryFilters: DiscoveryFilters = {
  q: '',
  location: '',
  category: 'all',
  date: 'any',
  from: '',
  to: '',
  price: 'any',
  sort: 'soonest',
};

export function readDiscoveryFilters(
  params: URLSearchParams
): DiscoveryFilters {
  const category = params.get('category') || 'all';
  const date = params.get('date') || 'any';
  return {
    q: (params.get('q') || '').slice(0, 160),
    location: (params.get('location') || '').slice(0, 120),
    category: discoveryCategories.some(item => item.key === category)
      ? category
      : 'all',
    date: datePresets.some(item => item.key === date) ? date : 'any',
    from: params.get('from') || '',
    to: params.get('to') || '',
    price: ['free', 'paid'].includes(params.get('price') || '')
      ? params.get('price')!
      : 'any',
    sort: params.get('sort') === 'featured' ? 'featured' : 'soonest',
  };
}

function customDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(`${value}T00:00:00-05:00`);
  return Number.isFinite(time) &&
    new Date(time - offset).toISOString().slice(0, 10) === value
    ? time
    : NaN;
}

/** null = unrestricted; undefined = incomplete/invalid custom range. */
export function discoveryDateRange(
  filters: Pick<DiscoveryFilters, 'date' | 'from' | 'to'>,
  now: number
): { start: number; end: number } | null | undefined {
  const today = Math.floor((now - offset) / day) * day + offset;
  if (filters.date === 'today') return { start: today, end: today + day };
  if (filters.date === 'tomorrow')
    return { start: today + day, end: today + 2 * day };
  if (filters.date === 'weekend') return weekendWindow(now); // Preserve the application's existing Friday–Sunday convention.
  if (filters.date === 'month') {
    const local = new Date(today - offset);
    return {
      start: Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + offset,
      end:
        Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) + offset,
    };
  }
  if (filters.date === 'custom') {
    const start = customDay(filters.from),
      end = customDay(filters.to) + day;
    return Number.isFinite(start) && Number.isFinite(end) && end > start
      ? { start, end }
      : undefined;
  }
  return null;
}

export function isKnownFreeEvent(event: EventRecord) {
  return (event.ticketTiers || []).some(
    tier => tier.price === 0 && /free/i.test(`${tier.id} ${tier.name}`)
  );
}

export function eventListingPrice(event: EventRecord) {
  if (event.status === 'sold_out') return 'Sold out';
  const available = (event.ticketTiers || []).filter(
    tier => Number.isFinite(tier.price) && tier.price >= 0 && tier.remaining > 0
  );
  if (
    available.some(
      tier => tier.price === 0 && /free/i.test(`${tier.id} ${tier.name}`)
    )
  )
    return 'Free';
  if (
    isKnownFreeEvent(event) &&
    event.ticketTiers.every(tier => tier.price === 0)
  )
    return 'Free';
  const prices = (event.ticketUrl ? event.ticketTiers || [] : available)
    .map(tier => tier.price)
    .filter(price => Number.isFinite(price) && price > 0);
  if (prices.length && event.currency) {
    try {
      return `From ${new Intl.NumberFormat('en-JM', { style: 'currency', currency: event.currency, currencyDisplay: 'code', maximumFractionDigits: 2 }).format(Math.min(...prices))}`;
    } catch {
      /* Unknown currency codes never become an assumed JMD/USD price. */
    }
  }
  if (event.ticketUrl) return 'Tickets via organizer';
  return event.ticketTiers?.length
    ? 'See ticket details'
    : 'Discover this event';
}

export function compareUpcomingEvents(a: EventRecord, b: EventRecord) {
  return (
    (Date.parse(a.startDate) || 0) - (Date.parse(b.startDate) || 0) ||
    a.id.localeCompare(b.id)
  );
}

export function matchesDiscoveryFilters(
  event: EventRecord,
  filters: DiscoveryFilters,
  now: number
) {
  const category =
    discoveryCategories.find(item => item.key === filters.category) ||
    discoveryCategories[0];
  if (!category.matches.test(event.category || '')) return false;
  const query = [
    event.title,
    event.summary,
    event.organizer,
    event.venue?.name,
    event.venue?.city,
    event.venue?.parish,
    ...(event.tags || []),
    ...(event.lineup || []),
  ]
    .join(' ')
    .toLowerCase();
  if (filters.q.trim() && !query.includes(filters.q.trim().toLowerCase()))
    return false;
  if (
    filters.location &&
    ![event.venue?.city, event.venue?.parish].some(value =>
      value?.toLowerCase().includes(filters.location.toLowerCase())
    )
  )
    return false;
  const range = discoveryDateRange(filters, now);
  if (range === undefined) return false;
  if (range) {
    const start = Date.parse(event.startDate),
      end = Math.max(start + 1, Date.parse(event.endDate));
    if (!(start < range.end && end > range.start)) return false;
  }
  if (filters.price === 'free' && !isKnownFreeEvent(event)) return false;
  if (
    filters.price === 'paid' &&
    !(event.ticketTiers || []).some(
      tier => Number.isFinite(tier.price) && tier.price > 0
    )
  )
    return false;
  return true;
}
