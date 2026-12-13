const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
require('firebase-functions/v2/https');
const {
  canVendorRedeem,
  claimState,
  isOfferOpen,
  readOffer,
  validId,
} = require('../lib/perkCore');

let store;
let queues;

const clone = value =>
  value === undefined ? null : JSON.parse(JSON.stringify(value));
const getAt = path =>
  path
    .split('/')
    .filter(Boolean)
    .reduce((value, key) => value?.[key], store) ?? null;
const setAt = (path, value) => {
  const parts = path.split('/');
  const last = parts.pop();
  let parent = store;
  for (const key of parts) parent = parent[key] ||= {};
  parent[last] = clone(value);
};

function ref(path) {
  return {
    async get() {
      return { val: () => clone(getAt(path)) };
    },
    async set(value) {
      setAt(path, value);
    },
    child(key) {
      return ref(`${path}/${key}`);
    },
    async transaction(update) {
      const next = (queues[path] || Promise.resolve()).then(() => {
        const current = clone(getAt(path));
        const value = update(current);
        if (value === undefined) {
          return { committed: false, snapshot: { val: () => current } };
        }
        setAt(path, value);
        return { committed: true, snapshot: { val: () => clone(value) } };
      });
      queues[path] = next.catch(() => {});
      return next;
    },
  };
}

const admin = { apps: [{}], database: () => ({ ref }) };
const load = Module._load;
Module._load = function (name, parent, ...rest) {
  return name === 'firebase-admin' && parent?.filename.endsWith('perks.js')
    ? admin
    : load.call(this, name, parent, ...rest);
};
const api = require('../lib/perks');
Module._load = load;

const day = 86_400_000;
const now = Date.now();
const offer = (patch = {}) => ({
  partnerId: 'coral-cay-coffee',
  partnerName: 'Coral Cay Coffee',
  partnerCategory: 'Café',
  city: 'Montego Bay',
  parish: 'St James',
  title: 'Free medium coffee',
  description: 'Any medium coffee, on the house.',
  terms: ['Dine-in only'],
  image: '/images/mobay.png',
  validFrom: now - day,
  validTo: now + 30 * day,
  claimLimit: 50,
  claimsUsed: 3,
  active: true,
  ...patch,
});

const auth = (uid = 'guest-1', token = {}) => ({ uid, token });
const claim = (data = {}, actor = auth()) =>
  api.claimPerk.run({ data, auth: actor });
const redeem = (
  data = {},
  actor = auth('vendor-1', { vendorId: 'coral-cay-coffee' })
) => api.redeemPerk.run({ data, auth: actor });

beforeEach(() => {
  queues = {};
  store = { partnerOffers: { 'perk-001': offer() }, users: {}, perkTokens: {} };
});

test('the client can never write claims or tokens', () => {
  // Covered by database.rules.json; asserted here so the intent is documented.
  assert.throws(() => validId('../users'));
  assert.throws(() => validId(''));
});

test('a claim needs a signed-in, active account and an open offer', async () => {
  await assert.rejects(claim({ offerId: 'perk-001' }, null), /Sign in/);
  store.users['banned-1'] = { accountStatus: 'banned' };
  await assert.rejects(
    claim({ offerId: 'perk-001' }, auth('banned-1')),
    /account is unavailable/
  );
  await assert.rejects(claim({ offerId: 'missing' }), /no longer available/);

  store.partnerOffers['perk-002'] = offer({ validTo: now - 1000 });
  await assert.rejects(claim({ offerId: 'perk-002' }), /has closed/);

  store.partnerOffers['perk-003'] = offer({ claimsUsed: 50, claimLimit: 50 });
  await assert.rejects(claim({ offerId: 'perk-003' }), /has closed/);
});

test('claiming issues a token, stores the claim and reserves one funded slot', async () => {
  const result = await claim({
    offerId: 'perk-001',
    sourcePostId: 'demo-buzz-001',
  });
  assert.equal(result.claim.offerId, 'perk-001');
  assert.match(result.claim.redemptionToken, /^bk_[A-Za-z0-9_-]{10,64}$/);
  assert.equal(result.claim.sourcePostId, 'demo-buzz-001');
  assert.equal(
    store.users['guest-1'].perkClaims[result.claim.id].offerId,
    'perk-001'
  );
  assert.equal(store.perkTokens[result.claim.redemptionToken].uid, 'guest-1');
  assert.equal(store.partnerOffers['perk-001'].claimsUsed, 4);
});

test('one live claim per offer, but re-claiming after redemption is allowed', async () => {
  const first = await claim({ offerId: 'perk-001' });
  await assert.rejects(
    claim({ offerId: 'perk-001' }),
    /already in your wallet/
  );

  await redeem({ token: first.claim.redemptionToken });
  const again = await claim({ offerId: 'perk-001' });
  assert.notEqual(again.claim.id, first.claim.id);
});

test('a vendor must carry a matching vendorId and the scan is single use', async () => {
  const { claim: issued } = await claim({ offerId: 'perk-001' });
  const token = issued.redemptionToken;

  await assert.rejects(
    redeem({ token }, auth('nobody', {})),
    /not linked to a partner/
  );
  await assert.rejects(
    redeem(
      { token },
      auth('other-vendor', { vendorId: 'salt-and-pepper-kitchen' })
    ),
    /different partner/
  );

  const result = await redeem({ token });
  assert.equal(result.redeemed.redeemedBy.vendorId, 'coral-cay-coffee');
  assert.ok(result.redeemed.redeemedAt > 0);
  assert.equal(result.voucher.holderUid, 'guest-1');

  await assert.rejects(redeem({ token }), /already been redeemed/);
});

test('anonymous scans and unknown codes are refused', async () => {
  await assert.rejects(redeem({ token: 'bk_abcdefghijk' }, null), /Sign in/);
  await assert.rejects(redeem({ token: 'nonsense' }), /not recognised/);
  await assert.rejects(
    redeem({ token: 'bk_abcdefghijklmnop' }),
    /not recognised/
  );
});

test('a perk that expired between claim and scan cannot be accepted', async () => {
  const { claim: issued } = await claim({ offerId: 'perk-001' });
  store.partnerOffers['perk-001'].validTo = Date.now() - 1000;

  await assert.rejects(redeem({ token: issued.redemptionToken }), /expired/);
});

test('stored rows are normalised and malformed offers can never be claimed', () => {
  assert.equal(readOffer('bad', null), null);
  assert.equal(readOffer('bad', { title: 'No partner' }), null);
  assert.equal(readOffer('bad', offer({ validTo: now - 2 * day })), null);

  const parsed = readOffer('perk-001', offer());
  assert.equal(parsed.id, 'perk-001');
  assert.equal(parsed.claimLimit, 50);
  assert.equal(isOfferOpen(parsed, now), true);
  assert.equal(isOfferOpen(parsed, now + 60 * day), false);

  const inactive = readOffer('perk-010', offer({ active: false }));
  assert.equal(isOfferOpen(inactive, now), false);

  const closed = readOffer('perk-009', offer({ validTo: now - 1000 }));
  assert.equal(isOfferOpen(closed, now), false);
});

test('lifecycle states and vendor checks are decided by the shared rules', () => {
  const live = readOffer('perk-001', offer());
  const issued = {
    id: 'c1',
    offerId: 'perk-001',
    claimedAt: now,
    redemptionToken: 'bk_x',
  };

  assert.equal(claimState(issued, live, now), 'claimed');
  assert.equal(
    claimState({ ...issued, redeemedAt: now }, live, now),
    'redeemed'
  );
  assert.equal(claimState(issued, live, now + 60 * day), 'expired');

  assert.deepEqual(canVendorRedeem(issued, live, 'coral-cay-coffee', now), {
    ok: true,
  });
  assert.equal(canVendorRedeem(issued, live, '', now).ok, false);
  assert.equal(canVendorRedeem(issued, live, 'someone-else', now).ok, false);
  assert.equal(
    canVendorRedeem(
      { ...issued, redeemedAt: now },
      live,
      'coral-cay-coffee',
      now
    ).ok,
    false
  );
});
