import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { randomBytes } from 'node:crypto';
import {
  CLAIMS_PATH,
  PERKS_ROOT,
  TOKENS_ROOT,
  canVendorRedeem,
  claimIdFor,
  createRedemptionToken,
  isOfferOpen,
  readOffer,
  validId,
  type PartnerOffer,
  type PerkClaim,
} from './perkCore';

if (!admin.apps.length) admin.initializeApp();
const db = () => admin.database();
const options = { maxInstances: 10 };

function failure(error: unknown): never {
  if (error instanceof HttpsError) throw error;
  throw new HttpsError(
    'invalid-argument',
    error instanceof Error ? error.message : 'Unable to complete this action.'
  );
}

/** Mirrors the account gate used by the social feed callables. */
async function assertActiveAccount(uid: string) {
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Sign in to claim a perk.');
  }
  const user = (await db().ref(`users/${uid}`).get()).val();
  if (
    user &&
    typeof user === 'object' &&
    (user as Record<string, unknown>).accountStatus === 'banned'
  ) {
    throw new HttpsError('permission-denied', 'This account is unavailable.');
  }
}

async function requireOffer(offerId: string): Promise<PartnerOffer> {
  const id = validId(offerId);
  const raw = (await db().ref(`${PERKS_ROOT}/${id}`).get()).val();
  const offer = readOffer(id, raw);
  if (!offer) {
    throw new HttpsError('not-found', 'This perk is no longer available.');
  }
  return offer;
}

/**
 * Server-owned claim creation. The client never writes perkClaims, so a perk
 * cannot be forged and the redemption token is only ever issued here.
 */
export const claimPerk = onCall(options, async request => {
  try {
    const uid = request.auth?.uid || '';
    await assertActiveAccount(uid);
    const input = request.data || {};
    const offer = await requireOffer(String(input.offerId || ''));
    const now = Date.now();

    if (!isOfferOpen(offer, now)) {
      throw new HttpsError('failed-precondition', 'This perk has closed.');
    }

    const claimsRef = db().ref(`users/${uid}/${CLAIMS_PATH}`);
    const claims = (await claimsRef.get()).val() || {};
    const duplicate = Object.values(claims as Record<string, PerkClaim>).find(
      claim => claim && claim.offerId === offer.id && !claim.redeemedAt
    );
    if (duplicate) {
      throw new HttpsError(
        'already-exists',
        'This perk is already in your wallet.'
      );
    }

    // Capacity is funded per offer, so it is reserved transactionally.
    const counterRef = db().ref(`${PERKS_ROOT}/${offer.id}/claimsUsed`);
    const reservation = await counterRef.transaction(
      (current: number | null) => {
        const used = typeof current === 'number' ? current : 0;
        if (offer.claimLimit > 0 && used >= offer.claimLimit) {
          return; // abort: fully claimed
        }
        return used + 1;
      }
    );
    if (!reservation.committed) {
      throw new HttpsError(
        'resource-exhausted',
        'This perk has been fully claimed.'
      );
    }

    const token = createRedemptionToken(randomBytes);
    const id = claimIdFor(offer.id, uid, now, randomBytes(4).toString('hex'));
    const claim: PerkClaim = {
      id,
      offerId: offer.id,
      claimedAt: now,
      redemptionToken: token,
      ...(typeof input.sourcePostId === 'string' && input.sourcePostId
        ? { sourcePostId: validId(input.sourcePostId) }
        : {}),
    };

    await claimsRef.child(id).set(claim);
    await db()
      .ref(`${TOKENS_ROOT}/${token}`)
      .set({ uid, claimId: id, offerId: offer.id });

    return { claim, offer };
  } catch (error) {
    failure(error);
  }
});

/**
 * Vendor redemption. The caller must carry a `vendorId` token that matches the
 * offer's partner, so scanning someone else's QR cannot consume their perk.
 */
export const redeemPerk = onCall(options, async request => {
  try {
    const uid = request.auth?.uid || '';
    if (!uid) {
      throw new HttpsError('unauthenticated', 'Sign in to redeem a perk.');
    }
    const vendorId = String(
      (request.auth?.token as Record<string, unknown>)?.vendorId || ''
    );
    const vendorName =
      String(
        (request.auth?.token as Record<string, unknown>)?.vendorName || ''
      ) || vendorId;

    const input = request.data || {};
    const token = String(input.token || '');
    if (!/^bk_[A-Za-z0-9_-]{10,64}$/.test(token)) {
      throw new HttpsError('not-found', 'This perk code is not recognised.');
    }

    const pointer = (await db().ref(`${TOKENS_ROOT}/${token}`).get()).val() as {
      uid?: string;
      claimId?: string;
      offerId?: string;
    } | null;
    if (!pointer?.uid || !pointer.claimId || !pointer.offerId) {
      throw new HttpsError('not-found', 'This perk code is not recognised.');
    }

    const offer = await requireOffer(pointer.offerId);
    const claimRef = db().ref(
      `users/${pointer.uid}/${CLAIMS_PATH}/${pointer.claimId}`
    );

    const now = Date.now();
    const claim = (await claimRef.get()).val() as PerkClaim | null;
    if (!claim) {
      throw new HttpsError('not-found', 'This perk code is not recognised.');
    }

    const verdict = canVendorRedeem(claim, offer, vendorId, now);
    if (!verdict.ok) {
      throw new HttpsError(
        claim.redeemedAt ? 'already-exists' : 'failed-precondition',
        verdict.reason
      );
    }

    // Transaction keeps a double scan from consuming the perk twice.
    const result = await claimRef.transaction((current: PerkClaim | null) => {
      if (!current || current.redeemedAt) {
        return; // abort
      }
      return {
        ...current,
        redeemedAt: now,
        redeemedBy: { vendorId, vendorName },
      };
    });

    if (!result.committed) {
      throw new HttpsError(
        'already-exists',
        'This perk has already been redeemed.'
      );
    }

    const redeemed = result.snapshot.val() as PerkClaim;
    return {
      redeemed,
      offer,
      voucher: {
        holderUid: pointer.uid,
        redeemedAt: redeemed.redeemedAt,
        vendorName,
      },
    };
  } catch (error) {
    failure(error);
  }
});
