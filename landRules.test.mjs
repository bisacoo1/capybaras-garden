import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LAND_PARCELS,
  OBSTACLES,
  buyLandParcel,
  getObstacleAt,
  removeObstacleAt,
} from './landRules.ts';
import {
  canPlaceGardenCell,
  canPlayerOccupy,
  GARDEN_COLS,
  GARDEN_LEGACY_COLS,
  GARDEN_LEGACY_ROWS,
  GARDEN_PATH_CELLS,
  GARDEN_PLAYABLE_TILES,
  GARDEN_ROWS,
  GARDEN_TOTAL_TILES,
  isBlocked,
  PLOT_CELLS,
} from './gameRules.ts';

const cell = (col, row) => ({ col, row });

test('shovel clears the obstacle in front of the player and unlocks its cells', () => {
  assert.equal(getObstacleAt(cell(6, 1))?.id, 'well');
  assert.equal(isBlocked(6, 1), true);

  const removal = removeObstacleAt(cell(6, 1));
  assert.equal(removal.result, 'removed');
  assert.deepEqual(removal.removedObstacles, ['well']);
  assert.equal(isBlocked(6, 1, [], removal.unlockedCells), false);
  assert.equal(isBlocked(6, 1, [], []), true);
});

test('shovel on open ground or an already cleared obstacle does nothing', () => {
  assert.deepEqual(removeObstacleAt(cell(4, 1)), { result: 'none' });
  const first = removeObstacleAt(cell(6, 1));
  assert.deepEqual(removeObstacleAt(cell(6, 1), first.removedObstacles, first.unlockedCells), {
    result: 'none',
  });
});

test('every obstacle footprint sits on scenery or a blocked cell, never on plot or path cells', () => {
  const plotKeys = new Set(PLOT_CELLS.map(({ col, row }) => `${col},${row}`));
  const pathKeys = new Set(GARDEN_PATH_CELLS.map(({ col, row }) => `${col},${row}`));
  for (const obstacle of OBSTACLES) {
    assert.ok(obstacle.cells.length > 0, obstacle.id);
    for (const item of obstacle.cells) {
      assert.ok(item.col >= 0 && item.col < GARDEN_COLS && item.row >= 0 && item.row < GARDEN_ROWS, obstacle.id);
      assert.equal(plotKeys.has(`${item.col},${item.row}`), false, `${obstacle.id} on a plot`);
      assert.equal(pathKeys.has(`${item.col},${item.row}`), false, `${obstacle.id} on a path`);
    }
  }
});

test('the 44x44 village is exactly the legacy core plus the three expansion parcels', () => {
  assert.equal(GARDEN_COLS, 44);
  assert.equal(GARDEN_ROWS, 44);
  assert.equal(GARDEN_PLAYABLE_TILES, 1936);
  assert.equal(GARDEN_TOTAL_TILES, 2500);

  const covered = new Set();
  for (let row = 0; row < GARDEN_LEGACY_ROWS; row += 1) {
    for (let col = 0; col < GARDEN_LEGACY_COLS; col += 1) covered.add(`${col},${row}`);
  }
  for (const id of ['east-expansion', 'south-expansion', 'southeast-expansion']) {
    const parcel = LAND_PARCELS.find((item) => item.id === id);
    assert.ok(parcel, id);
    for (const item of parcel.cells) {
      const key = `${item.col},${item.row}`;
      assert.equal(covered.has(key), false, `${id} overlaps already-covered ${key}`);
      covered.add(key);
    }
  }
  assert.equal(covered.size, GARDEN_PLAYABLE_TILES);
  for (let row = 0; row < GARDEN_ROWS; row += 1) {
    for (let col = 0; col < GARDEN_COLS; col += 1) {
      assert.ok(covered.has(`${col},${row}`), `missing ${col},${row}`);
    }
  }
});

test('expansion land is locked wilds until its parcel is bought', () => {
  const target = cell(20, 4); // East Fields, off every road
  assert.equal(isBlocked(target.col, target.row, [], []), true);
  assert.equal(canPlayerOccupy(target, [], []), false);
  assert.equal(canPlaceGardenCell(target, {}, [], []), false);

  const parcel = LAND_PARCELS.find((item) => item.id === 'east-expansion');
  const bought = buyLandParcel(parcel.id, parcel.price);
  assert.equal(bought.result, 'bought');
  assert.equal(isBlocked(target.col, target.row, [], bought.unlockedCells), false);
  assert.equal(canPlaceGardenCell(target, {}, [], [], bought.unlockedCells), true);

  // The south-east village stays locked even after buying the east fields.
  assert.equal(isBlocked(30, 20, [], bought.unlockedCells), true);
  assert.equal(isBlocked(4, 20, [], bought.unlockedCells), true);
});

test('shovel-cleared expansion trees free their own cells', () => {
  const removal = removeObstacleAt(cell(20, 10));
  assert.equal(removal.result, 'removed');
  assert.deepEqual(removal.removedObstacles, ['east-tree']);
  assert.equal(isBlocked(20, 10, [], removal.unlockedCells), false);
});

test('buying land deducts coins, unlocks its cells, and refuses duplicates or poor buyers', () => {
  const parcel = LAND_PARCELS.find((item) => item.id === 'pond-side');
  assert.equal(buyLandParcel('nope', 999).result, 'missing');
  assert.equal(buyLandParcel(parcel.id, parcel.price - 1).result, 'poor');

  const bought = buyLandParcel(parcel.id, 500);
  assert.equal(bought.result, 'bought');
  assert.equal(bought.coins, 500 - parcel.price);
  assert.deepEqual(bought.expandedParcels, [parcel.id]);
  assert.equal(buyLandParcel(parcel.id, 500, bought.expandedParcels, bought.unlockedCells).result, 'owned');
});

test('bought land takes soil placement while plain scenery stays blocked', () => {
  const parcel = LAND_PARCELS.find((item) => item.id === 'west-lawn');
  const target = parcel.cells[0];
  assert.equal(canPlaceGardenCell(target, {}, [], []), false);

  const bought = buyLandParcel(parcel.id, 500);
  assert.equal(canPlaceGardenCell(target, {}, [], [], bought.unlockedCells), true);
});

test('cleared obstacle cells are walkable and the path can route through them', () => {
  assert.equal(canPlayerOccupy(cell(6, 1), [], []), false);
  const removal = removeObstacleAt(cell(6, 1));
  assert.equal(canPlayerOccupy(cell(6, 1), [], removal.unlockedCells), true);
});
