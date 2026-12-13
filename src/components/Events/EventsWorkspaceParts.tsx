import { useEffect, useState } from 'react';
import { Button, IconButton, Tooltip, useTheme } from '@mui/material';
import {
  ArrowBack,
  ArrowForward,
  ChevronRight,
  ExpandMore,
  Favorite,
  FavoriteBorder,
  HomeOutlined,
  EventAvailableOutlined,
  LocationOnOutlined,
  AutoAwesomeOutlined,
  ConfirmationNumberOutlined,
  MenuOpenOutlined,
} from '@mui/icons-material';
import { Link } from 'react-router-dom';
import type { EventRecord } from '../../hooks/eventHooks';
import { isEventClosedForGuestActions } from '../../hooks/eventHooks';
import {
  discoveryCategories,
  formatEventDay,
  formatEventRange,
} from './eventBrowse';
import type { DiscoveryFilters } from './eventBrowse';
import {
  CalendarEventIcon,
  MusicIcon,
  PartyIcon,
  FoodDrinkIcon,
  CultureIcon,
  WellnessIcon,
  FamilyIcon,
} from '../../icons/travel-icons/src';

export function EventsDiscoveryRail({
  allView,
  filters,
  locations,
  onDiscover,
  onAll,
  update,
  collapsed,
  toggleCollapsed,
  section,
  setSection,
  compact = false,
}: {
  allView: boolean;
  filters: DiscoveryFilters;
  locations: string[];
  onDiscover: () => void;
  onAll: () => void;
  update: (patch: Partial<DiscoveryFilters>) => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
  section: string;
  setSection: (value: string) => void;
  compact?: boolean;
}) {
  const theme = useTheme();
  const accent = theme.palette.mode === 'dark' ? '#74d6e2' : '#007d95';
  const expand = (value: string) => {
    if (collapsed) toggleCollapsed();
    setSection(section === value ? '' : value);
  };
  return (
    <nav
      className="ew-rail"
      aria-label="Event discovery navigation"
      data-collapsed={collapsed}
    >
      <header>
        <CalendarEventIcon size={36} color={accent} />
        <div>
          <h2>Events</h2>
          <p>What's happening in Jamaica</p>
        </div>
      </header>
      <div className="ew-rail-links">
        <Tooltip title={collapsed ? 'Discover' : ''} placement="right">
          <button
            aria-label="Discover"
            aria-current={!allView ? 'page' : undefined}
            onClick={onDiscover}
          >
            <HomeOutlined />
            <span>Discover</span>
          </button>
        </Tooltip>
        <Tooltip title={collapsed ? 'All Events' : ''} placement="right">
          <button
            aria-label="All Events"
            aria-current={
              allView && !filters.location && filters.category === 'all'
                ? 'page'
                : undefined
            }
            onClick={onAll}
          >
            <EventAvailableOutlined />
            <span>All Events</span>
          </button>
        </Tooltip>
        <Tooltip title={collapsed ? 'By Destination' : ''} placement="right">
          <button
            aria-label="By Destination"
            aria-current={filters.location ? 'page' : undefined}
            aria-expanded={section === 'destination'}
            onClick={() => expand('destination')}
          >
            <LocationOnOutlined />
            <span>By Destination</span>
            <ExpandMore className="ew-rail-chevron" />
          </button>
        </Tooltip>
        {section === 'destination' && !collapsed && (
          <div className="ew-rail-subnav">
            {locations.map(location => (
              <button
                key={location}
                aria-pressed={filters.location === location}
                onClick={() => update({ location })}
              >
                {location}
              </button>
            ))}
          </div>
        )}
        <Tooltip title={collapsed ? 'By Vibe' : ''} placement="right">
          <button
            aria-label="By Vibe"
            aria-current={filters.category !== 'all' ? 'page' : undefined}
            aria-expanded={section === 'vibe'}
            onClick={() => expand('vibe')}
          >
            <AutoAwesomeOutlined />
            <span>By Vibe</span>
            <ExpandMore className="ew-rail-chevron" />
          </button>
        </Tooltip>
        {section === 'vibe' && !collapsed && (
          <div className="ew-rail-subnav">
            {discoveryCategories.map(category => (
              <button
                key={category.key}
                aria-pressed={filters.category === category.key}
                onClick={() => update({ category: category.key })}
              >
                {category.label}
              </button>
            ))}
          </div>
        )}
        <Tooltip title={collapsed ? 'Tickets & perks' : ''} placement="right">
          <Link to="/MyAccount/TicketsAndPerks" aria-label="Tickets and perks">
            <ConfirmationNumberOutlined />
            <span>Tickets &amp; perks</span>
          </Link>
        </Tooltip>
      </div>
      <div className="ew-rail-bottom">
        <button
          aria-label={
            compact
              ? 'Open event navigation'
              : collapsed
                ? 'Expand event navigation'
                : 'Collapse event navigation'
          }
          onClick={toggleCollapsed}
        >
          <MenuOpenOutlined />
          <span>Collapse navigation</span>
        </button>
        <p>
          Good plans. Great company.
          <br />
          One unforgettable island.
        </p>
      </div>
    </nav>
  );
}

const SAVED_EVENTS_KEY = 'bk-saved-events';
const categoryLabels: Record<string, string> = {
  music: 'Music',
  nightlife: 'Nightlife',
  food: 'Food & Drink',
  culture: 'Culture',
  wellness: 'Wellness',
  family: 'Community',
  business: 'Business',
};

function useSavedEvents() {
  const [ids, setIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_EVENTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  });
  const toggle = (id: string) =>
    setIds(previous => {
      const next = previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id];
      try {
        window.localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(next));
      } catch {
        /* storage can be unavailable */
      }
      return next;
    });
  return { has: (id: string) => ids.includes(id), toggle };
}

function categoryKey(category: string) {
  return discoveryCategories.find(
    item => item.key !== 'all' && item.matches.test(category || '')
  )?.key;
}

function CategoryIcon({
  category,
  size = 12,
}: {
  category: string;
  size?: number;
}) {
  switch (categoryKey(category)) {
    case 'music':
      return <MusicIcon size={size} color="#143345" />;
    case 'nightlife':
      return <PartyIcon size={size} color="#143345" />;
    case 'food':
      return <FoodDrinkIcon size={size} color="#143345" />;
    case 'culture':
      return <CultureIcon size={size} color="#143345" />;
    case 'wellness':
      return <WellnessIcon size={size} color="#143345" />;
    case 'family':
      return <FamilyIcon size={size} color="#143345" />;
    default:
      return <CalendarEventIcon size={size} color="#143345" />;
  }
}

export function FeaturedEventCarousel({
  events,
  secondaryEvents = [],
  onOpen,
}: {
  events: EventRecord[];
  secondaryEvents?: EventRecord[];
  onOpen: (id: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const saved = useSavedEvents();
  const signature = events.map(event => event.id).join(',');
  useEffect(() => {
    setIndex(0);
  }, [signature]);
  useEffect(() => {
    setFailed(false);
    setPortrait(false);
  }, [index, signature]);
  if (!events.length) return null;
  const event = events[index % events.length];
  const move = (direction: number) =>
    setIndex(value => (value + direction + events.length) % events.length);
  const tickets =
    !event.ticketUrl &&
    !isEventClosedForGuestActions(event) &&
    event.ticketTiers.some(tier => tier.remaining > 0);
  const isSaved = saved.has(event.id);
  return (
    <section
      className={`ew-featured${secondaryEvents.length ? '' : ' ew-featured-solo'}`}
      aria-label="Featured event carousel"
      aria-roledescription="carousel"
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          move(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <article className="ew-featured-main">
        {event.image && !failed ? (
          <img
            className="ew-featured-image"
            src={event.image}
            alt=""
            data-portrait={portrait}
            onError={() => setFailed(true)}
            onLoad={e =>
              setPortrait(
                e.currentTarget.naturalHeight > e.currentTarget.naturalWidth
              )
            }
          />
        ) : (
          <div className="ew-featured-fallback">
            <CalendarEventIcon size={100} color="#78c7ce" />
          </div>
        )}
        <div className="ew-featured-shade" />
        <div className="ew-featured-copy" aria-live="polite">
          <span className="ew-featured-label">
            {event.featured ? '★ FEATURED EVENT' : 'UP NEXT ON THE ISLAND'}
          </span>
          <h2>{event.title}</h2>
          {event.summary && (
            <p className="ew-featured-summary">{event.summary}</p>
          )}
          <div className="ew-featured-meta">
            <span>
              <EventAvailableOutlined />
              {formatEventRange(event.startDate, event.endDate)}
            </span>
            <span>
              <LocationOnOutlined />
              {event.venue.name || event.venue.city || 'Jamaica'}
            </span>
          </div>
          <div className="ew-featured-actions">
            <Button
              variant="contained"
              endIcon={<ArrowForward />}
              onClick={() => onOpen(event.id)}
            >
              {tickets ? 'Get Tickets' : 'View Event'}
            </Button>
            <IconButton
              className="ew-save-button"
              aria-label={
                isSaved
                  ? `Remove ${event.title} from saved events`
                  : `Save ${event.title}`
              }
              aria-pressed={isSaved}
              onClick={() => saved.toggle(event.id)}
            >
              {isSaved ? <Favorite /> : <FavoriteBorder />}
            </IconButton>
          </div>
        </div>
        {events.length > 1 && (
          <>
            <IconButton
              className="ew-carousel-prev"
              aria-label="Previous featured event"
              onClick={() => move(-1)}
            >
              <ArrowBack />
            </IconButton>
            <IconButton
              className="ew-carousel-next"
              aria-label="Next featured event"
              onClick={() => move(1)}
            >
              <ArrowForward />
            </IconButton>
            <div className="ew-carousel-dots">
              {events.map((item, i) => (
                <button
                  key={item.id}
                  aria-label={`Show featured event ${i + 1}`}
                  aria-pressed={index === i}
                  onClick={() => setIndex(i)}
                />
              ))}
            </div>
          </>
        )}
      </article>
      {secondaryEvents.length > 0 && (
        <div className="ew-featured-side">
          {secondaryEvents.map(item => {
            const key = categoryKey(item.category);
            const label = key ? categoryLabels[key] : item.category || 'Event';
            return (
              <article className="ew-featured-card" key={item.id}>
                {item.image ? (
                  <img src={item.image} alt="" loading="lazy" />
                ) : (
                  <div className="ew-featured-fallback ew-featured-card-fallback">
                    <CalendarEventIcon size={64} color="#78c7ce" />
                  </div>
                )}
                <div className="ew-featured-card-body">
                  <span className="ew-featured-card-badge">
                    <CategoryIcon category={item.category} />
                    {label}
                  </span>
                  <h3>{item.title}</h3>
                  <div className="ew-featured-card-meta">
                    <span>
                      <EventAvailableOutlined />
                      {formatEventDay(item.startDate)}
                    </span>
                    <span>
                      <LocationOnOutlined />
                      {item.venue.city || item.venue.name || 'Jamaica'}
                    </span>
                  </div>
                </div>
                <span className="ew-featured-card-arrow" aria-hidden="true">
                  <ArrowForward fontSize="small" />
                </span>
                <button
                  type="button"
                  className="ew-featured-card-hit"
                  aria-label={`View ${item.title}`}
                  onClick={() => onOpen(item.id)}
                />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

const vibes = [
  { key: 'music', label: 'Music', Icon: MusicIcon },
  { key: 'nightlife', label: 'Parties', Icon: PartyIcon },
  { key: 'food', label: 'Food & Drink', Icon: FoodDrinkIcon },
  { key: 'culture', label: 'Culture', Icon: CultureIcon },
  { key: 'wellness', label: 'Wellness', Icon: WellnessIcon },
  { key: 'family', label: 'Community', Icon: FamilyIcon },
];
export function ExploreByVibe({
  selected,
  onSelect,
  onViewAll,
  compact = false,
}: {
  compact?: boolean;
  selected: string;
  onSelect: (key: string) => void;
  onViewAll?: () => void;
}) {
  const theme = useTheme();
  const tiles = compact
    ? [
        ...vibes,
        { key: 'business', label: 'Business', Icon: CalendarEventIcon },
      ]
    : vibes;
  return (
    <section className="ew-vibes" aria-label="Event vibes">
      {!compact && (
        <div className="ew-section-title">
          <h2 id="ew-vibes-heading">Explore by Vibe</h2>
          <Button size="small" endIcon={<ChevronRight />} onClick={onViewAll}>
            View all vibes
          </Button>
        </div>
      )}
      <div
        className="ew-vibe-grid"
        role="group"
        aria-label="Browse event categories"
      >
        {tiles.map(({ key, label, Icon }) => (
          <button
            key={key}
            aria-pressed={selected === key}
            onClick={() => onSelect(key)}
          >
            <Icon
              size={32}
              color={theme.palette.mode === 'dark' ? '#74d6e2' : '#007d95'}
            />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
