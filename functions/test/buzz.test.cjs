const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
require('firebase-functions/v2/https');
const { changePost, publicPost, cleanText, validId, canModerate } = require('../lib/buzzCore');
let store; let counter; let queues;
const clone = value => value === undefined ? null : JSON.parse(JSON.stringify(value));
const get = path => path.split('/').filter(Boolean).reduce((value, key) => value?.[key], store) ?? null;
const set = (path, value) => { const parts = path.split('/'); const last = parts.pop(); let parent = store; for (const key of parts) parent = parent[key] ||= {}; parent[last] = clone(value); };
function ref(path, sort, end, limit, first) {
  return {
    async get() { let value = clone(get(path)); if (sort || limit) { let rows = Object.entries(value || {}); const order = ([key, item]) => sort === '$key' ? key : item[sort]; rows.sort((a, b) => order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : a[0].localeCompare(b[0])); if (end) rows = rows.filter(row => order(row) < end.time || (order(row) === end.time && row[0] <= end.id)); if (limit) rows = first ? rows.slice(0, limit) : rows.slice(-limit); value = Object.fromEntries(rows); } return { val: () => value, forEach: callback => Object.entries(value || {}).forEach(([key, item]) => callback({ key, val: () => clone(item) })) }; },
    async set(value) { set(path, value); },
    async transaction(update) { const next = (queues[path] || Promise.resolve()).then(() => { const value = update(clone(get(path))); if (value === undefined) return { committed: false }; set(path, value); return { committed: true, snapshot: { val: () => clone(value) } }; }); queues[path] = next.catch(() => {}); return next; },
    orderByChild(key) { return ref(path, key, end, limit, first); }, orderByKey() { return ref(path, '$key', end, limit, first); },
    endAt(time, id) { return ref(path, sort, { time, id }, limit, first); },
    limitToLast(size) { return ref(path, sort, end, size, false); }, limitToFirst(size) { return ref(path, sort, end, size, true); },
    async push(value) { set(`${path}/history${++counter}`, value); },
  };
}
const admin = { apps: [{}], database: () => ({ ref }), auth: () => ({ getUser: async uid => ({ uid, displayName: `Member ${uid}`, email: 'private@example.com', disabled: uid === 'disabled' }) }) };
const load = Module._load;
Module._load = function(name, parent, ...rest) { return name === 'firebase-admin' && parent?.filename.endsWith('islandBuzz.js') ? admin : load.call(this, name, parent, ...rest); };
const api = require('../lib/islandBuzz');
Module._load = load;
const auth = (uid = 'alice', token = {}) => ({ uid, token });
const write = (data, actor = auth()) => api.islandBuzzWrite.run({ data: { requestId: `req${++counter}`, ...data }, auth: actor });
const read = (data = {}, actor) => api.islandBuzzRead.run({ data, auth: actor });
const post = (id, patch = {}) => ({ id, author: { uid: 'alice', name: 'Alice' }, text: 'See you there', eventId: 'show', createdAt: 1000, ...patch });
beforeEach(() => { counter = 0; queues = {}; store = { events: { show: { status: 'published', createdBy: 'organizer' }, hidden: { status: 'published', hiddenFromGuests: true }, draft: { status: 'draft' } }, users: {}, islandBuzz: { posts: {} } }; });

test('server identity, validation and account restrictions govern all writes', async () => {
  await assert.rejects(write({ action: 'create', text: 'Hi' }, null), /Sign in/);
  await assert.rejects(write({ action: 'create', text: 'Hi' }, auth('disabled')), /account is unavailable/);
  store.users.alice = { accountStatus: 'banned' };
  await assert.rejects(write({ action: 'create', text: 'Hi' }), /account is unavailable/);
  delete store.users.alice;
  await write({ action: 'create', text: 'Hello island', author: { uid: 'forged' }, requestId: 'same' });
  await write({ action: 'create', text: 'Hello island', author: { uid: 'forged' }, requestId: 'same' });
  await assert.rejects(write({ action: 'create', text: 'Duplicate retry', requestId: 'same' }), /identifier already used/);
  const result = await read(); assert.equal(result.posts.length, 1); assert.equal(result.posts[0].author.uid, 'alice'); assert.equal(result.posts[0].text, 'Hello island'); assert.ok(!JSON.stringify(result).includes('private@example.com'));
  assert.throws(() => cleanText(' ')); assert.throws(() => cleanText('a'.repeat(1201))); assert.throws(() => validId('../users'));
});
test('hidden events, drafts and moderated content never enter public feeds or focused reads', async () => {
  store.islandBuzz.posts = { a: post('a'), b: post('b', { eventId: 'hidden' }), c: post('c', { eventId: 'draft' }), d: post('d', { hidden: true }) };
  assert.deepEqual((await read()).posts.map(p => p.id), ['a']);
  assert.equal((await read({ postId: 'b' })).posts.length, 0);
  await assert.rejects(read({ eventId: 'hidden' }), /unavailable/);
  await assert.rejects(write({ action: 'create', eventId: 'draft', text: 'Secret' }), /unavailable/);
  assert.equal((await read({ eventIds: [] })).posts.length, 0);
  assert.equal((await read({ eventIds: ['show'] })).posts.length, 1);
});
test('organizer updates and pinning require actual event ownership', async () => {
  await assert.rejects(write({ action: 'create', eventId: 'show', official: true, text: 'Lineup update' }), /event owner/);
  await write({ action: 'create', eventId: 'show', official: true, text: 'Lineup update', requestId: 'update' }, auth('organizer'));
  await assert.rejects(write({ action: 'pin', postId: 'organizer_update', text: true }), /official organizer/);
  await write({ action: 'pin', postId: 'organizer_update', text: true }, auth('organizer'));
  assert.equal((await read({ eventId: 'show', updates: true })).posts[0].pinned, true);
});
test('reactions are unique per actor and retries/concurrent writes retain both actors', async () => {
  store.islandBuzz.posts.a = post('a');
  await Promise.all(['alice', 'bob'].map(uid => write({ action: 'like', postId: 'a', text: true }, auth(uid))));
  await write({ action: 'like', postId: 'a', text: true });
  assert.equal((await read()).posts[0].likeCount, 2);
  await write({ action: 'like', postId: 'a', text: false });
  assert.equal((await read()).posts[0].likeCount, 1);
  await assert.rejects(write({ action: 'edit', postId: 'a', text: 'Stolen' }, auth('bob')), /own contribution/);
});
test('one-level replies are canonical, retry safe, owned and soft deleted', async () => {
  store.islandBuzz.posts.a = post('a');
  await write({ action: 'reply', postId: 'a', requestId: 'reply', text: 'Coming too' }, auth('bob'));
  await write({ action: 'reply', postId: 'a', requestId: 'reply', text: 'Coming too' }, auth('bob'));
  assert.equal((await read({ eventId: 'show' })).posts[0].replies.length, 1);
  await assert.rejects(write({ action: 'edit', postId: 'a', replyId: 'bob_reply', text: 'Hijack' }), /own contribution/);
  await write({ action: 'delete', postId: 'a', replyId: 'bob_reply' }, auth('bob'));
  assert.equal((await read()).posts[0].replies[0].text, '');
});
test('private RSVPs never expose identities or increment opt-in public counts', async () => {
  await write({ action: 'rsvp', eventId: 'show', status: 'going' });
  assert.deepEqual((await read({ eventId: 'show' })).attendance, { interested: 0, going: 0, mine: '', public: false });
  await write({ action: 'rsvp', eventId: 'show', status: 'interested', public: true });
  await write({ action: 'rsvp', eventId: 'show', status: 'interested', public: true });
  assert.equal((await read({ eventId: 'show' })).attendance.interested, 1);
  assert.equal((await read({ eventId: 'show' }, auth())).attendance.mine, 'interested');
  await write({ action: 'rsvp', eventId: 'show', status: '' });
  assert.equal((await read({ eventId: 'show' })).attendance.interested, 0);
});
test('report queues and moderation are restricted, audited and hide replies with their parent', async () => {
  store.islandBuzz.posts.a = post('a', { replies: { b: post('b') } });
  await write({ action: 'report', postId: 'a', text: 'Spam' }, auth('bob'));
  await assert.rejects(api.islandBuzzReports.run({ data: {}, auth: auth() }), /Moderator access/);
  await assert.rejects(write({ action: 'hide', postId: 'a' }), /Moderator access/);
  const moderator = auth('mod', { isEmployee: true, isActive: true, role: 'admin' });
  assert.equal(canModerate({ role: 'admin' }), false);
  await write({ action: 'hide', postId: 'a' }, moderator);
  assert.equal((await read()).posts.length, 0); assert.equal(Object.keys(store.islandBuzz.moderationHistory).length, 1);
  assert.equal((await api.islandBuzzReports.run({ data: {}, auth: moderator })).items[0].hidden, true);
  await write({ action: 'restore', postId: 'a' }, moderator);
  assert.equal((await read()).posts.length, 1);
  assert.equal(publicPost(post('x', { hidden: true }), ''), null);
});
test('stable cursor pagination does not duplicate tied timestamps and spam is bounded', async () => {
  for (let i = 0; i < 65; i++) { const id = `p${String(i).padStart(3, '0')}`; store.islandBuzz.posts[id] = post(id); }
  const first = await read(); const next = await read({ cursor: first.cursor });
  assert.equal(first.posts.length, 50); assert.equal(next.posts.length, 15); assert.equal(new Set([...first.posts, ...next.posts].map(p => p.id)).size, 65);
  for (let i = 0; i < 20; i++) await write({ action: 'like', postId: 'p000', text: true });
  await assert.rejects(write({ action: 'like', postId: 'p000', text: true }), /wait a minute/);
});
