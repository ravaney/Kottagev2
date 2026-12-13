import React from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Card,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  Menu,
  MenuItem,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material';
import {
  AddCircleOutline,
  BarChartOutlined,
  CalendarMonthOutlined,
  ChevronRight,
  ConfirmationNumberOutlined,
  DescriptionOutlined,
  EventAvailableOutlined,
  EventBusyOutlined,
  EventNoteOutlined,
  FileDownloadOutlined,
  LanguageOutlined,
  MoreHoriz,
  PaidOutlined,
  PeopleOutline,
  PieChartOutline,
  Search,
  SellOutlined,
  ViewKanbanOutlined,
  ViewListOutlined,
  VisibilityOutlined,
  WarningAmberOutlined,
} from '@mui/icons-material';
import {
  EventInput,
  EventRecord,
  EventStatus,
  EventTicketTier,
  getEventImageUrls,
  getEventLocationLabel,
  getEventPriceLabel,
  isEventPublic,
  useAddEvent,
  useDeleteEvent,
  useEvents,
  useUpdateEvent,
  useUploadEventImages,
} from '../../hooks/eventHooks';
import EventEditorDrawer, {
  createDefaultFormState,
  EventFormState,
  EventImageDraft,
  NewEventImageDraft,
} from './EventEditDrawer';
import {
  AdminEmptyState,
  AdminFilterBar,
  AdminStatusChip,
} from './AdminPrimitives';
import { adminTokens } from '../../adminTheme';
import { useUserClaims } from '../../hooks/useUserClaims';
import {
  compactJmd,
  formatJmd,
  mayViewFinance,
  percent,
  useEventFinance,
} from '../../hooks/useEventFinance';
import type { FinanceEvent } from '../../hooks/useEventFinance';
import { getPortalUrl } from '../../utils/subdomainRouter';
import './EventManagement.css';

const splitCommaValues = (value: string) =>
  value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

const joinCommaValues = (values: string[]) => values.join(', ');

const toIsoString = (value: string) => new Date(value).toISOString();
const maxEventImageSizeBytes = 10 * 1024 * 1024;
const createEventImageDraftId = () =>
  `event-image-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const formatDateTimeLocal = (value: string) => {
  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  const timezoneOffset = parsedDate.getTimezoneOffset() * 60_000;
  return new Date(parsedDate.getTime() - timezoneOffset)
    .toISOString()
    .slice(0, 16);
};

const isVipLikeTier = (tier: EventTicketTier) =>
  /vip|premium|gold|diamond/i.test(`${tier.id} ${tier.name}`);

const revokeImagePreviewUrls = (imageDrafts: EventImageDraft[]) => {
  imageDrafts.forEach(imageDraft => {
    if (imageDraft.type === 'new') {
      URL.revokeObjectURL(imageDraft.url);
    }
  });
};

const buildExistingImageDrafts = (imageUrls: string[]): EventImageDraft[] =>
  imageUrls.map(url => ({
    id: createEventImageDraftId(),
    type: 'existing',
    url,
  }));

const getEditableTicketTiers = (ticketTiers: EventTicketTier[]) => {
  const primaryTier =
    ticketTiers.find(tier => tier.id === 'general') ||
    ticketTiers.find(tier => !isVipLikeTier(tier)) ||
    ticketTiers[0];

  const secondaryTier =
    ticketTiers.find(
      tier => tier.id !== primaryTier?.id && tier.id === 'vip'
    ) ||
    ticketTiers.find(
      tier => tier.id !== primaryTier?.id && isVipLikeTier(tier)
    ) ||
    ticketTiers.find(tier => tier.id !== primaryTier?.id);

  return { primaryTier, secondaryTier };
};

const mapEventToFormState = (event: EventRecord): EventFormState => {
  const defaultFormState = createDefaultFormState();
  const { primaryTier, secondaryTier } = getEditableTicketTiers(
    event.ticketTiers
  );

  return {
    ...defaultFormState,
    title: event.title,
    summary: event.summary,
    description: event.description,
    category: event.category,
    status: event.status,
    featured: event.featured,
    organizer: event.organizer,
    venueName: event.venue.name,
    city: event.venue.city,
    parish: event.venue.parish,
    address: event.venue.address,
    startDate:
      formatDateTimeLocal(event.startDate) || defaultFormState.startDate,
    endDate: formatDateTimeLocal(event.endDate) || defaultFormState.endDate,
    generalTierId: primaryTier?.id || defaultFormState.generalTierId,
    generalTierName: primaryTier?.name || defaultFormState.generalTierName,
    generalTierPerks: primaryTier?.perks.length
      ? joinCommaValues(primaryTier.perks)
      : defaultFormState.generalTierPerks,
    generalPrice: primaryTier
      ? String(primaryTier.price)
      : defaultFormState.generalPrice,
    generalRemaining: primaryTier
      ? String(primaryTier.remaining)
      : defaultFormState.generalRemaining,
    vipTierId: secondaryTier?.id || defaultFormState.vipTierId,
    vipTierName: secondaryTier?.name || defaultFormState.vipTierName,
    vipTierPerks: secondaryTier?.perks.length
      ? joinCommaValues(secondaryTier.perks)
      : defaultFormState.vipTierPerks,
    vipPrice: secondaryTier ? String(secondaryTier.price) : '',
    vipRemaining: secondaryTier ? String(secondaryTier.remaining) : '',
    tags: joinCommaValues(event.tags),
    perks: joinCommaValues(event.perks),
    lineup: joinCommaValues(event.lineup),
    ticketUrl: event.ticketUrl || '',
    website: event.website || '',
  };
};

const buildTicketTiers = (
  formState: EventFormState,
  existingTiers: EventTicketTier[] = []
) => {
  const { primaryTier, secondaryTier } = getEditableTicketTiers(existingTiers);
  const preservedTiers = existingTiers.filter(
    tier => tier.id !== primaryTier?.id && tier.id !== secondaryTier?.id
  );
  const generalTierPerks = splitCommaValues(formState.generalTierPerks);
  const vipTierPerks = splitCommaValues(formState.vipTierPerks);

  const nextTiers: EventTicketTier[] = [
    {
      id: formState.generalTierId.trim() || primaryTier?.id || 'general',
      name:
        formState.generalTierName.trim() ||
        primaryTier?.name ||
        'General Admission',
      price: Number(formState.generalPrice || 0),
      remaining: Number(formState.generalRemaining || 0),
      perks: generalTierPerks.length
        ? generalTierPerks
        : primaryTier?.perks.length
          ? primaryTier.perks
          : ['General entry'],
    },
  ];

  if (formState.vipPrice.trim()) {
    nextTiers.push({
      id: formState.vipTierId.trim() || secondaryTier?.id || 'vip',
      name: formState.vipTierName.trim() || secondaryTier?.name || 'VIP',
      price: Number(formState.vipPrice || 0),
      remaining: Number(formState.vipRemaining || 0),
      perks: vipTierPerks.length
        ? vipTierPerks
        : secondaryTier?.perks.length
          ? secondaryTier.perks
          : ['VIP access', 'Premium perks'],
    });
  }

  return [
    ...nextTiers,
    ...preservedTiers.map(tier => ({
      ...tier,
      perks: [...tier.perks],
    })),
  ];
};

const formatStatusLabel = (status: EventStatus) => status.replace('_', ' ');

const eventDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'America/Jamaica',
});

const formatEventDateLabel = (event: EventRecord) => {
  const start = new Date(event.startDate);
  const end = new Date(event.endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Date TBA';
  }

  return end < start
    ? eventDateFormatter.format(start)
    : eventDateFormatter.formatRange(start, end);
};

const exportEvents = (events: EventRecord[]) => {
  const rows = [
    [
      'Event',
      'Status',
      'Guest visibility',
      'Starts (UTC)',
      'Ends (UTC)',
      'Venue',
      'Parish',
      'Configured tickets remaining',
    ],
    ...events.map(event => [
      event.title,
      event.status,
      isEventPublic(event) ? 'Public' : 'Hidden',
      event.startDate,
      event.endDate,
      event.venue.name,
      event.venue.parish,
      getTicketsRemaining(event),
    ]),
  ];
  const csv = rows
    .map(row =>
      row
        .map(value => {
          const cell = String(value);
          const safeCell =
            typeof value === 'string' && /^[\s]*[=+\-@]|^[\t\r\n]/.test(cell)
              ? `'${cell}`
              : cell;
          return `"${safeCell.replace(/"/g, '""')}"`;
        })
        .join(',')
    )
    .join('\r\n');
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'events.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

type ViewMode = 'table' | 'board';
const scopeLabels = {
  upcoming: 'Upcoming',
  next7: 'Next 7 days',
  drafts: 'Drafts',
  attention: 'Needs attention',
  past: 'Past',
  all: 'All events',
};
type EventScope = keyof typeof scopeLabels;

const getTicketsRemaining = (event: EventRecord) =>
  event.ticketTiers.reduce((sum, tier) => sum + tier.remaining, 0);

const dayInMs = 24 * 60 * 60 * 1000;

const getAttentionReasons = (event: EventRecord, now: number) => {
  if (Date.parse(event.endDate) <= now || event.status === 'cancelled') {
    return [];
  }

  const reasons: string[] = [];
  if (!isEventPublic(event)) {
    if (Date.parse(event.startDate) <= now + 7 * dayInMs) {
      reasons.push('Hidden and starts within 7 days, or already started');
    }
    return reasons;
  }

  if (!getEventImageUrls(event).length) {
    reasons.push('Missing cover image');
  }
  if (
    event.status === 'published' &&
    event.ticketTiers.length > 0 &&
    getTicketsRemaining(event) <= 10
  ) {
    reasons.push('10 or fewer configured tickets remaining');
  }
  return reasons;
};

function EventVisibilityMenu({
  event,
  disabled,
  onToggleVisibility,
}: {
  event: EventRecord;
  disabled: boolean;
  onToggleVisibility: (event: EventRecord) => void;
}) {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const isPublic = isEventPublic(event);

  if (event.status === 'cancelled') {
    return null;
  }

  return (
    <>
      <IconButton
        aria-label={`Listing actions for ${event.title}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={e => setAnchor(e.currentTarget)}
        size="small"
      >
        <MoreHoriz />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
      >
        {isPublic && (
          <MenuItem
            component="a"
            href={getPortalUrl(null, `/Events/${encodeURIComponent(event.id)}`)}
            target="_blank"
            rel="noopener"
            onClick={() => setAnchor(null)}
          >
            View public listing
          </MenuItem>
        )}
        <MenuItem
          disabled={disabled}
          onClick={() => {
            setAnchor(null);
            onToggleVisibility(event);
          }}
        >
          {isPublic ? 'Unpublish' : 'Publish'}
        </MenuItem>
      </Menu>
    </>
  );
}

function EventRow({
  event,
  isEditing,
  onEdit,
  attentionReasons,
  visibilityDisabled,
  onToggleVisibility,
  financials,
  showFinancials,
}: {
  event: EventRecord;
  isEditing: boolean;
  onEdit: (eventItem: EventRecord, section?: 'tickets') => void;
  attentionReasons: string[];
  visibilityDisabled: boolean;
  onToggleVisibility: (event: EventRecord) => void;
  financials?: FinanceEvent;
  showFinancials: boolean;
}) {
  const imageUrl = getEventImageUrls(event)[0];
  const isPublic = isEventPublic(event);
  const inventory =
    event.status === 'cancelled'
      ? 'Closed'
      : event.status === 'sold_out'
        ? 'Sold out'
        : event.ticketTiers.length
          ? `${getTicketsRemaining(event)} left`
          : 'Not set';
  const listingUrl = getPortalUrl(
    null,
    `/Events/${encodeURIComponent(event.id)}`
  );

  return (
    <article className="em-row" data-editing={isEditing || undefined}>
      <div className="em-row-head">
        <div className="em-thumbnail">
          {imageUrl ? (
            <img src={imageUrl} alt="" loading="lazy" />
          ) : (
            <CalendarMonthOutlined fontSize="small" aria-hidden />
          )}
        </div>
        <div className="em-event-text">
          <div className="em-title-line">
            <button className="em-event-title" onClick={() => onEdit(event)}>
              {event.title}
            </button>
            {event.featured && <span className="em-featured">Featured</span>}
          </div>
          <div className="em-subline">
            <span>{getEventLocationLabel(event) || 'Location TBA'}</span>
            {event.source === 'sample' && <span>Sample</span>}
            {isEditing && <span>Editing</span>}
          </div>
          {attentionReasons.length > 0 && (
            <div className="em-row-reasons">{attentionReasons.join(' · ')}</div>
          )}
        </div>
        <div className="em-card-menu">
          <AdminStatusChip
            label={formatStatusLabel(event.status)}
            tone={
              event.status === 'published'
                ? 'success'
                : event.status === 'sold_out'
                  ? 'warning'
                  : 'neutral'
            }
          />
          <EventVisibilityMenu
            event={event}
            disabled={visibilityDisabled}
            onToggleVisibility={onToggleVisibility}
          />
        </div>
      </div>
      <div className="em-card-facts">
        <span>
          <CalendarMonthOutlined fontSize="small" aria-hidden />
          {formatEventDateLabel(event)}
        </span>
        <span>
          <LanguageOutlined fontSize="small" aria-hidden />
          <span className="em-visibility" data-public={isPublic}>
            <span aria-hidden />
            {isPublic ? 'Public' : 'Hidden'}
          </span>
        </span>
        <span>
          <SellOutlined fontSize="small" aria-hidden />
          {inventory}
        </span>
        <span className="em-price">{getEventPriceLabel(event)}</span>
      </div>
      {showFinancials && (
        <div className="em-card-facts">
          <span>Lifetime gross {formatJmd(financials?.totals.gross)}</span>
          <span>
            Paid {financials?.sold ?? '—'} / {financials?.capacity ?? '—'} ·{' '}
            {percent(financials?.sellThrough)}
          </span>
          {financials?.sellThrough != null && (
            <LinearProgress
              className="em-card-sell-through"
              variant="determinate"
              value={Math.min(100, financials.sellThrough * 100)}
              aria-label={event.title + ' sell-through'}
            />
          )}
          <span>Lifetime BK profit {formatJmd(financials?.totals.profit)}</span>
        </div>
      )}
      <div className="em-row-foot">
        <div className="em-card-organizer">
          <PeopleOutline fontSize="small" aria-hidden />
          <span>Organizer: {event.organizer}</span>
        </div>
        <div className="em-row-actions">
          {isPublic && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<VisibilityOutlined />}
              href={listingUrl}
              target="_blank"
              rel="noopener"
            >
              Preview
            </Button>
          )}
          <Button size="small" variant="outlined" onClick={() => onEdit(event)}>
            Edit
          </Button>
          <Button
            size="small"
            variant="outlined"
            onClick={() => onEdit(event, 'tickets')}
          >
            Manage tickets
          </Button>
          <Button
            size="small"
            variant="contained"
            className="em-manage"
            component={Link}
            to={'/events/' + encodeURIComponent(event.id) + '/details'}
          >
            View details
          </Button>
        </div>
      </div>
    </article>
  );
}

export default function EventManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const consumedEditorIntent = React.useRef<string>();
  const [formState, setFormState] = React.useState<EventFormState>(
    createDefaultFormState
  );
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [visibilityError, setVisibilityError] = React.useState<string | null>(
    null
  );
  const [editingEvent, setEditingEvent] = React.useState<EventRecord | null>(
    null
  );
  const [eventPendingDelete, setEventPendingDelete] =
    React.useState<EventRecord | null>(null);
  const [isEditorOpen, setIsEditorOpen] = React.useState(false);
  const [editorSection, setEditorSection] = React.useState<
    'tickets' | undefined
  >();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [imageDrafts, setImageDrafts] = React.useState<EventImageDraft[]>([]);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('All');
  const [categoryFilter, setCategoryFilter] = React.useState('All');
  const [parishFilter, setParishFilter] = React.useState('All');
  const [organizerFilter, setOrganizerFilter] = React.useState('All');
  const [viewMode, setViewMode] = React.useState<ViewMode>('table');
  const [scope, setScope] = React.useState<EventScope>('upcoming');

  const imageDraftsRef = React.useRef<EventImageDraft[]>([]);
  const {
    data: events = [],
    isPending: eventsLoading,
    isError: eventsError,
    isFetching: eventsRefreshing,
    refetch: reloadEvents,
  } = useEvents({
    includeDrafts: true,
    upcomingOnly: false,
  });
  const addEventMutation = useAddEvent();
  const updateEventMutation = useUpdateEvent();
  const uploadEventImagesMutation = useUploadEventImages();
  const deleteEventMutation = useDeleteEvent();

  const isEditing = Boolean(editingEvent);
  const isSaving =
    addEventMutation.isPending ||
    updateEventMutation.isPending ||
    uploadEventImagesMutation.isPending;

  const hiddenTicketTierCount = editingEvent
    ? Math.max(0, editingEvent.ticketTiers.length - 2)
    : 0;
  const imageCount = imageDrafts.length;

  const statusOptions = ['All', 'published', 'draft', 'sold_out', 'cancelled'];
  const categoryOptions = [
    'All',
    ...Array.from(new Set(events.map(event => event.category))),
  ];
  const parishOptions = [
    'All',
    ...Array.from(new Set(events.map(event => event.venue.parish))),
  ];
  const organizerOptions = [
    'All',
    ...new Set(events.map(event => event.organizer)),
  ];

  const now = Date.now();
  const nextSevenDaysEnd =
    Math.floor((now - 5 * 3_600_000) / dayInMs) * dayInMs +
    5 * 3_600_000 +
    7 * dayInMs;
  const attentionById = new Map(
    events.map(event => [event.id, getAttentionReasons(event, now)])
  );
  const scopeMatches: Record<EventScope, (event: EventRecord) => boolean> = {
    all: () => true,
    upcoming: event =>
      event.status !== 'cancelled' && Date.parse(event.startDate) >= now,
    past: event => Date.parse(event.endDate) <= now,
    next7: event =>
      event.status !== 'cancelled' &&
      Date.parse(event.startDate) >= now &&
      Date.parse(event.startDate) < nextSevenDaysEnd,
    drafts: event => event.status === 'draft',
    attention: event => Boolean(attentionById.get(event.id)?.length),
  };

  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('All');
    setCategoryFilter('All');
    setParishFilter('All');
    setOrganizerFilter('All');
  };

  const search = searchTerm.trim().toLowerCase();
  const filteredEvents = events.filter(event => {
    const matchesSearch =
      !search ||
      [
        event.title,
        event.summary,
        event.venue.name,
        event.venue.city,
        event.venue.parish,
        event.tags.join(' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(search);

    const matchesStatus =
      statusFilter === 'All' || event.status === statusFilter;

    const matchesCategory =
      categoryFilter === 'All' || event.category === categoryFilter;

    const matchesParish =
      parishFilter === 'All' || event.venue.parish === parishFilter;

    const matchesOrganizer =
      organizerFilter === 'All' || event.organizer === organizerFilter;

    return (
      scopeMatches[scope](event) &&
      matchesSearch &&
      matchesStatus &&
      matchesCategory &&
      matchesParish &&
      matchesOrganizer
    );
  });

  if (scope === 'past') filteredEvents.reverse();

  const handleChange =
    (field: keyof EventFormState) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value =
        field === 'featured'
          ? (event.target as HTMLInputElement).checked
          : event.target.value;

      setFormState(prev => ({
        ...prev,
        [field]: value,
      }));
    };

  React.useEffect(() => {
    imageDraftsRef.current = imageDrafts;
  }, [imageDrafts]);

  React.useEffect(
    () => () => {
      revokeImagePreviewUrls(imageDraftsRef.current);
    },
    []
  );

  const handleImageFilesChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!files.length) {
      return;
    }

    const invalidFile = files.find(file => !file.type.startsWith('image/'));

    if (invalidFile) {
      setFormError('Please choose image files only for event photos.');
      return;
    }

    const oversizedFile = files.find(
      file => file.size > maxEventImageSizeBytes
    );

    if (oversizedFile) {
      setFormError('Event images need to be 10MB or smaller.');
      return;
    }

    const nextImageDrafts: EventImageDraft[] = files.map(file => ({
      id: createEventImageDraftId(),
      type: 'new',
      file,
      url: URL.createObjectURL(file),
    }));

    setImageDrafts(prev => [...prev, ...nextImageDrafts]);
    setFormError(null);
  };

  const handleRemoveImage = (imageDraftId: string) => {
    setImageDrafts(prev => {
      const imageDraft = prev.find(item => item.id === imageDraftId);

      if (imageDraft?.type === 'new') {
        URL.revokeObjectURL(imageDraft.url);
      }

      return prev.filter(item => item.id !== imageDraftId);
    });
  };

  const handleSetCoverImage = (imageDraftId: string) => {
    setImageDrafts(prev => {
      const imageDraft = prev.find(item => item.id === imageDraftId);

      if (!imageDraft) {
        return prev;
      }

      return [imageDraft, ...prev.filter(item => item.id !== imageDraftId)];
    });
  };

  const resetForm = React.useCallback(() => {
    setFormState(createDefaultFormState());
    setEditingEvent(null);
    setFormError(null);
    setImageDrafts(prev => {
      revokeImagePreviewUrls(prev);
      return [];
    });
  }, []);

  const handleAddStart = React.useCallback(() => {
    resetForm();
    setEditorSection(undefined);
    setFeedback(null);
    setIsEditorOpen(true);
  }, [resetForm]);

  const handleEditStart = React.useCallback(
    (eventItem: EventRecord, section?: 'tickets') => {
      if (eventItem.source === 'sample') {
        return;
      }

      setEditingEvent(eventItem);
      setEditorSection(section);
      setFormState(mapEventToFormState(eventItem));
      setImageDrafts(prev => {
        revokeImagePreviewUrls(prev);
        return buildExistingImageDrafts(getEventImageUrls(eventItem));
      });
      setFormError(null);
      setFeedback(null);
      setIsEditorOpen(true);
    },
    []
  );

  React.useEffect(() => {
    const create = searchParams.get('create') === '1';
    const editId = searchParams.get('edit');
    if (!create && !editId) {
      consumedEditorIntent.current = undefined;
      return;
    }
    if (!create && (eventsLoading || eventsError)) return;
    const intent = create ? 'create' : `edit:${editId}`;
    if (consumedEditorIntent.current === intent) return;
    consumedEditorIntent.current = intent;

    if (create) handleAddStart();
    else {
      const event = events.find(item => item.id === editId);
      if (event)
        handleEditStart(
          event,
          searchParams.get('section') === 'tickets' ? 'tickets' : undefined
        );
      else setVisibilityError('This event is no longer available.');
    }
    const next = new URLSearchParams(searchParams);
    next.delete('create');
    next.delete('edit');
    next.delete('section');
    setSearchParams(next, { replace: true });
  }, [
    events,
    eventsLoading,
    eventsError,
    handleAddStart,
    handleEditStart,
    searchParams,
    setSearchParams,
  ]);

  const handleEditCancel = () => {
    resetForm();
    setIsEditorOpen(false);
  };

  const handleEditorClose = () => {
    if (isSaving) {
      return;
    }

    resetForm();
    setIsEditorOpen(false);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (
      !formState.title.trim() ||
      !formState.summary.trim() ||
      !formState.description.trim() ||
      !formState.venueName.trim()
    ) {
      setFormError('Please complete the main event details before saving.');
      return;
    }

    const startDate = new Date(formState.startDate);
    const endDate = new Date(formState.endDate);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError('Please provide a valid start and end time for the event.');
      return;
    }

    if (endDate.getTime() <= startDate.getTime()) {
      setFormError('The event end time needs to be later than the start time.');
      return;
    }

    if (!imageDrafts.length) {
      setFormError('Please upload at least one image for this event.');
      return;
    }

    try {
      setFormError(null);
      const newImageDrafts = imageDrafts.filter(
        (imageDraft): imageDraft is NewEventImageDraft =>
          imageDraft.type === 'new'
      );

      const uploadedImageUrls = newImageDrafts.length
        ? await uploadEventImagesMutation.mutateAsync(
            newImageDrafts.map(imageDraft => imageDraft.file)
          )
        : [];

      if (uploadedImageUrls.length !== newImageDrafts.length) {
        throw new Error('Not every event image produced a download URL.');
      }

      const uploadedImageUrlMap = new Map<string, string>(
        newImageDrafts.map((imageDraft, index) => [
          imageDraft.id,
          uploadedImageUrls[index] || '',
        ])
      );

      const finalImageUrls = imageDrafts
        .map(imageDraft =>
          imageDraft.type === 'existing'
            ? imageDraft.url
            : uploadedImageUrlMap.get(imageDraft.id) || ''
        )
        .filter(Boolean);

      if (finalImageUrls.length !== imageDrafts.length) {
        throw new Error('One or more event images could not be prepared.');
      }

      const payload: EventInput = {
        title: formState.title.trim(),
        summary: formState.summary.trim(),
        description: formState.description.trim(),
        images: finalImageUrls,
        startDate: toIsoString(formState.startDate),
        endDate: toIsoString(formState.endDate),
        category: formState.category,
        status: formState.status,
        ...(formState.status === 'sold_out' &&
        (!editingEvent || !isEventPublic(editingEvent))
          ? { hiddenFromGuests: true }
          : {}),
        featured: formState.featured,
        organizer: formState.organizer.trim() || 'Blue Kottage Events',
        venue: {
          name: formState.venueName.trim(),
          city: formState.city.trim(),
          parish: formState.parish.trim(),
          address: formState.address.trim(),
        },
        tags: splitCommaValues(formState.tags),
        perks: splitCommaValues(formState.perks),
        lineup: splitCommaValues(formState.lineup),
        ticketTiers: buildTicketTiers(formState, editingEvent?.ticketTiers),
        ticketUrl: formState.ticketUrl.trim() || undefined,
        website: formState.website.trim() || undefined,
      };

      if (editingEvent) {
        await updateEventMutation.mutateAsync({
          eventId: editingEvent.id,
          updates: payload,
        });
        setFeedback(`"${payload.title}" was updated successfully.`);
      } else {
        await addEventMutation.mutateAsync(payload);
        setFeedback('Event scaffold created successfully.');
      }

      resetForm();
      setIsEditorOpen(false);
    } catch (error) {
      console.error(error);
      setFormError(
        isEditing
          ? 'We could not update the event right now.'
          : 'We could not save the event right now.'
      );
    }
  };

  const handleQuickEventUpdate = async (
    updates: Partial<
      Pick<EventInput, 'featured' | 'status' | 'hiddenFromGuests'>
    >,
    successMessage: string
  ) => {
    if (!editingEvent) {
      return;
    }

    try {
      setFormError(null);
      await updateEventMutation.mutateAsync({
        eventId: editingEvent.id,
        updates,
      });

      setFormState(prev => ({
        ...prev,
        status: updates.status ?? prev.status,
        featured: updates.featured ?? prev.featured,
      }));
      setEditingEvent(prev =>
        prev
          ? {
              ...prev,
              ...updates,
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
      setFeedback(successMessage);
    } catch (error) {
      console.error(error);
      setFormError('We could not update the event right now.');
    }
  };

  const handleToggleVisibility = async (event: EventRecord) => {
    if (isSaving || eventsError || event.status === 'cancelled') return;

    const wasPublic = isEventPublic(event);
    const updates: Partial<EventInput> = { hiddenFromGuests: wasPublic };
    if (event.status === 'draft') updates.status = 'published';
    const message = `"${event.title}" was ${wasPublic ? 'unpublished' : 'published'}.`;

    if (event.id === editingEvent?.id) {
      await handleQuickEventUpdate(updates, message);
      return;
    }

    setFeedback(null);
    setVisibilityError(null);
    try {
      await updateEventMutation.mutateAsync({ eventId: event.id, updates });
      setFeedback(message);
    } catch {
      setVisibilityError(
        `Could not ${wasPublic ? 'unpublish' : 'publish'} "${event.title}". Try again.`
      );
    }
  };

  const handleToggleFeature = () => {
    const nextFeatured = !formState.featured;

    void handleQuickEventUpdate(
      { featured: nextFeatured },
      `"${formState.title}" was ${nextFeatured ? 'marked featured' : 'removed from featured events'}.`
    );
  };

  const handleMarkSoldOut = () => {
    void handleQuickEventUpdate(
      {
        status: 'sold_out',
        hiddenFromGuests: !editingEvent || !isEventPublic(editingEvent),
      },
      `"${formState.title}" was marked sold out.`
    );
  };

  const handleCancelEvent = () => {
    void handleQuickEventUpdate(
      { status: 'cancelled' },
      `"${formState.title}" was cancelled.`
    );
  };

  const handleDeleteEventStart = () => {
    if (!editingEvent) {
      return;
    }

    setEventPendingDelete(editingEvent);
  };

  const handleDeleteDialogClose = () => {
    if (deleteEventMutation.isPending) {
      return;
    }

    setEventPendingDelete(null);
  };

  const handleDeleteConfirm = async () => {
    if (!eventPendingDelete) {
      return;
    }

    try {
      await deleteEventMutation.mutateAsync(eventPendingDelete.id);
      setFeedback(`"${eventPendingDelete.title}" was deleted permanently.`);
      if (editingEvent?.id === eventPendingDelete.id) {
        resetForm();
        setIsEditorOpen(false);
      }
      setEventPendingDelete(null);
    } catch (error) {
      console.error(error);
      setFeedback('We could not delete the event right now.');
    }
  };

  const selectScope = (next: EventScope) => {
    clearFilters();
    setScope(next);
  };

  const attentionEvents = events.filter(scopeMatches.attention);
  const countFor = (key: EventScope) => events.filter(scopeMatches[key]).length;
  const { claims } = useUserClaims();
  const financeAllowed = mayViewFinance(claims);
  const desktop = useMediaQuery('(min-width:1100px)');
  const [sort, setSort] = React.useState('date');
  const [direction, setDirection] = React.useState<'asc' | 'desc'>('asc');
  const [page, setPage] = React.useState(0);
  const visibleEventIds = filteredEvents.map(event => event.id);
  const {
    data: finance,
    isFetching: salesLoading,
    isError: salesError,
  } = useEventFinance({}, financeAllowed);
  const useFinancialSort =
    financeAllowed && desktop && viewMode === 'table' && sort !== 'date';
  const records = useEventFinance(
    {
      from: 'all',
      sort,
      direction,
      page: useFinancialSort ? page : 0,
      eventIds: useFinancialSort
        ? visibleEventIds
        : viewMode === 'table'
          ? (direction === 'desc'
              ? [...visibleEventIds].reverse()
              : visibleEventIds
            ).slice(page * 20, page * 20 + 20)
          : visibleEventIds.slice(page * 20, page * 20 + 20),
    },
    financeAllowed && !!visibleEventIds.length
  );
  const sales =
    finance?.hasRecords || finance?.providerConnected ? finance.totals : null;
  const salesCaption = !financeAllowed
    ? 'Restricted'
    : salesLoading
      ? 'Loading'
      : salesError
        ? 'Unavailable'
        : 'No verified sales';
  const dataAvailable =
    records.data?.hasRecords || records.data?.providerConnected;
  const byFinanceId = new Map(
    (dataAvailable ? records.data?.eventRows || [] : []).map(row => [
      row.eventId,
      row,
    ])
  );
  const byEventId = new Map(filteredEvents.map(event => [event.id, event]));
  const localEvents =
    direction === 'desc' ? [...filteredEvents].reverse() : filteredEvents;
  const listEvents =
    useFinancialSort && records.data?.totalEvents === filteredEvents.length
      ? records.data.eventRows.flatMap(row => byEventId.get(row.eventId) || [])
      : localEvents.slice(page * 20, page * 20 + 20);
  React.useEffect(
    () => setPage(0),
    [
      scope,
      searchTerm,
      statusFilter,
      categoryFilter,
      parishFilter,
      organizerFilter,
      viewMode,
    ]
  );
  const nextSevenDayRange = new Intl.DateTimeFormat('en-JM', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/Jamaica',
  });
  const kpiItems: {
    key: string;
    label: string;
    value: string;
    caption: string;
    icon: React.ReactNode;
    scope?: EventScope;
    href?: string;
    hint?: string;
  }[] = [
    {
      key: 'upcoming',
      label: 'Upcoming',
      value:
        eventsLoading || eventsError
          ? '—'
          : countFor('upcoming').toLocaleString(),
      caption: 'Scheduled events',
      icon: <CalendarMonthOutlined />,
      scope: 'upcoming',
    },
    {
      key: 'next7',
      label: 'Next 7 days',
      value:
        eventsLoading || eventsError ? '—' : countFor('next7').toLocaleString(),
      caption: 'Starting soon',
      icon: <EventAvailableOutlined />,
      scope: 'next7',
      hint: `${nextSevenDayRange.format(now)} – ${nextSevenDayRange.format(nextSevenDaysEnd)} · Jamaica time`,
    },
    {
      key: 'tickets',
      label: 'Tickets sold',
      value: sales ? sales.paid.toLocaleString() : '\u2014',
      caption: sales ? 'Last 30 days' : salesCaption,
      icon: <ConfirmationNumberOutlined />,
      href: '/events/financial-statistics',
    },
    {
      key: 'sellThrough',
      label: 'Sell-through',
      value: percent(finance?.totals.sellThrough),
      caption:
        finance?.totals.sellThrough != null
          ? 'Upcoming paid capacity'
          : 'Capacity unavailable',
      icon: <PieChartOutline />,
      href: '/events/financial-statistics?tab=sales',
    },
    {
      key: 'revenue',
      label: 'BK contribution profit',
      value: compactJmd(sales?.profit),
      hint: formatJmd(sales?.profit),
      caption: sales?.pendingFees
        ? 'Processing fees pending'
        : sales
          ? 'Last 30 days'
          : salesCaption,
      icon: <PaidOutlined />,
      href: '/events/financial-statistics',
    },
  ];
  const recentUpdates = events
    .map(event => ({ event, time: Date.parse(event.updatedAt || '') }))
    .filter(({ time }) => Number.isFinite(time))
    .sort((first, second) => second.time - first.time)
    .slice(0, 3);
  const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const timeAgo = (time: number) => {
    const minutes = Math.round((time - now) / 60_000);
    if (Math.abs(minutes) < 60) return relativeTime.format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return relativeTime.format(hours, 'hour');
    return relativeTime.format(Math.round(hours / 24), 'day');
  };
  const ready = !eventsLoading && !eventsError;
  const filters: {
    label: string;
    value: string;
    options: string[];
    change: (value: string) => void;
  }[] = [
    {
      label: 'Status',
      value: statusFilter,
      options: statusOptions,
      change: setStatusFilter,
    },
    {
      label: 'Category',
      value: categoryFilter,
      options: categoryOptions,
      change: setCategoryFilter,
    },
    {
      label: 'Parish',
      value: parishFilter,
      options: parishOptions,
      change: setParishFilter,
    },
    {
      label: 'Organizer',
      value: organizerFilter,
      options: organizerOptions,
      change: setOrganizerFilter,
    },
  ];

  const renderEvent = (event: EventRecord) => (
    <EventRow
      key={event.id}
      event={event}
      isEditing={editingEvent?.id === event.id}
      onEdit={handleEditStart}
      attentionReasons={attentionById.get(event.id) || []}
      visibilityDisabled={isSaving}
      onToggleVisibility={handleToggleVisibility}
      financials={byFinanceId.get(event.id)}
      showFinancials={financeAllowed}
    />
  );

  const mobileNavigation = useOutletContext<React.ReactNode>();

  return (
    <Box
      className="em-page"
      sx={theme => ({
        '--em-ink': '#102536',
        '--em-muted': '#526575',
        '--em-blue': '#07839C',
        '--em-border': '#DCE5EC',
        '--em-soft': '#F2F6FA',
        '--em-paper': theme.palette.background.paper,
        '--em-warning': '#874900',
        '--em-warning-soft': '#FFF2DF',
        '--em-success': '#146344',
        '--em-success-soft': '#DDF3EA',
        '--em-icon-bg': '#E0F3F8',
        '--em-page-bg': '#F2F6FA',
        '--em-top-band': `${adminTokens.layout.topBandHeight}px`,
      })}
    >
      <Box component="header" className="em-hero">
        <div className="em-hero-leading">
          {mobileNavigation && (
            <Box className="em-hero-menu" sx={{ display: { md: 'none' } }}>
              {mobileNavigation}
            </Box>
          )}
          <span className="em-hero-icon" aria-hidden>
            <EventNoteOutlined />
          </span>
          <div className="em-hero-copy">
            <h1>Event Management</h1>
            <p className="em-hero-subtitle">
              Manage events, ticketing, sales and publishing.
            </p>
          </div>
        </div>
        <div className="em-hero-actions">
          {financeAllowed && (
            <Button
              component={Link}
              to="/events/financial-statistics"
              variant="outlined"
              className="em-hero-secondary"
              startIcon={<BarChartOutlined />}
            >
              Financial Statistics
            </Button>
          )}
          <Button
            variant="outlined"
            className="em-hero-secondary"
            startIcon={<FileDownloadOutlined />}
            disabled={!ready || !filteredEvents.length}
            onClick={() => exportEvents(filteredEvents)}
          >
            Export CSV
          </Button>
          <Button
            variant="contained"
            className="em-hero-primary"
            startIcon={<AddCircleOutline />}
            onClick={handleAddStart}
          >
            Create Event
          </Button>
        </div>
      </Box>

      <div className="em-body">
        <div className="em-kpis" role="group" aria-label="Event statistics">
          {kpiItems.map(item => {
            const content = (
              <>
                <span className="em-kpi-icon" aria-hidden>
                  {item.icon}
                </span>
                <span className="em-kpi-text">
                  <span className="em-kpi-label">{item.label}</span>
                  <span className="em-kpi-value">{item.value}</span>
                  <span className="em-kpi-caption">{item.caption}</span>
                </span>
              </>
            );
            return item.scope ? (
              <button
                key={item.key}
                type="button"
                className="em-kpi"
                aria-pressed={scope === item.scope}
                aria-label={`${item.label} ${item.value}`}
                title={item.hint}
                disabled={!ready}
                onClick={() => selectScope(item.scope as EventScope)}
              >
                {content}
              </button>
            ) : item.href && financeAllowed ? (
              <Link
                key={item.key}
                to={item.href}
                className="em-kpi"
                title={item.hint}
              >
                {content}
              </Link>
            ) : (
              <div key={item.key} className="em-kpi" title={item.hint}>
                {content}
              </div>
            );
          })}
        </div>
        {finance?.source === 'mock' && (
          <Alert severity="info">
            Financial metrics use development sample data.
          </Alert>
        )}
        {useFinancialSort &&
          records.data &&
          records.data.totalEvents !== filteredEvents.length && (
            <Alert severity="info">
              Financial sorting requires finance access for every event in this
              view. Narrow the library filters to your assigned events.
            </Alert>
          )}

        {feedback && (
          <Alert severity="info" onClose={() => setFeedback(null)}>
            {feedback}
          </Alert>
        )}
        {visibilityError && (
          <Alert severity="error" onClose={() => setVisibilityError(null)}>
            {visibilityError}
          </Alert>
        )}
        {eventsLoading && !eventsError && (
          <LinearProgress aria-label="Loading events" />
        )}
        {eventsError && (
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                disabled={eventsRefreshing}
                onClick={() => void reloadEvents()}
              >
                Retry
              </Button>
            }
          >
            Events could not be loaded.
          </Alert>
        )}

        {ready && (
          <div className="em-workspace">
            <Card
              className="em-library"
              component="section"
              aria-labelledby="em-library-title"
            >
              <div className="em-library-heading">
                <div>
                  <h2 id="em-library-title">Event library</h2>
                  <span className="em-quiet" role="status">
                    {filteredEvents.length}{' '}
                    {filteredEvents.length === 1 ? 'event' : 'events'} ·{' '}
                    {scopeLabels[scope]}
                  </span>
                </div>
                <div
                  className="em-view-switch"
                  role="group"
                  aria-label="Layout"
                >
                  <button
                    type="button"
                    aria-pressed={viewMode === 'table'}
                    onClick={() => setViewMode('table')}
                  >
                    <ViewListOutlined fontSize="small" aria-hidden />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'board'}
                    onClick={() => setViewMode('board')}
                  >
                    <ViewKanbanOutlined fontSize="small" aria-hidden />
                    <span>Board</span>
                  </button>
                </div>
              </div>

              <nav className="em-scopes" aria-label="Event views">
                {(['all', 'upcoming', 'drafts', 'past'] as const).map(key => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={scope === key}
                    onClick={() => selectScope(key)}
                  >
                    {scopeLabels[key]} <span>{countFor(key)}</span>
                  </button>
                ))}
              </nav>

              <AdminFilterBar>
                <TextField
                  size="small"
                  placeholder="Search events"
                  value={searchTerm}
                  onChange={event => setSearchTerm(event.target.value)}
                  inputProps={{ 'aria-label': 'Search events' }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />
                {filters.map(filter => (
                  <TextField
                    key={filter.label}
                    select
                    size="small"
                    label={filter.label}
                    value={filter.value}
                    onChange={event => filter.change(event.target.value)}
                  >
                    {filter.options.map(option => (
                      <MenuItem key={option} value={option}>
                        {filter.label === 'Status' && option !== 'All'
                          ? formatStatusLabel(option as EventStatus)
                          : option}
                      </MenuItem>
                    ))}
                  </TextField>
                ))}
                {(searchTerm ||
                  statusFilter !== 'All' ||
                  categoryFilter !== 'All' ||
                  parishFilter !== 'All' ||
                  organizerFilter !== 'All') && (
                  <Button size="small" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
              </AdminFilterBar>

              {!filteredEvents.length ? (
                <AdminEmptyState
                  title="No events in this view"
                  icon={<EventBusyOutlined />}
                >
                  Choose another view or adjust the filters.
                </AdminEmptyState>
              ) : viewMode === 'table' ? (
                <div className="em-list">
                  {desktop ? (
                    <TableContainer className="em-table-container">
                      <Table
                        className="em-table"
                        data-finance={financeAllowed || undefined}
                        size="small"
                        aria-label="Event library"
                      >
                        <colgroup>
                          <col />
                          <col className="em-col-date" />
                          {financeAllowed && (
                            <>
                              <col className="em-col-sold" />
                              <col className="em-col-rate" />
                              <col className="em-col-money" />
                              <col className="em-col-money" />
                            </>
                          )}
                          <col className="em-col-status" />
                          <col className="em-col-actions" />
                        </colgroup>
                        <TableHead>
                          <TableRow>
                            <TableCell>Event</TableCell>
                            {[
                              ['date', 'Date'],
                              ...(financeAllowed
                                ? [
                                    ['sold', 'Tickets sold'],
                                    ['sellThrough', '% sold'],
                                    ['gross', 'Gross sales'],
                                    ['profit', 'BK profit'],
                                  ]
                                : []),
                            ].map(([id, label]) => (
                              <TableCell
                                key={id}
                                sortDirection={sort === id ? direction : false}
                              >
                                <TableSortLabel
                                  title={
                                    id === 'profit'
                                      ? 'BK contribution profit'
                                      : undefined
                                  }
                                  active={sort === id}
                                  direction={sort === id ? direction : 'asc'}
                                  onClick={() => {
                                    setPage(0);
                                    setDirection(
                                      sort === id
                                        ? direction === 'asc'
                                          ? 'desc'
                                          : 'asc'
                                        : id === 'date'
                                          ? 'asc'
                                          : 'desc'
                                    );
                                    setSort(id);
                                  }}
                                >
                                  {label}
                                </TableSortLabel>
                              </TableCell>
                            ))}
                            <TableCell>Status</TableCell>
                            <TableCell>Actions</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {listEvents.map(event => {
                            const stats = byFinanceId.get(event.id);
                            const image = getEventImageUrls(event)[0];
                            const location =
                              getEventLocationLabel(event) || 'Location TBA';
                            const date = formatEventDateLabel(event);
                            const details =
                              '/events/' +
                              encodeURIComponent(event.id) +
                              '/details';
                            return (
                              <TableRow key={event.id} hover>
                                <TableCell>
                                  <div className="em-table-event">
                                    <span className="em-table-thumbnail">
                                      {image ? (
                                        <img
                                          src={image}
                                          loading="lazy"
                                          alt=""
                                        />
                                      ) : (
                                        <CalendarMonthOutlined
                                          fontSize="small"
                                          aria-hidden
                                        />
                                      )}
                                    </span>
                                    <div className="em-table-event-copy">
                                      <Link to={details} title={event.title}>
                                        {event.title}
                                      </Link>
                                      <span title={location}>{location}</span>
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell
                                  className="em-table-date"
                                  title={date}
                                >
                                  {date}
                                </TableCell>
                                {financeAllowed && (
                                  <>
                                    <TableCell>
                                      {stats?.sold ?? '—'} /{' '}
                                      {stats?.capacity ?? '—'}
                                    </TableCell>
                                    <TableCell>
                                      {percent(stats?.sellThrough)}
                                      {stats?.sellThrough != null && (
                                        <LinearProgress
                                          variant="determinate"
                                          value={Math.min(
                                            100,
                                            stats.sellThrough * 100
                                          )}
                                          aria-label={
                                            event.title + ' sell-through'
                                          }
                                        />
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      {formatJmd(stats?.totals.gross)}
                                    </TableCell>
                                    <TableCell>
                                      <Typography
                                        component="span"
                                        color={
                                          (stats?.totals.profit ?? 0) < 0
                                            ? 'error.dark'
                                            : 'inherit'
                                        }
                                        aria-label={
                                          (stats?.totals.profit ?? 0) < 0
                                            ? 'Loss ' +
                                              formatJmd(stats?.totals.profit)
                                            : undefined
                                        }
                                      >
                                        {formatJmd(stats?.totals.profit)}
                                      </Typography>
                                    </TableCell>
                                  </>
                                )}
                                <TableCell>
                                  <AdminStatusChip
                                    label={formatStatusLabel(event.status)}
                                    tone={
                                      event.status === 'published'
                                        ? 'success'
                                        : event.status === 'sold_out'
                                          ? 'warning'
                                          : 'neutral'
                                    }
                                  />
                                  <span className="em-table-visibility">
                                    {isEventPublic(event) ? 'Public' : 'Hidden'}
                                  </span>
                                </TableCell>
                                <TableCell>
                                  <div className="em-table-actions">
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      component={Link}
                                      to={details}
                                    >
                                      View details
                                    </Button>
                                    <EventVisibilityMenu
                                      event={event}
                                      disabled={isSaving}
                                      onToggleVisibility={
                                        handleToggleVisibility
                                      }
                                    />
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  ) : (
                    listEvents.map(renderEvent)
                  )}
                  {filteredEvents.length > 20 && (
                    <Pagination
                      page={page + 1}
                      count={Math.ceil(filteredEvents.length / 20)}
                      onChange={(_, value) => setPage(value - 1)}
                      aria-label="Event pages"
                    />
                  )}
                </div>
              ) : (
                <div className="em-board">
                  {(statusOptions.slice(1) as EventStatus[]).map(status => {
                    const column = filteredEvents
                      .slice(page * 20, page * 20 + 20)
                      .filter(event => event.status === status);
                    return (
                      <section className="em-board-column" key={status}>
                        <h3>
                          {formatStatusLabel(status)}{' '}
                          <span>{column.length}</span>
                        </h3>
                        {column.length ? (
                          column.map(renderEvent)
                        ) : (
                          <p className="em-quiet">No events</p>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
              {viewMode === 'board' && filteredEvents.length > 20 && (
                <Pagination
                  page={page + 1}
                  count={Math.ceil(filteredEvents.length / 20)}
                  onChange={(_, value) => setPage(value - 1)}
                  aria-label="Event board pages"
                />
              )}
            </Card>

            <aside className="em-rail" aria-label="Event operations">
              <section
                className="em-attention"
                aria-labelledby="em-attention-title"
              >
                <div className="em-attention-heading">
                  <span className="em-attention-icon" aria-hidden>
                    <WarningAmberOutlined fontSize="small" />
                  </span>
                  <h2 id="em-attention-title">Needs attention</h2>
                  <span className="em-attention-count">
                    {attentionEvents.length}
                  </span>
                </div>
                {attentionEvents.length ? (
                  <ul className="em-attention-list">
                    {attentionEvents.slice(0, 3).map(event => (
                      <li key={event.id}>
                        <button
                          type="button"
                          onClick={() => handleEditStart(event)}
                        >
                          {event.title}
                        </button>
                        <small>
                          {attentionById.get(event.id)?.join(' · ')}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="em-quiet">No issues to review.</p>
                )}
                <Button
                  size="small"
                  className="em-attention-link"
                  endIcon={<ChevronRight fontSize="small" />}
                  aria-pressed={scope === 'attention'}
                  onClick={() => selectScope('attention')}
                >
                  View attention queue
                </Button>
              </section>

              <section className="em-rail-card" aria-labelledby="em-shortcuts">
                <h2 id="em-shortcuts">Quick actions</h2>
                <button
                  className="em-rail-link"
                  type="button"
                  onClick={handleAddStart}
                >
                  <span className="em-rail-icon" aria-hidden>
                    <AddCircleOutline fontSize="small" />
                  </span>
                  <span className="em-rail-label">Create draft</span>
                  <ChevronRight fontSize="small" aria-hidden />
                </button>
                <button
                  className="em-rail-link"
                  type="button"
                  onClick={() => selectScope('drafts')}
                >
                  <span className="em-rail-icon" aria-hidden>
                    <DescriptionOutlined fontSize="small" />
                  </span>
                  <span className="em-rail-label">Review drafts</span>
                  <ChevronRight fontSize="small" aria-hidden />
                </button>
                <button
                  className="em-rail-link"
                  type="button"
                  disabled={!filteredEvents.length}
                  onClick={() => exportEvents(filteredEvents)}
                >
                  <span className="em-rail-icon" aria-hidden>
                    <FileDownloadOutlined fontSize="small" />
                  </span>
                  <span className="em-rail-label">Export current view</span>
                  <ChevronRight fontSize="small" aria-hidden />
                </button>
              </section>

              <section className="em-rail-card" aria-labelledby="em-updates">
                <h2 id="em-updates">Recent updates</h2>
                {recentUpdates.length ? (
                  <ul className="em-updates">
                    {recentUpdates.map(({ event, time }) => (
                      <li key={event.id}>
                        <span className="em-update-dot" aria-hidden />
                        <span className="em-update-text">
                          <button
                            type="button"
                            className="em-event-title"
                            onClick={() => handleEditStart(event)}
                          >
                            {event.title}
                          </button>
                          <time dateTime={new Date(time).toISOString()}>
                            {timeAgo(time)}
                          </time>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="em-quiet">No recent edits recorded.</p>
                )}
              </section>
            </aside>
          </div>
        )}
      </div>

      <EventEditorDrawer
        open={isEditorOpen}
        initialSection={editorSection}
        isSaving={isSaving}
        isEditing={isEditing}
        editingEvent={editingEvent}
        formState={formState}
        formError={formError}
        imageDrafts={imageDrafts}
        imageCount={imageCount}
        hiddenTicketTierCount={hiddenTicketTierCount}
        uploadImagesPending={uploadEventImagesMutation.isPending}
        onClose={handleEditorClose}
        onCancelEdit={handleEditCancel}
        onSubmit={handleSubmit}
        onFieldChange={handleChange}
        onImageFilesChange={handleImageFilesChange}
        onRemoveImage={handleRemoveImage}
        onSetCoverImage={handleSetCoverImage}
        onTogglePublish={() =>
          editingEvent && void handleToggleVisibility(editingEvent)
        }
        onToggleFeature={handleToggleFeature}
        onMarkSoldOut={handleMarkSoldOut}
        onCancelEvent={handleCancelEvent}
        onDeleteEvent={handleDeleteEventStart}
      />

      <Dialog
        open={!!eventPendingDelete}
        onClose={handleDeleteDialogClose}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Delete Event Permanently?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            {eventPendingDelete
              ? `This will permanently remove "${eventPendingDelete.title}" from the database.`
              : 'This will permanently remove this event from the database.'}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Drafting or cancelling keeps the event for records. Deletion cannot
            be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={handleDeleteDialogClose}
            disabled={deleteEventMutation.isPending}
          >
            Keep Event
          </Button>
          <Button
            onClick={handleDeleteConfirm}
            color="error"
            variant="contained"
            disabled={deleteEventMutation.isPending}
          >
            {deleteEventMutation.isPending
              ? 'Deleting...'
              : 'Delete Permanently'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
