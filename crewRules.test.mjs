import './tests/register.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  CHAT_MAX_LENGTH,
  CREW_MAX_MEMBERS,
  DONATION_DAILY_LIMIT,
  REQUEST_COOLDOWN_MS,
  clampDonationAmount,
  crewBadgeName,
  crewFlagName,
  donorBalanceFor,
  isRequestDonatable,
  requestCooldownRemainingMs,
  requestProgressRatio,
  sortCrewMembers,
  validateCrewName,
} = await import('./crewRules.ts');

const member = (user_id, role, joined_at, nickname = user_id) => ({ user_id, nickname, role, joined_at });

test('crew hall sorts by role, then online first, then longest-serving', () => {
  const members = [
    member('m2', 'member', '2026-01-02T00:00:00Z'),
    member('lead', 'leader', '2026-01-05T00:00:00Z'),
    member('m1', 'member', '2026-01-01T00:00:00Z'),
    member('co', 'co_leader', '2026-01-03T00:00:00Z'),
    member('m3', 'member', '2026-01-04T00:00:00Z'),
  ];
  const sorted = sortCrewMembers(members, new Set(['m3', 'co']));
  assert.deepEqual(
    sorted.map((entry) => entry.user_id),
    ['lead', 'co', 'm3', 'm1', 'm2'],
  );
});

test('donations are clamped by donor balance and remaining amount', () => {
  assert.equal(clampDonationAmount(10, 4, 7), 4);
  assert.equal(clampDonationAmount(10, 40, 7), 7);
  assert.equal(clampDonationAmount(3, 40, 7), 3);
  assert.equal(clampDonationAmount(0, 40, 7), 0);
  assert.equal(clampDonationAmount(Number.NaN, 40, 7), 0);
});

test('donor balance reads the right wallet per request kind', () => {
  const balances = {
    coins: 250,
    seeds: { carrot: 3, daisy: 0, strawberry: 1, sunflower: 0 },
    harvests: { carrot: 9, daisy: 2, strawberry: 0, sunflower: 5 },
  };
  assert.equal(donorBalanceFor(balances, 'coins', null), 250);
  assert.equal(donorBalanceFor(balances, 'seeds', 'carrot'), 3);
  assert.equal(donorBalanceFor(balances, 'crops', 'sunflower'), 5);
  assert.equal(donorBalanceFor(balances, 'seeds', null), 0);
  assert.equal(donorBalanceFor({ ...balances, coins: Number.NaN }, 'coins', null), 0);
});

test('request progress and donatability handle completion and expiry', () => {
  const now = Date.parse('2026-12-27T12:00:00Z');
  assert.equal(requestProgressRatio(10, 5), 0.5);
  assert.equal(requestProgressRatio(10, 99), 1);
  assert.equal(requestProgressRatio(0, 5), 0);
  const open = { status: 'open', expires_at: '2026-12-28T12:00:00Z', amount: 4, fulfilled: 1 };
  assert.equal(isRequestDonatable(open, now), true);
  assert.equal(isRequestDonatable({ ...open, fulfilled: 4 }, now), false);
  assert.equal(isRequestDonatable({ ...open, expires_at: '2026-12-26T12:00:00Z' }, now), false);
  assert.equal(isRequestDonatable({ ...open, status: 'cancelled' }, now), false);
});

test('request cooldown is 30 minutes and crew basics match the server limits', () => {
  const now = 1_800_000_000_000;
  assert.equal(requestCooldownRemainingMs(now - 29 * 60 * 1000, now), 60 * 1000);
  assert.equal(requestCooldownRemainingMs(now - 31 * 60 * 1000, now), 0);
  assert.equal(requestCooldownRemainingMs(null, now), 0);
  assert.equal(REQUEST_COOLDOWN_MS, 30 * 60 * 1000);
  assert.equal(CREW_MAX_MEMBERS, 20);
  assert.equal(DONATION_DAILY_LIMIT, 10);
  assert.equal(CHAT_MAX_LENGTH, 200);
});

test('crew appearance names line up with the asset files', () => {
  assert.equal(crewFlagName('teal'), 'flag_teal');
  assert.equal(crewBadgeName('shield', 'pink'), 'shield_pink');
  assert.equal(validateCrewName('  Cozy Capys  '), 'Cozy Capys');
  assert.equal(validateCrewName('x'), null);
  assert.equal(validateCrewName('a'.repeat(25)), null);
});
