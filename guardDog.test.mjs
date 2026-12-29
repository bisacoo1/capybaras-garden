import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearFriendCollectedPlot,
  parseFriendCropCollectionResult,
  parseFriendGarden,
  parseGuardDogCollectionNotices,
  parseGuardDogFeedResult,
  parseGuardDogStatus,
} from './guardDog.ts';

const asleepStatus = {
  is_awake: false,
  awake_until: null,
  free_feed_available: true,
};

test('guard dog status accepts authoritative server state and rejects malformed values', () => {
  assert.deepEqual(
    parseGuardDogStatus({
      is_awake: true,
      awake_until: '2026-12-24T20:00:00Z',
      free_feed_available: false,
    }),
    {
      isAwake: true,
      awakeUntil: '2026-12-24T20:00:00Z',
      freeFeedAvailable: false,
    },
  );
  assert.equal(
    parseGuardDogStatus({
      is_awake: 'true',
      awake_until: null,
      free_feed_available: true,
    }),
    null,
  );
  assert.equal(
    parseGuardDogStatus({
      is_awake: false,
      awake_until: 1,
      free_feed_available: true,
    }),
    null,
  );
});

test('dog feeding response validates the charged balance and free-feed flag', () => {
  assert.deepEqual(
    parseGuardDogFeedResult({
      is_awake: true,
      awake_until: '2026-12-24T20:00:00Z',
      free_feed_available: false,
      free_feed: true,
      coins: 500,
    }),
    {
      isAwake: true,
      awakeUntil: '2026-12-24T20:00:00Z',
      freeFeedAvailable: false,
      wasFree: true,
      coins: 500,
    },
  );
  assert.deepEqual(
    parseGuardDogFeedResult({
      is_awake: true,
      awake_until: '2026-12-24T20:00:00Z',
      free_feed_available: false,
      free_feed: false,
      coins: 400,
    }),
    {
      isAwake: true,
      awakeUntil: '2026-12-24T20:00:00Z',
      freeFeedAvailable: false,
      wasFree: false,
      coins: 400,
    },
  );
  assert.equal(
    parseGuardDogFeedResult({
      ...asleepStatus,
      free_feed: true,
      coins: -1,
    }),
    null,
  );
});

test('friend crop collection parses success and protected or unavailable results', () => {
  assert.deepEqual(
    parseFriendCropCollectionResult({
      status: 'collected',
      crop: 'carrot',
      visitor_harvest: 2,
      dog_status: asleepStatus,
    }),
    {
      status: 'collected',
      crop: 'carrot',
      visitorHarvest: 2,
      dog: { isAwake: false, awakeUntil: null, freeFeedAvailable: true },
    },
  );
  assert.deepEqual(
    parseFriendCropCollectionResult({ status: 'guarded', dog_status: { ...asleepStatus, is_awake: true } }),
    {
      status: 'guarded',
      dog: { isAwake: true, awakeUntil: null, freeFeedAvailable: true },
    },
  );
  assert.deepEqual(parseFriendCropCollectionResult({ status: 'not_ripe' }), {
    status: 'not-ripe',
  });
  assert.deepEqual(parseFriendCropCollectionResult({ status: 'not_collectable' }), {
    status: 'not-collectable',
  });
  assert.deepEqual(parseFriendCropCollectionResult({ status: 'empty' }), { status: 'empty' });
  assert.equal(
    parseFriendCropCollectionResult({
      status: 'collected',
      crop: 'unknown',
      visitor_harvest: 1,
      dog_status: asleepStatus,
    }),
    null,
  );
});

test('friend garden response validates plot data before exposing it to visitors', () => {
  const garden = {
    owner_id: 'owner-id',
    owner_nickname: 'Mochi',
    plots: { '5,4': { crop: 'carrot', stage: 2, wateredUntil: null } },
    garden_soil_tiles: [{ col: 6, row: 4 }],
    placed_garden_fences: [{ col: 4, row: 4, orientation: 'horizontal' }],
    player: { col: 7, row: 6 },
    facing: 'up',
    equipped_outfits: { body: null, neck: null, face: null, head: null },
    dog_status: asleepStatus,
  };

  assert.deepEqual(parseFriendGarden(garden), {
    ownerId: 'owner-id',
    ownerNickname: 'Mochi',
    plots: {
      '5,4': {
        crop: 'carrot',
        stage: 2,
        wateredUntil: null,
        fertilizer: null,
        growthDuration: null,
        isGolden: false,
      },
    },
    gardenSoilTiles: [{ col: 6, row: 4 }],
    placedGardenFences: [{ col: 4, row: 4, orientation: 'horizontal' }],
    player: { col: 7, row: 6 },
    facing: 'up',
    capybaraType: 'boy',
    equippedOutfits: { body: null, neck: null, face: null, head: null },
    girlEquippedOutfits: { dress: null, accessory: null, head: null },
    dog: { isAwake: false, awakeUntil: null, freeFeedAvailable: true },
  });
  assert.deepEqual(
    parseFriendGarden({ ...garden, plots: { '99,4': { crop: 'carrot', stage: 2, wateredUntil: null } } })
      ?.plots,
    {},
  );
  const fertilizedGarden = parseFriendGarden({
    ...garden,
    plots: {
      '5,4': {
        crop: 'carrot',
        stage: 1,
        wateredUntil: 30_000,
        fertilizer: 'super',
        growthDuration: 30_000,
      },
    },
  });
  assert.equal(fertilizedGarden?.plots['5,4']?.fertilizer, 'super');
  assert.equal(fertilizedGarden?.plots['5,4']?.growthDuration, 30_000);
  const goldenGarden = parseFriendGarden({
    ...garden,
    plots: { '5,4': { crop: 'carrot', stage: 2, wateredUntil: null, isGolden: true } },
  });
  assert.equal(goldenGarden?.plots['5,4']?.isGolden, true);

  const girlGarden = parseFriendGarden({
    ...garden,
    capybara_type: 'girl',
    girl_equipped_outfits: { dress: 'princess_gown', head: 'tiara' },
  });
  assert.equal(girlGarden?.capybaraType, 'girl');
  assert.deepEqual(girlGarden?.girlEquippedOutfits, {
    dress: 'princess_gown',
    accessory: null,
    head: 'tiara',
  });
});

test('friend gardens and notices accept the expanded 24x18 coordinates', () => {
  const garden = {
    owner_id: 'owner-id',
    owner_nickname: 'Mochi',
    plots: { '23,17': { crop: 'carrot', stage: 2, wateredUntil: null } },
    garden_soil_tiles: [{ col: 23, row: 17 }],
    placed_garden_fences: [{ col: 22, row: 17, orientation: 'horizontal' }],
    player: { col: 22.25, row: 16.25 },
    facing: 'down',
    equipped_outfits: { body: null, neck: null, face: null, head: null },
    dog_status: asleepStatus,
  };
  const parsed = parseFriendGarden(garden);
  assert.equal(parsed?.plots['23,17']?.crop, 'carrot');
  assert.deepEqual(parsed?.gardenSoilTiles, [{ col: 23, row: 17 }]);
  assert.deepEqual(parsed?.placedGardenFences, [
    { col: 22, row: 17, orientation: 'horizontal' },
  ]);
  assert.deepEqual(parsed?.player, { col: 22.25, row: 16.25 });
  assert.equal(
    parseFriendGarden({ ...garden, player: { col: 24.1, row: 16.25 } }),
    null,
  );

  const notice = {
    notice_id: 12,
    visitor_nickname: 'Mochi',
    crop: 'carrot',
    plot_key: '23,17',
    collected_at: '2026-12-24T20:00:00Z',
  };
  assert.equal(parseGuardDogCollectionNotices([notice])?.[0]?.plotKey, '23,17');
  assert.equal(
    parseGuardDogCollectionNotices([{ ...notice, plot_key: '24,17' }]),
    null,
  );
});

test('owner collection notices validate IDs, crops, plot keys, and timestamps', () => {
  const notice = {
    notice_id: 12,
    visitor_nickname: 'Mochi',
    crop: 'carrot',
    plot_key: '5,4',
    collected_at: '2026-12-24T20:00:00Z',
  };
  assert.deepEqual(parseGuardDogCollectionNotices([notice]), [
    {
      noticeId: 12,
      visitorNickname: 'Mochi',
      crop: 'carrot',
      plotKey: '5,4',
      collectedAt: '2026-12-24T20:00:00Z',
    },
  ]);
  assert.equal(parseGuardDogCollectionNotices([{ ...notice, plot_key: '99,4' }]), null);
  assert.equal(parseGuardDogCollectionNotices([{ ...notice, collected_at: 'invalid' }]), null);
});

test('friend collection notices clear only the matching crop that was ripe when claimed', () => {
  const collectedAt = new Date(60_000).toISOString();
  const ripePlot = { crop: 'carrot', stage: 1, wateredUntil: 60_000 };

  assert.deepEqual(clearFriendCollectedPlot(ripePlot, 'carrot', collectedAt), {
    crop: null,
    stage: 0,
    wateredUntil: null,
    fertilizer: null,
    growthDuration: null,
    isGolden: false,
  });
  const replantedPlot = { crop: 'carrot', stage: 0, wateredUntil: null };
  assert.strictEqual(clearFriendCollectedPlot(replantedPlot, 'carrot', collectedAt), replantedPlot);
  assert.strictEqual(
    clearFriendCollectedPlot(
      { crop: 'carrot', stage: 1, wateredUntil: 120_000 },
      'carrot',
      collectedAt,
    ).crop,
    'carrot',
  );
  assert.strictEqual(clearFriendCollectedPlot(ripePlot, 'daisy', collectedAt), ripePlot);
  assert.strictEqual(clearFriendCollectedPlot(ripePlot, 'carrot', 'invalid'), ripePlot);
});

test('friend garden accepts the shapes the server validator allows', () => {
  const garden = {
    owner_id: 'owner-id',
    owner_nickname: 'Mochi',
    plots: {},
    garden_soil_tiles: [],
    placed_garden_fences: [],
    player: { col: 7, row: 6 },
    facing: 'up',
    equipped_outfits: { body: 'shirt' },
    dog_status: asleepStatus,
  };
  const parsed = parseFriendGarden(garden);
  assert.ok(parsed, 'a partial outfit object should still parse');
  assert.deepEqual(parsed.equippedOutfits, { body: 'shirt', neck: null, face: null, head: null });

  const noWatered = parseFriendGarden({
    ...garden,
    plots: { '5,4': { crop: null, stage: 0 } },
  });
  assert.equal(noWatered?.plots['5,4'].wateredUntil, null);

  const noneFertilizer = parseFriendGarden({
    ...garden,
    plots: { '5,4': { crop: 'carrot', stage: 1, wateredUntil: 5, fertilizer: 'none' } },
  });
  assert.equal(noneFertilizer?.plots['5,4'].fertilizer, null);
});

test('friend garden skips invalid plots, fences, and soil tiles instead of hiding the garden', () => {
  const garden = {
    owner_id: 'owner-id',
    owner_nickname: 'Mochi',
    plots: {
      '5,4': { crop: 'carrot', stage: 2, wateredUntil: null },
      '99,4': { crop: 'carrot', stage: 2, wateredUntil: null },
      '6,4': { crop: 'mystery', stage: 1, wateredUntil: null },
    },
    garden_soil_tiles: [{ col: 6, row: 4 }, { col: 99, row: 99 }],
    placed_garden_fences: [
      { col: 4, row: 4, orientation: 'horizontal' },
      { col: 4, row: 5, orientation: 'diagonal' },
    ],
    player: { col: 7, row: 6 },
    facing: 'up',
    equipped_outfits: { body: null, neck: null, face: null, head: null },
    dog_status: asleepStatus,
  };
  const parsed = parseFriendGarden(garden);
  assert.ok(parsed, 'invalid entries should not reject the garden');
  assert.deepEqual(Object.keys(parsed.plots), ['5,4']);
  assert.deepEqual(parsed.gardenSoilTiles, [{ col: 6, row: 4 }]);
  assert.deepEqual(parsed.placedGardenFences, [{ col: 4, row: 4, orientation: 'horizontal' }]);
});
