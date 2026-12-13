import { MOCK_ADMIN_UID } from './session';

export type PartnerOfferCategory =
  | 'Café'
  | 'Restaurant'
  | 'Bar'
  | 'Hotel'
  | 'Experience';

/**
 * A third-party partner benefit. Perks are claimed from an Island Buzz post and
 * redeemed in person: the wallet shows a QR that a vendor scans, and the scan is
 * the only thing that consumes the perk.
 */
export interface PartnerOffer {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerCategory: PartnerOfferCategory;
  city: string;
  parish: string;
  title: string;
  description: string;
  terms: string[];
  image: string;
  validFrom: string;
  validTo: string;
  /** Total claims the partner agreed to fund. */
  claimLimit: number;
  /** Claims already taken, used for the "x left" hint. */
  claimsUsed: number;
}

export interface PerkClaim {
  id: string;
  offerId: string;
  userId: string;
  claimedAt: string;
  /** Opaque, re-issuable token. Encoded in the wallet QR, never the claim id. */
  redemptionToken: string;
  redeemedAt?: string;
  redeemedBy?: { vendorId: string; vendorName: string };
  /** Buzz post that carried the claim button, kept for promoter attribution. */
  sourcePostId?: string;
}

export type PerkState = 'claimed' | 'redeemed' | 'expired' | 'unavailable';

export interface ResolvedPerk {
  claim: PerkClaim;
  offer: PartnerOffer;
  state: PerkState;
}

export const DEMO_PERKS_KEY = 'blu-kottage.demo-perks';
export const DEMO_PERKS_EVENT = 'blu-kottage-demo-perks-changed';

const day = 86_400_000;

const offers: PartnerOffer[] = [
  {
    id: 'perk-001',
    partnerId: 'coral-cay-coffee',
    partnerName: 'Coral Cay Coffee',
    partnerCategory: 'Café',
    city: 'Montego Bay',
    parish: 'St James',
    title: 'Free medium coffee',
    description:
      'Any medium hot or iced coffee, on the house, when you show your Blue Kottage perk at the counter.',
    terms: [
      'One perk per person, per visit',
      'Dine-in only',
      'Not valid with other promotions',
    ],
    image: '/images/mobay.png',
    validFrom: new Date(Date.parse('2026-12-01T09:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-02-28T22:00:00.000Z')).toISOString(),
    claimLimit: 120,
    claimsUsed: 64,
  },
  {
    id: 'perk-002',
    partnerId: 'salt-and-pepper-kitchen',
    partnerName: 'Salt & Pepper Kitchen',
    partnerCategory: 'Restaurant',
    city: 'Kingston',
    parish: 'St Andrew',
    title: 'Free appetiser with any main',
    description:
      'Order any main course and the kitchen sends out an appetiser of the day.',
    terms: [
      'Available for lunch and dinner',
      'One appetiser per table',
      'Show the perk before ordering',
    ],
    image: '/frenchman.jpg',
    validFrom: new Date(Date.parse('2026-12-01T11:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-03-15T22:00:00.000Z')).toISOString(),
    claimLimit: 200,
    claimsUsed: 118,
  },
  {
    id: 'perk-003',
    partnerId: 'blue-mountain-roasters',
    partnerName: 'Blue Mountain Roasters',
    partnerCategory: 'Café',
    city: 'Newcastle',
    parish: 'St Andrew',
    title: '20% off any bag of beans',
    description:
      'Take home freshly roasted Blue Mountain beans at 20% off at the roastery counter.',
    terms: ['Retail bags only', 'Maximum two bags per claim'],
    image: '/bluemountain.jpg',
    validFrom: new Date(Date.parse('2026-12-01T08:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-01-31T21:00:00.000Z')).toISOString(),
    claimLimit: 80,
    claimsUsed: 31,
  },
  {
    id: 'perk-004',
    partnerId: 'likkle-lime-bar',
    partnerName: 'Likkle Lime Bar',
    partnerCategory: 'Bar',
    city: 'Ocho Rios',
    parish: 'St Ann',
    title: 'Two-for-one rum punch',
    description:
      'Two rum punches for the price of one, every day before 6pm at the beachside bar.',
    terms: ['Before 6pm only', 'Two drinks per claim', '18+ with ID'],
    image: '/negril.jpg',
    validFrom: new Date(Date.parse('2026-12-01T12:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-04-30T23:00:00.000Z')).toISOString(),
    claimLimit: 150,
    claimsUsed: 92,
  },
  {
    id: 'perk-005',
    partnerId: 'fern-gully-guesthouse',
    partnerName: 'Fern Gully Guesthouse',
    partnerCategory: 'Hotel',
    city: 'Ocho Rios',
    parish: 'St Ann',
    title: 'Late checkout + welcome drink',
    description:
      'Stay a little longer with 2pm checkout and a welcome drink at the terrace bar.',
    terms: [
      'Subject to availability on the day',
      'Direct bookings only',
      'One perk per stay',
    ],
    image: '/Geejam1.jpg',
    validFrom: new Date(Date.parse('2026-12-01T15:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-06-30T22:00:00.000Z')).toISOString(),
    claimLimit: 60,
    claimsUsed: 22,
  },
  {
    id: 'perk-006',
    partnerId: 'portland-jerk-pit',
    partnerName: 'Portland Jerk Pit',
    partnerCategory: 'Restaurant',
    city: 'Port Antonio',
    parish: 'Portland',
    title: 'Free festival side with any jerk plate',
    description:
      'Any jerk plate comes with a festival side on the house, cooked to order.',
    terms: ['Dine-in only', 'While daily stock lasts'],
    image: '/images/portland.png',
    validFrom: new Date(Date.parse('2026-12-01T10:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-05-31T23:00:00.000Z')).toISOString(),
    claimLimit: 100,
    claimsUsed: 47,
  },
  {
    id: 'perk-007',
    partnerId: 'treasure-beach-gelato',
    partnerName: 'Treasure Beach Gelato',
    partnerCategory: 'Café',
    city: 'Treasure Beach',
    parish: 'St Elizabeth',
    title: 'Free single scoop',
    description:
      'A single scoop of any flavour, on the house, at the beach cart.',
    terms: ['One scoop per claim', 'Flavours rotate daily'],
    image: '/images/doctors-cave.png',
    validFrom: new Date(Date.parse('2026-12-01T10:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-03-31T23:00:00.000Z')).toISOString(),
    claimLimit: 75,
    claimsUsed: 39,
  },
  {
    id: 'perk-008',
    partnerId: 'negril-sunset-watersports',
    partnerName: 'Negril Sunset Watersports',
    partnerCategory: 'Experience',
    city: 'Negril',
    parish: 'Westmoreland',
    title: '15% off the sunset sail',
    description:
      'Cruise the west end at golden hour with 15% off the scheduled sunset sail.',
    terms: ['Advance booking required', 'Weather dependent'],
    image: '/negril.jpg',
    validFrom: new Date(Date.parse('2026-12-01T09:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2027-04-15T22:00:00.000Z')).toISOString(),
    claimLimit: 90,
    claimsUsed: 58,
  },
  {
    id: 'perk-009',
    partnerId: 'mango-tree-smoothies',
    partnerName: 'Mango Tree Smoothies',
    partnerCategory: 'Café',
    city: 'Portmore',
    parish: 'St Catherine',
    title: 'Free small smoothie',
    description: 'A small fruit smoothie of your choice at the roadside stand.',
    terms: ['One per claim', 'Seasonal fruit only'],
    image: '/images/doctors-cave.png',
    validFrom: new Date(Date.parse('2026-11-01T09:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2026-11-30T22:00:00.000Z')).toISOString(),
    claimLimit: 60,
    claimsUsed: 41,
  },
  {
    id: 'perk-010',
    partnerId: 'irie-bowl-kitchen',
    partnerName: 'Irie Bowl Kitchen',
    partnerCategory: 'Restaurant',
    city: 'Falmouth',
    parish: 'Trelawny',
    title: 'Free juice with any bowl',
    description:
      'Any bowl comes with a fresh fruit juice while the offer runs this week.',
    terms: ['Dine-in only', 'One juice per bowl'],
    image: '/frenchman.jpg',
    validFrom: new Date(Date.parse('2026-11-20T11:00:00.000Z')).toISOString(),
    validTo: new Date(Date.parse('2026-12-20T22:00:00.000Z')).toISOString(),
    claimLimit: 40,
    claimsUsed: 12,
  },
];

/**
 * Validity expressed in days from "now" so the demo always has a full spread of
 * lifecycle states: healthy offers, one closing soon, and one already closed.
 */
const validityDays = [90, 120, 45, 150, 200, 180, 75, 210, -3, 4];

export const createPartnerOffers = (now = Date.now()): PartnerOffer[] =>
  offers.map((offer, index) => ({
    ...offer,
    terms: [...offer.terms],
    validFrom: new Date(now - 30 * day).toISOString(),
    validTo: new Date(now + (validityDays[index] ?? 90) * day).toISOString(),
  }));

const createToken = (seed: string) =>
  `bk_${seed}_${Math.random().toString(36).slice(2, 10)}${Math.random()
    .toString(36)
    .slice(2, 10)}`;

const normalizeClaim = (value: unknown): PerkClaim | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const raw = value as Partial<PerkClaim>;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.offerId !== 'string' ||
    typeof raw.redemptionToken !== 'string'
  ) {
    return null;
  }
  return {
    id: raw.id,
    offerId: raw.offerId,
    userId: typeof raw.userId === 'string' ? raw.userId : MOCK_ADMIN_UID,
    claimedAt:
      typeof raw.claimedAt === 'string'
        ? raw.claimedAt
        : new Date().toISOString(),
    redemptionToken: raw.redemptionToken,
    redeemedAt: typeof raw.redeemedAt === 'string' ? raw.redeemedAt : undefined,
    redeemedBy:
      raw.redeemedBy && typeof raw.redeemedBy === 'object'
        ? {
            vendorId: String(raw.redeemedBy.vendorId || 'demo-vendor'),
            vendorName: String(raw.redeemedBy.vendorName || 'Demo vendor'),
          }
        : undefined,
    sourcePostId:
      typeof raw.sourcePostId === 'string' ? raw.sourcePostId : undefined,
  };
};

const readStoredClaims = (): PerkClaim[] => {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const parsed = JSON.parse(
      window.sessionStorage.getItem(DEMO_PERKS_KEY) || '[]'
    );
    const list = Array.isArray(parsed) ? parsed : [];
    return list
      .map(normalizeClaim)
      .filter((claim): claim is PerkClaim => Boolean(claim));
  } catch {
    return [];
  }
};

const writeStoredClaims = (claims: PerkClaim[]) => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(DEMO_PERKS_KEY, JSON.stringify(claims));
    window.dispatchEvent(new Event(DEMO_PERKS_EVENT));
  } catch {
    // Session storage can be unavailable in private mode; the perk simply is not kept.
  }
};

export const readMockPerks = () => ({
  offers: createPartnerOffers(),
  claims: readStoredClaims(),
});

/** Lifecycle of a perk already in the wallet. Offers with no claim are not shown. */
export const getPerkState = (
  offer: PartnerOffer,
  claim: PerkClaim | undefined,
  now = Date.now()
): PerkState => {
  if (!claim) {
    return 'unavailable';
  }
  if (claim.redeemedAt) {
    return 'redeemed';
  }
  return Date.parse(offer.validTo) < now ? 'expired' : 'claimed';
};

export const isPerkClaimable = (offer: PartnerOffer, now = Date.now()) =>
  Date.parse(offer.validTo) >= now && offer.claimsUsed < offer.claimLimit;

/**
 * Seeds the wallet with one claim in every lifecycle state so the Perks tab has
 * representative content without the tester having to claim four times.
 */
export function seedDemoPerks(now = Date.now()): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (window.sessionStorage.getItem(DEMO_PERKS_KEY)) {
      return;
    }
    const base = createPartnerOffers(now);
    const claim = (
      index: number,
      claimedAt: number,
      redeemedAt?: number
    ): PerkClaim => ({
      id: `perk-claim-demo-${index}`,
      offerId: base[index].id,
      userId: MOCK_ADMIN_UID,
      claimedAt: new Date(claimedAt).toISOString(),
      redemptionToken: `bk_demo_${index}_${Math.random().toString(36).slice(2, 12)}`,
      redeemedAt: redeemedAt ? new Date(redeemedAt).toISOString() : undefined,
      redeemedBy: redeemedAt
        ? { vendorId: 'demo-vendor', vendorName: base[index].partnerName }
        : undefined,
    });
    writeStoredClaims([
      claim(0, now - 12 * day, now - 10 * day),
      claim(2, now - 4 * day),
      claim(8, now - 40 * day),
      claim(9, now - 2 * day),
    ]);
  } catch {
    // Demo perks are optional; ignore storage failures.
  }
}

export async function claimMockPerk(
  input: {
    offerId: string;
    sourcePostId?: string;
  },
  now = Date.now()
): Promise<PerkClaim> {
  const offer = createPartnerOffers(now).find(
    candidate => candidate.id === input.offerId
  );
  if (!offer) {
    throw new Error('This perk is no longer available.');
  }
  const claims = readStoredClaims();
  if (!isPerkClaimable(offer, now)) {
    throw new Error('This perk has closed.');
  }
  if (claims.some(claim => claim.offerId === offer.id && !claim.redeemedAt)) {
    throw new Error('This perk is already in your wallet.');
  }
  const claim: PerkClaim = {
    id: `perk-claim-${offer.id}-${Date.parse(new Date(now).toISOString())}`,
    offerId: offer.id,
    userId: MOCK_ADMIN_UID,
    claimedAt: new Date(now).toISOString(),
    redemptionToken: createToken(offer.id),
    sourcePostId: input.sourcePostId,
  };
  writeStoredClaims([claim, ...claims]);
  return claim;
}

/**
 * Single place where a perk is consumed. Both entry points (the wallet's mock
 * scan and the vendor page) resolve a claim and then land here, so the
 * single-use and expiry rules can never drift apart.
 */
const consumeClaim = (
  claim: PerkClaim,
  offer: PartnerOffer,
  vendor: { vendorId: string; vendorName: string },
  now: number
): PerkClaim => {
  if (claim.redeemedAt) {
    throw new Error(
      `Already redeemed on ${new Date(claim.redeemedAt).toLocaleDateString()}.`
    );
  }
  if (Date.parse(offer.validTo) < now) {
    throw new Error('This perk expired and cannot be accepted.');
  }
  const next: PerkClaim = {
    ...claim,
    redeemedAt: new Date(now).toISOString(),
    redeemedBy: vendor,
  };
  writeStoredClaims(
    readStoredClaims().map(candidate =>
      candidate.id === next.id ? next : candidate
    )
  );
  return next;
};

/** Mock vendor scan from the wallet; stands in for a partner scanning the QR. */
export async function redeemMockPerk(
  claimId: string,
  now = Date.now()
): Promise<PerkClaim> {
  const claim = readStoredClaims().find(candidate => candidate.id === claimId);
  if (!claim) {
    throw new Error('This perk could not be found.');
  }
  const offer = createPartnerOffers(now).find(
    candidate => candidate.id === claim.offerId
  );
  if (!offer) {
    throw new Error('This perk is no longer available.');
  }
  return consumeClaim(
    claim,
    offer,
    { vendorId: offer.partnerId, vendorName: offer.partnerName },
    now
  );
}

/** Resolve a scanned wallet QR token to the perk it represents. */
export const findMockPerkByToken = (
  token: string,
  now = Date.now()
): ResolvedPerk | null => {
  if (!token) {
    return null;
  }
  const claim = readStoredClaims().find(
    candidate => candidate.redemptionToken === token
  );
  if (!claim) {
    return null;
  }
  const offer = createPartnerOffers(now).find(
    candidate => candidate.id === claim.offerId
  );
  if (!offer) {
    return null;
  }
  return { claim, offer, state: getPerkState(offer, claim, now) };
};

/**
 * Vendor redemption. Scanning the QR only resolves a perk; nothing is consumed
 * until a signed-in partner confirms, so a shared screenshot burns the perk at
 * most, and never for value the vendor did not authorise.
 */
export async function redeemMockPerkByToken(
  token: string,
  vendor: { vendorId: string; vendorName: string },
  now = Date.now()
): Promise<PerkClaim> {
  const resolved = findMockPerkByToken(token, now);
  if (!resolved) {
    throw new Error('This perk code is not recognised.');
  }
  return consumeClaim(resolved.claim, resolved.offer, vendor, now);
}
