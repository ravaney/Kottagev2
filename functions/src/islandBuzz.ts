import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { createHash } from 'node:crypto';
import { BuzzPost, canModerate, changePost, cleanText, publicPost, validId } from './buzzCore';

if (!admin.apps.length) admin.initializeApp();
const db = () => admin.database();
const root = 'islandBuzz';
const options = { maxInstances: 10 };
async function publicEvent(id: string) {
  const event = (await db().ref(`events/${validId(id)}`).get()).val();
  if (!event || event.hiddenFromGuests || !['published', 'sold_out'].includes(event.status)) throw new HttpsError('not-found', 'This event is unavailable.');
  return event;
}
function failure(error: unknown): never {
  if (error instanceof HttpsError) throw error;
  throw new HttpsError('invalid-argument', error instanceof Error ? error.message : 'Unable to complete this action.');
}

// Indexed, bounded reads. Cursor advances across nonmatching rows as well, so sparse
// contextual feeds can be traversed without relabeling island-wide activity.
export const islandBuzzRead = onCall(options, async request => {
  try {
    const input = request.data || {};
    const uid = request.auth?.uid || '';
    const eventId = input.eventId ? validId(input.eventId) : '';
    const events = new Map<string, any>();
    if (eventId) events.set(eventId, await publicEvent(eventId));
    let query = db().ref(`${root}/posts`).orderByChild('createdAt');
    if (input.cursor) query = query.endAt(Number(input.cursor.time), validId(input.cursor.id));
    const snapshot = await query.limitToLast(51).get();
    const rows: BuzzPost[] = [];
    snapshot.forEach(child => { rows.push(child.val()); });
    rows.reverse();
    const focused = input.postId ? (await db().ref(`${root}/posts/${validId(input.postId)}`).get()).val() : null;
    const candidates: BuzzPost[] = input.postId ? (focused ? [focused] : []) : rows.filter(row => !(input.cursor && row.id === input.cursor.id)).slice(0, 50);
    const ids = Array.from(new Set(candidates.map(row => row.eventId).filter(Boolean)));
    await Promise.all(ids.map(async id => { if (!events.has(id)) { try { events.set(id, await publicEvent(id)); } catch { events.set(id, null); } } }));
    const scopeIds = Array.isArray(input.eventIds) ? new Set(input.eventIds.slice(0, 500).map(validId)) : null;
    const posts = candidates.filter(post => (!post.eventId || events.get(post.eventId)) && (!eventId || post.eventId === eventId) && (!scopeIds || scopeIds.has(post.eventId)) && (!input.updates || post.official))
      .map(post => publicPost(post, uid)).filter(Boolean);
    const last = candidates[candidates.length - 1];
    let attendance = null;
    if (eventId) {
      const actors = (await db().ref(`${root}/attendance/${eventId}`).get()).val() || {};
      const values: any[] = Object.values(actors);
      attendance = { interested: values.filter(a => a.public && a.status === 'interested').length, going: values.filter(a => a.public && a.status === 'going').length, mine: actors[uid]?.status || '', public: !!actors[uid]?.public };
    }
    return { posts, cursor: !input.postId && rows.length >= 50 && last ? { time: last.createdAt, id: last.id } : null, attendance, canOrganize: !!(eventId && uid && events.get(eventId)?.createdBy === uid), canModerate: canModerate(request.auth?.token || {}) };
  } catch (error) { return failure(error); }
});

export const islandBuzzWrite = onCall(options, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to join Island Buzz.');
  try {
    const uid = request.auth.uid;
    const input = request.data || {};
    const action = String(input.action);
    const requestId = validId(input.requestId);
    const moderator = canModerate(request.auth.token);
    // Server-derived public identity only; never fall back to an email address.
    const user = await admin.auth().getUser(uid);
    const accountStatus = (await db().ref(`users/${uid}/accountStatus`).get()).val();
    if (user.disabled || ['suspended', 'banned', 'pending'].includes(accountStatus)) throw new HttpsError('permission-denied', 'This account is unavailable.');
    const actor = { uid, name: (user.displayName || 'Community member').slice(0, 80) };
    const now = Date.now();
    const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const rate = await db().ref(`${root}/limits/${uid}`).transaction(previous => {
      const recent = previous?.since > now - 60000;
      if (recent && previous.requests?.[requestId]) {
        if (previous.requests[requestId] !== fingerprint) throw new Error('Request identifier already used.');
        return previous;
      }
      if (recent && previous.count >= 20) return;
      return { since: recent ? previous.since : now, count: recent ? previous.count + 1 : 1, requests: { ...(recent ? previous.requests : {}), [requestId]: fingerprint } };
    });
    if (!rate.committed) throw new HttpsError('resource-exhausted', 'Please wait a minute before trying again.');
    if (action === 'rsvp') {
      const eventId = validId(input.eventId); await publicEvent(eventId);
      if (!['', 'interested', 'going'].includes(input.status)) throw new Error('Invalid attendance choice.');
      await db().ref(`${root}/attendance/${eventId}/${uid}`).set({ status: input.status, public: input.public === true, updatedAt: now });
      return { success: true };
    }
    if (action === 'report') {
      const postId = validId(input.postId);
      const post = (await db().ref(`${root}/posts/${postId}`).get()).val() as BuzzPost | null;
      if (!post || post.hidden || post.deleted) throw new Error('This contribution is unavailable.');
      if (post.eventId) await publicEvent(post.eventId);
      const replyId = input.replyId ? validId(input.replyId) : '';
      const target = replyId ? post.replies?.[replyId] : post;
      if (!target || target.hidden || target.deleted) throw new Error('This contribution is unavailable.');
      await db().ref(`${root}/reports/${postId}/${uid}`).set({ reason: cleanText(input.text), createdAt: now, postId, replyId, reportedText: target.text, reporter: uid });
      return { success: true };
    }
    if (action === 'create') {
      const eventId = input.eventId ? validId(input.eventId) : '';
      const event = eventId ? await publicEvent(eventId) : null;
      const official = input.official === true;
      if (official && (!event || event.createdBy !== uid)) throw new HttpsError('permission-denied', 'Only the event owner can publish official updates.');
      const id = `${uid}_${requestId}`;
      const post: BuzzPost = { id, author: actor, text: cleanText(input.text), eventId, createdAt: now, official };
      await db().ref(`${root}/posts/${id}`).transaction(existing => existing || post);
      return { success: true };
    }
    const postId = validId(input.postId);
    const ref = db().ref(`${root}/posts/${postId}`);
    const original = (await ref.get()).val() as BuzzPost | null;
    if (!original) throw new Error('This contribution is unavailable.');
    if (original.hidden && !moderator) throw new Error('This contribution is unavailable.');
    const event = original.eventId ? await publicEvent(original.eventId) : null;
    const owner = event?.createdBy === uid;
    await ref.transaction((post: BuzzPost | null) => {
      if (!post) return;
      if (action === 'reply') {
        if (post.hidden || post.deleted) throw new Error('This discussion is unavailable.');
        const id = `${uid}_${requestId}`;
        if (post.replies?.[id]) return post;
        if (Object.keys(post.replies || {}).length >= 100) throw new Error('This thread is full. Start another discussion.');
        return { ...post, replies: { ...post.replies, [id]: { id, author: actor, text: cleanText(input.text), eventId: post.eventId, createdAt: now } } };
      }
      if (input.replyId) {
        const replyId = validId(input.replyId);
        const reply = post.replies?.[replyId];
        if (!reply) throw new Error('Reply unavailable.');
        return { ...post, replies: { ...post.replies, [replyId]: changePost(reply, actor, action, input.text, moderator, false) } };
      }
      return changePost(post, actor, action, input.text, moderator, owner);
    });
    if (action === 'hide' || action === 'restore') await db().ref(`${root}/moderationHistory`).push({ postId, replyId: input.replyId || '', actor: uid, action, createdAt: now });
    return { success: true };
  } catch (error) { return failure(error); }
});

export const islandBuzzReports = onCall(options, async request => {
  if (!request.auth || !canModerate(request.auth.token)) throw new HttpsError('permission-denied', 'Moderator access required.');
  const snapshot = await db().ref(`${root}/reports`).orderByKey().limitToFirst(50).get();
  const items: object[] = [];
  await Promise.all(Object.entries(snapshot.val() || {}).map(async ([id, reports]) => {
    const post = (await db().ref(`${root}/posts/${validId(id)}`).get()).val();
    items.push({ id, reports, post: post ? publicPost({ ...post, hidden: false }, request.auth!.uid) : null, hidden: !!post?.hidden });
  }));
  return { items };
});
