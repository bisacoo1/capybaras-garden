import './tests/register.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  FARM_CROP_GROW_MS,
  FARM_PLOW_TILE_PRICE,
  FARM_TRACTOR_PRICE,
  FARM_TREE_STAGE_MS,
  FARM_FIELD,
  FARM_GATE,
  FARM_ORCHARD_SPOTS,
  createInitialFarmLotSave,
  getChristmasSnowDepth,
  getFarmCropGrowth,
  getFarmTreeGrowth,
  getFarmPlowTotal,
  getFarmTreeFruitRegrowMs,
  getFarmTreeStage,
  isFarmFieldCell,
  isFarmTreeFruitReady,
  isFarmOrchardMarkerCell,
  normalizeFarmLotSave,
  selectFarmPlowTiles,
} = await import('./farmLotRules.ts');

const emptyFarmCrop = { crop: null, plantedAt: null, wateredAt: null, fertilizer: null };

test('old saves default to an unowned farm without changing existing garden data', () => {
  const farm = normalizeFarmLotSave(undefined);
  assert.equal(farm.owned, false);
  assert.equal(farm.tractorOwned, false);
  assert.equal(farm.soilTiles.length, (FARM_FIELD.width - 2) * (FARM_FIELD.height - 2) - 1);
  assert.equal(farm.tilledTiles.length, 6);
  assert.equal(isFarmFieldCell(FARM_GATE), false);
  assert.equal(FARM_ORCHARD_SPOTS.every(isFarmFieldCell), true);
});

test('legacy default fields expand while preserving crops and moving the fence boundary', () => {
  const farm = createInitialFarmLotSave();
  farm.soilTiles = Array.from({ length: 6 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => ({ col: 9 + col, row: 7 + row })),
  ).flat();
  farm.tilledTiles = [{ col: 9, row: 7 }];
  farm.crops['9,7'] = {
    crop: 'carrot',
    plantedAt: 100,
    wateredAt: null,
    fertilizer: null,
  };
  farm.fences = [];
  for (let col = 9; col <= 16; col += 1) {
    farm.fences.push({ col, row: 7, edge: 'top' });
    if (!(col === FARM_GATE.col && 12 === FARM_GATE.row - 1)) {
      farm.fences.push({ col, row: 12, edge: 'bottom' });
    }
  }
  for (let row = 7; row <= 12; row += 1) {
    farm.fences.push({ col: 9, row, edge: 'left' });
    farm.fences.push({ col: 16, row, edge: 'right' });
  }

  const migrated = normalizeFarmLotSave(farm);
  assert.equal(migrated.soilTiles.length, (FARM_FIELD.width - 2) * (FARM_FIELD.height - 2) - 1);
  assert.deepEqual(migrated.tilledTiles, [{ col: 9, row: 7 }]);
  assert.equal(migrated.crops['9,7'].crop, 'carrot');
  assert.equal(migrated.fences.some((fence) => fence.col === 5 && fence.row === 1), true);
  assert.equal(migrated.fences.some((fence) => fence.col === 22 && fence.row === 13), true);
});

test('plow selection only counts unoccupied, unplowed farm soil', () => {
  const farm = createInitialFarmLotSave();
  farm.crops['12,9'] = {
    crop: 'carrot',
    plantedAt: 1,
    wateredAt: null,
    fertilizer: null,
  };
  farm.tilledTiles.push({ col: 10, row: 8 });
  const selected = selectFarmPlowTiles(farm, { col: 16, row: 12 }, { col: 9, row: 7 });
  assert.equal(selected.length, 46);
  assert.equal(selected.some((cell) => cell.col === 12 && cell.row === 9), false);
  assert.equal(selected.some((cell) => cell.col === 10 && cell.row === 8), false);
  assert.equal(getFarmPlowTotal(false, selected.length), FARM_TRACTOR_PRICE + selected.length * FARM_PLOW_TILE_PRICE);
  assert.equal(getFarmPlowTotal(true, selected.length), selected.length * FARM_PLOW_TILE_PRICE);
});

test('trees need one watering and three ten-minute growth stages', () => {
  const tree = {
    spot: `${FARM_ORCHARD_SPOTS[0].col},${FARM_ORCHARD_SPOTS[0].row}`,
    type: 'apple',
    wateredAt: 1000,
    fruitReadyAt: null,
  };
  assert.equal(getFarmTreeStage(tree, 1000), 0);
  assert.equal(getFarmTreeStage(tree, 1000 + FARM_TREE_STAGE_MS), 1);
  assert.equal(getFarmTreeStage(tree, 1000 + FARM_TREE_STAGE_MS * 2), 2);
  assert.equal(getFarmTreeStage(tree, 1000 + FARM_TREE_STAGE_MS * 3), 3);
  assert.equal(isFarmTreeFruitReady(tree, 1000 + FARM_TREE_STAGE_MS * 3), true);
  assert.equal(getFarmTreeFruitRegrowMs('apple'), 8 * 60 * 60 * 1000);
  assert.equal(getFarmTreeFruitRegrowMs('orange'), 12 * 60 * 60 * 1000);
  assert.equal(getFarmTreeFruitRegrowMs('mango'), 24 * 60 * 60 * 1000);
});

test('tree progress covers initial growth and fruit regrowth', () => {
  const tree = {
    spot: `${FARM_ORCHARD_SPOTS[0].col},${FARM_ORCHARD_SPOTS[0].row}`,
    type: 'apple',
    wateredAt: 1000,
    fruitReadyAt: null,
  };
  assert.deepEqual(getFarmTreeGrowth({ ...tree, wateredAt: null }, 1000), {
    progress: 0,
    needsWater: true,
    ripe: false,
  });
  assert.equal(getFarmTreeGrowth(tree, 1000 + FARM_TREE_STAGE_MS * 1.5).progress, 0.5);
  assert.equal(getFarmTreeGrowth(tree, 1000 + FARM_TREE_STAGE_MS * 3).ripe, true);

  const regrowMs = getFarmTreeFruitRegrowMs('apple');
  const regrowingTree = { ...tree, fruitReadyAt: 1000 + FARM_TREE_STAGE_MS * 3 + regrowMs };
  assert.equal(getFarmTreeGrowth(regrowingTree, regrowingTree.fruitReadyAt - regrowMs).progress, 0);
  assert.equal(
    getFarmTreeGrowth(regrowingTree, regrowingTree.fruitReadyAt - regrowMs / 2).progress,
    0.5,
  );
  assert.equal(getFarmTreeGrowth(regrowingTree, regrowingTree.fruitReadyAt).ripe, true);
});

test('tree planting is limited to cells touching a marked orchard spot', () => {
  const spot = FARM_ORCHARD_SPOTS[0];
  assert.equal(isFarmOrchardMarkerCell({ col: spot.col - 1, row: spot.row - 1 }, spot), true);
  assert.equal(isFarmOrchardMarkerCell({ col: spot.col, row: spot.row }, spot), true);
  assert.equal(isFarmOrchardMarkerCell({ col: spot.col + 2, row: spot.row }, spot), false);
});

test('farm crops advance through three stages after one watering', () => {
  const plot = {
    ...emptyFarmCrop,
    crop: 'carrot',
    plantedAt: 1,
    wateredAt: 1000,
  };
  assert.equal(getFarmCropGrowth(plot, 1000).needsWater, false);
  assert.equal(getFarmCropGrowth(plot, 1000 + FARM_CROP_GROW_MS / 3).stage, 1);
  assert.equal(getFarmCropGrowth(plot, 1000 + FARM_CROP_GROW_MS * 2 / 3).stage, 2);
  assert.equal(getFarmCropGrowth(plot, 1000 + FARM_CROP_GROW_MS).ripe, true);
  assert.equal(getFarmCropGrowth({ ...plot, wateredAt: null }, 1000).needsWater, true);
});

test('Christmas snow is optional and covers December 1 through January 6', () => {
  assert.equal(getChristmasSnowDepth(new Date(2026, 11, 1, 12).getTime(), true), 'light');
  assert.equal(getChristmasSnowDepth(new Date(2026, 11, 2).getTime(), true), 'heavy');
  assert.equal(getChristmasSnowDepth(new Date(2027, 0, 6).getTime(), true), 'heavy');
  assert.equal(getChristmasSnowDepth(new Date(2027, 0, 7).getTime(), true), null);
  assert.equal(getChristmasSnowDepth(new Date(2026, 11, 25).getTime(), false), null);
});

test('farm normalization keeps crops and trees that are missing optional keys', () => {
  const farm = createInitialFarmLotSave();
  const soilKey = `${farm.soilTiles[0].col},${farm.soilTiles[0].row}`;
  farm.crops = {
    [soilKey]: { crop: 'carrot', plantedAt: 1000, wateredAt: 2000 },
  };
  farm.trees = [{ spot: `${FARM_ORCHARD_SPOTS[0].col},${FARM_ORCHARD_SPOTS[0].row}`, type: 'apple', fruitReadyAt: null }];
  const normalized = normalizeFarmLotSave(farm);
  assert.equal(normalized.crops[soilKey]?.crop, 'carrot');
  assert.equal(normalized.crops[soilKey]?.fertilizer, null);
  assert.equal(normalized.trees.length, 1);
  assert.equal(normalized.trees[0].wateredAt, null);
});

test('farm normalization dedupes soil tiles so plowing is not charged twice', () => {
  const farm = createInitialFarmLotSave();
  farm.soilTiles = [...farm.soilTiles, farm.soilTiles[0], farm.soilTiles[0]];
  const normalized = normalizeFarmLotSave(farm);
  const keys = normalized.soilTiles.map((cell) => `${cell.col},${cell.row}`);
  assert.equal(new Set(keys).size, keys.length);
});
