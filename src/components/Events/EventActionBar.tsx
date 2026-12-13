import React from 'react';
import { createPortal } from 'react-dom';
import {
  Alert,
  Box,
  Button,
  IconButton,
  Snackbar,
  Stack,
  Tooltip,
} from '@mui/material';
import {
  ArrowForward,
  CalendarMonth,
  ConfirmationNumber,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import {
  EventRecord,
  getEventClosedActionMessage,
  isEventClosedForGuestActions,
} from '../../hooks/eventHooks';
import { useAuth } from '../../hooks';
import {
  downloadEventCalendarFile,
  getEventGoogleCalendarUrl,
} from '../../utils/calendarUtils';
import PillButton from '../common/PillButton';
import BuyTicketsDialog from './BuyTicketsDialog';
import { isMockApiEnabled } from '../../mockApi/config';

interface EventActionBarProps {
  event: EventRecord;
  compact?: boolean;
  cardLayout?: boolean;
  detailLayout?: boolean;
  ribbon?: boolean;
  calendarTarget?: HTMLElement | null;
  primaryAction?: React.MutableRefObject<(() => void) | null>;
  onCheckoutChange?: (open: boolean) => void;
}

export default function EventActionBar({
  event,
  compact = false,
  cardLayout = false,
  detailLayout = false,
  ribbon = false,
  calendarTarget,
  primaryAction,
  onCheckoutChange,
}: EventActionBarProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [toast, setToast] = React.useState<{
    message: string;
    requiresAuth?: boolean;
  } | null>(null);
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();

  const eventActionsClosed = isEventClosedForGuestActions(event);
  const eventClosedMessage = getEventClosedActionMessage(event);
  const buttonSize = compact || cardLayout ? 'small' : 'medium';
  const available = event.ticketTiers.filter(tier => tier.remaining > 0);
  const freeOnly =
    available.length > 0 &&
    available.every(tier => tier.price === 0 && /free/i.test(tier.name));
  const ended = Date.parse(event.endDate) < Date.now();
  const primaryDisabled =
    eventActionsClosed ||
    (detailLayout
      ? !event.ticketUrl && (!event.ticketTiers.length || !available.length)
      : !event.ticketTiers.length);
  const primaryLabel = !detailLayout
    ? 'Buy Tickets'
    : ended
      ? 'Event ended'
      : event.status === 'cancelled'
        ? 'Cancelled'
        : event.status === 'sold_out'
          ? 'Sold out'
          : event.ticketUrl
            ? 'Get tickets externally'
            : !event.ticketTiers.length
              ? 'Ticket information soon'
              : !available.length
                ? 'Availability to be confirmed'
                : !isMockApiEnabled()
                  ? 'Ticket information'
                  : freeOnly
                    ? 'Reserve ticket'
                    : 'Get tickets';
  const startBooking = React.useCallback(() => {
    if (primaryDisabled) return;
    if (detailLayout && event.ticketUrl) {
      try {
        const url = new URL(event.ticketUrl);
        if (!['https:', 'http:'].includes(url.protocol))
          throw new Error('Invalid URL');
        window.open(url.href, '_blank', 'noopener,noreferrer');
      } catch {
        setToast({ message: 'The organizer ticket link is unavailable.' });
      }
      return;
    }
    if (!firebaseUser) {
      setToast({
        message: 'Sign in to save ticket reservations to your account.',
        requiresAuth: true,
      });
      return;
    }
    setDialogOpen(true);
  }, [primaryDisabled, detailLayout, event.ticketUrl, firebaseUser]);
  React.useEffect(() => {
    if (primaryAction) primaryAction.current = startBooking;
    return () => {
      if (primaryAction) primaryAction.current = null;
    };
  }, [primaryAction, startBooking]);
  React.useEffect(() => {
    onCheckoutChange?.(dialogOpen);
  }, [dialogOpen, onCheckoutChange]);
  const secondaryActionButtonSx = {
    width: 38,
    height: 38,
    border: '1px solid',
    borderColor: 'rgba(15,23,42,0.16)',
    color: '#111827',
    backgroundColor: 'background.paper',
    '&:hover': {
      backgroundColor: 'rgba(15,23,42,0.04)',
      borderColor: 'rgba(15,23,42,0.28)',
    },
    '&.Mui-disabled': {
      borderColor: 'rgba(15,23,42,0.08)',
    },
  };

  const handleAddToCalendar = () => {
    if (eventActionsClosed) {
      setToast({ message: eventClosedMessage });
      return;
    }

    downloadEventCalendarFile(event);
    window.open(
      getEventGoogleCalendarUrl(event),
      '_blank',
      'noopener,noreferrer'
    );
    setToast({
      message:
        'Calendar file downloaded. Google Calendar has been opened in a new tab.',
    });
  };

  const calendarAction = (
    <Tooltip
      title={eventActionsClosed ? eventClosedMessage : 'Add to calendar'}
    >
      <Box sx={{ width: compact && !cardLayout ? '100%' : 'auto' }}>
        {cardLayout ? (
          <IconButton
            aria-label="Add to calendar"
            size="small"
            onClick={handleAddToCalendar}
            disabled={eventActionsClosed}
            sx={secondaryActionButtonSx}
          >
            <CalendarMonth fontSize="small" />
          </IconButton>
        ) : (
          <PillButton
            fullWidth={compact}
            size={buttonSize}
            startIcon={<CalendarMonth />}
            onClick={handleAddToCalendar}
            disabled={eventActionsClosed}
          >
            Add to Calendar
          </PillButton>
        )}
      </Box>
    </Tooltip>
  );

  return (
    <>
      <Stack
        direction={
          cardLayout ? 'row' : { xs: 'column', sm: compact ? 'column' : 'row' }
        }
        spacing={cardLayout ? 0.75 : 1.2}
        alignItems={cardLayout ? 'center' : undefined}
        sx={{ width: compact || cardLayout ? '100%' : 'auto' }}
      >
        <Tooltip
          title={
            eventActionsClosed
              ? eventClosedMessage
              : !event.ticketTiers.length
                ? 'Tickets are not available yet.'
                : ''
          }
        >
          <Box sx={{ width: compact && !cardLayout ? '100%' : 'auto' }}>
            <PillButton
              fullWidth={compact && !cardLayout}
              variant="contained"
              size={buttonSize}
              startIcon={ribbon ? undefined : <ConfirmationNumber />}
              endIcon={ribbon ? <ArrowForward /> : undefined}
              onClick={startBooking}
              disabled={primaryDisabled}
              sx={{
                minHeight: cardLayout ? 38 : undefined,
                px: cardLayout ? 1.5 : undefined,
                whiteSpace: 'nowrap',
                backgroundColor: '#111827',
                borderColor: '#111827',
                color: '#fff',
                boxShadow: 'none',
                '&:hover': {
                  backgroundColor: '#1f2937',
                  borderColor: '#1f2937',
                  boxShadow: 'none',
                },
              }}
            >
              {primaryLabel}
            </PillButton>
          </Box>
        </Tooltip>
        {ribbon ? (
          <>{calendarTarget && createPortal(calendarAction, calendarTarget)}</>
        ) : (
          calendarAction
        )}
      </Stack>

      <BuyTicketsDialog
        event={event}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />

      <Snackbar
        open={!!toast}
        autoHideDuration={3600}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setToast(null)}
          severity="info"
          sx={{ width: '100%' }}
        >
          {toast?.message}
          {toast?.requiresAuth && !firebaseUser && (
            <Button
              size="small"
              color="inherit"
              onClick={() => {
                setToast(null);
                navigate('/Login');
              }}
              sx={{ ml: 1 }}
            >
              Sign In
            </Button>
          )}
        </Alert>
      </Snackbar>
    </>
  );
}
