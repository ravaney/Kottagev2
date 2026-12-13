import { useContext, useEffect, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Typography } from '@mui/material';
import { ArrowForward, CalendarMonthOutlined, LocationOnOutlined } from '@mui/icons-material';
import { Link, useNavigate } from 'react-router-dom';
import { getEventLocationLabel, getEventPrimaryImage } from '../../hooks/eventHooks';
import type { EventRecord } from '../../hooks/eventHooks';
import { CalendarEventIcon } from '../../icons/travel-icons/src';
import { categoryIcons } from '../../icons/travel-icons/src/categoryIcons';
import { eventListingPrice, formatEventStart } from './eventBrowse';
import { EventDiscussionButton } from './IslandBuzz';
import { EventSelectionContext } from './EventSelectionContext';

type Props = { event: EventRecord; variant?: 'user' | 'admin'; size?: 'featured' | 'compact' };
const weekday = new Intl.DateTimeFormat('en-JM', { weekday: 'short', timeZone: 'America/Jamaica' });
const month = new Intl.DateTimeFormat('en-JM', { month: 'short', timeZone: 'America/Jamaica' });
const day = new Intl.DateTimeFormat('en-JM', { day: 'numeric', timeZone: 'America/Jamaica' });

export default function EventCard({ event, size = 'compact' }: Props) {
  const navigate = useNavigate();
  const selectEvent = useContext(EventSelectionContext);
  const [imageFailed, setImageFailed] = useState(false);
  const [portrait, setPortrait] = useState(true);
  const image = getEventPrimaryImage(event);
  useEffect(() => { setImageFailed(false); setPortrait(true); }, [image]);
  const path = `/Events/${encodeURIComponent(event.id)}`;
  const open = () => selectEvent ? selectEvent(event.id) : navigate(path);
  const openLink: React.MouseEventHandler<HTMLAnchorElement> = click => {
    click.stopPropagation();
    if (selectEvent && !click.ctrlKey && !click.metaKey && !click.shiftKey && !click.altKey) { click.preventDefault(); open(); }
  };
  const date = Date.parse(event.startDate);
  const FallbackIcon = categoryIcons[event.category] || CalendarEventIcon;
  const price = eventListingPrice(event);
  return <Card component="article" className={`events-card ed-card-${size}`} onClick={open}>
    <Box className="events-card-media" data-portrait={portrait}>
      {image && !imageFailed ? <img src={image} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)}
        onLoad={loaded => setPortrait(loaded.currentTarget.naturalHeight > loaded.currentTarget.naturalWidth)} />
        : <div className="events-card-no-image"><FallbackIcon size={58} color="#007BA7" /></div>}
      <div className="events-card-badges"><Chip size="small" label={event.category} />
        {event.status === 'sold_out' && <Chip size="small" label="Sold out" className="events-sold-out" />}</div>
    </Box>
    <time className="ed-card-date" dateTime={Number.isFinite(date) ? event.startDate : undefined} aria-label={formatEventStart(event.startDate)}>{Number.isFinite(date) ? <><span>{weekday.format(date)}</span><strong>{day.format(date)}</strong><span>{month.format(date)}</span></> : <CalendarMonthOutlined />}</time>
    <CardContent className="events-card-body">
      <div><Typography component="h3" title={event.title}><Link to={path} onClick={openLink}>{event.title}</Link></Typography>
        <div className="events-card-details">
          <div><CalendarMonthOutlined /><span>{formatEventStart(event.startDate)}<small>Jamaica time</small></span></div>
          <div><LocationOnOutlined /><span>{event.venue?.name || 'Venue to be announced'}<small>{getEventLocationLabel(event) || 'Jamaica'}</small></span></div>
        </div>
      </div>
      <div className="ed-card-footer"><div className="ed-card-price"><strong>{price}</strong>{event.ticketUrl && price !== 'Tickets via organizer' && <small>Tickets via organizer</small>}</div>
        <Button component={Link} to={path} size="small" variant="outlined" endIcon={<ArrowForward />} onClick={openLink}>View event</Button>
      </div>
      <div className="ed-card-discussion"><EventDiscussionButton eventId={event.id} /></div>
    </CardContent>
  </Card>;
}
