import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyStarPassCatalog,
  buildStarPassTasks,
  getStarPassReward,
  getStarPassTaskRefreshLimit,
  getStarPassWeek,
  STAR_PASS_GROWTH_REWARDS,
  STAR_PASS_SHOP_ITEMS,
} from './starPassRules.ts';

const labels = (rewards) => rewards.map((reward) => reward.kind);

test('Star Pass schedule uses Manila week boundaries and stops after W4', () => {
  assert.equal(getStarPassWeek(Date.UTC(2027, 0, 1, 15, 59))?.id, undefined);
  assert.equal(getStarPassWeek(Date.UTC(2027, 0, 1, 16, 0))?.id, 'w1_starbloom');
  assert.equal(getStarPassWeek(Date.UTC(2027, 0, 10, 15, 59))?.id, 'w1_starbloom');
  assert.equal(getStarPassWeek(Date.UTC(2027, 0, 10, 16, 0))?.id, 'w2_sakura');
  assert.equal(getStarPassWeek(Date.UTC(2027, 0, 31, 15, 59))?.id, 'w4_honey');
  assert.equal(getStarPassWeek(Date.UTC(2027, 0, 31, 16, 0)), null);
});

test('Premium level rewards include the Star Pass track plus their own extras', () => {
  assert.deepEqual(labels(getStarPassReward(1, 'pass', 'star')), ['outfit']);
  assert.deepEqual(labels(getStarPassReward(1, 'pass', 'premium')), ['outfit', 'outfit']);
  assert.deepEqual(labels(getStarPassReward(10, 'pass', 'premium')), ['gems', 'decor']);
  assert.deepEqual(labels(getStarPassReward(15, 'pass', 'star')), [
    'outfit',
    'gems',
    'star_tokens',
  ]);
  assert.deepEqual(labels(getStarPassReward(15, 'pass', 'premium')), [
    'outfit',
    'gems',
    'star_tokens',
    'outfit',
    'frame',
  ]);
});

test('Daily and weekly task points match the pass rules', () => {
  const access = { level: 20, fishingUnlocked: true, farmOwned: true };
  const daily = buildStarPassTasks('daily', 'test-seed', access);
  const weekly = buildStarPassTasks('weekly', 'test-seed', access);
  assert.equal(daily.length, 3);
  assert.deepEqual(daily.map((task) => task.points), [40, 30, 30]);
  assert.equal(weekly.length, 3);
  assert.deepEqual(weekly.map((task) => task.points), [300, 300, 300]);
});

test('Locked feature tasks are not assigned', () => {
  const access = { level: 20, fishingUnlocked: false, farmOwned: false };
  for (let index = 0; index < 20; index += 1) {
    const tasks = buildStarPassTasks('daily', `seed-${index}`, access);
    assert.ok(tasks.every((task) => !['fish', 'farm_water', 'farm_harvest'].includes(task.action)));
  }
});

test('Weekly shop and lifetime growth tables match the specification', () => {
  assert.deepEqual(
    STAR_PASS_SHOP_ITEMS.map((item) => [item.id, item.price, item.weeklyLimit]),
    [
      ['super_fertilizer', 30, 3],
      ['carrot_seeds', 10, 10],
      ['coins', 40, 5],
      ['gems', 80, 2],
      ['decor', 250, 1],
      ['fertilizer', 25, 5],
    ],
  );
  assert.deepEqual(
    STAR_PASS_GROWTH_REWARDS.map((milestone) => milestone.level),
    [15, 30, 60, 100],
  );
});

test('Catalog settings replace the offline fallback values', () => {
  assert.equal(
    applyStarPassCatalog({
      settings: {
        level_gem_price: 150,
        gift_cutoff_hours: 24,
        star_refreshes_per_day: 1,
        premium_refreshes_per_day: 3,
        star_point_boost_percent: 20,
        premium_point_boost_percent: 30,
      },
    }),
    true,
  );
  assert.equal(getStarPassTaskRefreshLimit('star'), 1);
  assert.equal(getStarPassTaskRefreshLimit('premium'), 3);
});
