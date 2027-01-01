import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGrowth,
  advanceDailyTask,
  awardExperience,
  calculateHarvestSale,
  calculateGoldenCarrotSale,
  claimDailyGift,
  completeAnimalRequest,
  getAnimalFriendshipHearts,
  applyFertilizer,
  applyWatering,
  canPlaceGardenCell,
  createAnimalRequests,
  createDailyProgressState,
  createEmptyPlots,
  createPetCareState,
  decayPetCare,
  canPlayerOccupy,
  CROPS,
  facingPlotKey,
  findPlayerPath,
  findPlayerPathToAdjacentCell,
  findPlayerPathToFishingPond,
  FISHING_POND_RECT,
  isFishingPondCell,
  isBlocked,
  movePlayerByVector,
  resolvePlayerPosition,
  refreshAnimalRequests,
  refreshDailyProgressState,
  getAnimalRequestReward,
  pickAnimalRequestCrop,
  getCropGrowthProgress,
  ANIMAL_REQUEST_DELAY_MS,
  DAILY_GIFT_REWARD,
  DAILY_TASKS,
  GARDEN_PATH_CELLS,
  GARDEN_COLS,
  GARDEN_ROWS,
  isGardenCell,
  isGardenPlotKey,
  GARDEN_FENCE_PRICE,
  GARDEN_SOIL_PRICE,
  GUARD_DOG_POSITION,
  PET_CARE_HOUR_MS,
  PLOT_CELLS,
  purchaseGardenItem,
  purchaseFertilizer,
  purchaseFertilizerWithGems,
  purchaseSeeds,
  rollGoldenCarrot,
  SEED_STALL_CELLS,
  SEED_STALL_POSITION,
  restorePetCare,
  TILE_SIZE,
} from './gameRules.ts';
import {
  createEmptyEquippedOutfits,
  equipWardrobeItem,
  purchaseWardrobeItem,
  removeWardrobeItem,
  WARDROBE_OUTFITS,
} from './wardrobe.ts';
import {
  placeOwnedDecoration,
  purchaseDecorationItem,
} from './decorationRules.ts';
import { isChristmasSeason } from './seasonalTheme.ts';
import { WINTER_SCENERY_PLACEMENTS } from './winterGarden.ts';
import {
  isTestingAccountUsername,
  isValidUsername,
  isValidNickname,
  normalizeUsername,
  normalizeNickname,
} from './accountRules.ts';
import { applyFriendGift, spendFriendGift } from './friendGiftRules.ts';
import { resolveSaveForSync } from './saveSnapshotRules.ts';

test('watering advances one crop stage then dries the soil', () => {
  const planted = { crop: 'carrot', stage: 0, wateredUntil: null };
  const watered = applyWatering(planted, 1000);

  assert.equal(watered.wateredUntil, 41000);
  assert.equal(advanceGrowth(watered, 40999).stage, 0);
  assert.deepEqual(advanceGrowth(watered, 41000), {
    crop: 'carrot',
    stage: 1,
    wateredUntil: null,
  });
});

test('each stage lasts a third of the grow time across both stages', () => {
  const planted = { crop: 'strawberry', stage: 0, wateredUntil: null };
  const firstWater = applyWatering(planted, 0);
  const young = advanceGrowth(firstWater, 150000);
  const secondWater = applyWatering(young, 150000);

  assert.equal(young.stage, 1);
  assert.equal(secondWater.wateredUntil, 250000);
  assert.equal(advanceGrowth(secondWater, 250000).stage, 2);
});

test('ripe crops and empty plots cannot be watered', () => {
  assert.equal(applyWatering({ crop: null, stage: 0, wateredUntil: null }, 0), null);
  assert.equal(applyWatering({ crop: 'carrot', stage: 2, wateredUntil: null }, 0), null);
});

test('fertilizer shortens remaining and future watered growth time without skipping watering', () => {
  const watered = applyWatering(
    { crop: 'carrot', stage: 0, wateredUntil: null },
    0,
  );
  assert.ok(watered);

  const basic = applyFertilizer(watered, 'basic', 15_000);
  assert.ok(basic);
  assert.equal(basic.fertilizer, 'basic');
  assert.equal(basic.wateredUntil, 33_750);
  assert.ok(
    getCropGrowthProgress(basic, 15_000)?.progress >
      getCropGrowthProgress(watered, 15_000)?.progress,
  );
  assert.deepEqual(advanceGrowth(basic, 33_750), {
    ...basic,
    stage: 1,
    wateredUntil: null,
    growthDuration: null,
  });
  assert.equal(applyWatering(advanceGrowth(basic, 33_750), 33_750)?.wateredUntil, 63_750);

  const unwateredSuper = applyFertilizer(
    { crop: 'carrot', stage: 0, wateredUntil: null },
    'super',
    0,
  );
  assert.ok(unwateredSuper);
  assert.equal(unwateredSuper.wateredUntil, null);
  assert.equal(applyWatering(unwateredSuper, 0)?.wateredUntil, 20_000);
});

test('fertilizer rejects empty, ripe, and already-treated plots', () => {
  assert.equal(applyFertilizer({ crop: null, stage: 0, wateredUntil: null }, 'basic', 0), null);
  assert.equal(applyFertilizer({ crop: 'carrot', stage: 2, wateredUntil: null }, 'basic', 0), null);
  assert.equal(
    applyFertilizer(
      { crop: 'carrot', stage: 1, wateredUntil: null, fertilizer: 'basic' },
      'super',
      0,
    ),
    null,
  );
});

test('fertilizer purchases use the listed prices and level gate', () => {
  assert.deepEqual(purchaseFertilizer(100, 0, 'basic', 1), {
    result: 'bought',
    coins: 20,
    inventory: 1,
  });
  assert.deepEqual(purchaseFertilizer(500, 0, 'super', 2), {
    result: 'locked',
    coins: 500,
    inventory: 0,
  });
  assert.deepEqual(purchaseFertilizer(500, 0, 'super', 3), {
    result: 'bought',
    coins: 250,
    inventory: 1,
  });
  assert.deepEqual(purchaseFertilizer(249, 0, 'super', 3), {
    result: 'poor',
    coins: 249,
    inventory: 0,
  });
});

test('fertilizer can also be bought with gems at the stall gem prices', () => {
  assert.deepEqual(purchaseFertilizerWithGems(8, 0, 'basic', 1), {
    result: 'bought',
    gems: 0,
    inventory: 1,
  });
  assert.deepEqual(purchaseFertilizerWithGems(24, 2, 'super', 3), {
    result: 'poor',
    gems: 24,
    inventory: 2,
  });
  assert.deepEqual(purchaseFertilizerWithGems(100, 0, 'super', 2), {
    result: 'locked',
    gems: 100,
    inventory: 0,
  });
});

test('Daisy seeds grow through both stages and produce the Daisy harvest', () => {
  const planted = { crop: 'daisy', stage: 0, wateredUntil: null };
  const firstWater = applyWatering(planted, 0);
  const firstStage = advanceGrowth(firstWater, CROPS.daisy.growMs / 2);
  const secondWater = applyWatering(firstStage, CROPS.daisy.growMs / 2);

  assert.equal(firstStage.stage, 1);
  assert.equal(advanceGrowth(secondWater, CROPS.daisy.growMs).stage, 2);
});

test('crop growth progress follows watered time and pauses while watering is needed', () => {
  const daisy = { crop: 'daisy', stage: 0, wateredUntil: null };
  assert.deepEqual(getCropGrowthProgress(daisy, 0), {
    progress: 0,
    needsWater: true,
  });

  assert.deepEqual(
    getCropGrowthProgress({ crop: 'daisy', stage: 0, wateredUntil: 80_000 }, 30_000),
    { progress: 0.125, needsWater: false },
  );
  assert.deepEqual(
    getCropGrowthProgress({ crop: 'daisy', stage: 1, wateredUntil: null }, 30_000),
    { progress: 1 / 3, needsWater: true },
  );
  assert.deepEqual(
    getCropGrowthProgress({ crop: 'daisy', stage: 1, wateredUntil: 40_000 }, 30_000),
    { progress: 0.625, needsWater: false },
  );
  assert.deepEqual(
    getCropGrowthProgress({ crop: 'daisy', stage: 1, wateredUntil: 40_000 }, 40_000),
    { progress: 1, needsWater: false },
  );
  assert.equal(getCropGrowthProgress({ crop: null, stage: 0, wateredUntil: null }, 0), null);
});

test('map blocks edges, scenery and garden fences while leaving paths walkable', () => {
  assert.equal(isBlocked(-1, 4), true);
  assert.equal(isBlocked(12, 1), true);
  assert.equal(isBlocked(12, 2), false);
  assert.equal(isBlocked(11, 2), false);
  assert.equal(isBlocked(13, 2), false);
  assert.equal(isBlocked(10, 2), true);
  assert.equal(isBlocked(14, 2), true);
  assert.equal(isBlocked(2, 1), false);
  assert.equal(isBlocked(5, 1), true);
  assert.equal(isBlocked(7, 1), true);
  assert.equal(isBlocked(17, 5), true);
  assert.equal(isBlocked(2, 7), false);
  assert.equal(isBlocked(4, 4), true);
  assert.equal(isBlocked(9, 5), true);
  assert.equal(isBlocked(5, 4), false);
  assert.equal(isBlocked(8, 5), false);
  assert.equal(isBlocked(5, 6), false);
  assert.equal(isBlocked(7, 6), false);
  assert.equal(isBlocked(12, 5), true);
  assert.equal(isBlocked(14, 6), true);
  assert.equal(isBlocked(15, 6), false);
  assert.equal(isBlocked(16, 6), true);
  assert.equal(canPlayerOccupy({ col: 11, row: 5 }), false);
  assert.equal(canPlayerOccupy({ col: 10, row: 5 }), true);
});

test('the enlarged garden keeps 24px tiles and uses a 24x18 world', () => {
  assert.equal(TILE_SIZE, 24);
  assert.equal(GARDEN_COLS, 24);
  assert.equal(GARDEN_ROWS, 18);
  assert.equal(GARDEN_COLS * TILE_SIZE, 576);
  assert.equal(GARDEN_ROWS * TILE_SIZE, 432);
  assert.equal(isGardenCell({ col: 23, row: 17 }), true);
  assert.equal(isGardenCell({ col: 24, row: 17 }), false);
  assert.equal(isGardenCell({ col: 23, row: 18 }), false);
  assert.equal(isGardenPlotKey('23,17'), true);
  assert.equal(isGardenPlotKey('24,17'), false);
  assert.equal(isGardenPlotKey('23,18'), false);
  assert.equal(isBlocked(23, 17), false);
  assert.equal(isBlocked(24, 17), true);
  assert.equal(isBlocked(23, 18), true);
});

test('pathfinding routes from the original garden into the expanded lawns', () => {
  const start = { col: 7, row: 6 };
  const destination = { col: 20.25, row: 12.25 };
  const path = findPlayerPath(start, destination);
  assert.ok(path.length > 0);
  const endpoint = path[path.length - 1];
  assert.ok(Math.hypot(endpoint.col - destination.col, endpoint.row - destination.row) < 0.3);
  assert.ok(endpoint.col > 16);
  for (const point of path) assert.equal(canPlayerOccupy(point), true);
});

test('market sells only requested crops actually in harvest inventory', () => {
  const harvests = { carrot: 2, daisy: 1, strawberry: 0, sunflower: 3 };
  const sale = calculateHarvestSale(50, harvests, {
    carrot: 8,
    daisy: 1,
    strawberry: 5,
    sunflower: 1.9,
  });

  assert.deepEqual(sale.sold, { carrot: 2, daisy: 1, strawberry: 0, sunflower: 1, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 });
  assert.deepEqual(sale.harvests, { carrot: 0, daisy: 0, strawberry: 0, sunflower: 2, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 });
  assert.equal(sale.coinsEarned, 780);
  assert.equal(sale.coins, 830);
  assert.equal(sale.totalSold, 4);
  assert.deepEqual(harvests, { carrot: 2, daisy: 1, strawberry: 0, sunflower: 3 });
  assert.equal(CROPS.daisy.sellPrice, 200);
});

test('golden carrot chance is one quarter and its sale is separate from normal crops', () => {
  assert.equal(rollGoldenCarrot(() => 0), true);
  assert.equal(rollGoldenCarrot(() => 0.2499), true);
  assert.equal(rollGoldenCarrot(() => 0.25), false);
  assert.equal(rollGoldenCarrot(() => 0.9999), false);

  assert.deepEqual(calculateGoldenCarrotSale(3, 2), {
    remaining: 1,
    sold: 2,
    coinsEarned: 1000,
  });
  assert.deepEqual(calculateGoldenCarrotSale(3, 99), {
    remaining: 0,
    sold: 3,
    coinsEarned: 1500,
  });
  assert.deepEqual(calculateGoldenCarrotSale(3, -1), {
    remaining: 3,
    sold: 0,
    coinsEarned: 0,
  });
});

test('seed seller blocks its footprint without blocking access to nearby plots', () => {
  assert.equal(SEED_STALL_CELLS.length, 6);
  assert.equal(isBlocked(4, 7), true);
  assert.equal(isBlocked(6, 8), true);
  assert.equal(isBlocked(7, 7), false);
  assert.equal(canPlayerOccupy({ col: 7, row: 6 }), true);
  assert.ok(findPlayerPath({ col: 7, row: 6 }, { col: 7, row: 7 }).length > 0);
});

test('guard dog stands clear of the seed seller stall', () => {
  const dogRight = GUARD_DOG_POSITION.x + GUARD_DOG_POSITION.width;
  const dogBottom = GUARD_DOG_POSITION.y + GUARD_DOG_POSITION.height;
  const stallRight = SEED_STALL_POSITION.x + SEED_STALL_POSITION.width;
  const stallBottom = SEED_STALL_POSITION.y + SEED_STALL_POSITION.height;
  const overlaps =
    GUARD_DOG_POSITION.x < stallRight &&
    dogRight > SEED_STALL_POSITION.x &&
    GUARD_DOG_POSITION.y < stallBottom &&
    dogBottom > SEED_STALL_POSITION.y;

  assert.equal(overlaps, false);
});

test('garden additions can only be placed on empty grass and fences block movement', () => {
  const plots = createEmptyPlots();
  const clearCell = { col: 7, row: 8 };

  assert.equal(canPlaceGardenCell(clearCell, plots, []), true);
  assert.equal(canPlaceGardenCell({ col: 5, row: 4 }, plots, []), false);
  assert.equal(canPlaceGardenCell({ col: 7, row: 3 }, plots, []), false);
  assert.equal(canPlaceGardenCell({ col: 17, row: 5 }, plots, []), false);
  assert.equal(canPlaceGardenCell({ col: 4, row: 3 }, plots, []), false);
  assert.equal(canPlaceGardenCell({ col: 12, row: 6 }, plots, []), false);
  assert.equal(
    canPlaceGardenCell(clearCell, plots, [], [clearCell]),
    false,
  );
  assert.equal(canPlaceGardenCell({ col: 16, row: 8 }, plots, []), true);
  assert.equal(canPlaceGardenCell({ col: 24, row: 8 }, plots, []), false);
  assert.equal(canPlaceGardenCell({ col: 16, row: 18 }, plots, []), false);

  const fence = { ...clearCell, orientation: 'vertical' };
  assert.equal(canPlaceGardenCell(clearCell, plots, [fence]), false);
  assert.equal(isBlocked(clearCell.col, clearCell.row, [fence]), true);
  assert.equal(canPlaceGardenCell({ col: 6, row: 8.5 }, plots, []), false);
});

test('garden item purchases charge the chosen prices and reject insufficient coins', () => {
  assert.deepEqual(
    purchaseGardenItem(100, 0, GARDEN_SOIL_PRICE),
    { result: 'bought', coins: 50, inventory: 1 },
  );
  assert.deepEqual(
    purchaseGardenItem(50, 0, GARDEN_FENCE_PRICE),
    { result: 'bought', coins: 25, inventory: 1 },
  );
  assert.deepEqual(
    purchaseGardenItem(24, 2, GARDEN_FENCE_PRICE),
    { result: 'poor', coins: 24, inventory: 2 },
  );
});

test('seed purchases charge the full quantity and respect crop unlock levels', () => {
  assert.deepEqual(purchaseSeeds(500, 3, CROPS.carrot.seedPrice, 1, 1, 3), {
    result: 'bought',
    coins: 200,
    inventory: 6,
  });
  assert.deepEqual(purchaseSeeds(100, 0, CROPS.carrot.seedPrice, 1, 1, 2), {
    result: 'poor',
    coins: 100,
    inventory: 0,
  });
  assert.deepEqual(purchaseSeeds(500, 0, CROPS.daisy.seedPrice, 2, 1, 1), {
    result: 'locked',
    coins: 500,
    inventory: 0,
  });
  assert.deepEqual(purchaseSeeds(500, 0, CROPS.daisy.seedPrice, 2, 2, 1), {
    result: 'bought',
    coins: 385,
    inventory: 1,
  });
  assert.deepEqual(purchaseSeeds(500, 0, CROPS.strawberry.seedPrice, 2, 2, 1), {
    result: 'bought',
    coins: 380,
    inventory: 1,
  });
  assert.deepEqual(purchaseSeeds(500, 0, CROPS.sunflower.seedPrice, 3, 3, 1), {
    result: 'bought',
    coins: 350,
    inventory: 1,
  });
  assert.equal(purchaseSeeds(500, 0, 100, 1, 1, 0).result, 'invalid');
  assert.equal(purchaseSeeds(500, 0, 100, 1, 1, 1.5).result, 'invalid');
});

test('player can walk through the house doorway while its walls stay solid', () => {
  let player = { col: 11.75, row: 2.35 };
  assert.ok(canPlayerOccupy(player));

  player = movePlayerByVector(player, { x: 0, y: -1 }, 0.05);

  assert.equal(Math.floor(player.row + 0.75), 2);
  assert.ok(canPlayerOccupy(player));
  assert.equal(canPlayerOccupy({ col: 11.75, row: 1.75 }), false);
});

test('movement vectors have normalized diagonal speed', () => {
  const start = { col: 1, row: 1 };
  assert.strictEqual(movePlayerByVector(start, { x: 0, y: 0 }, 0.05), start);

  const horizontal = movePlayerByVector(start, { x: 1, y: 0 }, 0.05);
  const diagonal = movePlayerByVector(start, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 0.05);
  const horizontalDistance = horizontal.col - start.col;
  const diagonalDistance = Math.hypot(diagonal.col - start.col, diagonal.row - start.row);

  assert.ok(Math.abs(horizontalDistance - diagonalDistance) < 1e-10);
});

test('rightward movement does not introduce vertical movement', () => {
  let player = { col: 7, row: 6 };
  for (let frame = 0; frame < 20; frame += 1) {
    player = movePlayerByVector(player, { x: 1, y: 0 }, 0.05);
  }

  assert.ok(player.col > 7);
  assert.equal(player.row, 6);
});

test('player collision stops at the farm fence and allows sliding along it', () => {
  let player = { col: 7, row: 4.25 };
  for (let frame = 0; frame < 20; frame += 1) {
    player = movePlayerByVector(player, { x: 1, y: 0 }, 0.05);
  }
  assert.ok(player.col < 7.7);

  const slid = movePlayerByVector(player, { x: 1, y: 1 }, 0.05);
  assert.equal(slid.col, player.col);
  assert.ok(slid.row > player.row);
});

test('saved player positions that overlap a fence are resolved to a nearby safe spot', () => {
  const resolved = resolvePlayerPosition({ col: 8, row: 5 });

  assert.ok(canPlayerOccupy(resolved));
  assert.ok(resolved.col < 8);
});

test('click destinations route around the farm fence without crossing blocked cells', () => {
  const start = { col: 7, row: 4.25 };
  const path = findPlayerPath(start, { col: 10, row: 4.25 });

  assert.ok(path.length > 0);
  assert.ok(path.some((point) => point.row > 5));
  let previous = start;
  for (const point of path) {
    const distance = Math.hypot(point.col - previous.col, point.row - previous.row);
    const steps = Math.ceil(distance / 0.05);
    for (let step = 0; step <= steps; step += 1) {
      const progress = steps === 0 ? 1 : step / steps;
      const position = {
        col: previous.col + (point.col - previous.col) * progress,
        row: previous.row + (point.row - previous.row) * progress,
      };
      assert.ok(canPlayerOccupy(position));
    }
    previous = point;
  }
});

test('facing plot follows the player cell during continuous movement', () => {
  assert.equal(facingPlotKey({ col: 7, row: 6 }, 'up'), '7,5');
  assert.equal(facingPlotKey({ col: 7.3, row: 6 }, 'up'), '8,5');
});

test('tapping a plot finds a walk-up path that faces the tapped plot', () => {
  const target = { col: 6, row: 4 };
  const result = findPlayerPathToAdjacentCell({ col: 7, row: 6 }, target);

  assert.ok(result);
  const endpoint = result.path[result.path.length - 1] ?? { col: 7, row: 6 };
  assert.equal(facingPlotKey(endpoint, result.facing), `${target.col},${target.row}`);
  assert.ok(result.path.length > 0);
});

test('fishing pond sits beside the farm sign and is reachable on foot', () => {
  assert.deepEqual(FISHING_POND_RECT, { minCol: 16, maxCol: 18, minRow: 4, maxRow: 6 });
  assert.equal(isFishingPondCell(16, 4), true);
  assert.equal(isFishingPondCell(17, 5), true);
  assert.equal(isFishingPondCell(18, 6), true);
  assert.equal(isFishingPondCell(15, 5), false);
  assert.equal(isFishingPondCell(19, 5), false);
  assert.equal(isFishingPondCell(17, 3), false);
  assert.equal(isFishingPondCell(17, 7), false);
  assert.equal(isBlocked(2, 4), false);

  const result = findPlayerPathToFishingPond({ col: 7, row: 6 });
  assert.ok(result);
  assert.ok(result.path.length > 0);
  assert.equal(canPlayerOccupy(result.destination), true);
  const endpoint = result.path[result.path.length - 1];
  assert.ok(Math.hypot(endpoint.col - result.destination.col, endpoint.row - result.destination.row) <= 0.18);
  const destinationCell = {
    col: Math.floor(result.destination.col + 0.75),
    row: Math.floor(result.destination.row + 0.75),
  };
  const distanceToPond = Math.max(
    FISHING_POND_RECT.minCol - destinationCell.col,
    destinationCell.col - FISHING_POND_RECT.maxCol,
    FISHING_POND_RECT.minRow - destinationCell.row,
    destinationCell.row - FISHING_POND_RECT.maxRow,
    0,
  );
  assert.equal(distanceToPond, 2);
});

test('tapping an adjacent plot turns toward it without moving', () => {
  const result = findPlayerPathToAdjacentCell(
    { col: 6.75, row: 3.75 },
    { col: 6, row: 4 },
  );

  assert.deepEqual(result, {
    path: [],
    destination: { col: 6.75, row: 3.75 },
    facing: 'left',
  });
});

test('wardrobe purchases deduct coins once and reject unaffordable items', () => {
  const hat = WARDROBE_OUTFITS.find(({ id }) => id === 'straw_hat');
  assert.ok(hat);

  const firstPurchase = purchaseWardrobeItem([], 500, 0, hat);
  assert.equal(firstPurchase.result, 'bought');
  assert.equal(firstPurchase.coins, 400);
  assert.deepEqual(firstPurchase.ownedItems, ['straw_hat']);

  const repeatedPurchase = purchaseWardrobeItem(
    firstPurchase.ownedItems,
    firstPurchase.coins,
    firstPurchase.gems,
    hat,
  );
  assert.equal(repeatedPurchase.result, 'owned');
  assert.equal(repeatedPurchase.coins, 400);

  const unaffordablePurchase = purchaseWardrobeItem([], 50, 0, hat);
  assert.equal(unaffordablePurchase.result, 'poor');
  assert.equal(unaffordablePurchase.coins, 50);
  assert.deepEqual(unaffordablePurchase.ownedItems, []);

  // Gem-priced premium items spend gems and leave coins untouched.
  const crown = WARDROBE_OUTFITS.find(({ id }) => id === 'crown');
  assert.ok(crown);
  assert.equal(crown.currency, 'gems');
  assert.equal(purchaseWardrobeItem([], 99999, 99, crown).result, 'poor');
  const gemPurchase = purchaseWardrobeItem([], 99999, 100, crown);
  assert.equal(gemPurchase.result, 'bought');
  assert.equal(gemPurchase.gems, 0);
  assert.equal(gemPurchase.coins, 99999);
});

test('equipping replaces only the matching slot and removing preserves ownership', () => {
  const hat = WARDROBE_OUTFITS.find(({ id }) => id === 'straw_hat');
  const flower = WARDROBE_OUTFITS.find(({ id }) => id === 'flower');
  const scarf = WARDROBE_OUTFITS.find(({ id }) => id === 'blue_scarf');
  assert.ok(hat && flower && scarf);

  const initial = createEmptyEquippedOutfits();
  assert.equal(equipWardrobeItem([], initial, hat), null);
  const withHat = equipWardrobeItem(['straw_hat', 'blue_scarf'], initial, hat);
  assert.ok(withHat);
  const withScarf = equipWardrobeItem(['straw_hat', 'blue_scarf'], withHat, scarf);
  assert.ok(withScarf);
  const replacedHat = equipWardrobeItem(
    ['straw_hat', 'blue_scarf', 'flower'],
    withScarf,
    flower,
  );
  assert.deepEqual(replacedHat, { body: null, neck: 'blue_scarf', face: null, head: 'flower' });

  const removed = removeWardrobeItem(replacedHat, flower);
  assert.deepEqual(removed, { body: null, neck: 'blue_scarf', face: null, head: null });
  assert.equal(removeWardrobeItem(removed, flower), null);
});

test('decoration purchases charge once and reject purchases the player cannot afford', () => {
  const firstPurchase = purchaseDecorationItem([], 500, { id: 'pink_flowers', price: 300 });
  assert.equal(firstPurchase.result, 'bought');
  assert.equal(firstPurchase.coins, 200);
  assert.deepEqual(firstPurchase.ownedItems, ['pink_flowers']);

  const repeatedPurchase = purchaseDecorationItem(
    firstPurchase.ownedItems,
    firstPurchase.coins,
    { id: 'pink_flowers', price: 300 },
  );
  assert.equal(repeatedPurchase.result, 'owned');
  assert.equal(repeatedPurchase.coins, 200);

  const freeStarter = purchaseDecorationItem([], 0, { id: 'oak', price: 0 });
  assert.equal(freeStarter.result, 'bought');
  assert.equal(freeStarter.coins, 0);

  const unaffordablePurchase = purchaseDecorationItem([], 100, {
    id: 'starry_blue',
    price: 500,
  });
  assert.equal(unaffordablePurchase.result, 'poor');
  assert.equal(unaffordablePurchase.coins, 100);
  assert.deepEqual(unaffordablePurchase.ownedItems, []);
});

test('placing owned decorations swaps the spot without requiring another purchase', () => {
  const initial = {
    wallpapers: 'cream_stripes',
    floors: 'oak',
    rugs: 'red_rug',
    lamps: 'yellow_lamp',
    plants: null,
    paintings: 'daisy_painting',
    furniture: null,
  };
  const swapped = placeOwnedDecoration(
    ['cream_stripes', 'pink_flowers'],
    initial,
    { id: 'pink_flowers', category: 'wallpapers' },
  );

  assert.equal(swapped?.wallpapers, 'pink_flowers');
  assert.equal(swapped?.floors, 'oak');
  assert.equal(
    placeOwnedDecoration(['cream_stripes'], initial, {
      id: 'pink_flowers',
      category: 'wallpapers',
    }),
    null,
  );
});

test('Christmas menu theme includes December 1 through January 6 only', () => {
  assert.equal(isChristmasSeason(new Date(2026, 10, 30)), false);
  assert.equal(isChristmasSeason(new Date(2026, 11, 1)), true);
  assert.equal(isChristmasSeason(new Date(2026, 11, 31)), true);
  assert.equal(isChristmasSeason(new Date(2027, 0, 1)), true);
  assert.equal(isChristmasSeason(new Date(2027, 0, 6)), true);
  assert.equal(isChristmasSeason(new Date(2027, 0, 7)), false);
});

test('winter props and gift stay off garden paths and crop plots', () => {
  for (const placement of WINTER_SCENERY_PLACEMENTS) {
    const firstCol = Math.floor(placement.x / TILE_SIZE);
    const lastCol = Math.ceil((placement.x + placement.width) / TILE_SIZE) - 1;
    const firstRow = Math.floor(placement.y / TILE_SIZE);
    const lastRow = Math.ceil((placement.y + placement.height) / TILE_SIZE) - 1;

    for (let row = firstRow; row <= lastRow; row += 1) {
      for (let col = firstCol; col <= lastCol; col += 1) {
        assert.equal(
          GARDEN_PATH_CELLS.some((cell) => cell.col === col && cell.row === row),
          false,
          `${placement.id} overlaps path tile ${col},${row}`,
        );
        assert.equal(
          PLOT_CELLS.some((cell) => cell.col === col && cell.row === row),
          false,
          `${placement.id} overlaps crop plot ${col},${row}`,
        );
      }
    }
  }
  assert.equal(isBlocked(17, 5), true);
});

test('account nicknames are trimmed and limited to safe 2–20 character names', () => {
  assert.equal(normalizeNickname('  Garden Capy  '), 'Garden Capy');
  assert.equal(isValidNickname('  Garden Capy  '), true);
  assert.equal(isValidNickname('A'), false);
  assert.equal(isValidNickname('Name@Email'), false);
  assert.equal(isValidNickname('ThisNicknameIsTooLongForTheGame'), false);
});

test('account usernames are trimmed and limited to the supported login format', () => {
  assert.equal(normalizeUsername('  Garden_Capy  '), 'Garden_Capy');
  assert.equal(isValidUsername('  Garden_Capy  '), true);
  assert.equal(isValidUsername('AB'), false);
  assert.equal(isValidUsername('_garden'), false);
  assert.equal(isValidUsername('Garden Capy'), false);
  assert.equal(isTestingAccountUsername(' BRAD001 '), true);
  assert.equal(isTestingAccountUsername('brad001'), true);
  assert.equal(isTestingAccountUsername('BRAD002'), false);
  assert.equal(isTestingAccountUsername(null), false);
});

test('account save sync keeps local progress when cloud is still at the last sync point', () => {
  const baselineSave = { coins: 100, harvests: { carrot: 0 } };
  const soldCarrotsSave = { coins: 250, harvests: { carrot: 0 } };

  assert.deepEqual(
    resolveSaveForSync({
      baselineSave,
      localSave: soldCarrotsSave,
      cloudSave: baselineSave,
    }),
    { kind: 'sync-local', snapshot: soldCarrotsSave },
  );
});

test('account save sync restores cloud progress changed on another device', () => {
  assert.deepEqual(
    resolveSaveForSync({
      baselineSave: { coins: 100 },
      localSave: { coins: 250 },
      cloudSave: { coins: 180 },
    }),
    { kind: 'restore-cloud', snapshot: { coins: 180 } },
  );
});

test('animal requests start with one to five crops and pay above the sell price with XP', () => {
  const rolls = [0, 0, 0.999, 0];
  const requests = createAnimalRequests(() => rolls.shift() ?? 0);

  assert.equal(requests.bunny.quantity, 1);
  assert.equal(requests.duck.quantity, 5);
  // A level-1 player has only carrots unlocked, so both animals ask for them.
  assert.equal(requests.bunny.crop, 'carrot');
  assert.equal(requests.duck.crop, 'carrot');
  assert.equal(requests.bunny.nextRequestAt, null);
  assert.equal(requests.duck.nextRequestAt, null);

  const carrotReward = getAnimalRequestReward('bunny', 1);
  const strawberryReward = getAnimalRequestReward('duck', 5);
  assert.ok(carrotReward.coins > CROPS.carrot.sellPrice);
  assert.ok(strawberryReward.coins > CROPS.strawberry.sellPrice * 5);
  assert.equal(carrotReward.xp, CROPS.carrot.xp);
  assert.equal(strawberryReward.xp, CROPS.strawberry.xp * 5);
});

test('animal request crops only come from unlocked crops', () => {
  assert.equal(pickAnimalRequestCrop('bunny', 1, () => 0.999), 'carrot');
  assert.equal(pickAnimalRequestCrop('duck', 3, () => 0.999), 'cabbage');
  assert.equal(pickAnimalRequestCrop('bunny', 12, () => 0), 'carrot');
  assert.equal(pickAnimalRequestCrop('bunny', 12, () => 0.999), 'pineapple');
  assert.equal(pickAnimalRequestCrop('duck', 8, () => 0.999), 'pumpkin');
});

test('delivering an animal request consumes harvests and starts a five-minute cooldown', () => {
  const requests = {
    bunny: { quantity: 2, crop: 'carrot', nextRequestAt: null },
    duck: { quantity: 3, crop: 'strawberry', nextRequestAt: null },
  };
  const harvests = { carrot: 4, daisy: 1, strawberry: 6, sunflower: 0 };
  const delivered = completeAnimalRequest(requests, 'bunny', harvests, 1000);

  assert.equal(delivered.status, 'delivered');
  if (delivered.status !== 'delivered') return;
  assert.equal(delivered.quantity, 2);
  assert.equal(delivered.coins, getAnimalRequestReward('bunny', 2).coins);
  assert.equal(delivered.harvests.carrot, 2);
  assert.equal(delivered.harvests.strawberry, 6);
  assert.equal(delivered.requests.bunny.quantity, null);
  assert.equal(delivered.requests.bunny.nextRequestAt, 1000 + ANIMAL_REQUEST_DELAY_MS);
  assert.equal(delivered.requests.bunny.deliveries, 1);

  assert.equal(refreshAnimalRequests(delivered.requests, 1000 + ANIMAL_REQUEST_DELAY_MS - 1), delivered.requests);
  const refreshed = refreshAnimalRequests(
    delivered.requests,
    1000 + ANIMAL_REQUEST_DELAY_MS,
    () => 0.8,
  );
  assert.equal(refreshed.bunny.quantity, 5);
  assert.equal(refreshed.bunny.nextRequestAt, null);
  assert.equal(refreshed.duck.quantity, 3);
  assert.equal(refreshed.bunny.deliveries, 1);
});

test('friendship hearts grow every three deliveries, capped at five', () => {
  assert.equal(getAnimalFriendshipHearts(0), 0);
  assert.equal(getAnimalFriendshipHearts(2), 0);
  assert.equal(getAnimalFriendshipHearts(3), 1);
  assert.equal(getAnimalFriendshipHearts(14), 4);
  assert.equal(getAnimalFriendshipHearts(15), 5);
  assert.equal(getAnimalFriendshipHearts(999), 5);
  assert.equal(getAnimalFriendshipHearts(-4), 0);
  assert.equal(getAnimalFriendshipHearts(Number.NaN), 0);
});

test('animal requests cannot be turned in without enough harvests and XP levels correctly', () => {
  const requests = {
    bunny: { quantity: 3, nextRequestAt: null },
    duck: { quantity: null, nextRequestAt: 9000 },
  };
  const harvests = { carrot: 2, daisy: 0, strawberry: 0, sunflower: 0 };

  assert.deepEqual(completeAnimalRequest(requests, 'bunny', harvests, 1000), {
    status: 'insufficient',
  });
  assert.deepEqual(completeAnimalRequest(requests, 'duck', harvests, 1000), {
    status: 'waiting',
  });
  assert.deepEqual(awardExperience(1, 40, 20), { level: 2, xp: 10 });
});

test('pet care decays by whole offline hours without going below zero', () => {
  const care = createPetCareState(1000);

  assert.strictEqual(decayPetCare(care, 1000 + PET_CARE_HOUR_MS - 1), care);
  assert.deepEqual(decayPetCare(care, 1000 + PET_CARE_HOUR_MS * 2.5), {
    hunger: 92,
    cleanliness: 92,
    energy: 94,
    mood: 96,
    updatedAt: 1000 + PET_CARE_HOUR_MS * 2,
  });
  assert.deepEqual(decayPetCare({ ...care, hunger: 4 }, 1000 + PET_CARE_HOUR_MS * 3), {
    hunger: 0,
    cleanliness: 88,
    energy: 91,
    mood: 94,
    updatedAt: 1000 + PET_CARE_HOUR_MS * 3,
  });
});

test('pet care actions apply after decay, cap at 100 and preserve fractional time', () => {
  const care = { ...createPetCareState(0), hunger: 50 };

  assert.deepEqual(restorePetCare(care, 'hunger', 25, PET_CARE_HOUR_MS * 2.5), {
    hunger: 67,
    cleanliness: 92,
    energy: 94,
    mood: 96,
    updatedAt: PET_CARE_HOUR_MS * 2,
  });
  assert.equal(restorePetCare(care, 'mood', 12, 0).mood, 100);
});

test('daily gifts can be claimed once per local day and reset without streak penalties', () => {
  const today = new Date(2026, 11, 24, 12).getTime();
  const tomorrow = new Date(2026, 11, 25, 12).getTime();
  const initial = createDailyProgressState(today);
  const firstClaim = claimDailyGift(initial, today);

  assert.equal(firstClaim.claimed, true);
  assert.equal(firstClaim.coins, DAILY_GIFT_REWARD.coins);
  assert.equal(firstClaim.gems, DAILY_GIFT_REWARD.gems);
  assert.equal(claimDailyGift(firstClaim.progress, today).claimed, false);

  const missedDays = refreshDailyProgressState(firstClaim.progress, tomorrow + 2 * 86400000);
  assert.equal(missedDays.giftClaimed, false);
  assert.deepEqual(missedDays.taskProgress, { water: 0, harvest: 0, care: 0 });
});

test('daily task gems are awarded once at completion and progress is capped', () => {
  const today = new Date(2026, 11, 24, 12).getTime();
  let progress = createDailyProgressState(today);
  const firstWater = advanceDailyTask(progress, 'water', today);
  assert.equal(firstWater.completed, false);
  assert.equal(firstWater.gems, 0);

  progress = firstWater.progress;
  const completedWater = advanceDailyTask(progress, 'water', today);
  assert.equal(completedWater.completed, true);
  assert.equal(completedWater.gems, DAILY_TASKS.water.gems);

  const repeatedWater = advanceDailyTask(completedWater.progress, 'water', today);
  assert.equal(repeatedWater.gems, 0);
  assert.equal(repeatedWater.progress.taskProgress.water, DAILY_TASKS.water.goal);
});

test('friend gifts deduct mixed resources and reject amounts beyond available balances', () => {
  const balances = {
    coins: 100,
    gems: 5,
    seeds: { carrot: 4, daisy: 3, strawberry: 2, sunflower: 1, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 },
  };
  const contents = {
    coins: 20,
    gems: 1,
    seeds: { carrot: 1, daisy: 2, strawberry: 0, sunflower: 1, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 },
  };

  assert.deepEqual(spendFriendGift(balances, contents), {
    kind: 'paid',
    balances: {
      coins: 80,
      gems: 4,
      seeds: { carrot: 3, daisy: 1, strawberry: 2, sunflower: 0, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 },
    },
  });
  assert.deepEqual(spendFriendGift(balances, { ...contents, coins: 101 }), {
    kind: 'insufficient',
  });
});

test('friend gift rewards are idempotent by gift id', () => {
  const balances = {
    coins: 10,
    gems: 1,
    seeds: { carrot: 0, daisy: 0, strawberry: 0, sunflower: 0, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 },
  };
  const contents = {
    coins: 25,
    gems: 2,
    seeds: { carrot: 1, daisy: 0, strawberry: 2, sunflower: 0, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 },
  };
  const firstClaim = applyFriendGift(balances, [], 'gift-123', contents);

  assert.deepEqual(firstClaim, {
    kind: 'applied',
    balances: {
      coins: 35,
      gems: 3,
      seeds: { carrot: 1, daisy: 0, strawberry: 2, sunflower: 0, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 },
    },
    appliedGiftIds: ['gift-123'],
  });
  assert.deepEqual(
    applyFriendGift(firstClaim.balances, firstClaim.appliedGiftIds, 'gift-123', contents),
    { kind: 'already-applied' },
  );
  assert.deepEqual(
    applyFriendGift(
      { ...balances, coins: Number.MAX_SAFE_INTEGER },
      [],
      'gift-overflow',
      { ...contents, coins: 1, gems: 0, seeds: { carrot: 0, daisy: 0, strawberry: 0, sunflower: 0, cabbage: 0, corn: 0, eggplant: 0, pumpkin: 0, watermelon: 0, pineapple: 0 } },
    ),
    { kind: 'overflow' },
  );
});

test('stall positions fall back to defaults for missing or out-of-bounds saves', async () => {
  const { normalizeStallPositions, DEFAULT_STALL_POSITIONS } = await import('./gameRules.ts');
  assert.deepEqual(normalizeStallPositions(undefined), DEFAULT_STALL_POSITIONS);
  assert.deepEqual(
    normalizeStallPositions({ market: { col: 99, row: 0 }, seed: { col: 2, row: 3 } }),
    { market: DEFAULT_STALL_POSITIONS.market, seed: { col: 2, row: 3 } },
  );
});

test('stall footprint covers a 3 by 2 block of cells', async () => {
  const { getStallFootprint } = await import('./gameRules.ts');
  const cells = getStallFootprint({ col: 1, row: 2 });
  assert.equal(cells.length, 6);
  assert.deepEqual(cells[0], { col: 1, row: 2 });
  assert.deepEqual(cells[5], { col: 3, row: 3 });
});

// --- Regression tests: malformed/corrupt numeric state must not mint currency, crash, or poison saves ---

test('awardExperience ignores invalid levels, negative xp, and negative amounts', () => {
  assert.deepEqual(awardExperience(0, 0, 10), { level: 1, xp: 10 });
  assert.deepEqual(awardExperience(1, 0, -100), { level: 1, xp: 0 });
  assert.deepEqual(awardExperience(1, Number.NaN, 10), { level: 1, xp: 10 });
  assert.deepEqual(awardExperience(-3, -999, 10), { level: 1, xp: 10 });
  // Valid progression still works.
  assert.deepEqual(awardExperience(1, 40, 20), { level: 2, xp: 10 });
});

test('animal requests with corrupt quantities cannot be delivered or mint rewards', () => {
  const harvests = { carrot: 100000, daisy: 0, strawberry: 0, sunflower: 0 };
  for (const quantity of [999999, -3, 0, 2.5, Number.NaN]) {
    const requests = {
      bunny: { quantity, nextRequestAt: null },
      duck: { quantity: null, nextRequestAt: null },
    };
    assert.equal(completeAnimalRequest(requests, 'bunny', harvests, 1000).status, 'waiting');
    assert.deepEqual(getAnimalRequestReward('bunny', quantity), { coins: 0, xp: 0 });
  }
  // Valid delivery still works.
  const requests = {
    bunny: { quantity: 2, nextRequestAt: null },
    duck: { quantity: null, nextRequestAt: null },
  };
  const delivered = completeAnimalRequest(requests, 'bunny', harvests, 1000);
  assert.equal(delivered.status, 'delivered');
  assert.ok(Number.isFinite(delivered.coins) && delivered.coins > 0);
});

test('purchases and harvest sales reject NaN balances instead of minting or poisoning coins', () => {
  const item = { price: 50 };
  assert.equal(purchaseGardenItem(Number.NaN, 0, item).result, 'poor');
  assert.equal(purchaseGardenItem(-500, 0, item).result, 'poor');
  assert.equal(purchaseGardenItem(100.5, 0, item).result, 'poor');
  const sale = calculateHarvestSale(Number.NaN, { carrot: 2, daisy: 0, strawberry: 0, sunflower: 0 }, { carrot: 2 });
  assert.ok(Number.isFinite(sale.coins) && sale.coins >= 0);
  assert.equal(sale.coins, sale.coinsEarned);
});

test('pet care decay repairs invalid stats instead of propagating NaN', () => {
  const corrupt = { hunger: Number.NaN, cleanliness: 500, energy: -20, mood: 50, updatedAt: 1000 };
  const decayed = decayPetCare(corrupt, 1000 + PET_CARE_HOUR_MS);
  for (const key of ['hunger', 'cleanliness', 'energy', 'mood']) {
    assert.ok(Number.isFinite(decayed[key]) && decayed[key] >= 0 && decayed[key] <= 100, key);
  }
  const restored = restorePetCare(corrupt, 30);
  assert.ok(Number.isFinite(restored.hunger));
});

test('daily task progress is floored and clamped from corrupt values', () => {
  const corrupt = {
    date: new Date().toDateString(),
    giftClaimed: false,
    taskProgress: { water: 0.5, harvest: Number.NaN, care: -3 },
  };
  const result = advanceDailyTask(corrupt, 'water', 1000);
  assert.equal(result.progress.taskProgress.water, 1);
  assert.equal(result.completed, false);
});

test('fertilizer and growth math survive zero/negative growthDuration and string stages', () => {
  const plot = {
    crop: 'carrot',
    stage: 1,
    wateredUntil: 5000,
    fertilizer: null,
    growthDuration: 0,
    isGolden: false,
  };
  const fertilized = applyFertilizer(plot, 'basic', 1000);
  assert.ok(fertilized === null || fertilized.growthDuration === null || fertilized.growthDuration >= 0);
  const progress = getCropGrowthProgress({ ...plot, stage: '1' }, 1000);
  assert.ok(progress === null || Number.isFinite(progress.progress));
});

test('mergeSavedPlots sanitizes corrupt plots and drops non-garden keys', async () => {
  const { mergeSavedPlots, createEmptyPlots: empty } = await import('./gameRules.ts');
  const merged = mergeSavedPlots(empty(), {
    '5,4': { crop: 'banana', stage: 9, wateredUntil: -5, fertilizer: 'mega', growthDuration: -1, isGolden: 'yes' },
    '6,4': { crop: 'carrot', stage: '1', wateredUntil: 'soon', fertilizer: null, growthDuration: null, isGolden: false },
    '999,999': { crop: 'carrot', stage: 0, wateredUntil: null, fertilizer: null, growthDuration: null },
    '23,17': { crop: 'carrot', stage: 2, wateredUntil: null, fertilizer: null, growthDuration: null },
    '24,17': { crop: 'carrot', stage: 2, wateredUntil: null, fertilizer: null, growthDuration: null },
  });
  assert.equal(merged['5,4'].crop, null);
  assert.equal(merged['5,4'].stage, 0);
  assert.equal(merged['5,4'].wateredUntil, null);
  assert.equal(merged['6,4'].stage, 0);
  assert.equal(merged['999,999'], undefined);
  assert.equal(merged['23,17'].crop, 'carrot');
  assert.equal(merged['24,17'], undefined);
});

test('facingPlotKey does not throw for an invalid facing value', () => {
  const key = facingPlotKey({ col: 5, row: 4 }, 'diagonal');
  assert.equal(typeof key, 'string');
});

test('stall positions never overlap after normalization', async () => {
  const { normalizeStallPositions, getStallFootprint } = await import('./gameRules.ts');
  const normalized = normalizeStallPositions({
    market: { col: 2, row: 2 },
    seed: { col: 3, row: 3 },
  });
  const marketCells = new Set(getStallFootprint(normalized.market).map((c) => `${c.col},${c.row}`));
  const overlaps = getStallFootprint(normalized.seed).some((c) => marketCells.has(`${c.col},${c.row}`));
  assert.equal(overlaps, false);
});

test('friend gift spending rejects NaN balances', () => {
  const contents = { coins: 10, gems: 0, seeds: { carrot: 0, daisy: 0, strawberry: 0, sunflower: 0 } };
  const balances = { coins: Number.NaN, gems: 0, seeds: { carrot: 0, daisy: 0, strawberry: 0, sunflower: 0 } };
  assert.deepEqual(spendFriendGift(balances, contents), { kind: 'invalid' });
});

test('save comparison does not stack-overflow on circular values', async () => {
  const { areSavesEqual } = await import('./saveSnapshotRules.ts');
  const circular = { a: 1 };
  circular.self = circular;
  assert.equal(typeof areSavesEqual(circular, { a: 1 }), 'boolean');
});
