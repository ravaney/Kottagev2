export type Identity = { uid: string; name: string };
export type BuzzPost = {
  id: string;
  author: Identity;
  text: string;
  eventId: string;
  createdAt: number;
  updatedAt?: number;
  deleted?: boolean;
  hidden?: boolean;
  official?: boolean;
  pinned?: boolean;
  perkId?: string;
  likes?: Record<string, boolean>;
  replies?: Record<string, BuzzPost>;
};
export function validId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value))
    throw new Error('Invalid identifier.');
  return value;
}
export function cleanText(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > 1200 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  )
    throw new Error('Write between 1 and 1,200 characters.');
  return value.trim();
}
export function canModerate(token: Record<string, unknown>): boolean {
  return (
    token.isEmployee === true &&
    token.isActive === true &&
    ['admin', 'super_admin'].includes(String(token.role))
  );
}
export function changePost(
  post: BuzzPost,
  actor: Identity,
  action: string,
  text: unknown,
  moderator: boolean,
  owner: boolean
): BuzzPost {
  const next = { ...post };
  if (action === 'hide' || action === 'restore') {
    if (!moderator) throw new Error('Moderator access required.');
    next.hidden = action === 'hide';
    return next;
  }
  if (post.hidden || post.deleted)
    throw new Error('This contribution is unavailable.');
  if (action === 'like') {
    next.likes = { ...post.likes, [actor.uid]: text === true };
    return next;
  }
  if (action === 'pin') {
    if (!owner || !post.official)
      throw new Error('Only official organizer updates can be pinned.');
    next.pinned = text === true;
    return next;
  }
  if (post.author.uid !== actor.uid)
    throw new Error('You can only change your own contribution.');
  if (action === 'delete') {
    next.deleted = true;
    next.text = '';
  } else if (action === 'edit') {
    next.text = cleanText(text);
    next.updatedAt = Date.now();
  } else throw new Error('Unsupported action.');
  return next;
}
export function publicPost(post: BuzzPost, uid: string): object | null {
  if (post.hidden) return null;
  return {
    id: post.id,
    author: post.author,
    text: post.deleted ? '' : post.text,
    eventId: post.eventId,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt || null,
    deleted: !!post.deleted,
    official: !!post.official,
    pinned: !!post.pinned,
    perkId: post.perkId || null,
    mine: post.author.uid === uid,
    liked: !!post.likes?.[uid],
    likeCount: Object.values(post.likes || {}).filter(Boolean).length,
    replies: Object.values(post.replies || {})
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
      .map(reply => publicPost(reply, uid))
      .filter(Boolean),
  };
}
