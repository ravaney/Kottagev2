import type { ReactNode } from 'react';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Autocomplete,
  Avatar,
  Button,
  Checkbox,
  Chip,
  Drawer,
  FormControlLabel,
  IconButton,
  Menu,
  MenuItem,
  Popover,
  Skeleton,
  TextField,
  Tooltip,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Close,
  Favorite,
  FavoriteBorder,
  ForumOutlined,
  Refresh,
  ArrowBack,
  ShareOutlined,
  MoreHoriz,
  ChevronRight,
  ChevronLeft,
  EventOutlined,
  LocationOnOutlined,
  CampaignOutlined,
  ConfirmationNumberOutlined,
  SettingsOutlined,
  StarOutline,
  Check,
} from '@mui/icons-material';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { httpsCallable } from 'firebase/functions';
import { v4 as uuid } from 'uuid';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { functions } from '../../firebase';
import { useAuth } from '../../hooks/useAuth';
import { usePerks } from '../../hooks/usePerks';
import { isMockApiEnabled } from '../../mockApi/config';
import { formatEventStart } from './eventBrowse';
import { isEventClosedForGuestActions } from '../../hooks/eventHooks';
import type { EventRecord } from '../../hooks/eventHooks';
import { ChatIcon } from '../../icons/travel-icons/src';
import './IslandBuzz.css';
import './IslandBuzzSocial.css';
import { EventSelectionContext } from './EventSelectionContext';

type Post = {
  id: string;
  author: { uid: string; name: string };
  text: string;
  eventId: string;
  createdAt: number;
  deleted: boolean;
  official: boolean;
  organizer?: boolean;
  pinned: boolean;
  perkId?: string;
  mine: boolean;
  liked: boolean;
  likeCount: number;
  replies: Post[];
};
type Cursor = { time: number; id: string } | null;
type Page = {
  posts: Post[];
  cursor: Cursor;
  attendance: {
    interested: number;
    going: number;
    mine: string;
    public: boolean;
  } | null;
  canOrganize: boolean;
  canModerate: boolean;
};
const read = async (input: object): Promise<Page> => {
  if (isMockApiEnabled())
    return (await import('../../mockApi')).mockApi.readIslandBuzz(input);
  return (await httpsCallable<object, Page>(functions, 'islandBuzzRead')(input))
    .data;
};
const write = async (input: object) => {
  const payload = { ...input, requestId: uuid() };
  if (isMockApiEnabled())
    return (await import('../../mockApi')).mockApi.writeIslandBuzz(payload);
  return (await httpsCallable(functions, 'islandBuzzWrite')(payload)).data;
};
export const BuzzDiscussionContext = createContext<(id: string) => void>(
  () => {}
);
export function EventDiscussionButton({ eventId }: { eventId: string }) {
  const open = useContext(BuzzDiscussionContext);
  return (
    <Button
      size="small"
      startIcon={<ForumOutlined />}
      onClick={event => {
        event.stopPropagation();
        open(eventId);
      }}
    >
      Discussion
    </Button>
  );
}
function errorMessage(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (
    code === 'functions/not-found' ||
    code === 'functions/unavailable' ||
    code === 'functions/internal'
  )
    return 'Island Buzz is temporarily unavailable. Event discovery is still available.';
  return error instanceof Error
    ? error.message
    : 'Unable to complete this action. Please try again.';
}
function useBuzzAction() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: write,
    onMutate: async (input: object) => {
      const action = input as {
        action?: string;
        postId?: string;
        replyId?: string;
        text?: boolean;
      };
      if (action.action !== 'like') return;
      await cache.cancelQueries({ queryKey: ['island-buzz'] });
      const previous = cache.getQueriesData({ queryKey: ['island-buzz'] });
      const patch = (post: Post): Post => {
        if (post.id === (action.replyId || action.postId))
          return {
            ...post,
            liked: action.text === true,
            likeCount: Math.max(
              0,
              post.likeCount + Number(action.text === true) - Number(post.liked)
            ),
          };
        return { ...post, replies: post.replies.map(patch) };
      };
      previous.forEach(([key, value]) => {
        const data = value as { pages?: Page[] } | undefined;
        if (data && Array.isArray(data.pages))
          cache.setQueryData(key, {
            ...data,
            pages: data.pages.map(page => ({
              ...page,
              posts: page.posts.map(patch),
            })),
          });
      });
      return previous;
    },
    onError: (_error, _input, previous) =>
      previous?.forEach(([key, value]) => cache.setQueryData(key, value)),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['island-buzz'] });
    },
  });
}
function useSignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  return () =>
    navigate('/login', {
      state: {
        from: { pathname: location.pathname + location.search + location.hash },
      },
    });
}
function EventAttachment({
  event,
  onOpen,
  ticketAction = false,
}: {
  event: EventRecord;
  onOpen?: () => void;
  ticketAction?: boolean;
}) {
  const navigate = useNavigate();
  const selectEvent = useContext(EventSelectionContext);
  const [imageFailed, setImageFailed] = useState(false);
  const image = event.image || event.images?.[0];
  return (
    <button
      type="button"
      className="buzz-event-link"
      aria-label={`${ticketAction ? 'Get tickets for' : 'View'} ${event.title}`}
      onClick={
        onOpen ||
        (() =>
          selectEvent
            ? selectEvent(event.id)
            : navigate(`/Events/${encodeURIComponent(event.id)}`))
      }
    >
      {image && !imageFailed ? (
        <img
          src={image}
          alt=""
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="buzz-attachment-fallback">
          <EventOutlined />
        </div>
      )}
      <div>
        <span>EVENT</span>
        <strong>{event.title}</strong>
        <small>
          <EventOutlined />
          {formatEventStart(event.startDate)} &middot;{' '}
          {event.venue.city || 'Jamaica'}
        </small>
      </div>
      {ticketAction ? (
        <span className="buzz-attachment-cta">
          <ConfirmationNumberOutlined />
          Get Tickets
        </span>
      ) : (
        <ChevronRight />
      )}
    </button>
  );
}
function PerkClaimCard({ perkId, postId }: { perkId: string; postId: string }) {
  const { uid } = useAuth();
  const signIn = useSignIn();
  const { offers, perks, claimPerk, isMockMode } = usePerks();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const offer = offers.find(candidate => candidate.id === perkId);
  const claim = perks.find(perk => perk.offer.id === perkId);
  if (!isMockMode || !offer) return null;
  const closed =
    Date.parse(offer.validTo) < Date.now() ||
    offer.claimsUsed >= offer.claimLimit;
  const claimed = claim?.state === 'claimed';
  const claimOffer = async () => {
    if (!uid) {
      signIn();
      return;
    }
    setBusy(true);
    setNote('');
    try {
      await claimPerk(offer.id, postId);
    } catch (failure) {
      setNote(
        failure instanceof Error
          ? failure.message
          : 'This perk could not be claimed.'
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="buzz-perk">
      <div className="buzz-perk-text">
        <span className="buzz-perk-eyebrow">
          {offer.partnerCategory} &middot; {offer.city}
        </span>
        <strong>{offer.partnerName}</strong>
        <p>{offer.title}</p>
      </div>
      {claimed ? (
        <Link className="buzz-perk-wallet" to="/MyAccount/TicketsAndPerks">
          In your wallet <ChevronRight fontSize="small" />
        </Link>
      ) : (
        <Button
          size="small"
          variant="contained"
          disabled={busy || closed}
          onClick={() => void claimOffer()}
        >
          {closed ? 'Closed' : busy ? 'Claiming…' : 'Claim offer'}
        </Button>
      )}
      {note && <small className="buzz-perk-note">{note}</small>}
    </div>
  );
}
function Composer({
  eventId,
  events,
  officialAllowed,
  onSubmit,
  busy,
  drafts,
}: {
  eventId: string;
  events: EventRecord[];
  officialAllowed: boolean;
  onSubmit: (input: object) => Promise<unknown>;
  busy: boolean;
  drafts?: Map<string, string>;
}) {
  const [text, setText] = useState(() => drafts?.get(eventId || 'all') || '');
  const [linked, setLinked] = useState<EventRecord | null>(null);
  const [official, setOfficial] = useState(false);
  const [focused, setFocused] = useState(false);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const { firebaseUser } = useAuth();
  useEffect(() => {
    drafts?.set(eventId || 'all', text);
  }, [drafts, eventId, text]);
  return (
    <form
      className="buzz-composer"
      onSubmit={async event => {
        event.preventDefault();
        if (lock.current || busy || !text.trim()) return;
        lock.current = true;
        setError('');
        try {
          await onSubmit({
            action: 'create',
            text,
            eventId: eventId || linked?.id || '',
            official: !!eventId && official,
          });
          setText('');
          setLinked(null);
          setPicker(false);
          setFocused(false);
        } catch (failure) {
          setError(errorMessage(failure));
        } finally {
          lock.current = false;
        }
      }}
    >
      <div className="buzz-composer-input">
        <Avatar
          src={firebaseUser?.photoURL || undefined}
          alt=""
          className="buzz-self-avatar"
        >
          {firebaseUser?.displayName?.charAt(0) || 'Y'}
        </Avatar>
        <TextField
          multiline
          minRows={focused || text ? 2 : 1}
          maxRows={4}
          fullWidth
          placeholder="What's on your mind? Share an event, update or tip..."
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={e => setText(e.target.value)}
          slotProps={{
            htmlInput: {
              maxLength: 1200,
              'aria-label': official
                ? 'Share an official event update'
                : 'What is happening on the island?',
            },
          }}
          helperText={
            focused || text.length > 1100 ? `${text.length}/1,200` : undefined
          }
        />
      </div>
      {eventId && (
        <Chip
          className="buzz-auto-event"
          size="small"
          label={`Posting to: ${events.find(event => event.id === eventId)?.title || 'this event'}`}
        />
      )}
      {linked && !eventId && (
        <div className="buzz-picked-event">
          <Chip
            size="small"
            icon={<EventOutlined />}
            label={linked.title}
            onDelete={() => setLinked(null)}
          />
        </div>
      )}
      {picker && !eventId && (
        <Autocomplete
          size="small"
          options={events}
          getOptionLabel={event => event.title}
          value={linked}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_e, value) => {
            setLinked(value);
            setPicker(false);
          }}
          renderInput={params => (
            <TextField {...params} label="Find an event to share" autoFocus />
          )}
        />
      )}
      <div className="buzz-composer-toolbar">
        <div>
          {!eventId && (
            <Button
              size="small"
              startIcon={<EventOutlined />}
              aria-expanded={picker}
              onClick={() => setPicker(!picker)}
            >
              Event
            </Button>
          )}
        </div>
        <Button
          type="submit"
          variant="contained"
          disabled={busy || !text.trim()}
        >
          {busy ? 'Posting...' : 'Post'}
        </Button>
      </div>
      {officialAllowed && (
        <FormControlLabel
          control={
            <Checkbox
              checked={official}
              onChange={e => setOfficial(e.target.checked)}
              size="small"
            />
          }
          label="Official event update"
        />
      )}
      {error && <Alert severity="warning">{error}</Alert>}
    </form>
  );
}
function PostItem({
  post,
  parentId,
  uid,
  canModerate,
  canOrganize,
  act,
  busy,
  signIn,
  openEvent,
  events,
}: {
  post: Post;
  parentId?: string;
  uid: string | null;
  canModerate: boolean;
  canOrganize: boolean;
  act: (input: object) => Promise<unknown>;
  busy: boolean;
  signIn: () => void;
  openEvent: (id: string) => void;
  events: EventRecord[];
}) {
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(post.text);
  const [count, setCount] = useState(3);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const input = {
    postId: parentId || post.id,
    ...(parentId ? { replyId: post.id } : {}),
  };
  const run = async (action: string, value?: unknown) => {
    if (!uid) {
      signIn();
      return;
    }
    setError('');
    setMenu(null);
    try {
      await act({ ...input, action, text: value });
      return true;
    } catch (failure) {
      setError(errorMessage(failure));
      return false;
    }
  };
  const linkedEvent = events.find(event => event.id === post.eventId);
  const demoOrganizer = isMockApiEnabled() && post.organizer === true;
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - post.createdAt) / 60000)
  );
  const relative =
    minutes < 1
      ? 'Just now'
      : minutes < 60
        ? `${minutes}m ago`
        : minutes < 1440
          ? `${Math.floor(minutes / 60)}h ago`
          : new Date(post.createdAt).toLocaleDateString();
  const share = async () => {
    setMenu(null);
    const url = `${window.location.origin}${post.eventId ? `/Events/${encodeURIComponent(post.eventId)}?tab=discussion&buzz=${post.id}` : `/Events?buzz=${post.id}`}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Island Buzz', url });
      else {
        await navigator.clipboard.writeText(url);
        setError('Link copied.');
      }
    } catch (failure) {
      if ((failure as Error)?.name !== 'AbortError')
        setError('Could not share the link. Please copy the page address.');
    }
  };
  return (
    <article className={`buzz-post ${parentId ? 'buzz-reply' : ''}`}>
      <div className="buzz-author">
        <Avatar
          className="buzz-member-avatar"
          sx={{
            bgcolor: ['#e8f2e7', '#f8e7dc', '#e6edf8', '#f2e7f4'][
              post.author.name.charCodeAt(0) % 4
            ],
          }}
        >
          {demoOrganizer ? <CampaignOutlined /> : post.author.name.charAt(0)}
        </Avatar>
        <div>
          <div className="buzz-author-line">
            <strong>{post.author.name}</strong>
            <time
              dateTime={new Date(post.createdAt).toISOString()}
              title={new Date(post.createdAt).toLocaleString()}
            >
              {relative}
            </time>
          </div>
          <div className="buzz-author-detail">
            {post.official && (
              <Chip
                size="small"
                label={
                  demoOrganizer
                    ? 'Organizer'
                    : post.pinned
                      ? 'Pinned update'
                      : 'Official update'
                }
              />
            )}
            {linkedEvent && (
              <small>
                <LocationOnOutlined />
                {linkedEvent.venue.city || linkedEvent.venue.parish}
              </small>
            )}
          </div>
        </div>
        <IconButton
          size="small"
          aria-label={`Options for ${post.author.name}'s contribution`}
          aria-haspopup="menu"
          onClick={e => setMenu(e.currentTarget)}
        >
          <MoreHoriz />
        </IconButton>
        <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
          <MenuItem onClick={() => void share()}>Share discussion</MenuItem>
          {uid && !post.mine && !post.deleted && (
            <MenuItem
              onClick={() => {
                setMenu(null);
                const reason = window.prompt(
                  'Why are you reporting this contribution?'
                );
                if (reason?.trim()) void run('report', reason);
              }}
            >
              Report contribution
            </MenuItem>
          )}
          {post.mine && !post.deleted && (
            <MenuItem
              onClick={() => {
                setText(post.text);
                setEditing(true);
                setMenu(null);
              }}
            >
              Edit contribution
            </MenuItem>
          )}
          {post.mine && !post.deleted && (
            <MenuItem
              onClick={() => {
                setMenu(null);
                if (window.confirm('Delete your contribution?'))
                  void run('delete');
              }}
            >
              Delete contribution
            </MenuItem>
          )}
          {canModerate && (
            <MenuItem disabled={busy} onClick={() => void run('hide')}>
              Hide contribution
            </MenuItem>
          )}
          {canOrganize && post.official && !parentId && (
            <MenuItem
              disabled={busy}
              onClick={() => void run('pin', !post.pinned)}
            >
              {post.pinned ? 'Unpin update' : 'Pin update'}
            </MenuItem>
          )}
        </Menu>
      </div>
      <div className="buzz-post-content">
        {editing ? (
          <form
            onSubmit={async e => {
              e.preventDefault();
              if (await run('edit', text)) setEditing(false);
            }}
          >
            <TextField
              multiline
              fullWidth
              label="Edit your contribution"
              value={text}
              onChange={e => setText(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 1200 } }}
            />
            <Button type="submit" disabled={busy || !text.trim()}>
              Save
            </Button>
            <Button onClick={() => setEditing(false)}>Cancel</Button>
          </form>
        ) : (
          <p className="buzz-post-text">
            {post.deleted
              ? 'This contribution was deleted.'
              : expanded
                ? post.text
                : post.text.slice(0, 350)}
            {!post.deleted && post.text.length > 350 && (
              <Button size="small" onClick={() => setExpanded(!expanded)}>
                {expanded ? 'Show less' : 'Read more'}
              </Button>
            )}
          </p>
        )}
        {post.eventId &&
          !parentId &&
          (linkedEvent ? (
            <EventAttachment
              event={linkedEvent}
              ticketAction={
                !!demoOrganizer &&
                !isEventClosedForGuestActions(linkedEvent) &&
                linkedEvent.ticketTiers.some(tier => tier.remaining > 0)
              }
            />
          ) : (
            <p className="buzz-event-unavailable">
              Linked event is unavailable in this view.
            </p>
          ))}
        {post.perkId && !parentId && (
          <PerkClaimCard perkId={post.perkId} postId={post.id} />
        )}
      </div>
      {!post.deleted && (
        <div className="buzz-post-actions">
          <Button
            size="small"
            startIcon={post.liked ? <Favorite /> : <FavoriteBorder />}
            aria-label={`${post.liked ? 'Unlike' : 'Like'} contribution, ${post.likeCount} reactions`}
            aria-pressed={post.liked}
            disabled={busy}
            onClick={() => void run('like', !post.liked)}
          >
            {new Intl.NumberFormat('en', { notation: 'compact' }).format(
              post.likeCount
            )}
          </Button>
          {!parentId && (
            <Button
              size="small"
              startIcon={<ForumOutlined />}
              aria-label={`Comments, ${post.replies.length} replies`}
              aria-expanded={replying}
              onClick={() => setReplying(!replying)}
            >
              {post.replies.length}
            </Button>
          )}
          {!parentId && (
            <IconButton
              size="small"
              aria-label="Share discussion"
              onClick={() => void share()}
            >
              <ShareOutlined fontSize="small" />
            </IconButton>
          )}
          {post.eventId && !parentId && (
            <Button
              size="small"
              className="buzz-open-discussion"
              onClick={() => openEvent(post.eventId)}
            >
              Join in <ChevronRight fontSize="small" />
            </Button>
          )}
        </div>
      )}
      {error && (
        <Alert severity="info" onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {replying && (
        <div className="buzz-thread-replies">
          {post.replies.slice(0, count).map(item => (
            <PostItem
              key={item.id}
              post={item}
              parentId={post.id}
              uid={uid}
              canModerate={canModerate}
              canOrganize={false}
              act={act}
              busy={busy}
              signIn={signIn}
              openEvent={openEvent}
              events={events}
            />
          ))}
          {post.replies.length > count && (
            <Button size="small" onClick={() => setCount(count + 10)}>
              More replies
            </Button>
          )}
          {uid ? (
            <form
              className="buzz-reply-form"
              onSubmit={async e => {
                e.preventDefault();
                if (await run('reply', reply)) {
                  setReply('');
                }
              }}
            >
              <TextField
                multiline
                fullWidth
                size="small"
                label="Write a reply"
                value={reply}
                onChange={e => setReply(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 1200 } }}
              />
              <Button type="submit" disabled={busy || !reply.trim()}>
                Post reply
              </Button>
            </form>
          ) : (
            <Button size="small" onClick={signIn}>
              Sign in to reply
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
export function EventParticipation({
  eventId,
  onInvite,
}: {
  eventId: string;
  onInvite?: () => void;
}) {
  const [privacyAnchor, setPrivacyAnchor] = useState<HTMLElement | null>(null);
  const { uid } = useAuth();
  const signIn = useSignIn();
  const mutation = useBuzzAction();
  const postId = new URLSearchParams(useLocation().search).get('buzz') || '';
  const query = useInfiniteQuery({
    queryKey: ['island-buzz', uid, eventId, false, '', false, postId],
    initialPageParam: null as Cursor,
    queryFn: ({ pageParam }) =>
      read({ eventId, cursor: pageParam, updates: false, postId }),
    getNextPageParam: page => page.cursor || undefined,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const attendance = query.data?.pages[0]?.attendance;
  if (!attendance)
    return (
      <div className="ev-participation-status">
        {query.isLoading
          ? 'Loading community plans...'
          : 'Community plans are temporarily unavailable.'}
      </div>
    );
  const choose = (status: string, publicChoice = attendance.public) => {
    if (!uid) {
      signIn();
      return;
    }
    mutation.mutate({ action: 'rsvp', eventId, status, public: publicChoice });
  };
  return (
    <div className="ev-participation">
      <div className="ev-participation-meta">
        <small>
          {attendance.interested} publicly interested &middot;{' '}
          {attendance.going} publicly going
        </small>
        <IconButton
          aria-label="Attendance privacy settings"
          aria-haspopup="dialog"
          aria-expanded={!!privacyAnchor}
          onClick={e => setPrivacyAnchor(e.currentTarget)}
        >
          <SettingsOutlined />
        </IconButton>
      </div>
      <div className="ev-participation-actions">
        {['interested', 'going'].map(status => (
          <Button
            key={status}
            startIcon={status === 'going' ? <Check /> : <StarOutline />}
            variant={attendance.mine === status ? 'contained' : 'outlined'}
            aria-pressed={attendance.mine === status}
            disabled={mutation.isPending}
            onClick={() => choose(attendance.mine === status ? '' : status)}
          >
            {status === 'going' ? 'Going' : 'Interested'}
          </Button>
        ))}
        {onInvite && (
          <Button
            variant="outlined"
            startIcon={<ShareOutlined />}
            onClick={onInvite}
          >
            Invite
          </Button>
        )}
      </div>
      <Popover
        open={!!privacyAnchor}
        anchorEl={privacyAnchor}
        onClose={() => setPrivacyAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <div
          className="ev-privacy-popover"
          role="dialog"
          aria-label="Attendance privacy"
        >
          <strong>
            Attendance visibility: {attendance.public ? 'Public' : 'Private'}
          </strong>
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={attendance.public}
                disabled={!uid || !attendance.mine || mutation.isPending}
                onChange={e => choose(attendance.mine, e.target.checked)}
              />
            }
            label="Include my plans in public counts"
          />
          <p>Plans are not tickets. Private by default.</p>
        </div>
      </Popover>
      {mutation.error && (
        <Alert severity="warning">{errorMessage(mutation.error)}</Alert>
      )}
    </div>
  );
}
export function BuzzFeed({
  eventId = '',
  eventIds,
  events = [],
  active = true,
  onOpenEvent,
  updates = false,
  dock = false,
  filters,
  promo,
  showAttendance = true,
}: {
  eventId?: string;
  eventIds?: string[];
  events?: EventRecord[];
  active?: boolean;
  onOpenEvent?: (id: string) => void;
  updates?: boolean;
  dock?: boolean;
  filters?: ReactNode;
  promo?: ReactNode;
  showAttendance?: boolean;
}) {
  const { uid } = useAuth();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const mutation = useBuzzAction();
  const location = useLocation();
  const postId = new URLSearchParams(location.search).get('buzz') || '';
  const scope = eventIds ? [...eventIds].sort().join(',') : '';
  const scoped = eventIds !== undefined;
  const drafts = useRef(new Map<string, string>());
  const streamRef = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef(new Map<string, number>());
  const restoreScroll = useRef(true);
  const scrollKey = `${eventId}:${scoped}:${scope}:${postId}:${updates}`;
  useLayoutEffect(() => {
    const node = streamRef.current;
    const positions = scrollPositions.current;
    restoreScroll.current = true;
    return () => {
      if (node) positions.set(scrollKey, node.scrollTop);
    };
  }, [scrollKey]);
  const query = useInfiniteQuery({
    queryKey: ['island-buzz', uid, eventId, scoped, scope, updates, postId],
    initialPageParam: null as Cursor,
    queryFn: ({ pageParam }) =>
      read({
        eventId,
        ...(eventIds ? { eventIds } : {}),
        cursor: pageParam,
        updates,
        postId,
      }),
    getNextPageParam: page => page.cursor || undefined,
    enabled: active,
    retry: false,
    refetchOnWindowFocus: false,
  });
  useLayoutEffect(() => {
    if (!query.isLoading && restoreScroll.current && streamRef.current) {
      streamRef.current.scrollTop = scrollPositions.current.get(scrollKey) || 0;
      restoreScroll.current = false;
    }
  }, [scrollKey, query.isLoading, query.data]);
  const [newPosts, setNewPosts] = useState(false);
  const latest = useRef('');
  const refresh = () => {
    setNewPosts(false);
    void query.refetch();
  };
  useEffect(() => {
    latest.current = query.data?.pages[0]?.posts[0]?.id || '';
  }, [query.data]);
  useEffect(() => {
    if (!active || postId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void read({
        eventId,
        ...(scoped ? { eventIds: scope ? scope.split(',') : [] } : {}),
        updates,
      })
        .then(page => {
          if (page.posts[0]?.id && page.posts[0].id !== latest.current)
            setNewPosts(true);
        })
        .catch(() => {});
    }, 60000);
    return () => window.clearInterval(timer);
  }, [active, eventId, scope, updates, scoped, postId]);
  const data = query.data?.pages[0];
  const posts = query.data?.pages.flatMap(page => page.posts) || [];
  const attendance = data?.attendance;
  const [publicRsvp, setPublicRsvp] = useState(false);
  useEffect(() => setPublicRsvp(!!attendance?.public), [attendance?.public]);
  const openEvent =
    onOpenEvent ||
    (id => navigate(`/Events/${encodeURIComponent(id)}?tab=discussion`));
  return (
    <div className={`buzz-feed ${dock ? 'buzz-feed-docked' : ''}`}>
      <div className="buzz-feed-controls">
        {isMockApiEnabled() && (
          <Chip
            className="buzz-demo-label"
            size="small"
            label="Demo community · Sample conversations"
            sx={{ mb: 1, bgcolor: '#fff3dc', color: '#815c22', fontSize: 10 }}
          />
        )}
        {postId && (
          <Button
            size="small"
            startIcon={<ArrowBack />}
            onClick={() => {
              const next = new URLSearchParams(location.search);
              next.delete('buzz');
              navigate(
                { pathname: location.pathname, search: next.toString() },
                { replace: true, preventScrollReset: true }
              );
            }}
          >
            All conversations
          </Button>
        )}
        {showAttendance && eventId && attendance && (
          <div className="buzz-attendance">
            <strong>Will you be there?</strong>
            <p>Self-declared plans. This is not a ticket.</p>
            <div>
              {['interested', 'going'].map(status => (
                <Button
                  key={status}
                  size="small"
                  variant={
                    attendance.mine === status ? 'contained' : 'outlined'
                  }
                  disabled={mutation.isPending}
                  onClick={() =>
                    uid
                      ? mutation.mutate({
                          action: 'rsvp',
                          eventId,
                          status: attendance.mine === status ? '' : status,
                          public: publicRsvp,
                        })
                      : signIn()
                  }
                >
                  {status === 'going' ? 'Going' : 'Interested'}
                </Button>
              ))}
            </div>
            <small>
              {attendance.interested} publicly interested · {attendance.going}{' '}
              publicly going
            </small>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={publicRsvp}
                  onChange={event => {
                    setPublicRsvp(event.target.checked);
                    if (uid && attendance.mine)
                      mutation.mutate({
                        action: 'rsvp',
                        eventId,
                        status: attendance.mine,
                        public: event.target.checked,
                      });
                  }}
                />
              }
              label="Include my plans in public counts"
            />
          </div>
        )}
        {uid ? (
          <Composer
            key={eventId || 'all'}
            drafts={drafts.current}
            eventId={eventId}
            events={events}
            officialAllowed={!!data?.canOrganize}
            onSubmit={mutation.mutateAsync}
            busy={mutation.isPending}
          />
        ) : (
          <div className="buzz-signin">
            <Avatar className="buzz-self-avatar">?</Avatar>
            <div>
              <strong>What is on your mind?</strong>
              <p>Share an event, an update, or an island tip.</p>
            </div>
            <Button size="small" variant="contained" onClick={signIn}>
              Sign in to join
            </Button>
          </div>
        )}
        <div className="buzz-feed-toolbar">
          {filters || (
            <Chip
              className="buzz-latest-pill"
              label={updates ? 'Official updates' : 'Latest'}
              size="small"
            />
          )}
          <Tooltip title="Refresh conversations">
            <span>
              <IconButton
                size="small"
                aria-label="Refresh conversations"
                onClick={refresh}
                disabled={query.isFetching}
              >
                <Refresh fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </div>
      </div>
      <div
        ref={streamRef}
        className="buzz-feed-stream"
        tabIndex={dock ? 0 : undefined}
        aria-label={dock ? 'Community conversations' : undefined}
      >
        {promo}
        {newPosts && (
          <Button fullWidth onClick={refresh}>
            New posts · Refresh
          </Button>
        )}
        {query.isLoading && (
          <div
            className="buzz-loading"
            role="status"
            aria-label="Loading the conversation"
          >
            {[0, 1, 2].map(i => (
              <div key={i}>
                <Skeleton variant="circular" width={36} height={36} />
                <div>
                  <Skeleton width="60%" />
                  <Skeleton />
                  <Skeleton width="80%" />
                </div>
              </div>
            ))}
          </div>
        )}
        {query.error ? (
          <Alert
            severity="info"
            action={
              <Button size="small" onClick={refresh}>
                Retry
              </Button>
            }
          >
            {errorMessage(query.error)}
          </Alert>
        ) : !query.isLoading && !posts.length ? (
          <div className="buzz-empty">
            <ChatIcon size={38} color="#007BA7" />
            <strong>
              {eventId
                ? 'Start the conversation'
                : eventIds
                  ? 'It is quiet in this corner of the island'
                  : 'Be the first voice on the island'}
            </strong>
            <p>
              {updates
                ? 'Official updates will appear here when the event team shares them.'
                : 'Share a question, a recommendation, or something you are looking forward to.'}
            </p>
          </div>
        ) : null}
        {mutation.error && (
          <Alert severity="warning" onClose={() => mutation.reset()}>
            {errorMessage(mutation.error)}
          </Alert>
        )}
        {posts.map(post => (
          <PostItem
            key={post.id}
            post={post}
            uid={uid}
            canModerate={!!data?.canModerate}
            canOrganize={!!data?.canOrganize}
            act={mutation.mutateAsync}
            busy={mutation.isPending}
            signIn={signIn}
            openEvent={openEvent}
            events={events}
          />
        ))}
        {query.hasNextPage && (
          <Button
            fullWidth
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? 'Loading...' : 'More conversations'}
          </Button>
        )}
        {!eventId && events.length > 0 && (
          <div className="buzz-explore">
            <strong>Your next island moment</strong>
            <p>
              Keep the conversation going. Find something to look forward to.
            </p>
            <EventAttachment event={events[0]} />
          </div>
        )}
      </div>
    </div>
  );
}
export function IslandBuzzDock({
  events,
  matchedIds,
  contextual,
  scopeLabel,
  eventId,
  setEventId,
  expanded,
  setExpanded,
  defaultIslandWide = false,
  detailEventId = '',
}: {
  events: EventRecord[];
  matchedIds: string[];
  contextual: boolean;
  scopeLabel: string;
  eventId: string;
  setEventId: (id: string) => void;
  expanded: boolean;
  setExpanded: (value: boolean) => void;
  defaultIslandWide?: boolean;
  detailEventId?: string;
}) {
  const theme = useTheme();
  const wide = useMediaQuery('(min-width: 1200px)');
  const [drawer, setDrawer] = useState(false);
  const [allJamaica, setAllJamaica] = useState(defaultIslandWide);
  const selectEvent = useContext(EventSelectionContext);
  const [detailScope, setDetailScope] = useState({ id: '', all: false });
  const detailAll = detailScope.id === detailEventId && detailScope.all;
  const activeEventId = detailEventId
    ? detailAll
      ? ''
      : detailEventId
    : eventId;
  const openThread = (id: string) => {
    if (detailEventId) {
      selectEvent?.(id);
      setDetailScope({ id, all: false });
    } else setEventId(id);
  };
  const sharedPost = new URLSearchParams(useLocation().search).get('buzz');
  useEffect(() => {
    if ((eventId || sharedPost) && !wide && expanded) setDrawer(true);
  }, [eventId, sharedPost, wide, expanded]);
  const event = events.find(
    item => item.id === (detailEventId || activeEventId)
  );
  const filters = (
    <div className="buzz-filter-pills" aria-label="Community feed filters">
      {detailEventId ? (
        <>
          <Button
            size="small"
            variant={!detailAll ? 'contained' : 'outlined'}
            aria-pressed={!detailAll}
            onClick={() => setDetailScope({ id: detailEventId, all: false })}
          >
            This event
          </Button>
          <Button
            size="small"
            variant={detailAll ? 'contained' : 'outlined'}
            aria-pressed={detailAll}
            onClick={() => setDetailScope({ id: detailEventId, all: true })}
          >
            All Jamaica
          </Button>
        </>
      ) : (
        <Chip size="small" className="buzz-latest-pill" label="Latest" />
      )}
      {!detailEventId && contextual && (
        <Button
          size="small"
          variant="outlined"
          onClick={() => setAllJamaica(!allJamaica)}
        >
          {allJamaica ? 'Follow discovery filters' : 'All Jamaica'}
        </Button>
      )}
      {!detailEventId && !contextual && (
        <Chip size="small" className="buzz-scope-pill" label="All Jamaica" />
      )}
      {!detailEventId && contextual && !allJamaica && (
        <Chip
          size="small"
          className="buzz-context-pill"
          label={scopeLabel}
          onDelete={() => setAllJamaica(true)}
        />
      )}
    </div>
  );
  const promo =
    !detailEventId && !activeEventId && (wide ? expanded : drawer) ? (
      <section className="buzz-promo" aria-label="Island Buzz video">
        <div className="buzz-promo-title">
          <strong>The island is calling</strong>
          <span>ISLAND BUZZ</span>
        </div>
        <video
          src="/media/island-buzz-promo.mp4"
          autoPlay
          muted
          loop
          playsInline
          controls
          preload="metadata"
          aria-label="Island Buzz entertainment promo"
        >
          Your browser does not support this video.
        </video>
        <p>Tap the speaker for sound.</p>
      </section>
    ) : undefined;
  const contents = (
    <div className="buzz-panel" data-theme={theme.palette.mode}>
      <header className="buzz-header">
        <div className="buzz-brand">
          <ChatIcon size={34} color="#007C99" />
          <div>
            <h2>
              Island Buzz
              <span className="buzz-spark" aria-hidden="true">
                ✦
              </span>
            </h2>
            <p>The island is talking &mdash; join the conversation.</p>
          </div>
        </div>
        <IconButton
          aria-label={wide ? 'Collapse Island Buzz' : 'Close Island Buzz'}
          aria-expanded={expanded}
          onClick={() => {
            if (wide) setExpanded(false);
            else {
              setDrawer(false);
              setExpanded(false);
            }
          }}
        >
          {wide ? <ChevronRight /> : <Close />}
        </IconButton>
        <svg className="buzz-leaf" viewBox="0 0 90 65" aria-hidden="true">
          <path
            d="M88 0Q35 0 30 60Q53 22 88 0M90 4Q48 10 60 62Q66 29 90 4M85 0Q23-5 4 31Q49 14 85 0"
            fill="currentColor"
          />
        </svg>
      </header>
      {(detailEventId || activeEventId) && (
        <div className="buzz-discussion-heading">
          {!detailEventId && (
            <Button
              size="small"
              startIcon={<ArrowBack />}
              onClick={() => setEventId('')}
            >
              Back to community
            </Button>
          )}
          <small>
            {detailAll ? 'Island-wide conversation' : 'Talking about'}
          </small>
          <strong>
            {detailAll ? 'All Jamaica' : event?.title || 'Event discussion'}
          </strong>
        </div>
      )}
      <BuzzFeed
        dock
        showAttendance={!detailEventId}
        eventId={activeEventId}
        eventIds={
          !detailEventId && !activeEventId && contextual && !allJamaica
            ? matchedIds
            : undefined
        }
        events={events}
        active={wide ? expanded : drawer}
        onOpenEvent={openThread}
        filters={detailEventId || !activeEventId ? filters : undefined}
        promo={promo}
      />
    </div>
  );
  if (!wide)
    return (
      <>
        <Button
          className="buzz-mobile-launch"
          startIcon={<ChatIcon size={22} color="#007BA7" />}
          onClick={() => setDrawer(true)}
        >
          Island Buzz <span>The island is talking</span>
        </Button>
        <Drawer
          anchor="right"
          open={drawer}
          onClose={() => {
            setDrawer(false);
            setExpanded(false);
          }}
          ModalProps={{ keepMounted: true }}
          slotProps={{
            paper: {
              className: 'buzz-mobile-paper',
              role: 'dialog',
              'aria-modal': true,
              'aria-label': 'Island Buzz',
            },
          }}
        >
          {contents}
        </Drawer>
      </>
    );
  return (
    <aside
      className={`buzz-dock ${expanded ? '' : 'buzz-collapsed'}`}
      aria-label="Island Buzz community"
    >
      <div hidden={!expanded} className="buzz-expanded-content">
        {contents}
      </div>
      {!expanded && (
        <button
          className="buzz-rail"
          aria-label="Expand Island Buzz"
          aria-expanded={false}
          onClick={() => setExpanded(true)}
        >
          <ChevronLeft />
          <ChatIcon size={30} color="#007C99" />
          <span>Island Buzz</span>
        </button>
      )}
    </aside>
  );
}
export function EventCommunity({
  event,
  updates = false,
}: {
  event: EventRecord;
  updates?: boolean;
}) {
  const theme = useTheme();
  return (
    <section
      className="event-community"
      data-theme={theme.palette.mode}
      id="discussion"
    >
      <div className="ed-section-heading">
        <div>
          <p className="events-eyebrow">EXPERIENCE IT TOGETHER</p>
          <h2>{updates ? 'From the event team' : 'Join the conversation'}</h2>
          <p>Ask the community. Hear from the organizer. Make a plan.</p>
        </div>
        <ChatIcon size={40} color="#007BA7" />
      </div>
      <BuzzFeed
        showAttendance={false}
        eventId={event.id}
        events={[event]}
        updates={updates}
      />
    </section>
  );
}
export function BuzzModerationQueue() {
  const query = useQuery({
    queryKey: ['island-buzz', 'reports'],
    queryFn: async () => {
      if (isMockApiEnabled())
        return (await import('../../mockApi')).mockApi.listIslandBuzzReports();
      return (
        await httpsCallable<
          object,
          {
            items: {
              id: string;
              post: Post | null;
              hidden: boolean;
              reports: Record<string, { reason: string }>;
            }[];
          }
        >(
          functions,
          'islandBuzzReports'
        )({})
      ).data;
    },
    retry: false,
  });
  const mutation = useBuzzAction();
  return (
    <section>
      <h2>Island Buzz reports</h2>
      {query.error && (
        <Alert severity="warning">{errorMessage(query.error)}</Alert>
      )}
      {query.data?.items.map(item => (
        <article className="buzz-post" key={item.id}>
          <strong>
            {item.post?.author.name || 'Unavailable contribution'}
          </strong>
          <p>{item.post?.text}</p>
          {Object.values(item.reports).map((report, index) => (
            <p key={index}>{report.reason}</p>
          ))}
          <Button
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate({
                action: item.hidden ? 'restore' : 'hide',
                postId: item.id,
              })
            }
          >
            {item.hidden ? 'Restore' : 'Hide contribution'}
          </Button>
        </article>
      ))}
      {query.data?.items.length === 0 && <p>No reports to review.</p>}
      {mutation.error && (
        <Alert severity="warning">{errorMessage(mutation.error)}</Alert>
      )}
    </section>
  );
}
