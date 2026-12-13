import React from 'react';
import QRCode from 'react-qr-code';
import { Alert, Box, Button, Skeleton, Tabs, Tab } from '@mui/material';
import {
  ArrowForward,
  CalendarMonth,
  CheckCircleOutline,
  ConfirmationNumber,
  EventAvailableOutlined,
  EventBusyOutlined,
  HistoryOutlined,
  Launch,
  LocationOnOutlined,
  QrCode2,
} from '@mui/icons-material';
import { Link as RouterLink } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { useEventWallet, usePerks } from '../../hooks';
import {
  EventRecord,
  getEventPrimaryImage,
  useEvents,
} from '../../hooks/eventHooks';
import { CalendarEventIcon } from '../../icons/travel-icons/src';
import TicketDrawer from './TicketDrawer';
import './TicketsAndPerks.css';

const formatDisplayDate = (value: string) => {
  try {
    return format(parseISO(value), 'EEE, MMM d, yyyy');
  } catch (error) {
    return value;
  }
};

const formatShortDate = (value: string) => {
  try {
    return format(parseISO(value), 'MMM d, yyyy');
  } catch (error) {
    return value;
  }
};

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);

const getEventById = (events: EventRecord[], eventId: string) =>
  events.find(event => event.id === eventId) || null;

export default function TicketsAndPerks() {
  const [walletTab, setWalletTab] = React.useState('upcoming');
  const [ticketDrawerOpen, setTicketDrawerOpen] = React.useState(false);
  const [selectedTicket, setSelectedTicket] = React.useState<any>(null);

  function handleViewTicket(order: any, event: any) {
    setSelectedTicket({
      eventTitle: event?.title || order.eventTitle,
      eventStart: event ? formatDisplayDate(event.startDate) : '',
      eventEnd: event ? formatDisplayDate(event.endDate) : '',
      eventVenue: event?.venue?.name || '',
      eventLocation: event?.venue?.city || '',
      guestName: order.guestName,
      guestEmail: order.guestEmail,
      tierName: order.tierName,
      quantity: order.quantity,
      total: order.total,
      confirmation: order.confirmation,
      reservedAt: order.reservedAt,
      ticketId: order.ticketId || `${order.eventId}-${order.confirmation}`,
    });
    setTicketDrawerOpen(true);
  }

  const { data: events = [] } = useEvents({ upcomingOnly: false });
  const {
    ticketOrders,
    loading: walletLoading,
    error: walletError,
  } = useEventWallet();
  const {
    perks,
    loading: perksLoading,
    error: perksError,
    isMockMode,
    redeemPerk,
  } = usePerks();
  const [redeeming, setRedeeming] = React.useState('');
  const [perkNote, setPerkNote] = React.useState('');

  const now = Date.now();
  const orderStatus = (order: (typeof ticketOrders)[number]) => {
    const event = getEventById(events, order.eventId);
    const end = event ? Date.parse(event.endDate) : Number.NaN;
    return Number.isFinite(end) && end < now ? 'past' : 'upcoming';
  };

  const upcomingOrders = ticketOrders.filter(
    order => orderStatus(order) === 'upcoming'
  );
  const pastOrders = ticketOrders.filter(
    order => orderStatus(order) === 'past'
  );
  const visibleOrders = walletTab === 'past' ? pastOrders : upcomingOrders;

  const nextOrderKey = upcomingOrders
    .map(order => {
      const event = getEventById(events, order.eventId);
      return {
        key: `${order.confirmation}-${order.reservedAt}`,
        start: event ? Date.parse(event.startDate) : Number.POSITIVE_INFINITY,
      };
    })
    .sort((left, right) => left.start - right.start)[0]?.key;

  return (
    <Box className="tk-page">
      <header className="tk-wallet-heading">
        <div className="tk-wallet-title">
          <h1>Tickets &amp; perks</h1>
          <p>Reservations for the door, partner perks for the road.</p>
        </div>
        <Tabs
          value={walletTab}
          onChange={(_, value) => setWalletTab(value)}
          className="tk-wallet-tabs"
          aria-label="Tickets and perks"
        >
          <Tab
            id="tk-upcoming-tab"
            aria-controls="tk-ticket-panel"
            value="upcoming"
            icon={<ConfirmationNumber />}
            iconPosition="start"
            label={`Upcoming (${upcomingOrders.length})`}
          />
          <Tab
            id="tk-past-tab"
            aria-controls="tk-ticket-panel"
            value="past"
            icon={<HistoryOutlined />}
            iconPosition="start"
            label={`Past (${pastOrders.length})`}
          />
          <Tab
            id="tk-perks-tab"
            aria-controls="tk-perk-panel"
            value="perks"
            icon={<QrCode2 />}
            iconPosition="start"
            label={`Perks (${perks.length})`}
          />
        </Tabs>
        <Button
          component={RouterLink}
          to="/Events"
          className="tk-cta"
          endIcon={<ArrowForward />}
        >
          Browse events
        </Button>
      </header>
      <div
        className="tk-body"
        key={walletTab}
        tabIndex={0}
        role="region"
        aria-label="Ticket wallet"
      >
        {walletTab === 'perks' ? (
          <section
            className="tk-section tk-perk-section"
            role="tabpanel"
            id="tk-perk-panel"
            aria-labelledby="tk-perks-tab"
          >
            <div className="tk-section-head">
              <div>
                <h2 id="tk-perks-heading">Partner perks</h2>
              </div>
            </div>

            {perksLoading ? (
              <div className="tk-skeleton-list">
                <Skeleton variant="rounded" height={168} />
                <Skeleton variant="rounded" height={168} />
              </div>
            ) : perksError ? (
              <Alert severity="error">{perksError}</Alert>
            ) : perks.length ? (
              <div className="tk-list">
                {perks.map(perk => {
                  const { offer, claim, state, expiringSoon } = perk;
                  return (
                    <article
                      className="tk-card tk-card-perk"
                      data-state={state}
                      key={claim?.id || offer.id}
                    >
                      <div className="tk-perk-offer">
                        <img src={offer.image} alt="" loading="lazy" />
                        <span className="tk-perk-status" data-state={state}>
                          {state === 'claimed'
                            ? expiringSoon
                              ? 'Expiring soon'
                              : 'Ready'
                            : state === 'redeemed'
                              ? 'Redeemed'
                              : 'Expired'}
                        </span>
                        <span className="tk-perk-eyebrow">
                          {offer.partnerCategory} · {offer.city}
                        </span>
                        <span className="tk-perk-partner">
                          {offer.partnerName}
                        </span>
                        <h3>{offer.title}</h3>
                      </div>

                      <div className="tk-perk-redemption">
                        {state === 'claimed' && claim ? (
                          <>
                            <div className="tk-perk-qr">
                              <QRCode
                                value={`${window.location.origin}/redeem/${encodeURIComponent(claim.redemptionToken)}`}
                                size={104}
                                title={`${offer.partnerName} perk QR code`}
                              />
                            </div>
                            <span className="tk-perk-valid">
                              Show this at the counter · valid to{' '}
                              {formatShortDate(offer.validTo)}
                            </span>
                          </>
                        ) : state === 'redeemed' ? (
                          <div className="tk-perk-redeemed-mark">
                            <CheckCircleOutline />
                            <strong>
                              Redeemed{' '}
                              {claim?.redeemedAt
                                ? formatShortDate(claim.redeemedAt)
                                : ''}
                            </strong>
                            <small>
                              at{' '}
                              {claim?.redeemedBy?.vendorName ||
                                offer.partnerName}
                            </small>
                          </div>
                        ) : (
                          <div className="tk-perk-expired-note">
                            <EventBusyOutlined />
                            <strong>
                              Expired {formatShortDate(offer.validTo)}
                            </strong>
                            <small>Claim a new perk from Island Buzz.</small>
                          </div>
                        )}
                      </div>

                      <ul className="tk-perk-terms">
                        {offer.terms.slice(0, 2).map(term => (
                          <li key={term}>{term}</li>
                        ))}
                      </ul>

                      <div className="tk-card-actions">
                        <Button
                          component={RouterLink}
                          to="/Events"
                          className="tk-secondary"
                          endIcon={<Launch />}
                        >
                          Island Buzz
                        </Button>
                        {state === 'claimed' && isMockMode && claim && (
                          <Button
                            variant="outlined"
                            className="tk-primary"
                            disabled={redeeming === claim.id}
                            onClick={async () => {
                              setRedeeming(claim.id);
                              setPerkNote('');
                              try {
                                await redeemPerk(claim.id);
                              } catch (failure) {
                                setPerkNote(
                                  failure instanceof Error
                                    ? failure.message
                                    : 'This perk could not be redeemed.'
                                );
                              } finally {
                                setRedeeming('');
                              }
                            }}
                          >
                            {redeeming === claim.id
                              ? 'Scanning…'
                              : 'Simulate vendor scan'}
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="tk-empty">
                <span className="tk-empty-icon" aria-hidden="true">
                  <QrCode2 />
                </span>
                <h3>No partner perks yet</h3>
                <p>
                  Claim a partner perk from an Island Buzz post and it lands
                  here with a QR code for the counter.
                </p>
                <Button
                  component={RouterLink}
                  to="/Events"
                  className="tk-primary"
                  endIcon={<ArrowForward />}
                >
                  Open Island Buzz
                </Button>
              </div>
            )}
            {perkNote && (
              <Alert severity="warning" onClose={() => setPerkNote('')}>
                {perkNote}
              </Alert>
            )}
          </section>
        ) : (
          <section
            className="tk-section tk-ticket-section"
            role="tabpanel"
            id="tk-ticket-panel"
            aria-labelledby={
              walletTab === 'past' ? 'tk-past-tab' : 'tk-upcoming-tab'
            }
          >
            <div className="tk-section-head">
              <div>
                <h2 id="tk-tickets-heading">
                  {walletTab === 'past' ? 'Past tickets' : 'Your tickets'}
                </h2>
              </div>
            </div>

            {walletLoading ? (
              <div className="tk-skeleton-list">
                <Skeleton variant="rounded" height={168} />
                <Skeleton variant="rounded" height={168} />
              </div>
            ) : walletError ? (
              <Alert severity="error">{walletError}</Alert>
            ) : visibleOrders.length ? (
              <div className="tk-list">
                {visibleOrders.map(order => {
                  const event = getEventById(events, order.eventId);
                  const image = event ? getEventPrimaryImage(event) : '';

                  return (
                    <article
                      className="tk-card"
                      key={`${order.confirmation}-${order.reservedAt}`}
                    >
                      <div className="tk-card-media">
                        {image ? (
                          <img src={image} alt="" loading="lazy" />
                        ) : (
                          <span
                            className="tk-card-media-fallback"
                            aria-hidden="true"
                          >
                            <CalendarEventIcon size={44} color="#78c7ce" />
                          </span>
                        )}
                        {nextOrderKey ===
                          `${order.confirmation}-${order.reservedAt}` && (
                          <span className="tk-next-up">Next up</span>
                        )}
                      </div>

                      <div className="tk-card-body">
                        <div className="tk-badges">
                          <span className="tk-badge tk-badge-strong">
                            <ConfirmationNumber fontSize="inherit" />
                            Confirmation {order.confirmation}
                          </span>
                          <span className="tk-badge tk-badge-reserved">
                            <CalendarMonth fontSize="inherit" />
                            Saved {formatShortDate(order.reservedAt)}
                          </span>
                        </div>
                        <h3>{event?.title || order.eventTitle}</h3>
                        <p className="tk-card-meta">
                          {event ? (
                            <>
                              <CalendarMonth fontSize="inherit" />
                              {formatDisplayDate(event.startDate)}
                              <span className="tk-dot" aria-hidden="true">
                                ·
                              </span>
                              <LocationOnOutlined fontSize="inherit" />
                              {event.venue.city}
                            </>
                          ) : (
                            'Event details are not currently available, but your reservation remains saved to your account.'
                          )}
                        </p>
                        {event?.summary && (
                          <p className="tk-ticket-summary">{event.summary}</p>
                        )}

                        <dl className="tk-facts">
                          <div>
                            <dt>Ticket tier</dt>
                            <dd>{order.tierName}</dd>
                          </div>
                          <div>
                            <dt>Quantity</dt>
                            <dd>{order.quantity}</dd>
                          </div>
                          <div>
                            <dt>Guest</dt>
                            <dd>{order.guestName || 'Guest name pending'}</dd>
                          </div>
                          <div>
                            <dt>Total</dt>
                            <dd>
                              {order.total > 0
                                ? formatCurrency(order.total)
                                : 'Organizer will confirm'}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="tk-ticket-stub">
                        <span className="tk-admission">EVENT ADMISSION</span>
                        <div className="tk-ticket-qr">
                          <QRCode
                            value={`${window.location.origin}/tickets/${encodeURIComponent(order.ticketId || `${order.eventId}-${order.confirmation}`)}/validate`}
                            size={88}
                            title={`Ticket QR code for ${event?.title || order.eventTitle}`}
                          />
                        </div>
                        <span className="tk-stub-reference">
                          {order.confirmation}
                        </span>
                      </div>

                      <div className="tk-card-actions">
                        <Button
                          component={RouterLink}
                          to={`/Events/${order.eventId}`}
                          className="tk-secondary"
                          endIcon={<Launch />}
                          disabled={!event}
                        >
                          View event
                        </Button>
                        <Button
                          variant="outlined"
                          className="tk-primary"
                          onClick={() => handleViewTicket(order, event)}
                        >
                          View ticket
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="tk-empty">
                <span className="tk-empty-icon" aria-hidden="true">
                  {walletTab === 'past' ? (
                    <HistoryOutlined />
                  ) : (
                    <ConfirmationNumber />
                  )}
                </span>
                <h3>
                  {walletTab === 'past'
                    ? 'No past tickets yet'
                    : 'No ticket reservations yet'}
                </h3>
                <p>
                  {walletTab === 'past'
                    ? 'Tickets move here once the event has finished.'
                    : 'Reserve tickets from any event page and they will show up here.'}
                </p>
                <Button
                  component={RouterLink}
                  to="/Events"
                  className="tk-primary"
                  endIcon={<ArrowForward />}
                >
                  Browse events
                </Button>
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="tk-wallet-guide" aria-label="Ticket wallet tips">
        <div className="tk-guide-item">
          <span className="tk-guide-icon" aria-hidden="true">
            <QrCode2 fontSize="small" />
          </span>
          <div>
            <h3>Show your QR at the door</h3>
            <p>Open any ticket to present its code at entry.</p>
          </div>
        </div>
        <div className="tk-guide-item">
          <span className="tk-guide-icon" aria-hidden="true">
            <EventAvailableOutlined fontSize="small" />
          </span>
          <div>
            <h3>Saved to your account</h3>
            <p>Tickets stay synced wherever you sign in.</p>
          </div>
        </div>
        <div className="tk-guide-item">
          <span className="tk-guide-icon" aria-hidden="true">
            <CalendarMonth fontSize="small" />
          </span>
          <div>
            <h3>Plan ahead</h3>
            <p>Add event dates to your calendar before you travel.</p>
          </div>
        </div>
      </aside>

      <TicketDrawer
        open={ticketDrawerOpen}
        onClose={() => setTicketDrawerOpen(false)}
        ticket={selectedTicket}
      />
    </Box>
  );
}
