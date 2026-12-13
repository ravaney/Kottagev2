/**
 * Pure perk rules shared by the callables and the tests.
 *
 * Nothing here touches Firebase, so the lifecycle rules can be exercised
 * without an emulator. The callables are responsible for reading and writing;
 * this module decides what is allowed.
 */

export const PERKS_ROOT = 'partnerOffers';
export const TOKENS_ROOT = 'perkTokens';
export const CLAIMS_PATH = 'perkClaims';

export interface PartnerOffer {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerCategory: string;
  city: string;
  parish: string;
  title: string;
  description: string;
  terms: string[];
  image: string;
  /** Epoch milliseconds. */
  validFrom: number;
  validTo: number;
  claimLimit: number;
  claimsUsed: number;
  active: boolean;
}

export interface PerkClaim {
  id: string;
  offerId: string;
  claimedAt: number;
  redemptionToken: string;
  sourcePostId?: string;
  redeemedAt?: number;
  redeemedBy?: { vendorId: string; vendorName: string };
}

export type PerkState = 'claimed' | 'redeemed' | 'expired';

export function validId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) {
    throw new Error('Invalid identifier.');
  }
  return value;
}

const asNumber = (value: unknown, fallback = 0) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const asString = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value.trim() : fallback;

/** Normalises a stored offer so a malformed row can never become claimable. */
export function readOffer(id: string, raw: unknown): PartnerOffer | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const row = raw as Record<string, unknown>;
  const partnerId = asString(row.partnerId);
  const title = asString(row.title);
  if (!partnerId || !title) {
    return null;
  }
  const validFrom = asNumber(row.validFrom);
  const validTo = asNumber(row.validTo);
  if (!validFrom || !validTo || validTo <= validFrom) {
    return null;
  }
  return {
    id,
    partnerId,
    partnerName: asString(row.partnerName, partnerId),
    partnerCategory: asString(row.partnerCategory, 'Partner'),
    city: asString(row.city),
    parish: asString(row.parish),
    title,
    description: asString(row.description),
    terms: Array.isArray(row.terms)
      ? row.terms.filter(
          (term): term is string => typeof term === 'string' && !!term.trim()
        )
      : [],
    image: asString(row.image),
    validFrom,
    validTo,
    claimLimit: asNumber(row.claimLimit),
    claimsUsed: Math.max(0, asNumber(row.claimsUsed)),
    active: row.active !== false,
  };
}

/** Closed = inactive, outside its window, or out of funded claims. */
export function isOfferOpen(offer: PartnerOffer, now: number): boolean {
  return (
    offer.active &&
    offer.validFrom <= now &&
    offer.validTo >= now &&
    (offer.claimLimit <= 0 || offer.claimsUsed < offer.claimLimit)
  );
}

export function claimState(
  claim: PerkClaim,
  offer: PartnerOffer,
  now: number
): PerkState {
  if (claim.redeemedAt) {
    return 'redeemed';
  }
  return offer.validTo < now ? 'expired' : 'claimed';
}

/**
 * A vendor may only consume a perk from their own partner account. The identity
 * comes from the verified `vendorId` token, never from the request payload.
 */
export function canVendorRedeem(
  claim: PerkClaim,
  offer: PartnerOffer,
  vendorId: string,
  now: number
): { ok: true } | { ok: false; reason: string } {
  if (!vendorId) {
    return {
      ok: false,
      reason: 'This account is not linked to a partner venue.',
    };
  }
  if (offer.partnerId !== vendorId) {
    return { ok: false, reason: 'This perk belongs to a different partner.' };
  }
  if (claim.redeemedAt) {
    return { ok: false, reason: 'This perk has already been redeemed.' };
  }
  if (offer.validTo < now) {
    return { ok: false, reason: 'This perk has expired.' };
  }
  return { ok: true };
}

export const createRedemptionToken = (random: (size: number) => Buffer) =>
  `bk_${random(18).toString('base64url')}`;

/**
 * Includes a random suffix so two claims for the same offer in the same
 * millisecond cannot overwrite each other.
 */
export const claimIdFor = (
  offerId: string,
  uid: string,
  now: number,
  suffix: string
) => `${validId(offerId)}_${validId(uid)}_${now}_${suffix}`;
