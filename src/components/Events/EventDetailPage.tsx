import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Skeleton,
  useTheme,
} from '@mui/material';
import {
  ArrowBack,
  CalendarMonthOutlined,
  LocationOnOutlined,
  CheckCircleOutline,
  ConfirmationNumberOutlined,
  OpenInNew,
  Close,
  InfoOutlined,
} from '@mui/icons-material';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  getEventClosedActionMessage,
  getEventImageUrls,
  getEventLocationLabel,
  getEventPrimaryImage,
  getEventStatusLabel,
  isEventClosedForGuestActions,
  useEventById,
} from '../../hooks/eventHooks';
import { applyDocumentMeta } from '../../utils/documentMeta';
import { eventListingPrice, formatEventStart } from './eventBrowse';
import EventActionBar from './EventActionBar';
import EventVenueMap from './EventVenueMap';
import { EventCommunity, EventParticipation } from './IslandBuzz';
import { CalendarEventIcon } from '../../icons/travel-icons/src';
import './EventDetailPage.css';
import './EventDetailHub.css';

export default function EventDetailPage({
  embeddedEventId,
  onBack,
  canonicalRoute = false,
}: {
  embeddedEventId?: string;
  onBack?: () => void;
  canonicalRoute?: boolean;
} = {}) {
  const theme = useTheme();
  const { eventId: routeId } = useParams();
  const eventId = embeddedEventId || routeId;
  const { data: event, isLoading, error, refetch } = useEventById(eventId);
  const [search, setSearch] = useSearchParams();
  const [localTab, setLocalTab] = useState('overview');
  const images = useMemo(
    () => (event ? getEventImageUrls(event) : []),
    [event]
  );
  const tabs = ['overview', 'updates', ...(images.length ? ['photos'] : [])];
  const requestedTab =
    embeddedEventId && !canonicalRoute
      ? localTab
      : search.get('tab') || 'overview';
  const tab = tabs.includes(requestedTab) ? requestedTab : 'overview';
  const [imageIndex, setImageIndex] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const [poster, setPoster] = useState(false);
  const [calendarTarget, setCalendarTarget] = useState<HTMLDivElement | null>(
    null
  );
  const [ticketDetails, setTicketDetails] = useState(false);
  const [viewer, setViewer] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const tabButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    setImageIndex(0);
    setImageFailed(false);
    setPoster(false);
    setLocalTab('overview');
    setViewer(false);
    setTicketDetails(false);
  }, [eventId]);
  useEffect(() => {
    if ((embeddedEventId && !canonicalRoute) || isLoading) return;
    applyDocumentMeta({
      title: event
        ? `${event.title} | Events | Blu Kottage`
        : 'Event not found | Blu Kottage',
      description:
        event?.summary || 'Discover events and experiences across Jamaica.',
    });
  }, [embeddedEventId, canonicalRoute, isLoading, event]);
  const back = (
    <Button
      component={Link}
      to="/Events"
      startIcon={<ArrowBack />}
      className="ev-back"
      onClick={e => {
        if (onBack) {
          e.preventDefault();
          onBack();
        }
      }}
    >
      Back to Events
    </Button>
  );
  const selectTab = (value: string) => {
    if (embeddedEventId && !canonicalRoute) {
      setLocalTab(value);
      return;
    }
    const next = new URLSearchParams(search);
    next.set('tab', value);
    next.delete('buzz');
    setSearch(next, { preventScrollReset: true });
  };
  const share = async () => {
    const url = `${window.location.origin}/Events/${encodeURIComponent(eventId || '')}`;
    try {
      if (navigator.share) await navigator.share({ title: event?.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMessage('Event link copied.');
      }
    } catch (failure) {
      if ((failure as Error).name !== 'AbortError')
        setShareMessage('Could not share this event. Please try again.');
    }
  };
  if (isLoading)
    return (
      <Box className="ev-detail">
        <div className="ev-detail-inner">
          {back}
          <div role="status" aria-label="Loading event details">
            <Skeleton variant="rounded" height={300} />
            <Skeleton width="75%" height={60} />
            <Skeleton height={100} />
          </div>
        </div>
      </Box>
    );
  if (!event)
    return (
      <Box className="ev-detail">
        <div className="ev-detail-inner">
          {back}
          {error ? (
            <Alert
              severity="warning"
              action={<Button onClick={() => void refetch()}>Retry</Button>}
            >
              Event details could not be loaded.
            </Alert>
          ) : (
            <div className="ev-not-found">
              <CalendarEventIcon size={48} color="#007ba7" />
              <h1>This event is unavailable</h1>
              <p>It may have been removed or is not currently published.</p>
            </div>
          )}
        </div>
      </Box>
    );
  const closed = isEventClosedForGuestActions(event);
  const ended = Date.parse(event.endDate) < Date.now();
  const image = images[imageIndex] || getEventPrimaryImage(event);
  return (
    <Box
      ref={rootRef}
      className={`ev-detail ev-hub ${embeddedEventId ? 'ev-detail-embedded' : ''}`}
      data-theme={theme.palette.mode}
    >
      <div className="ev-detail-inner ev-detail-scroll">
        {shareMessage && (
          <Alert
            severity="info"
            onClose={() => setShareMessage('')}
            sx={{ mb: 2 }}
          >
            {shareMessage}
          </Alert>
        )}
        <header className="ev-hub-header">
          <div className="ev-cover-back">{back}</div>
          <div className="ev-hub-cover" data-poster={poster}>
            {image && !imageFailed ? (
              <>
                <img
                  className="ev-cover-backdrop"
                  src={image}
                  alt=""
                  aria-hidden="true"
                />
                <img
                  className="ev-cover-image"
                  src={image}
                  alt={event.title}
                  onError={() => setImageFailed(true)}
                  onLoad={e =>
                    setPoster(
                      e.currentTarget.naturalHeight >=
                        e.currentTarget.naturalWidth * 0.95
                    )
                  }
                />
              </>
            ) : (
              <div className="ev-artwork-fallback">
                <CalendarEventIcon size={74} color="#007ba7" />
                <span>Your next island moment</span>
              </div>
            )}
            <div className="ev-cover-shade" aria-hidden="true" />
            <div className="ev-cover-caption">
              <div className="ev-kickers">
                <Chip size="small" label={event.category} />
                {event.venue.city && <span>{event.venue.city}</span>}
                {(closed || event.status !== 'published') && (
                  <Chip
                    size="small"
                    label={
                      ended ? 'Past event' : getEventStatusLabel(event.status)
                    }
                  />
                )}
              </div>
              <h1>{event.title}</h1>
              {event.summary && <p>{event.summary}</p>}
              <div className="ev-cover-facts">
                <span>
                  <CalendarMonthOutlined />
                  {formatEventStart(event.startDate)}
                </span>
                <span>
                  <LocationOnOutlined />
                  {event.venue.name || 'Venue to be announced'}
                  <small>{getEventLocationLabel(event) || 'Jamaica'}</small>
                </span>
              </div>
            </div>
          </div>
        </header>
        <div className="ev-social-row">
          <div className="ev-host-social">
            <div className="ev-host">
              <span>{(event.organizer || 'O').charAt(0)}</span>
              <div>
                <strong>
                  {event.organizer || 'Organizer to be announced'}
                </strong>
                <small>Event organizer</small>
              </div>
            </div>
          </div>
          <EventParticipation
            eventId={event.id}
            onInvite={() => void share()}
          />
          <div className="ev-calendar-action" ref={setCalendarTarget} />
        </div>
        <nav
          className="ev-tabs ev-hub-tabs"
          role="tablist"
          aria-label="Event information"
          onKeyDown={e => {
            const index = tabs.indexOf(tab);
            const next =
              e.key === 'ArrowRight'
                ? (index + 1) % tabs.length
                : e.key === 'ArrowLeft'
                  ? (index + tabs.length - 1) % tabs.length
                  : e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? tabs.length - 1
                      : -1;
            if (next >= 0) {
              e.preventDefault();
              selectTab(tabs[next]);
              tabButtons.current[tabs[next]]?.focus();
            }
          }}
        >
          {tabs.map(value => (
            <button
              key={value}
              ref={node => {
                tabButtons.current[value] = node;
              }}
              role="tab"
              id={`event-tab-${value}`}
              aria-controls="event-tab-content"
              aria-selected={tab === value}
              tabIndex={tab === value ? 0 : -1}
              onClick={() => selectTab(value)}
            >
              {value.charAt(0).toUpperCase() + value.slice(1)}
            </button>
          ))}
        </nav>
        <div
          className="ev-hub-content"
          id="event-tab-content"
          role="tabpanel"
          aria-labelledby={`event-tab-${tab}`}
          tabIndex={0}
        >
          {tab === 'overview' ? (
            <div className="ev-overview">
              {closed && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  {getEventClosedActionMessage(event)}
                </Alert>
              )}
              <div className="ev-editorial-main">
                <section>
                  <h2>About this event</h2>
                  <p className="ev-description">
                    {event.description ||
                      event.summary ||
                      'More details will be shared by the organizer.'}
                  </p>
                </section>
                {!!event.perks.length && (
                  <section>
                    <h2>What to expect</h2>
                    <ul className="ev-perks">
                      {event.perks.map(perk => (
                        <li key={perk}>
                          <CheckCircleOutline />
                          {perk}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {!!event.lineup.length && (
                  <section>
                    <h2>The lineup</h2>
                    <div className="ev-lineup">
                      {event.lineup.map((name, index) => (
                        <div key={`${name}-${index}`}>
                          <span>{String(index + 1).padStart(2, '0')}</span>
                          <strong>{name}</strong>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {(!!event.schedule?.length || !!event.included?.length) && (
                  <section className="ev-program">
                    <h2>Event schedule &amp; what's included</h2>
                    <div className="ev-program-grid">
                      {!!event.schedule?.length && (
                        <ol className="ev-schedule">
                          {event.schedule.map((item, index) => (
                            <li key={index}>
                              <time dateTime={item.startsAt}>
                                {new Intl.DateTimeFormat('en-JM', {
                                  timeZone: 'America/Jamaica',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                }).format(new Date(item.startsAt))}
                              </time>
                              <div>
                                <strong>{item.title}</strong>
                                <p>{item.description}</p>
                              </div>
                            </li>
                          ))}
                        </ol>
                      )}
                      {!!event.included?.length && (
                        <div className="ev-included">
                          <h3>What's included</h3>
                          <ul>
                            {event.included.map(item => (
                              <li key={item}>
                                <CheckCircleOutline />
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </section>
                )}
              </div>
              <aside className="ev-event-information">
                <section className="ev-venue-section">
                  <h2>Getting here / Venue</h2>
                  <div className="ev-venue-columns">
                    <EventVenueMap venue={event.venue} />
                    <div className="ev-venue-card">
                      <LocationOnOutlined />
                      <div>
                        <strong>
                          {event.venue.name || 'Venue to be announced'}
                        </strong>
                        <p>
                          {[event.venue.address, getEventLocationLabel(event)]
                            .filter(Boolean)
                            .join(', ') || 'Location details coming soon.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
                {event.website && (
                  <section>
                    <h2>From the organizer</h2>
                    <p className="ev-description">
                      Find the latest official information from{' '}
                      {event.organizer || 'the event team'}.
                    </p>
                    <Button
                      size="small"
                      href={event.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      endIcon={<OpenInNew />}
                    >
                      Event website
                    </Button>
                  </section>
                )}
                {!!event.helpfulDetails?.length && (
                  <section className="ev-helpful-details">
                    <h2>Helpful details</h2>
                    <dl>
                      {event.helpfulDetails.map(item => (
                        <div key={item.label}>
                          <dt>{item.label}</dt>
                          <dd>{item.text}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
                <section className="ev-helpful-details">
                  <h2>Event details</h2>
                  <dl>
                    <div>
                      <dt>Starts</dt>
                      <dd>{formatEventStart(event.startDate)}</dd>
                    </div>
                    <div>
                      <dt>Ends</dt>
                      <dd>{formatEventStart(event.endDate)}</dd>
                    </div>
                    <div>
                      <dt>Timezone</dt>
                      <dd>Jamaica time</dd>
                    </div>
                  </dl>
                </section>
              </aside>
              {!!event.tags.length && (
                <div className="ev-tags">
                  {event.tags.map(tag => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              )}
              {images.length > 1 && (
                <div className="ev-overview-gallery">
                  {images.slice(0, 3).map((url, index) => (
                    <button
                      key={url + index}
                      aria-label={`Open event artwork ${index + 1}`}
                      onClick={() => {
                        setImageIndex(index);
                        setImageFailed(false);
                        setViewer(true);
                      }}
                    >
                      <img src={url} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'photos' ? (
            <section className="ev-photos">
              <h2>Event artwork</h2>
              <p>
                Images provided with this event. Community uploads are not
                available yet.
              </p>
              <div className="ev-photo-grid">
                {images.map((url, index) => (
                  <button
                    key={`${url}-${index}`}
                    aria-label={`View photo ${index + 1}`}
                    onClick={() => {
                      setImageIndex(index);
                      setImageFailed(false);
                      setViewer(true);
                    }}
                  >
                    <img
                      src={url}
                      alt={`Event artwork ${index + 1}`}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <EventCommunity event={event} updates={tab === 'updates'} />
          )}
        </div>
      </div>
      <section className="ev-ticket-dock" aria-label="Tickets and booking">
        <div className="ev-ticket-ribbon">
          <svg
            className="ev-ticket-palm"
            viewBox="0 0 90 80"
            aria-hidden="true"
          >
            <path
              d="M2 78 Q20 48 67 10"
              fill="none"
              stroke="#54af60"
              strokeWidth="3"
            />
            {Array.from({ length: 7 }, (_, index) => {
              const x = 8 + index * 8;
              const y = 69 - index * 8;
              return (
                <g key={index} fill={index % 2 ? '#4ba963' : '#72b94e'}>
                  <path
                    d={`M${x} ${y} Q${x - 13} ${y - 21} ${x + 4} ${y - 38} Q${x - 1} ${y - 14} ${x} ${y}`}
                  />
                  <path
                    d={`M${x} ${y} Q${x + 23} ${y - 18} ${x + 41} ${y - 9} Q${x + 18} ${y - 7} ${x} ${y}`}
                  />
                </g>
              );
            })}
          </svg>
          <span className="ev-ticket-label">
            <ConfirmationNumberOutlined />
            Get your tickets
          </span>
          <div className="ev-ticket-price">
            {eventListingPrice(event).startsWith('From ') && (
              <small>From</small>
            )}
            <strong>{eventListingPrice(event).replace(/^From /, '')}</strong>
          </div>
          <Button
            className="ev-ticket-details-link"
            startIcon={<InfoOutlined />}
            onClick={() => setTicketDetails(true)}
          >
            See ticket details
          </Button>
          <EventActionBar
            key={event.id}
            event={event}
            compact
            cardLayout
            detailLayout
            ribbon
            calendarTarget={calendarTarget}
          />
        </div>
      </section>
      <Dialog
        open={ticketDetails}
        onClose={() => setTicketDetails(false)}
        maxWidth="sm"
        fullWidth
        aria-labelledby="event-ticket-details-title"
      >
        <DialogTitle
          id="event-ticket-details-title"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          Ticket details
          <IconButton
            aria-label="Close ticket details"
            onClick={() => setTicketDetails(false)}
          >
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {closed && (
            <Alert severity="info">{getEventClosedActionMessage(event)}</Alert>
          )}
          {event.ticketTiers.length ? (
            event.ticketTiers.map(tier => (
              <section className="ev-ticket-tier-detail" key={tier.id}>
                <strong>{tier.name}</strong>
                <span>
                  {tier.price === 0
                    ? 'Free'
                    : event.currency
                      ? new Intl.NumberFormat('en-JM', {
                          style: 'currency',
                          currency: event.currency,
                          currencyDisplay: 'code',
                        }).format(tier.price)
                      : 'Price to be confirmed'}
                </span>
                <small>
                  {tier.remaining > 0
                    ? `${tier.remaining} available`
                    : 'Unavailable'}
                </small>
                {!!tier.perks.length && (
                  <ul>
                    {tier.perks.map(perk => (
                      <li key={perk}>{perk}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))
          ) : (
            <p>Ticket details will be shared by the organizer.</p>
          )}
          {event.ticketUrl && (
            <p>Tickets are handled on the organizer's website.</p>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={viewer}
        onClose={() => setViewer(false)}
        maxWidth="lg"
        fullWidth
        aria-labelledby="ev-artwork-title"
      >
        <DialogTitle
          id="ev-artwork-title"
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          Event artwork
          <IconButton
            aria-label="Close artwork viewer"
            onClick={() => setViewer(false)}
          >
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <img className="ev-full-artwork" src={image} alt={event.title} />
          {images.length > 1 && (
            <div className="ev-photo-strip">
              {images.map((url, index) => (
                <button
                  key={url + index}
                  aria-label={`Show artwork ${index + 1}`}
                  aria-pressed={imageIndex === index}
                  onClick={() => {
                    setImageIndex(index);
                    setImageFailed(false);
                  }}
                >
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
