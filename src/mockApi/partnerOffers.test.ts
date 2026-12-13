import {
  claimMockPerk,
  createPartnerOffers,
  findMockPerkByToken,
  getPerkState,
  isPerkClaimable,
  readMockPerks,
  redeemMockPerk,
  redeemMockPerkByToken,
  seedDemoPerks,
} from './partnerOffers';

beforeEach(() => window.sessionStorage.clear());

test('the catalogue spans open, closing-soon and already-closed perks', () => {
  const now = Date.now();
  const offers = createPartnerOffers(now);
  const open = offers.filter(offer => isPerkClaimable(offer, now));
  const closed = offers.filter(offer => !isPerkClaimable(offer, now));
  const closingSoon = open.filter(
    offer => Date.parse(offer.validTo) - now < 7 * 86_400_000
  );

  expect(open.length).toBeGreaterThan(4);
  expect(closed.length).toBeGreaterThan(0);
  expect(closingSoon.length).toBeGreaterThan(0);
});

test('claiming is one live perk per offer and closed perks are refused', async () => {
  const now = Date.now();
  const offers = createPartnerOffers(now);
  const open = offers.find(offer => isPerkClaimable(offer, now))!;
  const closed = offers.find(offer => !isPerkClaimable(offer, now))!;

  const claim = await claimMockPerk(
    { offerId: open.id, sourcePostId: 'post-1' },
    now
  );
  expect(claim.offerId).toBe(open.id);
  expect(readMockPerks().claims).toHaveLength(1);

  await expect(claimMockPerk({ offerId: open.id }, now)).rejects.toThrow(
    /already in your wallet/i
  );
  await expect(claimMockPerk({ offerId: closed.id }, now)).rejects.toThrow(
    /closed/i
  );
});

test('a vendor scan redeems a perk exactly once', async () => {
  const now = Date.now();
  const offers = createPartnerOffers(now);
  const open = offers.find(offer => isPerkClaimable(offer, now))!;
  const claim = await claimMockPerk({ offerId: open.id }, now);

  const redeemed = await redeemMockPerk(claim.id, now);
  expect(redeemed.redeemedAt).toBeTruthy();
  expect(redeemed.redeemedBy?.vendorName).toBe(open.partnerName);

  const stored = readMockPerks();
  expect(
    getPerkState(
      offers.find(offer => offer.id === open.id)!,
      stored.claims[0],
      now
    )
  ).toBe('redeemed');

  await expect(redeemMockPerk(claim.id, now)).rejects.toThrow(
    /already redeemed/i
  );
});

test('an expired claim reads as expired and cannot be scanned', async () => {
  const now = Date.now();
  const offers = createPartnerOffers(now);
  const closed = offers.find(offer => !isPerkClaimable(offer, now))!;
  const claim = {
    id: 'stale-claim',
    offerId: closed.id,
    userId: 'demo',
    claimedAt: new Date(now - 40 * 86_400_000).toISOString(),
    redemptionToken: 'bk_stale',
  };
  window.sessionStorage.setItem(
    'blu-kottage.demo-perks',
    JSON.stringify([claim])
  );

  expect(getPerkState(closed, claim, now)).toBe('expired');
  await expect(redeemMockPerk(claim.id, now)).rejects.toThrow(/expired/i);
});

test('seeding fills the wallet with every lifecycle state', () => {
  seedDemoPerks();
  const { offers, claims } = readMockPerks();
  const now = Date.now();
  const states = claims.map(claim =>
    getPerkState(offers.find(offer => offer.id === claim.offerId)!, claim, now)
  );

  expect(states).toEqual(
    expect.arrayContaining(['claimed', 'redeemed', 'expired'])
  );
  expect(states.filter(state => state === 'claimed').length).toBeGreaterThan(1);
});

test('a scanned QR token resolves to one perk and redeems for the venue', async () => {
  const now = Date.now();
  const offers = createPartnerOffers(now);
  const open = offers.find(offer => isPerkClaimable(offer, now))!;
  const claim = await claimMockPerk({ offerId: open.id }, now);

  const resolved = findMockPerkByToken(claim.redemptionToken, now);
  expect(resolved?.offer.id).toBe(open.id);
  expect(resolved?.state).toBe('claimed');
  expect(findMockPerkByToken('unknown-token', now)).toBeNull();

  const vendor = { vendorId: open.partnerId, vendorName: open.partnerName };
  const redeemed = await redeemMockPerkByToken(
    claim.redemptionToken,
    vendor,
    now
  );
  expect(redeemed.redeemedBy).toEqual(vendor);
  expect(findMockPerkByToken(claim.redemptionToken, now)?.state).toBe(
    'redeemed'
  );

  await expect(
    redeemMockPerkByToken(claim.redemptionToken, vendor, now)
  ).rejects.toThrow(/already redeemed/i);
});

test('a vendor cannot accept an expired perk', async () => {
  const now = Date.now();
  const offers = createPartnerOffers(now);
  const closed = offers.find(offer => !isPerkClaimable(offer, now))!;
  const token = 'bk_expired_token';
  window.sessionStorage.setItem(
    'blu-kottage.demo-perks',
    JSON.stringify([
      {
        id: 'expired-claim',
        offerId: closed.id,
        userId: 'demo',
        claimedAt: new Date(now - 40 * 86_400_000).toISOString(),
        redemptionToken: token,
      },
    ])
  );

  expect(findMockPerkByToken(token, now)?.state).toBe('expired');
  await expect(
    redeemMockPerkByToken(
      token,
      { vendorId: closed.partnerId, vendorName: closed.partnerName },
      now
    )
  ).rejects.toThrow(/expired/i);
});
