import './tests/register.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const AsyncStorage = (await import('./tests/stubs/asyncStorage.mjs')).default;
const { supabaseState } = await import('./tests/stubs/supabaseClient.mjs');
const { applyGuardDogCollectionToSyncedSave, getLastSyncedSave } = await import('./accountSave.ts');
const { createInitialFarmLotSave } = await import('./farmLotRules.ts');

const emptyPlot = { crop: null, stage: 0, wateredUntil: null, fertilizer: null, growthDuration: null };
const makeSave = (plots) => ({
  coins: 500, gems: 0, level: 3, xp: 40,
  seeds: { carrot: 1, daisy: 0, strawberry: 0, sunflower: 0 },
  harvests: { carrot: 0, daisy: 0, strawberry: 0, sunflower: 0 },
  goldenCarrots: 0, fertilizerInventory: { basic: 0, super: 0 },
  plots, soilInventory: 0, fenceInventory: 0, gardenSoilTiles: [], placedGardenFences: [],
  player: { col: 7, row: 6 }, facing: 'up', walkFrame: 0, selectedSeed: 'carrot',
  settings: { musicEnabled: true, soundEnabled: true, musicVolume: 0.4 },
  ownedOutfits: [], equippedOutfits: { body: null, neck: null, face: null, head: null },
  ownedDecorations: [],
  placedDecorations: { wallpapers: null, floors: null, rugs: null, lamps: null, plants: null, paintings: null, furniture: null },
  animalRequests: { bunny: { quantity: 0, nextRequestAt: null }, duck: { quantity: 0, nextRequestAt: null } },
  petCare: { hunger: 90, cleanliness: 80, energy: 70, mood: 60, updatedAt: 1700000000000 },
  daily: { date: '2026-12-25', giftClaimed: false, taskProgress: { water: 0, harvest: 0, care: 0 } },
  appliedFriendGiftIds: [],
  version: 8,
});

const storageKey = (userId) => `capybaras-garden-synced-save:${userId}`;

test('getLastSyncedSave returns null when nothing is stored for the account', async () => {
  assert.equal(await getLastSyncedSave('user-empty'), null);
});

test('getLastSyncedSave reads a stored baseline from device storage', async () => {
  const userId = 'user-stored';
  const save = makeSave({ '5,4': { ...emptyPlot, crop: 'carrot', stage: 1, wateredUntil: null } });
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  const loaded = await getLastSyncedSave(userId);
  assert.equal(loaded.plots['5,4'].crop, 'carrot');
  assert.equal(loaded.plots['5,4'].isGolden, false);
});

test('legacy cloud saves retain garden progress and receive an unowned farm default', async () => {
  const userId = 'user-legacy-farm';
  const save = makeSave({
    '5,4': { ...emptyPlot, crop: 'carrot', stage: 1, wateredUntil: null },
  });
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  const loaded = await getLastSyncedSave(userId);
  assert.equal(loaded.coins, save.coins);
  assert.equal(loaded.plots['5,4'].crop, 'carrot');
  assert.equal(loaded.farmLot.owned, false);
  assert.equal(loaded.selectedCapybara, 'boy');
  assert.deepEqual(loaded.girlOwnedOutfits, []);
  assert.deepEqual(loaded.girlEquippedOutfits, {
    dress: null,
    accessory: null,
    head: null,
  });
  assert.deepEqual(loaded.fishing.ownedRods, ['bamboo']);
  assert.equal(loaded.fishing.equippedRod, 'bamboo');
  assert.equal(loaded.fishing.castsToday, 0);
  assert.deepEqual(loaded.fishing.inventory, []);
  assert.deepEqual(loaded.newYear, { rewardClaimedYears: [], celebrationSeenYears: [] });
});

test('owned farm state survives synced-save normalization', async () => {
  const userId = 'user-owned-farm';
  const save = { ...makeSave({}), farmLot: createInitialFarmLotSave() };
  save.farmLot.owned = true;
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  const loaded = await getLastSyncedSave(userId);
  assert.equal(loaded.farmLot.owned, true);
});

test('unlocked heroes and the selected hero survive synced-save normalization', async () => {
  const userId = 'user-hero-unlocks';
  const save = {
    ...makeSave({}),
    ownedHeroes: ['mochi_thunder', 'plum_moonwitch', 'not-a-hero'],
    selectedHero: 'plum_moonwitch',
  };
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  const loaded = await getLastSyncedSave(userId);
  assert.deepEqual(loaded.ownedHeroes, ['mochi_thunder', 'plum_moonwitch']);
  assert.equal(loaded.selectedHero, 'plum_moonwitch');
});

test('expanded garden coordinates survive synced-save normalization', async () => {
  const userId = 'user-expanded-garden';
  const save = {
    ...makeSave({
      '23,17': { ...emptyPlot, crop: 'carrot', stage: 2, wateredUntil: null },
    }),
    gardenSoilTiles: [{ col: 23, row: 17 }],
    placedGardenFences: [{ col: 22, row: 17, orientation: 'horizontal' }],
    unlockedCells: [{ col: 20, row: 12 }],
    player: { col: 22.25, row: 16.25 },
  };
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  const loaded = await getLastSyncedSave(userId);
  assert.equal(loaded.plots['23,17'].crop, 'carrot');
  assert.deepEqual(loaded.gardenSoilTiles, [{ col: 23, row: 17 }]);
  assert.deepEqual(loaded.placedGardenFences, [
    { col: 22, row: 17, orientation: 'horizontal' },
  ]);
  assert.deepEqual(loaded.unlockedCells, [{ col: 20, row: 12 }]);
  assert.deepEqual(loaded.player, { col: 22.25, row: 16.25 });
});

test('a guard-dog collection clears the matching plot in the saved baseline', async () => {
  const userId = 'user-collect';
  const ripeAt = '2026-12-25T10:00:00.000Z';
  const save = makeSave({
    '5,4': { ...emptyPlot, crop: 'carrot', stage: 2, wateredUntil: null },
    '6,4': { ...emptyPlot, crop: 'daisy', stage: 1, wateredUntil: null },
  });
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  await applyGuardDogCollectionToSyncedSave(userId, '5,4', 'carrot', ripeAt);
  const after = await getLastSyncedSave(userId);
  assert.equal(after.plots['5,4'].crop, null, 'collected plot should be empty in the baseline');
  assert.equal(after.plots['6,4'].crop, 'daisy', 'unrelated plots are untouched');
});

test('a collection that does not match the baseline leaves it unchanged', async () => {
  const userId = 'user-nomatch';
  const save = makeSave({ '5,4': { ...emptyPlot, crop: 'carrot', stage: 1, wateredUntil: null } });
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(save));
  await applyGuardDogCollectionToSyncedSave(userId, '5,4', 'carrot', '2026-12-25T10:00:00.000Z');
  const after = await getLastSyncedSave(userId);
  assert.equal(after.plots['5,4'].crop, 'carrot', 'a stage-1 plot is not ripe, so nothing is cleared');
});

test('a collection with no baseline is a no-op and does not write', async () => {
  const userId = 'user-none';
  await applyGuardDogCollectionToSyncedSave(userId, '5,4', 'carrot', '2026-12-25T10:00:00.000Z');
  assert.equal(await AsyncStorage.getItem(storageKey(userId)), null);
  assert.equal(supabaseState.rpcs.length, 0);
});
