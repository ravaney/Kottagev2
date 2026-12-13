import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Drawer,
  MenuItem,
  Select,
  Skeleton,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  ArrowForward,
  CalendarMonthOutlined,
  Close,
  ExpandMore,
  MenuOutlined,
  PlaceOutlined,
  Search,
  TuneOutlined,
} from '@mui/icons-material';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isEventPublic, useEvents } from '../../hooks/eventHooks';
import {
  compareUpcomingEvents,
  datePresets,
  discoveryCategories,
  discoveryDateRange,
  emptyDiscoveryFilters,
  matchesDiscoveryFilters,
  readDiscoveryFilters,
} from './eventBrowse';
import type { DiscoveryFilters } from './eventBrowse';
import EventCard from './EventCard';
import { DatePresetField, EventDateFields } from './EventDiscoverySearch';
import { EventDestinations, EventRelatedStays } from './EventDiscoverySections';
import './EventsPage.css';
import { BuzzDiscussionContext, IslandBuzzDock } from './IslandBuzz';
import { EventSelectionContext } from './EventSelectionContext';
import EventDetailPage from './EventDetailPage';
import {
  EventsDiscoveryRail,
  FeaturedEventCarousel,
  ExploreByVibe,
} from './EventsWorkspaceParts';
import './EventsWorkspace.css';

const pageSize = 8;

export default function EventsPage() {
  const {
    data: events = [],
    isLoading,
    error,
    refetch,
  } = useEvents({ upcomingOnly: false });
  const [params, setParams] = useSearchParams();
  const { eventId: routeEventId } = useParams();
  const navigate = useNavigate();
  const filters = readDiscoveryFilters(params);
  const signature = params.toString();
  const [limit, setLimit] = useState(pageSize);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [navSection, setNavSection] = useState('');
  const centerRef = useRef<HTMLElement | null>(null);
  const [buzzEvent, setBuzzEvent] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(routeEventId || '');
  useEffect(() => {
    setSelectedEvent(routeEventId || '');
  }, [routeEventId]);
  const browsingPosition = useRef(0);
  const browsingFocus = useRef<HTMLElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);
  const openEvent = (id: string) => {
    if (!selectedEvent) {
      browsingPosition.current = centerRef.current?.scrollTop || 0;
      browsingFocus.current = document.activeElement as HTMLElement;
    }
    setSelectedEvent(id);
    if (routeEventId && routeEventId !== id)
      navigate(`/Events/${encodeURIComponent(id)}`);
    requestAnimationFrame(() => {
      if (centerRef.current) centerRef.current.scrollTop = 0;
      detailRef.current?.focus({ preventScroll: true });
    });
  };
  const closeEvent = () => {
    setSelectedEvent('');
    if (routeEventId) {
      const next = new URLSearchParams(params);
      next.delete('tab');
      next.delete('buzz');
      navigate({ pathname: '/Events', search: next.toString() });
    }
    requestAnimationFrame(() => {
      if (centerRef.current)
        centerRef.current.scrollTop = browsingPosition.current;
      browsingFocus.current?.focus({ preventScroll: true });
    });
  };
  const [buzzExpanded, setBuzzExpanded] = useState(() => {
    try {
      return localStorage.getItem('bk-buzz-redesign-expanded') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('bk-buzz-redesign-expanded', String(buzzExpanded));
    } catch {}
  }, [buzzExpanded]);
  useEffect(() => {
    if (params.get('buzz')) setBuzzExpanded(true);
  }, [params]);
  const resultsRef = useRef<HTMLElement | null>(null);
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const compactNav = useMediaQuery(
    '(min-width: 900px) and (max-width: 1439px)'
  );
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const now = Date.now();
  useEffect(() => setLimit(pageSize), [signature]);

  const update = (patch: Partial<DiscoveryFilters>) => {
    const next = { ...filters, ...patch };
    const search = new URLSearchParams(params);
    (Object.keys(emptyDiscoveryFilters) as (keyof DiscoveryFilters)[]).forEach(
      key => {
        search.delete(key);
        if ((key === 'from' || key === 'to') && next.date !== 'custom') return;
        if (next[key] && next[key] !== emptyDiscoveryFilters[key])
          search.set(key, next[key]);
      }
    );
    if (routeEventId)
      navigate({ pathname: '/Events', search: search.toString() });
    else setParams(search, { replace: true, preventScrollReset: true });
  };
  const reveal = () => {
    resultsRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
    resultsRef.current?.focus({ preventScroll: true });
  };
  const reset = () => update(emptyDiscoveryFilters);
  const upcoming = events
    .filter(
      event =>
        isEventPublic(event) &&
        Number.isFinite(Date.parse(event.startDate)) &&
        Date.parse(event.endDate) >= now
    )
    .sort(compareUpcomingEvents);
  const weekendFilters = { ...emptyDiscoveryFilters, date: 'weekend' };
  const weekend = upcoming
    .filter(event => matchesDiscoveryFilters(event, weekendFilters, now))
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) || compareUpcomingEvents(a, b)
    )
    .slice(0, 3);
  const weekendIds = new Set(weekend.map(event => event.id));
  const locations = Array.from(
    new Set(
      [
        ...upcoming.flatMap(event => [event.venue?.city, event.venue?.parish]),
        filters.location,
      ].filter((value): value is string => !!value)
    )
  ).sort();
  const hasFilters =
    !!filters.q ||
    !!filters.location ||
    filters.category !== 'all' ||
    filters.date !== 'any' ||
    filters.price !== 'any';
  const matched = upcoming
    .filter(event => matchesDiscoveryFilters(event, filters, now))
    .sort(
      (a, b) =>
        (filters.sort === 'featured'
          ? Number(b.featured) - Number(a.featured)
          : 0) || compareUpcomingEvents(a, b)
    );
  const otherEvents = matched.filter(event => !weekendIds.has(event.id));
  const allView = params.get('view') === 'all' || hasFilters;
  const featuredEvents = upcoming.filter(event => event.featured).slice(0, 5);
  const carouselEvents = featuredEvents.length
    ? featuredEvents
    : upcoming.slice(0, 1);
  const carouselIds = new Set(carouselEvents.map(event => event.id));
  const spotlightEvents = upcoming
    .filter(event => !carouselIds.has(event.id))
    .slice(0, 2);
  const excludesWeekend = !allView && !hasFilters && otherEvents.length >= 4;
  const results = excludesWeekend ? otherEvents : matched;
  const invalidDates =
    filters.date === 'custom' && discoveryDateRange(filters, now) === undefined;
  const applied = [
    ...(filters.q
      ? [{ label: `Search: ${filters.q}`, clear: () => update({ q: '' }) }]
      : []),
    ...(filters.location
      ? [{ label: filters.location, clear: () => update({ location: '' }) }]
      : []),
    ...(filters.category !== 'all'
      ? [
          {
            label: discoveryCategories.find(
              item => item.key === filters.category
            )!.label,
            clear: () => update({ category: 'all' }),
          },
        ]
      : []),
    ...(filters.date !== 'any'
      ? [
          {
            label:
              filters.date === 'custom'
                ? `${filters.from || 'Start'} - ${filters.to || 'End'}`
                : datePresets.find(item => item.key === filters.date)!.label,
            clear: () => update({ date: 'any', from: '', to: '' }),
          },
        ]
      : []),
    ...(filters.price !== 'any'
      ? [
          {
            label: filters.price === 'free' ? 'Free events' : 'Paid events',
            clear: () => update({ price: 'any' }),
          },
        ]
      : []),
  ];
  const refinements = (
    <>
      <DatePresetField filters={filters} update={update} />
      <TextField
        size="small"
        select
        fullWidth
        label="Entry"
        value={filters.price}
        onChange={event => update({ price: event.target.value })}
      >
        <MenuItem value="any">Any price</MenuItem>
        <MenuItem value="free">Free events</MenuItem>
        <MenuItem value="paid">Paid events</MenuItem>
      </TextField>
      <TextField
        size="small"
        select
        fullWidth
        label="Sort"
        value={filters.sort}
        onChange={event => update({ sort: event.target.value })}
      >
        <MenuItem value="soonest">Soonest first</MenuItem>
        <MenuItem value="featured">Featured first</MenuItem>
      </TextField>
      <EventDateFields filters={filters} update={update} prefix="Filter " />
    </>
  );

  const showAll = () => {
    const next = new URLSearchParams(params);
    next.set('view', 'all');
    if (routeEventId)
      navigate({ pathname: '/Events', search: next.toString() });
    else setParams(next, { preventScrollReset: true });
    setSelectedEvent('');
    requestAnimationFrame(reveal);
  };
  const showDiscover = () => {
    const next = new URLSearchParams(params);
    next.delete('view');
    (Object.keys(emptyDiscoveryFilters) as (keyof DiscoveryFilters)[]).forEach(
      key => next.delete(key)
    );
    if (routeEventId)
      navigate({ pathname: '/Events', search: next.toString() });
    else setParams(next, { preventScrollReset: true });
    setSelectedEvent('');
    if (centerRef.current) centerRef.current.scrollTop = 0;
  };
  const rail = (
    <EventsDiscoveryRail
      allView={allView}
      filters={filters}
      locations={locations}
      onDiscover={() => {
        showDiscover();
        setNavOpen(false);
      }}
      onAll={() => {
        showAll();
        setNavOpen(false);
      }}
      update={patch => {
        update(patch);
        setSelectedEvent('');
        setNavOpen(false);
        requestAnimationFrame(reveal);
      }}
      collapsed={navCollapsed}
      compact={compactNav && !navOpen}
      toggleCollapsed={() => {
        if (compactNav) {
          setNavCollapsed(false);
          setNavOpen(true);
        } else setNavCollapsed(!navCollapsed);
      }}
      section={navSection}
      setSection={setNavSection}
    />
  );
  return (
    <EventSelectionContext.Provider value={openEvent}>
      <BuzzDiscussionContext.Provider
        value={id => {
          setBuzzEvent(id);
          setBuzzExpanded(true);
        }}
      >
        <Box className="events-page ed-page" data-theme={theme.palette.mode}>
          <div
            className={`ed-discovery-workspace ew-shell ${buzzExpanded ? 'buzz-expanded' : ''}`}
            data-nav-collapsed={navCollapsed}
          >
            <aside className="ew-navigation">{rail}</aside>
            <main
              className={`ed-discovery-main ${selectedEvent ? 'ed-detail-active' : ''}`}
              ref={centerRef}
            >
              {selectedEvent && (
                <section
                  className="ed-inline-event"
                  ref={detailRef}
                  tabIndex={-1}
                  aria-label="Event details"
                >
                  <EventDetailPage
                    key={selectedEvent}
                    embeddedEventId={selectedEvent}
                    canonicalRoute={!!routeEventId}
                    onBack={closeEvent}
                  />
                </section>
              )}
              <div hidden={!!selectedEvent}>
                <header
                  className={
                    allView
                      ? 'ew-discovery-header ew-results-header'
                      : 'ew-discovery-header'
                  }
                >
                  <div className="ew-mobile-nav">
                    <Button
                      size="small"
                      startIcon={<MenuOutlined />}
                      onClick={() => {
                        setNavCollapsed(false);
                        setNavOpen(true);
                      }}
                    >
                      Discover events
                    </Button>
                  </div>
                  {allView ? (
                    <h1 className="ew-results-title">Upcoming events</h1>
                  ) : (
                    <div className="ew-hero-row">
                      <h1 className="ew-hero-title">
                        Discover the Best Events <br />
                        <span className="ew-hero-accent">
                          Across Jamaica.
                          <svg
                            className="ew-hero-stroke"
                            viewBox="0 0 300 16"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                          >
                            <path d="M3 11c52-7 104-9 156-6 44 2 88 5 138 1" />
                          </svg>
                        </span>
                      </h1>
                      <p className="ew-supporting">
                        Music, food, culture, wellness and more &mdash; find
                        events, experiences and happenings islandwide.
                      </p>
                    </div>
                  )}
                  <form
                    className="ew-search-bar"
                    aria-label="Event discovery search"
                    onSubmit={e => {
                      e.preventDefault();
                      showAll();
                    }}
                  >
                    <div className="ew-search-query">
                      <Search fontSize="small" />
                      <input
                        type="text"
                        aria-label="Search events"
                        placeholder="Search events, venues or artists..."
                        value={filters.q}
                        onChange={e => update({ q: e.target.value })}
                      />
                    </div>
                    <span className="ew-search-divider" aria-hidden="true" />
                    <div className="ew-search-field">
                      <CalendarMonthOutlined fontSize="small" />
                      <Select
                        variant="standard"
                        disableUnderline
                        value={filters.date}
                        onChange={e => update({ date: e.target.value })}
                        inputProps={{ 'aria-label': 'Filter by date' }}
                        IconComponent={ExpandMore}
                        className="ew-search-select"
                      >
                        {datePresets.map(preset => (
                          <MenuItem key={preset.key} value={preset.key}>
                            {preset.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </div>
                    <span className="ew-search-divider" aria-hidden="true" />
                    <div className="ew-search-field">
                      <PlaceOutlined fontSize="small" />
                      <Select
                        variant="standard"
                        disableUnderline
                        displayEmpty
                        value={filters.location}
                        onChange={e => update({ location: e.target.value })}
                        inputProps={{ 'aria-label': 'Filter by destination' }}
                        IconComponent={ExpandMore}
                        className="ew-search-select"
                      >
                        <MenuItem value="">Anywhere in Jamaica</MenuItem>
                        {locations.map(location => (
                          <MenuItem key={location} value={location}>
                            {location}
                          </MenuItem>
                        ))}
                      </Select>
                    </div>
                    <Button
                      type="submit"
                      variant="contained"
                      endIcon={<ArrowForward />}
                      className="ew-search-submit"
                    >
                      Find Events
                    </Button>
                  </form>
                </header>
                <div hidden={allView}>
                  {isLoading ? (
                    <Skeleton variant="rounded" height={380} />
                  ) : (
                    <FeaturedEventCarousel
                      events={carouselEvents}
                      secondaryEvents={spotlightEvents}
                      onOpen={openEvent}
                    />
                  )}
                  <ExploreByVibe
                    selected={filters.category}
                    onSelect={category => {
                      update({ category });
                      requestAnimationFrame(reveal);
                    }}
                    onViewAll={() => {
                      setNavCollapsed(false);
                      setNavSection('vibe');
                      if (mobile) setNavOpen(true);
                    }}
                  />
                  {(isLoading || error || weekend.length > 0) && (
                    <Box
                      component="section"
                      className="ed-section ed-weekend"
                      aria-labelledby="weekend-events-heading"
                    >
                      <Container maxWidth="xl">
                        <div className="events-content-width">
                          <div className="ed-section-heading">
                            <div>
                              <Typography
                                component="h2"
                                id="weekend-events-heading"
                              >
                                Happening this weekend
                              </Typography>
                            </div>
                            <Button
                              endIcon={<ArrowForward />}
                              onClick={() => {
                                update(weekendFilters);
                                reveal();
                              }}
                            >
                              View all weekend events
                            </Button>
                          </div>
                          {isLoading ? (
                            <div className="ed-weekend-grid">
                              {[0, 1, 2].map(key => (
                                <Skeleton
                                  key={key}
                                  variant="rounded"
                                  height={390}
                                />
                              ))}
                            </div>
                          ) : error ? (
                            <Typography color="text.secondary">
                              Weekend events are temporarily unavailable. Please
                              retry the event feed below.
                            </Typography>
                          ) : (
                            <div className="ed-weekend-grid">
                              {weekend.map(event => (
                                <EventCard
                                  key={event.id}
                                  event={event}
                                  size="featured"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </Container>
                    </Box>
                  )}
                  <EventDestinations update={update} reveal={reveal} />
                </div>

                <Box
                  component="section"
                  ref={resultsRef}
                  id="event-list"
                  tabIndex={-1}
                  className="ed-section ed-upcoming"
                  aria-label="Upcoming events"
                >
                  <Container maxWidth="xl">
                    <div className="events-content-width">
                      <div className="ew-results-meta">
                        {!allView && (
                          <Typography component="h2">
                            Upcoming events
                          </Typography>
                        )}
                        {!isLoading && !error && (
                          <span role="status">
                            {results.length}{' '}
                            {results.length === 1 ? 'event' : 'events'}
                          </span>
                        )}
                        <Button
                          size="small"
                          startIcon={<TuneOutlined />}
                          onClick={() => setDrawerOpen(true)}
                        >
                          Filters
                        </Button>
                        {hasFilters && (
                          <Button size="small" onClick={reset}>
                            Clear filters
                          </Button>
                        )}
                      </div>
                      {allView && (
                        <div className="ew-results-vibes">
                          <ExploreByVibe
                            compact
                            selected={filters.category}
                            onSelect={category =>
                              update({
                                category:
                                  filters.category === category
                                    ? 'all'
                                    : category,
                              })
                            }
                          />
                        </div>
                      )}
                      {invalidDates ? (
                        <Alert severity="info">
                          Choose a valid start and end date to search this
                          range.
                        </Alert>
                      ) : isLoading ? (
                        <div
                          className="events-card-grid"
                          aria-label="Loading upcoming events"
                        >
                          {Array.from({ length: pageSize }, (_, key) => (
                            <Skeleton
                              key={key}
                              variant="rounded"
                              height={345}
                            />
                          ))}
                        </div>
                      ) : error ? (
                        <Alert
                          severity="warning"
                          action={
                            <Button
                              color="inherit"
                              onClick={() => void refetch()}
                            >
                              Retry
                            </Button>
                          }
                        >
                          We could not load events right now. Please try again.
                        </Alert>
                      ) : !results.length ? (
                        <div className="events-empty-state">
                          <TuneOutlined />
                          <h3>
                            {hasFilters
                              ? 'No events found for these filters.'
                              : 'Your next island moment is on its way.'}
                          </h3>
                          <p>
                            {hasFilters
                              ? 'Try another date, destination, or category.'
                              : 'Check back for upcoming events or explore Jamaica while you plan.'}
                          </p>
                          <Button variant="outlined" onClick={reset}>
                            {hasFilters
                              ? 'Clear filters'
                              : 'Reset discovery filters'}
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="events-card-grid">
                            {results.slice(0, limit).map(event => (
                              <EventCard key={event.id} event={event} />
                            ))}
                          </div>
                          {limit < results.length && (
                            <div className="ed-load-more">
                              <span>
                                Showing {Math.min(limit, results.length)} of{' '}
                                {results.length} events
                              </span>
                              <Button
                                variant="outlined"
                                onClick={() =>
                                  setLimit(count => count + pageSize)
                                }
                              >
                                Load more events
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </Container>
                </Box>
                <EventRelatedStays location={filters.location} />
              </div>
            </main>
            <IslandBuzzDock
              detailEventId={selectedEvent}
              events={events.filter(isEventPublic)}
              matchedIds={matched.map(event => event.id)}
              defaultIslandWide
              contextual={hasFilters}
              scopeLabel={
                filters.location ||
                (filters.category !== 'all'
                  ? discoveryCategories.find(
                      item => item.key === filters.category
                    )!.label
                  : 'Your discovery filters')
              }
              eventId={buzzEvent}
              setEventId={setBuzzEvent}
              expanded={buzzExpanded}
              setExpanded={setBuzzExpanded}
            />
          </div>
          <Drawer
            anchor="left"
            open={navOpen}
            onClose={() => setNavOpen(false)}
            slotProps={{
              paper: {
                sx: { width: 270 },
                role: 'dialog',
                'aria-label': 'Event discovery navigation',
              },
            }}
          >
            <Button startIcon={<Close />} onClick={() => setNavOpen(false)}>
              Close navigation
            </Button>
            {navOpen ? rail : null}
          </Drawer>
          <Drawer
            anchor="right"
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            slotProps={{
              paper: {
                sx: { width: { xs: '100%', sm: 380 }, maxWidth: '100%' },
                role: 'dialog',
                'aria-modal': true,
                'aria-labelledby': 'event-filters-title',
              },
            }}
          >
            <div className="ed-filter-drawer">
              <div>
                <Typography
                  component="h2"
                  id="event-filters-title"
                  variant="h6"
                >
                  Event filters
                </Typography>
                <Button
                  aria-label="Close event filters"
                  onClick={() => setDrawerOpen(false)}
                >
                  <Close />
                </Button>
              </div>
              <TextField
                size="small"
                fullWidth
                select
                label="Destination"
                value={filters.location}
                onChange={event => update({ location: event.target.value })}
              >
                <MenuItem value="">Anywhere in Jamaica</MenuItem>
                {locations.map(location => (
                  <MenuItem key={location} value={location}>
                    {location}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                fullWidth
                select
                label="Category"
                value={filters.category}
                onChange={e => update({ category: e.target.value })}
              >
                {discoveryCategories.map(category => (
                  <MenuItem key={category.key} value={category.key}>
                    {category.label}
                  </MenuItem>
                ))}
              </TextField>
              {applied.length > 0 && (
                <div className="ed-applied-filters">
                  {applied.map(item => (
                    <Chip
                      key={item.label}
                      size="small"
                      label={item.label}
                      onDelete={item.clear}
                    />
                  ))}
                </div>
              )}
              {refinements}
              <Button
                variant="contained"
                onClick={() => {
                  setDrawerOpen(false);
                  reveal();
                }}
              >
                Show results
              </Button>
              <Button onClick={reset}>Clear filters</Button>
            </div>
          </Drawer>
        </Box>
      </BuzzDiscussionContext.Provider>
    </EventSelectionContext.Provider>
  );
}
