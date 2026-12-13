import { getMockDataset } from './dataset';
import { readMockBuzz, writeMockBuzz } from './islandBuzz';

test('curated mock inventory covers every category with public upcoming events and explicit prices', () => {
  const events = getMockDataset().events.filter(event => event.id.startsWith('mock-discovery-'));
  expect(events).toHaveLength(60);
  expect(new Set(events.map(event => event.category)).size).toBe(10);
  for (const category of new Set(events.map(event => event.category))) {
    expect(events.some(event => event.category === category && event.status === 'published' && Date.parse(event.endDate) > Date.now())).toBe(true);
  }
  expect(events.every(event => event.currency === 'JMD' && event.ticketTiers.length > 0)).toBe(true);
});
test('demo feed paginates and scopes to canonical event discussions', async () => {
  const first = await readMockBuzz({});
  expect(first.posts.length).toBe(15); expect(first.cursor).not.toBeNull();
  const next = await readMockBuzz({ cursor: first.cursor });
  expect(next.posts.some(post => first.posts.some(previous => previous.id === post.id))).toBe(false);
  const eventId = first.posts.find(post => post.eventId)!.eventId;
  const thread = await readMockBuzz({ eventId });
  expect(thread.posts.length).toBeGreaterThan(0);
  expect(thread.posts.every(post => post.eventId === eventId)).toBe(true);
  expect((await readMockBuzz({ eventIds: [] })).posts).toHaveLength(0);
});

test('organizer announcements appear near the top with the linked event organizer identity', async () => {
  const page = await readMockBuzz({});
  expect(page.posts[0].organizer).toBe(true);
  const announcements = page.posts.filter(post => post.organizer);
  expect(announcements.length).toBeGreaterThanOrEqual(3);
  for (const post of announcements) {
    const event = getMockDataset().events.find(event => event.id === post.eventId)!;
    expect(post.author.name).toBe(event.organizer);
    expect(post.official).toBe(true);
    expect(post.mine).toBe(false);
    expect((await readMockBuzz({ eventId: event.id, updates: true })).posts.some(item => item.id === post.id)).toBe(true);
  }
});
test('demo mutations reconcile likes, replies, private RSVPs and duplicate submissions', async () => {
  const initial = await readMockBuzz({}); const post = initial.posts.find(item => item.eventId)!;
  await writeMockBuzz({ action: 'like', postId: post.id, text: true });
  await writeMockBuzz({ action: 'like', postId: post.id, text: true });
  expect((await readMockBuzz({ postId: post.id })).posts[0].likeCount).toBe(post.likeCount + 1);
  const reply = { action: 'reply', postId: post.id, text: 'See you there!', requestId: 'unique-reply' };
  await writeMockBuzz(reply); await writeMockBuzz(reply);
  const replies = (await readMockBuzz({ postId: post.id })).posts[0].replies;
  expect(replies.filter(item => item.text === 'See you there!')).toHaveLength(1);
  const before = (await readMockBuzz({ eventId: post.eventId })).attendance!;
  await writeMockBuzz({ action: 'rsvp', eventId: post.eventId, status: 'going', public: false });
  const after = (await readMockBuzz({ eventId: post.eventId })).attendance!;
  expect(after.going).toBe(before.going); expect(after.mine).toBe('going');
  await writeMockBuzz({ action: 'create', text: 'My island plan', eventId: post.eventId, requestId: 'unique-post' });
  expect((await readMockBuzz({ eventId: post.eventId })).posts.some(item => item.text === 'My island plan' && item.mine)).toBe(true);
});
