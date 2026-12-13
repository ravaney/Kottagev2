import React from 'react';
import { isMockApiEnabled } from '../mockApi/config';
import {
  claimMockPerk,
  DEMO_PERKS_EVENT,
  getPerkState,
  PartnerOffer,
  PerkClaim,
  PerkState,
  readMockPerks,
  redeemMockPerk,
  seedDemoPerks,
} from '../mockApi/partnerOffers';

export type { PartnerOffer, PerkClaim, PerkState };

export interface WalletPerk {
  offer: PartnerOffer;
  claim?: PerkClaim;
  state: PerkState;
  /** Perks close soon enough that the wallet should nudge the holder. */
  expiringSoon: boolean;
}

const expiringWindowMs = 7 * 86_400_000;

/**
 * Partner perks live in the demo wallet only for now. Live mode is left empty
 * until vendor accounts and the redeemed-scan endpoint exist, so the UI never
 * pretends a perk is valid when it cannot be redeemed.
 */
export const usePerks = () => {
  const mockMode = isMockApiEnabled();
  const [perks, setPerks] = React.useState<WalletPerk[]>([]);
  const [offers, setOffers] = React.useState<PartnerOffer[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const refresh = React.useCallback(() => {
    if (!mockMode) {
      setPerks([]);
      setOffers([]);
      setLoading(false);
      setError(null);
      return;
    }
    try {
      const { offers: catalogue, claims } = readMockPerks();
      setOffers(catalogue);
      const now = Date.now();
      const resolved = claims
        .map((claim): WalletPerk | null => {
          const offer = catalogue.find(
            candidate => candidate.id === claim.offerId
          );
          if (!offer) {
            return null;
          }
          const state = getPerkState(offer, claim, now);
          return {
            offer,
            claim,
            state,
            expiringSoon:
              state === 'claimed' &&
              Date.parse(offer.validTo) - now < expiringWindowMs,
          };
        })
        .filter((perk): perk is WalletPerk => perk !== null);

      /**
       * Re-claiming after a redemption leaves two records for one offer. Keep the
       * live claim so the wallet never shows the same partner twice.
       */
      const byOffer = new Map<string, WalletPerk>();
      resolved.forEach(perk => {
        const current = byOffer.get(perk.offer.id);
        const better =
          !current ||
          (perk.state === 'claimed' && current.state !== 'claimed') ||
          (perk.state === 'claimed' &&
            current.state === 'claimed' &&
            Date.parse(perk.claim!.claimedAt) >
              Date.parse(current.claim!.claimedAt));
        if (better) {
          byOffer.set(perk.offer.id, perk);
        }
      });

      const next = Array.from(byOffer.values()).sort((left, right) => {
        const rank = (perk: WalletPerk) =>
          perk.state === 'claimed' ? 0 : perk.state === 'redeemed' ? 2 : 1;
        return (
          rank(left) - rank(right) ||
          left.offer.partnerName.localeCompare(right.offer.partnerName)
        );
      });
      setPerks(next);
      setError(null);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Unable to load perks.'
      );
    } finally {
      setLoading(false);
    }
  }, [mockMode]);

  React.useEffect(() => {
    seedDemoPerks();
    refresh();
    if (!mockMode) {
      return () => undefined;
    }
    window.addEventListener(DEMO_PERKS_EVENT, refresh);
    return () => window.removeEventListener(DEMO_PERKS_EVENT, refresh);
  }, [mockMode, refresh]);

  const claimPerk = React.useCallback(
    async (offerId: string, sourcePostId?: string) => {
      const claim = await claimMockPerk({ offerId, sourcePostId });
      refresh();
      return claim;
    },
    [refresh]
  );

  const redeemPerk = React.useCallback(
    async (claimId: string) => {
      const claim = await redeemMockPerk(claimId);
      refresh();
      return claim;
    },
    [refresh]
  );

  const activeCount = perks.filter(perk => perk.state === 'claimed').length;

  return {
    perks,
    offers,
    activeCount,
    loading,
    error,
    isMockMode: mockMode,
    claimPerk,
    redeemPerk,
  };
};
