import { enrichMockEvent } from './eventDetails';
import { createDiscoveryEvents } from './discoveryEvents';
import type { Kottage, PropertyApproval } from '../hooks/propertyHooks';
import type {
  EventCategory,
  EventRecord,
  EventStatus,
  EventTicketTier,
} from '../hooks/eventHooks';
import type { Guest, Reservation } from '../hooks/reservationHooks';
import type { Employee } from '../hooks/useEmployees';
import type {
  PropertyInquiry,
  PropertyInquiryStatus,
} from '../hooks/useHostInquiries';
import type {
  AnalyticsSummary,
  PropertyAnalytics,
} from '../hooks/useAnalytics';
import type { UserWithStats } from '../hooks/userHooks';
import type { EmployeeClaims } from '../utils/firebaseClaims';
import { createEmployeeClaims, PERMISSION_SETS } from '../utils/firebaseClaims';
import parishData from '../components/BoundaryMap/jamaicaParishes.json';
import { isPointInBoundaryGeometry } from '../components/BoundaryMap/geometry';
import type {
  BoundaryCollection,
  BoundaryGeometry,
} from '../components/BoundaryMap/geometry';
import { MOCK_ADMIN_UID } from './session';

const DAY = 86_400_000;
const nowMs = Date.now();
const isoAt = (ms: number) => new Date(ms).toISOString();
const daysAgo = (days: number) => isoAt(nowMs - days * DAY);

let seed = 0x1a2b3c4d;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const int = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(random() * items.length)];
const chance = (probability: number) => random() < probability;
const subset = <T>(items: readonly T[], count: number): T[] => {
  const copy = [...items];
  const result: T[] = [];
  while (result.length < Math.min(count, copy.length)) {
    result.push(copy.splice(Math.floor(random() * copy.length), 1)[0]);
  }
  return result;
};
const weightedPick = <T>(
  items: readonly T[],
  weightOf: (item: T) => number
): T => {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let ticket = random() * total;
  for (const item of items) {
    ticket -= weightOf(item);
    if (ticket <= 0) return item;
  }
  return items[items.length - 1];
};

/* ------------------------------------------------------------------ parishes */

const PARISH_CITIES: Record<string, string[]> = {
  JM01: ['May Pen', 'Chapelton', 'Spalding'],
  JM02: ['Lucea', 'Hopewell', 'Sandy Bay'],
  JM03: ['Kingston', 'New Kingston', 'Harbour View'],
  JM04: ['Mandeville', 'Christiana', 'Porus'],
  JM05: ['Port Antonio', 'Buff Bay', 'Boston'],
  JM06: ['Half Way Tree', 'Papine', 'Constant Spring', 'Red Hills'],
  JM07: ["St. Ann's Bay", 'Ocho Rios', 'Runaway Bay'],
  JM08: ['Spanish Town', 'Portmore', 'Old Harbour'],
  JM09: ['Black River', 'Treasure Beach', 'Junction'],
  JM10: ['Montego Bay', 'Rose Hall', 'Ironshore'],
  JM11: ['Port Maria', 'Annotto Bay', 'Highgate'],
  JM12: ['Morant Bay', 'Yallahs', 'Bath'],
  JM13: ['Falmouth', 'Duncans', 'Martha Brae'],
  JM14: ['Negril', 'Savanna-la-Mar', 'Whitehouse'],
};

const PARISH_WEIGHTS: Record<string, number> = {
  JM01: 8,
  JM02: 9,
  JM03: 10,
  JM04: 8,
  JM05: 16,
  JM06: 20,
  JM07: 18,
  JM08: 14,
  JM09: 10,
  JM10: 26,
  JM11: 11,
  JM12: 8,
  JM13: 12,
  JM14: 14,
};

interface Parish {
  id: string;
  displayName: string;
  towns: string[];
  longitude: number;
  latitude: number;
  geometry: BoundaryGeometry;
  weight: number;
}

/** A vertex average can fall outside concave parishes, so verify and fall back to nearby points. */
const representativePoint = (geometry: BoundaryGeometry): [number, number] => {
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const vertices = polygons
    .map(rings => rings[0])
    .filter(Boolean)
    .flat();
  const average = (points: number[][]) => [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
  const centre = average(vertices);
  const latitudes = vertices.map(vertex => vertex[1]);
  const longitudes = vertices.map(vertex => vertex[0]);
  const candidates: number[][] = [
    centre,
    [
      (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
      (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
    ],
    ...vertices
      .slice(0, 160)
      .map(vertex => [
        vertex[0] + (centre[0] - vertex[0]) * 0.08,
        vertex[1] + (centre[1] - vertex[1]) * 0.08,
      ]),
  ];
  const inside = candidates.find(point =>
    isPointInBoundaryGeometry(point, geometry)
  );
  return (inside ?? centre) as [number, number];
};

const parishes: Parish[] = (parishData as BoundaryCollection).features.map(
  feature => {
    const id = String(feature.properties.adm1_pcode);
    const [longitude, latitude] = representativePoint(feature.geometry);
    return {
      id,
      displayName: String(feature.properties.adm1_name).replace(
        /^Saint /,
        'St. '
      ),
      towns: PARISH_CITIES[id] ?? ['Jamaica'],
      longitude,
      latitude,
      geometry: feature.geometry,
      weight: PARISH_WEIGHTS[id] ?? 8,
    };
  }
);

const pointInParish = (
  parish: Parish
): { latitude: number; longitude: number } => {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const longitude = parish.longitude + (random() - 0.5) * 0.07;
    const latitude = parish.latitude + (random() - 0.5) * 0.05;
    if (isPointInBoundaryGeometry([longitude, latitude], parish.geometry))
      return { latitude, longitude };
  }
  return { latitude: parish.latitude, longitude: parish.longitude };
};

/* --------------------------------------------------------------------- names */

const FIRST_NAMES = [
  'Alicia',
  'Andre',
  'Anika',
  'Brandon',
  'Camille',
  'Carlton',
  'Chantal',
  'Damion',
  'Danielle',
  'Delroy',
  'Denise',
  'Devon',
  'Dwayne',
  'Elena',
  'Fabian',
  'Gail',
  'Garfield',
  'Hugh',
  'Imani',
  'Janelle',
  'Jason',
  'Jerome',
  'Joel',
  'Kadeem',
  'Kayla',
  'Kevin',
  'Latoya',
  'Lisa',
  'Marco',
  'Marcus',
  'Marsha',
  'Maurice',
  'Michelle',
  'Nadia',
  'Natalie',
  'Nicholas',
  'Omar',
  'Patrice',
  'Paul',
  'Ricardo',
  'Robert',
  'Roshane',
  'Samantha',
  'Sasha',
  'Sean',
  'Shanice',
  'Simone',
  'Tanya',
  'Terrence',
  'Tiffany',
  'Tremaine',
  'Tyrone',
  'Vanessa',
  'Veronica',
  'Winston',
  'Yvette',
];

const LAST_NAMES = [
  'Allen',
  'Anderson',
  'Bailey',
  'Barnes',
  'Beckford',
  'Bennett',
  'Blackwood',
  'Blake',
  'Brown',
  'Bryan',
  'Burke',
  'Campbell',
  'Carter',
  'Chin',
  'Clarke',
  'Coleman',
  'Collins',
  'Daley',
  'Davis',
  'Dawkins',
  'Dixon',
  'Douglas',
  'Duncan',
  'Edwards',
  'Ellis',
  'Francis',
  'Fraser',
  'Gordon',
  'Grant',
  'Gray',
  'Green',
  'Hall',
  'Hamilton',
  'Harris',
  'Henry',
  'Hylton',
  'Jackson',
  'James',
  'Johnson',
  'Jones',
  'Kelly',
  'Kerr',
  'Lawrence',
  'Lewis',
  'Lindo',
  'Long',
  'Lynch',
  'Marshall',
  'McKenzie',
  'Miller',
  'Mitchell',
  'Morgan',
  'Morris',
  'Murray',
  'Nelson',
  'Nicholson',
  'Palmer',
  'Patterson',
  'Powell',
  'Reid',
  'Richards',
  'Riley',
  'Roberts',
  'Robinson',
  'Rose',
  'Rowe',
  'Russell',
  'Scott',
  'Shaw',
  'Simpson',
  'Sinclair',
  'Smith',
  'Stewart',
  'Taylor',
  'Thomas',
  'Thompson',
  'Tomlinson',
  'Walker',
  'Wallace',
  'Walters',
  'White',
  'Williams',
  'Wilson',
  'Wright',
  'Young',
];

const personName = () => `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
const emailFor = (name: string, index: number) =>
  `${name.toLowerCase().replace(/[^a-z]+/g, '.')}${index}@example.com`;
const phone = () => `+1 876-${int(210, 999)}-${int(1000, 9999)}`;

/* --------------------------------------------------------------------- users */

interface MockUserRecord {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  photoURL: string;
  role: 'guest' | 'host';
  userType: 'customer';
  createdAt: string;
  lastActive: string;
  emailVerified: boolean;
  accountStatus: 'active' | 'suspended' | 'pending' | 'banned';
  riskScore: number;
  location: string;
}

const users: MockUserRecord[] = Array.from({ length: 280 }, (_, index) => {
  const name = personName();
  const [firstName, lastName] = name.split(' ');
  const parish = weightedPick(parishes, item => item.weight);
  const isHost = index < 96;
  return {
    uid: `mock-user-${String(index + 1).padStart(4, '0')}`,
    email: emailFor(name, index),
    firstName,
    lastName,
    phoneNumber: phone(),
    photoURL: '',
    role: isHost ? 'host' : 'guest',
    userType: 'customer',
    createdAt: daysAgo(int(5, 1_080)),
    lastActive: daysAgo(int(0, 45)),
    emailVerified: chance(0.72),
    accountStatus: chance(0.06)
      ? 'suspended'
      : chance(0.12)
        ? 'pending'
        : 'active',
    riskScore: int(0, 100),
    location: `${pick(parish.towns)}, ${parish.displayName}`,
  };
});

const hostUsers = users.filter(user => user.role === 'host');
const guestUsers = users.filter(user => user.role === 'guest');

/* ---------------------------------------------------------------- properties */

const PROPERTY_IMAGES = [
  '/Geejam1.jpg',
  '/Geejam2.jpg',
  '/images/portland.png',
  '/Port_antonio2.jpg',
  '/frenchman.jpg',
  '/swift river.jpg',
  '/negril.jpg',
  '/villa-anton.png',
  '/cabin.jpg',
  '/bluemountain.jpg',
  '/images/mobay.png',
  '/images/portland.png',
  '/images/doctors-cave.png',
];

const PROPERTY_PREFIXES = [
  'Ocean View',
  'Coral Cove',
  'Bamboo Grove',
  'Blue Mountain',
  'Sunset',
  'Lime Tree',
  'Mango Walk',
  'Sea Grape',
  'Coconut Bay',
  'Fern Gully',
  'Hillside',
  'Lagoon View',
  'Stonebrook',
  'Palm Breeze',
  'Golden Shore',
  'Riverstone',
  'Cinnamon',
  'Pelican',
  'Driftwood',
  'Irie',
  'Dunns River',
  'Silver Sands',
  'Greenwood',
  'Red Stripe',
];

const PROPERTY_SUFFIXES = [
  'Villa',
  'Cottage',
  'Retreat',
  'Hideaway',
  'Suites',
  'Bungalow',
  'Loft',
  'Residences',
  'Lodge',
  'Estate',
  'Guest House',
  'Apartments',
];

const PROPERTY_TYPES: Array<NonNullable<Kottage['propertyType']>> = [
  'villa',
  'apartment',
  'house',
  'cabin',
  'cottage',
  'resort',
  'other',
];

const AMENITIES = [
  'WiFi',
  'Pool',
  'Air Conditioning',
  'Kitchen',
  'Parking',
  'Beach Access',
  'Gym',
  'Spa',
  'Restaurant',
  'Garden',
  'Washer',
  'Balcony',
  'Workspace',
  'Hot Water',
  'Security',
  'Backup Power',
  'Sea View',
  'Breakfast',
];

const HIGHLIGHTS = [
  'Walk to beach',
  'Mountain views',
  'Nomad-ready',
  'Breakfast included',
  'Family friendly',
  'Quiet street',
  'Near nightlife',
  'Flexible check-in',
  'Great for couples',
  'Rooftop terrace',
  'Private pool',
];

const ROOM_NAMES = [
  'Deluxe Suite',
  'Garden Room',
  'Ocean View Room',
  'Loft Studio',
  'Two-Bedroom Villa',
  'Poolside Room',
  'Penthouse Suite',
  'Courtyard Room',
  'Veranda Room',
];

const APPROVAL_STATUSES: PropertyApproval['status'][] = [
  'approved',
  'approved',
  'approved',
  'approved',
  'pending',
  'under_review',
  'requires_documents',
  'rejected',
];

const REJECTION_REASONS = [
  'Property photos do not match the listing address.',
  'Ownership documents expired.',
  'Utility bill is older than three months.',
  'Host did not respond to verification calls.',
];

const APPROVAL_DOC_TYPES: Array<
  PropertyApproval['submittedDocuments'][number]['type']
> = [
  'title_deed',
  'utility_bill',
  'property_tax',
  'lease_agreement',
  'authorization_letter',
];

const approvalFor = (
  status: PropertyApproval['status'],
  submittedDaysAgo: number
): PropertyApproval => {
  const submittedAt = daysAgo(submittedDaysAgo);
  const documents =
    status === 'requires_documents'
      ? []
      : subset(APPROVAL_DOC_TYPES, int(1, 3)).map((type, index) => ({
          id: `doc-${submittedDaysAgo}-${index}`,
          name: `${type.replace(/_/g, ' ')}.pdf`,
          type,
          url: '#mock-document',
          uploadedAt: submittedAt,
          status:
            status === 'approved'
              ? ('approved' as const)
              : status === 'rejected'
                ? ('rejected' as const)
                : ('pending' as const),
          rejectionReason:
            status === 'rejected' ? pick(REJECTION_REASONS) : undefined,
        }));
  return {
    status,
    submittedAt,
    reviewedAt:
      status === 'approved' ||
      status === 'rejected' ||
      status === 'under_review'
        ? submittedAt
        : undefined,
    reviewedBy:
      status === 'approved' || status === 'rejected'
        ? 'Mock Review Desk'
        : undefined,
    rejectionReason:
      status === 'rejected' ? pick(REJECTION_REASONS) : undefined,
    requiredDocuments: [
      'Title Deed',
      'Recent Utility Bill',
      'Property Tax Receipt',
    ],
    submittedDocuments: documents,
    notes:
      status === 'approved'
        ? 'Automatically verified by the mock API.'
        : undefined,
    approvalScore: status === 'approved' ? int(78, 100) : int(12, 68),
  };
};

const usedPropertyNames = new Set<string>();

const properties: Kottage[] = Array.from({ length: 180 }, (_, index) => {
  const parish =
    index < parishes.length
      ? parishes[index]
      : weightedPick(parishes, item => item.weight);
  const host = hostUsers[index % hostUsers.length];
  let name = `${pick(PROPERTY_PREFIXES)} ${pick(PROPERTY_SUFFIXES)}`;
  if (usedPropertyNames.has(name)) name = `${name} · ${pick(parish.towns)}`;
  usedPropertyNames.add(name);
  const images = subset(PROPERTY_IMAGES, int(2, 4));
  const basePrice = int(95, 680);
  const roomTypes = Array.from({ length: int(1, 3) }, (_, roomIndex) => ({
    id: `room-${roomIndex + 1}`,
    name: pick(ROOM_NAMES),
    description: `Comfortable ${parish.displayName} stay with ${pick(['garden', 'sea', 'mountain', 'poolside'])} views and easy access to ${pick(parish.towns)}.`,
    maxOccupancy: int(2, 8),
    pricePerNight: basePrice + roomIndex * int(25, 95),
    quantityAvailable: int(1, 6),
    amenities: subset(AMENITIES, int(3, 6)),
    images,
    listStatus: chance(0.85) ? ('listed' as const) : ('unlisted' as const),
    promotion: chance(0.18)
      ? {
          id: `promo-${index}-${roomIndex}`,
          name: pick(['Summer Escape', 'Nomad Month', 'Long Weekend']),
          description: 'Book direct and save on longer stays.',
          discountType: chance(0.5)
            ? ('percentage' as const)
            : ('fixed' as const),
          discountValue: chance(0.5) ? int(10, 25) : int(25, 120),
          startDate: daysAgo(int(30, 90)),
          endDate: daysAgo(-int(20, 90)),
          isActive: true,
          minNights: int(2, 5),
        }
      : undefined,
  }));
  const approvalStatus = pick(APPROVAL_STATUSES);
  const isListed = approvalStatus === 'approved' ? chance(0.88) : chance(0.12);
  const createdAt = daysAgo(int(20, 900));
  return {
    id: `mock-property-${String(index + 1).padStart(4, '0')}`,
    ownerId: index < 8 ? MOCK_ADMIN_UID : host.uid,
    name,
    description: `${name} is a ${pick(['design-forward', 'family-run', 'quiet', 'breezy', 'boutique'])} ${pick(PROPERTY_TYPES)} in ${pick(parish.towns)}, ${parish.displayName}, built for ${pick(['slow mornings', 'remote work', 'family holidays', 'weekend escapes', 'sunset dinners'])}.`,
    phone: phone(),
    address: {
      address1: `${int(1, 240)} ${pick(['Main Road', 'Beach Road', 'Hillcrest Drive', 'Harbour Street', 'Fern Lane', 'Coconut Row'])}`,
      city: pick(parish.towns),
      state: parish.displayName,
      country: 'Jamaica',
    },
    rating: Number((3.4 + random() * 1.6).toFixed(1)),
    isListed,
    amenities: subset(AMENITIES, int(4, 9)),
    roomTypes,
    images,
    approval: approvalFor(approvalStatus, int(5, 260)),
    createdAt,
    updatedAt: createdAt,
    propertyType: pick(PROPERTY_TYPES),
    maxGuests: int(2, 12),
    bedrooms: int(1, 6),
    bathrooms: int(1, 5),
    squareFootage: int(420, 4_200),
    host: {
      id: host.uid,
      name: `${host.firstName} ${host.lastName}`,
      avatar: host.photoURL,
      superhost: chance(0.24),
    },
    coordinates: pointInParish(parish),
    highlights: subset(HIGHLIGHTS, int(2, 5)),
    nomad: chance(0.42)
      ? {
          isVerified: chance(0.7),
          wifiSpeedMbps: int(40, 900),
          wifiBackupAvailable: chance(0.4),
          coworkingAccess: chance(0.5),
          coworkingPartner: chance(0.3)
            ? pick(['Hub Coworking', 'Kingston BizHub', 'MoBay Workspace'])
            : undefined,
          privateWorkspace: chance(0.6),
          ergonomicDeskChair: chance(0.55),
          monitorRental: chance(0.2),
          quietRoomAccess: chance(0.45),
        }
      : undefined,
  };
});

const listedProperties = properties.filter(
  property => property.isListed && property.approval.status === 'approved'
);

/* -------------------------------------------------------------- reservations */

const PAYMENT_METHODS: Array<NonNullable<Reservation['payment']>['method']> = [
  'card',
  'card',
  'card',
  'paypal',
  'bank_transfer',
  'cash',
];

const reservations: Reservation[] = Array.from({ length: 900 }, (_, index) => {
  const property = pick(
    listedProperties.length ? listedProperties : properties
  );
  const room = property.roomTypes?.[0];
  const guestUser = pick(guestUsers);
  const createdMs =
    nowMs -
    Math.floor(420 * Math.pow(random(), 1.7)) * DAY -
    int(0, 22) * 3_600_000;
  const checkInMs = createdMs + int(1, 70) * DAY;
  const nights = int(1, 9);
  const checkOutMs = checkInMs + nights * DAY;
  const rate = room?.pricePerNight ?? int(120, 480);
  const totalPrice = rate * nights + int(18, 90);
  const status: Reservation['status'] = chance(0.07)
    ? ('cancelled' as Reservation['status'])
    : chance(0.02)
      ? ('refunded' as Reservation['status'])
      : checkOutMs < nowMs
        ? chance(0.96)
          ? ('completed' as Reservation['status'])
          : ('no_show' as Reservation['status'])
        : checkInMs <= nowMs
          ? ('Checked-in' as Reservation['status'])
          : chance(0.82)
            ? ('confirmed' as Reservation['status'])
            : ('pending' as Reservation['status']);
  const guests: Guest[] = Array.from({ length: int(1, 4) }, () => {
    const name = personName();
    return {
      name,
      email: emailFor(name, index),
      phone: phone(),
      age: int(18, 72),
    };
  });
  return {
    reservationId: `mock-reservation-${String(index + 1).padStart(5, '0')}`,
    userId: guestUser.uid,
    checkIn: isoAt(checkInMs),
    checkOut: isoAt(checkOutMs),
    guests,
    rooms: room ? [room.id] : undefined,
    totalPrice,
    currency: 'USD',
    status,
    createdAt: isoAt(createdMs),
    updatedAt: isoAt(createdMs + DAY),
    notes: chance(0.25)
      ? pick([
          'Late check-in requested.',
          'Celebrating an anniversary.',
          'Travelling with a pet.',
          'Needs a cot for a toddler.',
        ])
      : undefined,
    payment: {
      method: pick(PAYMENT_METHODS),
      transactionId: `txn_mock_${index + 1}`,
      paid: status !== 'cancelled' && status !== 'refunded' && chance(0.9),
      paidAt: isoAt(createdMs + 3_600_000),
      amount: totalPrice,
    },
    property: { id: property.id, name: property.name },
    propertyId: property.id,
    roomTypeId: room?.id ?? 'standard',
    nomadAddOn: chance(0.12)
      ? {
          enabled: true,
          price: int(15, 45),
          perks: {
            coworkingAccess: chance(0.6),
            fastWifi: true,
            privateWorkspace: chance(0.5),
          },
        }
      : undefined,
  };
});

const reservationsByUser = new Map<string, Reservation[]>();
reservations.forEach(reservation => {
  const bucket = reservationsByUser.get(reservation.userId) ?? [];
  bucket.push(reservation);
  reservationsByUser.set(reservation.userId, bucket);
});

const usersWithStats: UserWithStats[] = users.map(user => {
  const bookings = reservationsByUser.get(user.uid) ?? [];
  return {
    uid: user.uid,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    address: {
      address1: '',
      city: user.location,
      state: '',
      country: 'Jamaica',
    },
    phoneNumber: user.phoneNumber,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    userId: user.uid,
    registrationDate: user.createdAt,
    lastLoginDate: user.lastActive,
    totalReservations: bookings.length,
    totalSpent: bookings.reduce((sum, booking) => sum + booking.totalPrice, 0),
    isVerified: user.emailVerified,
    accountStatus:
      user.accountStatus === 'banned' ? 'suspended' : user.accountStatus,
    riskScore: user.riskScore,
  };
});

const thirtyDaysAgo = nowMs - 30 * DAY;
const activeUserIds = new Set(
  reservations
    .filter(reservation => Date.parse(reservation.createdAt) >= thirtyDaysAgo)
    .map(reservation => reservation.userId)
);
const totalRevenue = reservations.reduce(
  (sum, reservation) => sum + reservation.totalPrice,
  0
);

export interface MockUserStats {
  totalUsers: number;
  activeUsers: number;
  totalReservations: number;
  totalRevenue: number;
  averageReservationValue: number;
}

const userStats: MockUserStats = {
  totalUsers: users.length,
  activeUsers: activeUserIds.size,
  totalReservations: reservations.length,
  totalRevenue,
  averageReservationValue: reservations.length
    ? totalRevenue / reservations.length
    : 0,
};

export interface MockActivity {
  id: string;
  type: 'registration' | 'booking' | 'cancellation';
  user: string;
  action: string;
  time: string;
  details?: string;
}

const sevenDaysAgo = nowMs - 7 * DAY;
const activities: MockActivity[] = [
  ...users
    .filter(user => Date.parse(user.createdAt) >= sevenDaysAgo)
    .slice(0, 12)
    .map(user => ({
      id: `reg-${user.uid}`,
      type: 'registration' as const,
      user: `${user.firstName} ${user.lastName}`,
      action: 'registered new account',
      time: `${Math.max(1, Math.round((nowMs - Date.parse(user.createdAt)) / DAY))} days ago`,
      details: user.email,
    })),
  ...reservations
    .filter(reservation => Date.parse(reservation.createdAt) >= sevenDaysAgo)
    .sort(
      (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt)
    )
    .slice(0, 14)
    .map(reservation => ({
      id: `booking-${reservation.reservationId}`,
      type:
        reservation.status === 'cancelled'
          ? ('cancellation' as const)
          : ('booking' as const),
      user: reservation.guests[0]?.name ?? 'Unknown Guest',
      action:
        reservation.status === 'cancelled'
          ? 'cancelled reservation'
          : 'made a reservation',
      time: `${Math.max(1, Math.round((nowMs - Date.parse(reservation.createdAt)) / DAY))} days ago`,
      details: reservation.property.name,
    })),
].slice(0, 10);

/* ---------------------------------------------------------------------- events */

const EVENT_IMAGES = [
  '/images/mobay.png',
  '/images/portland.png',
  '/images/doctors-cave.png',
  '/negril.jpg',
  '/bluemountain.jpg',
  '/Geejam1.jpg',
  '/images/portland.png',
  '/frenchman.jpg',
];

const EVENT_TITLES = [
  'Reggae Sunday',
  'Jazz on the Terrace',
  'Rum & Rhythm',
  'Street Food Festival',
  'Sunrise Yoga',
  'Art Walk',
  'Beach Bonfire Party',
  'Coffee & Culture Tour',
  'Carnival Warm-Up',
  'Sunset Sail',
  'Sound System Clash',
  'Farmers Market Brunch',
  'Heritage Night',
  'Dub Poetry Session',
  'Island Wine Tasting',
  'Marathon Expo',
  'Founders Breakfast',
  'Creative Meetup',
  'Full Moon Party',
  'Steel Pan Evening',
];

const EVENT_CATEGORIES: EventCategory[] = [
  'Music',
  'Live Music',
  'Food & Drink',
  'Food & Rum',
  'Business',
  'Culture',
  'Wellness',
  'Nightlife',
  'Parties',
  'Family',
];

const EVENT_STATUSES: EventStatus[] = [
  'published',
  'published',
  'published',
  'published',
  'published',
  'published',
  'draft',
  'sold_out',
  'cancelled',
];

const EVENT_ORGANIZERS = [
  'Blue Kottage Events',
  'Kingston Creative',
  'MoBay Live',
  'Portland Arts Council',
  'Jamaica Cultural Trust',
  'Nomad Collective',
  'South Coast Tourism',
];

const VENUE_PREFIXES = [
  'Pier',
  'Plaza',
  'Gardens',
  'Beach Club',
  'Great House',
  'Arts Centre',
  'Market Yard',
  'Rooftop',
  'Courtyard',
  'Harbour Park',
];

const events: EventRecord[] = Array.from(
  { length: 150 },
  (_, index): EventRecord => {
    const parish = weightedPick(parishes, item => item.weight);
    const startMs = nowMs + int(-240, 300) * DAY + int(0, 12) * 3_600_000;
    const endMs = startMs + int(3, 30) * 3_600_000;
    const images = subset(EVENT_IMAGES, int(1, 3));
    const status = pick(EVENT_STATUSES);
    const tiers: EventTicketTier[] = Array.from(
      { length: int(1, 3) },
      (_, tierIndex) => ({
        id: `tier-${tierIndex + 1}`,
        name: pick([
          'General Admission',
          'VIP',
          'Early Bird',
          'Premium',
          'Couples',
        ]),
        price: pick([0, 25, 45, 75, 120, 180]),
        remaining: status === 'sold_out' ? 0 : int(0, 260),
        perks: subset(
          [
            'Priority entry',
            'Complimentary drink',
            'Reserved seating',
            'Meet the artist',
            'Late checkout',
          ],
          int(0, 2)
        ),
      })
    );
    const title = `${pick(EVENT_TITLES)} · ${pick(parish.towns)}`;
    return {
      id: `mock-event-${String(index + 1).padStart(4, '0')}`,
      title,
      summary: `${title} brings ${pick(['live music', 'local food', 'island culture', 'networking', 'wellness'])} to ${parish.displayName}.`,
      description: `${title} is a ${pick(['weekend', 'evening', 'daytime', 'seasonal'])} gathering in ${pick(parish.towns)}. Expect ${pick(['live bands', 'food stalls', 'artisan markets', 'guided sessions', 'DJ sets'])}, ${pick(['local vendors', 'a sunset session', 'family activities', 'networking breaks'])} and a crowd that knows the parish.`,
      image: images[0],
      images,
      startDate: isoAt(startMs),
      endDate: isoAt(endMs),
      category: pick(EVENT_CATEGORIES),
      status,
      hiddenFromGuests: chance(0.08),
      featured: chance(0.18),
      badge: chance(0.2)
        ? pick(['Featured', 'Editor pick', 'Limited seats', 'Free entry'])
        : undefined,
      organizer: pick(EVENT_ORGANIZERS),
      venue: {
        name: `${pick(VENUE_PREFIXES)} ${pick(parish.towns)}`,
        city: pick(parish.towns),
        parish: parish.displayName,
        address: `${int(1, 90)} ${pick(['Harbour Street', 'Main Road', 'Market Lane', 'Bay Drive'])}`,
      },
      tags: subset(
        [
          'Live music',
          'Food',
          'Culture',
          'Family',
          'Nightlife',
          'Networking',
          'Outdoors',
          'Wellness',
        ],
        int(2, 5)
      ),
      perks: subset(
        [
          'Secure your spot early',
          'Local vendors on site',
          'Covered seating',
          'Free parking nearby',
        ],
        int(1, 3)
      ),
      lineup: subset(
        [
          'DJ Kurt',
          'Tanya Stephens',
          'Protoje',
          'The Marley Tribute Band',
          'Sultana',
          'Rory Stone Love',
          'Jesse Royal',
          'Koffee',
          'Chronixx',
        ],
        int(0, 4)
      ),
      ticketTiers: tiers,
      ticketUrl: chance(0.3) ? 'https://example.com/mock-tickets' : undefined,
      website: chance(0.25) ? 'https://example.com/mock-event' : undefined,
      createdAt: daysAgo(int(5, 320)),
      updatedAt: daysAgo(int(0, 5)),
      createdBy: MOCK_ADMIN_UID,
      source: 'database',
    };
  }
)
  .concat(createDiscoveryEvents(nowMs))
  .map(enrichMockEvent);

/* ------------------------------------------------------------------ event sales */

export interface MockEventSalesSummary {
  currency: 'JMD';
  ticketsSoldLast30Days: number;
  revenueLast30Days: number;
  refundsLast30Days: number;
  upcomingSoldTickets: number;
  upcomingCapacity: number;
}

/** Derived from the generated ticket tiers; no event-ticket purchase records exist in the real backend. */
const eventSales: MockEventSalesSummary = (() => {
  let ticketsSoldLast30Days = 0;
  let revenueLast30Days = 0;
  let refundsLast30Days = 0;
  let upcomingSoldTickets = 0;
  let upcomingCapacity = 0;
  events.forEach(event => {
    const tierCapacity = event.ticketTiers.reduce(
      (sum, tier) => sum + tier.remaining,
      0
    );
    const priced = event.ticketTiers.filter(tier => tier.price > 0);
    if (!priced.length || tierCapacity === 0) return;
    const averagePrice =
      priced.reduce((sum, tier) => sum + tier.price, 0) / priced.length;
    const soldUnits = int(0, Math.max(12, Math.round(tierCapacity * 0.8)));
    const gross = soldUnits * averagePrice;
    const startsAt = Date.parse(event.startDate);
    if (startsAt > nowMs && event.status !== 'cancelled') {
      upcomingSoldTickets += soldUnits;
      upcomingCapacity += tierCapacity + soldUnits;
    }
    if (startsAt >= nowMs - 30 * DAY && startsAt < nowMs + 60 * DAY) {
      ticketsSoldLast30Days += soldUnits;
      revenueLast30Days += gross;
      if (chance(0.15)) refundsLast30Days += Math.round(gross * 0.06);
    }
  });
  return {
    currency: 'JMD',
    ticketsSoldLast30Days,
    revenueLast30Days,
    refundsLast30Days,
    upcomingSoldTickets,
    upcomingCapacity,
  };
})();

/* ------------------------------------------------------------------- employees */

const DEPARTMENTS: EmployeeClaims['department'][] = [
  'customer_service',
  'operations',
  'finance',
  'marketing',
  'it',
  'management',
];
const POSITIONS: EmployeeClaims['position'][] = [
  'staff',
  'supervisor',
  'manager',
  'director',
  'admin',
];
const REGION_LABELS = [
  'Western Jamaica',
  'Jamaica North Coast',
  'South Coast',
  'Capital',
  'Blue Mountains Region',
  'Eastern Jamaica',
];

const permissionsFor = (
  position: EmployeeClaims['position']
): EmployeeClaims['permissions'] =>
  position === 'admin'
    ? PERMISSION_SETS.ADMIN
    : position === 'director' || position === 'manager'
      ? PERMISSION_SETS.MANAGER
      : position === 'supervisor'
        ? PERMISSION_SETS.SUPERVISOR
        : PERMISSION_SETS.STAFF;

const employees: Employee[] = Array.from({ length: 64 }, (_, index) => {
  const name = personName();
  const [firstName, lastName] = name.split(' ');
  const position = index === 0 ? ('admin' as const) : pick(POSITIONS);
  const department = pick(DEPARTMENTS);
  const accessLevel =
    position === 'admin'
      ? 5
      : position === 'director'
        ? 4
        : position === 'manager'
          ? 4
          : position === 'supervisor'
            ? 3
            : int(1, 2);
  const assignedRegions =
    accessLevel >= 4 ? [] : subset(REGION_LABELS, int(0, 2));
  const assignedParishes =
    accessLevel >= 4
      ? []
      : subset(
          parishes.map(parish => parish.displayName),
          int(0, 3)
        );
  const claims = createEmployeeClaims({
    employeeId: `EMP-${String(index + 1).padStart(4, '0')}`,
    role: index < 3 ? 'super_admin' : position === 'admin' ? 'admin' : 'staff',
    department,
    position,
    accessLevel,
    assignedRegions,
    assignedParishes,
  }) as EmployeeClaims;
  return {
    uid: `mock-employee-${String(index + 1).padStart(4, '0')}`,
    email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}${index}@bluekottage.dev`,
    displayName: name,
    photoURL: undefined,
    emailVerified: chance(0.86),
    disabled: chance(0.08),
    metadata: {
      creationTime: daysAgo(int(30, 900)),
      lastSignInTime: daysAgo(int(0, 30)),
    },
    customClaims: {
      ...claims,
      permissions: permissionsFor(position),
      territorialAccess:
        accessLevel >= 4
          ? 'national'
          : assignedRegions.length
            ? 'region'
            : 'parish',
      isActive: !chance(0.08),
    },
  };
});

/* --------------------------------------------------------------------- reviews */

export interface MockReview {
  id: number;
  propertyName: string;
  guestName: string;
  hostName: string;
  rating: number;
  comment: string;
  date: string;
  status: 'pending' | 'approved' | 'flagged' | 'removed';
  flags: string[];
  type: 'guest-review' | 'host-review';
}

const POSITIVE_COMMENTS = [
  'Spotless, quiet and exactly as pictured. The host checked in without hovering.',
  'Great value for the area. Walkable to the beach and the wifi held up for remote work.',
  'Beautiful property and thoughtful touches — fresh fruit on arrival was a lovely surprise.',
  'Perfect base for exploring the parish. Would book again without hesitation.',
  'Bed was very comfortable and the AC worked perfectly through the night.',
];

const NEUTRAL_COMMENTS = [
  'Good stay overall, though the check-in instructions could be clearer.',
  'Comfortable but the neighbourhood is livelier than expected at night.',
  'Nice place — water pressure could be better, everything else was fine.',
];

const NEGATIVE_COMMENTS = [
  'The photos are misleading and the host was difficult to reach.',
  'Not the stay we paid for. This review will be escalated to support.',
  'This review is fake and I want it removed immediately.',
  'Serious noise issues and no follow-up from the host.',
];

const REVIEW_FLAGS = [
  'Inappropriate language',
  'Fake review',
  'Potential retaliation',
  'Spam',
  'Personal information',
];

const reviews: MockReview[] = Array.from({ length: 340 }, (_, index) => {
  const property = pick(properties);
  const status = chance(0.2)
    ? ('pending' as const)
    : chance(0.62)
      ? ('approved' as const)
      : chance(0.75)
        ? ('flagged' as const)
        : ('removed' as const);
  const rating =
    status === 'approved' ? pick([4, 4, 5, 5, 5, 3]) : pick([1, 2, 3, 4, 5]);
  const isHostReview = chance(0.15);
  return {
    id: index + 1,
    propertyName: property.name,
    guestName: isHostReview
      ? (property.host?.name ?? personName())
      : personName(),
    hostName: property.host?.name ?? personName(),
    rating,
    comment: isHostReview
      ? pick([
          'Respectful guest, left the property tidy.',
          'Communication was fine but the unit needed extra cleaning.',
          'Guest reported issues that were not accurate.',
          'Would host again — easy going and punctual.',
        ])
      : rating >= 4
        ? pick(POSITIVE_COMMENTS)
        : rating === 3
          ? pick(NEUTRAL_COMMENTS)
          : pick(NEGATIVE_COMMENTS),
    date: daysAgo(int(1, 180)).slice(0, 10),
    status,
    flags: status === 'flagged' ? subset(REVIEW_FLAGS, int(1, 2)) : [],
    type: (isHostReview ? 'host-review' : 'guest-review') as MockReview['type'],
  };
}).sort((left, right) => (left.date < right.date ? 1 : -1));

/* ------------------------------------------------------------------- inquiries */

const INQUIRY_MESSAGES = [
  'Is the property available for a long weekend next month?',
  'Do you offer airport pickup from Montego Bay?',
  'Is the wifi fast enough for video calls?',
  'Can we bring a small dog?',
  'How close is the nearest beach and is it swimmable?',
  'Do you have parking for two vehicles?',
  'Is early check-in possible on the Friday?',
];

const inquiries: PropertyInquiry[] = Array.from({ length: 120 }, (_, index) => {
  const host = pick(hostUsers);
  const property =
    pick(properties.filter(item => item.ownerId === host.uid)) ??
    pick(properties);
  const guest = pick(guestUsers);
  return {
    id: `mock-inquiry-${String(index + 1).padStart(4, '0')}`,
    hostId: host.uid,
    hostName: `${host.firstName} ${host.lastName}`,
    propertyId: property.id,
    propertyName: property.name,
    guestUid: guest.uid,
    guestName: `${guest.firstName} ${guest.lastName}`,
    guestEmail: guest.email,
    guestPhone: guest.phoneNumber,
    message: pick(INQUIRY_MESSAGES),
    source: 'property_page' as const,
    status: pick(['new', 'reviewed', 'replied'] as PropertyInquiryStatus[]),
    createdAt: nowMs - int(0, 70) * DAY - int(0, 23) * 3_600_000,
  };
}).sort((left, right) => right.createdAt - left.createdAt);

/* ------------------------------------------------------------------- analytics */

const analyticsFor = (
  property: Kottage,
  bookings: Reservation[]
): PropertyAnalytics => {
  const views = int(180, 4_800);
  const revenue = bookings.reduce(
    (sum, booking) => sum + booking.totalPrice,
    0
  );
  return {
    propertyId: property.id,
    views: {
      total: views,
      lastMonth: int(20, 640),
      lastWeek: int(5, 160),
      today: int(0, 40),
    },
    searches: {
      total: int(60, 1_900),
      impressions: int(120, 3_400),
      clickThroughRate: Number((random() * 12).toFixed(2)),
      lastMonth: int(5, 240),
      lastWeek: int(0, 70),
    },
    bookings: {
      total: bookings.length,
      conversionRate: Number((random() * 9).toFixed(2)),
      lastMonth: int(0, 14),
      lastWeek: int(0, 5),
      revenue,
      averageBookingValue: bookings.length
        ? Number((revenue / bookings.length).toFixed(2))
        : 0,
    },
    engagement: {
      avgTimeOnPage: int(35, 420),
      photoViewRate: Number((random() * 100).toFixed(1)),
      inquiryRate: Number((random() * 8).toFixed(2)),
      wishlistRate: Number((random() * 14).toFixed(2)),
      shareRate: Number((random() * 5).toFixed(2)),
    },
    reviews: {
      count: int(3, 180),
      averageRating: Number((3.2 + random() * 1.8).toFixed(2)),
      recentReviews: int(0, 18),
      reviewVelocity: Number((random() * 3).toFixed(2)),
      responseRate: Number((40 + random() * 60).toFixed(1)),
    },
    competition: {
      marketPosition: int(1, 40),
      priceCompetitiveness: Number((random() * 100).toFixed(1)),
      availabilityScore: Number((random() * 100).toFixed(1)),
    },
    popularityScore: int(20, 99),
    trendingScore: int(0, 100),
    lastUpdated: isoAt(nowMs - int(0, 3) * DAY),
  };
};

const analytics: Record<string, PropertyAnalytics> = {};
properties.forEach(property => {
  analytics[property.id] = analyticsFor(
    property,
    reservations.filter(booking => booking.propertyId === property.id)
  );
});

const analyticsValues = Object.values(analytics);
const analyticsSummary: AnalyticsSummary = {
  totalViews: analyticsValues.reduce((sum, item) => sum + item.views.total, 0),
  totalBookings: analyticsValues.reduce(
    (sum, item) => sum + item.bookings.total,
    0
  ),
  totalRevenue: analyticsValues.reduce(
    (sum, item) => sum + item.bookings.revenue,
    0
  ),
  averageRating: Number(
    (
      analyticsValues.reduce(
        (sum, item) => sum + item.reviews.averageRating,
        0
      ) / (analyticsValues.length || 1)
    ).toFixed(2)
  ),
  popularityScore: Math.round(
    analyticsValues.reduce((sum, item) => sum + item.popularityScore, 0) /
      (analyticsValues.length || 1)
  ),
  trendingScore: Math.round(
    analyticsValues.reduce((sum, item) => sum + item.trendingScore, 0) /
      (analyticsValues.length || 1)
  ),
  conversionRate: Number(
    (
      analyticsValues.reduce(
        (sum, item) => sum + item.bookings.conversionRate,
        0
      ) / (analyticsValues.length || 1)
    ).toFixed(2)
  ),
  clickThroughRate: Number(
    (
      analyticsValues.reduce(
        (sum, item) => sum + item.searches.clickThroughRate,
        0
      ) / (analyticsValues.length || 1)
    ).toFixed(2)
  ),
};

/* --------------------------------------------------------------------- dataset */

export interface MockCustomer {
  uid: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'guest' | 'host';
  verified: boolean;
  photoURL: string;
  issues: boolean;
  location: string;
  status: 'active' | 'suspended' | 'pending';
  rating: number;
  lastActive: string;
  createdAt: string;
  totalBookings: number;
  totalSpent: number;
}

const customers: MockCustomer[] = users.map(user => {
  const bookings = reservationsByUser.get(user.uid) ?? [];
  return {
    uid: user.uid,
    id: user.uid,
    name: `${user.firstName} ${user.lastName}`,
    email: user.email,
    phone: user.phoneNumber,
    role: user.role,
    verified: user.emailVerified,
    photoURL: user.photoURL,
    issues: user.riskScore > 82,
    location: user.location,
    status: user.accountStatus === 'banned' ? 'suspended' : user.accountStatus,
    rating: Number((3.1 + random() * 1.9).toFixed(1)),
    lastActive: user.lastActive,
    createdAt: user.createdAt,
    totalBookings: bookings.length,
    totalSpent: bookings.reduce((sum, booking) => sum + booking.totalPrice, 0),
  };
});

export interface MockDataset {
  properties: Kottage[];
  events: EventRecord[];
  eventSales: MockEventSalesSummary;
  reservations: Reservation[];
  users: UserWithStats[];
  customers: MockCustomer[];
  employees: Employee[];
  reviews: MockReview[];
  inquiries: PropertyInquiry[];
  analytics: Record<string, PropertyAnalytics>;
  analyticsSummary: AnalyticsSummary;
  userStats: MockUserStats;
  activities: MockActivity[];
}

let cached: MockDataset | null = null;

/** Built once per page load; deterministic apart from dates anchored to today. */
export const getMockDataset = (): MockDataset => {
  if (!cached) {
    cached = {
      properties,
      events,
      eventSales,
      reservations,
      users: usersWithStats,
      customers,
      employees,
      reviews,
      inquiries,
      analytics,
      analyticsSummary,
      userStats,
      activities,
    };
  }
  return cached;
};
