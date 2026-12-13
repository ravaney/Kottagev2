import { useQuery } from '@tanstack/react-query';
import { isMockApiEnabled } from '../mockApi/config';
import type { MockReview } from '../mockApi';

export type ModerationReview = MockReview;

/** Sample queue shown when the mock API is off, so the moderation screen still demos. */
const fallbackReviews: ModerationReview[] = [
  {
    id: 1,
    propertyName: 'Sunset Villa',
    guestName: 'John Smith',
    hostName: 'Sarah Johnson',
    rating: 1,
    comment: 'Absolutely terrible place! The host was rude and the property was dirty. This is fake and I want my money back immediately!',
    date: '2024-01-15',
    status: 'flagged',
    flags: ['Inappropriate language', 'Fake review'],
    type: 'guest-review',
  },
  {
    id: 2,
    propertyName: 'Mountain Cabin',
    guestName: 'Emily Davis',
    hostName: 'Mike Wilson',
    rating: 5,
    comment: 'Amazing stay! The cabin was clean, cozy, and had everything we needed. Mike was a wonderful host.',
    date: '2024-01-14',
    status: 'pending',
    flags: [],
    type: 'guest-review',
  },
  {
    id: 3,
    propertyName: 'Beach House',
    guestName: 'Alex Turner',
    hostName: 'Lisa Chen',
    rating: 2,
    comment: 'Guest was extremely disrespectful and left the place in terrible condition. Would not recommend.',
    date: '2024-01-13',
    status: 'flagged',
    flags: ['Potential retaliation'],
    type: 'host-review',
  },
  {
    id: 4,
    propertyName: 'City Loft',
    guestName: 'Maria Garcia',
    hostName: 'Tom Anderson',
    rating: 4,
    comment: 'Great location and clean apartment. Tom was responsive and helpful throughout our stay.',
    date: '2024-01-12',
    status: 'approved',
    flags: [],
    type: 'guest-review',
  },
];

export const useModerationReviews = () =>
  useQuery({
    queryKey: ['moderationReviews'],
    queryFn: async (): Promise<ModerationReview[]> => {
      if (isMockApiEnabled()) {
        const { mockApi } = await import('../mockApi');
        return mockApi.listReviews();
      }
      return fallbackReviews;
    },
    staleTime: 5 * 60 * 1000,
  });
