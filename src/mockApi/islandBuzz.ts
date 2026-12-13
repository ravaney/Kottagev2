import { getMockDataset } from './dataset';
import { createPartnerOffers } from './partnerOffers';
import { MOCK_ADMIN_UID } from './session';

type Author = { uid: string; name: string };
type Post = {
  id: string;
  author: Author;
  text: string;
  eventId: string;
  createdAt: number;
  deleted: boolean;
  hidden?: boolean;
  official: boolean;
  organizer?: boolean;
  pinned: boolean;
  perkId?: string;
  likes: string[];
  replies: Post[];
};
type Input = {
  eventId?: string;
  eventIds?: string[];
  postId?: string;
  replyId?: string;
  cursor?: { time: number; id: string } | null;
  updates?: boolean;
  requestId?: string;
  action?: string;
  text?: string | boolean;
  status?: string;
  public?: boolean;
  official?: boolean;
};
type Attendance = { status: string; public: boolean };
type PublicPost = Omit<Post, 'likes' | 'hidden' | 'replies'> & {
  mine: boolean;
  liked: boolean;
  likeCount: number;
  replies: PublicPost[];
};
const actors = [
  'Amara',
  'Devon',
  'Nia',
  'Kai',
  'Simone',
  'Andre',
  'Talia',
  'Micah',
].map((name, index) => ({ uid: `demo-community-${index}`, name }));
const self: Author = { uid: MOCK_ADMIN_UID, name: 'You · Demo account' };
const prompts = [
  'Who else is making a weekend of this? Would love to meet a few people before it starts.',
  'This looks like my kind of afternoon. Any recommendations for somewhere to eat nearby?',
  'Planning a little trip with friends. Anyone coming from Kingston and making a day of it?',
  'First time exploring this part of the island. What else should we add to the itinerary?',
  'The best plans start with good company. Who is bringing their crew along?',
  'Really looking forward to this one. Is anyone staying in the area for the weekend?',
];
let posts: Post[] | undefined;
const attendance: Record<string, Record<string, Attendance>> = {};
const reports: Record<
  string,
  Record<string, { reason: string; replyId: string }>
> = {};
const completed = new Set<string>();
const wait = () => new Promise(resolve => setTimeout(resolve, 90));
function inventory() {
  return getMockDataset().events.filter(
    event =>
      !event.hiddenFromGuests &&
      ['published', 'sold_out'].includes(event.status)
  );
}
function feed() {
  if (posts) return posts;
  const now = Date.now();
  const events = inventory().filter(event =>
    event.id.startsWith('mock-discovery-')
  );
  const offers = createPartnerOffers();
  posts = events.map((event, index) => {
    const official = index % 4 === 0;
    const id = `demo-buzz-${String(index + 1).padStart(3, '0')}`;
    const createdAt =
      index === 0 ? now - 30000 : now - (index * 13 + 2) * 60000;
    const organizer = {
      uid: `mock-organizer-${event.venue.city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: event.organizer,
    };
    const title = event.title.split(' · ')[0];
    const announcements = [
      `A little preview of ${title}: ${event.summary} We are getting everything ready at ${event.venue.name}. Drop your questions below and our team will help you plan your visit.`,
      event.status === 'sold_out'
        ? `${title} is sold out! Thank you for the support. Keep an eye on this thread for event-day updates.`
        : `Planning to join us at ${title}? ${event.ticketTiers.some(tier => tier.price === 0 && /free/i.test(tier.name)) ? 'Free entry is available.' : 'Tickets are available now.'} Open the event below for ticket options, times, and everything you need to know.`,
      `Your event-day reminder for ${title}: we will see you at ${event.venue.name}, ${event.venue.city}. Doors open 30 minutes before the listed start time. Bring your crew and make a day of it!`,
      `${title} is coming together! We would love to hear what you are most looking forward to. Leave a comment, share the event with a friend, and join the conversation.`,
    ];
    attendance[event.id] = Object.fromEntries(
      actors
        .slice(0, 3 + (index % 5))
        .map((actor, i) => [
          actor.uid,
          { status: i % 2 ? 'interested' : 'going', public: true },
        ])
    );
    return {
      id,
      author: official ? organizer : actors[index % actors.length],
      text: official
        ? announcements[Math.floor(index / 4) % announcements.length]
        : prompts[index % prompts.length],
      eventId: event.id,
      createdAt,
      deleted: false,
      official,
      organizer: official,
      pinned: official && index === 0,
      perkId:
        official && index % 8 === 0
          ? offers[(index / 8) % offers.length].id
          : undefined,
      likes: actors.slice(0, 2 + (index % 6)).map(actor => actor.uid),
      replies:
        index % 3 === 0
          ? [
              {
                id: `${id}-reply`,
                author: actors[(index + 2) % actors.length],
                text: 'We are going too! Thinking of getting there early and exploring the area first.',
                eventId: event.id,
                createdAt: createdAt + 60000,
                deleted: false,
                official: false,
                pinned: false,
                likes: [actors[0].uid],
                replies: [],
              },
            ]
          : [],
    };
  });
  posts.unshift({
    id: 'demo-island-welcome',
    author: actors[2],
    text: 'A weekend with no plans is a weekend full of possibilities. Beach in the morning, local food for lunch, live music after sunset. What is everyone getting up to across Jamaica?',
    eventId: '',
    createdAt: now - 60000,
    deleted: false,
    official: false,
    pinned: false,
    likes: actors.slice(0, 6).map(actor => actor.uid),
    replies: [],
  });
  return posts;
}
function expose(post: Post): PublicPost {
  return {
    id: post.id,
    author: post.author,
    text: post.deleted ? '' : post.text,
    eventId: post.eventId,
    createdAt: post.createdAt,
    deleted: post.deleted,
    official: post.official,
    organizer: !!post.organizer,
    pinned: post.pinned,
    perkId: post.perkId,
    mine: post.author.uid === MOCK_ADMIN_UID,
    liked: post.likes.includes(MOCK_ADMIN_UID),
    likeCount: post.likes.length,
    replies: post.replies.filter(reply => !reply.hidden).map(expose),
  };
}
function requireEvent(id: string) {
  const event = inventory().find(item => item.id === id);
  if (!event) throw new Error('This demo event is unavailable.');
  return event;
}
function text(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 1200)
    throw new Error('Write between 1 and 1,200 characters.');
  return value.trim();
}
export async function readMockBuzz(input: Input) {
  await wait();
  const eligible = new Set(inventory().map(event => event.id));
  let rows = feed().filter(
    post =>
      !post.hidden &&
      (!post.eventId || eligible.has(post.eventId)) &&
      (!input.eventId || post.eventId === input.eventId) &&
      (!input.eventIds || input.eventIds.includes(post.eventId)) &&
      (!input.updates || post.official) &&
      (!input.postId || post.id === input.postId)
  );
  rows = rows.sort(
    (a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)
  );
  if (input.cursor)
    rows = rows.filter(
      post =>
        post.createdAt < input.cursor!.time ||
        (post.createdAt === input.cursor!.time && post.id < input.cursor!.id)
    );
  const page = rows.slice(0, 15);
  const last = page[page.length - 1];
  const actorsForEvent = attendance[input.eventId || ''] || {};
  const publicActors = Object.values(actorsForEvent).filter(
    actor => actor.public
  );
  return {
    posts: page.map(expose),
    cursor:
      rows.length > 15 && last ? { time: last.createdAt, id: last.id } : null,
    attendance: input.eventId
      ? {
          interested: publicActors.filter(
            actor => actor.status === 'interested'
          ).length,
          going: publicActors.filter(actor => actor.status === 'going').length,
          mine: actorsForEvent[MOCK_ADMIN_UID]?.status || '',
          public: !!actorsForEvent[MOCK_ADMIN_UID]?.public,
        }
      : null,
    canOrganize:
      !!input.eventId &&
      requireEvent(input.eventId).createdBy === MOCK_ADMIN_UID,
    canModerate: true,
  };
}
export async function writeMockBuzz(input: Input) {
  await wait();
  feed();
  if (input.requestId && completed.has(input.requestId))
    return { success: true };
  const now = Date.now();
  if (input.action === 'rsvp') {
    const id = requireEvent(input.eventId || '').id;
    if (!['', 'interested', 'going'].includes(input.status || ''))
      throw new Error('Invalid attendance choice.');
    (attendance[id] ||= {})[MOCK_ADMIN_UID] = {
      status: input.status || '',
      public: input.public === true,
    };
  } else if (input.action === 'create') {
    if (input.eventId) requireEvent(input.eventId);
    if (
      input.official &&
      (!input.eventId ||
        requireEvent(input.eventId).createdBy !== MOCK_ADMIN_UID)
    )
      throw new Error('Official updates require event ownership.');
    posts!.unshift({
      id: `demo-post-${input.requestId || now}`,
      author: self,
      text: text(input.text),
      eventId: input.eventId || '',
      createdAt: now,
      deleted: false,
      official: !!input.official,
      pinned: false,
      likes: [],
      replies: [],
    });
  } else {
    const parent = posts!.find(post => post.id === input.postId);
    const target = input.replyId
      ? parent?.replies.find(reply => reply.id === input.replyId)
      : parent;
    if (!parent || !target)
      throw new Error('This demo contribution is unavailable.');
    if (input.action === 'reply')
      parent.replies.push({
        id: `demo-reply-${input.requestId || now}`,
        author: self,
        text: text(input.text),
        eventId: parent.eventId,
        createdAt: now,
        deleted: false,
        official: false,
        pinned: false,
        likes: [],
        replies: [],
      });
    else if (input.action === 'like')
      target.likes = [
        ...target.likes.filter(uid => uid !== MOCK_ADMIN_UID),
        ...(input.text === true ? [MOCK_ADMIN_UID] : []),
      ];
    else if (input.action === 'hide' || input.action === 'restore')
      target.hidden = input.action === 'hide';
    else if (input.action === 'report')
      (reports[parent.id] ||= {})[MOCK_ADMIN_UID] = {
        reason: text(input.text),
        replyId: input.replyId || '',
      };
    else if (input.action === 'pin') {
      if (
        !target.official ||
        !target.eventId ||
        requireEvent(target.eventId).createdBy !== MOCK_ADMIN_UID
      )
        throw new Error('Official updates only.');
      target.pinned = input.text === true;
    } else if (input.action === 'edit' || input.action === 'delete') {
      if (target.author.uid !== MOCK_ADMIN_UID)
        throw new Error('You can only change your own contribution.');
      if (input.action === 'delete') {
        target.deleted = true;
        target.text = '';
      } else target.text = text(input.text);
    } else throw new Error('Unsupported demo action.');
  }
  if (input.requestId) completed.add(input.requestId);
  return { success: true };
}
export async function readMockBuzzReports() {
  await wait();
  return {
    items: Object.entries(reports).map(([id, reasons]) => {
      const post = feed().find(item => item.id === id);
      return {
        id,
        reports: reasons,
        post: post ? expose(post) : null,
        hidden: !!post?.hidden,
      };
    }),
  };
}
