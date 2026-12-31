import './tests/register.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getLocalNewYearKey,
  getLocalNewYearTarget,
  getManilaDateKey,
  getNewYearCountdownParts,
  getSeasonalTheme,
  isChristmasSeason,
  isFishingUpdateUnlocked,
  isLocalNewYearDay,
  isMaintenanceNoteWindow,
  isNewYearRewardWindow,
  isNewYearSeason,
  isNightTime,
  shouldShowNewYearCelebration,
} from './seasonalTheme.ts';
import {
  claimNewYearReward,
  createNewYearProgressState,
  hasClaimedNewYearReward,
  markNewYearCelebrationSeen,
  sanitizeNewYearProgress,
} from './newYearRules.ts';
import {
  createEmptyGirlEquippedOutfits,
  equipGirlWardrobeItem,
  getGirlWardrobeItem,
} from './girlWardrobe.ts';
import {
  FISHING_CATCHES,
  FISHING_CATCH_ORDER,
  FISHING_RODS,
  FISHING_ROD_ORDER,
  advanceFishingMarker,
  buyFishingRod,
  createFishingProgressState,
  equipFishingRod,
  getFishingCastsRemaining,
  getFishingInventoryCounts,
  getFishingMoodBoost,
  getFishingReelDifficulty,
  completeFishingRequest,
  getFishingStruggle,
  refreshFishingRequests,
  getRandomFishingReelZoneStart,
  isFishingMarkerInZone,
  normalizeFishingProgress,
  recordFishingCatch,
  rollFishingCatch,
  sellFishingCatchBatch,
  startFishingCast,
} from './fishingRules.ts';
import { getWardrobeItem, isWardrobeItemOnSale } from './wardrobe.ts';

const JAN_1_2027_LOCAL = new Date(2027, 0, 1, 10, 0, 0);

test('New Year theme starts Dec 30 8PM Philippine time and ends after Jan 3', () => {
  // 12:00 UTC == 20:00 Asia/Manila.
  assert.equal(isNewYearSeason(new Date(Date.UTC(2026, 11, 30, 11, 59, 59))), false);
  assert.equal(isNewYearSeason(new Date(Date.UTC(2026, 11, 30, 12, 0, 0))), true);
  assert.equal(isNewYearSeason(new Date(Date.UTC(2027, 0, 3, 15, 59, 59))), true);
  assert.equal(isNewYearSeason(new Date(Date.UTC(2027, 0, 3, 16, 0, 0))), false);
  assert.equal(isFishingUpdateUnlocked(new Date(Date.UTC(2026, 11, 30, 11, 59, 59))), false);
  assert.equal(isFishingUpdateUnlocked(new Date(Date.UTC(2026, 11, 30, 12, 0, 0))), true);
});

test('maintenance note shows from 3PM PHT until the 8PM launch', () => {
  assert.equal(isMaintenanceNoteWindow(new Date(Date.UTC(2026, 11, 30, 6, 59, 59))), false);
  assert.equal(isMaintenanceNoteWindow(new Date(Date.UTC(2026, 11, 30, 7, 0, 0))), true);
  assert.equal(isMaintenanceNoteWindow(new Date(Date.UTC(2026, 11, 30, 11, 59, 59))), true);
  assert.equal(isMaintenanceNoteWindow(new Date(Date.UTC(2026, 11, 30, 12, 0, 0))), false);
});

test('New Year theme takes precedence over Christmas during the event', () => {
  const duringEvent = new Date(Date.UTC(2027, 0, 2, 4, 0, 0));
  assert.equal(isChristmasSeason(duringEvent), true);
  assert.equal(getSeasonalTheme(duringEvent), 'newyear');
  assert.equal(getSeasonalTheme(new Date(Date.UTC(2026, 11, 24, 4, 0, 0))), 'christmas');
  assert.equal(getSeasonalTheme(new Date(Date.UTC(2026, 5, 15, 4, 0, 0))), 'default');
});

test('Manila date keys follow Philippine time, not UTC', () => {
  // 16:30 UTC on Dec 30 is already 00:30 on Dec 31 in Manila.
  assert.equal(getManilaDateKey(new Date(Date.UTC(2026, 11, 30, 16, 30))), '2026-12-31');
  assert.equal(getManilaDateKey(new Date(Date.UTC(2026, 11, 30, 15, 30))), '2026-12-30');
});

test('countdown targets midnight Jan 1 in local time', () => {
  const beforeMidnight = new Date(2026, 11, 31, 23, 59, 30);
  assert.equal(getLocalNewYearTarget(beforeMidnight).getTime(), new Date(2027, 0, 1).getTime());
  assert.deepEqual(
    (() => {
      const parts = getNewYearCountdownParts(beforeMidnight);
      return { hours: parts.hours, minutes: parts.minutes, seconds: parts.seconds };
    })(),
    { hours: 0, minutes: 0, seconds: 30 },
  );
  assert.equal(getLocalNewYearKey(beforeMidnight), '2027');
  assert.equal(getLocalNewYearKey(new Date(2027, 0, 1, 0, 0, 1)), '2027');
  assert.equal(isLocalNewYearDay(new Date(2027, 0, 1, 9)), true);
  assert.equal(isLocalNewYearDay(new Date(2027, 0, 2, 9)), false);
});

test('reward window is local Jan 1-3 and celebration shows once per year', () => {
  assert.equal(isNewYearRewardWindow(new Date(2027, 0, 1)), true);
  assert.equal(isNewYearRewardWindow(new Date(2027, 0, 3, 23, 59)), true);
  assert.equal(isNewYearRewardWindow(new Date(2027, 0, 4)), false);
  assert.equal(isNewYearRewardWindow(new Date(2026, 11, 31)), false);
  assert.equal(shouldShowNewYearCelebration(JAN_1_2027_LOCAL, []), true);
  assert.equal(shouldShowNewYearCelebration(JAN_1_2027_LOCAL, ['2027']), false);
  assert.equal(shouldShowNewYearCelebration(new Date(2027, 0, 2), []), false);
});

test('night tint covers 6PM to 6AM local', () => {
  assert.equal(isNightTime(new Date(2026, 11, 31, 18, 0)), true);
  assert.equal(isNightTime(new Date(2027, 0, 1, 5, 59)), true);
  assert.equal(isNightTime(new Date(2027, 0, 1, 6, 0)), false);
  assert.equal(isNightTime(new Date(2027, 0, 1, 12, 0)), false);
});

test('New Year reward grants 5000 coins, 2027 gems and outfits exactly once', () => {
  const fresh = createNewYearProgressState();
  const first = claimNewYearReward(fresh, ['straw_hat'], 100, 10, JAN_1_2027_LOCAL);
  assert.equal(first.result, 'claimed');
  assert.equal(first.coins, 5100);
  assert.equal(first.gems, 2037);
  assert.deepEqual(first.ownedOutfits, ['straw_hat', 'gold_crown_2027', 'party_hat_blue']);
  assert.equal(hasClaimedNewYearReward(first.progress, JAN_1_2027_LOCAL), true);

  const second = claimNewYearReward(
    first.progress,
    first.ownedOutfits,
    first.coins,
    first.gems,
    JAN_1_2027_LOCAL,
  );
  assert.equal(second.result, 'already-claimed');
  assert.equal(second.coins, 5100);
  assert.equal(second.gems, 2037);

  const early = claimNewYearReward(fresh, [], 0, 0, new Date(2026, 11, 31, 12));
  assert.equal(early.result, 'not-available');
  assert.equal(early.gems, 0);
});

test('New Year progress sanitizes junk and keeps valid years', () => {
  assert.deepEqual(sanitizeNewYearProgress(undefined), {
    rewardClaimedYears: [],
    celebrationSeenYears: [],
  });
  const cleaned = sanitizeNewYearProgress({
    rewardClaimedYears: ['2027', '2027', 'junk', 2028, '2026'],
    celebrationSeenYears: 'nope',
  });
  assert.deepEqual(cleaned.rewardClaimedYears, ['2027', '2026']);
  assert.deepEqual(cleaned.celebrationSeenYears, []);
  const marked = markNewYearCelebrationSeen(cleaned, '2027');
  assert.deepEqual(marked.celebrationSeenYears, ['2027']);
  assert.equal(markNewYearCelebrationSeen(marked, '2027'), marked);
});

test('every rod odds table sums to 100 percent', () => {
  for (const rodId of FISHING_ROD_ORDER) {
    const total = FISHING_CATCH_ORDER.reduce(
      (sum, id) => sum + FISHING_RODS[rodId].odds[id],
      0,
    );
    assert.equal(total, 100, rodId);
  }
});

test('catch rolls respect the equipped rod table edges', () => {
  assert.equal(rollFishingCatch('bamboo', () => 0), 'minnow');
  assert.equal(rollFishingCatch('bamboo', () => 0.999), 'treasure_chest');
  // Legendary: cumulative minnow 11 + tilapia 11 = 22 -> 0.15 lands on tilapia (11-22),
  // 0.25 lands on goldfish (22-36).
  assert.equal(rollFishingCatch('legendary', () => 0.15), 'tilapia');
  assert.equal(rollFishingCatch('legendary', () => 0.25), 'goldfish');
  // Golden fish sits at 86-87% for bamboo.
  assert.equal(rollFishingCatch('bamboo', () => 0.865), 'golden_fish');
});

test('casts are limited to 20 per Manila day and reset next day', () => {
  let progress = createFishingProgressState(new Date(Date.UTC(2026, 11, 30, 8, 0)));
  const dayOne = new Date(Date.UTC(2026, 11, 30, 8, 0)).getTime();
  for (let i = 0; i < 20; i += 1) {
    const outcome = startFishingCast(progress, dayOne, () => 0);
    assert.equal(outcome.result, 'started');
    progress = outcome.progress;
  }
  assert.equal(getFishingCastsRemaining(progress, dayOne), 0);
  assert.equal(startFishingCast(progress, dayOne, () => 0).result, 'limit');
  // 16:30 UTC is the next Manila day.
  const nextDay = new Date(Date.UTC(2026, 11, 30, 16, 30)).getTime();
  assert.equal(getFishingCastsRemaining(progress, nextDay), 20);
  assert.equal(startFishingCast(progress, nextDay, () => 0).result, 'started');
});

test('rods must be bought in order and stay bought', () => {
  const fresh = createFishingProgressState();
  assert.equal(buyFishingRod(fresh, 999999, 'golden').result, 'locked');
  assert.equal(buyFishingRod(fresh, 1499, 'sturdy').result, 'poor');
  const bought = buyFishingRod(fresh, 1500, 'sturdy');
  assert.equal(bought.result, 'bought');
  assert.equal(bought.coins, 0);
  assert.equal(buyFishingRod(bought.progress, 0, 'sturdy').result, 'owned');
  assert.equal(buyFishingRod(bought.progress, 4000, 'golden').result, 'bought');
  const equipped = equipFishingRod(bought.progress, 'sturdy');
  assert.equal(equipped.equippedRod, 'sturdy');
  // Equipping an unowned rod is a no-op.
  assert.equal(equipFishingRod(fresh, 'legendary').equippedRod, 'bamboo');
});

test('caught fish are recorded with biggest size and discovery', () => {
  let progress = createFishingProgressState();
  const first = recordFishingCatch(progress, { id: 'koi', sizeCm: 33.34 }, 1000);
  progress = first.progress;
  assert.equal(first.record.sizeCm, 33.3);
  const second = recordFishingCatch(progress, { id: 'koi', sizeCm: 20 }, 2000);
  progress = second.progress;
  assert.equal(progress.biggestBySpecies.koi, 33.3);
  assert.deepEqual(progress.discoveredSpecies, ['koi']);
  // Junk does not enter the album records.
  const junk = recordFishingCatch(progress, { id: 'old_boot', sizeCm: 25 }, 3000);
  assert.deepEqual(junk.progress.discoveredSpecies, ['koi']);
  assert.equal(junk.progress.biggestBySpecies.old_boot, undefined);
});

test('fish inventory sells to the cat at catalog prices', () => {
  let progress = createFishingProgressState();
  progress = recordFishingCatch(progress, { id: 'minnow', sizeCm: 8 }, 1).progress;
  progress = recordFishingCatch(progress, { id: 'minnow', sizeCm: 9 }, 2).progress;
  progress = recordFishingCatch(progress, { id: 'treasure_chest', sizeCm: 35 }, 3).progress;
  assert.deepEqual(getFishingInventoryCounts(progress).minnow, 2);
  const sale = sellFishingCatchBatch(progress, { minnow: 5, treasure_chest: 1 });
  assert.equal(sale.totalSold, 3);
  assert.equal(sale.coinsEarned, 2 * 5 + 200);
  assert.deepEqual(getFishingInventoryCounts(sale.progress).minnow, 0);
  assert.equal(sellFishingCatchBatch(sale.progress, { minnow: 1 }).totalSold, 0);
});

test('legacy fishing progress normalizes to a bamboo-rod starter state', () => {
  const fresh = normalizeFishingProgress(undefined);
  assert.deepEqual(fresh.ownedRods, ['bamboo']);
  assert.equal(fresh.equippedRod, 'bamboo');
  const repaired = normalizeFishingProgress({
    ownedRods: ['golden', 'bogus'],
    equippedRod: 'legendary',
    castsToday: 99,
    inventory: [
      { id: 'koi', sizeCm: 999, caughtAt: 5 },
      { id: 'nope', sizeCm: 1, caughtAt: 1 },
      null,
    ],
  });
  assert.deepEqual(repaired.ownedRods, ['bamboo', 'golden']);
  assert.equal(repaired.equippedRod, 'bamboo');
  assert.equal(repaired.castsToday, 20);
  assert.equal(repaired.inventory.length, 1);
  assert.equal(repaired.inventory[0].sizeCm, FISHING_CATCHES.koi.maxSizeCm);
  assert.equal(repaired.biggestBySpecies.koi, FISHING_CATCHES.koi.maxSizeCm);
});

test('reel difficulty shrinks the zone and speeds the marker for rarer catches', () => {
  const minnow = getFishingReelDifficulty('minnow');
  const golden = getFishingReelDifficulty('golden_fish');
  assert.ok(golden.zoneFraction < minnow.zoneFraction);
  assert.ok(golden.markerSpeedPerSecond > minnow.markerSpeedPerSecond);
  const zoneStart = getRandomFishingReelZoneStart(0.14, () => 0.5);
  assert.ok(zoneStart >= 0.07 && zoneStart + 0.14 <= 1);
  assert.equal(isFishingMarkerInZone(zoneStart + 0.05, zoneStart, 0.14), true);
  assert.equal(isFishingMarkerInZone(zoneStart - 0.01, zoneStart, 0.14), false);
  const bounced = advanceFishingMarker(0.95, 1, 0.2, 1);
  assert.equal(bounced.direction, -1);
  assert.ok(Math.abs(bounced.position - 0.85) < 1e-9);
});

test('mood boost grows with rarity but junk barely cheers', () => {
  assert.ok(getFishingMoodBoost('golden_fish') > getFishingMoodBoost('minnow'));
  assert.equal(getFishingMoodBoost('old_boot'), 1);
  assert.ok(getFishingMoodBoost('treasure_chest') > getFishingMoodBoost('seaweed'));
});

test('New Year wardrobe items exist and only sell during the event', () => {
  const hat = getWardrobeItem('party_hat_red');
  assert.equal(hat.slot, 'head');
  assert.equal(getWardrobeItem('star_glasses').slot, 'face');
  assert.equal(getWardrobeItem('gold_crown_2027').slot, 'head');
  const inEvent = new Date(Date.UTC(2026, 11, 31, 8, 0));
  const offSeason = new Date(Date.UTC(2026, 5, 15, 8, 0));
  assert.equal(isWardrobeItemOnSale(hat, inEvent), true);
  assert.equal(isWardrobeItemOnSale(hat, offSeason), false);
  assert.equal(isWardrobeItemOnSale(getWardrobeItem('straw_hat'), offSeason), true);
});

test('New Year reward outfits can be equipped by girl capybaras', () => {
  const claimed = claimNewYearReward(createNewYearProgressState(), [], 0, 0, JAN_1_2027_LOCAL);
  assert.equal(claimed.result, 'claimed');
  const crown = getGirlWardrobeItem('gold_crown_2027');
  const hat = getGirlWardrobeItem('party_hat_blue');
  assert.ok(crown && hat);
  const equippedCrown = equipGirlWardrobeItem(
    claimed.ownedOutfits,
    createEmptyGirlEquippedOutfits(),
    crown,
  );
  assert.equal(equippedCrown?.head, 'gold_crown_2027');
  const equippedHat = equipGirlWardrobeItem(
    claimed.ownedOutfits,
    createEmptyGirlEquippedOutfits(),
    hat,
  );
  assert.equal(equippedHat?.head, 'party_hat_blue');
});

test('heavy fish require a tap struggle, light fish and junk do not', () => {
  // Tilapia range is 12-25cm; below 65% of the range goes straight to reeling.
  assert.equal(getFishingStruggle({ id: 'tilapia', sizeCm: 15 }), null);
  assert.equal(getFishingStruggle({ id: 'tilapia', sizeCm: 20 }), null);
  // At the 65% threshold (20.5cm) and at max size the fish fights back.
  assert.ok(getFishingStruggle({ id: 'tilapia', sizeCm: 20.5 }));
  // 1-star base 6 taps + round(1 * 4) size bonus = 10 taps, 4000 + 10*300 ms.
  assert.deepEqual(getFishingStruggle({ id: 'tilapia', sizeCm: 25 }), {
    requiredTaps: 10,
    timeLimitMs: 7000,
  });
  // Golden fish is 5 stars: 14 + 4 = 18 taps.
  assert.deepEqual(getFishingStruggle({ id: 'golden_fish', sizeCm: 30 }), {
    requiredTaps: 18,
    timeLimitMs: 9400,
  });
  // Junk never struggles, even at max size.
  assert.equal(getFishingStruggle({ id: 'old_boot', sizeCm: 30 }), null);
  assert.equal(getFishingStruggle({ id: 'treasure_chest', sizeCm: 45 }), null);
});

test('daily fish requests roll per animal and refresh on the next Manila day', () => {
  const now = new Date(2027, 0, 2, 12);
  const progress = createFishingProgressState(now);
  // Random 0: both animals ask for fish; lightest fish, 2 wanted.
  const day1 = refreshFishingRequests(progress, now, () => 0);
  assert.equal(day1.fishingRequests.dateKey, getManilaDateKey(now));
  assert.deepEqual(day1.fishingRequests.byAnimal.bunny, {
    species: 'minnow',
    quantity: 2,
    rewardCoins: 16,
  });
  assert.deepEqual(day1.fishingRequests.byAnimal.duck, {
    species: 'minnow',
    quantity: 2,
    rewardCoins: 16,
  });
  // Same Manila day: unchanged, whatever the rolls.
  assert.equal(
    refreshFishingRequests(day1, new Date(now.getTime() + 30 * 60 * 1000), () => 0.99),
    day1,
  );
  // Next day with high rolls: no fish requests, fresh date key.
  const nextDay = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const day2 = refreshFishingRequests(day1, nextDay, () => 0.99);
  assert.equal(day2.fishingRequests.dateKey, getManilaDateKey(nextDay));
  assert.equal(day2.fishingRequests.byAnimal.bunny, null);
  assert.equal(day2.fishingRequests.byAnimal.duck, null);
});

test('delivering a fish request removes the oldest fish and pays the recomputed reward', () => {
  const now = new Date(2027, 0, 2, 12);
  const progress = {
    ...createFishingProgressState(now),
    inventory: [
      { id: 'tilapia', sizeCm: 20, caughtAt: 300 },
      { id: 'tilapia', sizeCm: 15, caughtAt: 100 },
      { id: 'minnow', sizeCm: 8, caughtAt: 200 },
    ],
    fishingRequests: {
      dateKey: getManilaDateKey(now),
      byAnimal: {
        bunny: { species: 'tilapia', quantity: 2, rewardCoins: 99999 },
        duck: null,
      },
    },
  };
  const delivered = completeFishingRequest(progress, 'bunny', now);
  assert.equal(delivered.status, 'delivered');
  if (delivered.status !== 'delivered') return;
  // Ceil(10 * 1.5) * 2 = 30; the tampered stored reward is ignored.
  assert.equal(delivered.rewardCoins, 30);
  assert.deepEqual(delivered.progress.inventory, [
    { id: 'minnow', sizeCm: 8, caughtAt: 200 },
  ]);
  assert.equal(delivered.progress.fishingRequests.byAnimal.bunny, null);

  assert.equal(completeFishingRequest(progress, 'duck', now).status, 'waiting');
  const short = { ...progress, inventory: progress.inventory.slice(0, 1) };
  assert.equal(completeFishingRequest(short, 'bunny', now).status, 'insufficient');
  assert.equal(
    completeFishingRequest(progress, 'bunny', new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)).status,
    'waiting',
  );
});

test('normalizeFishingProgress sanitizes fish requests and recomputes rewards', () => {
  const normalized = normalizeFishingProgress({
    fishingRequests: {
      dateKey: '2027-01-02',
      byAnimal: {
        bunny: { species: 'koi', quantity: 2, rewardCoins: 99999 },
        duck: { species: 'shark', quantity: 1, rewardCoins: 1 },
      },
    },
  });
  assert.deepEqual(normalized.fishingRequests.byAnimal.bunny, {
    species: 'koi',
    quantity: 2,
    rewardCoins: 180,
  });
  assert.equal(normalized.fishingRequests.byAnimal.duck, null);
  assert.equal(normalized.fishingRequests.dateKey, '2027-01-02');
});
